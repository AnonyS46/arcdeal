"use client";

import Link from "next/link";
import { parseUnits } from "viem";
import { useAccount } from "wagmi";
import { ChequeFace } from "@/components/Cheque";
import { Dashboard } from "@/components/Dashboard";
import { Icon } from "@/components/Icon";
import { NotDeployed } from "@/components/NotDeployed";
import { buttonBase, buttonStyles } from "@/components/ui";
import { deployment } from "@/config/contracts";

const STEPS = [
  ["The client funds the deal", "The whole budget, in USDC or EURC, is locked before any work starts. Name a freelancer you already know, or post it as an open job."],
  ["Freelancers apply, the client hires", "On an open job, freelancers send a short proposal letter. The client reads them and hires one. Only that freelancer can deliver."],
  ["The freelancer delivers", "Each milestone is submitted with a link to the work."],
  ["The milestone is paid", "When the client approves, that milestone is paid out in under a second. If the client does not answer within the review period, the freelancer can claim it."],
  ["Disagreements are split fairly", "Either side can open a dispute. A neutral arbiter decides what share goes to each side."],
];

const u = (n: string) => parseUnits(n, 6);

export default function Home() {
  const { isConnected } = useAccount();

  if (!deployment) return <NotDeployed />;
  if (isConnected) return <Dashboard />;

  return (
    <div className="space-y-14">
      <section className="grid items-center gap-8 lg:grid-cols-[1fr_1.1fr] lg:gap-12">
        <div className="space-y-5">
          <h1 className="max-w-xl text-3xl leading-[1.12] font-bold tracking-tight text-balance sm:text-[2.6rem]">
            Pay for freelance work one milestone at a time.
          </h1>
          <p className="max-w-[52ch] text-base leading-relaxed text-ink-2">
            The client locks the full budget before work starts. Each milestone is paid out the moment it is approved, in
            USDC or EURC. No bank transfers across borders, no waiting days to be paid.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <Link href="/deals/new" className={`${buttonBase} ${buttonStyles.primary}`}>
              Create a deal
            </Link>
            <Link href="/jobs" className={`${buttonBase} ${buttonStyles.ghost}`}>
              Find work
            </Link>
          </div>
        </div>

        <ChequeFace
          specimen
          id={42}
          title="Brand identity, 3 milestones"
          status={<span className="text-xs font-semibold text-green-deep">Held in trust</span>}
          payee={<span>Sample freelancer</span>}
          payer={<span>Sample client</span>}
          total={u("1200")}
          segments={[
            { key: "1", amount: u("400"), state: "cleared" },
            { key: "2", amount: u("500"), state: "review" },
            { key: "3", amount: u("300"), state: "held" },
          ]}
          footer={<p className="text-xs text-ink-3">Example only. Connect a wallet to see your real deals.</p>}
        />
      </section>

      <section aria-labelledby="how" className="space-y-5">
        <h2 id="how" className="text-xl font-bold tracking-tight">How a deal works</h2>
        <ol className="grid gap-px overflow-hidden rounded-md border border-rule bg-rule sm:grid-cols-2">
          {STEPS.map(([title, body], i) => (
            <li key={title} className="flex gap-4 bg-sheet p-5 sm:last:col-span-2">
              <span className="figures grid h-7 w-7 shrink-0 place-items-center rounded-sm border border-green/40 bg-tint-2 text-sm font-bold text-green-deep">
                {i + 1}
              </span>
              <div>
                <p className="font-semibold">{title}</p>
                <p className="mt-1 text-sm leading-relaxed text-ink-2">{body}</p>
              </div>
            </li>
          ))}
        </ol>
        <p className="flex items-start gap-2 text-sm text-ink-3">
          <Icon name="lock" className="mt-0.5 h-4 w-4" />
          The money sits in a public contract on Arc, not with ArcDeal. Every step can be checked on the explorer.
        </p>
      </section>
    </div>
  );
}
