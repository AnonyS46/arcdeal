// One client posts many open jobs on the local demo chain (`npx hardhat node --network demo`,
// whose clock starts 40 days back), each at a different age, then two freelancers apply to some.
// Uses the node's unlocked dev accounts: no private keys.
// Run from contracts/ after `npm run deploy:local`: `npm run seed:demo`.
import { readFileSync } from "node:fs";
import { createPublicClient, createWalletClient, http, parseAbi, parseUnits, zeroAddress, maxUint256 } from "viem";
import { hardhat } from "viem/chains";
import { JOBS } from "./demo-jobs.mjs";

const ROOT = new URL("../../", import.meta.url);
const dep = JSON.parse(readFileSync(new URL("web/src/config/deployments.json", ROOT), "utf8"))["31337"];
const escrowAbi = JSON.parse(readFileSync(new URL("contracts/artifacts/contracts/ArcEscrow.sol/ArcEscrow.json", ROOT), "utf8")).abi;
const tokenAbi = parseAbi(["function approve(address spender, uint256 amount) returns (bool)"]);

const RPC = "http://127.0.0.1:8545";
const pub = createPublicClient({ chain: hardhat, transport: http(RPC) });
const CLIENT = "0x70997970C51812dc3A010C7d01b50e0d17dc79C8";
const FREELANCER = "0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC";
const FREELANCER2 = "0x90F79bf6EB2c4f870365E785982E1f101E93b906";
const wallet = (a) => createWalletClient({ chain: hardhat, transport: http(RPC), account: a });
const DAY = 86400;
const NOW = Math.floor(Date.now() / 1000);

async function at(ts) {
  await pub.request({ method: "evm_setNextBlockTimestamp", params: [`0x${ts.toString(16)}`] });
}
async function send(from, args) {
  const hash = await wallet(from).writeContract(args);
  const r = await pub.waitForTransactionReceipt({ hash });
  if (r.status !== "success") throw new Error(`reverted: ${args.functionName}`);
}

// Two freelancers apply to some jobs: [job index, who, letter].
const APPLY = [
  [0, FREELANCER, "I build Webflow sites for cafés and bakeries. Two examples in my profile; I can start this week."],
  [0, FREELANCER2, "Figma to Webflow is most of what I do. I would add a simple menu CMS so you can edit prices yourself."],
  [1, FREELANCER, "I have audited a dozen vesting and token contracts. I write every finding with a test that shows it."],
  [2, FREELANCER2, "Native Vietnamese speaker, five years localising fintech apps. I keep a glossary so terms stay consistent."],
  [3, FREELANCER, "React and TypeScript daily. I would start from the table and charts, since the API shape decides most of the work."],
  [6, FREELANCER2, "I write about payments for a small-business newsletter. Happy to send two samples."],
  [9, FREELANCER, "Bilingual support agent, used Zendesk for three years. Available mornings Vietnam time."],
  [12, FREELANCER2, "I trained ticket classifiers before. With 8,000 examples a small transformer should do well; I will compare it with a simple baseline."],
];

const usdc = dep.tokens.USDC;
const eurc = dep.tokens.EURC;
for (const t of [usdc, eurc]) await send(CLIENT, { address: t, abi: tokenAbi, functionName: "approve", args: [dep.escrow, maxUint256] });

const latest = await pub.getBlock();
let last = Number(latest.timestamp);
const firstId = Number(await pub.readContract({ address: dep.escrow, abi: escrowAbi, functionName: "dealCount" })) + 1;
const posted = [];
// Oldest first, so block times only move forward.
const order = JOBS.map((j, i) => ({ j, i })).sort((a, b) => b.j[9] - a.j[9]);
for (const { j, i } of order) {
  const [title, description, category, level, skills, tok, ms, deliver, review, ageHours] = j;
  const ts = Math.max(last + 1, NOW - ageHours * 3600);
  await at(ts);
  last = ts;
  await send(CLIENT, {
    address: dep.escrow,
    abi: escrowAbi,
    functionName: "createDeal",
    args: [
      zeroAddress,
      tok === "USDC" ? usdc : eurc,
      zeroAddress,
      BigInt(review * DAY),
      BigInt(deliver * DAY),
      title,
      description,
      ms.map((m) => m[0]),
      ms.map((m) => parseUnits(String(m[1]), 6)),
      { category, level, skills },
    ],
  });
  posted[i] = BigInt(firstId + posted.filter(Boolean).length);
}

for (const [i, who, letter] of APPLY) {
  last += 600;
  await at(Math.min(last, NOW - 60));
  await send(who, { address: dep.escrow, abi: escrowAbi, functionName: "submitProposal", args: [posted[i], letter] });
}

// Bring the chain clock up to the wall clock so "posted … ago" reads true.
await at(Math.max(last + 1, NOW));
await pub.request({ method: "evm_mine", params: [] });
console.log(`Posted ${JOBS.length} jobs (ids ${firstId}–${firstId + JOBS.length - 1}) and ${APPLY.length} proposals.`);
