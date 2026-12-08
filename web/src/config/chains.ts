import { defineChain, type Chain } from "viem";
import { hardhat } from "viem/chains";

// Network details: https://docs.arc.io/arc/references/connect-to-arc
// On Arc the native gas token is USDC (18 decimals on the native interface).
export const arcTestnet = defineChain({
  id: 5042002,
  name: "Arc Testnet",
  nativeCurrency: { name: "USDC", symbol: "USDC", decimals: 18 },
  // Blockdaemon first: it accepts transactions and long eth_getLogs ranges; rpc.testnet.arc.io refuses both.
  rpcUrls: { default: { http: ["https://rpc.blockdaemon.testnet.arc.io", "https://rpc.testnet.arc.io"] } },
  blockExplorers: { default: { name: "Arcscan", url: "https://explorer.testnet.arc.io" } },
  testnet: true,
});

export const arcMainnet = defineChain({
  id: 5042,
  name: "Arc",
  nativeCurrency: { name: "USDC", symbol: "USDC", decimals: 18 },
  rpcUrls: { default: { http: ["https://rpc.mainnet.arc.io"] } },
  blockExplorers: { default: { name: "Arcscan", url: "https://explorer.arc.io" } },
});

export const localChain = hardhat;

const byName = { local: localChain, arcTestnet, arcMainnet } as const;
export type NetworkName = keyof typeof byName;

const selected = (process.env.NEXT_PUBLIC_NETWORK ?? "arcTestnet") as NetworkName;

/** The chain this deployment of the app talks to. Set NEXT_PUBLIC_NETWORK to switch. */
export const appChain: Chain = byName[selected] ?? arcTestnet;

export function explorerTx(hash: string) {
  const url = appChain.blockExplorers?.default.url;
  return url ? `${url}/tx/${hash}` : undefined;
}

export function explorerAddress(addr: string) {
  const url = appChain.blockExplorers?.default.url;
  return url ? `${url}/address/${addr}` : undefined;
}
