import Link from "next/link";
import { zeroAddress } from "viem";
import { DealStatus, dealNo, figure, sameAddr, short, symbol } from "@/lib/format";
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

function nextStep(d: DealView, role: Role, me?: string): { text: string; yours: boolean } {
  if (role === "applicant") {
    if (d.status === DealStatus.Open && isJob(d)) return { text: "Proposal sent, waiting for the client", yours: false };
    if (sameAddr(d.freelancer, me)) return { text: "You were hired", yours: true };
    if (d.status === DealStatus.Cancelled) return { text: "Job closed by the client", yours: false };
    return { text: "Another freelancer was hired", yours: false };
  }
  if (d.status === DealStatus.Open && isJob(d))
    return role === "client" ? { text: "Open job. Review proposals", yours: true } : { text: "Choosing a freelancer", yours: false };
  if (d.status === DealStatus.Open)
    return role === "freelancer"
      ? { text: "Funded. Accept or decline", yours: true }
      : { text: "Waiting for the freelancer to accept", yours: false };
  if (d.status === DealStatus.Cancelled) return { text: "Cancelled, refunded to client", yours: false };
  if (d.status === DealStatus.Completed) return { text: "Closed, nothing left in trust", yours: false };
  return { text: "In progress", yours: false };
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
  const other =
    role === "freelancer" || role === "applicant"
      ? `From ${short(deal.client)}`
      : isJob(deal)
        ? "Open job"
        : `To ${short(deal.freelancer)}`;
  const step = nextStep(deal, role, me);
  return (
    <Link
      href={`/deals/${deal.id}`}
      className="group block px-4 py-4 transition-colors duration-150 hover:bg-tint-2 focus-visible:bg-tint-2 sm:px-5"
    >
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="figures text-xs text-ink-3">No. {dealNo(deal.id)}</p>
          <p className="truncate font-semibold text-ink group-hover:underline">{deal.title}</p>
          <p className="mt-0.5 text-sm text-ink-2">
            <span className={other === "Open job" ? "font-semibold text-ink" : "figures"}>{other}</span>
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
