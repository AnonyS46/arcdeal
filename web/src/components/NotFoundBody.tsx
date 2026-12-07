"use client";

import Link from "next/link";
import { useCopy } from "@/lib/i18n";
import { buttonBase, buttonStyles } from "./ui";

const COPY = {
  en: {
    title: "No page here",
    body: "The link may be mistyped, or the deal number does not exist on this network.",
    deals: "Go to your deals",
    jobs: "Find work",
  },
  vi: {
    title: "Không có trang này",
    body: "Có thể link bị gõ sai, hoặc số deal không tồn tại trên mạng này.",
    deals: "Về deal của bạn",
    jobs: "Tìm việc",
  },
};

export function NotFoundBody() {
  const t = useCopy(COPY);
  return (
    <>
      <h1 className="text-2xl font-bold tracking-tight">{t.title}</h1>
      <p className="text-sm text-ink-2">{t.body}</p>
      <div className="flex flex-wrap justify-center gap-2 pt-2">
        <Link href="/deals" className={`${buttonBase} ${buttonStyles.primary}`}>
          {t.deals}
        </Link>
        <Link href="/jobs" className={`${buttonBase} ${buttonStyles.ghost}`}>
          {t.jobs}
        </Link>
      </div>
    </>
  );
}
