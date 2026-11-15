"use client";

import { useEffect, useRef, useState } from "react";
import { askAssistant } from "@/app/actions/assistant";

type Turn = { role: "user" | "model"; text: string };

const SUGGESTIONS = [
  "How many leave requests have I made?",
  "Show my attendance for the last 30 days",
  "Headcount by department",
  "Which jobs are open?",
];

export function AssistantChat() {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [input, setInput] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const log = useRef<HTMLDivElement>(null);

  // Scroll only the chat window, never the whole page.
  useEffect(() => {
    const el = log.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [turns, pending]);

  async function send(text?: string) {
    const message = (text ?? input).trim();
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
  }

  return (
    <section className="panel chat-panel" aria-label="HR assistant">
      <div className="chat-log" ref={log} aria-live="polite">
        {turns.length === 0 ? (
          <div className="chat-empty">
            <strong>How can I help?</strong>
            <p>Ask about your leave, attendance, open jobs or candidates. I only see what your role allows.</p>
          </div>
        ) : null}

        {turns.map((turn, i) => (
          <div key={i} className={`chat-msg ${turn.role === "user" ? "is-user" : "is-model"}`}>
            <span className="chat-who">{turn.role === "user" ? "You" : "Assistant"}</span>
            <div className="chat-bubble">{turn.text}</div>
          </div>
        ))}

        {pending ? (
          <div className="chat-msg is-model" role="status" aria-label="Assistant is thinking">
            <span className="chat-who">Assistant</span>
            <div className="chat-bubble chat-typing" aria-hidden>
              <span /><span /><span />
            </div>
          </div>
        ) : null}
      </div>

      <div className="chat-footer">
        {turns.length === 0 ? (
          <div className="search-suggestions">
            {SUGGESTIONS.map((suggestion) => (
              <button key={suggestion} className="filter-chip" type="button" disabled={pending} onClick={() => void send(suggestion)}>
                {suggestion}
              </button>
            ))}
          </div>
        ) : null}
        {error ? <p className="chat-error" role="alert">{error}</p> : null}
        <form
          className="chat-form"
          onSubmit={(e) => {
            e.preventDefault();
            void send();
          }}
        >
          <input
            className="ds-input"
            value={input}
            maxLength={500}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask a question..."
            aria-label="Your question"
          />
          <button className="primary-button" type="submit" disabled={pending || !input.trim()}>
            Send
          </button>
        </form>
        <p className="chat-note">Questions are recorded in the audit log. Answers come only from tool results.</p>
      </div>
    </section>
  );
}