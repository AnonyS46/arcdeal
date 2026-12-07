import { NotFoundBody } from "@/components/NotFoundBody";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-md space-y-4 py-16 text-center">
      <p className="figures text-sm text-ink-3">404</p>
      <NotFoundBody />
    </div>
  );
}
