"use client";

import Link from "next/link";
import { useCopy } from "@/lib/i18n";
import { Icon } from "./Icon";

// Headings of the route pages. The pages themselves are server components, so the
// translated text lives here.

const COPY = {
  en: {
    findWork: "Find work",
    findWorkIntro:
      "Every job here is already paid for: the client locked the full budget before posting. Send a proposal letter. If the client hires you, the deal starts and you are paid milestone by milestone.",
    allDeals: "All deals",
    newDeal: "New deal",
    newDealIntro: "The full budget is locked when you create the deal. You pay it out one milestone at a time.",
    loadingDeal: "Loading deal…",
  },
  vi: {
    findWork: "Tìm việc",
    findWorkIntro:
      "Job nào ở đây cũng đã được trả trước: khách hàng khoá toàn bộ ngân sách rồi mới đăng. Hãy gửi thư đề xuất. Nếu khách hàng thuê bạn, deal bắt đầu và bạn được trả theo từng mốc.",
    allDeals: "Tất cả deal",
    newDeal: "Tạo deal",
    newDealIntro: "Toàn bộ ngân sách được khoá khi bạn tạo deal. Bạn trả dần theo từng mốc.",
    loadingDeal: "Đang tải deal…",
  },
};

export function JobsHead() {
  const t = useCopy(COPY);
  return (
    <div className="space-y-1.5">
      <h1 className="text-2xl font-bold tracking-tight">{t.findWork}</h1>
      <p className="max-w-prose text-sm text-ink-2">{t.findWorkIntro}</p>
    </div>
  );
}

export function NewDealHead() {
  const t = useCopy(COPY);
  return (
    <>
      <Link href="/" className="inline-flex min-h-10 items-center gap-1.5 text-sm font-semibold text-ink-2 hover:text-ink">
        <Icon name="back" /> {t.allDeals}
      </Link>
      <div className="space-y-1.5">
        <h1 className="text-2xl font-bold tracking-tight">{t.newDeal}</h1>
        <p className="text-sm text-ink-2">{t.newDealIntro}</p>
      </div>
    </>
  );
}

export function DealLoading() {
  return <p className="text-ink-3">{useCopy(COPY).loadingDeal}</p>;
}
