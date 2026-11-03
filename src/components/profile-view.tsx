import { FileText, Mail, MapPin, Pencil, Phone, Upload } from "lucide-react";
import { profileCompletion } from "@/lib/profile";
import type { ExperienceEntry, ProfileValues } from "@/lib/profile-schemas";

const KIND_LABELS: Record<ExperienceEntry["kind"], string> = {
  job: "Job",
  internship: "Internship",
  freelance: "Freelance",
  other: "Other",
};

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

function period(entry: ExperienceEntry): string | null {
  const show = (value: string | null) => (value ? (value.toLowerCase() === "present" ? "Present" : value) : null);
  const start = show(entry.start);
  const end = show(entry.end);
  if (!start && !end) return null;
  return `${start ?? "?"} – ${end ?? "?"}`;
}

type ProfileViewProps = {
  name: string;
  email: string;
  values: ProfileValues;
  cvFileName: string | null;
  onEdit?: () => void;
  cvUrl?: string | null;
  eyebrow?: string;
};

export function ProfileView({ name, email, values, cvFileName, onEdit, cvUrl, eyebrow = "MY PROFILE" }: ProfileViewProps) {
  const completion = profileCompletion(values);
  const safeLinks = values.links.filter((link) => /^https?:\/\//i.test(link));

  return (
    <>
      <section className="panel profile-hero" aria-label="Profile summary">
        <span className="profile-hero-avatar" aria-hidden="true">{initials(name)}</span>
        <div className="profile-hero-main">
          <p className="eyebrow">{eyebrow}</p>
          <h1>{name}</h1>
          <p className="profile-hero-title">{values.jobTitle || "No job title yet"}</p>
          <div className="profile-hero-meta">
            <span><Mail size={15} /> {email}</span>
            {values.phone ? <span><Phone size={15} /> {values.phone}</span> : null}
            {values.location ? <span><MapPin size={15} /> {values.location}</span> : null}
          </div>
        </div>
        {onEdit || cvUrl ? (
          <div className="profile-hero-actions">
            {onEdit ? (
              <>
                <button className="primary-button" type="button" onClick={onEdit}>
                  <Pencil size={15} /> Edit profile
                </button>
                <button className="secondary-button" type="button" onClick={onEdit}>
                  <Upload size={15} /> Upload new CV
                </button>
              </>
            ) : null}
            {cvUrl ? (
              <a className="secondary-button" href={cvUrl} target="_blank" rel="noopener noreferrer">
                <FileText size={15} /> View CV
              </a>
            ) : null}
          </div>
        ) : null}
        <div className="profile-hero-status">
          {completion.complete ? (
            <span className="status-pill status-active"><i />Profile complete</span>
          ) : (
            <>
              <span className="status-pill status-pending"><i />{completion.percent}% complete</span>
              <span className="field-hint">Still needed: {completion.missing.join(", ")}.</span>
            </>
          )}
          {cvFileName ? <span className="field-hint">Current CV: {cvFileName}</span> : null}
        </div>
      </section>

      {values.summary ? (
        <section className="panel profile-card">
          <h2>About</h2>
          <p>{values.summary}</p>
        </section>
      ) : null}

      <section className="panel profile-card">
        <h2>Skills</h2>
        {values.skills.length > 0 ? (
          <ul className="chip-row" aria-label="Skills">
            {values.skills.map((skill) => <li className="chip" key={skill}>{skill}</li>)}
          </ul>
        ) : (
          <p className="field-hint">No skills added yet.</p>
        )}
        <p className="field-hint">
          {values.totalExperienceYears > 0
            ? `${values.totalExperienceYears} years of experience`
            : "Years of experience not set"}
        </p>
      </section>

      <section className="panel profile-card">
        <h2>Experience</h2>
        {values.experience.length > 0 ? (
          <ul className="profile-timeline">
            {values.experience.map((entry, index) => (
              <li key={index}>
                <strong>{[entry.title, entry.company].filter(Boolean).join(" · ")}</strong>
                <small>{[KIND_LABELS[entry.kind], period(entry)].filter(Boolean).join(" · ")}</small>
                {entry.summary ? <p>{entry.summary}</p> : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className="field-hint">No experience added yet.</p>
        )}
      </section>

      <div className="profile-grid">
        <section className="panel profile-card">
          <h2>Education</h2>
          {values.education.length > 0 ? (
            <ul className="profile-list">{values.education.map((item) => <li key={item}>{item}</li>)}</ul>
          ) : (
            <p className="field-hint">Nothing added.</p>
          )}
        </section>
        <section className="panel profile-card">
          <h2>Certifications</h2>
          {values.certifications.length > 0 ? (
            <ul className="profile-list">{values.certifications.map((item) => <li key={item}>{item}</li>)}</ul>
          ) : (
            <p className="field-hint">Nothing added.</p>
          )}
        </section>
        <section className="panel profile-card">
          <h2>Languages</h2>
          {values.languages.length > 0 ? (
            <ul className="chip-row">
              {values.languages.map((item) => <li className="chip chip-soft" key={item}>{item}</li>)}
            </ul>
          ) : (
            <p className="field-hint">Nothing added.</p>
          )}
        </section>
        <section className="panel profile-card">
          <h2>Links</h2>
          {safeLinks.length > 0 ? (
            <ul className="profile-list">
              {safeLinks.map((link) => (
                <li key={link}>
                  <a className="text-link" href={link} target="_blank" rel="noopener noreferrer">{link}</a>
                </li>
              ))}
            </ul>
          ) : (
            <p className="field-hint">Nothing added.</p>
          )}
        </section>
      </div>
    </>
  );
}