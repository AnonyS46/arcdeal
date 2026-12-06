"use client";

import Link from "next/link";
import { Fragment, useState } from "react";
import { useAccount, useReadContract, useReadContracts } from "wagmi";
import { escrowAbi } from "@/config/abi";
import { deployment } from "@/config/contracts";
import { DealCard, type DealView, type Role } from "./DealCard";
import { Icon } from "./Icon";
import { buttonBase, buttonStyles } from "./ui";

const ROLES = [
  { key: "client", label: "I'm paying", fn: "getClientDeals" },
  { key: "freelancer", label: "I'm getting paid", fn: "getFreelancerDeals" },
  { key: "applicant", label: "My proposals", fn: "getProposalDeals" },
  { key: "arbiter", label: "I'm arbiter", fn: "getArbiterDeals" },
] as const;

export function Dashboard() {
  const { address } = useAccount();
  const [role, setRole] = useState<(typeof ROLES)[number]>(ROLES[0]);

  const ids = useReadContract({
    address: deployment?.escrow,
    abi: escrowAbi,
    functionName: role.fn,
    args: address ? [address] : undefined,
    query: { enabled: !!address && !!deployment },
  });

  const idList = [...(ids.data ?? [])].reverse();
  const deals = useReadContracts({
    contracts: idList.map((id) => ({
      address: deployment!.escrow,
      abi: escrowAbi,
      functionName: "getDeal" as const,
      args: [id] as const,
    })),
    query: { enabled: idList.length > 0 },
  });

  const loading = ids.isLoading || deals.isLoading;

  return (
    <section className="space-y-4" aria-labelledby="deals-heading">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 id="deals-heading" className="text-2xl font-bold tracking-tight">Your deals</h1>
      </div>

      <div role="tablist" aria-label="Your role in the deal" className="flex gap-1 overflow-x-auto border-b border-rule">
        {ROLES.map((r) => {
          const on = r.key === role.key;
          return (
            <button
              key={r.key}
              role="tab"
              aria-selected={on}
              onClick={() => setRole(r)}
              className={`-mb-px min-h-10 shrink-0 border-b-2 px-3 text-sm font-semibold transition-colors duration-150 ${
                on ? "border-green text-ink" : "border-transparent text-ink-3 hover:text-ink"
              }`}
            >
              {r.label}
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="divide-y divide-rule overflow-hidden rounded-md border border-rule bg-sheet" aria-busy>
          {[0, 1].map((k) => (
            <div key={k} className="space-y-2.5 px-5 py-4">
              <div className="h-3 w-16 animate-pulse rounded-sm bg-tint" />
              <div className="h-4 w-2/3 animate-pulse rounded-sm bg-tint" />
              <div className="h-2 w-full animate-pulse rounded-sm bg-tint-2" />
            </div>
          ))}
        </div>
      ) : idList.length === 0 ? (
        <EmptyState role={role.key} address={address} />
      ) : (
        <div className="overflow-hidden rounded-md border border-rule bg-sheet">
          {idList.map((id, i) => {
            const d = deals.data?.[i]?.result;
            return d ? (
              <Fragment key={id.toString()}>
                {i > 0 && <div className="perforation mx-4" aria-hidden />}
                <DealCard deal={{ ...(d as Omit<DealView, "id">), id }} role={role.key as Role} me={address} />
              </Fragment>
            ) : null;
          })}
        </div>
      )}
    </section>
  );
}

function EmptyState({ role, address }: { role: Role; address?: string }) {
  const body = {
    client: "Deals you fund appear here. The full budget is locked when you create a deal, and you release it one milestone at a time.",
    freelancer: "When a client creates a deal for your wallet, or hires you for a job, it appears here. Send clients your wallet address, or apply for open jobs.",
    applicant: "Jobs you have sent a proposal for appear here, with where each one stands.",
    arbiter: "Deals that name you as the neutral arbiter appear here. You only act if a milestone is disputed.",
  }[role];
  return (
    <div className="space-y-3 rounded-md border border-dashed border-rule-strong bg-sheet px-5 py-6">
      <p className="max-w-prose text-sm text-ink-2">{body}</p>
      {role === "client" && (
        <Link href="/deals/new" className={`${buttonBase} ${buttonStyles.primary}`}>
          <Icon name="plus" /> Create a deal
        </Link>
      )}
      {(role === "freelancer" || role === "applicant") && (
        <Link href="/jobs" className={`${buttonBase} ${buttonStyles.ghost}`}>
          Find work
        </Link>
      )}
      {role === "freelancer" && address && (
        <p className="figures break-all rounded-sm bg-tint-2 px-3 py-2 text-sm text-ink">{address}</p>
      )}
    </div>
  );
}
