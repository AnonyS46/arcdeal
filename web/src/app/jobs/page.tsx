import { JobsBoard } from "@/components/JobsBoard";
import { JobsHead } from "@/components/PageHeads";

export default function JobsPage() {
  return (
    <div className="space-y-6">
      <JobsHead />
      <JobsBoard />
    </div>
  );
}
