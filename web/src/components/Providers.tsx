"use client";

import "@rainbow-me/rainbowkit/styles.css";
import { RainbowKitProvider, lightTheme } from "@rainbow-me/rainbowkit";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { WagmiProvider } from "wagmi";
import { appChain } from "@/config/chains";
import { wagmiConfig } from "@/config/wagmi";
import { LangProvider, useLang } from "@/lib/i18n";

function Wallets({ children }: { children: ReactNode }) {
  const { lang } = useLang();
  return (
    <RainbowKitProvider
      initialChain={appChain}
      locale={lang === "vi" ? "vi-VN" : "en-US"}
      theme={lightTheme({ accentColor: "#2e6b57", borderRadius: "small", overlayBlur: "small" })}
    >
      {children}
    </RainbowKitProvider>
  );
}

export function Providers({ children }: { children: ReactNode }) {
  const [queryClient] = useState(() => new QueryClient());
  return (
    <LangProvider>
      <WagmiProvider config={wagmiConfig}>
        <QueryClientProvider client={queryClient}>
          <Wallets>{children}</Wallets>
        </QueryClientProvider>
      </WagmiProvider>
    </LangProvider>
  );
}
