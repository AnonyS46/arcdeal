import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import { network } from "hardhat";
import { getAddress, parseUnits, zeroAddress } from "viem";

const usd = (n: string) => parseUnits(n, 6);
const HOUR = 3600n;
const DAY = 24n * HOUR;

enum DealStatus { Open, Active, Completed, Cancelled }
enum MS { Pending, Submitted, Released, Disputed, Resolved, Refunded }

describe("ArcEscrow", async () => {
  const { viem, networkHelpers } = await network.create();
  const [owner, client, freelancer, arbiter, treasury, stranger] = await viem.getWalletClients();

  let usdc: Awaited<ReturnType<typeof deploy>>["usdc"];
  let escrow: Awaited<ReturnType<typeof deploy>>["escrow"];

  async function deploy() {
    const usdc = await viem.deployContract("MockStablecoin", ["USD Coin", "USDC"]);
    const escrow = await viem.deployContract("ArcEscrow", [
      owner.account.address,
      treasury.account.address,
      arbiter.account.address,
      100, // 1% fee
      [usdc.address],
    ]);
    await usdc.write.mint([client.account.address, usd("10000")]);
    await usdc.write.approve([escrow.address, usd("10000")], { account: client.account });
    return { usdc, escrow };
  }

  const bal = (a: `0x${string}`) => usdc.read.balanceOf([a]);
  const LISTING = { category: 1, level: 1, skills: "Figma, React" } as const;

  async function createDeal(amounts = [usd("100"), usd("300")]) {
    await escrow.write.createDeal(
      [
        freelancer.account.address,
        usdc.address,
        zeroAddress,
        24n * HOUR,
        30n * DAY,
        "Landing page",
        "Design + build",
        amounts.map((_, i) => `Milestone ${i + 1}`),
        amounts,
        LISTING,
      ],
      { account: client.account },
    );
    return await escrow.read.dealCount();
  }

  beforeEach(async () => {
    ({ usdc, escrow } = await deploy());
  });

  it("creates and funds a deal", async () => {
    const id = await createDeal();
    const d = await escrow.read.getDeal([id]);
    assert.equal(d.totalAmount, usd("400"));
    assert.equal(d.status, DealStatus.Open);
    assert.equal(d.deliveryPeriod, 30n * DAY);
    assert.equal(d.startedAt, 0n);
    assert.equal(getAddress(d.arbiter), getAddress(arbiter.account.address));
    assert.equal(await bal(escrow.address), usd("400"));
    assert.deepEqual(await escrow.read.getClientDeals([client.account.address]), [1n]);
    assert.deepEqual(await escrow.read.getFreelancerDeals([freelancer.account.address]), [1n]);
  });

  it("stores the listing and refuses one out of range", async () => {
    const id = await createDeal();
    const d = await escrow.read.getDeal([id]);
    assert.equal(d.category, LISTING.category);
    assert.equal(d.level, LISTING.level);
    assert.equal(d.skills, LISTING.skills);

    const args = (listing: { category: number; level: number; skills: string }) =>
      [zeroAddress, usdc.address, zeroAddress, 24n * HOUR, 30n * DAY, "t", "d", ["a"], [usd("1")], listing] as const;
    for (const bad of [
      { ...LISTING, category: 12 },
      { ...LISTING, level: 3 },
      { ...LISTING, skills: "x".repeat(301) },
    ]) {
      await viem.assertions.revertWithCustomError(
        escrow.write.createDeal(args(bad), { account: client.account }),
        escrow,
        "InvalidListing",
      );
    }
    // The limits themselves are allowed.
    await escrow.write.createDeal(args({ category: 11, level: 2, skills: "x".repeat(300) }), { account: client.account });
  });

  async function postJob(amounts = [usd("100"), usd("300")]) {
    await escrow.write.createDeal(
      [zeroAddress, usdc.address, zeroAddress, 24n * HOUR, 30n * DAY, "Logo", "Need a logo", amounts.map((_, i) => `M${i + 1}`), amounts, LISTING],
      { account: client.account },
    );
    return await escrow.read.dealCount();
  }

  describe("open jobs", () => {
    it("posts a funded job with no freelancer", async () => {
      const id = await postJob();
      const d = await escrow.read.getDeal([id]);
      assert.equal(d.freelancer, zeroAddress);
      assert.equal(d.status, DealStatus.Open);
      assert.deepEqual(await escrow.read.getJobs(), [id]);
      assert.equal(await bal(escrow.address), usd("400"));
    });

    it("freelancers apply, client hires one, then work can be submitted", async () => {
      const id = await postJob();
      await viem.assertions.revertWithCustomError(
        escrow.write.submitMilestone([id, 0n, "early"], { account: freelancer.account }),
        escrow,
        "NotFreelancer",
      );
      await escrow.write.submitProposal([id, "I have 5 years of logo work."], { account: freelancer.account });
      await escrow.write.submitProposal([id, "Pick me"], { account: stranger.account });
      const ps = await escrow.read.getProposals([id]);
      assert.equal(ps.length, 2);
      assert.equal(ps[0].letter, "I have 5 years of logo work.");
      assert.deepEqual(await escrow.read.getProposalDeals([freelancer.account.address]), [id]);
      assert.equal(await escrow.read.hasProposed([id, freelancer.account.address]), true);

      await escrow.write.hireFreelancer([id, 0n], { account: client.account });
      const d = await escrow.read.getDeal([id]);
      assert.equal(getAddress(d.freelancer), getAddress(freelancer.account.address));
      assert.equal(d.status, DealStatus.Active);
      assert.deepEqual(await escrow.read.getFreelancerDeals([freelancer.account.address]), [id]);

      await escrow.write.submitMilestone([id, 0n, "v1"], { account: freelancer.account });
      await escrow.write.approveMilestone([id, 0n], { account: client.account });
      assert.equal(await bal(freelancer.account.address), usd("99"));

      // The job is closed to new proposals; the losing applicant cannot act.
      await viem.assertions.revertWithCustomError(
        escrow.write.submitProposal([id, "late"], { account: treasury.account }),
        escrow,
        "NotOpenJob",
      );
      await viem.assertions.revertWithCustomError(
        escrow.write.submitMilestone([id, 1n, "x"], { account: stranger.account }),
        escrow,
        "NotFreelancer",
      );
    });

    it("guards proposals and hiring", async () => {
      const id = await postJob();
      await viem.assertions.revertWithCustomError(
        escrow.write.submitProposal([id, "self"], { account: client.account }),
        escrow,
        "InvalidAddress",
      );
      await viem.assertions.revertWithCustomError(
        escrow.write.submitProposal([id, "judge"], { account: arbiter.account }),
        escrow,
        "InvalidAddress",
      );
      await viem.assertions.revertWithCustomError(
        escrow.write.submitProposal([id, ""], { account: freelancer.account }),
        escrow,
        "InvalidProposal",
      );
      await escrow.write.submitProposal([id, "hi"], { account: freelancer.account });
      await viem.assertions.revertWithCustomError(
        escrow.write.submitProposal([id, "again"], { account: freelancer.account }),
        escrow,
        "AlreadyProposed",
      );
      await viem.assertions.revertWithCustomError(
        escrow.write.hireFreelancer([id, 0n], { account: stranger.account }),
        escrow,
        "NotClient",
      );
      await viem.assertions.revertWithCustomError(
        escrow.write.withdrawProposal([id, 0n], { account: stranger.account }),
        escrow,
        "NotFreelancer",
      );
      await escrow.write.withdrawProposal([id, 0n], { account: freelancer.account });
      await viem.assertions.revertWithCustomError(
        escrow.write.hireFreelancer([id, 0n], { account: client.account }),
        escrow,
        "InvalidProposal",
      );
      // acceptDeal is not a back door into an open job.
      await viem.assertions.revertWithCustomError(
        escrow.write.acceptDeal([id], { account: stranger.account }),
        escrow,
        "NotFreelancer",
      );
    });

    it("client can close an open job and get the money back", async () => {
      const before = await bal(client.account.address);
      const id = await postJob();
      await escrow.write.submitProposal([id, "hi"], { account: freelancer.account });
      await escrow.write.cancelDeal([id], { account: client.account });
      assert.equal(await bal(client.account.address), before);
      await viem.assertions.revertWithCustomError(
        escrow.write.hireFreelancer([id, 0n], { account: client.account }),
        escrow,
        "NotOpenJob",
      );
    });
  });

  it("rejects bad inputs", async () => {
    const base = [usdc.address, zeroAddress, 24n * HOUR, 30n * DAY, "t", "d", ["a"], [usd("1")]] as const;
    await viem.assertions.revertWithCustomError(
      escrow.write.createDeal([client.account.address, ...base, LISTING], { account: client.account }),
      escrow,
      "InvalidAddress",
    );
    await viem.assertions.revertWithCustomError(
      escrow.write.createDeal(
        [freelancer.account.address, stranger.account.address, zeroAddress, 24n * HOUR, 30n * DAY, "t", "d", ["a"], [usd("1")], LISTING],
        { account: client.account },
      ),
      escrow,
      "TokenNotAllowed",
    );
    await viem.assertions.revertWithCustomError(
      escrow.write.createDeal(
        [freelancer.account.address, usdc.address, zeroAddress, 60n, 30n * DAY, "t", "d", ["a"], [usd("1")], LISTING],
        { account: client.account },
      ),
      escrow,
      "InvalidReviewPeriod",
    );
    for (const delivery of [60n, 366n * DAY]) {
      await viem.assertions.revertWithCustomError(
        escrow.write.createDeal(
          [freelancer.account.address, usdc.address, zeroAddress, 24n * HOUR, delivery, "t", "d", ["a"], [usd("1")], LISTING],
          { account: client.account },
        ),
        escrow,
        "InvalidDeliveryPeriod",
      );
    }
    await viem.assertions.revertWithCustomError(
      escrow.write.createDeal(
        [freelancer.account.address, usdc.address, zeroAddress, 24n * HOUR, 30n * DAY, "t", "d", ["a", "b"], [usd("1")], LISTING],
        { account: client.account },
      ),
      escrow,
      "InvalidMilestones",
    );
  });

  it("no text kept with a deal may be longer than 4,000 bytes", async () => {
    const limit = "x".repeat(4000);
    const over = "x".repeat(4001);
    const make = (title: string, description: string, milestone: string) =>
      escrow.write.createDeal(
        [freelancer.account.address, usdc.address, zeroAddress, 24n * HOUR, 30n * DAY, title, description, [milestone], [usd("100")], LISTING],
        { account: client.account },
      );

    await viem.assertions.revertWithCustomError(make(over, "d", "m"), escrow, "TextTooLong");
    await viem.assertions.revertWithCustomError(make("t", over, "m"), escrow, "TextTooLong");
    await viem.assertions.revertWithCustomError(make("t", "d", over), escrow, "TextTooLong");
    // The limit counts bytes, so accented text runs out sooner than plain text.
    await viem.assertions.revertWithCustomError(make("t", "ệ".repeat(1334), "m"), escrow, "TextTooLong");

    await make(limit, limit, limit);
    const id = await escrow.read.dealCount();
    await escrow.write.acceptDeal([id], { account: freelancer.account });

    await viem.assertions.revertWithCustomError(
      escrow.write.submitMilestone([id, 0n, over], { account: freelancer.account }),
      escrow,
      "TextTooLong",
    );
    await escrow.write.submitMilestone([id, 0n, limit], { account: freelancer.account });
    await viem.assertions.revertWithCustomError(
      escrow.write.requestRevision([id, 0n, over], { account: client.account }),
      escrow,
      "TextTooLong",
    );
    await viem.assertions.revertWithCustomError(
      escrow.write.openDispute([id, 0n, over], { account: client.account }),
      escrow,
      "TextTooLong",
    );
    // A refused text changes nothing: the milestone is still waiting for review.
    const [m] = await escrow.read.getMilestones([id]);
    assert.equal(m.status, MS.Submitted);
    assert.equal(m.revisions, 0);
    assert.equal(m.deliverable.length, 4000);
    await escrow.write.requestRevision([id, 0n, limit], { account: client.account });
  });

  it("client can cancel before acceptance and gets a full refund", async () => {
    const before = await bal(client.account.address);
    const id = await createDeal();
    await escrow.write.cancelDeal([id], { account: client.account });
    assert.equal(await bal(client.account.address), before);
    assert.equal((await escrow.read.getDeal([id])).status, DealStatus.Cancelled);
  });

  it("freelancer can decline; client cannot cancel after acceptance", async () => {
    const id = await createDeal();
    await escrow.write.cancelDeal([id], { account: freelancer.account });
    assert.equal((await escrow.read.getDeal([id])).status, DealStatus.Cancelled);

    const id2 = await createDeal();
    await escrow.write.acceptDeal([id2], { account: freelancer.account });
    await viem.assertions.revertWithCustomError(
      escrow.write.cancelDeal([id2], { account: client.account }),
      escrow,
      "WrongDealStatus",
    );
  });

  it("happy path: submit, approve, complete with fee", async () => {
    const id = await createDeal();
    await escrow.write.acceptDeal([id], { account: freelancer.account });

    await escrow.write.submitMilestone([id, 0n, "ipfs://v1"], { account: freelancer.account });
    await escrow.write.approveMilestone([id, 0n], { account: client.account });
    assert.equal(await bal(freelancer.account.address), usd("99"));
    assert.equal(await bal(treasury.account.address), usd("1"));

    await escrow.write.submitMilestone([id, 1n, "ipfs://v2"], { account: freelancer.account });
    await escrow.write.approveMilestone([id, 1n], { account: client.account });

    assert.equal(await bal(freelancer.account.address), usd("396"));
    assert.equal(await bal(treasury.account.address), usd("4"));
    assert.equal(await bal(escrow.address), 0n);
    const d = await escrow.read.getDeal([id]);
    assert.equal(d.status, DealStatus.Completed);
    const ms = await escrow.read.getMilestones([id]);
    assert.equal(ms[1].deliverable, "ipfs://v2");
    assert.equal(ms[1].status, MS.Released);
  });

  it("only the right party can act", async () => {
    const id = await createDeal();
    await viem.assertions.revertWithCustomError(
      escrow.write.acceptDeal([id], { account: stranger.account }),
      escrow,
      "NotFreelancer",
    );
    await escrow.write.acceptDeal([id], { account: freelancer.account });
    await viem.assertions.revertWithCustomError(
      escrow.write.approveMilestone([id, 0n], { account: freelancer.account }),
      escrow,
      "NotClient",
    );
    await viem.assertions.revertWithCustomError(
      escrow.write.openDispute([id, 0n, "x"], { account: stranger.account }),
      escrow,
      "NotParty",
    );
    await viem.assertions.revertWithCustomError(
      escrow.read.getDeal([99n]),
      escrow,
      "DealNotFound",
    );
  });

  it("revision sends a milestone back to pending", async () => {
    const id = await createDeal();
    await escrow.write.acceptDeal([id], { account: freelancer.account });
    await escrow.write.submitMilestone([id, 0n, "v1"], { account: freelancer.account });
    await escrow.write.requestRevision([id, 0n, "fix colors"], { account: client.account });
    let ms = await escrow.read.getMilestones([id]);
    assert.equal(ms[0].status, MS.Pending);
    assert.equal(ms[0].revisions, 1);
    await escrow.write.submitMilestone([id, 0n, "v2"], { account: freelancer.account });
    ms = await escrow.read.getMilestones([id]);
    assert.equal(ms[0].deliverable, "v2");
  });

  it("a milestone allows three change requests, then the client pays or disputes", async () => {
    const id = await createDeal();
    await escrow.write.acceptDeal([id], { account: freelancer.account });
    for (let round = 1; round <= 3; round++) {
      await escrow.write.submitMilestone([id, 0n, `v${round}`], { account: freelancer.account });
      await escrow.write.requestRevision([id, 0n, "again"], { account: client.account });
    }
    await escrow.write.submitMilestone([id, 0n, "v4"], { account: freelancer.account });
    await viem.assertions.revertWithCustomError(
      escrow.write.requestRevision([id, 0n, "once more"], { account: client.account }),
      escrow,
      "TooManyRevisions",
    );
    assert.equal((await escrow.read.getMilestones([id]))[0].revisions, 3);

    // The limit is per milestone, and the client's other two options stay open.
    await escrow.write.submitMilestone([id, 1n, "v1"], { account: freelancer.account });
    await escrow.write.requestRevision([id, 1n, "fix"], { account: client.account });
    await escrow.write.approveMilestone([id, 0n], { account: client.account });
    assert.equal(await bal(freelancer.account.address), usd("99"));
  });

  it("the client cannot object once the review window has lapsed", async () => {
    const id = await createDeal();
    await escrow.write.acceptDeal([id], { account: freelancer.account });
    await escrow.write.submitMilestone([id, 0n, "v1"], { account: freelancer.account });
    await networkHelpers.time.increase(24 * 3600);

    await viem.assertions.revertWithCustomError(
      escrow.write.requestRevision([id, 0n, "too late"], { account: client.account }),
      escrow,
      "ReviewPeriodOver",
    );
    await viem.assertions.revertWithCustomError(
      escrow.write.openDispute([id, 0n, "too late"], { account: client.account }),
      escrow,
      "ReviewPeriodOver",
    );
    // Work that was never delivered can still be disputed, and the payment is claimable.
    await escrow.write.openDispute([id, 1n, "nothing delivered"], { account: client.account });
    await escrow.write.claimMilestone([id, 0n], { account: freelancer.account });
    assert.equal(await bal(freelancer.account.address), usd("99"));
  });

  it("the freelancer can dispute at any time; the client can inside the window", async () => {
    const id = await createDeal();
    await escrow.write.acceptDeal([id], { account: freelancer.account });
    await escrow.write.submitMilestone([id, 0n, "v1"], { account: freelancer.account });
    await escrow.write.submitMilestone([id, 1n, "v1"], { account: freelancer.account });
    await escrow.write.openDispute([id, 0n, "not what we agreed"], { account: client.account });
    await networkHelpers.time.increase(24 * 3600);
    await escrow.write.openDispute([id, 1n, "client went quiet"], { account: freelancer.account });
    const ms = await escrow.read.getMilestones([id]);
    assert.equal(ms[0].status, MS.Disputed);
    assert.equal(ms[1].status, MS.Disputed);
  });

  it("freelancer can claim after the review period lapses", async () => {
    const id = await createDeal();
    await escrow.write.acceptDeal([id], { account: freelancer.account });
    await escrow.write.submitMilestone([id, 0n, "v1"], { account: freelancer.account });
    await viem.assertions.revertWithCustomError(
      escrow.write.claimMilestone([id, 0n], { account: freelancer.account }),
      escrow,
      "ReviewPeriodNotOver",
    );
    await networkHelpers.time.increase(24 * 3600);
    await escrow.write.claimMilestone([id, 0n], { account: freelancer.account });
    assert.equal(await bal(freelancer.account.address), usd("99"));
  });

  describe("delivery deadline", () => {
    const THIRTY_DAYS = 30 * 24 * 3600;

    it("the client takes back a milestone that was not delivered in time", async () => {
      const before = await bal(client.account.address);
      const id = await createDeal();
      await escrow.write.acceptDeal([id], { account: freelancer.account });
      assert.ok((await escrow.read.getDeal([id])).startedAt > 0n);
      await escrow.write.submitMilestone([id, 0n, "v1"], { account: freelancer.account });

      await viem.assertions.revertWithCustomError(
        escrow.write.reclaimMilestone([id, 1n], { account: client.account }),
        escrow,
        "DeadlineNotReached",
      );
      await networkHelpers.time.increase(THIRTY_DAYS + 1);
      await viem.assertions.revertWithCustomError(
        escrow.write.reclaimMilestone([id, 1n], { account: freelancer.account }),
        escrow,
        "NotClient",
      );
      // Delivered work is never reclaimable, however late the client looks at it.
      await viem.assertions.revertWithCustomError(
        escrow.write.reclaimMilestone([id, 0n], { account: client.account }),
        escrow,
        "WrongMilestoneStatus",
      );

      await escrow.write.reclaimMilestone([id, 1n], { account: client.account });
      assert.equal((await escrow.read.getMilestones([id]))[1].status, MS.Refunded);
      assert.equal(await bal(client.account.address), before - usd("100"));

      await escrow.write.claimMilestone([id, 0n], { account: freelancer.account });
      assert.equal(await bal(freelancer.account.address), usd("99"));
      assert.equal(await bal(escrow.address), 0n);
      assert.equal((await escrow.read.getDeal([id])).status, DealStatus.Completed);
    });

    it("a late delivery is accepted until the client takes the money back", async () => {
      const id = await createDeal([usd("100")]);
      await escrow.write.acceptDeal([id], { account: freelancer.account });
      await networkHelpers.time.increase(THIRTY_DAYS + 1);
      await escrow.write.submitMilestone([id, 0n, "late but done"], { account: freelancer.account });
      await viem.assertions.revertWithCustomError(
        escrow.write.reclaimMilestone([id, 0n], { account: client.account }),
        escrow,
        "WrongMilestoneStatus",
      );
      await escrow.write.approveMilestone([id, 0n], { account: client.account });
      assert.equal(await bal(freelancer.account.address), usd("99"));
    });

    it("the clock starts at hiring, not when the job was posted", async () => {
      const id = await postJob([usd("100")]);
      await networkHelpers.time.increase(THIRTY_DAYS + 1);
      await escrow.write.submitProposal([id, "hi"], { account: freelancer.account });
      await escrow.write.hireFreelancer([id, 0n], { account: client.account });
      await viem.assertions.revertWithCustomError(
        escrow.write.reclaimMilestone([id, 0n], { account: client.account }),
        escrow,
        "DeadlineNotReached",
      );
      await networkHelpers.time.increase(THIRTY_DAYS + 1);
      await escrow.write.reclaimMilestone([id, 0n], { account: client.account });
      assert.equal((await escrow.read.getDeal([id])).status, DealStatus.Completed);
    });

    it("a change request near the deadline leaves time to redo the work", async () => {
      const id = await createDeal([usd("100")]);
      await escrow.write.acceptDeal([id], { account: freelancer.account });
      await networkHelpers.time.increase(THIRTY_DAYS - 3600);
      await escrow.write.submitMilestone([id, 0n, "v1"], { account: freelancer.account });
      await escrow.write.requestRevision([id, 0n, "redo"], { account: client.account });
      assert.ok((await escrow.read.getMilestones([id]))[0].dueAt > 0n);

      // Two hours later the deal's own deadline has passed, but this milestone's has not.
      await networkHelpers.time.increase(2 * 3600);
      await viem.assertions.revertWithCustomError(
        escrow.write.reclaimMilestone([id, 0n], { account: client.account }),
        escrow,
        "DeadlineNotReached",
      );
      await networkHelpers.time.increase(24 * 3600);
      await escrow.write.reclaimMilestone([id, 0n], { account: client.account });
    });

    it("an early change request does not move the deadline", async () => {
      const id = await createDeal([usd("100")]);
      await escrow.write.acceptDeal([id], { account: freelancer.account });
      await escrow.write.submitMilestone([id, 0n, "v1"], { account: freelancer.account });
      await escrow.write.requestRevision([id, 0n, "redo"], { account: client.account });
      assert.equal((await escrow.read.getMilestones([id]))[0].dueAt, 0n);
    });
  });

  it("freelancer refund completes the deal", async () => {
    const before = await bal(client.account.address);
    const id = await createDeal([usd("50")]);
    await escrow.write.acceptDeal([id], { account: freelancer.account });
    await escrow.write.refundMilestone([id, 0n], { account: freelancer.account });
    assert.equal(await bal(client.account.address), before);
    assert.equal((await escrow.read.getDeal([id])).status, DealStatus.Completed);
  });

  it("arbiter splits a disputed milestone", async () => {
    const clientStart = await bal(client.account.address);
    const id = await createDeal([usd("1000")]);
    await escrow.write.acceptDeal([id], { account: freelancer.account });
    await escrow.write.submitMilestone([id, 0n, "v1"], { account: freelancer.account });
    await escrow.write.openDispute([id, 0n, "incomplete"], { account: client.account });
    assert.ok((await escrow.read.getMilestones([id]))[0].disputedAt > 0n);

    // A disputed milestone is out of the normal flow until it is settled.
    await viem.assertions.revertWithCustomError(
      escrow.write.requestRevision([id, 0n, "redo"], { account: client.account }),
      escrow,
      "WrongMilestoneStatus",
    );
    await viem.assertions.revertWithCustomError(
      escrow.write.claimMilestone([id, 0n], { account: freelancer.account }),
      escrow,
      "WrongMilestoneStatus",
    );
    await viem.assertions.revertWithCustomError(
      escrow.write.resolveDispute([id, 0n, 6000], { account: client.account }),
      escrow,
      "NotArbiter",
    );

    await escrow.write.resolveDispute([id, 0n, 6000], { account: arbiter.account });
    // 600 gross to freelancer, 1% fee = 6
    assert.equal(await bal(freelancer.account.address), usd("594"));
    assert.equal(await bal(treasury.account.address), usd("6"));
    assert.equal(await bal(client.account.address), clientStart - usd("600"));
    assert.equal(await bal(escrow.address), 0n);
    const d = await escrow.read.getDeal([id]);
    assert.equal(d.status, DealStatus.Completed);
    assert.equal(d.releasedAmount + d.refundedAmount, d.totalAmount);
  });

  describe("dispute deadline", () => {
    const FOURTEEN_DAYS = 14 * 24 * 3600;

    it("a dispute the arbiter leaves unanswered is split evenly", async () => {
      const clientStart = await bal(client.account.address);
      const id = await createDeal([usd("1000")]);
      await escrow.write.acceptDeal([id], { account: freelancer.account });
      await escrow.write.submitMilestone([id, 0n, "v1"], { account: freelancer.account });
      await escrow.write.openDispute([id, 0n, "incomplete"], { account: client.account });

      await viem.assertions.revertWithCustomError(
        escrow.write.settleExpiredDispute([id, 0n], { account: freelancer.account }),
        escrow,
        "DisputePeriodNotOver",
      );
      await networkHelpers.time.increase(FOURTEEN_DAYS);
      await viem.assertions.revertWithCustomError(
        escrow.write.settleExpiredDispute([id, 0n], { account: stranger.account }),
        escrow,
        "NotParty",
      );
      await viem.assertions.revertWithCustomError(
        escrow.write.settleExpiredDispute([id, 0n], { account: arbiter.account }),
        escrow,
        "NotParty",
      );

      await escrow.write.settleExpiredDispute([id, 0n], { account: freelancer.account });
      // 500 gross to the freelancer, 1% fee = 5
      assert.equal(await bal(freelancer.account.address), usd("495"));
      assert.equal(await bal(treasury.account.address), usd("5"));
      assert.equal(await bal(client.account.address), clientStart - usd("500"));
      assert.equal(await bal(escrow.address), 0n);
      assert.equal((await escrow.read.getMilestones([id]))[0].status, MS.Resolved);
      assert.equal((await escrow.read.getDeal([id])).status, DealStatus.Completed);

      await viem.assertions.revertWithCustomError(
        escrow.write.resolveDispute([id, 0n, 10000], { account: arbiter.account }),
        escrow,
        "WrongMilestoneStatus",
      );
    });

    it("the arbiter can still rule late, as long as nobody has split it", async () => {
      const id = await createDeal([usd("1000")]);
      await escrow.write.acceptDeal([id], { account: freelancer.account });
      await escrow.write.openDispute([id, 0n, "client is unreachable"], { account: freelancer.account });
      await networkHelpers.time.increase(FOURTEEN_DAYS + 3600);
      await escrow.write.resolveDispute([id, 0n, 10000], { account: arbiter.account });
      assert.equal(await bal(freelancer.account.address), usd("990"));
      await viem.assertions.revertWithCustomError(
        escrow.write.settleExpiredDispute([id, 0n], { account: client.account }),
        escrow,
        "WrongMilestoneStatus",
      );
    });

    it("either side can give way and end a dispute without the arbiter", async () => {
      const clientStart = await bal(client.account.address);
      const id = await createDeal();
      await escrow.write.acceptDeal([id], { account: freelancer.account });
      await escrow.write.submitMilestone([id, 0n, "v1"], { account: freelancer.account });
      await escrow.write.openDispute([id, 0n, "not sure"], { account: client.account });
      await escrow.write.openDispute([id, 1n, "scope changed"], { account: freelancer.account });

      // Each side can only give way, never take: the roles are not interchangeable.
      await viem.assertions.revertWithCustomError(
        escrow.write.approveMilestone([id, 0n], { account: freelancer.account }),
        escrow,
        "NotClient",
      );
      await viem.assertions.revertWithCustomError(
        escrow.write.refundMilestone([id, 1n], { account: client.account }),
        escrow,
        "NotFreelancer",
      );

      await escrow.write.approveMilestone([id, 0n], { account: client.account });
      assert.equal(await bal(freelancer.account.address), usd("99"));
      await escrow.write.refundMilestone([id, 1n], { account: freelancer.account });
      assert.equal(await bal(client.account.address), clientStart - usd("100"));

      const ms = await escrow.read.getMilestones([id]);
      assert.equal(ms[0].status, MS.Released);
      assert.equal(ms[1].status, MS.Refunded);
      assert.equal((await escrow.read.getDeal([id])).status, DealStatus.Completed);
    });
  });

  describe("held payments", () => {
    it("a blocked freelancer does not stop the payout; the money waits for them", async () => {
      const id = await createDeal([usd("100")]);
      await escrow.write.acceptDeal([id], { account: freelancer.account });
      await usdc.write.setBlocked([freelancer.account.address, true]);

      const tx = escrow.write.approveMilestone([id, 0n], { account: client.account });
      await viem.assertions.emitWithArgs(tx, escrow, "PaymentHeld", [
        id,
        getAddress(usdc.address),
        getAddress(freelancer.account.address),
        usd("99"),
      ]);

      // The deal is settled and the fee went out; only the freelancer's part is held.
      assert.equal((await escrow.read.getDeal([id])).status, DealStatus.Completed);
      assert.equal(await bal(treasury.account.address), usd("1"));
      assert.equal(await bal(freelancer.account.address), 0n);
      assert.equal(await bal(escrow.address), usd("99"));
      assert.equal(await escrow.read.owed([usdc.address, freelancer.account.address]), usd("99"));

      // Still blocked: the withdrawal fails and the money stays recorded.
      await viem.assertions.revertWithCustomError(
        escrow.write.withdraw([usdc.address], { account: freelancer.account }),
        usdc,
        "AccountBlocked",
      );
      assert.equal(await escrow.read.owed([usdc.address, freelancer.account.address]), usd("99"));

      await usdc.write.setBlocked([freelancer.account.address, false]);
      await viem.assertions.emitWithArgs(
        escrow.write.withdraw([usdc.address], { account: freelancer.account }),
        escrow,
        "PaymentWithdrawn",
        [getAddress(usdc.address), getAddress(freelancer.account.address), usd("99")],
      );
      assert.equal(await bal(freelancer.account.address), usd("99"));
      assert.equal(await bal(escrow.address), 0n);
      assert.equal(await escrow.read.owed([usdc.address, freelancer.account.address]), 0n);
      await viem.assertions.revertWithCustomError(
        escrow.write.withdraw([usdc.address], { account: freelancer.account }),
        escrow,
        "NothingToWithdraw",
      );
    });

    it("a blocked client does not stop the freelancer's share of a dispute", async () => {
      const clientStart = await bal(client.account.address);
      const id = await createDeal([usd("1000")]);
      await escrow.write.acceptDeal([id], { account: freelancer.account });
      await escrow.write.openDispute([id, 0n, "client is unreachable"], { account: freelancer.account });
      await usdc.write.setBlocked([client.account.address, true]);

      await escrow.write.resolveDispute([id, 0n, 6000], { account: arbiter.account });
      assert.equal(await bal(freelancer.account.address), usd("594"));
      assert.equal(await bal(treasury.account.address), usd("6"));
      assert.equal(await escrow.read.owed([usdc.address, client.account.address]), usd("400"));
      assert.equal(await bal(escrow.address), usd("400"));
      assert.equal((await escrow.read.getDeal([id])).status, DealStatus.Completed);

      // Nobody else can take it, and it can only go to the account it belongs to.
      await viem.assertions.revertWithCustomError(
        escrow.write.withdraw([usdc.address], { account: stranger.account }),
        escrow,
        "NothingToWithdraw",
      );
      await usdc.write.setBlocked([client.account.address, false]);
      await escrow.write.withdraw([usdc.address], { account: client.account });
      assert.equal(await bal(client.account.address), clientStart - usd("600"));
      assert.equal(await bal(escrow.address), 0n);
    });

    it("refunds, cancellations and fees are held the same way", async () => {
      const clientStart = await bal(client.account.address);

      // A deal cancelled while the client is blocked.
      const cancelled = await createDeal([usd("50")]);
      await usdc.write.setBlocked([client.account.address, true]);
      await escrow.write.cancelDeal([cancelled], { account: freelancer.account });
      assert.equal((await escrow.read.getDeal([cancelled])).status, DealStatus.Cancelled);
      assert.equal(await escrow.read.owed([usdc.address, client.account.address]), usd("50"));
      await usdc.write.setBlocked([client.account.address, false]);

      // A milestone the freelancer gives back, and one the client takes back late.
      const id = await createDeal([usd("100"), usd("300"), usd("200")]);
      await escrow.write.acceptDeal([id], { account: freelancer.account });
      await usdc.write.setBlocked([client.account.address, true]);
      await escrow.write.refundMilestone([id, 0n], { account: freelancer.account });
      await networkHelpers.time.increase(31 * 24 * 3600);
      await escrow.write.reclaimMilestone([id, 1n], { account: client.account });
      assert.equal(await escrow.read.owed([usdc.address, client.account.address]), usd("450"));

      // The last milestone is paid while the fee recipient is blocked.
      await usdc.write.setBlocked([treasury.account.address, true]);
      await escrow.write.approveMilestone([id, 2n], { account: client.account });
      assert.equal(await bal(freelancer.account.address), usd("198"));
      assert.equal(await escrow.read.owed([usdc.address, treasury.account.address]), usd("2"));
      assert.equal((await escrow.read.getDeal([id])).status, DealStatus.Completed);
      // Everything the escrow still holds is owed to someone.
      assert.equal(await bal(escrow.address), usd("452"));

      await usdc.write.setBlocked([client.account.address, false]);
      await usdc.write.setBlocked([treasury.account.address, false]);
      await escrow.write.withdraw([usdc.address], { account: client.account });
      await escrow.write.withdraw([usdc.address], { account: treasury.account });
      assert.equal(await bal(client.account.address), clientStart - usd("200"));
      assert.equal(await bal(treasury.account.address), usd("2"));
      assert.equal(await bal(escrow.address), 0n);
    });
  });

  describe("arbiters", () => {
    const dealWith = (arb: `0x${string}`) =>
      escrow.write.createDeal(
        [freelancer.account.address, usdc.address, arb, 24n * HOUR, 30n * DAY, "t", "d", ["a"], [usd("100")], LISTING],
        { account: client.account },
      );

    it("a deal can only name an arbiter the platform has approved", async () => {
      await viem.assertions.revertWithCustomError(dealWith(stranger.account.address), escrow, "ArbiterNotAllowed");

      await viem.assertions.revertWithCustomError(
        escrow.write.setArbiterAllowed([stranger.account.address, true], { account: client.account }),
        escrow,
        "OwnableUnauthorizedAccount",
      );
      await viem.assertions.revertWithCustomError(
        escrow.write.setArbiterAllowed([zeroAddress, true]),
        escrow,
        "InvalidAddress",
      );
      await escrow.write.setArbiterAllowed([stranger.account.address, true]);
      await dealWith(stranger.account.address);
      const id = await escrow.read.dealCount();
      assert.equal(getAddress((await escrow.read.getDeal([id])).arbiter), getAddress(stranger.account.address));
      assert.deepEqual(await escrow.read.getArbiterDeals([stranger.account.address]), [id]);

      // Naming the default arbiter outright is the same as leaving the field empty.
      await dealWith(arbiter.account.address);

      // Being approved does not let an arbiter also be one of the two parties.
      await escrow.write.setArbiterAllowed([freelancer.account.address, true]);
      await viem.assertions.revertWithCustomError(dealWith(freelancer.account.address), escrow, "InvalidAddress");
      await escrow.write.setArbiterAllowed([client.account.address, true]);
      await viem.assertions.revertWithCustomError(dealWith(client.account.address), escrow, "InvalidAddress");
    });

    it("removing an arbiter stops new deals but not the ones they already hold", async () => {
      await escrow.write.setArbiterAllowed([stranger.account.address, true]);
      await dealWith(stranger.account.address);
      const id = await escrow.read.dealCount();
      await escrow.write.setArbiterAllowed([stranger.account.address, false]);
      await viem.assertions.revertWithCustomError(dealWith(stranger.account.address), escrow, "ArbiterNotAllowed");

      await escrow.write.acceptDeal([id], { account: freelancer.account });
      await escrow.write.openDispute([id, 0n, "late"], { account: client.account });
      await escrow.write.resolveDispute([id, 0n, 5000], { account: stranger.account });
      assert.equal((await escrow.read.getMilestones([id]))[0].status, MS.Resolved);
    });
  });

  describe("pause and ownership", () => {
    it("a pause stops new deals and new starts, never the way out", async () => {
      const open = await createDeal([usd("100")]);
      const job = await postJob([usd("50")]);
      await escrow.write.submitProposal([job, "I can do this"], { account: freelancer.account });
      const active = await createDeal([usd("100"), usd("300")]);
      await escrow.write.acceptDeal([active], { account: freelancer.account });

      await viem.assertions.revertWithCustomError(
        escrow.write.pause({ account: stranger.account }),
        escrow,
        "OwnableUnauthorizedAccount",
      );
      await escrow.write.pause();
      assert.equal(await escrow.read.paused(), true);

      await viem.assertions.revertWithCustomError(
        escrow.write.createDeal(
          [freelancer.account.address, usdc.address, zeroAddress, 24n * HOUR, 30n * DAY, "t", "d", ["a"], [usd("1")], LISTING],
          { account: client.account },
        ),
        escrow,
        "EnforcedPause",
      );
      await viem.assertions.revertWithCustomError(
        escrow.write.acceptDeal([open], { account: freelancer.account }),
        escrow,
        "EnforcedPause",
      );
      await viem.assertions.revertWithCustomError(
        escrow.write.submitProposal([job, "me too"], { account: stranger.account }),
        escrow,
        "EnforcedPause",
      );
      await viem.assertions.revertWithCustomError(
        escrow.write.hireFreelancer([job, 0n], { account: client.account }),
        escrow,
        "EnforcedPause",
      );

      // Work in progress carries on to the end.
      await escrow.write.submitMilestone([active, 0n, "v1"], { account: freelancer.account });
      await escrow.write.requestRevision([active, 0n, "tighten it"], { account: client.account });
      await escrow.write.submitMilestone([active, 0n, "v2"], { account: freelancer.account });
      await escrow.write.approveMilestone([active, 0n], { account: client.account });
      await escrow.write.openDispute([active, 1n, "scope changed"], { account: freelancer.account });
      await escrow.write.resolveDispute([active, 1n, 5000], { account: arbiter.account });
      assert.equal((await escrow.read.getDeal([active])).status, DealStatus.Completed);

      // Money that had not started work goes back to the client.
      await escrow.write.withdrawProposal([job, 0n], { account: freelancer.account });
      await escrow.write.cancelDeal([job], { account: client.account });
      await escrow.write.cancelDeal([open], { account: client.account });
      assert.equal(await bal(escrow.address), 0n);

      await viem.assertions.revertWithCustomError(
        escrow.write.unpause({ account: stranger.account }),
        escrow,
        "OwnableUnauthorizedAccount",
      );
      await escrow.write.unpause();
      await createDeal();
    });

    it("held payments can be withdrawn during a pause", async () => {
      const id = await createDeal([usd("100")]);
      await escrow.write.acceptDeal([id], { account: freelancer.account });
      await usdc.write.setBlocked([freelancer.account.address, true]);
      await escrow.write.pause();
      await escrow.write.approveMilestone([id, 0n], { account: client.account });
      await usdc.write.setBlocked([freelancer.account.address, false]);
      await escrow.write.withdraw([usdc.address], { account: freelancer.account });
      assert.equal(await bal(freelancer.account.address), usd("99"));
    });

    it("ownership moves in two steps and cannot be given up", async () => {
      await escrow.write.transferOwnership([stranger.account.address]);
      // Nothing changes until the new owner accepts.
      assert.equal(getAddress(await escrow.read.owner()), getAddress(owner.account.address));
      assert.equal(getAddress(await escrow.read.pendingOwner()), getAddress(stranger.account.address));
      await viem.assertions.revertWithCustomError(
        escrow.write.pause({ account: stranger.account }),
        escrow,
        "OwnableUnauthorizedAccount",
      );
      await viem.assertions.revertWithCustomError(
        escrow.write.acceptOwnership({ account: client.account }),
        escrow,
        "OwnableUnauthorizedAccount",
      );

      await escrow.write.acceptOwnership({ account: stranger.account });
      assert.equal(getAddress(await escrow.read.owner()), getAddress(stranger.account.address));
      await viem.assertions.revertWithCustomError(escrow.write.pause(), escrow, "OwnableUnauthorizedAccount");
      await escrow.write.pause({ account: stranger.account });

      await viem.assertions.revertWithCustomError(
        escrow.read.renounceOwnership({ account: stranger.account.address }),
        escrow,
        "RenounceDisabled",
      );
      assert.equal(getAddress(await escrow.read.owner()), getAddress(stranger.account.address));
    });
  });

  it("fee changes do not affect existing deals; fee is capped", async () => {
    const id = await createDeal([usd("100")]);
    await escrow.write.setFeeBps([500]);
    await escrow.write.acceptDeal([id], { account: freelancer.account });
    await escrow.write.approveMilestone([id, 0n], { account: client.account });
    assert.equal(await bal(freelancer.account.address), usd("99"));

    await viem.assertions.revertWithCustomError(escrow.write.setFeeBps([1001]), escrow, "InvalidFee");
    await viem.assertions.revertWithCustomError(
      escrow.write.setFeeBps([0], { account: stranger.account }),
      escrow,
      "OwnableUnauthorizedAccount",
    );
  });
});
