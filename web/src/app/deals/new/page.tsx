import { NewDealForm } from "@/components/NewDealForm";
import { NewDealHead } from "@/components/PageHeads";

export default function NewDealPage() {
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <NewDealHead />
      <NewDealForm />
    </div>
  );
}
