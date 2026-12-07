"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { useAccount } from "wagmi";
import { deployment } from "@/config/contracts";
import { useCopy, useLang } from "@/lib/i18n";
import { useNotifications, useSeenBlock } from "@/lib/notifications";
import { Icon } from "./Icon";

const COPY = {
  en: {
    open: (n: number) => (n ? `Notifications, ${n} new` : "Notifications"),
    title: "Notifications",
    markRead: "Mark all read",
    empty: "Nothing yet. Proposals, deliveries, payments and reviews on your deals show up here.",
    loading: "Checking the chain…",
    note: "Read from Arc while this page is open. Nothing is emailed.",
    profile: "Your profile",
    todo: "To do",
  },
  vi: {
    open: (n: number) => (n ? `Thông báo, ${n} mới` : "Thông báo"),
    title: "Thông báo",
    markRead: "Đánh dấu đã đọc",
    empty: "Chưa có gì. Đề xuất, bài nộp, tiền nhận và đánh giá trên các deal của bạn sẽ hiện ở đây.",
    loading: "Đang đọc chuỗi…",
    note: "Đọc từ Arc khi trang đang mở. Không gửi email.",
    profile: "Hồ sơ của bạn",
    todo: "Cần làm",
  },
};

const SHOWN = 30;

export function NotificationBell() {
  const { address } = useAccount();
  if (!address || !deployment) return null;
  return <Bell me={address} />;
}

function Bell({ me }: { me: `0x${string}` }) {
  const t = useCopy(COPY);
  const { lang } = useLang();
  const { notices, latest, isLoading } = useNotifications(me, lang);
  const { seen, markSeen } = useSeenBlock(me);
  const [open, setOpen] = useState(false);
  // Which items were new when the panel opened, so they stay highlighted while it is open.
  const [seenAtOpen, setSeenAtOpen] = useState(seen);
  const root = useRef<HTMLDivElement>(null);
  const panelId = useId();
  const unread = notices.filter((n) => n.block > seen).length;

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => !root.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  function toggle() {
    if (!open) {
      setSeenAtOpen(seen);
      if (latest > seen) markSeen(latest);
    }
    setOpen(!open);
  }

  return (
    <div ref={root} className="relative">
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={t.open(unread)}
        className="relative inline-flex h-10 w-10 items-center justify-center rounded-md border border-rule-strong bg-sheet text-ink-2 transition-colors duration-150 hover:border-ink-3 hover:text-ink"
      >
        <Icon name="bell" className="h-5 w-5" />
        {unread > 0 && (
          <span className="figures absolute -right-1.5 -top-1.5 min-w-5 rounded-full bg-green px-1 text-center text-[11px] font-bold leading-5 text-white">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>

      {open && (
        <div
          id={panelId}
          role="dialog"
          aria-label={t.title}
          className="absolute right-0 top-12 z-30 w-[22rem] overflow-hidden rounded-md border border-rule-strong bg-sheet shadow-[0_12px_32px_-12px_rgb(20_40_32/0.28)] max-sm:fixed max-sm:inset-x-3 max-sm:top-16 max-sm:w-auto"
        >
          <div className="flex items-center justify-between gap-3 border-b border-rule px-4 py-3">
            <h2 className="text-sm font-bold text-ink">{t.title}</h2>
            <Link href={`/u/${me}`} onClick={() => setOpen(false)} className="inline-flex items-center gap-1.5 text-xs font-semibold text-green-deep hover:text-ink">
              <Icon name="user" className="h-3.5 w-3.5" /> {t.profile}
            </Link>
          </div>
          <div className="max-h-[min(28rem,70vh)] overflow-y-auto overscroll-contain">
            {notices.length === 0 ? (
              <p className="px-4 py-6 text-sm text-ink-2">{isLoading ? t.loading : t.empty}</p>
            ) : (
              <ol className="divide-y divide-rule">
                {notices.slice(0, SHOWN).map((n) => {
                  const fresh = n.block > seenAtOpen;
                  return (
                    <li key={n.key}>
                      <Link
                        href={n.href}
                        onClick={() => setOpen(false)}
                        className={`flex gap-3 px-4 py-3 text-sm transition-colors duration-100 hover:bg-tint-2 ${fresh ? "bg-tint-2/60" : ""}`}
                      >
                        <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${fresh ? "bg-green" : "bg-transparent"}`} aria-hidden />
                        <span className="min-w-0 space-y-0.5">
                          <span className={`block ${fresh ? "font-semibold text-ink" : "text-ink-2"}`}>{n.text}</span>
                          {n.action && <span className="block text-xs font-semibold text-green-deep">{t.todo}</span>}
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ol>
            )}
          </div>
          <p className="border-t border-rule px-4 py-2 text-xs text-ink-3">{t.note}</p>
        </div>
      )}
    </div>
  );
}
