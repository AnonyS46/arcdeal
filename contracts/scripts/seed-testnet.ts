// Fills the Arc Testnet job board: one client wallet posts the sample jobs from demo-jobs.mjs.
// Run from contracts/: `npm run seed:arcTestnet`. It signs with ARC_SEED_CLIENT_PRIVATE_KEY from
// the Hardhat keystore (`npx hardhat keystore set ARC_SEED_CLIENT_PRIVATE_KEY`), which must be a
// different wallet from the deployer: the deployer is the default arbiter, and the escrow refuses
// a deal whose client is also its arbiter.
//
// Every job locks its budget in the escrow, so budgets are scaled down to fit the wallet's
// testnet balance (about 0.15 USDC per transaction is kept back for gas). Jobs whose title this wallet already posted are
// skipped, so it is safe to run again after topping up at https://faucet.circle.com.
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { network } from "hardhat";
import { formatUnits, isAddressEqual, parseAbi, parseUnits, zeroAddress } from "viem";
import { JOBS } from "./demo-jobs.mjs";

type Job = [string, string, number, number, string, "USDC" | "EURC", [string, number][], number, number, number];

const here = dirname(fileURLToPath(import.meta.url));
const deployments = JSON.parse(readFileSync(resolve(here, "../../web/src/config/deployments.json"), "utf8"));
const escrowAbi = JSON.parse(readFileSync(resolve(here, "../artifacts/contracts/ArcEscrow.sol/ArcEscrow.json"), "utf8")).abi;
const profilesAbi = JSON.parse(readFileSync(resolve(here, "../artifacts/contracts/ArcProfiles.sol/ArcProfiles.json"), "utf8")).abi;
const erc20 = parseAbi([
  "function balanceOf(address) view returns (uint256)",
  "function allowance(address, address) view returns (uint256)",
  "function approve(address, uint256) returns (bool)",
]);
// USDC is also Arc's gas token. A seed transaction costs about 0.07 USDC, so keep 0.15 per transaction plus 0.5.
const GAS_PER_TX = parseUnits("0.15", 6);
const GAS_BASE = parseUnits("0.5", 6);
const CENT = 10_000n; // 0.01 in 6-decimal units
const DAY = 86_400n;

function fail(problem: string): never {
  console.error(`Nothing was posted. ${problem}`);
  process.exit(1);
}

const { viem } = await network.getOrCreate();
const pub = await viem.getPublicClient();
const chainId = await pub.getChainId();
const dep = deployments[String(chainId)];
if (!dep?.escrow) fail(`No escrow for chain ${chainId} in deployments.json.`);

// The first wallet that is not the default arbiter: the escrow refuses jobs posted by their own arbiter.
const arbiter = (await pub.readContract({ address: dep.escrow, abi: escrowAbi, functionName: "defaultArbiter" })) as `0x${string}`;
const found = (await viem.getWalletClients()).find((w) => !isAddressEqual(w.account.address, arbiter));
if (!found) fail(`The only wallet configured is the default arbiter ${arbiter}. Set ARC_SEED_CLIENT_PRIVATE_KEY to another wallet.`);
const client = found;
const me = client.account.address;

async function send(args: Parameters<typeof client.writeContract>[0]) {
  const hash = await client.writeContract(args);
  const receipt = await pub.waitForTransactionReceipt({ hash });
  if (receipt.status !== "success") throw new Error(`${String(args.functionName)} reverted in ${hash}`);
}

// Skip what this wallet already posted.
const ids = (await pub.readContract({ address: dep.escrow, abi: escrowAbi, functionName: "getClientDeals", args: [me] })) as bigint[];
const postedTitles = new Set<string>();
for (const id of ids) {
  const deal = (await pub.readContract({ address: dep.escrow, abi: escrowAbi, functionName: "getDeal", args: [id] })) as { title: string };
  postedTitles.add(deal.title);
}

const balance = {
  USDC: (await pub.readContract({ address: dep.tokens.USDC, abi: erc20, functionName: "balanceOf", args: [me] })) as bigint,
  EURC: (await pub.readContract({ address: dep.tokens.EURC, abi: erc20, functionName: "balanceOf", args: [me] })) as bigint,
};
console.log(`Client ${me}: ${formatUnits(balance.USDC, 6)} USDC, ${formatUnits(balance.EURC, 6)} EURC`);

// Jobs priced in EURC fall back to USDC when the wallet has no EURC.
const todo = (JOBS as Job[])
  .filter((j) => !postedTitles.has(j[0]))
  .map((j) => ({ job: j, token: (j[5] === "EURC" && balance.EURC > 0n ? "EURC" : "USDC") as "USDC" | "EURC" }));
if (todo.length === 0) {
  console.log("Every sample job is already posted by this wallet.");
  process.exit(0);
}

const full = { USDC: 0n, EURC: 0n };
for (const { job, token } of todo) for (const [, amount] of job[6]) full[token] += parseUnits(String(amount), 6);
// One createDeal per job, up to two approvals and a profile update.
const gasReserve = GAS_BASE + GAS_PER_TX * BigInt(todo.length + 3);
const spendable = { USDC: balance.USDC > gasReserve ? balance.USDC - gasReserve : 0n, EURC: balance.EURC };

// One scale per token, in parts per million, never above 1.
const scale = (t: "USDC" | "EURC") => (full[t] === 0n ? 0n : full[t] <= spendable[t] ? 1_000_000n : (spendable[t] * 1_000_000n) / full[t]);
const ppm = { USDC: scale("USDC"), EURC: scale("EURC") };
const scaled = (amount: number, t: "USDC" | "EURC") => {
  const raw = (parseUnits(String(amount), 6) * ppm[t]) / 1_000_000n;
  return (raw / CENT) * CENT; // whole cents
};
for (const { job, token } of todo) {
  for (const [name, amount] of job[6]) {
    if (scaled(amount, token) === 0n) {
      fail(`Not enough ${token}: "${job[0]}" / "${name}" would be under 0.01. Top up at https://faucet.circle.com and run again.`);
    }
  }
}

// Approve what the jobs lock, once per token.
for (const t of ["USDC", "EURC"] as const) {
  let need = 0n;
  for (const { job, token } of todo) if (token === t) for (const [, a] of job[6]) need += scaled(a, t);
  if (need === 0n) continue;
  const allowance = (await pub.readContract({ address: dep.tokens[t], abi: erc20, functionName: "allowance", args: [me, dep.escrow] })) as bigint;
  if (allowance < need) await send({ address: dep.tokens[t], abi: erc20, functionName: "approve", args: [dep.escrow, need] });
}

// A profile, so the posts show a name instead of a bare address.
if (dep.profiles) {
  const profile = (await pub.readContract({ address: dep.profiles, abi: profilesAbi, functionName: "getProfile", args: [me] })) as { updatedAt: bigint };
  if (profile.updatedAt === 0n) {
    await send({
      address: dep.profiles,
      abi: profilesAbi,
      functionName: "setProfile",
      args: [
        "Hanoi Bean Co.",
        "Coffee roaster and small online shop",
        "We roast specialty coffee in Hanoi and sell online. We hire freelancers for design, writing, data and support work, and pay per milestone through ArcDeal.",
        "Design, Copywriting, Web, Support",
        "",
      ],
    });
    console.log("Set the client profile: Hanoi Bean Co.");
  }
}

for (const { job, token } of todo) {
  const [title, description, category, level, skills, , milestones, deliverDays, reviewDays] = job;
  const amounts = milestones.map(([, a]) => scaled(a, token));
  await send({
    address: dep.escrow,
    abi: escrowAbi,
    functionName: "createDeal",
    args: [
      zeroAddress,
      dep.tokens[token],
      zeroAddress,
      BigInt(reviewDays) * DAY,
      BigInt(deliverDays) * DAY,
      title,
      description,
      milestones.map(([name]) => name),
      amounts,
      { category, level, skills },
    ],
  });
  const total = amounts.reduce((s, a) => s + a, 0n);
  console.log(`Posted "${title}" for ${formatUnits(total, 6)} ${token}`);
}
console.log(`Done: ${todo.length} jobs posted from ${me}.`);
