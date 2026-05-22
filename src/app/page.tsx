import { ConversationWorkspace } from "@/components/conversation-workspace";

export default function Home() {
  return (
    <main className="app-shell">
      <header className="topbar">
        <div className="brand">
          <h1>LLM Inference Logging</h1>
          <p>Chat, ingestion, and observability workspace</p>
        </div>
        <div className="status-pill">Conversations</div>
      </header>

      <ConversationWorkspace />
    </main>
  );
}
