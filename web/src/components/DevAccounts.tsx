"use client";

import { useAccount, useConnect, useDisconnect } from "wagmi";
import { DEV_ACCOUNTS } from "@/config/wagmi";
import { sameAddr } from "@/lib/format";
import { useCopy } from "@/lib/i18n";

const COPY = {
  en: { demo: "Demo", more: " accounts, local test chain", group: "Demo accounts" },
  vi: { demo: "Tài khoản demo", more: ", chain thử nghiệm cục bộ", group: "Tài khoản demo" },
};

/** Local-chain only: switch between Hardhat dev accounts without a wallet extension. */
export function DevAccounts() {
  const { address } = useAccount();
  const { connectors, connect } = useConnect();
  const { disconnectAsync } = useDisconnect();
  const t = useCopy(COPY);
  if (DEV_ACCOUNTS.length === 0) return null;

  const mocks = connectors.filter((c) => c.type === "mock");

  async function use(i: number) {
    if (address) await disconnectAsync();
    connect({ connector: mocks[i] });
  }

  return (
    <div className="border-t border-rule bg-tint-2">
      <div className="mx-auto flex max-w-5xl items-center gap-x-3 px-4 py-1.5 text-xs">
        <span className="shrink-0 text-ink-2">
          {t.demo}
          <span className="hidden sm:inline">{t.more}</span>:
        </span>
        <div className="-my-1 flex gap-1 overflow-x-auto py-1 [scrollbar-width:none]" role="group" aria-label={t.group}>
          {DEV_ACCOUNTS.map((a, i) => {
            const on = sameAddr(address, a.address);
            return (
              <button
                key={a.address}
                onClick={() => use(i)}
                aria-pressed={on}
                className={`min-h-8 shrink-0 rounded-sm border px-2.5 font-semibold whitespace-nowrap transition-colors duration-150 ${
                  on ? "border-ink bg-ink text-white" : "border-rule-strong bg-sheet text-ink-2 hover:border-ink-3 hover:text-ink"
                }`}
              >
                {a.label}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
