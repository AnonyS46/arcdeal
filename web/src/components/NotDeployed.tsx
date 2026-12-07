"use client";

import { appChain } from "@/config/chains";
import { useCopy } from "@/lib/i18n";
import { Icon } from "./Icon";

const COPY = {
  en: {
    title: (chain: string) => `ArcDeal is not set up on ${chain} yet.`,
    run: "Run the deploy script in",
    forChain: (id: number) => `for chain ${id}. It writes the address to`,
    restart: ". Then restart the web app.",
  },
  vi: {
    title: (chain: string) => `ArcDeal chưa được triển khai trên ${chain}.`,
    run: "Chạy script deploy trong",
    forChain: (id: number) => `cho chain ${id}. Script sẽ ghi địa chỉ vào`,
    restart: ". Sau đó khởi động lại web app.",
  },
};

export function NotDeployed() {
  const t = useCopy(COPY);
  return (
    <div className="flex gap-3 rounded-md border border-vermilion/40 bg-sheet p-5">
      <Icon name="alert" className="mt-0.5 h-5 w-5 text-vermilion" />
      <div>
        <p className="font-semibold text-ink">{t.title(appChain.name)}</p>
        <p className="mt-1 text-sm text-ink-2">
          {t.run} <code className="figures">contracts/</code> {t.forChain(appChain.id)}{" "}
          <code className="figures">web/src/config/deployments.json</code>
          {t.restart}
        </p>
      </div>
    </div>
  );
}
