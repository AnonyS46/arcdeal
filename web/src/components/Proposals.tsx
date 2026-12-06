"use client";

import { WalletButton } from "./WalletButton";
import { useState } from "react";
import { useReadContract } from "wagmi";
import { escrowAbi } from "@/config/abi";
import { deployment } from "@/config/contracts";
import { money, sameAddr, short } from "@/lib/format";
import type { useTx } from "@/lib/useTx";
import { Icon } from "./Icon";
import { Badge, Button, inputCls } from "./ui";

type Proposal = { freelancer: `0x${string}`; createdAt: bigint; withdrawn: boolean; letter: string };
type Tx = ReturnType<typeof useTx>;

const MAX_BYTES = 4000;
const bytes = (s: string) => new TextEncoder().encode(s).length;

function when(ts: bigint) {
  return new Date(Number(ts) * 1000).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

/**
 * Proposal letters for an open job.
 * Freelancers write one; the client reads them all and hires one. Only the hired freelancer can then submit work.
 */
export function JobProposals({
  dealId,
  address,
  client,
  arbiter,
  hired,
  open,
  total,
  token,
  tx,
}: {
  dealId: bigint;
  address?: `0x${string}`;
  client: string;
  arbiter: string;
  hired?: string;
  open: boolean;
  total: bigint;
  token: string;
  tx: Tx;
}) {
  const escrow = deployment?.escrow;
  const proposals = useReadContract({ address: escrow, abi: escrowAbi, functionName: "getProposals", args: [dealId], query: { enabled: !!escrow } });
  const list = (proposals.data ?? []) as readonly Proposal[];
  const isClient = sameAddr(address, client);
  const isArbiter = sameAddr(address, arbiter);
  const base = { address: escrow!, abi: escrowAbi } as const;

  if (!open && !isClient) return null;
  if (!open && list.length === 0) return null;

  const live = list.filter((p) => !p.withdrawn).length;

  return (
    <section className="space-y-3" aria-labelledby="proposals-heading">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="proposals-heading" className="text-lg font-bold tracking-tight">
          {isClient ? "Proposals" : "Apply for this job"}
        </h2>
        {open && (
          <span className="text-xs text-ink-3">
            <span className="figures">{live}</span> {live === 1 ? "proposal" : "proposals"}
          </span>
        )}
      </div>

      {isClient ? (
        <ClientReview list={list} dealId={dealId} hired={hired} open={open} tx={tx} base={base} loading={proposals.isLoading} />
      ) : !address ? (
        <div className="flex flex-col gap-3 rounded-md border border-rule bg-sheet p-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-ink-2">Connect the wallet you want to be paid in, then write the client a short letter.</p>
          <WalletButton label="Connect wallet to apply" />
        </div>
      ) : isArbiter ? (
        <p className="rounded-md border border-rule bg-sheet p-4 text-sm text-ink-2">You are the arbiter for this job, so you cannot apply for it.</p>
      ) : (
        <FreelancerApply
          mine={list.map((p, i) => ({ ...p, i })).filter((p) => sameAddr(p.freelancer, address)).at(-1)}
          dealId={dealId}
          budget={money(total, token)}
          tx={tx}
          base={base}
        />
      )}
    </section>
  );
}

type Base = { address: `0x${string}`; abi: typeof escrowAbi };

function ClientReview({
  list, dealId, hired, open, tx, base, loading,
}: { list: readonly Proposal[]; dealId: bigint; hired?: string; open: boolean; tx: Tx; base: Base; loading: boolean }) {
  if (loading) return <div className="h-32 animate-pulse rounded-md bg-tint-2" aria-busy />;
  if (list.length === 0)
    return (
      <div className="space-y-2 rounded-md border border-dashed border-rule-strong bg-sheet px-5 py-6">
        <p className="text-sm font-semibold text-ink">No proposals yet.</p>
        <p className="max-w-prose text-sm text-ink-2">
          The job is listed under Find work. You can also send this page&apos;s link to freelancers you know. Nobody can
          submit work or be paid until you hire them.
        </p>
      </div>
    );

  // The hired letter first, then newest first, withdrawn letters last.
  const rank = (p: Proposal) => (sameAddr(p.freelancer, hired) ? 0 : p.withdrawn ? 2 : 1);
  const order = list.map((p, i) => ({ ...p, i })).sort((a, b) => rank(a) - rank(b) || b.i - a.i);

  return (
    <ol className="overflow-hidden rounded-md border border-rule bg-sheet">
      {order.map((p, k) => {
        const isHired = sameAddr(p.freelancer, hired);
        const label = `Hiring ${short(p.freelancer)}`;
        return (
          <li key={p.i} className={p.withdrawn ? "opacity-60" : ""}>
            {k > 0 && <div className="perforation mx-4" aria-hidden />}
            <article className="space-y-3 px-4 py-4 sm:px-5">
              <header className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm">
                  <span className="figures font-bold text-ink" title={p.freelancer}>{short(p.freelancer)}</span>
                  <span className="mx-1.5 text-rule-strong">·</span>
                  <span className="text-ink-3">{when(p.createdAt)}</span>
                </p>
                {isHired ? <Badge label="Hired" /> : p.withdrawn ? <Badge label="Withdrawn" /> : null}
              </header>
              <p className="max-w-[70ch] whitespace-pre-wrap text-sm leading-relaxed text-ink">{p.letter}</p>
              {open && !p.withdrawn && (
                <div className="flex flex-col gap-2 border-t border-rule pt-3 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-xs text-ink-3">Hiring starts the deal. The other proposals stay on record.</p>
                  <Button busy={tx.pending === label} onClick={() => tx.send(label, { ...base, functionName: "hireFreelancer", args: [dealId, BigInt(p.i)] })}>
                    <Icon name="check" /> Hire this freelancer
                  </Button>
                </div>
              )}
            </article>
          </li>
        );
      })}
    </ol>
  );
}

function FreelancerApply({
  mine, dealId, budget, tx, base,
}: { mine?: Proposal & { i: number }; dealId: bigint; budget: string; tx: Tx; base: Base }) {
  const [letter, setLetter] = useState("");
  const size = bytes(letter.trim());

  if (mine)
    return (
      <article className="space-y-3 rounded-md border border-rule bg-sheet px-4 py-4 sm:px-5">
        <header className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-ink-2">
            Your proposal <span className="mx-1 text-rule-strong">·</span> <span className="text-ink-3">{when(mine.createdAt)}</span>
          </p>
          {mine.withdrawn && <Badge label="Withdrawn" />}
        </header>
        <p className="max-w-[70ch] whitespace-pre-wrap text-sm leading-relaxed text-ink">{mine.letter}</p>
        {mine.withdrawn ? (
          <p className="text-xs text-ink-3">You withdrew this proposal. Each wallet can apply once per job.</p>
        ) : (
          <div className="flex flex-col gap-2 border-t border-rule pt-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="flex items-center gap-1.5 text-sm text-ink-2">
              <Icon name="clock" className="h-4 w-4" /> Waiting for the client to choose.
            </p>
            <Button
              variant="ghost"
              busy={tx.pending === "Withdrawing proposal"}
              onClick={() => tx.send("Withdrawing proposal", { ...base, functionName: "withdrawProposal", args: [dealId, BigInt(mine.i)] })}
            >
              Withdraw proposal
            </Button>
          </div>
        )}
      </article>
    );

  return (
    <div className="space-y-3 rounded-md border border-rule bg-sheet p-4 sm:p-5">
      <p className="text-sm text-ink-2">
        The client has already locked <span className="figures font-semibold text-ink">{budget}</span> for this job. Tell them
        why you are a good fit. If they hire you, the deal starts and you can submit the first milestone.
      </p>
      <label className="block space-y-1.5">
        <span className="text-sm font-semibold text-ink">Your proposal letter</span>
        <textarea
          className={`${inputCls} min-h-40`}
          rows={7}
          value={letter}
          onChange={(e) => setLetter(e.target.value)}
          placeholder={"Hi, I have built three similar projects…\n\nHow I would approach it:\n\nLinks to past work:"}
        />
        <span className={`block text-right text-xs ${size > MAX_BYTES ? "text-vermilion" : "text-ink-3"}`}>
          <span className="figures">{size.toLocaleString("en-US")}</span> / 4,000
        </span>
      </label>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs text-ink-3">Your letter is stored on Arc and anyone can read it. Do not include private contact details.</p>
        <Button
          disabled={size === 0 || size > MAX_BYTES}
          busy={tx.pending === "Sending proposal"}
          onClick={async () => {
            const ok = await tx.send("Sending proposal", { ...base, functionName: "submitProposal", args: [dealId, letter.trim()] });
            if (ok) setLetter("");
          }}
        >
          Send proposal
        </Button>
      </div>
    </div>
  );
}
