"use client";

import { Fragment, useEffect, useRef, useState, type ReactNode } from "react";
import { Check, Clipboard, RotateCcw, Sparkles } from "lucide-react";
import { askAssistant } from "@/app/actions/assistant";

type Turn = { role: "user" | "model"; text: string };

const SUGGESTIONS = [
  "How many leave requests have I made?",
  "Show my attendance for the last 30 days",
  "Headcount by department",
  "Which jobs are open?",
];

function AssistantReply({ text }: { text: string }) {
  const blocks = text.split(/\n{2,}/).map((block) => block.trim()).filter(Boolean);

  function renderInline(value: string): ReactNode[] {
    return value
      .split(/(\*\*[^*\n]+?\*\*|\*[^*\n]+?\*|`[^`\n]+?`)/g)
      .map((part, index) => {
        if (part.startsWith("**") && part.endsWith("**")) {
          return <strong key={index}>{part.slice(2, -2)}</strong>;
        }
        if (part.startsWith("*") && part.endsWith("*")) {
          return <em key={index}>{part.slice(1, -1)}</em>;
        }
        if (part.startsWith("`") && part.endsWith("`")) {
          return <code key={index}>{part.slice(1, -1)}</code>;
        }
        return <Fragment key={index}>{part}</Fragment>;
      });
  }

  return (
    <div className="chat-reply">
      {blocks.map((block, index) => {
        const lines = block.split("\n").map((line) => line.trim()).filter(Boolean);
        const content: ReactNode[] = [];
        let lineIndex = 0;

        while (lineIndex < lines.length) {
          if (/^[-*]\s+/.test(lines[lineIndex])) {
            const items: string[] = [];
            while (lineIndex < lines.length && /^[-*]\s+/.test(lines[lineIndex])) {
              items.push(lines[lineIndex].replace(/^[-*]\s+/, ""));
              lineIndex++;
            }
            content.push(
              <ul key={`${index}-list-${lineIndex}`}>
                {items.map((item, itemIndex) => <li key={itemIndex}>{renderInline(item)}</li>)}
              </ul>,
            );
            continue;
          }

          const paragraph: string[] = [];
          while (lineIndex < lines.length && !/^[-*]\s+/.test(lines[lineIndex])) {
            paragraph.push(lines[lineIndex]);
            lineIndex++;
          }
          content.push(
            <p key={`${index}-paragraph-${lineIndex}`}>
              {paragraph.map((line, paragraphIndex) => (
                <Fragment key={paragraphIndex}>
                  {paragraphIndex > 0 ? <br /> : null}
                  {renderInline(line)}
                </Fragment>
              ))}
            </p>,
          );
        }

        return <Fragment key={index}>{content}</Fragment>;
      })}
    </div>
  );
}

function CopyReplyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  const [failed, setFailed] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setFailed(false);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setFailed(true);
    }
  }

  return (
    <button className="chat-copy" type="button" onClick={() => void copy()} aria-label={failed ? "Copy failed" : "Copy answer"}>
      {copied ? <Check size={14} aria-hidden /> : <Clipboard size={14} aria-hidden />}
      <span>{failed ? "Copy failed" : copied ? "Copied" : "Copy"}</span>
    </button>
  );
}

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
      <header className="chat-header">
        <div className="chat-avatar" aria-hidden><Sparkles size={18} /></div>
        <div>
          <strong>HR assistant</strong>
          <span>Secure answers from your permitted HR data</span>
        </div>
        {turns.length > 0 ? (
          <button className="chat-clear" type="button" onClick={() => { setTurns([]); setError(null); }} title="Start a new conversation">
            <RotateCcw size={14} aria-hidden />
            New chat
          </button>
        ) : null}
      </header>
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
            <div className="chat-bubble">
              {turn.role === "model" ? <AssistantReply text={turn.text} /> : turn.text}
              {turn.role === "model" ? <CopyReplyButton text={turn.text} /> : null}
            </div>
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