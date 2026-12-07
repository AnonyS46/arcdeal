import type { ButtonHTMLAttributes, ReactNode } from "react";
import { explorerTx } from "@/config/chains";
import { useCopy, useLang } from "@/lib/i18n";
import { Icon } from "./Icon";

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-md border border-rule bg-sheet p-5 ${className}`}>{children}</div>;
}

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "ghost" | "danger"; busy?: boolean };

export const buttonBase =
  "inline-flex min-h-10 items-center justify-center gap-2 rounded-md px-4 text-sm font-semibold transition-[background-color,border-color,color,transform] duration-150 ease-out active:translate-y-px disabled:cursor-not-allowed disabled:opacity-45 disabled:active:translate-y-0";

export const buttonStyles = {
  primary: "bg-green text-white hover:bg-green-deep disabled:hover:bg-green",
  ghost: "border border-rule-strong bg-sheet text-ink hover:border-ink-3 hover:bg-tint-2",
  danger: "border border-vermilion/50 bg-sheet text-vermilion hover:bg-vermilion-soft",
} as const;

export function Button({ variant = "primary", busy, disabled, children, className = "", ...rest }: BtnProps) {
  return (
    <button
      {...rest}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      className={`${buttonBase} ${buttonStyles[variant]} ${className}`}
    >
      {busy && <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent" />}
      {children}
    </button>
  );
}

type Tone = "neutral" | "strong" | "green" | "solid" | "red" | "muted";

const TONE: Record<Tone, string> = {
  neutral: "border-rule-strong text-ink-2",
  strong: "border-ink-2 text-ink",
  green: "border-green/50 text-green-deep bg-tint-2",
  solid: "border-green bg-green text-white",
  red: "border-vermilion/50 text-vermilion bg-vermilion-soft",
  muted: "border-rule text-ink-3",
};

const BADGE_TONE: Record<string, Tone> = {
  "Awaiting acceptance": "neutral",
  Hiring: "green",
  Hired: "solid",
  Withdrawn: "muted",
  Active: "green",
  Completed: "solid",
  Cancelled: "muted",
  "Not started": "neutral",
  "Changes requested": "neutral",
  Overdue: "strong",
  "In review": "green",
  Paid: "solid",
  "In dispute": "red",
  Settled: "green",
  Returned: "muted",
};

/** Vietnamese labels for the badge keys above. The tone is always looked up on the English key. */
const BADGE_VI: Record<string, string> = {
  "Awaiting acceptance": "Chờ nhận",
  Hiring: "Đang tuyển",
  Hired: "Đã thuê",
  Withdrawn: "Đã rút",
  Active: "Đang chạy",
  Completed: "Hoàn tất",
  Cancelled: "Đã huỷ",
  "Not started": "Chưa bắt đầu",
  "Changes requested": "Cần sửa",
  Overdue: "Quá hạn",
  "In review": "Đang duyệt",
  Paid: "Đã trả",
  "In dispute": "Tranh chấp",
  Settled: "Đã chốt",
  Returned: "Đã hoàn",
};

const COPY = {
  en: { proof: "Proof on explorer", confirm: "Confirm in your wallet.", done: "Done." },
  vi: { proof: "Xem trên explorer", confirm: "Xác nhận trong ví.", done: "Xong." },
};

// Badge, ProofLink and TxStatus are only rendered inside client components, so they may use the language hooks;
// this file stays without "use client" because server components import its class strings.
export function Badge({ label }: { label: string }) {
  const { lang } = useLang();
  return (
    <span
      className={`inline-flex items-center whitespace-nowrap rounded-sm border px-2 py-0.5 text-xs font-semibold ${TONE[BADGE_TONE[label] ?? "neutral"]}`}
    >
      {lang === "vi" ? (BADGE_VI[label] ?? label) : label}
    </span>
  );
}

/** Link to a transaction on the block explorer. Renders nothing on a chain without one (the local test chain). */
export function ProofLink({ hash }: { hash: string }) {
  const t = useCopy(COPY);
  const link = explorerTx(hash);
  if (!link) return null;
  return (
    <a href={link} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-ink-3 underline hover:text-ink">
      {t.proof} <Icon name="external" className="h-3.5 w-3.5" />
    </a>
  );
}

export function TxStatus({ error, pending, hash }: { error?: string | null; pending?: string | null; hash?: string | null }) {
  const t = useCopy(COPY);
  if (!error && !pending && !hash) return null;
  return (
    <div className="text-sm" role="status" aria-live="polite">
      {pending && (
        <p className="flex items-center gap-2 text-ink-2">
          <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-green border-t-transparent" />
          {pending}. {t.confirm}
        </p>
      )}
      {error && (
        <p className="flex items-start gap-2 rounded-md border border-vermilion/40 bg-vermilion-soft px-3 py-2 text-vermilion">
          <Icon name="alert" className="mt-0.5 h-4 w-4" />
          {error}
        </p>
      )}
      {!pending && !error && hash && (
        <p className="flex items-center gap-2 text-green-deep">
          <Icon name="check" />
          {t.done}
          <ProofLink hash={hash} />
        </p>
      )}
    </div>
  );
}

/** A text field's border, padding, type and focus/invalid states, without a width. */
export const inputBase =
  "min-h-10 rounded-md border border-rule-strong bg-sheet px-3 py-2 text-base text-ink outline-none transition-[border-color,box-shadow] duration-150 placeholder:text-ink-3 focus:border-green focus:shadow-[0_0_0_3px_rgb(46_107_87/0.18)] aria-[invalid=true]:border-vermilion aria-[invalid=true]:focus:border-vermilion aria-[invalid=true]:focus:shadow-[0_0_0_3px_rgb(184_67_47/0.18)] sm:text-sm";

/** The usual field: as wide as its container. For a fixed width, start from `inputBase` (two widths on one element do not mix). */
export const inputCls = `w-full ${inputBase}`;

export function Field({ label, hint, children, className = "" }: { label: string; hint?: string; children: ReactNode; className?: string }) {
  return (
    <label className={`block space-y-1.5 ${className}`}>
      <span className="block text-sm font-semibold text-ink">{label}</span>
      {children}
      {hint && <span className="block text-xs text-ink-3">{hint}</span>}
    </label>
  );
}
