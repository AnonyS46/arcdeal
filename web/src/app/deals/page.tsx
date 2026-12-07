"use client";

import { useAccount } from "wagmi";
import { Dashboard } from "@/components/Dashboard";
import { NotDeployed } from "@/components/NotDeployed";
import { SignedOutDeals } from "@/components/PageHeads";
import { deployment } from "@/config/contracts";

export default function DealsPage() {
  const { isConnected } = useAccount();
  if (!deployment) return <NotDeployed />;
  return isConnected ? <Dashboard /> : <SignedOutDeals />;
}
