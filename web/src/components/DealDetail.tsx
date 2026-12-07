"use client";

import Link from "next/link";
import { Fragment, useEffect, useState, type ReactNode } from "react";
import { pad, parseEventLogs, toHex, zeroAddress } from "viem";
import { useAccount, usePublicClient, useReadContract } from "wagmi";
import { escrowAbi } from "@/config/abi";
import { explorerAddress } from "@/config/chains";
import { deployment } from "@/config/contracts";
import { DealStatus, duration, figure, money, MS_STATUS, MsStatus, period, sameAddr, short, symbol } from "@/lib/format";
import { useCopy, useLang } from "@/lib/i18n";
import { categoryName, levelName, parseSkills } from "@/lib/listing";
import { useTx } from "@/lib/useTx";
import { ChequeFace, TrustBar, type Segment, type SegmentState } from "./Cheque";
import { DealReviews } from "./DealReviews";
import { Icon } from "./Icon";
import { PersonLink } from "./Person";
import { NotDeployed } from "./NotDeployed";
import { JobProposals } from "./Proposals";
import { Badge, Button, inputCls, TxStatus } from "./ui";

type Activity = { key: string; block: bigint; text: string };
type Milestone = {
  amount: bigint;
  submittedAt: bigint;
  dueAt: bigint;
  disputedAt: bigint;
  revisions: number;
  status: number;
  description: string;
  deliverable: string;
};
/** The deal's own clocks, in seconds. `startedAt` stays 0 until the freelancer starts. */
type Terms = { startedAt: number; delivery: number; review: number };

// Fixed by the contract.
const MAX_REVISIONS = 3;
const DISPUTE_PERIOD = 14 * 86400;

const COPY = {
  en: {
    notFound: (id: string) => `Deal ${id} does not exist on this network.`,
    notFoundHint: "Check the link, or open the deal from your list.",
    /** Milestone states for places that are not a Badge (Badge translates MS_STATUS itself). */
    msStatus: ["Not started", "In review", "Paid", "In dispute", "Settled", "Returned"] as readonly string[],
    segment: (n: number, s: string) => `Milestone ${n}: ${s}`,
    you: "(you)",
    openJob: "Open job: choosing a freelancer",
    noHire: "No freelancer was hired",
    deliverWithin: "Deliver within",
    reviewWithin: "Review within",
    fee: "Fee",
    onEachPayout: "on each payout",
    arbiter: "Arbiter",
    next: "Next: ",
    closeJobNote: "Until you hire someone, you can close the job and get the full amount back.",
    closingJob: "Closing job",
    closeJob: "Close job and refund",
    acceptNote: "Accept to start work. If you decline, the client gets the full amount back.",
    cancelNote: "Until the freelancer accepts, you can cancel and get the full amount back.",
    accepting: "Accepting",
    acceptDeal: "Accept deal",
    cancelling: "Cancelling",
    decline: "Decline",
    cancelRefund: "Cancel and refund",
    milestones: "Milestones",
    history: "History",
    historyNote: "Both sides see the same record. Each line is an event on Arc.",
    allDeals: "All deals",
    loading: "Loading deal",
    nx: {
      hire: "Read the proposals below and hire one freelancer. Work starts when you hire.",
      funded: "The client has funded this deal. Accept it to start work.",
      waitAccept: "Waiting for the freelancer to accept.",
      decide: (n: number) => `Decide how to split milestone ${n}.`,
      expired: (n: number) => `The arbiter did not decide milestone ${n} within 14 days. You can split it evenly now.`,
      review: (n: number) => `Review milestone ${n}: approve it, ask for changes, or open a dispute.`,
      reviewNoChanges: (n: number) => `Review milestone ${n}: approve it or open a dispute.`,
      lateClient: (n: number) => `Milestone ${n} is past its delivery deadline. You can take its money back, or keep waiting.`,
      lapsed: (n: number) => `The review period for milestone ${n} is over. Approve it, or the freelancer will claim the payment.`,
      working: (n: number) => `The freelancer is working on milestone ${n}.`,
      claim: (n: number) => `The review period for milestone ${n} is over. You can claim the payment.`,
      lateFreelancer: (n: number) => `Milestone ${n} is past its delivery deadline. Submit it before the client takes the money back.`,
      redo: (n: number) => `The client asked for changes on milestone ${n}. Submit it again when it is ready.`,
      reviewing: (n: number) => `The client is reviewing milestone ${n}.`,
      submit: (n: number) => `Submit milestone ${n} when it is ready.`,
      withArbiter: (n: number) => `Milestone ${n} is with the arbiter.`,
    },
    /** Transaction labels: shown as "{label}. Confirm in your wallet." and matched against `busy`. */
    acts: {
      submitting: (n: number) => `Submitting milestone ${n}`,
      takingBack: (n: number) => `Taking back milestone ${n}`,
      paying: (n: number) => `Paying milestone ${n}`,
      claiming: (n: number) => `Claiming milestone ${n}`,
      refunding: (n: number) => `Refunding milestone ${n}`,
      disputing: (n: number) => `Opening a dispute on milestone ${n}`,
      requesting: (n: number) => `Requesting changes on milestone ${n}`,
      settling: (n: number) => `Settling milestone ${n}`,
      splitting: (n: number) => `Splitting milestone ${n}`,
    },
    row: {
      paid: "PAID",
      settled: "SETTLED",
      delivered: "Delivered:",
      sentBack: (r: number, max: number) => `Sent back for changes (${r} of ${max}). `,
      deliveryLeft: (d: string) => `Delivery: ${d} left. After that the client can take this money back.`,
      overdueClient: "The delivery deadline has passed. You can take this money back, or keep waiting for the work.",
      overdueFreelancer: "The delivery deadline has passed. Submit the work before the client takes this money back.",
      overdueOther: "The delivery deadline has passed. The client can take this money back.",
      reviewOver: "Review period over. The freelancer can claim this payment now.",
      reviewLeft: (d: string) => `Client review: ${d} left. After that the freelancer can claim it.`,
      workLink: "Link to the work",
      workPlaceholder: "Link to the work (https://, ipfs://…)",
      submitWork: "Submit work",
      takeBack: (amt: string) => `Take back ${amt}`,
      approvePay: (amt: string) => `Approve and pay ${amt}`,
      payAnyway: "Pay anyway",
      payEarly: "Pay early",
      claimPayment: "Claim payment",
      giveBack: "Give back to client",
      openDispute: "Open dispute",
      noteLabel: "Note to the freelancer",
      notePlaceholder: "Not right yet? Say what to change",
      askChanges: "Ask for changes",
      changesMax: (max: number) => `You can ask for changes up to ${max} times.`,
      changesLeft: (n: number) => `You can ask for changes ${n} more ${n === 1 ? "time" : "times"}.`,
      changesLimit: (max: number) => `You have asked for changes ${max} times, which is the limit. Approve the work or open a dispute.`,
      reviewClosed: "The review period is over, so you can no longer send this back or dispute it. Approve it, or the freelancer will claim it.",
      freelancer: "Freelancer",
      client: "Client",
      toFreelancer: "To freelancer",
      backToClient: "Back to client",
      settleDispute: "Settle dispute",
      arbExpired: "The 14 days to decide are over. Either side can now split this milestone evenly, but you can still settle it until one of them does.",
      arbLeft: (d: string) => `You have ${d} left to decide. After that either side can split this milestone evenly.`,
      arbNoClock: "You have 14 days from the start of the dispute to decide.",
      partyExpired: "The arbiter did not decide within 14 days. Either side can now split this milestone evenly between the freelancer and the client.",
      partyLeft: (d: string) => `The money stays locked until the arbiter decides the split. With no decision in ${d}, either side can split it evenly.`,
      partyNoClock: "The money stays locked until the arbiter decides the split.",
      splitEvenly: "Split evenly",
      payInFull: "Pay in full",
      payEnds: "Paying the milestone in full ends the dispute in the freelancer’s favour.",
      giveEnds: "Giving the money back ends the dispute in the client’s favour.",
    },
    ev: {
      DealCreated: () => "Deal created and fully funded",
      DealAccepted: () => "Deal started",
      ProposalSubmitted: (who: string) => `New proposal from ${who}`,
      ProposalWithdrawn: () => "A proposal was withdrawn",
      FreelancerHired: (who: string) => `${who} hired, work can start`,
      DealCancelled: () => "Deal cancelled, money returned to client",
      DealCompleted: () => "Deal closed",
      MilestoneSubmitted: (n: string) => `Milestone ${n} submitted for review`,
      RevisionRequested: (n: string, note: string) => `Changes requested on milestone ${n}: “${note}”`,
      MilestoneReleased: (n: string, auto: boolean) => `Milestone ${n} paid${auto ? " (claimed after the review period)" : ""}`,
      MilestoneRefunded: (n: string) => `Milestone ${n} given back to client`,
      MilestoneReclaimed: (n: string) => `Milestone ${n} taken back by the client after the delivery deadline`,
      DisputeOpened: (n: string, reason: string) => `Dispute opened on milestone ${n}: “${reason}”`,
      DisputeExpired: (n: string) => `No arbiter decision on milestone ${n} within 14 days, so it is split evenly`,
      DisputeResolved: (n: string, pct: number) => `Dispute on milestone ${n} settled: ${pct}% to freelancer`,
      PaymentHeld: (amt: string, to: string) => `A payment of ${amt} to ${to} could not be delivered. It is held for that wallet to withdraw`,
    },
  },
  vi: {
    notFound: (id: string) => `Deal ${id} không tồn tại trên mạng này.`,
    notFoundHint: "Kiểm tra lại đường link, hoặc mở deal từ danh sách của bạn.",
    msStatus: ["Chưa bắt đầu", "Đang duyệt", "Đã trả", "Đang tranh chấp", "Đã chốt", "Đã trả lại"],
    segment: (n: number, s: string) => `Mốc ${n}: ${s}`,
    you: "(bạn)",
    openJob: "Job đang mở: đang chọn freelancer",
    noHire: "Không có freelancer nào được thuê",
    deliverWithin: "Giao trong",
    reviewWithin: "Duyệt trong",
    fee: "Phí",
    onEachPayout: "mỗi lần trả",
    arbiter: "Trọng tài",
    next: "Tiếp theo: ",
    closeJobNote: "Khi chưa thuê ai, bạn có thể đóng job và nhận lại toàn bộ số tiền.",
    closingJob: "Đang đóng job",
    closeJob: "Đóng job và hoàn tiền",
    acceptNote: "Nhận deal để bắt đầu làm. Nếu bạn từ chối, khách hàng sẽ nhận lại toàn bộ số tiền.",
    cancelNote: "Khi freelancer chưa nhận deal, bạn có thể hủy và nhận lại toàn bộ số tiền.",
    accepting: "Đang nhận deal",
    acceptDeal: "Nhận deal",
    cancelling: "Đang hủy deal",
    decline: "Từ chối",
    cancelRefund: "Hủy và hoàn tiền",
    milestones: "Các mốc",
    history: "Lịch sử",
    historyNote: "Hai bên thấy cùng một bản ghi. Mỗi dòng là một sự kiện trên Arc.",
    allDeals: "Tất cả deal",
    loading: "Đang tải deal",
    nx: {
      hire: "Xem các đề xuất bên dưới và thuê một freelancer. Công việc bắt đầu khi bạn thuê.",
      funded: "Khách hàng đã nạp tiền cho deal này. Nhận deal để bắt đầu làm.",
      waitAccept: "Đang chờ freelancer nhận deal.",
      decide: (n: number) => `Quyết định cách chia mốc ${n}.`,
      expired: (n: number) => `Trọng tài chưa quyết định mốc ${n} trong 14 ngày. Giờ bạn có thể chia đôi.`,
      review: (n: number) => `Duyệt mốc ${n}: duyệt và trả, yêu cầu sửa, hoặc mở tranh chấp.`,
      reviewNoChanges: (n: number) => `Duyệt mốc ${n}: duyệt và trả, hoặc mở tranh chấp.`,
      lateClient: (n: number) => `Mốc ${n} đã quá hạn giao. Bạn có thể lấy lại tiền, hoặc tiếp tục chờ.`,
      lapsed: (n: number) => `Đã hết thời gian duyệt mốc ${n}. Hãy duyệt và trả, nếu không freelancer sẽ nhận tiền.`,
      working: (n: number) => `Freelancer đang làm mốc ${n}.`,
      claim: (n: number) => `Đã hết thời gian duyệt mốc ${n}. Bạn có thể nhận tiền.`,
      lateFreelancer: (n: number) => `Mốc ${n} đã quá hạn giao. Hãy nộp trước khi khách hàng lấy lại tiền.`,
      redo: (n: number) => `Khách hàng đã yêu cầu sửa mốc ${n}. Nộp lại khi bạn làm xong.`,
      reviewing: (n: number) => `Khách hàng đang duyệt mốc ${n}.`,
      submit: (n: number) => `Nộp mốc ${n} khi bạn làm xong.`,
      withArbiter: (n: number) => `Mốc ${n} đang chờ trọng tài quyết định.`,
    },
    acts: {
      submitting: (n: number) => `Đang nộp mốc ${n}`,
      takingBack: (n: number) => `Đang lấy lại mốc ${n}`,
      paying: (n: number) => `Đang trả mốc ${n}`,
      claiming: (n: number) => `Đang nhận tiền mốc ${n}`,
      refunding: (n: number) => `Đang trả lại mốc ${n} cho khách hàng`,
      disputing: (n: number) => `Đang mở tranh chấp mốc ${n}`,
      requesting: (n: number) => `Đang yêu cầu sửa mốc ${n}`,
      settling: (n: number) => `Đang chốt mốc ${n}`,
      splitting: (n: number) => `Đang chia đôi mốc ${n}`,
    },
    row: {
      paid: "ĐÃ TRẢ",
      settled: "ĐÃ CHIA",
      delivered: "Đã giao:",
      sentBack: (r: number, max: number) => `Đã yêu cầu sửa (${r}/${max} lần). `,
      deliveryLeft: (d: string) => `Hạn giao: còn ${d}. Sau đó khách hàng có thể lấy lại số tiền này.`,
      overdueClient: "Đã quá hạn giao. Bạn có thể lấy lại số tiền này, hoặc tiếp tục chờ bài giao.",
      overdueFreelancer: "Đã quá hạn giao. Hãy nộp bài trước khi khách hàng lấy lại số tiền này.",
      overdueOther: "Đã quá hạn giao. Khách hàng có thể lấy lại số tiền này.",
      reviewOver: "Đã hết thời gian duyệt. Freelancer có thể nhận tiền ngay.",
      reviewLeft: (d: string) => `Khách hàng duyệt: còn ${d}. Sau đó freelancer có thể nhận tiền.`,
      workLink: "Link bài làm",
      workPlaceholder: "Link bài làm (https://, ipfs://…)",
      submitWork: "Nộp bài",
      takeBack: (amt: string) => `Lấy lại ${amt}`,
      approvePay: (amt: string) => `Duyệt và trả ${amt}`,
      payAnyway: "Vẫn trả tiền",
      payEarly: "Trả sớm",
      claimPayment: "Nhận tiền",
      giveBack: "Trả lại khách hàng",
      openDispute: "Mở tranh chấp",
      noteLabel: "Ghi chú cho freelancer",
      notePlaceholder: "Chưa ổn? Ghi rõ cần sửa gì",
      askChanges: "Yêu cầu sửa",
      changesMax: (max: number) => `Bạn có thể yêu cầu sửa tối đa ${max} lần.`,
      changesLeft: (n: number) => `Bạn còn ${n} lần yêu cầu sửa.`,
      changesLimit: (max: number) => `Bạn đã yêu cầu sửa ${max} lần, đã hết lượt. Hãy duyệt và trả, hoặc mở tranh chấp.`,
      reviewClosed: "Đã hết thời gian duyệt nên bạn không thể yêu cầu sửa hay mở tranh chấp nữa. Hãy duyệt và trả, nếu không freelancer sẽ nhận tiền.",
      freelancer: "Freelancer",
      client: "Khách hàng",
      toFreelancer: "Cho freelancer",
      backToClient: "Trả lại khách hàng",
      settleDispute: "Chốt tranh chấp",
      arbExpired: "Đã hết 14 ngày để quyết định. Giờ bên nào cũng có thể chia đôi mốc này, nhưng bạn vẫn có thể chốt cho đến khi một bên làm vậy.",
      arbLeft: (d: string) => `Bạn còn ${d} để quyết định. Sau đó bên nào cũng có thể chia đôi mốc này.`,
      arbNoClock: "Bạn có 14 ngày kể từ khi mở tranh chấp để quyết định.",
      partyExpired: "Trọng tài chưa quyết định trong 14 ngày. Giờ bên nào cũng có thể chia đôi mốc này giữa freelancer và khách hàng.",
      partyLeft: (d: string) => `Tiền được giữ cho đến khi trọng tài quyết định cách chia. Nếu sau ${d} vẫn chưa có quyết định, bên nào cũng có thể chia đôi.`,
      partyNoClock: "Tiền được giữ cho đến khi trọng tài quyết định cách chia.",
      splitEvenly: "Chia đôi",
      payInFull: "Trả toàn bộ",
      payEnds: "Trả toàn bộ mốc này sẽ kết thúc tranh chấp theo hướng có lợi cho freelancer.",
      giveEnds: "Trả lại tiền sẽ kết thúc tranh chấp theo hướng có lợi cho khách hàng.",
    },
    ev: {
      DealCreated: () => "Deal được tạo và đã nạp đủ tiền",
      DealAccepted: () => "Deal bắt đầu",
      ProposalSubmitted: (who: string) => `Đề xuất mới từ ${who}`,
      ProposalWithdrawn: () => "Một đề xuất đã được rút lại",
      FreelancerHired: (who: string) => `Đã thuê ${who}, có thể bắt đầu làm`,
      DealCancelled: () => "Deal đã hủy, tiền đã trả lại khách hàng",
      DealCompleted: () => "Deal đã đóng",
      MilestoneSubmitted: (n: string) => `Mốc ${n} đã được nộp để duyệt`,
      RevisionRequested: (n: string, note: string) => `Yêu cầu sửa mốc ${n}: “${note}”`,
      MilestoneReleased: (n: string, auto: boolean) => `Mốc ${n} đã được trả${auto ? " (freelancer nhận sau thời gian duyệt)" : ""}`,
      MilestoneRefunded: (n: string) => `Mốc ${n} đã được trả lại khách hàng`,
      MilestoneReclaimed: (n: string) => `Khách hàng đã lấy lại mốc ${n} sau hạn giao`,
      DisputeOpened: (n: string, reason: string) => `Mở tranh chấp mốc ${n}: “${reason}”`,
      DisputeExpired: (n: string) => `Trọng tài không quyết định mốc ${n} trong 14 ngày nên mốc được chia đôi`,
      DisputeResolved: (n: string, pct: number) => `Đã chốt tranh chấp mốc ${n}: ${pct}% cho freelancer`,
      PaymentHeld: (amt: string, to: string) => `Không chuyển được khoản ${amt} cho ${to}. Khoản này được giữ lại để ví đó tự rút`,
    },
  },
};
type Copy = typeof COPY.en;

const MS_SEGMENT: Record<number, SegmentState> = {
  [MsStatus.Pending]: "held",
  [MsStatus.Submitted]: "review",
  [MsStatus.Released]: "cleared",
  [MsStatus.Disputed]: "disputed",
  [MsStatus.Resolved]: "settled",
  [MsStatus.Refunded]: "returned",
};

/**
 * Where a milestone stands against the contract's three clocks: delivery, review and
 * dispute. Nothing counts as late until the page has mounted and `now` is known.
 */
function clocks(m: Milestone, t: Terms, now: number) {
  // The deal's deadline, or later if a change request extended it for this milestone.
  const due = Math.max(t.startedAt + t.delivery, Number(m.dueAt));
  const reviewEnds = Number(m.submittedAt) + t.review;
  const disputeEnds = Number(m.disputedAt) + DISPUTE_PERIOD;
  return {
    due,
    overdue: now > 0 && t.startedAt > 0 && m.status === MsStatus.Pending && now > due,
    reviewEnds,
    reviewOver: now > 0 && m.status === MsStatus.Submitted && now >= reviewEnds,
    disputeEnds,
    disputeExpired: now > 0 && m.status === MsStatus.Disputed && now >= disputeEnds,
  };
}

export function DealDetail({ id }: { id: string }) {
  const dealId = /^\d+$/.test(id) ? BigInt(id) : 0n;
  const { address } = useAccount();
  const tx = useTx();
  const t = useCopy(COPY);
  const { lang } = useLang();
  const escrow = deployment?.escrow;

  const deal = useReadContract({ address: escrow, abi: escrowAbi, functionName: "getDeal", args: [dealId], query: { enabled: !!escrow && dealId > 0n } });
  const milestones = useReadContract({ address: escrow, abi: escrowAbi, functionName: "getMilestones", args: [dealId], query: { enabled: !!escrow && dealId > 0n } });
  const activity = useActivity(dealId, deal.dataUpdatedAt, t);

  // Re-render every 15s so the countdowns stay current.
  // Starts at 0 and is set after mount, so prerendering never reads the clock.
  const [now, setNow] = useState(0);
  useEffect(() => {
    const tick = () => setNow(Math.floor(Date.now() / 1000));
    tick();
    const timer = setInterval(tick, 15000);
    return () => clearInterval(timer);
  }, []);

  if (!deployment) return <NotDeployed />;
  if (deal.isLoading) return <DetailSkeleton />;
  if (!deal.data)
    return (
      <div className="space-y-4">
        <BackLink />
        <div className="rounded-md border border-rule bg-sheet p-5">
          <p className="font-semibold">{t.notFound(id)}</p>
          <p className="mt-1 text-sm text-ink-2">{t.notFoundHint}</p>
        </div>
      </div>
    );

  const d = deal.data;
  const ms = (milestones.data ?? []) as readonly Milestone[];
  const isClient = sameAddr(address, d.client);
  const isFreelancer = sameAddr(address, d.freelancer);
  const isArbiter = sameAddr(address, d.arbiter);
  const base = { address: escrow!, abi: escrowAbi } as const;
  const terms: Terms = { startedAt: Number(d.startedAt), delivery: Number(d.deliveryPeriod), review: Number(d.reviewPeriod) };
  const isJob = sameAddr(d.freelancer, zeroAddress);
  const hiring = isJob && d.status === DealStatus.Open;

  const segments: Segment[] =
    d.status === DealStatus.Cancelled
      ? [{ key: "all", amount: d.totalAmount, state: "returned" }]
      : ms.map((m, i) => ({ key: String(i), amount: m.amount, state: MS_SEGMENT[m.status], label: t.segment(i + 1, t.msStatus[m.status]) }));

  const status = {
    [DealStatus.Open]: <Badge label={hiring ? "Hiring" : "Awaiting acceptance"} />,
    [DealStatus.Active]: <Badge label="Active" />,
    [DealStatus.Completed]: <Badge label="Completed" />,
    [DealStatus.Cancelled]: <Badge label="Cancelled" />,
  }[d.status];

  const you = (yes: boolean) => (yes ? <span className="ml-1.5 text-xs font-semibold text-green-deep">{t.you}</span> : null);
  const next = nextAction({ status: d.status, ms, isClient, isFreelancer, isArbiter, now, terms, hiring }, t);

  return (
    <div className="space-y-6">
      <BackLink />

      <ChequeFace
        id={dealId}
        title={d.title}
        status={status}
        payee={
          isJob ? (
            <span className="text-ink-2">{hiring ? t.openJob : t.noHire}</span>
          ) : (
            <><PersonLink address={d.freelancer} withRating />{you(isFreelancer)}</>
          )
        }
        payer={<><PersonLink address={d.client} withRating />{you(isClient)}</>}
        total={d.totalAmount}
        token={d.token}
        segments={segments}
        footer={
          <p className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-2">
            <span>{t.deliverWithin} <b className="font-semibold text-ink">{period(terms.delivery, lang)}</b></span>
            <span>{t.reviewWithin} <b className="font-semibold text-ink">{period(terms.review, lang)}</b></span>
            <span>{t.fee} <b className="font-semibold text-ink">{(d.feeBps / 100).toFixed(2)}%</b> {t.onEachPayout}</span>
            <span>{t.arbiter} <Address addr={d.arbiter} />{you(isArbiter)}</span>
          </p>
        }
      />

      <div className="space-y-2.5">
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1.5 text-sm">
          <span className="font-semibold text-green-deep">{categoryName(d.category, lang)}</span>
          <span className="text-rule-strong" aria-hidden>·</span>
          <span className="text-ink-2">{levelName(d.level, lang)}</span>
          {parseSkills(d.skills).map((sk) => (
            <span key={sk} className="rounded-sm border border-rule-strong bg-sheet px-2 py-0.5 text-xs font-semibold text-ink-2">
              {sk}
            </span>
          ))}
        </p>
        {d.description && <p className="max-w-[70ch] whitespace-pre-wrap text-sm leading-relaxed text-ink-2">{d.description}</p>}
      </div>

      {next && (
        <div className="flex items-start gap-3 rounded-md border border-green/40 bg-tint-2 px-4 py-3">
          <Icon name={next.icon} className="mt-0.5 h-5 w-5 text-green-deep" />
          <p className="text-sm text-ink"><span className="font-semibold">{t.next}</span>{next.text}</p>
        </div>
      )}

      {hiring && isClient && (
        <div className="flex flex-col gap-3 rounded-md border border-rule bg-sheet p-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-ink-2">{t.closeJobNote}</p>
          <Button variant="danger" busy={tx.pending === t.closingJob} onClick={() => tx.send(t.closingJob, { ...base, functionName: "cancelDeal", args: [dealId] })}>
            {t.closeJob}
          </Button>
        </div>
      )}

      {!hiring && d.status === DealStatus.Open && (isClient || isFreelancer) && (
        <div className="flex flex-col gap-3 rounded-md border border-rule bg-sheet p-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-ink-2">
            {isFreelancer
              ? t.acceptNote
              : t.cancelNote}
          </p>
          <div className="flex shrink-0 gap-2">
            {isFreelancer && (
              <Button busy={tx.pending === t.accepting} onClick={() => tx.send(t.accepting, { ...base, functionName: "acceptDeal", args: [dealId] })}>
                {t.acceptDeal}
              </Button>
            )}
            <Button variant="danger" busy={tx.pending === t.cancelling} onClick={() => tx.send(t.cancelling, { ...base, functionName: "cancelDeal", args: [dealId] })}>
              {isFreelancer ? t.decline : t.cancelRefund}
            </Button>
          </div>
        </div>
      )}

      <TxStatus error={tx.error} pending={tx.pending} hash={tx.lastHash} />

      {(hiring || (isClient && d.status !== DealStatus.Cancelled)) && (
        <JobProposals
          dealId={dealId}
          address={address}
          client={d.client}
          arbiter={d.arbiter}
          hired={isJob ? undefined : d.freelancer}
          open={hiring}
          total={d.totalAmount}
          token={d.token}
          tx={tx}
        />
      )}

      <section className="space-y-3" aria-labelledby="ms-heading">
        <h2 id="ms-heading" className="text-lg font-bold tracking-tight">{t.milestones}</h2>
        <div className="overflow-hidden rounded-md border border-rule bg-sheet">
          {ms.map((m, i) => (
            <Fragment key={i}>
              {i > 0 && <div className="perforation mx-4" aria-hidden />}
              <MilestoneRow
                dealId={dealId}
                index={i}
                m={m}
                token={d.token}
                active={d.status === DealStatus.Active}
                terms={terms}
                now={now}
                roles={{ isClient, isFreelancer, isArbiter }}
                send={(label, functionName, args) => tx.send(label, { ...base, functionName, args } as Parameters<typeof tx.send>[1])}
                busy={tx.pending}
              />
            </Fragment>
          ))}
        </div>
      </section>

      {d.status === DealStatus.Completed && !isJob && (
        <DealReviews dealId={dealId} address={address} client={d.client} freelancer={d.freelancer} />
      )}

      {activity.length > 0 && (
        <section className="space-y-3" aria-labelledby="history-heading">
          <h2 id="history-heading" className="text-lg font-bold tracking-tight">{t.history}</h2>
          <p className="text-xs text-ink-3">{t.historyNote}</p>
          <ol className="divide-y divide-rule rounded-md border border-rule bg-sheet text-sm">
            {activity.map((a) => (
              <li key={a.key} className="flex gap-3 px-4 py-2.5">
                <span className="figures w-16 shrink-0 text-xs leading-5 text-ink-3">#{a.block.toString()}</span>
                <span className="text-ink">{a.text}</span>
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}

function BackLink() {
  const t = useCopy(COPY);
  return (
    <Link href="/deals" className="inline-flex min-h-10 items-center gap-1.5 text-sm font-semibold text-ink-2 hover:text-ink">
      <Icon name="back" /> {t.allDeals}
    </Link>
  );
}

function DetailSkeleton() {
  const t = useCopy(COPY);
  return (
    <div className="space-y-6" aria-busy aria-label={t.loading}>
      <div className="h-5 w-24 animate-pulse rounded-sm bg-tint" />
      <div className="h-72 animate-pulse rounded-md bg-tint" />
      <div className="h-40 animate-pulse rounded-md bg-tint-2" />
    </div>
  );
}

function Address({ addr }: { addr: string }) {
  const link = explorerAddress(addr);
  return link ? (
    <a href={link} target="_blank" rel="noreferrer" className="figures underline decoration-ink/30 hover:decoration-ink" title={addr}>
      {short(addr)}
    </a>
  ) : (
    <span className="figures" title={addr}>{short(addr)}</span>
  );
}

function nextAction({
  status, ms, isClient, isFreelancer, isArbiter, now, terms, hiring,
}: {
  status: number; ms: readonly Milestone[]; isClient: boolean; isFreelancer: boolean; isArbiter: boolean; now: number; terms: Terms; hiring: boolean;
}, copy: Copy): { icon: "check" | "clock" | "alert"; text: ReactNode } | null {
  const t = copy.nx;
  if (hiring) {
    if (isClient) return { icon: "clock", text: t.hire };
    // Applicants get their own status in the proposal section below.
    return null;
  }
  if (status === DealStatus.Open) {
    if (isFreelancer) return { icon: "check", text: t.funded };
    if (isClient) return { icon: "clock", text: t.waitAccept };
    return null;
  }
  if (status !== DealStatus.Active) return null;

  const at = ms.map((m) => clocks(m, terms, now));
  const first = (test: (m: Milestone, c: (typeof at)[number]) => boolean) => ms.findIndex((m, i) => test(m, at[i]));

  const disputed = first((m) => m.status === MsStatus.Disputed);
  if (disputed >= 0 && isArbiter) return { icon: "alert", text: t.decide(disputed + 1) };
  const expired = first((_, c) => c.disputeExpired);
  if (expired >= 0 && (isClient || isFreelancer)) {
    return { icon: "alert", text: t.expired(expired + 1) };
  }

  if (isClient) {
    const toReview = first((m, c) => m.status === MsStatus.Submitted && !c.reviewOver);
    if (toReview >= 0) {
      return {
        icon: "check",
        text:
          ms[toReview].revisions < MAX_REVISIONS
            ? t.review(toReview + 1)
            : t.reviewNoChanges(toReview + 1),
      };
    }
    const late = first((_, c) => c.overdue);
    if (late >= 0) return { icon: "alert", text: t.lateClient(late + 1) };
    const lapsed = first((m) => m.status === MsStatus.Submitted);
    if (lapsed >= 0) return { icon: "clock", text: t.lapsed(lapsed + 1) };
    const pending = first((m) => m.status === MsStatus.Pending);
    if (pending >= 0) return { icon: "clock", text: t.working(pending + 1) };
  }

  if (isFreelancer) {
    const claim = first((_, c) => c.reviewOver);
    if (claim >= 0) return { icon: "check", text: t.claim(claim + 1) };
    const late = first((_, c) => c.overdue);
    if (late >= 0) return { icon: "alert", text: t.lateFreelancer(late + 1) };
    const redo = first((m) => m.status === MsStatus.Pending && m.revisions > 0);
    if (redo >= 0) return { icon: "check", text: t.redo(redo + 1) };
    const reviewing = first((m) => m.status === MsStatus.Submitted);
    if (reviewing >= 0) return { icon: "clock", text: t.reviewing(reviewing + 1) };
    const pending = first((m) => m.status === MsStatus.Pending);
    if (pending >= 0) return { icon: "check", text: t.submit(pending + 1) };
  }

  if (disputed >= 0) return { icon: "alert", text: t.withArbiter(disputed + 1) };
  return null;
}

type MsFn =
  | "submitMilestone"
  | "requestRevision"
  | "approveMilestone"
  | "claimMilestone"
  | "refundMilestone"
  | "reclaimMilestone"
  | "openDispute"
  | "resolveDispute"
  | "settleExpiredDispute";

function MilestoneRow({
  dealId, index, m, token, active, terms, now, roles, send, busy,
}: {
  dealId: bigint;
  index: number;
  m: Milestone;
  token: string;
  active: boolean;
  terms: Terms;
  now: number;
  roles: { isClient: boolean; isFreelancer: boolean; isArbiter: boolean };
  send: (label: string, fn: MsFn, args: readonly unknown[]) => Promise<unknown>;
  busy: string | null;
}) {
  const copy = useCopy(COPY);
  const t = copy.row;
  const { lang } = useLang();
  const [text, setText] = useState("");
  const [split, setSplit] = useState(50);

  // Stamp the stub only when it clears while the page is open, not on every load.
  const [seen, setSeen] = useState(m.status);
  const [fresh, setFresh] = useState(false);
  if (seen !== m.status) {
    setSeen(m.status);
    setFresh(m.status === MsStatus.Released || m.status === MsStatus.Resolved);
  }

  const i = BigInt(index);
  const c = clocks(m, terms, now);
  const pending = m.status === MsStatus.Pending;
  const submitted = m.status === MsStatus.Submitted;
  const disputed = m.status === MsStatus.Disputed;
  const party = roles.isClient || roles.isFreelancer;
  const elapsed = terms.review > 0 && now > 0 ? Math.min(1, Math.max(0, (now - Number(m.submittedAt)) / terms.review)) : 0;
  const label = (k: keyof Copy["acts"]) => copy.acts[k](index + 1);
  const paid = m.status === MsStatus.Released || m.status === MsStatus.Resolved;
  const freelancerShare = (m.amount * BigInt(split)) / 100n;

  // The client can send work back or dispute it only inside the review window, and
  // send it back a limited number of times. The freelancer can dispute at any time.
  const changesLeft = MAX_REVISIONS - m.revisions;
  const reviewClosed = roles.isClient && submitted && c.reviewOver;
  const canDispute = roles.isFreelancer || (roles.isClient && !reviewClosed);
  const canAskChanges = roles.isClient && submitted && !c.reviewOver && changesLeft > 0;
  const badge = active && pending && c.overdue ? "Overdue" : active && pending && m.revisions > 0 ? "Changes requested" : MS_STATUS[m.status];

  return (
    <div className="relative space-y-3 px-4 py-4 sm:px-5">
      <div className="flex items-start justify-between gap-4">
        <div className="flex min-w-0 gap-3">
          <span className="figures mt-0.5 text-sm font-bold text-ink-3">{String(index + 1).padStart(2, "0")}</span>
          <div className="min-w-0 space-y-1">
            <p className="font-semibold text-ink">{m.description}</p>
            <Badge label={badge} />
          </div>
        </div>
        <p className="shrink-0 text-right">
          <span className="figures block text-lg font-bold">{figure(m.amount, token)}</span>
          <span className="text-xs text-ink-3">{symbol(token)}</span>
        </p>
      </div>

      {paid && (
        <span
          aria-hidden
          className={`stamp pointer-events-none absolute right-24 top-4 hidden rounded-sm border-2 border-green px-2 text-sm font-bold tracking-[0.18em] text-green sm:block ${fresh ? "stamp-enter" : "opacity-70"}`}
        >
          {m.status === MsStatus.Released ? t.paid : t.settled}
        </span>
      )}

      {m.deliverable && (
        <p className="truncate pl-8 text-sm text-ink-2">
          {t.delivered}{" "}
          {/^https?:\/\//.test(m.deliverable) ? (
            <a href={m.deliverable} target="_blank" rel="noreferrer noopener" className="text-green-deep underline">{m.deliverable}</a>
          ) : (
            <span className="figures">{m.deliverable}</span>
          )}
        </p>
      )}

      {active && pending && now > 0 && (
        <p className={`flex items-start gap-1.5 pl-8 text-xs leading-relaxed ${c.overdue ? "text-ink" : "text-ink-2"}`}>
          <Icon name={c.overdue ? "alert" : "clock"} className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>
            {m.revisions > 0 && t.sentBack(m.revisions, MAX_REVISIONS)}
            {!c.overdue
              ? t.deliveryLeft(duration(Math.max(60, c.due - now), lang))
              : roles.isClient
                ? t.overdueClient
                : roles.isFreelancer
                  ? t.overdueFreelancer
                  : t.overdueOther}
          </span>
        </p>
      )}

      {submitted && (
        <div className="space-y-1.5 pl-8">
          <div className="h-1.5 overflow-hidden rounded-full bg-tint" aria-hidden>
            <div className="bar-fill h-full bg-green" style={{ width: `${elapsed * 100}%` }} />
          </div>
          <p className="flex items-center gap-1.5 text-xs text-ink-2">
            <Icon name="clock" className="h-3.5 w-3.5" />
            {c.reviewOver
              ? t.reviewOver
              : t.reviewLeft(duration(c.reviewEnds - now, lang))}
          </p>
        </div>
      )}

      {active && party && (pending || submitted) && (
        <div className="space-y-2.5 border-t border-rule pt-3 sm:pl-8">
          {roles.isFreelancer && pending && (
            <div className="flex flex-col gap-2 sm:flex-row">
              <input aria-label={t.workLink} className={inputCls} value={text} onChange={(e) => setText(e.target.value)} placeholder={t.workPlaceholder} maxLength={1000} />
              <Button disabled={!text.trim()} busy={busy === label("submitting")} onClick={() => send(label("submitting"), "submitMilestone", [dealId, i, text.trim()])}>
                {t.submitWork}
              </Button>
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            {roles.isClient && c.overdue && (
              <Button busy={busy === label("takingBack")} onClick={() => send(label("takingBack"), "reclaimMilestone", [dealId, i])}>
                <Icon name="return" /> {t.takeBack(money(m.amount, token))}
              </Button>
            )}
            {roles.isClient && (
              <Button variant={c.overdue ? "ghost" : "primary"} busy={busy === label("paying")} onClick={() => send(label("paying"), "approveMilestone", [dealId, i])}>
                {submitted ? t.approvePay(money(m.amount, token)) : c.overdue ? t.payAnyway : t.payEarly}
              </Button>
            )}
            {roles.isFreelancer && submitted && (
              <Button disabled={!c.reviewOver} busy={busy === label("claiming")} onClick={() => send(label("claiming"), "claimMilestone", [dealId, i])}>
                {t.claimPayment}
              </Button>
            )}
            {roles.isFreelancer && (
              <Button variant="ghost" busy={busy === label("refunding")} onClick={() => send(label("refunding"), "refundMilestone", [dealId, i])}>
                {t.giveBack}
              </Button>
            )}
            {canDispute && (
              <Button
                variant="danger"
                busy={busy === label("disputing")}
                onClick={() => send(label("disputing"), "openDispute", [dealId, i, text.trim() || "No reason given"])}
              >
                {t.openDispute}
              </Button>
            )}
          </div>

          {canAskChanges && (
            <div className="space-y-1.5 pt-1">
              <div className="flex flex-col gap-2 sm:flex-row">
                <input aria-label={t.noteLabel} className={inputCls} value={text} onChange={(e) => setText(e.target.value)} placeholder={t.notePlaceholder} maxLength={1000} />
                <Button variant="ghost" disabled={!text.trim()} busy={busy === label("requesting")} onClick={() => send(label("requesting"), "requestRevision", [dealId, i, text.trim()])}>
                  {t.askChanges}
                </Button>
              </div>
              <p className="text-xs text-ink-3">
                {changesLeft === MAX_REVISIONS
                  ? t.changesMax(MAX_REVISIONS)
                  : t.changesLeft(changesLeft)}
              </p>
            </div>
          )}
          {roles.isClient && submitted && !c.reviewOver && changesLeft <= 0 && (
            <p className="text-xs leading-relaxed text-ink-2">
              {t.changesLimit(MAX_REVISIONS)}
            </p>
          )}
          {reviewClosed && (
            <p className="text-xs leading-relaxed text-ink-2">
              {t.reviewClosed}
            </p>
          )}
        </div>
      )}

      {disputed && (
        <div className="space-y-3 border-t border-rule pt-3 sm:pl-8">
          {roles.isArbiter && (
            <>
              <label className="block space-y-2">
                <span className="flex justify-between text-sm">
                  <span>{t.freelancer} <b className="figures">{split}%</b> · {money(freelancerShare, token)}</span>
                  <span>{t.client} <b className="figures">{100 - split}%</b> · {money(m.amount - freelancerShare, token)}</span>
                </span>
                <input type="range" min={0} max={100} step={5} value={split} onChange={(e) => setSplit(Number(e.target.value))} className="w-full accent-[#2e6b57]" />
              </label>
              <TrustBar
                total={m.amount}
                segments={[
                  { key: "f", amount: freelancerShare, state: "cleared", label: t.toFreelancer },
                  { key: "c", amount: m.amount - freelancerShare, state: "returned", label: t.backToClient },
                ]}
              />
              <Button busy={busy === label("settling")} onClick={() => send(label("settling"), "resolveDispute", [dealId, i, split * 100])}>
                {t.settleDispute}
              </Button>
            </>
          )}

          {roles.isArbiter ? (
            <p className="flex items-start gap-1.5 text-xs leading-relaxed text-ink-2">
              <Icon name="clock" className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>
                {c.disputeExpired
                  ? t.arbExpired
                  : now > 0
                    ? t.arbLeft(duration(c.disputeEnds - now, lang))
                    : t.arbNoClock}
              </span>
            </p>
          ) : (
            <p className="flex items-start gap-2 text-sm text-vermilion">
              <Icon name="alert" className="mt-0.5 shrink-0" />
              <span>
                {c.disputeExpired
                  ? t.partyExpired
                  : now > 0
                    ? t.partyLeft(duration(c.disputeEnds - now, lang))
                    : t.partyNoClock}
              </span>
            </p>
          )}

          {active && party && (
            <div className="space-y-1.5">
              <div className="flex flex-wrap gap-2">
                {c.disputeExpired && (
                  <Button busy={busy === label("splitting")} onClick={() => send(label("splitting"), "settleExpiredDispute", [dealId, i])}>
                    {t.splitEvenly}
                  </Button>
                )}
                {roles.isClient && (
                  <Button variant="ghost" busy={busy === label("paying")} onClick={() => send(label("paying"), "approveMilestone", [dealId, i])}>
                    {t.payInFull}
                  </Button>
                )}
                {roles.isFreelancer && (
                  <Button variant="ghost" busy={busy === label("refunding")} onClick={() => send(label("refunding"), "refundMilestone", [dealId, i])}>
                    {t.giveBack}
                  </Button>
                )}
              </div>
              <p className="text-xs text-ink-3">
                {roles.isClient
                  ? t.payEnds
                  : t.giveEnds}
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * Reads this deal's events for a simple activity log. Every deal event carries the deal
 * id as its first indexed value, so the node filters on it and returns this deal's lines
 * only. Best effort: some RPCs limit log ranges.
 */
function useActivity(dealId: bigint, refreshKey: number, copy: Copy) {
  const client = usePublicClient();
  const [items, setItems] = useState<Activity[]>([]);
  useEffect(() => {
    if (!client || !deployment || dealId === 0n) return;
    let cancelled = false;
    client
      .request({
        method: "eth_getLogs",
        params: [
          {
            address: deployment.escrow,
            fromBlock: toHex(BigInt(deployment.deployBlock)),
            toBlock: "latest",
            topics: [null, pad(toHex(dealId), { size: 32 })],
          },
        ],
      })
      .then((raw) => {
        if (cancelled) return;
        // Decoding also drops anything that is not an event of this deal.
        const logs = parseEventLogs({ abi: escrowAbi, logs: raw, args: { dealId } });
        setItems(
          logs.map((l) => {
            const a = l.args as Record<string, unknown>;
            const n = typeof a.index === "bigint" ? `${Number(a.index) + 1}` : "";
            const ev = copy.ev;
            const text = {
              DealCreated: ev.DealCreated(),
              DealAccepted: ev.DealAccepted(),
              ProposalSubmitted: ev.ProposalSubmitted(short(a.freelancer as string)),
              ProposalWithdrawn: ev.ProposalWithdrawn(),
              FreelancerHired: ev.FreelancerHired(short(a.freelancer as string)),
              DealCancelled: ev.DealCancelled(),
              DealCompleted: ev.DealCompleted(),
              MilestoneSubmitted: ev.MilestoneSubmitted(n),
              RevisionRequested: ev.RevisionRequested(n, String(a.note)),
              MilestoneReleased: ev.MilestoneReleased(n, !!a.auto_),
              MilestoneRefunded: ev.MilestoneRefunded(n),
              MilestoneReclaimed: ev.MilestoneReclaimed(n),
              DisputeOpened: ev.DisputeOpened(n, String(a.reason)),
              DisputeExpired: ev.DisputeExpired(n),
              DisputeResolved: ev.DisputeResolved(n, Number(a.freelancerBps) / 100),
              PaymentHeld: ev.PaymentHeld(money(a.amount as bigint, a.token as string), short(a.to as string)),
            }[l.eventName as string] ?? l.eventName;
            return { key: `${l.transactionHash}-${l.logIndex}`, block: l.blockNumber ?? 0n, text };
          }),
        );
      })
      .catch(() => !cancelled && setItems([]));
    return () => {
      cancelled = true;
    };
  }, [client, dealId, refreshKey, copy]);
  return items;
}
