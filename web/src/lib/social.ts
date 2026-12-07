"use client";

import { useReadContract, useReadContracts } from "wagmi";
import { profilesAbi, reviewsAbi } from "@/config/abi";
import { deployment } from "@/config/contracts";

export const PROFILES = deployment?.profiles;
export const REVIEWS = deployment?.reviews;

/** Byte limits, the same as ArcProfiles. */
export const PROFILE_LIMITS = { name: 60, headline: 120, bio: 2_000, skills: 300, contact: 200 } as const;
export const MAX_COMMENT_BYTES = 500;

export type Profile = { name: string; headline: string; bio: string; skills: string; contact: string; updatedAt: bigint };
export type Review = { dealId: bigint; reviewer: `0x${string}`; subject: `0x${string}`; rating: number; createdAt: bigint; comment: string };

/** A wallet's profile, or undefined when it has none (or profiles are not on this chain). */
export function useProfile(address?: string) {
  const q = useReadContract({
    address: PROFILES,
    abi: profilesAbi,
    functionName: "getProfile",
    args: [address as `0x${string}`],
    query: { enabled: !!PROFILES && !!address },
  });
  const p = q.data as Profile | undefined;
  return { profile: p && p.updatedAt > 0n ? p : undefined, isLoading: q.isLoading };
}

/** Average stars and how many reviews a wallet has received. */
export function useRating(address?: string) {
  const base = { address: REVIEWS, abi: reviewsAbi, args: [address as `0x${string}`] } as const;
  const q = useReadContracts({
    contracts: [
      { ...base, functionName: "ratingSum" },
      { ...base, functionName: "ratingCount" },
    ],
    query: { enabled: !!REVIEWS && !!address },
  });
  const sum = (q.data?.[0]?.result as bigint | undefined) ?? 0n;
  const count = Number((q.data?.[1]?.result as bigint | undefined) ?? 0n);
  return { average: count ? Number(sum) / count : 0, count };
}

/** Comma-separated text to a clean list. */
export function splitList(text: string) {
  const seen = new Set<string>();
  return text
    .split(",")
    .map((s) => s.trim())
    .filter((s) => s && !seen.has(s.toLowerCase()) && seen.add(s.toLowerCase()));
}

/** A contact string as a link when it plainly is one: a URL, a t.me handle, an email address. */
export function contactHref(contact: string): string | undefined {
  const c = contact.trim();
  if (/^https?:\/\/\S+$/i.test(c)) return c;
  if (/^(t\.me|wa\.me|x\.com|github\.com|linkedin\.com)\/\S+$/i.test(c)) return `https://${c}`;
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c)) return `mailto:${c}`;
  return undefined;
}
