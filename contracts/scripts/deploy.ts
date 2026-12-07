import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { network } from "hardhat";
import { getAddress, isAddressEqual, parseUnits } from "viem";

// Official stablecoin addresses — https://docs.arc.io/arc/references/contract-addresses
const ARC_TOKENS: Record<number, { USDC: `0x${string}`; EURC: `0x${string}` }> = {
  5042002: {
    USDC: "0x3600000000000000000000000000000000000000",
    EURC: "0x89B50855Aa3bE2F677cD6303Cec089B5F319D72a",
  },
  5042: {
    USDC: "0x3600000000000000000000000000000000000000",
    EURC: "0xbEf5f6d51CB62b58e6A8f77868681825C6fe21c1",
  },
};
const ARC_MAINNET = 5042;

const here = dirname(fileURLToPath(import.meta.url));
const outFile = resolve(here, "../../web/src/config/deployments.json");

const { viem } = await network.getOrCreate();
const publicClient = await viem.getPublicClient();
const [deployer, ...others] = await viem.getWalletClients();
const chainId = await publicClient.getChainId();

function fail(problem: string): never {
  console.error(`Nothing was deployed. ${problem}`);
  process.exit(1);
}

/** A setting from the environment. Blank counts as unset, which is what `source .env` leaves for an empty line. */
function setting(name: string): string | undefined {
  return process.env[name]?.trim() || undefined;
}

function addressSetting(name: string, fallback: `0x${string}`): `0x${string}` {
  const value = setting(name);
  if (!value) return fallback;
  try {
    return getAddress(value);
  } catch {
    fail(`${name} is not a valid address: "${value}".`);
  }
}

// The contract refuses more than 1,000 (10%).
const feeBps = Number(setting("FEE_BPS") ?? 100);
if (!Number.isInteger(feeBps) || feeBps < 0 || feeBps > 1_000) {
  fail(`FEE_BPS must be a whole number from 0 to 1000 (100 means 1%), not "${process.env.FEE_BPS}".`);
}
const feeRecipient = addressSetting("FEE_RECIPIENT", deployer.account.address);
const arbiter = addressSetting("ARBITER", deployer.account.address);
const named = (a: `0x${string}`) => `${getAddress(a)}${isAddressEqual(a, deployer.account.address) ? " (the deployer)" : ""}`;

console.log(`Chain ${chainId} — deployer ${deployer.account.address}`);

// The deployer becomes the owner. If the same key is also the default arbiter, one
// person both runs the platform and settles every dispute on it. That is fine for a
// trial run and not for real money, so mainnet refuses it.
if (ARC_TOKENS[chainId] && isAddressEqual(arbiter, deployer.account.address)) {
  const problem = "The default arbiter is the deployer, so one key would run the platform and settle every dispute.";
  if (chainId === ARC_MAINNET) {
    fail(`${problem} Set ARBITER to a separate, neutral address and run this again.`);
  }
  console.warn(`Warning: ${problem} Fine for a testnet trial. Set ARBITER before real money is involved.`);
}

let tokens: { USDC: `0x${string}`; EURC: `0x${string}` };
if (ARC_TOKENS[chainId]) {
  tokens = ARC_TOKENS[chainId];
} else {
  console.log("Local chain: deploying mock USDC and EURC");
  const usdc = await viem.deployContract("MockStablecoin", ["USD Coin (mock)", "USDC"]);
  const eurc = await viem.deployContract("MockStablecoin", ["Euro Coin (mock)", "EURC"]);
  for (const w of [deployer, ...others.slice(0, 5)]) {
    await usdc.write.mint([w.account.address, parseUnits("100000", 6)]);
    await eurc.write.mint([w.account.address, parseUnits("100000", 6)]);
  }
  tokens = { USDC: usdc.address, EURC: eurc.address };
}

const escrow = await viem.deployContract("ArcEscrow", [
  deployer.account.address,
  feeRecipient,
  arbiter,
  feeBps,
  [tokens.USDC, tokens.EURC],
]);
const blockNumber = await publicClient.getBlockNumber();
const profiles = await viem.deployContract("ArcProfiles");
const reviews = await viem.deployContract("ArcReviews", [escrow.address]);

console.log(`ArcEscrow deployed at ${escrow.address} (block ${blockNumber})`);
console.log(`ArcProfiles deployed at ${profiles.address}`);
console.log(`ArcReviews deployed at ${reviews.address}`);
console.log(`  fee ${feeBps / 100}% of each freelancer payout, sent straight to ${named(feeRecipient)}`);
console.log(`  default arbiter ${named(arbiter)}`);

const all: Record<string, unknown> = existsSync(outFile) ? JSON.parse(readFileSync(outFile, "utf8")) : {};
all[String(chainId)] = {
  escrow: escrow.address,
  profiles: profiles.address,
  reviews: reviews.address,
  tokens,
  deployBlock: blockNumber.toString(),
  deployedAt: new Date().toISOString(),
};
mkdirSync(dirname(outFile), { recursive: true });
writeFileSync(outFile, JSON.stringify(all, null, 2) + "\n");
console.log(`Wrote ${outFile}`);
