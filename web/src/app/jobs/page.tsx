import { JobsBoard } from "@/components/JobsBoard";

export default function JobsPage() {
  return (
    <div className="space-y-6">
      <div className="space-y-1.5">
        <h1 className="text-2xl font-bold tracking-tight">Find work</h1>
        <p className="max-w-prose text-sm text-ink-2">
          Every job here is already paid for: the client locked the full budget before posting. Send a proposal letter. If the
          client hires you, the deal starts and you are paid milestone by milestone.
        </p>
      </div>
      <JobsBoard />
    </div>
  );
}
