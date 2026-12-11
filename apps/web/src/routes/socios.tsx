import { createFileRoute } from "@tanstack/react-router";
import { useSearchParam } from "../navigation/search.js";
import { TreasuryPanel } from "../treasury/TreasuryPanel.js";

export const Route = createFileRoute("/socios")({
  component: SociosPage,
});

function SociosPage() {
  const nuevo = useSearchParam("nuevo");
  return (
    <div>
      <TreasuryPanel
        focus="withdrawal"
        layout="drawers"
        initialDrawer={nuevo === "retiro" ? "withdrawal" : null}
      />
    </div>
  );
}
