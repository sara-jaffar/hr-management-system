"use client";

import { useState } from "react";

type SkillInputProps = {
  name: string;
  label: string;
  placeholder?: string;
  initial?: string[];
  hint?: string;
  onChange?: (items: string[]) => void;
  maxItems?: number;
  maxLength?: number;
};

const SPLIT = /[,،;\n]/;

export function SkillInput({
  name,
  label,
  placeholder,
  initial = [],
  hint,
  onChange,
  maxItems = 30,
  maxLength = 60,
}: SkillInputProps) {
  const [skills, setSkills] = useState<string[]>(initial);
  const [draft, setDraft] = useState("");

  function commit(next: string[]) {
    setSkills(next);
    onChange?.(next);
  }

  function add(raw: string) {
    setDraft("");
    const parts = raw.split(SPLIT).map((s) => s.trim()).filter(Boolean);
    if (parts.length === 0) return;

    const next = [...skills];
    for (const part of parts) {
      if (!next.some((s) => s.toLowerCase() === part.toLowerCase())) next.push(part.slice(0, maxLength));
    }
    commit(next.slice(0, maxItems));
  }

  return (
    <div className="skill-field">
      <span className="skill-label">{label}</span>
      <div className="skill-box">
        {skills.map((skill) => (
          <span className="chip" key={skill}>
            {skill}
            <button
              type="button"
              aria-label={`Remove ${skill}`}
              onClick={() => commit(skills.filter((s) => s !== skill))}
            >
              ×
            </button>
          </span>
        ))}
        <input
          aria-label={label}
          value={draft}
          placeholder={skills.length === 0 ? placeholder : "Add another..."}
          onChange={(e) => {
            const value = e.target.value;
            if (SPLIT.test(value)) add(value);
            else setDraft(value);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              add(draft);
            } else if (e.key === "Backspace" && draft === "" && skills.length > 0) {
              commit(skills.slice(0, -1));
            }
          }}
          onBlur={() => add(draft)}
        />
      </div>
      <small>{hint ?? "Type a skill and press Enter or comma."}</small>
      <input type="hidden" name={name} value={skills.join(",")} />
    </div>
  );
}