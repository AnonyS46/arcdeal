"use client";

import Link from "next/link";
import { Fragment, useState } from "react";
import { useAccount, useReadContract, useReadContracts } from "wagmi";
import { escrowAbi } from "@/config/abi";
import { deployment } from "@/config/contracts";
import { useCopy } from "@/lib/i18n";
import { DealCard, type DealView, type Role } from "./DealCard";
import { Icon } from "./Icon";
import { buttonBase, buttonStyles } from "./ui";

const ROLES = [
  { key: "client", fn: "getClientDeals" },
  { key: "freelancer", fn: "getFreelancerDeals" },
  { key: "applicant", fn: "getProposalDeals" },
  { key: "arbiter", fn: "getArbiterDeals" },
] as const;

const COPY = {
  en: {
    heading: "Your deals",
    tabs: "Your role in the deal",
    roles: { client: "I'm paying", freelancer: "I'm getting paid", applicant: "My proposals", arbiter: "I'm arbiter" },
    empty: {
      client: "Deals you fund appear here. The full budget is locked when you create a deal, and you release it one milestone at a time.",
      freelancer: "When a client creates a deal for your wallet, or hires you for a job, it appears here. Send clients your wallet address, or apply for open jobs.",
      applicant: "Jobs you have sent a proposal for appear here, with where each one stands.",
      arbiter: "Deals that name you as the neutral arbiter appear here. You only act if a milestone is disputed.",
    },
    create: "Create a deal",
    findWork: "Find work",
  },
  vi: {
    heading: "Deal của bạn",
    tabs: "Vai trò của bạn trong deal",
    roles: { client: "Tôi trả tiền", freelancer: "Tôi nhận tiền", applicant: "Đề xuất của tôi", arbiter: "Tôi là trọng tài" },
    empty: {
      client: "Các deal bạn cấp vốn sẽ hiện ở đây. Toàn bộ ngân sách được khoá khi bạn tạo deal, và bạn giải ngân theo từng mốc.",
      freelancer: "Khi khách hàng tạo deal cho ví của bạn, hoặc thuê bạn cho một job, deal đó sẽ hiện ở đây. Hãy gửi địa chỉ ví cho khách hàng, hoặc ứng tuyển các job đang mở.",
      applicant: "Các job bạn đã gửi đề xuất sẽ hiện ở đây, kèm tình trạng của từng job.",
      arbiter: "Các deal chọn bạn làm trọng tài trung lập sẽ hiện ở đây. Bạn chỉ cần xử lý khi một mốc bị tranh chấp.",
    },
    create: "Tạo deal",
    findWork: "Tìm việc",
  },
};

export function Dashboard() {
  const { address } = useAccount();
  const [role, setRole] = useState<(typeof ROLES)[number]>(ROLES[0]);
  const t = useCopy(COPY);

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
        <h1 id="deals-heading" className="text-2xl font-bold tracking-tight">{t.heading}</h1>
      </div>

      <div role="tablist" aria-label={t.tabs} className="flex gap-1 overflow-x-auto border-b border-rule">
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
              {t.roles[r.key]}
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
  const t = useCopy(COPY);
  const body = t.empty[role];
  return (
    <div className="space-y-3 rounded-md border border-dashed border-rule-strong bg-sheet px-5 py-6">
      <p className="max-w-prose text-sm text-ink-2">{body}</p>
      {role === "client" && (
        <Link href="/deals/new" className={`${buttonBase} ${buttonStyles.primary}`}>
          <Icon name="plus" /> {t.create}
        </Link>
      )}
      {(role === "freelancer" || role === "applicant") && (
        <Link href="/jobs" className={`${buttonBase} ${buttonStyles.ghost}`}>
          {t.findWork}
        </Link>
      )}
      {role === "freelancer" && address && (
        <p className="figures break-all rounded-sm bg-tint-2 px-3 py-2 text-sm text-ink">{address}</p>
      )}
    </div>
  );
}
