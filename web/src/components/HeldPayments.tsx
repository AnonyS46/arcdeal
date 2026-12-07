"use client";

import { Fragment, Suspense, useState } from "react";
import { usePathname } from "next/navigation";
import { useAccount, useReadContracts } from "wagmi";
import { escrowAbi } from "@/config/abi";
import { deployment, TOKENS } from "@/config/contracts";
import { money } from "@/lib/format";
import { useCopy } from "@/lib/i18n";
import { useTx } from "@/lib/useTx";
import { Icon } from "./Icon";
import { Button, ProofLink, TxStatus } from "./ui";

const COPY = {
  en: {
    withdrawing: (amount: string) => `Withdrawing ${amount}`,
    withdraw: (amount: string) => `Withdraw ${amount}`,
    nowInWallet: " is now in your wallet.",
    section: "Payment held for you",
    holding: "The escrow is holding",
    and: " and ",
    forYou: "for you",
    body: "This money was paid out to you, but the token refused to deliver it to this wallet, so the escrow kept it in your name. It does not expire. Withdraw it as soon as the token accepts this wallet again.",
  },
  vi: {
    withdrawing: (amount: string) => `Đang rút ${amount}`,
    withdraw: (amount: string) => `Rút ${amount}`,
    nowInWallet: " đã về ví của bạn.",
    section: "Khoản tiền giữ hộ bạn",
    holding: "Ký quỹ đang giữ hộ bạn",
    and: " và ",
    forYou: "",
    body: "Khoản tiền này đã được trả cho bạn, nhưng token từ chối chuyển vào ví này, nên ký quỹ giữ lại dưới tên bạn. Khoản này không hết hạn. Hãy rút ngay khi token chấp nhận lại ví này.",
  },
};

/**
 * A payment the token refused to deliver stays in the escrow under the payee's address
 * (`owed` in the contract). This is where that wallet finds it and takes it out, on every page.
 */
export function HeldPayments() {
  // The path is not known while a deal page is prerendered, hence the boundary.
  return (
    <Suspense fallback={null}>
      <ForThisPage />
    </Suspense>
  );
}

function ForThisPage() {
  const pathname = usePathname();
  const { address } = useAccount();
  if (!address || !deployment) return null;
  // Keyed so the "now in your wallet" confirmation belongs to the page and wallet it happened on.
  return <Held key={`${pathname}:${address}`} account={address} escrow={deployment.escrow} />;
}

/** The Withdraw button that held the focus is gone by the time this runs, so the line that replaced it takes the focus. */
function takeFocus(el: HTMLElement | null) {
  el?.focus();
}

function Held({ account, escrow }: { account: `0x${string}`; escrow: `0x${string}` }) {
  const tx = useTx();
  const [asked, setAsked] = useState<string | null>(null);
  const t = useCopy(COPY);

  const owed = useReadContracts({
    contracts: TOKENS.map((t) => ({
      address: escrow,
      abi: escrowAbi,
      functionName: "owed" as const,
      args: [t.address, account] as const,
    })),
  });

  const held = TOKENS.flatMap((token, i) => {
    const amount = owed.data?.[i]?.result;
    return typeof amount === "bigint" && amount > 0n ? [{ token: token.address, label: money(amount, token.address) }] : [];
  });

  function withdraw(row: (typeof held)[number]) {
    setAsked(row.label);
    // Whether the token lets this wallet receive money does not depend on the clock, so ask the node first.
    return tx.send(
      t.withdrawing(row.label),
      { address: escrow, abi: escrowAbi, functionName: "withdraw", args: [row.token] },
      { askFirst: true },
    );
  }

  if (held.length === 0) {
    // Nothing held any more. Say so once, right after the withdrawal that emptied it.
    if (!asked || !tx.lastHash || tx.error) return null;
    return (
      <p
        ref={takeFocus}
        tabIndex={-1}
        role="status"
        className="mb-6 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-md border border-rule bg-sheet px-4 py-3 text-sm text-ink sm:mb-8"
      >
        <Icon name="check" className="h-4 w-4 text-green" />
        <span>
          <span className="figures font-bold">{asked}</span>
          {t.nowInWallet}
        </span>
        <ProofLink hash={tx.lastHash} />
      </p>
    );
  }

  return (
    <section aria-label={t.section} className="guilloche mb-6 space-y-3 rounded-md border border-green/30 p-4 sm:mb-8 sm:p-5">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between md:gap-8">
        <div className="flex gap-3">
          <Icon name="lock" className="mt-0.5 h-5 w-5 text-green-deep" />
          <div className="min-w-0">
            <p className="font-semibold text-balance text-ink">
              {t.holding}{" "}
              {held.map((row, i) => (
                <Fragment key={row.token}>
                  {i > 0 && t.and}
                  <span className="figures font-bold">{row.label}</span>
                </Fragment>
              ))}
              {t.forYou && ` ${t.forYou}`}
            </p>
            <p className="mt-1 max-w-[68ch] text-sm text-ink-2">
              {t.body}
            </p>
          </div>
        </div>
        <div className="flex shrink-0 flex-col gap-2 sm:ml-8 sm:flex-row md:ml-0 md:flex-col">
          {held.map((row) => (
            <Button
              key={row.token}
              className="w-full sm:w-auto md:w-full"
              onClick={() => withdraw(row)}
              busy={tx.pending === t.withdrawing(row.label)}
              disabled={!!tx.pending}
            >
              {t.withdraw(row.label)}
            </Button>
          ))}
        </div>
      </div>
      <TxStatus error={tx.error} pending={tx.pending} hash={tx.lastHash} />
    </section>
  );
}
