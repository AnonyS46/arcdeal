"use client";

import Link from "next/link";
import { Suspense } from "react";
import { usePathname } from "next/navigation";
import { useAccount } from "wagmi";
import { appChain } from "@/config/chains";
import { LANGS, useCopy, useLang } from "@/lib/i18n";
import { DevAccounts } from "./DevAccounts";
import { Icon } from "./Icon";
import { LogoMark } from "./Logo";
import { NotificationBell } from "./NotificationBell";
import { buttonBase, buttonStyles } from "./ui";
import { WalletButton } from "./WalletButton";

const COPY = {
  en: { newDeal: "New deal", findWork: "Find work", yourDeals: "Your deals", on: "on", language: "Language" },
  vi: { newDeal: "Tạo deal", findWork: "Tìm việc", yourDeals: "Deal của tôi", on: "trên", language: "Ngôn ngữ" },
};

function NewDealButton() {
  const t = useCopy(COPY);
  const path = usePathname();
  const { isConnected } = useAccount();
  if (path === "/deals/new") return null;
  // Signed out on a phone, the connect button is the one action that matters; the home page carries "Create a deal".
  return (
    <Link
      href="/deals/new"
      className={`${buttonBase} ${buttonStyles.primary} px-3 sm:px-4 ${isConnected ? "" : "max-sm:hidden"}`}
    >
      <Icon name="plus" />
      <span className="hidden sm:inline">{t.newDeal}</span>
      <span className="sr-only sm:hidden">{t.newDeal}</span>
    </Link>
  );
}

const navLink = "inline-flex min-h-10 items-center rounded-sm px-2 text-sm font-semibold whitespace-nowrap underline-offset-[6px] hover:text-ink";

function NavLink({ href, label }: { href: string; label: string }) {
  const path = usePathname();
  const here = href === "/deals" ? path === "/deals" : path.startsWith(href);
  return (
    <Link
      href={href}
      aria-current={here ? "page" : undefined}
      className={`${navLink} ${here ? "text-ink underline decoration-green decoration-2" : "text-ink-2"}`}
    >
      {label}
    </Link>
  );
}

/** "Your deals" only means something once a wallet is connected; signed out, the landing page is the way in. */
function Nav() {
  const t = useCopy(COPY);
  const { isConnected } = useAccount();
  return (
    <>
      {isConnected && (
        <span className="max-sm:hidden">
          <NavLink href="/deals" label={t.yourDeals} />
        </span>
      )}
      <NavLink href="/jobs" label={t.findWork} />
    </>
  );
}

/** EN | VI switch. Two short buttons rather than a menu: there are only two languages. */
function LangSwitch() {
  const { lang, setLang } = useLang();
  const t = useCopy(COPY);
  return (
    <div role="group" aria-label={t.language} className="flex min-h-10 items-center rounded-md border border-rule-strong bg-sheet p-0.5 text-xs font-semibold">
      {LANGS.map((l) => (
        <button
          key={l}
          type="button"
          lang={l}
          aria-pressed={lang === l}
          onClick={() => setLang(l)}
          className={`min-h-8 rounded-sm px-1.5 uppercase sm:px-2 transition-colors duration-150 ${lang === l ? "bg-green text-white" : "text-ink-2 hover:text-ink"}`}
        >
          {l}
        </button>
      ))}
    </div>
  );
}

export function Header() {
  const t = useCopy(COPY);
  return (
    <header className="sticky top-0 z-20 border-b border-rule bg-paper/95 supports-[backdrop-filter]:bg-paper/85 supports-[backdrop-filter]:backdrop-blur-sm">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-2 px-4 py-2.5 sm:gap-3">
        <Link href="/" className="flex min-h-10 items-center gap-2 rounded-sm">
          <LogoMark className="h-7 w-7" />
          <span className="text-lg font-bold tracking-tight text-green-deep max-[400px]:sr-only">ArcDeal</span>
          <span className="hidden text-xs text-ink-3 sm:inline">{t.on} {appChain.name}</span>
        </Link>
        <nav className="flex items-center gap-1.5 sm:gap-2">
          <Suspense fallback={<Link href="/jobs" className={`${navLink} text-ink-2`}>{t.findWork}</Link>}>
            <Nav />
          </Suspense>
          <Suspense fallback={null}>
            <NewDealButton />
          </Suspense>
          <LangSwitch />
          <NotificationBell />
          <WalletButton short="Connect" />
        </nav>
      </div>
      <DevAccounts />
    </header>
  );
}
