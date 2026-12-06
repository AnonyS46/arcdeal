import Link from "next/link";
import { buttonBase, buttonStyles } from "@/components/ui";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-md space-y-4 py-16 text-center">
      <p className="figures text-sm text-ink-3">404</p>
      <h1 className="text-2xl font-bold tracking-tight">No page here</h1>
      <p className="text-sm text-ink-2">The link may be mistyped, or the deal number does not exist on this network.</p>
      <div className="flex flex-wrap justify-center gap-2 pt-2">
        <Link href="/" className={`${buttonBase} ${buttonStyles.primary}`}>
          Go to your deals
        </Link>
        <Link href="/jobs" className={`${buttonBase} ${buttonStyles.ghost}`}>
          Find work
        </Link>
      </div>
    </div>
  );
}
