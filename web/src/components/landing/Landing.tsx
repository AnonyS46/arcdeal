"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Icon } from "@/components/Icon";
import { buttonBase, buttonStyles } from "@/components/ui";
import { appChain, explorerAddress } from "@/config/chains";
import { deployment } from "@/config/contracts";
import { ChequeStage } from "./ChequeStage";

const STEPS = [
  ["The client funds the deal", "The whole budget, in USDC or EURC, is locked before any work starts. Name a freelancer you already know, or post it as an open job."],
  ["Freelancers apply, the client hires", "On an open job, freelancers send a short proposal letter. The client reads them and hires one. Only that freelancer can deliver."],
  ["The freelancer delivers", "Each milestone is submitted with a link to the work."],
  ["The milestone is paid", "When the client approves, that milestone is paid out in under a second. If the client does not answer within the review period, the freelancer can claim it."],
  ["Disagreements are split fairly", "Either side can open a dispute. A neutral arbiter decides what share goes to each side."],
];

// What the contract lets each side do, moment by moment. Every line maps to a contract function.
const SIDES = [
  {
    when: "Before work starts",
    client: "You lock the whole budget once. Until the freelancer accepts, you can cancel and every milestone comes back to you.",
    freelancer: "You can see the full budget is locked before you begin. If the deal is not for you, decline and the money returns to the client.",
  },
  {
    when: "When work is delivered",
    client: "Approve to pay the milestone, or send it back with a note asking for changes.",
    freelancer: "Submit a link to the work. If the client stays silent past the review period, you claim the milestone yourself.",
  },
  {
    when: "When something goes wrong",
    client: "Open a dispute on any milestone that has not been paid. The arbiter decides how it is split.",
    freelancer: "Open a dispute too. Or, if you cannot finish a milestone, hand its money back to the client.",
  },
];

export function Landing() {
  const page = useRef<HTMLDivElement>(null);
  const stageSlot = useRef<HTMLDivElement>(null);
  const steps = useRef<(HTMLLIElement | null)[]>([]);
  const [active, setActive] = useState(0);

  /** Which step sits on the reading line, as a fraction: 0 is step one, 4 is step five. */
  const getProgress = useCallback(() => {
    const els = steps.current;
    const vh = window.innerHeight;
    let focus = vh * 0.5;
    if (!window.matchMedia("(min-width: 1024px)").matches) {
      // On a phone the cheque is pinned on top, so the reading line sits in what is left below it.
      const pinned = stageSlot.current?.firstElementChild?.getBoundingClientRect().bottom ?? 0;
      focus = pinned + (vh - pinned) * 0.42;
    }
    let prev: number | undefined;
    for (let i = 0; i < els.length; i++) {
      const r = els[i]?.getBoundingClientRect();
      if (!r) return 0;
      const c = r.top + r.height / 2;
      if (focus <= c) return prev === undefined ? 0 : i - 1 + (focus - prev) / (c - prev);
      prev = c;
    }
    return els.length - 1;
  }, []);

  useEffect(() => {
    let raf = 0;
    const update = () => {
      raf = 0;
      setActive(Math.round(getProgress()));
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    onScroll();

    // The pinned cheque sits just under the site header, whose height changes with the demo bar.
    const header = document.querySelector("header");
    const measure = () => page.current?.style.setProperty("--hdr", `${header?.offsetHeight ?? 60}px`);
    const watch = new ResizeObserver(measure);
    if (header) watch.observe(header);
    measure();

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      watch.disconnect();
    };
  }, [getProgress]);

  const explorer = deployment ? explorerAddress(deployment.escrow) : undefined;

  return (
    <div ref={page} className="space-y-20 lg:space-y-28">
      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.08fr)] lg:gap-x-12">
        <section className="pb-8 lg:col-start-1 lg:row-start-1 lg:flex lg:min-h-[calc(100svh-var(--hdr,3.75rem)-5rem)] lg:flex-col lg:justify-center lg:pb-16">
          <h1 className="max-w-[14ch] text-[2.5rem] leading-[1.05] font-bold tracking-[-0.03em] text-balance sm:text-6xl lg:text-[4rem]">
            Pay for freelance work one milestone at a time.
          </h1>
          <p className="mt-6 max-w-[46ch] text-base leading-relaxed text-ink-2 sm:text-lg">
            The client locks the full budget before work starts. Each milestone is paid out the moment it is approved, in
            USDC or EURC. No bank transfers across borders, no waiting days to be paid.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link href="/deals/new" className={`${buttonBase} ${buttonStyles.primary}`}>
              Create a deal
            </Link>
            <Link href="/jobs" className={`${buttonBase} ${buttonStyles.ghost}`}>
              Find work
            </Link>
          </div>
        </section>

        <div ref={stageSlot} className="contents">
          <ChequeStage getProgress={getProgress} className="lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:self-start" />
        </div>

        <section aria-labelledby="how" className="pt-10 lg:col-start-1 lg:row-start-2 lg:pt-0 lg:pb-[30svh] motion-reduce:pb-0!">
          <h2 id="how" className="text-2xl font-bold tracking-tight sm:text-3xl">
            How a deal works
          </h2>
          <ol className="mt-2">
            {STEPS.map(([title, body], i) => {
              const on = i === active;
              return (
                <li
                  key={title}
                  ref={(el) => {
                    steps.current[i] = el;
                  }}
                  aria-current={on ? "step" : undefined}
                  className="flex min-h-[30svh] items-center lg:min-h-[44svh] motion-reduce:min-h-0! motion-reduce:py-2"
                >
                  <div
                    className={`flex w-full gap-4 rounded-md border p-5 transition-colors duration-300 ease-out ${on ? "border-rule bg-sheet" : "border-transparent"}`}
                  >
                    <span
                      className={`figures grid h-7 w-7 shrink-0 place-items-center rounded-sm border text-sm font-bold transition-colors duration-300 ease-out ${on ? "border-green bg-green text-sheet" : "border-green/40 bg-tint-2 text-green-deep"}`}
                    >
                      {i + 1}
                    </span>
                    <div>
                      <h3 className="text-lg leading-snug font-semibold">{title}</h3>
                      <p className="mt-1.5 max-w-[48ch] leading-relaxed text-ink-2">{body}</p>
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
        </section>
      </div>

      <section aria-labelledby="sides">
        <h2 id="sides" className="max-w-[22ch] text-2xl font-bold tracking-tight text-balance sm:text-3xl">
          Neither side has to trust the other first.
        </h2>
        <p className="mt-3 max-w-[60ch] leading-relaxed text-ink-2">
          The contract holds the money and follows the same rules for both of you. Here is what each side can do, and when.
        </p>
        <div className="mt-8 border-t border-rule-strong">
          <div className="hidden grid-cols-[11rem_1fr_1fr] gap-x-8 border-b border-rule py-3 text-sm font-semibold text-green-deep sm:grid" aria-hidden>
            <span />
            <span>If you are the client</span>
            <span>If you are the freelancer</span>
          </div>
          {SIDES.map((row) => (
            <div key={row.when} className="grid gap-x-8 gap-y-3 border-b border-rule py-6 sm:grid-cols-[11rem_1fr_1fr]">
              <h3 className="font-semibold">{row.when}</h3>
              <p className="leading-relaxed text-ink-2">
                <span className="mb-0.5 block text-sm font-semibold text-green-deep sm:sr-only">If you are the client</span>
                {row.client}
              </p>
              <p className="leading-relaxed text-ink-2">
                <span className="mb-0.5 block text-sm font-semibold text-green-deep sm:sr-only">If you are the freelancer</span>
                {row.freelancer}
              </p>
            </div>
          ))}
        </div>
      </section>

      <section aria-labelledby="where" className="grid gap-x-12 gap-y-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.08fr)]">
        <div>
          <h2 id="where" className="max-w-[18ch] text-2xl font-bold tracking-tight text-balance sm:text-3xl">
            The money sits in a public contract, not with ArcDeal.
          </h2>
          <p className="mt-3 max-w-[52ch] leading-relaxed text-ink-2">
            Every lock, payout and split is a transaction on {appChain.name}. Anyone can check where a deal&apos;s money is,
            at any time.
          </p>
        </div>
        {deployment && (
          <dl className="self-end border-t border-rule-strong">
            <div className="flex items-start gap-3 border-b border-rule py-4">
              <Icon name="lock" className="mt-1 h-4 w-4 shrink-0 text-green" />
              <div className="min-w-0">
                <dt className="text-sm text-ink-3">Escrow contract</dt>
                <dd className="figures mt-0.5 text-sm break-all">{deployment.escrow}</dd>
                {explorer && (
                  <a href={explorer} target="_blank" rel="noreferrer" className="mt-2 inline-flex min-h-10 items-center gap-1.5 text-sm font-semibold text-green-deep underline">
                    View on {appChain.blockExplorers?.default.name}
                    <Icon name="external" className="h-3.5 w-3.5" />
                  </a>
                )}
              </div>
            </div>
            <div className="border-b border-rule py-4 pl-7">
              <dt className="text-sm text-ink-3">Paid in</dt>
              <dd className="mt-0.5 font-semibold">USDC or EURC</dd>
            </div>
          </dl>
        )}
      </section>

      <section aria-labelledby="start" className="border-y border-rule-strong py-12 sm:py-16">
        <h2 id="start" className="max-w-[16ch] text-3xl leading-[1.08] font-bold tracking-[-0.02em] text-balance sm:text-5xl">
          Write the first cheque.
        </h2>
        <p className="mt-4 max-w-[52ch] leading-relaxed text-ink-2 sm:text-lg">
          Set the milestones, lock the budget, and share the deal. Or browse open jobs and send a proposal.
        </p>
        <div className="mt-7 flex flex-wrap items-center gap-3">
          <Link href="/deals/new" className={`${buttonBase} ${buttonStyles.primary}`}>
            Create a deal
          </Link>
          <Link href="/jobs" className={`${buttonBase} ${buttonStyles.ghost}`}>
            Find work
          </Link>
        </div>
      </section>
    </div>
  );
}
