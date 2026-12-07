"use client";

import { Landing } from "@/components/landing/Landing";
import { NotDeployed } from "@/components/NotDeployed";
import { deployment } from "@/config/contracts";

// The front door, connected or not. Your own deals live at /deals.
export default function Home() {
  if (!deployment) return <NotDeployed />;
  return <Landing />;
}
