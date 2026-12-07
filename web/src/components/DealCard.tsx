import Link from "next/link";
import { zeroAddress } from "viem";
import { DealStatus, dealNo, figure, sameAddr, short, symbol } from "@/lib/format";
import { useCopy } from "@/lib/i18n";
import { TrustBar, type Segment } from "./Cheque";

export type DealView = {
  id: bigint;
  client: `0x${string}`;
  freelancer: `0x${string}`;
  token: `0x${string}`;
  status: number;
  totalAmount: bigint;
  releasedAmount: bigint;
  refundedAmount: bigint;
  title: string;
};

export type Role = "client" | "freelancer" | "arbiter" | "applicant";

const isJob = (d: DealView) => sameAddr(d.freelancer, zeroAddress);

const COPY = {
  en: {
    proposalSent: "Proposal sent, waiting for the client",
    hired: "You were hired",
    jobClosed: "Job closed by the client",
    otherHired: "Another freelancer was hired",
    reviewProposals: "Open job. Review proposals",
    choosing: "Choosing a freelancer",
    acceptOrDecline: "Funded. Accept or decline",
    waitingAccept: "Waiting for the freelancer to accept",
    cancelled: "Cancelled, refunded to client",
    closed: "Closed, nothing left in trust",
    inProgress: "In progress",
    from: (a: string) => `From ${a}`,
    to: (a: string) => `To ${a}`,
    openJob: "Open job",
    no: "No.",
  },
  vi: {
    proposalSent: "Đã gửi đề xuất, chờ khách hàng",
    hired: "Bạn đã được thuê",
    jobClosed: "Khách hàng đã đóng job",
    otherHired: "Khách hàng đã thuê freelancer khác",
    reviewProposals: "Job đang mở. Xem các đề xuất",
    choosing: "Đang chọn freelancer",
    acceptOrDecline: "Đã nạp tiền. Nhận hoặc từ chối",
    waitingAccept: "Chờ freelancer nhận deal",
    cancelled: "Đã huỷ, đã hoàn tiền cho khách hàng",
    closed: "Đã đóng, không còn tiền ký quỹ",
    inProgress: "Đang thực hiện",
    from: (a: string) => `Từ ${a}`,
    to: (a: string) => `Gửi ${a}`,
    openJob: "Job đang mở",
    no: "Số",
  },
};

type Copy = (typeof COPY)["en"];

function nextStep(d: DealView, role: Role, t: Copy, me?: string): { text: string; yours: boolean } {
  if (role === "applicant") {
    if (d.status === DealStatus.Open && isJob(d)) return { text: t.proposalSent, yours: false };
    if (sameAddr(d.freelancer, me)) return { text: t.hired, yours: true };
    if (d.status === DealStatus.Cancelled) return { text: t.jobClosed, yours: false };
    return { text: t.otherHired, yours: false };
  }
  if (d.status === DealStatus.Open && isJob(d))
    return role === "client" ? { text: t.reviewProposals, yours: true } : { text: t.choosing, yours: false };
  if (d.status === DealStatus.Open)
    return role === "freelancer" ? { text: t.acceptOrDecline, yours: true } : { text: t.waitingAccept, yours: false };
  if (d.status === DealStatus.Cancelled) return { text: t.cancelled, yours: false };
  if (d.status === DealStatus.Completed) return { text: t.closed, yours: false };
  return { text: t.inProgress, yours: false };
}

export function dealSegments(d: Pick<DealView, "totalAmount" | "releasedAmount" | "refundedAmount" | "status">): Segment[] {
  if (d.status === DealStatus.Cancelled) return [{ key: "r", amount: d.totalAmount, state: "returned" }];
  const held = d.totalAmount - d.releasedAmount - d.refundedAmount;
  return [
    { key: "c", amount: d.releasedAmount, state: "cleared" },
    { key: "h", amount: held, state: "held" },
    { key: "r", amount: d.refundedAmount, state: "returned" },
  ];
}

/** One deal as a cheque stub in the list. */
export function DealCard({ deal, role, me }: { deal: DealView; role: Role; me?: string }) {
  const t = useCopy(COPY);
  const openJob = role !== "freelancer" && role !== "applicant" && isJob(deal);
  const other =
    role === "freelancer" || role === "applicant" ? t.from(short(deal.client)) : openJob ? t.openJob : t.to(short(deal.freelancer));
  const step = nextStep(deal, role, t, me);
  return (
    <Link
      href={`/deals/${deal.id}`}
      className="group block px-4 py-4 transition-colors duration-150 hover:bg-tint-2 focus-visible:bg-tint-2 sm:px-5"
    >
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-xs text-ink-3">
            {t.no} <span className="figures">{dealNo(deal.id)}</span>
          </p>
          <p className="truncate font-semibold text-ink group-hover:underline">{deal.title}</p>
          <p className="mt-0.5 text-sm text-ink-2">
            <span className={openJob ? "font-semibold text-ink" : "figures"}>{other}</span>
            <span className="mx-1.5 text-rule-strong">·</span>
            <span className={step.yours ? "font-semibold text-green-deep" : ""}>{step.text}</span>
          </p>
        </div>
        <p className="shrink-0 text-right">
          <span className="figures block text-lg font-bold text-ink">{figure(deal.totalAmount, deal.token)}</span>
          <span className="text-xs text-ink-3">{symbol(deal.token)}</span>
        </p>
      </div>
      <div className="mt-3">
        <TrustBar segments={dealSegments(deal)} total={deal.totalAmount} size="sm" />
      </div>
    </Link>
  );
}
