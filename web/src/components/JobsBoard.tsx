"use client";

import Link from "next/link";
import { Fragment } from "react";
import { zeroAddress } from "viem";
import { useAccount, useReadContract, useReadContracts } from "wagmi";
import { escrowAbi } from "@/config/abi";
import { deployment } from "@/config/contracts";
import { DealStatus, dealNo, figure, sameAddr, short, symbol } from "@/lib/format";
import { useCopy } from "@/lib/i18n";
import { TrustBar } from "./Cheque";
import { Icon } from "./Icon";
import { NotDeployed } from "./NotDeployed";

type Deal = {
  client: `0x${string}`;
  freelancer: `0x${string}`;
  token: `0x${string}`;
  status: number;
  totalAmount: bigint;
  title: string;
  description: string;
};
type Proposal = { freelancer: `0x${string}`; withdrawn: boolean };

const COPY = {
  en: {
    loading: "Loading jobs",
    none: "No open jobs right now.",
    noneBody: "When a client posts a job, it appears here with its budget already locked.",
    no: "No.",
    from: (a: string) => `From ${a}`,
    proposals: (n: number): string => (n === 1 ? "proposal" : "proposals"),
    yourJob: "Your job",
    applied: "You applied",
    locked: (sym: string) => `${sym} locked`,
  },
  vi: {
    loading: "Đang tải job",
    none: "Hiện chưa có job nào đang mở.",
    noneBody: "Khi khách hàng đăng job, job sẽ hiện ở đây với ngân sách đã được khoá sẵn.",
    no: "Số",
    from: (a: string) => `Từ ${a}`,
    proposals: () => "đề xuất",
    yourJob: "Job của bạn",
    applied: "Bạn đã ứng tuyển",
    locked: (sym: string) => `${sym} đã khoá`,
  },
};

/** Open jobs: funded deals with no freelancer yet, newest first. */
export function JobsBoard() {
  const { address } = useAccount();
  const t = useCopy(COPY);
  const escrow = deployment?.escrow;
  const ids = useReadContract({ address: escrow, abi: escrowAbi, functionName: "getJobs", query: { enabled: !!escrow } });
  const idList = [...(ids.data ?? [])].reverse();
  const reads = useReadContracts({
    contracts: idList.flatMap((id) => [
      { address: escrow!, abi: escrowAbi, functionName: "getDeal" as const, args: [id] as const },
      { address: escrow!, abi: escrowAbi, functionName: "getProposals" as const, args: [id] as const },
    ]),
    query: { enabled: idList.length > 0 },
  });

  if (!deployment) return <NotDeployed />;

  if (ids.isLoading || reads.isLoading)
    return (
      <div className="divide-y divide-rule overflow-hidden rounded-md border border-rule bg-sheet" aria-busy aria-label={t.loading}>
        {[0, 1, 2].map((k) => (
          <div key={k} className="space-y-2.5 px-5 py-4">
            <div className="h-3 w-16 animate-pulse rounded-sm bg-tint" />
            <div className="h-4 w-2/3 animate-pulse rounded-sm bg-tint" />
            <div className="h-2 w-full animate-pulse rounded-sm bg-tint-2" />
          </div>
        ))}
      </div>
    );

  const jobs = idList
    .map((id, i) => ({
      id,
      deal: reads.data?.[i * 2]?.result as Deal | undefined,
      proposals: (reads.data?.[i * 2 + 1]?.result ?? []) as readonly Proposal[],
    }))
    .filter((j): j is typeof j & { deal: Deal } => !!j.deal && j.deal.status === DealStatus.Open && sameAddr(j.deal.freelancer, zeroAddress));

  if (jobs.length === 0)
    return (
      <div className="space-y-2 rounded-md border border-dashed border-rule-strong bg-sheet px-5 py-6">
        <p className="text-sm font-semibold text-ink">{t.none}</p>
        <p className="max-w-prose text-sm text-ink-2">{t.noneBody}</p>
      </div>
    );

  return (
    <ul className="overflow-hidden rounded-md border border-rule bg-sheet">
      {jobs.map(({ id, deal, proposals }, i) => {
        const live = proposals.filter((p) => !p.withdrawn).length;
        const applied = proposals.some((p) => sameAddr(p.freelancer, address));
        const own = sameAddr(deal.client, address);
        return (
          <Fragment key={id.toString()}>
            {i > 0 && <li className="perforation mx-4" aria-hidden />}
            <li>
              <Link href={`/deals/${id}`} className="group block px-4 py-4 transition-colors duration-150 hover:bg-tint-2 focus-visible:bg-tint-2 sm:px-5">
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <p className="figures text-xs text-ink-3">
                      {t.no} {dealNo(id)}
                    </p>
                    <p className="truncate font-semibold text-ink group-hover:underline">{deal.title}</p>
                    {deal.description && <p className="mt-0.5 line-clamp-2 max-w-[65ch] text-sm text-ink-2">{deal.description}</p>}
                    <p className="mt-1.5 flex flex-wrap items-center gap-x-1.5 text-sm text-ink-2">
                      <span className="figures">{t.from(short(deal.client))}</span>
                      <span className="text-rule-strong">·</span>
                      <span>
                        <span className="figures">{live}</span> {t.proposals(live)}
                      </span>
                      {(applied || own) && (
                        <>
                          <span className="text-rule-strong">·</span>
                          <span className="inline-flex items-center gap-1 font-semibold text-green-deep">
                            <Icon name="check" className="h-3.5 w-3.5" />
                            {own ? t.yourJob : t.applied}
                          </span>
                        </>
                      )}
                    </p>
                  </div>
                  <p className="shrink-0 text-right">
                    <span className="figures block text-lg font-bold text-ink">{figure(deal.totalAmount, deal.token)}</span>
                    <span className="text-xs text-ink-3">{t.locked(symbol(deal.token))}</span>
                  </p>
                </div>
                <div className="mt-3">
                  <TrustBar segments={[{ key: "h", amount: deal.totalAmount, state: "held" }]} total={deal.totalAmount} size="sm" />
                </div>
              </Link>
            </li>
          </Fragment>
        );
      })}
    </ul>
  );
}
