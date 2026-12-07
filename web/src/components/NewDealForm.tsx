"use client";

import { WalletButton } from "./WalletButton";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { isAddress, parseEventLogs, parseUnits, zeroAddress } from "viem";
import { useAccount, usePublicClient, useReadContract } from "wagmi";
import { erc20Abi, escrowAbi } from "@/config/abi";
import { deployment, TOKENS } from "@/config/contracts";
import { byteLength, MAX_TEXT_BYTES, money } from "@/lib/format";
import { useTx } from "@/lib/useTx";
import { NotDeployed } from "./NotDeployed";
import { Icon } from "./Icon";
import { Button, Field, inputBase, inputCls, TxStatus } from "./ui";

type Row = { description: string; amount: string };

const REVIEW_OPTIONS = [
  { label: "10 minutes (demo)", seconds: 600 },
  { label: "1 day", seconds: 86400 },
  { label: "3 days", seconds: 3 * 86400 },
  { label: "7 days", seconds: 7 * 86400 },
  { label: "14 days", seconds: 14 * 86400 },
];

// Counted from the moment the freelancer starts. The contract accepts 5 minutes to 365 days.
const DELIVERY_OPTIONS = [
  { label: "10 minutes (demo)", seconds: 600 },
  { label: "7 days", seconds: 7 * 86400 },
  { label: "14 days", seconds: 14 * 86400 },
  { label: "30 days", seconds: 30 * 86400 },
  { label: "60 days", seconds: 60 * 86400 },
  { label: "90 days", seconds: 90 * 86400 },
  { label: "180 days", seconds: 180 * 86400 },
];

function toUnits(v: string, decimals: number) {
  try {
    return v.trim() ? parseUnits(v.trim(), decimals) : 0n;
  } catch {
    return 0n;
  }
}

export function NewDealForm() {
  const router = useRouter();
  const { address, isConnected } = useAccount();
  const publicClient = usePublicClient();
  const tx = useTx();

  const [tokenIdx, setTokenIdx] = useState(0);
  const [mode, setMode] = useState<"direct" | "open">("direct");
  const [freelancer, setFreelancer] = useState("");
  const [review, setReview] = useState(REVIEW_OPTIONS[2].seconds);
  const [delivery, setDelivery] = useState(DELIVERY_OPTIONS[3].seconds);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [rows, setRows] = useState<Row[]>([{ description: "", amount: "" }]);

  const token = TOKENS[tokenIdx];
  const amounts = rows.map((r) => toUnits(r.amount, token?.decimals ?? 6));
  const total = amounts.reduce((a, b) => a + b, 0n);

  const balance = useReadContract({
    address: token?.address,
    abi: erc20Abi,
    functionName: "balanceOf",
    args: address ? [address] : undefined,
    query: { enabled: !!address && !!token },
  });
  const allowance = useReadContract({
    address: token?.address,
    abi: erc20Abi,
    functionName: "allowance",
    args: address && deployment ? [address, deployment.escrow] : undefined,
    query: { enabled: !!address && !!token && !!deployment },
  });
  // The owner can pause new deals in an emergency. Running deals are not affected.
  const paused = useReadContract({
    address: deployment?.escrow,
    abi: escrowAbi,
    functionName: "paused",
    query: { enabled: !!deployment },
  });

  if (!deployment || !token) return <NotDeployed />;

  const isPaused = paused.data === true;
  const problems: string[] = [];
  if (isPaused) problems.push("New deals are paused for now.");
  if (mode === "open") {
    // No freelancer yet: they apply after the job is posted.
  } else if (!isAddress(freelancer)) problems.push("Enter the freelancer's wallet address.");
  else if (address && freelancer.toLowerCase() === address.toLowerCase()) problems.push("The freelancer must be a different wallet.");
  if (!title.trim()) problems.push("Give the deal a title.");
  // The contract counts bytes, so the limit is checked the same way here.
  const descriptionSize = byteLength(description.trim());
  const descriptionTooLong = descriptionSize > MAX_TEXT_BYTES;
  if (descriptionTooLong) problems.push("The description is too long. Shorten it, or link to the full brief instead.");
  if (rows.some((r, i) => !r.description.trim() || amounts[i] === 0n)) problems.push("Every milestone needs a description and an amount.");
  if (balance.data !== undefined && total > balance.data) problems.push(`Not enough ${token.symbol}: you have ${money(balance.data, token.address)}.`);

  const needsApproval = (allowance.data ?? 0n) < total;

  async function approve() {
    await tx.send("Approving", {
      address: token.address,
      abi: erc20Abi,
      functionName: "approve",
      args: [deployment!.escrow, total],
    });
  }

  const label = mode === "open" ? "Posting job" : "Creating deal";

  async function create() {
    const hash = await tx.send(label, {
      address: deployment!.escrow,
      abi: escrowAbi,
      functionName: "createDeal",
      args: [
        (mode === "open" ? zeroAddress : freelancer) as `0x${string}`,
        token.address,
        zeroAddress, // the platform's arbiter
        BigInt(review),
        BigInt(delivery),
        title.trim(),
        description.trim(),
        rows.map((r) => r.description.trim()),
        amounts,
      ],
    });
    if (!hash) return;
    // Find the new deal id from the DealCreated event.
    if (publicClient) {
      const receipt = await publicClient.getTransactionReceipt({ hash });
      const [ev] = parseEventLogs({ abi: escrowAbi, eventName: "DealCreated", logs: receipt.logs });
      if (ev) return router.push(`/deals/${ev.args.dealId}`);
    }
    router.push("/");
  }

  const update = (i: number, patch: Partial<Row>) => setRows(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));

  return (
    <div className="space-y-5">
      {isPaused && (
        <p role="status" className="flex items-start gap-2.5 rounded-md border border-rule-strong bg-tint-2 px-3 py-2.5 text-sm leading-relaxed text-ink-2">
          <Icon name="alert" className="mt-1 h-4 w-4 text-green-deep" />
          <span>
            <strong className="font-semibold text-ink">New deals are paused for now.</strong> Deals that are already running are
            not affected: their milestones can still be paid, returned or disputed.
          </span>
        </p>
      )}
      <section className="space-y-4 rounded-md border border-rule bg-sheet p-4 sm:p-5" aria-labelledby="who">
        <h2 id="who" className="font-bold">The deal</h2>
        <Field label="Title">
          <input className={inputCls} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Landing page redesign" maxLength={120} />
        </Field>
        <Field label="What will be delivered">
          <textarea
            className={inputCls}
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Three page designs and the built site…"
            aria-invalid={descriptionTooLong}
          />
          <span className="flex items-start justify-between gap-3 text-xs text-ink-3">
            <span>Optional. Scope, links to the brief, anything both sides should agree on.</span>
            {descriptionSize > MAX_TEXT_BYTES * 0.8 && (
              <span className={`shrink-0 ${descriptionTooLong ? "font-semibold text-vermilion" : ""}`}>
                <span className="figures">{descriptionSize.toLocaleString("en-US")}</span> / 4,000
              </span>
            )}
          </span>
        </Field>
        <fieldset className="space-y-2">
          <legend className="mb-1.5 text-sm font-semibold text-ink">Who does the work</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {([
              ["direct", "I already have a freelancer", "Pay a wallet address you know."],
              ["open", "Post a job, freelancers apply", "Freelancers send a proposal letter. You pick one."],
            ] as const).map(([key, title, body]) => (
              <label
                key={key}
                className={`flex cursor-pointer gap-3 rounded-md border px-3 py-2.5 transition-colors duration-150 ${
                  mode === key ? "border-green bg-tint-2" : "border-rule hover:border-rule-strong"
                }`}
              >
                <input type="radio" name="mode" value={key} checked={mode === key} onChange={() => setMode(key)} className="mt-1 accent-[#2e6b57]" />
                <span>
                  <span className="block text-sm font-semibold text-ink">{title}</span>
                  <span className="block text-xs text-ink-2">{body}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        {mode === "direct" ? (
          <Field label="Freelancer's wallet address" hint="Ask the freelancer to send you their address. It starts with 0x.">
            <input className={`${inputCls} figures`} value={freelancer} onChange={(e) => setFreelancer(e.target.value.trim())} placeholder="0x…" autoComplete="off" spellCheck={false} />
          </Field>
        ) : (
          <p className="text-xs leading-relaxed text-ink-3">
            The job appears under Find work with the budget already locked. Nobody can submit work until you hire them. You can
            cancel and get everything back until then.
          </p>
        )}
      </section>

      <section className="space-y-3 rounded-md border border-rule bg-sheet p-4 sm:p-5" aria-labelledby="ms">
        <div className="flex items-baseline justify-between gap-3">
          <h2 id="ms" className="font-bold">Milestones</h2>
          <span className="figures text-xs text-ink-3">{rows.length} of 20</span>
        </div>
        <p className="text-sm text-ink-2">Each milestone is paid separately when you approve it.</p>
        <ol className="space-y-2">
          {rows.map((r, i) => (
            <li key={i} className="flex items-center gap-2">
              <span className="figures w-6 shrink-0 text-sm font-bold text-ink-3">{String(i + 1).padStart(2, "0")}</span>
              <input aria-label={`Milestone ${i + 1} description`} className={`${inputBase} min-w-0 flex-1`} value={r.description} onChange={(e) => update(i, { description: e.target.value })} placeholder={i === 0 ? "Wireframes" : "Next deliverable"} maxLength={200} />
              <input
                aria-label={`Milestone ${i + 1} amount`}
                className={`${inputBase} figures w-28 shrink-0 text-right sm:w-36`}
                inputMode="decimal"
                value={r.amount}
                onChange={(e) => update(i, { amount: e.target.value.replace(/[^0-9.]/g, "") })}
                placeholder="0.00"
              />
              <button
                type="button"
                onClick={() => setRows(rows.filter((_, j) => j !== i))}
                disabled={rows.length === 1}
                className="grid h-10 w-8 shrink-0 place-items-center rounded-md text-ink-3 transition-colors hover:bg-vermilion-soft hover:text-vermilion disabled:invisible"
                aria-label={`Remove milestone ${i + 1}`}
              >
                <Icon name="x" />
              </button>
            </li>
          ))}
        </ol>
        <Button variant="ghost" onClick={() => setRows([...rows, { description: "", amount: "" }])} disabled={rows.length >= 20}>
          <Icon name="plus" /> Add milestone
        </Button>

        <div className="grid gap-4 border-t border-rule pt-4 sm:grid-cols-3">
          <Field label="Currency">
            <select className={inputCls} value={tokenIdx} onChange={(e) => setTokenIdx(Number(e.target.value))}>
              {TOKENS.map((t, i) => (
                <option key={t.symbol} value={i}>{t.symbol === "USDC" ? "USDC (US dollar)" : "EURC (euro)"}</option>
              ))}
            </select>
          </Field>
          <Field label="Deliver within">
            <select className={inputCls} value={delivery} onChange={(e) => setDelivery(Number(e.target.value))}>
              {DELIVERY_OPTIONS.map((o) => (
                <option key={o.seconds} value={o.seconds}>{o.label}</option>
              ))}
            </select>
          </Field>
          <Field label="Review within">
            <select className={inputCls} value={review} onChange={(e) => setReview(Number(e.target.value))}>
              {REVIEW_OPTIONS.map((o) => (
                <option key={o.seconds} value={o.seconds}>{o.label}</option>
              ))}
            </select>
          </Field>
        </div>
        <dl className="space-y-1.5 text-xs leading-relaxed text-ink-2">
          <div>
            <dt className="inline font-semibold text-ink">Deliver within.</dt>{" "}
            <dd className="inline">
              The freelancer has this long, from the moment they start, to submit every milestone. After that you can take back
              the money for any milestone not yet submitted.
            </dd>
          </div>
          <div>
            <dt className="inline font-semibold text-ink">Review within.</dt>{" "}
            <dd className="inline">
              Once a milestone is submitted, you have this long to approve it, ask for changes (up to 3 times) or open a
              dispute. If you do nothing, the freelancer can claim the payment.
            </dd>
          </div>
          <div>
            <dt className="inline font-semibold text-ink">If you disagree.</dt>{" "}
            <dd className="inline">
              Either side can open a dispute and ArcDeal&apos;s arbiter decides how the milestone is split. With no decision
              after 14 days, either side can split it evenly.
            </dd>
          </div>
        </dl>
      </section>

      <section className="guilloche space-y-4 rounded-md border border-green/30 p-4 sm:p-5" aria-labelledby="fund">
        <div className="flex items-end justify-between gap-3 border-b border-ink/25 pb-2">
          <div>
            <h2 id="fund" className="text-xs font-semibold text-green-deep">You will lock</h2>
            <p className="text-xs text-ink-2">
              Your balance <span className="figures">{balance.data !== undefined ? money(balance.data, token.address) : "—"}</span>
            </p>
          </div>
          <p className="text-right">
            <span className="figures block text-2xl font-bold sm:text-3xl">{money(total, token.address).replace(` ${token.symbol}`, "")}</span>
            <span className="text-xs text-ink-3">{token.symbol}</span>
          </p>
        </div>
        {!isConnected ? (
          <WalletButton label="Connect wallet to continue" />
        ) : (
          <>
            {problems.length > 0 && (
              <ul className="space-y-1 text-sm text-ink-2">
                {problems.map((p) => (
                  <li key={p} className="flex items-start gap-2">
                    <Icon name="dot" className="mt-0.5 h-4 w-4 text-ink-3" />
                    {p}
                  </li>
                ))}
              </ul>
            )}
            <ol className="flex flex-col gap-2 sm:flex-row">
              <li>
                <Button
                  className="w-full sm:w-auto"
                  variant={needsApproval ? "primary" : "ghost"}
                  onClick={approve}
                  disabled={problems.length > 0 || !needsApproval || total === 0n}
                  busy={tx.pending === "Approving"}
                >
                  {needsApproval ? <>Step 1: Allow {money(total, token.address)}</> : <><Icon name="check" /> Allowed</>}
                </Button>
              </li>
              <li>
                <Button className="w-full sm:w-auto" onClick={create} disabled={problems.length > 0 || needsApproval || total === 0n} busy={tx.pending === label}>
                  {mode === "open" ? "Step 2: Lock money and post job" : "Step 2: Lock money and create deal"}
                </Button>
              </li>
            </ol>
            <p className="text-xs text-ink-3">Your wallet asks you to confirm twice: once to allow ArcDeal to move the amount, once to lock it.</p>
            <TxStatus error={tx.error} pending={tx.pending} />
          </>
        )}
      </section>
    </div>
  );
}
