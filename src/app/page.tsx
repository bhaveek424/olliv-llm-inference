export default function Home() {
  return (
    <main className="app-shell">
      <header className="topbar">
        <div className="brand">
          <h1>LLM Inference Logging</h1>
          <p>Chat, ingestion, and observability workspace</p>
        </div>
        <div className="status-pill">Bootstrap shell</div>
      </header>

      <section className="workspace" aria-label="Application workspace">
        <aside className="sidebar">
          <h2>Conversations</h2>
          <p>Conversation list will appear here after the chat slice lands.</p>
        </aside>

        <section className="main-panel">
          <div className="empty-state">
            <h2>Ready for the first Conversation slice</h2>
            <p>
              The app shell is running. Chat, telemetry ingestion, and dashboards
              will be added through the remaining tracer bullets.
            </p>
          </div>
        </section>
      </section>
    </main>
  );
}
