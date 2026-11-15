"use client";

import { useRef, useState } from "react";
import { askAssistant } from "@/app/actions/assistant";

type Turn = { role: "user" | "model"; text: string };

export function AssistantChat() {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [input, setInput] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bottom = useRef<HTMLDivElement>(null);

  async function send() {
    const message = input.trim();
    if (!message || pending) return;
    setInput("");
    setError(null);
    setPending(true);
    const history = turns.slice(-10);
    setTurns((t) => [...t, { role: "user", text: message }]);
    const result = await askAssistant({ message, history });
    setPending(false);
    if (result.ok) setTurns((t) => [...t, { role: "model", text: result.reply }]);
    else setError(result.message);
    setTimeout(() => bottom.current?.scrollIntoView({ behavior: "smooth" }), 50);
  }

  return (
    <section className="panel" aria-label="HR assistant">
      <div style={{ minHeight: 240, maxHeight: 480, overflowY: "auto", display: "grid", gap: 12, alignContent: "start" }}>
        {turns.length === 0 ? (
          <p className="page-subtitle">
            Try: &quot;How many leave requests have I made?&quot; or &quot;Headcount by department&quot;.
          </p>
        ) : null}
        {turns.map((turn, i) => (
          <div key={i} style={{ justifySelf: turn.role === "user" ? "end" : "start", maxWidth: "85%" }}>
            <strong>{turn.role === "user" ? "You" : "Assistant"}</strong>
            <p style={{ whiteSpace: "pre-wrap", margin: 0 }}>{turn.text}</p>
          </div>
        ))}
        {pending ? <p role="status">Thinking...</p> : null}
        <div ref={bottom} />
      </div>
      {error ? <p className="form-error" role="alert">{error}</p> : null}
      <form
        style={{ display: "flex", gap: 8, marginTop: 12 }}
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
      >
        <input
          className="ds-input"
          style={{ flex: 1 }}
          value={input}
          maxLength={500}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask about leave, attendance, jobs, candidates..."
          aria-label="Your question"
        />
        <button className="primary-button" type="submit" disabled={pending || !input.trim()}>
          Send
        </button>
      </form>
    </section>
  );
}