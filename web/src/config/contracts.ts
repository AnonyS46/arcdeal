import deployments from "./deployments.json";
import { appChain } from "./chains";

type Deployment = {
  escrow: `0x${string}`;
  /** Profiles and reviews came after the escrow, so a chain may not have them yet. */
  profiles?: `0x${string}`;
  reviews?: `0x${string}`;
  tokens: { USDC: `0x${string}`; EURC: `0x${string}` };
  deployBlock: string;
};

const all = deployments as Record<string, Deployment | undefined>;

/** Deployment for the active chain, or undefined if the contract is not deployed there yet. */
export const deployment = all[String(appChain.id)];

export const TOKENS = deployment
  ? ([
      { symbol: "USDC", address: deployment.tokens.USDC, decimals: 6, sign: "$" },
      { symbol: "EURC", address: deployment.tokens.EURC, decimals: 6, sign: "€" },
    ] as const)
  : [];

export function tokenInfo(address?: string) {
  return TOKENS.find((t) => t.address.toLowerCase() === address?.toLowerCase());
}
