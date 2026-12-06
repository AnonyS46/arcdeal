import { Suspense } from "react";
import { DealDetail } from "@/components/DealDetail";

// Deal ids are dynamic, so read params inside a Suspense boundary (required with cacheComponents).
async function Deal({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <DealDetail id={id} />;
}

export default function DealPage({ params }: PageProps<"/deals/[id]">) {
  return (
    <Suspense fallback={<p className="text-ink-3">Loading deal…</p>}>
      <Deal params={params} />
    </Suspense>
  );
}
