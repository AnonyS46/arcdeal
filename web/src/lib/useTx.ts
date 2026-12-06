"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { usePublicClient, useWriteContract } from "wagmi";
import { friendlyError } from "./errors";

type WriteArgs = Parameters<ReturnType<typeof useWriteContract>["writeContractAsync"]>[0];

/** Send a contract write, wait for the receipt, then refresh all reads. Returns the tx hash on success. */
export function useTx() {
  const { writeContractAsync } = useWriteContract();
  const publicClient = usePublicClient();
  const queryClient = useQueryClient();
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [lastHash, setLastHash] = useState<`0x${string}` | null>(null);

  async function send(label: string, args: WriteArgs): Promise<`0x${string}` | null> {
    setError(null);
    setPending(label);
    try {
      const hash = await writeContractAsync(args);
      setLastHash(hash);
      const receipt = await publicClient!.waitForTransactionReceipt({ hash });
      if (receipt.status !== "success") throw new Error("Transaction reverted on-chain.");
      await queryClient.invalidateQueries();
      return hash;
    } catch (e) {
      setError(friendlyError(e));
      return null;
    } finally {
      setPending(null);
    }
  }

  return { send, pending, error, lastHash, clearError: () => setError(null) };
}
