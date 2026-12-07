import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import { network } from "hardhat";
import { getAddress, parseUnits, zeroAddress } from "viem";

const usd = (n: string) => parseUnits(n, 6);
const DAY = 86_400n;

describe("ArcProfiles", async () => {
  const { viem } = await network.create();
  const [alice, bob] = await viem.getWalletClients();
  let profiles: Awaited<ReturnType<typeof viem.deployContract<"ArcProfiles">>>;

  beforeEach(async () => {
    profiles = await viem.deployContract("ArcProfiles");
  });

  it("stores a profile only its owner can change", async () => {
    const empty = await profiles.read.getProfile([alice.account.address]);
    assert.equal(empty.updatedAt, 0n);

    await profiles.write.setProfile(["Alice", "Webflow designer", "Ten years of sites.", "Figma, Webflow", "t.me/alice"], {
      account: alice.account,
    });
    const p = await profiles.read.getProfile([alice.account.address]);
    assert.equal(p.name, "Alice");
    assert.equal(p.skills, "Figma, Webflow");
    assert.ok(p.updatedAt > 0n);

    // Bob writing a profile changes Bob's, never Alice's.
    await profiles.write.setProfile(["Bob", "", "", "", ""], { account: bob.account });
    assert.equal((await profiles.read.getProfile([alice.account.address])).name, "Alice");

    await profiles.write.clearProfile({ account: alice.account });
    assert.equal((await profiles.read.getProfile([alice.account.address])).updatedAt, 0n);
  });

  it("needs a name and refuses text over the limits", async () => {
    await viem.assertions.revertWithCustomError(
      profiles.write.setProfile(["", "", "", "", ""], { account: alice.account }),
      profiles,
      "NameRequired",
    );
    for (const args of [
      ["x".repeat(61), "", "", "", ""],
      ["A", "x".repeat(121), "", "", ""],
      ["A", "", "x".repeat(2001), "", ""],
      ["A", "", "", "x".repeat(301), ""],
      ["A", "", "", "", "x".repeat(201)],
    ] as const) {
      await viem.assertions.revertWithCustomError(
        profiles.write.setProfile([...args], { account: alice.account }),
        profiles,
        "TextTooLong",
      );
    }
  });
});

describe("ArcReviews", async () => {
  const { viem } = await network.create();
  const [owner, client, freelancer, arbiter, treasury, stranger] = await viem.getWalletClients();

  async function deploy() {
    const usdc = await viem.deployContract("MockStablecoin", ["USD Coin", "USDC"]);
    const escrow = await viem.deployContract("ArcEscrow", [
      owner.account.address,
      treasury.account.address,
      arbiter.account.address,
      100,
      [usdc.address],
    ]);
    const reviews = await viem.deployContract("ArcReviews", [escrow.address]);
    await usdc.write.mint([client.account.address, usd("1000")]);
    await usdc.write.approve([escrow.address, usd("1000")], { account: client.account });
    await escrow.write.createDeal(
      [
        freelancer.account.address,
        usdc.address,
        zeroAddress,
        DAY,
        30n * DAY,
        "Logo",
        "",
        ["Logo"],
        [usd("100")],
        { category: 1, level: 0, skills: "" },
      ],
      { account: client.account },
    );
    return { escrow, reviews };
  }

  let escrow: Awaited<ReturnType<typeof deploy>>["escrow"];
  let reviews: Awaited<ReturnType<typeof deploy>>["reviews"];

  beforeEach(async () => {
    ({ escrow, reviews } = await deploy());
  });

  async function finish() {
    await escrow.write.acceptDeal([1n], { account: freelancer.account });
    await escrow.write.submitMilestone([1n, 0n, "ipfs://logo"], { account: freelancer.account });
    await escrow.write.approveMilestone([1n, 0n], { account: client.account });
  }

  it("lets each side of a finished deal review the other once", async () => {
    await finish();
    await reviews.write.leaveReview([1n, 5, "Fast and clear."], { account: client.account });
    await reviews.write.leaveReview([1n, 4, "Paid on time."], { account: freelancer.account });

    const forFreelancer = await reviews.read.getReviewsFor([freelancer.account.address]);
    assert.equal(forFreelancer.length, 1);
    assert.equal(forFreelancer[0].rating, 5);
    assert.equal(getAddress(forFreelancer[0].reviewer), getAddress(client.account.address));
    assert.equal(forFreelancer[0].comment, "Fast and clear.");

    assert.equal(await reviews.read.ratingSum([client.account.address]), 4n);
    assert.equal(await reviews.read.ratingCount([client.account.address]), 1n);
    assert.equal((await reviews.read.getDealReviews([1n])).length, 2);
    assert.equal(await reviews.read.hasReviewed([1n, client.account.address]), true);

    await viem.assertions.revertWithCustomError(
      reviews.write.leaveReview([1n, 1, "Changed my mind"], { account: client.account }),
      reviews,
      "AlreadyReviewed",
    );
  });

  it("refuses reviews before the deal ends, from outsiders, and out of range", async () => {
    await viem.assertions.revertWithCustomError(
      reviews.write.leaveReview([1n, 5, ""], { account: client.account }),
      reviews,
      "DealNotCompleted",
    );
    await finish();
    await viem.assertions.revertWithCustomError(
      reviews.write.leaveReview([1n, 5, ""], { account: stranger.account }),
      reviews,
      "NotParty",
    );
    for (const rating of [0, 6]) {
      await viem.assertions.revertWithCustomError(
        reviews.write.leaveReview([1n, rating, ""], { account: client.account }),
        reviews,
        "InvalidRating",
      );
    }
    await viem.assertions.revertWithCustomError(
      reviews.write.leaveReview([1n, 5, "x".repeat(501)], { account: client.account }),
      reviews,
      "TextTooLong",
    );
  });
});
