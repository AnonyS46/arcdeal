// After seed-demo.mjs: gives the demo accounts profiles, finishes two jobs with reviews on
// both sides, and leaves one delivered milestone waiting for the client, so profiles,
// reviews and notifications all have something to show. Run from contracts/: `npm run seed:demo`.
// Uses the node's unlocked dev accounts: no private keys.
import { readFileSync } from "node:fs";
import { createPublicClient, createWalletClient, http } from "viem";
import { hardhat } from "viem/chains";

const ROOT = new URL("../../", import.meta.url);
const dep = JSON.parse(readFileSync(new URL("web/src/config/deployments.json", ROOT), "utf8"))["31337"];
const abiOf = (name) => JSON.parse(readFileSync(new URL(`contracts/artifacts/contracts/${name}.sol/${name}.json`, ROOT), "utf8")).abi;
const escrowAbi = abiOf("ArcEscrow");
const profilesAbi = abiOf("ArcProfiles");
const reviewsAbi = abiOf("ArcReviews");
if (!dep?.profiles || !dep?.reviews) throw new Error("Deploy ArcProfiles and ArcReviews first (npm run deploy:local).");

const RPC = "http://127.0.0.1:8545";
const pub = createPublicClient({ chain: hardhat, transport: http(RPC) });
const CLIENT = "0x70997970C51812dc3A010C7d01b50e0d17dc79C8";
const FREELANCER = "0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC";
const FREELANCER2 = "0x90F79bf6EB2c4f870365E785982E1f101E93b906";
const wallet = (a) => createWalletClient({ chain: hardhat, transport: http(RPC), account: a });

async function send(from, address, abi, functionName, args) {
  const hash = await wallet(from).writeContract({ address, abi, functionName, args });
  const r = await pub.waitForTransactionReceipt({ hash });
  if (r.status !== "success") throw new Error(`reverted: ${functionName}`);
}
const escrow = (from, fn, args) => send(from, dep.escrow, escrowAbi, fn, args);

await send(CLIENT, dep.profiles, profilesAbi, "setProfile", [
  "Hanoi Bean Co.",
  "Small coffee roaster, hiring for web, design and content",
  "We roast in Hanoi and ship across Vietnam. We hire freelancers for our site, packaging and social posts, and we pay per milestone through ArcDeal.",
  "E-commerce, Branding",
  "hello@hanoibean.example",
]);
await send(FREELANCER, dep.profiles, profilesAbi, "setProfile", [
  "Linh Tran",
  "Webflow and React developer for small businesses",
  "Eight years building sites for cafés, shops and studios. I design in Figma first, then build in Webflow or React. I send a short update at the end of every milestone.",
  "Webflow, React, Figma, TypeScript, Vietnamese, Translation",
  "t.me/linhtran",
]);
await send(FREELANCER2, dep.profiles, profilesAbi, "setProfile", [
  "Minh Pham",
  "Brand designer",
  "Logos, packaging and colour systems. Based in Da Nang.",
  "Branding, Logo design, Illustrator",
  "",
]);

const count = Number(await pub.readContract({ address: dep.escrow, abi: escrowAbi, functionName: "dealCount" }));
const deals = [];
for (let id = 1; id <= count; id++) deals.push({ id: BigInt(id), ...(await pub.readContract({ address: dep.escrow, abi: escrowAbi, functionName: "getDeal", args: [BigInt(id)] })) });
const byTitle = (t) => {
  const d = deals.find((x) => x.title === t && x.status === 0);
  if (!d) throw new Error(`No open job titled "${t}": run this once, right after seed-demo.mjs.`);
  return d;
};

/** Hires `who`, using their proposal if there is one, else they apply first. */
async function hire(deal, who, letter) {
  let list = await pub.readContract({ address: dep.escrow, abi: escrowAbi, functionName: "getProposals", args: [deal.id] });
  let i = list.findIndex((p) => p.freelancer.toLowerCase() === who.toLowerCase());
  if (i < 0) {
    await escrow(who, "submitProposal", [deal.id, letter]);
    list = await pub.readContract({ address: dep.escrow, abi: escrowAbi, functionName: "getProposals", args: [deal.id] });
    i = list.length - 1;
  }
  await escrow(deal.client, "hireFreelancer", [deal.id, BigInt(i)]);
}

async function finish(deal, who) {
  const ms = await pub.readContract({ address: dep.escrow, abi: escrowAbi, functionName: "getMilestones", args: [deal.id] });
  for (let i = 0; i < ms.length; i++) {
    await escrow(who, "submitMilestone", [deal.id, BigInt(i), `https://example.com/delivery/${deal.id}/${i + 1}`]);
    await escrow(deal.client, "approveMilestone", [deal.id, BigInt(i)]);
  }
}
const review = (from, deal, rating, comment) => send(from, dep.reviews, reviewsAbi, "leaveReview", [deal.id, rating, comment]);

// 1. The translation job: done, both sides review.
const translate = byTitle("Translate app strings English to Vietnamese");
await hire(translate, FREELANCER, "Native Vietnamese, I have translated two finance apps before.");
await finish(translate, FREELANCER);
await review(CLIENT, translate, 5, "Natural Vietnamese, delivered two days early and caught two bugs in our English strings.");
await review(FREELANCER, translate, 5, "Clear brief and paid as soon as the work was in.");

// 2. The yoga logo: done, the client reviews.
const logo = byTitle("Logo and brand colours for a yoga studio");
await hire(logo, FREELANCER2, "Three calm, warm routes in a week. Portfolio on request.");
await finish(logo, FREELANCER2);
await review(CLIENT, logo, 4, "Lovely final logo. The first routes needed one round of changes.");

// 3. The coffee landing page: hired, first milestone delivered and waiting for review.
const landing = byTitle("Landing page for a coffee roaster");
await hire(landing, FREELANCER, "");
await escrow(FREELANCER, "submitMilestone", [landing.id, 0n, "https://www.figma.com/file/example-coffee-landing"]);

console.log(`Profiles for 3 accounts; deals ${translate.id} and ${logo.id} finished with reviews; deal ${landing.id} has a milestone waiting for review.`);
