"use client";

import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { analyzeProfileCv, saveMyProfile, type MyProfile } from "@/app/actions/profile";
import { SkillInput } from "@/components/skill-input";
import { KIND_VALUES } from "@/lib/cv-schema";
import { profileCompletion } from "@/lib/profile";
import type { ExperienceEntry, ProfileValues } from "@/lib/profile-schemas";

type Analysis = Awaited<ReturnType<typeof analyzeProfileCv>>;
type Saved = Awaited<ReturnType<typeof saveMyProfile>>;
type Message = { type: "ok" | "error"; text: string };

const MAX_BYTES = 5 * 1024 * 1024;
const MAX_EXPERIENCE = 20;

const KIND_LABELS: Record<ExperienceEntry["kind"], string> = {
  job: "Job",
  internship: "Internship",
  freelance: "Freelance",
  other: "Other",
};

const EMPTY_ENTRY: ExperienceEntry = { title: null, company: null, kind: "job", start: null, end: null, summary: null };

const toLines = (items: string[]) => items.join("\n");
const fromLines = (text: string) => text.split("\n");
const clean = (items: string[]) => items.map((item) => item.trim()).filter(Boolean);

function pick<T>(current: T[], draft: T[]): T[] {
  return draft.length > 0 ? draft : current;
}

// A CV that lacks a field never erases something the user already has.
function mergeDraft(current: ProfileValues, draft: ProfileValues): ProfileValues {
  const text = (a: string, b: string) => (b.trim() ? b : a);
  return {
    jobTitle: text(current.jobTitle, draft.jobTitle),
    phone: text(current.phone, draft.phone),
    location: text(current.location, draft.location),
    summary: text(current.summary, draft.summary),
    links: pick(current.links, draft.links),
    skills: pick(current.skills, draft.skills),
    education: pick(current.education, draft.education),
    languages: pick(current.languages, draft.languages),
    certifications: pick(current.certifications, draft.certifications),
    experience: pick(current.experience, draft.experience),
    totalExperienceYears:
      draft.totalExperienceYears > 0 ? draft.totalExperienceYears : current.totalExperienceYears,
  };
}

export function ProfileEditor({
  initial,
  landingPath,
  onSaved,
  onCancel,
}: {
  initial: MyProfile;
  landingPath: string;
  onSaved: (saved: { values: ProfileValues; cvFileName: string | null }) => void;
  onCancel?: () => void;
}) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [values, setValues] = useState<ProfileValues>(initial.values);
  const [previous, setPrevious] = useState<ProfileValues | null>(null);
  const [version, setVersion] = useState(0); // remounts the chip inputs when values are replaced
  const [cvName, setCvName] = useState(initial.cvFileName);
  const [completed, setCompleted] = useState(initial.completedAt !== null);
  const [analyzing, setAnalyzing] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [reviewing, setReviewing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<Message | null>(null);

  const completion = profileCompletion(values);

  function set<K extends keyof ProfileValues>(key: K, value: ProfileValues[K]) {
    setValues((current) => ({ ...current, [key]: value }));
  }

  function setEntry(index: number, patch: Partial<ExperienceEntry>) {
    set(
      "experience",
      values.experience.map((entry, i) => (i === index ? { ...entry, ...patch } : entry)),
    );
  }

  async function handleFile(files: FileList | null) {
    const file = files?.[0];
    if (!file || analyzing) return;
    setUploadError(null);
    setMessage(null);

    if (file.type !== "application/pdf" || file.size > MAX_BYTES) {
      setUploadError("Only PDF files under 5MB are accepted.");
      return;
    }

    setAnalyzing(true);
    const formData = new FormData();
    formData.append("cv", file);

    let result: Analysis;
    try {
      result = await analyzeProfileCv(formData);
    } catch {
      result = { ok: false, message: "Upload failed. Check your connection." };
    }
    setAnalyzing(false);
    if (inputRef.current) inputRef.current.value = "";

    if (!result.ok) {
      setUploadError(result.message);
      return;
    }
    setPrevious(values);
    setValues(mergeDraft(values, result.data.draft));
    setVersion((v) => v + 1);
    setCvName(result.data.fileName);
    setReviewing(true);
  }

  function undoCv() {
    if (!previous) return;
    setValues(previous);
    setVersion((v) => v + 1);
    setPrevious(null);
    setReviewing(false);
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    if (saving || analyzing) return;
    setSaving(true);
    setMessage(null);

    const payload: ProfileValues = {
      ...values,
      jobTitle: values.jobTitle.trim(),
      links: clean(values.links),
      skills: clean(values.skills),
      education: clean(values.education),
      languages: clean(values.languages),
      certifications: clean(values.certifications),
      experience: values.experience.filter((entry) => entry.title || entry.company || entry.summary),
      totalExperienceYears: Number.isFinite(values.totalExperienceYears) ? values.totalExperienceYears : 0,
    };

    let result: Saved;
    try {
      result = await saveMyProfile(payload);
    } catch {
      result = { ok: false, message: "Could not save. Check your connection." };
    }
    setSaving(false);

    if (!result.ok) {
      setMessage({ type: "error", text: result.message });
      return;
    }

    setValues(payload);
    setPrevious(null);
    setReviewing(false);
    router.refresh();

    if (result.data.complete && !completed) {
      setCompleted(true);
      setMessage({ type: "ok", text: "Profile complete. Taking you to your workspace..." });
      router.push(landingPath);
      return;
    }
    onSaved({ values: payload, cvFileName: cvName });
  }

  return (
    <>
      <section className="panel cv-upload-panel" aria-labelledby="cv-heading">
        <h2 id="cv-heading" className="sr-only">Upload your CV</h2>
        <label
          className={`cv-upload${analyzing ? " is-busy" : ""}${dragging ? " is-dragging" : ""}`}
          onDragOver={(e) => {
            e.preventDefault();
            if (!analyzing) setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            void handleFile(e.dataTransfer.files);
          }}
        >
          <input
            ref={inputRef}
            type="file"
            accept="application/pdf"
            disabled={analyzing}
            onChange={(e) => void handleFile(e.target.files)}
          />
          <strong>{analyzing ? "Reading your CV..." : cvName ? "Upload a new CV" : "Choose your CV or drop it here"}</strong>
          <span>
            {analyzing
              ? "This usually takes about 10 seconds."
              : "PDF only, up to 5MB. We fill in the form below. Nothing is saved until you press Save."}
          </span>
        </label>
        {cvName && !analyzing ? <p className="upload-hint">Current CV: {cvName}</p> : null}
        {uploadError ? <p className="dpt-error" role="alert">{uploadError}</p> : null}
        <p className="sr-only" role="status" aria-live="polite">{analyzing ? "Reading your CV" : ""}</p>
      </section>

      <form className="panel job-form profile-form" onSubmit={save} noValidate>
        {reviewing ? (
          <div className="profile-notice" role="status">
            <span>We filled in the form from your CV. Please check every field, then save.</span>
            <button className="secondary-button" type="button" onClick={undoCv}>Undo</button>
          </div>
        ) : null}

        <div className="profile-completion">
          <div className="upload-progress">
            <progress max={100} value={completion.percent} aria-label="Profile completion" />
            <span>{completion.percent}% complete</span>
          </div>
          {completion.complete ? (
            <p className="auth-success">All required details are filled in.</p>
          ) : (
            <p className="field-hint">Still needed: {completion.missing.join(", ")}.</p>
          )}
        </div>

        <div className="profile-section">
          <h3>Basics</h3>
          <div className="employee-form-grid">
            <label className="form-field">
              <span>Job title <b>*</b></span>
              <input
                value={values.jobTitle}
                maxLength={120}
                placeholder="e.g. Frontend Developer"
                onChange={(e) => set("jobTitle", e.target.value)}
              />
            </label>
            <label className="form-field">
              <span>Phone <b>*</b></span>
              <input
                value={values.phone}
                maxLength={40}
                inputMode="tel"
                placeholder="+973 ..."
                onChange={(e) => set("phone", e.target.value)}
              />
            </label>
            <label className="form-field">
              <span>Location</span>
              <input
                value={values.location}
                maxLength={120}
                placeholder="City, country"
                onChange={(e) => set("location", e.target.value)}
              />
            </label>
            <label className="form-field">
              <span>Years of experience</span>
              <input
                type="number"
                min={0}
                max={60}
                step={0.5}
                value={values.totalExperienceYears}
                onChange={(e) => set("totalExperienceYears", e.target.valueAsNumber || 0)}
              />
            </label>
          </div>
          <label className="form-field">
            <span>About you</span>
            <textarea
              value={values.summary}
              maxLength={1000}
              placeholder="A short summary of your skills and experience."
              onChange={(e) => set("summary", e.target.value)}
            />
          </label>
        </div>

        <div className="profile-section">
          <h3>Skills and languages</h3>
          <SkillInput
            key={`skills-${version}`}
            name="skills"
            label="Skills *"
            placeholder="e.g. React, SQL, Project management"
            initial={values.skills}
            maxItems={60}
            maxLength={80}
            onChange={(items) => set("skills", items)}
          />
          <SkillInput
            key={`languages-${version}`}
            name="languages"
            label="Languages"
            placeholder="e.g. Arabic (native), English (fluent)"
            initial={values.languages}
            maxItems={10}
            maxLength={60}
            hint="Type a language and press Enter."
            onChange={(items) => set("languages", items)}
          />
        </div>

        <div className="profile-section">
          <h3>Experience</h3>
          {values.experience.length === 0 ? (
            <p className="field-hint">No experience added yet. Upload your CV or add an entry.</p>
          ) : null}
          {values.experience.map((entry, index) => (
            <div className="experience-card" key={`${version}-${index}`}>
              <div className="experience-card-head">
                <strong>Entry {index + 1}</strong>
                <button
                  className="table-action-danger"
                  type="button"
                  onClick={() => set("experience", values.experience.filter((_, i) => i !== index))}
                >
                  Remove
                </button>
              </div>
              <div className="employee-form-grid">
                <label className="form-field">
                  <span>Role</span>
                  <input value={entry.title ?? ""} maxLength={120} onChange={(e) => setEntry(index, { title: e.target.value || null })} />
                </label>
                <label className="form-field">
                  <span>Company</span>
                  <input value={entry.company ?? ""} maxLength={120} onChange={(e) => setEntry(index, { company: e.target.value || null })} />
                </label>
                <label className="form-field">
                  <span>Type</span>
                  <select value={entry.kind} onChange={(e) => setEntry(index, { kind: e.target.value as ExperienceEntry["kind"] })}>
                    {KIND_VALUES.map((kind) => (
                      <option key={kind} value={kind}>{KIND_LABELS[kind]}</option>
                    ))}
                  </select>
                </label>
                <div className="profile-date-pair">
                  <label className="form-field">
                    <span>Start</span>
                    <input value={entry.start ?? ""} maxLength={20} placeholder="YYYY-MM" onChange={(e) => setEntry(index, { start: e.target.value || null })} />
                  </label>
                  <label className="form-field">
                    <span>End</span>
                    <input value={entry.end ?? ""} maxLength={20} placeholder="YYYY-MM or present" onChange={(e) => setEntry(index, { end: e.target.value || null })} />
                  </label>
                </div>
              </div>
              <label className="form-field">
                <span>What you did</span>
                <textarea value={entry.summary ?? ""} maxLength={300} onChange={(e) => setEntry(index, { summary: e.target.value || null })} />
              </label>
            </div>
          ))}
          <div>
            <button
              className="secondary-button"
              type="button"
              disabled={values.experience.length >= MAX_EXPERIENCE}
              onClick={() => set("experience", [...values.experience, { ...EMPTY_ENTRY }])}
            >
              Add experience
            </button>
          </div>
        </div>

        <div className="profile-section">
          <h3>Education, certifications and links</h3>
          <label className="form-field">
            <span>Education <small>one per line</small></span>
            <textarea value={toLines(values.education)} onChange={(e) => set("education", fromLines(e.target.value))} />
          </label>
          <label className="form-field">
            <span>Certifications <small>one per line</small></span>
            <textarea value={toLines(values.certifications)} onChange={(e) => set("certifications", fromLines(e.target.value))} />
          </label>
          <label className="form-field">
            <span>Links <small>one per line, starting with https://</small></span>
            <textarea value={toLines(values.links)} onChange={(e) => set("links", fromLines(e.target.value))} />
          </label>
        </div>

        {message ? (
          <p className={message.type === "error" ? "dpt-error" : "auth-success"} role={message.type === "error" ? "alert" : "status"}>
            {message.text}
          </p>
        ) : null}

        <div className="job-form-actions">
          {onCancel ? (
            <button className="secondary-button" type="button" onClick={onCancel} disabled={saving || analyzing}>
              Cancel
            </button>
          ) : null}
          <button className="primary-button" type="submit" disabled={saving || analyzing}>
            {saving ? "Saving..." : "Save profile"}
          </button>
        </div>
      </form>
    </>
  );
}