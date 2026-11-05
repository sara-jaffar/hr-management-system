import { PROCESS_STEPS, type ProcessState } from "@/lib/recruitment-process";

export function ProcessSteps({ state }: { state: ProcessState }) {
  return (
    <ol className="ps no-print" aria-label="Hiring progress">
      {PROCESS_STEPS.map((label, i) => {
        const status =
          state.done || i < state.active
            ? "done"
            : i === state.active
              ? state.tone === "declined"
                ? "declined"
                : "current"
              : "todo";
        return (
          <li
            key={label}
            className={`ps-step is-${status}`}
            aria-current={status === "current" || status === "declined" ? "step" : undefined}
          >
            <span className="ps-dot" aria-hidden="true">
              {status === "done" ? "✓" : status === "declined" ? "!" : i + 1}
            </span>
            <span className="ps-label">{label}</span>
          </li>
        );
      })}
    </ol>
  );
}