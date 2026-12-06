"use client";

import Link from "next/link";
import { Fragment, useEffect, useState, type ReactNode } from "react";
import { zeroAddress } from "viem";
import { useAccount, usePublicClient, useReadContract } from "wagmi";
import { escrowAbi } from "@/config/abi";
import { explorerAddress } from "@/config/chains";
import { deployment } from "@/config/contracts";
import { DealStatus, duration, figure, money, MS_STATUS, MsStatus, sameAddr, short, symbol } from "@/lib/format";
import { useTx } from "@/lib/useTx";
import { ChequeFace, TrustBar, type Segment, type SegmentState } from "./Cheque";
import { Icon } from "./Icon";
import { NotDeployed } from "./NotDeployed";
import { JobProposals } from "./Proposals";
import { Badge, Button, inputCls, TxStatus } from "./ui";

type Activity = { key: string; block: bigint; text: string };
type Milestone = { amount: bigint; submittedAt: bigint; status: number; description: string; deliverable: string };

const MS_SEGMENT: Record<number, SegmentState> = {
  [MsStatus.Pending]: "held",
  [MsStatus.Submitted]: "review",
  [MsStatus.Released]: "cleared",
  [MsStatus.Disputed]: "disputed",
  [MsStatus.Resolved]: "settled",
  [MsStatus.Refunded]: "returned",
};

export function DealDetail({ id }: { id: string }) {
  const dealId = /^\d+$/.test(id) ? BigInt(id) : 0n;
  const { address } = useAccount();
  const tx = useTx();
  const escrow = deployment?.escrow;

  const deal = useReadContract({ address: escrow, abi: escrowAbi, functionName: "getDeal", args: [dealId], query: { enabled: !!escrow && dealId > 0n } });
  const milestones = useReadContract({ address: escrow, abi: escrowAbi, functionName: "getMilestones", args: [dealId], query: { enabled: !!escrow && dealId > 0n } });
  const activity = useActivity(dealId, deal.dataUpdatedAt);

  // Re-render every 15s so review-period countdowns stay current.
  // Starts at 0 and is set after mount, so prerendering never reads the clock.
  const [now, setNow] = useState(0);
  useEffect(() => {
    const tick = () => setNow(Math.floor(Date.now() / 1000));
    tick();
    const t = setInterval(tick, 15000);
    return () => clearInterval(t);
  }, []);

  if (!deployment) return <NotDeployed />;
  if (deal.isLoading) return <DetailSkeleton />;
  if (!deal.data)
    return (
      <div className="space-y-4">
        <BackLink />
        <div className="rounded-md border border-rule bg-sheet p-5">
          <p className="font-semibold">Deal {id} does not exist on this network.</p>
          <p className="mt-1 text-sm text-ink-2">Check the link, or open the deal from your list.</p>
        </div>
      </div>
    );

  const d = deal.data;
  const ms = (milestones.data ?? []) as readonly Milestone[];
  const isClient = sameAddr(address, d.client);
  const isFreelancer = sameAddr(address, d.freelancer);
  const isArbiter = sameAddr(address, d.arbiter);
  const base = { address: escrow!, abi: escrowAbi } as const;
  const review = Number(d.reviewPeriod);
  const isJob = sameAddr(d.freelancer, zeroAddress);
  const hiring = isJob && d.status === DealStatus.Open;

  const segments: Segment[] =
    d.status === DealStatus.Cancelled
      ? [{ key: "all", amount: d.totalAmount, state: "returned" }]
      : ms.map((m, i) => ({ key: String(i), amount: m.amount, state: MS_SEGMENT[m.status], label: `Milestone ${i + 1}: ${MS_STATUS[m.status]}` }));

  const status = {
    [DealStatus.Open]: <Badge label={hiring ? "Hiring" : "Awaiting acceptance"} />,
    [DealStatus.Active]: <Badge label="Active" />,
    [DealStatus.Completed]: <Badge label="Completed" />,
    [DealStatus.Cancelled]: <Badge label="Cancelled" />,
  }[d.status];

  const you = (yes: boolean) => (yes ? <span className="ml-1.5 text-xs font-semibold text-green-deep">(you)</span> : null);
  const next = nextAction({ status: d.status, ms, isClient, isFreelancer, isArbiter, now, review, hiring });

  return (
    <div className="space-y-6">
      <BackLink />

      <ChequeFace
        id={dealId}
        title={d.title}
        status={status}
        payee={
          isJob ? (
            <span className="text-ink-2">{hiring ? "Open job: choosing a freelancer" : "No freelancer was hired"}</span>
          ) : (
            <><Address addr={d.freelancer} />{you(isFreelancer)}</>
          )
        }
        payer={<><Address addr={d.client} />{you(isClient)}</>}
        total={d.totalAmount}
        token={d.token}
        segments={segments}
        footer={
          <p className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-2">
            <span>Review period <b className="font-semibold text-ink">{duration(review)}</b></span>
            <span>Fee <b className="font-semibold text-ink">{(d.feeBps / 100).toFixed(2)}%</b> on each payout</span>
            <span>Arbiter <Address addr={d.arbiter} />{you(isArbiter)}</span>
          </p>
        }
      />

      {d.description && <p className="max-w-[70ch] whitespace-pre-wrap text-sm leading-relaxed text-ink-2">{d.description}</p>}

      {next && (
        <div className="flex items-start gap-3 rounded-md border border-green/40 bg-tint-2 px-4 py-3">
          <Icon name={next.icon} className="mt-0.5 h-5 w-5 text-green-deep" />
          <p className="text-sm text-ink"><span className="font-semibold">Next: </span>{next.text}</p>
        </div>
      )}

      {hiring && isClient && (
        <div className="flex flex-col gap-3 rounded-md border border-rule bg-sheet p-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-ink-2">Until you hire someone, you can close the job and get the full amount back.</p>
          <Button variant="danger" busy={tx.pending === "Closing job"} onClick={() => tx.send("Closing job", { ...base, functionName: "cancelDeal", args: [dealId] })}>
            Close job and refund
          </Button>
        </div>
      )}

      {!hiring && d.status === DealStatus.Open && (isClient || isFreelancer) && (
        <div className="flex flex-col gap-3 rounded-md border border-rule bg-sheet p-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-ink-2">
            {isFreelancer
              ? "Accept to start work. If you decline, the client gets the full amount back."
              : "Until the freelancer accepts, you can cancel and get the full amount back."}
          </p>
          <div className="flex shrink-0 gap-2">
            {isFreelancer && (
              <Button busy={tx.pending === "Accepting"} onClick={() => tx.send("Accepting", { ...base, functionName: "acceptDeal", args: [dealId] })}>
                Accept deal
              </Button>
            )}
            <Button variant="danger" busy={tx.pending === "Cancelling"} onClick={() => tx.send("Cancelling", { ...base, functionName: "cancelDeal", args: [dealId] })}>
              {isFreelancer ? "Decline" : "Cancel and refund"}
            </Button>
          </div>
        </div>
      )}

      <TxStatus error={tx.error} pending={tx.pending} hash={tx.lastHash} />

      {(hiring || (isClient && d.status !== DealStatus.Cancelled)) && (
        <JobProposals
          dealId={dealId}
          address={address}
          client={d.client}
          arbiter={d.arbiter}
          hired={isJob ? undefined : d.freelancer}
          open={hiring}
          total={d.totalAmount}
          token={d.token}
          tx={tx}
        />
      )}

      <section className="space-y-3" aria-labelledby="ms-heading">
        <h2 id="ms-heading" className="text-lg font-bold tracking-tight">Milestones</h2>
        <div className="overflow-hidden rounded-md border border-rule bg-sheet">
          {ms.map((m, i) => (
            <Fragment key={i}>
              {i > 0 && <div className="perforation mx-4" aria-hidden />}
              <MilestoneRow
                dealId={dealId}
                index={i}
                m={m}
                token={d.token}
                active={d.status === DealStatus.Active}
                review={review}
                now={now}
                roles={{ isClient, isFreelancer, isArbiter }}
                send={(label, functionName, args) => tx.send(label, { ...base, functionName, args } as Parameters<typeof tx.send>[1])}
                busy={tx.pending}
              />
            </Fragment>
          ))}
        </div>
      </section>

      {activity.length > 0 && (
        <section className="space-y-3" aria-labelledby="history-heading">
          <h2 id="history-heading" className="text-lg font-bold tracking-tight">History</h2>
          <p className="text-xs text-ink-3">Both sides see the same record. Each line is an event on Arc.</p>
          <ol className="divide-y divide-rule rounded-md border border-rule bg-sheet text-sm">
            {activity.map((a) => (
              <li key={a.key} className="flex gap-3 px-4 py-2.5">
                <span className="figures w-16 shrink-0 text-xs leading-5 text-ink-3">#{a.block.toString()}</span>
                <span className="text-ink">{a.text}</span>
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}

function BackLink() {
  return (
    <Link href="/" className="inline-flex min-h-10 items-center gap-1.5 text-sm font-semibold text-ink-2 hover:text-ink">
      <Icon name="back" /> All deals
    </Link>
  );
}

function DetailSkeleton() {
  return (
    <div className="space-y-6" aria-busy aria-label="Loading deal">
      <div className="h-5 w-24 animate-pulse rounded-sm bg-tint" />
      <div className="h-72 animate-pulse rounded-md bg-tint" />
      <div className="h-40 animate-pulse rounded-md bg-tint-2" />
    </div>
  );
}

function Address({ addr }: { addr: string }) {
  const link = explorerAddress(addr);
  return link ? (
    <a href={link} target="_blank" rel="noreferrer" className="figures underline decoration-ink/30 hover:decoration-ink" title={addr}>
      {short(addr)}
    </a>
  ) : (
    <span className="figures" title={addr}>{short(addr)}</span>
  );
}

function nextAction({
  status, ms, isClient, isFreelancer, isArbiter, now, review, hiring,
}: {
  status: number; ms: readonly Milestone[]; isClient: boolean; isFreelancer: boolean; isArbiter: boolean; now: number; review: number; hiring: boolean;
}): { icon: "check" | "clock" | "alert"; text: ReactNode } | null {
  if (hiring) {
    if (isClient) return { icon: "clock", text: "Read the proposals below and hire one freelancer. Work starts when you hire." };
    // Applicants get their own status in the proposal section below.
    return null;
  }
  if (status === DealStatus.Open) {
    if (isFreelancer) return { icon: "check", text: "The client has funded this deal. Accept it to start work." };
    if (isClient) return { icon: "clock", text: "Waiting for the freelancer to accept." };
    return null;
  }
  if (status !== DealStatus.Active) return null;
  const n = (i: number) => `milestone ${i + 1}`;
  const disputed = ms.findIndex((m) => m.status === MsStatus.Disputed);
  if (disputed >= 0 && isArbiter) return { icon: "alert", text: `Decide how to split ${n(disputed)}.` };
  const submitted = ms.findIndex((m) => m.status === MsStatus.Submitted);
  if (submitted >= 0 && isClient) return { icon: "check", text: `Review ${n(submitted)}: approve it, ask for changes, or open a dispute.` };
  if (submitted >= 0 && isFreelancer) {
    const ends = Number(ms[submitted].submittedAt) + review;
    return now >= ends && now > 0
      ? { icon: "check", text: `The review period for ${n(submitted)} is over. You can claim the payment.` }
      : { icon: "clock", text: `The client is reviewing ${n(submitted)}.` };
  }
  const pending = ms.findIndex((m) => m.status === MsStatus.Pending);
  if (pending >= 0 && isFreelancer) return { icon: "check", text: `Submit ${n(pending)} when it is ready.` };
  if (pending >= 0 && isClient) return { icon: "clock", text: `The freelancer is working on ${n(pending)}.` };
  if (disputed >= 0) return { icon: "alert", text: `${n(disputed)[0].toUpperCase()}${n(disputed).slice(1)} is with the arbiter.` };
  return null;
}

type MsFn = "submitMilestone" | "requestRevision" | "approveMilestone" | "claimMilestone" | "refundMilestone" | "openDispute" | "resolveDispute";

function MilestoneRow({
  dealId, index, m, token, active, review, now, roles, send, busy,
}: {
  dealId: bigint;
  index: number;
  m: Milestone;
  token: string;
  active: boolean;
  review: number;
  now: number;
  roles: { isClient: boolean; isFreelancer: boolean; isArbiter: boolean };
  send: (label: string, fn: MsFn, args: readonly unknown[]) => Promise<unknown>;
  busy: string | null;
}) {
  const [text, setText] = useState("");
  const [split, setSplit] = useState(50);

  // Stamp the stub only when it clears while the page is open, not on every load.
  const [seen, setSeen] = useState(m.status);
  const [fresh, setFresh] = useState(false);
  if (seen !== m.status) {
    setSeen(m.status);
    setFresh(m.status === MsStatus.Released || m.status === MsStatus.Resolved);
  }

  const i = BigInt(index);
  const open = m.status === MsStatus.Pending || m.status === MsStatus.Submitted;
  const party = roles.isClient || roles.isFreelancer;
  const reviewEnds = Number(m.submittedAt) + review;
  const claimable = m.status === MsStatus.Submitted && now > 0 && now >= reviewEnds;
  const elapsed = review > 0 && now > 0 ? Math.min(1, Math.max(0, (now - Number(m.submittedAt)) / review)) : 0;
  const label = (s: string) => `${s} milestone ${index + 1}`;
  const paid = m.status === MsStatus.Released || m.status === MsStatus.Resolved;
  const freelancerShare = (m.amount * BigInt(split)) / 100n;

  return (
    <div className="relative space-y-3 px-4 py-4 sm:px-5">
      <div className="flex items-start justify-between gap-4">
        <div className="flex min-w-0 gap-3">
          <span className="figures mt-0.5 text-sm font-bold text-ink-3">{String(index + 1).padStart(2, "0")}</span>
          <div className="min-w-0 space-y-1">
            <p className="font-semibold text-ink">{m.description}</p>
            <Badge label={MS_STATUS[m.status]} />
          </div>
        </div>
        <p className="shrink-0 text-right">
          <span className="figures block text-lg font-bold">{figure(m.amount, token)}</span>
          <span className="text-xs text-ink-3">{symbol(token)}</span>
        </p>
      </div>

      {paid && (
        <span
          aria-hidden
          className={`stamp pointer-events-none absolute right-24 top-4 hidden rounded-sm border-2 border-green px-2 text-sm font-bold tracking-[0.18em] text-green sm:block ${fresh ? "stamp-enter" : "opacity-70"}`}
        >
          PAID
        </span>
      )}

      {m.deliverable && (
        <p className="truncate pl-8 text-sm text-ink-2">
          Delivered:{" "}
          {/^https?:\/\//.test(m.deliverable) ? (
            <a href={m.deliverable} target="_blank" rel="noreferrer noopener" className="text-green-deep underline">{m.deliverable}</a>
          ) : (
            <span className="figures">{m.deliverable}</span>
          )}
        </p>
      )}

      {m.status === MsStatus.Submitted && (
        <div className="space-y-1.5 pl-8">
          <div className="h-1.5 overflow-hidden rounded-full bg-tint" aria-hidden>
            <div className="bar-fill h-full bg-green" style={{ width: `${elapsed * 100}%` }} />
          </div>
          <p className="flex items-center gap-1.5 text-xs text-ink-2">
            <Icon name="clock" className="h-3.5 w-3.5" />
            {claimable
              ? "Review period over. The freelancer can claim this payment now."
              : `Client review: ${duration(reviewEnds - now)} left. After that the freelancer can claim it.`}
          </p>
        </div>
      )}

      {active && (roles.isClient || roles.isFreelancer) && open && (
        <div className="space-y-2.5 border-t border-rule pt-3 sm:pl-8">
          {roles.isFreelancer && m.status === MsStatus.Pending && (
            <div className="flex flex-col gap-2 sm:flex-row">
              <input aria-label="Link to the work" className={inputCls} value={text} onChange={(e) => setText(e.target.value)} placeholder="Link to the work (https://, ipfs://…)" />
              <Button disabled={!text.trim()} busy={busy === label("Submitting")} onClick={() => send(label("Submitting"), "submitMilestone", [dealId, i, text.trim()])}>
                Submit work
              </Button>
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            {roles.isClient && (
              <Button busy={busy === label("Paying")} onClick={() => send(label("Paying"), "approveMilestone", [dealId, i])}>
                {m.status === MsStatus.Submitted ? `Approve and pay ${money(m.amount, token)}` : "Pay early"}
              </Button>
            )}
            {roles.isFreelancer && m.status === MsStatus.Submitted && (
              <Button disabled={!claimable} busy={busy === label("Claiming")} onClick={() => send(label("Claiming"), "claimMilestone", [dealId, i])}>
                Claim payment
              </Button>
            )}
            {roles.isFreelancer && (
              <Button variant="ghost" busy={busy === label("Refunding")} onClick={() => send(label("Refunding"), "refundMilestone", [dealId, i])}>
                Give back to client
              </Button>
            )}
            {party && (
              <Button
                variant="danger"
                busy={busy === label("Opening a dispute on")}
                onClick={() => send(label("Opening a dispute on"), "openDispute", [dealId, i, text.trim() || "No reason given"])}
              >
                Open dispute
              </Button>
            )}
          </div>
          {roles.isClient && m.status === MsStatus.Submitted && (
            <div className="flex flex-col gap-2 pt-1 sm:flex-row">
              <input aria-label="Note to the freelancer" className={inputCls} value={text} onChange={(e) => setText(e.target.value)} placeholder="Not right yet? Say what to change" />
              <Button variant="ghost" disabled={!text.trim()} busy={busy === label("Requesting changes on")} onClick={() => send(label("Requesting changes on"), "requestRevision", [dealId, i, text.trim()])}>
                Ask for changes
              </Button>
            </div>
          )}

        </div>
      )}

      {m.status === MsStatus.Disputed && (
        <div className="space-y-3 border-t border-rule pt-3 sm:pl-8">
          {roles.isArbiter ? (
            <>
              <label className="block space-y-2">
                <span className="flex justify-between text-sm">
                  <span>Freelancer <b className="figures">{split}%</b> · {money(freelancerShare, token)}</span>
                  <span>Client <b className="figures">{100 - split}%</b> · {money(m.amount - freelancerShare, token)}</span>
                </span>
                <input type="range" min={0} max={100} step={5} value={split} onChange={(e) => setSplit(Number(e.target.value))} className="w-full accent-[#2e6b57]" />
              </label>
              <TrustBar
                total={m.amount}
                segments={[
                  { key: "f", amount: freelancerShare, state: "cleared", label: "To freelancer" },
                  { key: "c", amount: m.amount - freelancerShare, state: "returned", label: "Back to client" },
                ]}
              />
              <Button busy={busy === label("Settling")} onClick={() => send(label("Settling"), "resolveDispute", [dealId, i, split * 100])}>
                Settle dispute
              </Button>
            </>
          ) : (
            <p className="flex items-center gap-2 text-sm text-vermilion">
              <Icon name="alert" /> The money stays locked until the arbiter decides the split.
            </p>
          )}
        </div>
      )}
    </div>
  );
}

/** Reads this deal's events for a simple activity log. Best effort: some RPCs limit log ranges. */
function useActivity(dealId: bigint, refreshKey: number) {
  const client = usePublicClient();
  const [items, setItems] = useState<Activity[]>([]);
  useEffect(() => {
    if (!client || !deployment || dealId === 0n) return;
    let cancelled = false;
    client
      .getContractEvents({
        address: deployment.escrow,
        abi: escrowAbi,
        fromBlock: BigInt(deployment.deployBlock),
        args: { dealId },
      })
      .then((logs) => {
        if (cancelled) return;
        setItems(
          logs.map((l) => {
            const a = l.args as Record<string, unknown>;
            const n = typeof a.index === "bigint" ? `${Number(a.index) + 1}` : "";
            const text = {
              DealCreated: "Deal created and fully funded",
              DealAccepted: "Deal started",
              ProposalSubmitted: `New proposal from ${short(a.freelancer as string)}`,
              ProposalWithdrawn: "A proposal was withdrawn",
              FreelancerHired: `${short(a.freelancer as string)} hired, work can start`,
              DealCancelled: "Deal cancelled, money returned to client",
              DealCompleted: "Deal closed",
              MilestoneSubmitted: `Milestone ${n} submitted for review`,
              RevisionRequested: `Changes requested on milestone ${n}: “${a.note}”`,
              MilestoneReleased: `Milestone ${n} paid${a.auto_ ? " (claimed after the review period)" : ""}`,
              MilestoneRefunded: `Milestone ${n} given back to client`,
              DisputeOpened: `Dispute opened on milestone ${n}: “${a.reason}”`,
              DisputeResolved: `Dispute on milestone ${n} settled: ${Number(a.freelancerBps) / 100}% to freelancer`,
            }[l.eventName as string] ?? l.eventName;
            return { key: `${l.transactionHash}-${l.logIndex}`, block: l.blockNumber, text };
          }),
        );
      })
      .catch(() => !cancelled && setItems([]));
    return () => {
      cancelled = true;
    };
  }, [client, dealId, refreshKey]);
  return items;
}
