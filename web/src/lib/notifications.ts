"use client";

import { useQuery } from "@tanstack/react-query";
import { useCallback, useSyncExternalStore } from "react";
import { pad, parseEventLogs, toHex, type Log } from "viem";
import { usePublicClient, useReadContracts } from "wagmi";
import { escrowAbi, reviewsAbi } from "@/config/abi";
import { appChain } from "@/config/chains";
import { deployment } from "@/config/contracts";
import { DealStatus, money, MsStatus, sameAddr } from "./format";
import { REVIEWS } from "./social";

type Lang = "en" | "vi";
type DealLite = { client: string; freelancer: string; arbiter: string; title: string; token: string; status: number };
/** What is true now, so a "to do" tag drops off once the step is done. */
type Now = { deal: DealLite; ms: readonly { status: number }[]; reviewed: boolean; hiredInTx: Set<string> };

export type Notice = {
  key: string;
  block: bigint;
  dealId?: bigint;
  href: string;
  text: string;
  /** Asks the reader to do something (review work, withdraw, leave a review), not just news. */
  action: boolean;
};

const T = {
  en: {
    offered: (t: string) => `You were offered a deal: ${t}`,
    proposal: (t: string) => `New proposal on ${t}`,
    hired: (t: string) => `You were hired for ${t}`,
    accepted: (t: string) => `The freelancer accepted ${t}`,
    cancelled: (t: string) => `${t} was cancelled and refunded`,
    submitted: (n: number, t: string) => `Milestone ${n} of ${t} was delivered`,
    revision: (n: number, t: string) => `Changes requested on milestone ${n} of ${t}`,
    paid: (amt: string, n: number, t: string) => `You were paid ${amt} for milestone ${n} of ${t}`,
    reclaimed: (n: number, t: string) => `The client took back milestone ${n} of ${t} after the deadline`,
    refunded: (n: number, t: string) => `The freelancer returned milestone ${n} of ${t}`,
    dispute: (n: number, t: string) => `A dispute was opened on milestone ${n} of ${t}`,
    settled: (n: number, t: string) => `The dispute on milestone ${n} of ${t} was settled`,
    completed: (t: string) => `${t} is finished`,
    held: (amt: string) => `${amt} is held for you to withdraw`,
    reviewed: (n: number) => `You received a ${n}-star review`,
  },
  vi: {
    offered: (t: string) => `Bạn được mời nhận deal: ${t}`,
    proposal: (t: string) => `Có đề xuất mới cho ${t}`,
    hired: (t: string) => `Bạn đã được thuê cho ${t}`,
    accepted: (t: string) => `Freelancer đã nhận ${t}`,
    cancelled: (t: string) => `${t} đã bị huỷ và hoàn tiền`,
    submitted: (n: number, t: string) => `Mốc ${n} của ${t} đã được nộp`,
    revision: (n: number, t: string) => `Khách hàng yêu cầu sửa mốc ${n} của ${t}`,
    paid: (amt: string, n: number, t: string) => `Bạn đã nhận ${amt} cho mốc ${n} của ${t}`,
    reclaimed: (n: number, t: string) => `Khách hàng đã lấy lại mốc ${n} của ${t} vì quá hạn`,
    refunded: (n: number, t: string) => `Freelancer đã trả lại mốc ${n} của ${t}`,
    dispute: (n: number, t: string) => `Có tranh chấp ở mốc ${n} của ${t}`,
    settled: (n: number, t: string) => `Tranh chấp ở mốc ${n} của ${t} đã được chốt`,
    completed: (t: string) => `${t} đã xong`,
    held: (amt: string) => `Có ${amt} đang giữ để bạn rút về`,
    reviewed: (n: number) => `Bạn nhận được một đánh giá ${n} sao`,
  },
};

/** What one event means for `me`, or null when it is not news for them (including their own actions). */
function describe(l: ReturnType<typeof parseEventLogs<typeof escrowAbi>>[number], now: Now | undefined, me: string, lang: Lang) {
  const t = T[lang];
  const a = l.args as Record<string, unknown>;
  const n = typeof a.index === "bigint" ? Number(a.index) + 1 : 0;
  if (!now) return null;
  const d = now.deal;
  const msNow = n ? now.ms[n - 1]?.status : undefined;
  const title = `“${d.title}”`;
  const isClient = sameAddr(d.client, me);
  const isFreelancer = sameAddr(d.freelancer, me);
  const isArbiter = sameAddr(d.arbiter, me);
  switch (l.eventName) {
    case "DealCreated":
      return sameAddr(a.freelancer as string, me) && !isClient ? { text: t.offered(title), action: d.status === DealStatus.Open } : null;
    case "ProposalSubmitted":
      return isClient ? { text: t.proposal(title), action: d.status === DealStatus.Open } : null;
    case "FreelancerHired":
      return sameAddr(a.freelancer as string, me) ? { text: t.hired(title), action: false } : null;
    case "DealAccepted":
      // Hiring from a proposal emits DealAccepted too; that one is the client's own doing.
      return isClient && !now.hiredInTx.has(l.transactionHash) ? { text: t.accepted(title), action: false } : null;
    case "DealCancelled":
      return !sameAddr(a.by as string, me) && isFreelancer ? { text: t.cancelled(title), action: false } : null;
    case "MilestoneSubmitted":
      return isClient ? { text: t.submitted(n, title), action: msNow === MsStatus.Submitted } : null;
    case "RevisionRequested":
      return isFreelancer ? { text: t.revision(n, title), action: msNow === MsStatus.Pending && d.status === DealStatus.Active } : null;
    case "MilestoneReleased":
      return isFreelancer ? { text: t.paid(money(a.toFreelancer as bigint, d.token), n, title), action: false } : null;
    case "MilestoneReclaimed":
      return isFreelancer ? { text: t.reclaimed(n, title), action: false } : null;
    case "MilestoneRefunded":
      return isClient ? { text: t.refunded(n, title), action: false } : null;
    case "DisputeOpened":
      return !sameAddr(a.by as string, me) && (isClient || isFreelancer || isArbiter) ? { text: t.dispute(n, title), action: isArbiter && msNow === MsStatus.Disputed } : null;
    case "DisputeResolved":
      return isClient || isFreelancer ? { text: t.settled(n, title), action: false } : null;
    case "DealCompleted":
      return isClient || isFreelancer ? { text: t.completed(title), action: !!REVIEWS && !now.reviewed } : null;
    case "PaymentHeld":
      return sameAddr(a.to as string, me) ? { text: t.held(money(a.amount as bigint, a.token as string)), action: false } : null;
    default:
      return null;
  }
}

/**
 * News for the connected wallet, built from on-chain events of the deals it is part of
 * (as client, freelancer, arbiter or applicant) and the reviews it received. No server:
 * the list is rebuilt from the chain every 20 seconds while the page is open.
 */
export function useNotifications(me: `0x${string}` | undefined, lang: Lang) {
  const client = usePublicClient();
  const escrow = deployment?.escrow;
  const base = { address: escrow, abi: escrowAbi, args: [me as `0x${string}`] } as const;
  const ids = useReadContracts({
    contracts: [
      { ...base, functionName: "getClientDeals" },
      { ...base, functionName: "getFreelancerDeals" },
      { ...base, functionName: "getArbiterDeals" },
      { ...base, functionName: "getProposalDeals" },
    ],
    query: { enabled: !!escrow && !!me, refetchInterval: 20_000 },
  });
  const dealIds = [...new Set((ids.data ?? []).flatMap((r) => (r.result as readonly bigint[] | undefined) ?? []))].sort((x, y) => Number(x - y));
  const deals = useReadContracts({
    contracts: dealIds.map((id) => ({ address: escrow, abi: escrowAbi, functionName: "getDeal", args: [id] }) as const),
    query: { enabled: dealIds.length > 0 },
  });
  const extra = useReadContracts({
    contracts: dealIds.flatMap((id) => [
      { address: escrow, abi: escrowAbi, functionName: "getMilestones", args: [id] } as const,
      { address: REVIEWS, abi: reviewsAbi, functionName: "hasReviewed", args: [id, me as `0x${string}`] } as const,
    ]),
    query: { enabled: dealIds.length > 0, refetchInterval: 20_000 },
  });
  const byId = new Map<string, Omit<Now, "hiredInTx">>();
  dealIds.forEach((id, i) => {
    const d = deals.data?.[i]?.result as DealLite | undefined;
    const ms = (extra.data?.[2 * i]?.result as readonly { status: number }[] | undefined) ?? [];
    const reviewed = !!(extra.data?.[2 * i + 1]?.result as boolean | undefined);
    if (d) byId.set(id.toString(), { deal: d, ms, reviewed });
  });

  const q = useQuery({
    queryKey: ["notices", appChain.id, me, dealIds.map(String).join(","), byId.size],
    enabled: !!client && !!escrow && !!me && !ids.isLoading && byId.size === dealIds.length,
    refetchInterval: 20_000,
    queryFn: async () => {
      const from = toHex(BigInt(deployment!.deployBlock));
      const escrowLogs: Log[] = dealIds.length
        ? await client!.request({
            method: "eth_getLogs",
            params: [{ address: escrow!, fromBlock: from, toBlock: "latest", topics: [null, dealIds.map((id) => pad(toHex(id), { size: 32 }))] }],
          }) as unknown as Log[]
        : [];
      // DealCreated for a deal that names this wallet is already covered: it is in getFreelancerDeals.
      // PaymentHeld is indexed by `to` as well, but every held payment belongs to one of these deals.
      const reviewLogs: Log[] = REVIEWS
        ? await client!.request({
            method: "eth_getLogs",
            params: [{ address: REVIEWS, fromBlock: from, toBlock: "latest", topics: [null, null, null, pad(me!, { size: 32 })] }],
          }) as unknown as Log[]
        : [];
      return { escrowLogs, reviewLogs };
    },
  });

  const notices: Notice[] = [];
  if (q.data && me) {
    const logs = parseEventLogs({ abi: escrowAbi, logs: q.data.escrowLogs });
    const hiredInTx = new Set(logs.filter((l) => l.eventName === "FreelancerHired").map((l) => l.transactionHash));
    for (const l of logs) {
      const dealId = (l.args as { dealId?: bigint }).dealId;
      const known = dealId === undefined ? undefined : byId.get(dealId.toString());
      const said = describe(l, known && { ...known, hiredInTx }, me, lang);
      if (said) notices.push({ key: `${l.transactionHash}-${l.logIndex}`, block: l.blockNumber ?? 0n, dealId, href: `/deals/${dealId}`, ...said });
    }
    for (const l of parseEventLogs({ abi: reviewsAbi, logs: q.data.reviewLogs, eventName: "ReviewLeft" })) {
      notices.push({ key: `${l.transactionHash}-${l.logIndex}`, block: l.blockNumber ?? 0n, dealId: l.args.dealId, href: `/u/${me}`, text: T[lang].reviewed(l.args.rating), action: false });
    }
  }
  notices.sort((x, y) => (y.block > x.block ? 1 : y.block < x.block ? -1 : y.key.localeCompare(x.key)));
  return { notices, latest: notices[0]?.block ?? 0n, isLoading: ids.isLoading || q.isLoading };
}

// ── Last-seen block per wallet, kept in this browser ──
const listeners = new Set<() => void>();
const keyFor = (me: string) => `arcdeal.seen.${appChain.id}.${me.toLowerCase()}`;

export function useSeenBlock(me?: string) {
  const subscribe = useCallback((fn: () => void) => {
    listeners.add(fn);
    window.addEventListener("storage", fn);
    return () => {
      listeners.delete(fn);
      window.removeEventListener("storage", fn);
    };
  }, []);
  const raw = useSyncExternalStore(
    subscribe,
    () => (me ? localStorage.getItem(keyFor(me)) : null),
    () => null,
  );
  const seen = raw ? BigInt(raw) : -1n;
  const markSeen = useCallback(
    (block: bigint) => {
      if (!me) return;
      localStorage.setItem(keyFor(me), block.toString());
      listeners.forEach((fn) => fn());
    },
    [me],
  );
  return { seen, markSeen };
}
