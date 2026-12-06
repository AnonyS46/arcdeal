import { appChain } from "@/config/chains";
import { Icon } from "./Icon";

export function NotDeployed() {
  return (
    <div className="flex gap-3 rounded-md border border-vermilion/40 bg-sheet p-5">
      <Icon name="alert" className="mt-0.5 h-5 w-5 text-vermilion" />
      <div>
        <p className="font-semibold text-ink">ArcDeal is not set up on {appChain.name} yet.</p>
        <p className="mt-1 text-sm text-ink-2">
          Run the deploy script in <code className="figures">contracts/</code> for chain {appChain.id}. It writes the address to{" "}
          <code className="figures">web/src/config/deployments.json</code>. Then restart the web app.
        </p>
      </div>
    </div>
  );
}
