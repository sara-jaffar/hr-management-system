"use client";

import { useState } from "react";

type SkillInputProps = {
  name: string;
  label: string;
  placeholder?: string;
  initial?: string[];
  hint?: string;
};

const SPLIT = /[,،;\n]/;

export function SkillInput({ name, label, placeholder, initial = [], hint }: SkillInputProps) {
  const [skills, setSkills] = useState<string[]>(initial);
  const [draft, setDraft] = useState("");

  function add(raw: string) {
    const parts = raw.split(SPLIT).map((s) => s.trim()).filter(Boolean);
    if (parts.length === 0) {
      setDraft("");
      return;
    }
    setSkills((prev) => {
      const next = [...prev];
      for (const part of parts) {
        if (!next.some((s) => s.toLowerCase() === part.toLowerCase())) next.push(part.slice(0, 60));
      }
      return next.slice(0, 30);
    });
    setDraft("");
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
              onClick={() => setSkills((prev) => prev.filter((s) => s !== skill))}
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
              setSkills((prev) => prev.slice(0, -1));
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