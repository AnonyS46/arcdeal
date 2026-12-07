// Adds ArcProfiles and ArcReviews next to an ArcEscrow that is already deployed, so the
// escrow and its deals stay where they are. Reads the escrow address from
// web/src/config/deployments.json and writes the two new addresses back into it.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { network } from "hardhat";

const here = dirname(fileURLToPath(import.meta.url));
const outFile = resolve(here, "../../web/src/config/deployments.json");

const { viem } = await network.getOrCreate();
const publicClient = await viem.getPublicClient();
const chainId = await publicClient.getChainId();

const all = JSON.parse(readFileSync(outFile, "utf8"));
const entry = all[String(chainId)];
if (!entry?.escrow) {
  console.error(`Nothing was deployed. No ArcEscrow for chain ${chainId} in ${outFile}: run the main deploy first.`);
  process.exit(1);
}
const code = await publicClient.getCode({ address: entry.escrow });
if (!code || code === "0x") {
  console.error(`Nothing was deployed. ${entry.escrow} has no contract on chain ${chainId}.`);
  process.exit(1);
}

const profiles = await viem.deployContract("ArcProfiles");
const reviews = await viem.deployContract("ArcReviews", [entry.escrow]);
console.log(`Chain ${chainId}, escrow ${entry.escrow}`);
console.log(`ArcProfiles deployed at ${profiles.address}`);
console.log(`ArcReviews deployed at ${reviews.address}`);

all[String(chainId)] = { ...entry, profiles: profiles.address, reviews: reviews.address };
writeFileSync(outFile, JSON.stringify(all, null, 2) + "\n");
console.log(`Wrote ${outFile}`);
