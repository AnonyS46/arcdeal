"use client";

import Link from "next/link";
import { short } from "@/lib/format";
import { useCopy } from "@/lib/i18n";
import { useProfile, useRating } from "@/lib/social";
import { Icon } from "./Icon";

const COPY = {
  en: { stars: (n: string) => `${n} out of 5 stars`, reviews: (n: number) => (n === 1 ? "1 review" : `${n} reviews`), none: "No reviews yet" },
  vi: { stars: (n: string) => `${n} trên 5 sao`, reviews: (n: number) => `${n} đánh giá`, none: "Chưa có đánh giá" },
};

/** Five stars, filled up to `value` (rounded to the nearest half is not needed: whole stars read faster). */
export function Stars({ value, className = "h-4 w-4" }: { value: number; className?: string }) {
  const t = useCopy(COPY);
  const full = Math.round(value);
  return (
    <span className="inline-flex items-center gap-0.5 text-green" role="img" aria-label={t.stars(value.toFixed(1))}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Icon key={i} name="star" filled={i <= full} className={`${className} ${i <= full ? "" : "text-rule-strong"}`} />
      ))}
    </span>
  );
}

/** Average stars and review count, compact. Says so plainly when there are none. */
export function RatingLine({ address, quiet = false }: { address: string; quiet?: boolean }) {
  const t = useCopy(COPY);
  const { average, count } = useRating(address);
  if (!count) return quiet ? null : <span className="text-xs text-ink-3">{t.none}</span>;
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-ink-2">
      <Stars value={average} className="h-3.5 w-3.5" />
      <span className="figures font-bold text-ink">{average.toFixed(1)}</span>
      <span>({t.reviews(count)})</span>
    </span>
  );
}

/**
 * A wallet as a person: its profile name when it has one, else the short address, linked to
 * its profile page. The address stays visible next to a name, so a name cannot pose as someone else.
 */
export function PersonLink({ address, withRating = false }: { address: string; withRating?: boolean }) {
  const { profile } = useProfile(address);
  return (
    <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-0.5">
      <Link href={`/u/${address}`} className="rounded-sm font-bold text-ink underline decoration-ink/25 underline-offset-2 hover:decoration-ink" title={address}>
        {profile ? profile.name : <span className="figures">{short(address)}</span>}
      </Link>
      {profile && <span className="figures text-xs text-ink-3">{short(address)}</span>}
      {withRating && <RatingLine address={address} quiet />}
    </span>
  );
}
