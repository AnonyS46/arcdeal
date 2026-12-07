import { formatUnits } from "viem";
import { tokenInfo } from "@/config/contracts";

export const DEAL_STATUS = ["Awaiting acceptance", "Active", "Completed", "Cancelled"] as const;
// Plain-language labels; the contract names (Pending, Submitted, …) stay in the code only.
export const MS_STATUS = ["Not started", "In review", "Paid", "In dispute", "Settled", "Returned"] as const;

export const DealStatus = { Open: 0, Active: 1, Completed: 2, Cancelled: 3 } as const;
export const MsStatus = { Pending: 0, Submitted: 1, Released: 2, Disputed: 3, Resolved: 4, Refunded: 5 } as const;

export function short(addr?: string) {
  return addr ? `${addr.slice(0, 6)}…${addr.slice(-4)}` : "";
}

export function money(amount: bigint | undefined, token?: string) {
  const t = tokenInfo(token);
  const n = Number(formatUnits(amount ?? 0n, t?.decimals ?? 6));
  const s = n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `${s} ${t?.symbol ?? ""}`.trim();
}

/** Amount without the currency, for figure columns. */
export function figure(amount: bigint | undefined, token?: string) {
  const t = tokenInfo(token);
  const n = Number(formatUnits(amount ?? 0n, t?.decimals ?? 6));
  return n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function symbol(token?: string) {
  return tokenInfo(token)?.symbol ?? "";
}

const ONES = ["", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
const SCALES = ["", "thousand", "million", "billion", "trillion"];

function under1000(n: number) {
  const out: string[] = [];
  if (n >= 100) out.push(`${ONES[Math.floor(n / 100)]} hundred`);
  const r = n % 100;
  if (r >= 20) out.push(TENS[Math.floor(r / 10)] + (r % 10 ? `-${ONES[r % 10]}` : ""));
  else if (r > 0) out.push(ONES[r]);
  return out.join(" ");
}

const VI_DIGITS = ["không", "một", "hai", "ba", "bốn", "năm", "sáu", "bảy", "tám", "chín"];
const VI_SCALES = ["", "nghìn", "triệu", "tỷ", "nghìn tỷ"];

/** 0–999 in Vietnamese. `full` writes the hundreds even when zero ("không trăm lẻ năm"), as inner groups need. */
function viUnder1000(n: number, full: boolean) {
  const h = Math.floor(n / 100);
  const t = Math.floor((n % 100) / 10);
  const u = n % 10;
  const out: string[] = [];
  if (h || full) out.push(`${VI_DIGITS[h]} trăm`);
  if (t > 1) out.push(`${VI_DIGITS[t]} mươi`);
  else if (t === 1) out.push("mười");
  else if (u && (h || full)) out.push("lẻ");
  if (u) {
    if (u === 1 && t > 1) out.push("mốt");
    else if (u === 5 && t > 0) out.push("lăm");
    else if (u === 4 && t > 1) out.push("tư");
    else out.push(VI_DIGITS[u]);
  }
  return out.join(" ");
}

/** "Four hundred twenty and 50/100" (or "Bốn trăm hai mươi và 50/100"), as written on a cheque. */
export function amountInWords(amount: bigint, decimals = 6, lang: "en" | "vi" = "en") {
  const unit = 10n ** BigInt(decimals);
  let whole = amount / unit;
  const cents = Number(((amount % unit) * 100n) / unit);
  const parts: string[] = [];
  let scale = 0;
  const scales = lang === "vi" ? VI_SCALES : SCALES;
  if (whole === 0n) parts.push(lang === "vi" ? "không" : "zero");
  while (whole > 0n && scale < scales.length) {
    const chunk = Number(whole % 1000n);
    const more = whole >= 1000n;
    if (chunk) {
      const words = lang === "vi" ? viUnder1000(chunk, more) : under1000(chunk);
      parts.unshift(words + (scales[scale] ? ` ${scales[scale]}` : ""));
    }
    whole /= 1000n;
    scale++;
  }
  const words = parts.join(" ");
  return `${words.charAt(0).toUpperCase()}${words.slice(1)} ${lang === "vi" ? "và" : "and"} ${String(cents).padStart(2, "0")}/100`;
}

export function dealNo(id: bigint | number | string) {
  return String(id).padStart(4, "0");
}

/** A countdown: "2d 3h" in English, "2 ngày 3 giờ" in Vietnamese (no common short forms there). */
export function duration(seconds: number, lang: "en" | "vi" = "en") {
  const [now, dd, hh, mm] = lang === "vi" ? ["ngay bây giờ", " ngày", " giờ", " phút"] : ["now", "d", "h", "m"];
  if (seconds <= 0) return now;
  const d = Math.floor(seconds / 86400);
  const h = Math.floor((seconds % 86400) / 3600);
  const m = Math.ceil((seconds % 3600) / 60);
  if (d) return `${d}${dd} ${h}${hh}`;
  if (h) return `${h}${hh} ${m}${mm}`;
  return `${m}${mm}`;
}

/** A length of time as written into a deal ("30 days", "10 minutes"), not a countdown. */
export function period(seconds: number, lang: "en" | "vi" = "en") {
  const units: [number, string, string][] = [[86400, "day", "ngày"], [3600, "hour", "giờ"], [60, "minute", "phút"]];
  for (const [size, en, vi] of units) {
    if (seconds >= size && seconds % size === 0) {
      const n = seconds / size;
      return lang === "vi" ? `${n} ${vi}` : `${n} ${en}${n === 1 ? "" : "s"}`;
    }
  }
  return duration(seconds, lang);
}

/** The escrow refuses any one text longer than this (MAX_TEXT_BYTES in the contract). */
export const MAX_TEXT_BYTES = 4000;

/** Size of a text the way the contract counts it: UTF-8 bytes, so "ệ" counts as 3. */
export function byteLength(text: string) {
  return new TextEncoder().encode(text).length;
}

export function sameAddr(a?: string, b?: string) {
  return !!a && !!b && a.toLowerCase() === b.toLowerCase();
}
