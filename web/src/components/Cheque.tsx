import type { ReactNode } from "react";
import { amountInWords, dealNo, figure, symbol } from "@/lib/format";
import { useCopy, useLang } from "@/lib/i18n";

export type SegmentState = "held" | "review" | "cleared" | "settled" | "disputed" | "returned";

export type Segment = { key: string; amount: bigint; state: SegmentState; label?: string };

const SEG_CLASS: Record<SegmentState, string> = {
  held: "guilloche-fine border border-green/35",
  review: "guilloche-fine border-2 border-green",
  cleared: "bg-green",
  settled: "bg-green-soft",
  disputed: "hatch-dispute border border-vermilion/60",
  returned: "hatch-return border border-ink-3/40",
};

const COPY: { en: Copy; vi: Copy } = {
  en: {
    seg: {
      held: "Held in trust",
      review: "In review",
      cleared: "Paid out",
      settled: "Split after a dispute",
      disputed: "In dispute",
      returned: "Returned to client",
    },
    deal: "ArcDeal · Deal",
    no: "No.",
    payTo: "Pay to the order of",
    from: "From",
    specimen: "SPECIMEN",
  },
  vi: {
    seg: {
      held: "Đang ký quỹ",
      review: "Đang duyệt",
      cleared: "Đã trả",
      settled: "Chia sau tranh chấp",
      disputed: "Tranh chấp",
      returned: "Đã hoàn cho khách hàng",
    },
    deal: "ArcDeal · Deal",
    no: "Số",
    payTo: "Trả cho",
    from: "Từ",
    specimen: "MẪU",
  },
};

type Copy = { seg: Record<SegmentState, string>; deal: string; no: string; payTo: string; from: string; specimen: string };

/**
 * Where the money is: one bar, each segment sized by its share of the deal.
 * Reused on the deal list, the cheque face and the specimen.
 */
export function TrustBar({ segments, total, size = "md" }: { segments: Segment[]; total: bigint; size?: "sm" | "md" }) {
  const SEG_LABEL = useCopy(COPY).seg;
  const t = total > 0n ? total : 1n;
  const h = size === "sm" ? "h-2" : "h-3.5";
  return (
    <div className={`flex w-full gap-[3px] ${h}`} role="img" aria-label={segments.map((s) => `${s.label ?? SEG_LABEL[s.state]} ${Number((s.amount * 1000n) / t) / 10}%`).join(", ")}>
      {segments
        .filter((s) => s.amount > 0n)
        .map((s) => (
          <span
            key={s.key}
            className={`bar-fill block h-full rounded-[2px] ${SEG_CLASS[s.state]}`}
            style={{ flexGrow: Number((s.amount * 10000n) / t), flexBasis: 0 }}
            title={`${s.label ?? SEG_LABEL[s.state]}`}
          />
        ))}
    </div>
  );
}

export function TrustLegend({ segments, token }: { segments: Segment[]; token?: string }) {
  const SEG_LABEL = useCopy(COPY).seg;
  const byState = new Map<SegmentState, bigint>();
  for (const s of segments) byState.set(s.state, (byState.get(s.state) ?? 0n) + s.amount);
  const order: SegmentState[] = ["cleared", "settled", "review", "held", "disputed", "returned"];
  return (
    <ul className="flex flex-wrap gap-x-5 gap-y-1.5 text-xs text-ink-2">
      {order
        .filter((k) => (byState.get(k) ?? 0n) > 0n)
        .map((k) => (
          <li key={k} className="flex items-center gap-1.5">
            <span className={`inline-block h-2.5 w-4 rounded-[2px] ${SEG_CLASS[k]}`} aria-hidden />
            {SEG_LABEL[k]}
            <span className="figures text-ink">{figure(byState.get(k), token)}</span>
          </li>
        ))}
    </ul>
  );
}

/**
 * The deal as a cheque already written and held in trust.
 * Amount in figures and in words; the parties; the trust bar.
 */
export function ChequeFace({
  id,
  title,
  status,
  payee,
  payer,
  total,
  token,
  segments,
  footer,
  specimen = false,
}: {
  id: bigint | number;
  title: string;
  status: ReactNode;
  payee: ReactNode;
  payer: ReactNode;
  total: bigint;
  token?: string;
  segments: Segment[];
  footer?: ReactNode;
  specimen?: boolean;
}) {
  const t = useCopy(COPY);
  const { lang } = useLang();
  const sym = specimen ? "USDC" : symbol(token);
  return (
    <article className="guilloche relative overflow-hidden rounded-md border border-green/30 shadow-[0_1px_2px_rgb(16_20_19/0.06),0_8px_24px_-12px_rgb(31_77_62/0.25)]">
      <div className="space-y-5 p-4 sm:p-6">
        <header className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-green-deep">
              {t.deal}{" "}
              <span className="figures">
                {t.no} {dealNo(id)}
              </span>
            </p>
            <h1 className="mt-1 text-xl font-bold tracking-tight text-balance text-ink sm:text-2xl">{title}</h1>
          </div>
          <div className="shrink-0">{status}</div>
        </header>

        <div className="grid gap-4 sm:grid-cols-[1fr_auto] sm:items-end">
          <div className="min-w-0 space-y-3">
            <div>
              <p className="text-xs text-green-deep">{t.payTo}</p>
              <div className="border-b border-ink/40 pb-1 text-base font-semibold">{payee}</div>
            </div>
            <div>
              <p className="text-xs text-green-deep">{t.from}</p>
              <div className="border-b border-ink/25 pb-1 text-sm text-ink-2">{payer}</div>
            </div>
          </div>
          <div className="rounded-sm border-2 border-ink/80 bg-sheet/85 px-3 py-2 text-right">
            <p className="text-xs text-ink-3">{sym}</p>
            <p className="figures text-2xl font-bold text-ink sm:text-3xl">{specimen ? figure(total) : figure(total, token)}</p>
          </div>
        </div>

        <p className="border-b border-ink/25 pb-1 text-sm text-ink">
          <span className="figures">{amountInWords(total, 6, lang)}</span> <span className="text-ink-2">{sym}</span>
        </p>

        <div className="space-y-2">
          <TrustBar segments={segments} total={total} />
          <TrustLegend segments={segments} token={specimen ? undefined : token} />
        </div>
      </div>
      {footer && <footer className="border-t border-green/25 bg-sheet/60 px-4 py-2.5 sm:px-6">{footer}</footer>}
      {specimen && (
        <span
          aria-hidden
          className="pointer-events-none absolute top-1/2 left-1/2 rounded-sm border-2 border-vermilion/55 px-3 py-1 text-2xl font-bold tracking-[0.2em] text-vermilion/55"
          style={{ transform: "translate(-50%, -50%) rotate(-8deg)" }}
        >
          {t.specimen}
        </span>
      )}
    </article>
  );
}
