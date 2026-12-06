"use client";

import { useAccount } from "wagmi";
import { Dashboard } from "@/components/Dashboard";
import { Landing } from "@/components/landing/Landing";
import { NotDeployed } from "@/components/NotDeployed";
import { deployment } from "@/config/contracts";

export default function Home() {
  const { isConnected } = useAccount();

  if (!deployment) return <NotDeployed />;
  if (isConnected) return <Dashboard />;
  return <Landing />;
}
