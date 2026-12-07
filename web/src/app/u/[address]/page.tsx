import { Suspense } from "react";
import { ProfilePage } from "@/components/ProfilePage";

// Addresses are dynamic, so read params inside a Suspense boundary (required with cacheComponents).
async function Profile({ params }: { params: Promise<{ address: string }> }) {
  const { address } = await params;
  return <ProfilePage address={decodeURIComponent(address)} />;
}

export default function ProfileRoute({ params }: PageProps<"/u/[address]">) {
  return (
    <Suspense fallback={<div className="h-40 animate-pulse rounded-md bg-tint" />}>
      <Profile params={params} />
    </Suspense>
  );
}
