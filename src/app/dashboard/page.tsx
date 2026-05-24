import Link from "next/link";

import { DashboardWorkspace } from "@/components/dashboard-workspace";

export default function DashboardPage() {
  return (
    <main className="app-shell">
      <header className="topbar">
        <div className="brand">
          <h1>LLM Inference Logging</h1>
          <p>Operational telemetry from normalized Inference rows</p>
        </div>
        <div className="topbar-actions">
          <Link className="nav-link" href="/">
            Conversations
          </Link>
          <div className="status-pill">Observability</div>
        </div>
      </header>

      <DashboardWorkspace />
    </main>
  );
}
