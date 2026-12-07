// One client posts many open jobs on the local demo chain (`npx hardhat node --network demo`,
// whose clock starts 40 days back), each at a different age, then two freelancers apply to some.
// Uses the node's unlocked dev accounts: no private keys.
// Run from contracts/ after `npm run deploy:local`: `npm run seed:demo`.
import { readFileSync } from "node:fs";
import { createPublicClient, createWalletClient, http, parseAbi, parseUnits, zeroAddress, maxUint256 } from "viem";
import { hardhat } from "viem/chains";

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

// [title, description, category, level, skills, token, [milestone, amount][], deliverDays, reviewDays, ageHours]
const JOBS = [
  ["Landing page for a coffee roaster", "One-page site with a menu, opening hours and a contact form. Copy and photos are ready.", 1, 0, "Figma, Webflow, UI design", "USDC", [["Design in Figma", 120], ["Built page", 180]], 14, 3, 2],
  ["Audit a small ERC-20 vesting contract", "About 250 lines of Solidity. Looking for a written report with severity ratings and fixes.", 7, 2, "Solidity, Security audit, Foundry", "USDC", [["Report draft", 900], ["Final report after fixes", 600]], 21, 3, 5],
  ["Translate app strings English to Vietnamese", "Around 1,200 short strings in a JSON file. Natural, friendly tone for a finance app.", 2, 1, "Vietnamese, Translation, Localization", "USDC", [["All strings translated", 140]], 7, 1, 9],
  ["React dashboard for a delivery startup", "Five screens with charts and a data table, wired to an existing REST API.", 0, 2, "React, TypeScript, Tailwind, Charts", "USDC", [["Layout and navigation", 400], ["Charts and table", 600], ["API wiring and tests", 500]], 60, 3, 20],
  ["Monthly bookkeeping for a two-person studio", "Reconcile bank and card statements, categorise expenses, send a short summary each month.", 8, 1, "Bookkeeping, Xero, Excel", "EURC", [["January books", 150], ["February books", 150], ["March books", 150]], 90, 7, 30],
  ["Logo and brand colours for a yoga studio", "Calm, warm, not too spiritual. Need a logo, a small colour palette and two font picks.", 1, 0, "Logo design, Branding, Illustrator", "EURC", [["Three logo routes", 90], ["Final logo and palette", 110]], 14, 3, 46],
  ["Write 4 blog posts about stablecoin payments", "Plain-language posts for small business owners, about 1,000 words each, with sources.", 2, 1, "Copywriting, SEO, Fintech", "USDC", [["Posts 1 and 2", 160], ["Posts 3 and 4", 160]], 30, 3, 60],
  ["Edit a 3-minute product video", "Raw footage and voice-over provided. Add captions, music and simple motion titles.", 5, 1, "Premiere Pro, After Effects, Captions", "USDC", [["First cut", 150], ["Final with captions", 100]], 10, 3, 80],
  ["Clean and label a customer survey dataset", "About 4,000 rows from a survey. Remove duplicates, fix free-text answers, tag themes.", 6, 0, "Python, Pandas, Data cleaning", "USDC", [["Clean dataset", 70], ["Theme tags and short notes", 50]], 7, 2, 110],
  ["Customer support inbox, 20 hours a week", "Answer email and chat for an online shop in English and Vietnamese. Help docs are ready.", 4, 0, "Customer support, Zendesk, Vietnamese", "USDC", [["Week 1", 120], ["Week 2", 120], ["Week 3", 120], ["Week 4", 120]], 30, 2, 150],
  ["Review a freelance services contract", "Two-page agreement between an agency and freelancers. Flag risks and suggest wording.", 9, 2, "Contract law, Freelance agreements", "EURC", [["Marked-up contract with notes", 260]], 7, 3, 200],
  ["Growth plan for a new mobile game", "A 90-day plan with channels, budget split and the first three experiments to run.", 3, 1, "Growth marketing, Paid ads, Analytics", "USDC", [["Plan document", 350], ["Experiment setup", 250]], 30, 3, 260],
  ["Fine-tune a small text classifier", "Classify support tickets into 12 topics. 8,000 labelled examples ready. Need training code and a short report.", 6, 2, "Python, PyTorch, NLP, Machine learning", "USDC", [["Baseline and data split", 500], ["Tuned model and report", 900]], 45, 5, 340],
  ["Wiring diagram for a small solar setup", "Off-grid cabin: four panels, a charge controller and two batteries. Need a clear diagram and parts list.", 10, 1, "Electrical engineering, Solar, AutoCAD", "EURC", [["Diagram and parts list", 180]], 10, 3, 420],
  ["Build a Telegram bot that posts job alerts", "Watch a public API for new jobs and post them to a channel with filters per keyword.", 0, 0, "Node.js, Telegram API, Bots", "USDC", [["Working bot", 60]], 5, 1, 600],
  ["Voice-over for a 60-second explainer", "Warm, clear female or male voice in English. Script is final, about 150 words.", 5, 0, "Voice-over, Audio editing", "USDC", [["Recorded and edited audio", 45]], 5, 2, 820],
];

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
