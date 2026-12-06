"use client";

import Link from "next/link";
import { Suspense } from "react";
import { usePathname } from "next/navigation";
import { useAccount } from "wagmi";
import { appChain } from "@/config/chains";
import { DevAccounts } from "./DevAccounts";
import { Icon } from "./Icon";
import { LogoMark } from "./Logo";
import { buttonBase, buttonStyles } from "./ui";
import { WalletButton } from "./WalletButton";

function NewDealButton() {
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
      <span className="hidden sm:inline">New deal</span>
      <span className="sr-only sm:hidden">New deal</span>
    </Link>
  );
}

const navLink = "inline-flex min-h-10 items-center rounded-sm px-2 text-sm font-semibold whitespace-nowrap underline-offset-[6px] hover:text-ink";

function FindWorkLink() {
  const here = usePathname() === "/jobs";
  return (
    <Link
      href="/jobs"
      aria-current={here ? "page" : undefined}
      className={`${navLink} ${here ? "text-ink underline decoration-green decoration-2" : "text-ink-2"}`}
    >
      Find work
    </Link>
  );
}

export function Header() {
  return (
    <header className="sticky top-0 z-20 border-b border-rule bg-paper/95 supports-[backdrop-filter]:bg-paper/85 supports-[backdrop-filter]:backdrop-blur-sm">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-2.5">
        <Link href="/" className="flex min-h-10 items-center gap-2 rounded-sm">
          <LogoMark className="h-7 w-7" />
          <span className="text-lg font-bold tracking-tight text-green-deep">ArcDeal</span>
          <span className="hidden text-xs text-ink-3 sm:inline">on {appChain.name}</span>
        </Link>
        <nav className="flex items-center gap-1.5 sm:gap-2">
          <Suspense fallback={<Link href="/jobs" className={`${navLink} text-ink-2`}>Find work</Link>}>
            <FindWorkLink />
          </Suspense>
          <Suspense fallback={null}>
            <NewDealButton />
          </Suspense>
          <WalletButton short="Connect" />
        </nav>
      </div>
      <DevAccounts />
    </header>
  );
}
