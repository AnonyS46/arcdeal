import Link from "next/link";
import { Icon } from "@/components/Icon";
import { NewDealForm } from "@/components/NewDealForm";

export default function NewDealPage() {
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <Link href="/" className="inline-flex min-h-10 items-center gap-1.5 text-sm font-semibold text-ink-2 hover:text-ink">
        <Icon name="back" /> All deals
      </Link>
      <div className="space-y-1.5">
        <h1 className="text-2xl font-bold tracking-tight">New deal</h1>
        <p className="text-sm text-ink-2">The full budget is locked when you create the deal. You pay it out one milestone at a time.</p>
      </div>
      <NewDealForm />
    </div>
  );
}
