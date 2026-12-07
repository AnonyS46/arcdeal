"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import type { Abi } from "viem";
import { useAccount, usePublicClient, useWriteContract } from "wagmi";
import { friendlyError, isRefusal } from "./errors";
import { useLang } from "./i18n";

type WriteArgs = Parameters<ReturnType<typeof useWriteContract>["writeContractAsync"]>[0];

/**
 * Send a contract write, wait for the receipt, then refresh all reads. Returns the tx hash on success.
 *
 * With `askFirst`, the call is tried on the node before the wallet opens, so a call the contract
 * would refuse is explained here instead of costing a wallet prompt and gas. Only for calls
 * that do not depend on the clock: a dry run sees the last block's time, not the next one's.
 */
export function useTx() {
  const { writeContractAsync } = useWriteContract();
  const publicClient = usePublicClient();
  const { address: account } = useAccount();
  const queryClient = useQueryClient();
  const { lang } = useLang();
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [lastHash, setLastHash] = useState<`0x${string}` | null>(null);

  async function send(label: string, args: WriteArgs, { askFirst = false } = {}): Promise<`0x${string}` | null> {
    setError(null);
    setPending(label);
    try {
      if (askFirst) {
        const call = args as unknown as { abi: Abi; address: `0x${string}`; functionName: string; args?: readonly unknown[] };
        try {
          await publicClient!.simulateContract({ ...call, account });
        } catch (e) {
          // A refusal is the answer. Anything else (a node hiccup) is left for the real send to report.
          if (isRefusal(e)) throw e;
        }
      }
      const hash = await writeContractAsync(args);
      setLastHash(hash);
      const receipt = await publicClient!.waitForTransactionReceipt({ hash });
      if (receipt.status !== "success") throw new Error(lang === "vi" ? "Giao dịch bị từ chối trên chuỗi." : "Transaction reverted on-chain.");
      await queryClient.invalidateQueries();
      return hash;
    } catch (e) {
      setError(friendlyError(e, lang));
      return null;
    } finally {
      setPending(null);
    }
  }

  return { send, pending, error, lastHash, clearError: () => setError(null) };
}
