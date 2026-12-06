"use client";

import Link from "next/link";
import { Suspense } from "react";
import { usePathname } from "next/navigation";
import { useAccount } from "wagmi";
import { appChain } from "@/config/chains";
import { DevAccounts } from "./DevAccounts";
import { Icon } from "./Icon";
import { buttonBase, buttonStyles } from "./ui";
import { WalletButton } from "./WalletButton";

function Mark() {
  // A cheque with its stub torn along the perforation.
  return (
    <svg viewBox="0 0 28 20" className="h-5 w-7" aria-hidden>
      <rect x="0.75" y="0.75" width="18.5" height="18.5" rx="2" fill="#dce9e2" stroke="#2e6b57" strokeWidth="1.5" />
      <path d="M4.5 13.5h11M4.5 9.5h6" stroke="#2e6b57" strokeWidth="1.5" strokeLinecap="round" />
      <path d="M22 1.5v17" stroke="#2e6b57" strokeWidth="1.5" strokeDasharray="1.5 2.5" strokeLinecap="round" />
      <rect x="24.25" y="0.75" width="3" height="18.5" rx="1" fill="#2e6b57" />
    </svg>
  );
}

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
        <Link href="/" className="flex min-h-10 items-center gap-2.5 rounded-sm">
          <Mark />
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
