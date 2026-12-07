"use client";

import Link from "next/link";
import { useCopy } from "@/lib/i18n";
import { Icon } from "./Icon";
import { buttonBase, buttonStyles } from "./ui";
import { WalletButton } from "./WalletButton";

// Headings of the route pages. The pages themselves are server components, so the
// translated text lives here.

const COPY = {
  en: {
    yourDeals: "Your deals",
    signedOut: "Connect your wallet to see the deals you pay, the deals that pay you, and the jobs you applied for.",
    findWork: "Find open jobs",
    allDeals: "All deals",
    newDeal: "New deal",
    newDealIntro: "The full budget is locked when you create the deal. You pay it out one milestone at a time.",
    loadingDeal: "Loading deal…",
  },
  vi: {
    yourDeals: "Deal của bạn",
    signedOut: "Kết nối ví để xem các deal bạn trả tiền, các deal trả tiền cho bạn và các job bạn đã ứng tuyển.",
    findWork: "Xem job đang mở",
    allDeals: "Tất cả deal",
    newDeal: "Tạo deal",
    newDealIntro: "Toàn bộ ngân sách được khoá khi bạn tạo deal. Bạn trả dần theo từng mốc.",
    loadingDeal: "Đang tải deal…",
  },
};

/** /deals before a wallet is connected: say what the page holds and how to get there. */
export function SignedOutDeals() {
  const t = useCopy(COPY);
  return (
    <div className="mx-auto max-w-md space-y-4 py-12 text-center">
      <h1 className="text-2xl font-bold tracking-tight">{t.yourDeals}</h1>
      <p className="text-sm leading-relaxed text-ink-2">{t.signedOut}</p>
      <div className="flex flex-wrap justify-center gap-2 pt-1">
        <WalletButton />
        <Link href="/jobs" className={`${buttonBase} ${buttonStyles.ghost}`}>
          {t.findWork}
        </Link>
      </div>
    </div>
  );
}

export function NewDealHead() {
  const t = useCopy(COPY);
  return (
    <>
      <Link href="/deals" className="inline-flex min-h-10 items-center gap-1.5 text-sm font-semibold text-ink-2 hover:text-ink">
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
