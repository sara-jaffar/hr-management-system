import Link from "next/link";
import type { JobSummary } from "@/lib/recruitment-queries";

export function JobCard({ job }: { job: JobSummary }) {
  const shown = job.requiredSkills.slice(0, 5);
  const extra = job.requiredSkills.length - shown.length;

  return (
    <Link className="job-card" href={`/recruitment/${job.id}`}>
      <div>
        <h3>
          {job.title} {job.status === "CLOSED" ? <span className="chip chip-soft">Closed</span> : null}
        </h3>
        <small>{job.minYears > 0 ? `${job.minYears}+ years experience` : "Any experience level"}</small>
      </div>
      <div className="chip-row">
        {shown.map((skill) => (
          <span className="chip" key={skill}>{skill}</span>
        ))}
        {extra > 0 ? <span className="chip">+{extra}</span> : null}
      </div>
      <div className="job-card-meta">
        <span>{job.candidateCount} candidate{job.candidateCount === 1 ? "" : "s"}</span>
        <span>{job.topScore !== null ? `Top match ${job.topScore}%` : "No matches yet"}</span>
      </div>
    </Link>
  );
}