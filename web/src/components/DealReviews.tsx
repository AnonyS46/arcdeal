"use client";

import { useState } from "react";
import { useReadContract } from "wagmi";
import { reviewsAbi } from "@/config/abi";
import { byteLength, sameAddr } from "@/lib/format";
import { useCopy, useLang } from "@/lib/i18n";
import { MAX_COMMENT_BYTES, REVIEWS, type Review } from "@/lib/social";
import { useTx } from "@/lib/useTx";
import { Icon } from "./Icon";
import { PersonLink } from "./Person";
import { ReviewItem } from "./ProfilePage";
import { Button, inputCls, TxStatus } from "./ui";

const COPY = {
  en: {
    heading: "Reviews",
    note: "The deal is finished, so each side can rate the other once. Reviews show on both profiles and can't be changed.",
    none: "Nobody has left a review yet.",
    rate: (who: "client" | "freelancer") => `Rate the ${who}`,
    rateHint: "How was working with them? Your review is public and permanent.",
    star: (n: number) => (n === 1 ? "1 star" : `${n} stars`),
    starWords: ["", "Poor", "Below what was agreed", "Fine", "Good", "Excellent"],
    comment: "Comment (optional)",
    commentHint: (left: number) => `${left} bytes left.`,
    tooLong: "The comment is too long.",
    pick: "Pick a number of stars.",
    send: "Post review",
    sending: "Posting review",
    from: "From",
    for: "for",
    reviewed: "You reviewed this deal.",
  },
  vi: {
    heading: "Đánh giá",
    note: "Deal đã xong, nên mỗi bên chấm bên kia được một lần. Đánh giá hiện trên hồ sơ của cả hai và không sửa được.",
    none: "Chưa ai để lại đánh giá.",
    rate: (who: "client" | "freelancer") => (who === "client" ? "Chấm điểm khách hàng" : "Chấm điểm freelancer"),
    rateHint: "Làm việc với họ thế nào? Đánh giá của bạn công khai và tồn tại mãi.",
    star: (n: number) => `${n} sao`,
    starWords: ["", "Tệ", "Chưa đạt như đã thoả thuận", "Tạm được", "Tốt", "Xuất sắc"],
    comment: "Nhận xét (không bắt buộc)",
    commentHint: (left: number) => `Còn ${left} byte.`,
    tooLong: "Nhận xét quá dài.",
    pick: "Chọn số sao.",
    send: "Đăng đánh giá",
    sending: "Đang đăng đánh giá",
    from: "Từ",
    for: "cho",
    reviewed: "Bạn đã đánh giá deal này.",
  },
};

/** Shown on a completed deal: the reviews left on it, and a form for a party who has not reviewed yet. */
export function DealReviews({ dealId, address, client, freelancer }: { dealId: bigint; address?: string; client: string; freelancer: string }) {
  const t = useCopy(COPY);
  const { lang } = useLang();
  const q = useReadContract({ address: REVIEWS, abi: reviewsAbi, functionName: "getDealReviews", args: [dealId], query: { enabled: !!REVIEWS } });
  if (!REVIEWS) return null;
  const list = (q.data as readonly Review[] | undefined) ?? [];
  const isClient = sameAddr(address, client);
  const isFreelancer = sameAddr(address, freelancer);
  const party = isClient || isFreelancer;
  const done = list.some((r) => sameAddr(r.reviewer, address));

  return (
    <section className="space-y-3" aria-labelledby="reviews-heading">
      <div className="space-y-1">
        <h2 id="reviews-heading" className="text-lg font-bold tracking-tight">{t.heading}</h2>
        <p className="text-xs text-ink-3">{t.note}</p>
      </div>

      {party && !done && !q.isLoading && <ReviewForm dealId={dealId} who={isClient ? "freelancer" : "client"} />}

      {list.length > 0 ? (
        <ol className="overflow-hidden rounded-md border border-rule bg-sheet">
          {list.map((r, k) => (
            <li key={r.reviewer}>
              {k > 0 && <div className="perforation mx-4" aria-hidden />}
              <ReviewItem review={r} lang={lang} from={t.from} />
              <p className="-mt-2 flex flex-wrap items-center gap-x-1.5 px-4 pb-4 text-xs text-ink-3 sm:px-5">
                {t.for} <PersonLink address={r.subject} />
              </p>
            </li>
          ))}
        </ol>
      ) : (
        !party && <p className="rounded-md border border-dashed border-rule-strong bg-sheet px-5 py-4 text-sm text-ink-2">{t.none}</p>
      )}
      {party && done && (
        <p className="flex items-center gap-2 text-sm text-green-deep"><Icon name="check" /> {t.reviewed}</p>
      )}
    </section>
  );
}

function ReviewForm({ dealId, who }: { dealId: bigint; who: "client" | "freelancer" }) {
  const t = useCopy(COPY);
  const tx = useTx();
  const [rating, setRating] = useState(0);
  const [hover, setHover] = useState(0);
  const [comment, setComment] = useState("");
  const [shown, setShown] = useState(false);
  const left = MAX_COMMENT_BYTES - byteLength(comment.trim());
  const shownStars = hover || rating;

  async function post(e: React.FormEvent) {
    e.preventDefault();
    setShown(true);
    if (!rating || left < 0) return;
    await tx.send(t.sending, { address: REVIEWS!, abi: reviewsAbi, functionName: "leaveReview", args: [dealId, rating, comment.trim()] }, { askFirst: true });
  }

  return (
    <form onSubmit={post} className="space-y-4 rounded-md border border-green/40 bg-tint-2 p-4 sm:p-5" noValidate>
      <div className="space-y-1">
        <h3 className="font-bold text-ink">{t.rate(who)}</h3>
        <p className="text-sm text-ink-2">{t.rateHint}</p>
      </div>
      <fieldset className="space-y-1.5">
        <legend className="sr-only">{t.rate(who)}</legend>
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex" onMouseLeave={() => setHover(0)}>
            {[1, 2, 3, 4, 5].map((n) => (
              <label key={n} className="cursor-pointer rounded-sm p-1 text-green has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-green" onMouseEnter={() => setHover(n)}>
                <input type="radio" name="rating" value={n} checked={rating === n} onChange={() => setRating(n)} className="sr-only" />
                <span className="sr-only">{t.star(n)}</span>
                <Icon name="star" filled={n <= shownStars} className={`h-7 w-7 transition-colors duration-100 ${n <= shownStars ? "" : "text-rule-strong"}`} />
              </label>
            ))}
          </div>
          <span className="text-sm font-semibold text-ink" aria-live="polite">{t.starWords[shownStars]}</span>
        </div>
        {shown && !rating && <p className="text-sm text-vermilion" role="alert">{t.pick}</p>}
      </fieldset>
      <label className="block space-y-1.5">
        <span className="block text-sm font-semibold text-ink">{t.comment}</span>
        <textarea className={`${inputCls} min-h-24`} value={comment} onChange={(e) => setComment(e.target.value)} aria-invalid={left < 0} />
        <span className={`block text-xs ${left < 0 ? "text-vermilion" : "text-ink-3"}`}>{left < 0 ? t.tooLong : t.commentHint(left)}</span>
      </label>
      <TxStatus error={tx.error} pending={tx.pending} hash={null} />
      <Button type="submit" busy={tx.pending === t.sending}>{t.send}</Button>
    </form>
  );
}
