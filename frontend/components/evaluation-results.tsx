import Link from "next/link";

import type { Evaluation } from "@/lib/types";

export function EvaluationResults({
  jobId,
  results,
}: {
  jobId: number;
  results: Evaluation[];
}) {
  if (results.length === 0) {
    return (
      <div className="glass-panel rounded-[2rem] p-6 text-slate-300">
        No evaluations yet. Trigger evaluation for this job after uploading
        resumes.
      </div>
    );
  }

  return (
    <div className="grid gap-4">
      {results.map((result) => (
        <article
          key={result.id}
          className="glass-panel rounded-[2rem] p-6 transition hover:border-accent-100"
        >
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-3">
                <h3 className="font-display text-2xl font-semibold text-white">
                  Resume #{result.resume_id}
                </h3>
                <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs uppercase tracking-[0.25em] text-slate-300">
                  {result.recommendation}
                </span>
              </div>
              <p className="mt-3 max-w-3xl text-sm leading-6 text-slate-300">
                {result.summary}
              </p>
            </div>

            <div className="grid min-w-56 grid-cols-3 gap-3 text-center text-sm text-slate-300">
              <div className="rounded-2xl border border-white/10 bg-white/5 p-3">
                <p className="text-xs text-slate-400">Overall</p>
                <p className="mt-1 text-lg font-semibold text-white">
                  {result.overall_score.toFixed(1)}
                </p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-white/5 p-3">
                <p className="text-xs text-slate-400">Gemini</p>
                <p className="mt-1 text-lg font-semibold text-white">
                  {result.gemini_score.toFixed(1)}
                </p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-white/5 p-3">
                <p className="text-xs text-slate-400">Cosine</p>
                <p className="mt-1 text-lg font-semibold text-white">
                  {(result.cosine_similarity * 100).toFixed(1)}%
                </p>
              </div>
            </div>
          </div>

          <div className="mt-5 grid gap-4 md:grid-cols-2">
            <div>
              <p className="text-sm text-slate-400">Matching skills</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {result.matching_skills.map((skill) => (
                  <span
                    key={skill}
                    className="rounded-full bg-accent-500/10 px-3 py-1 text-sm text-accent-100"
                  >
                    {skill}
                  </span>
                ))}
              </div>
            </div>
            <div>
              <p className="text-sm text-slate-400">Missing skills</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {result.missing_skills.map((skill) => (
                  <span
                    key={skill}
                    className="rounded-full bg-rose-500/10 px-3 py-1 text-sm text-rose-200"
                  >
                    {skill}
                  </span>
                ))}
              </div>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap gap-4 text-sm text-slate-300">
            <span>Experience: {result.experience_score.toFixed(1)}</span>
            <span>Education: {result.education_score.toFixed(1)}</span>
            <span>Skills: {result.skills_score.toFixed(1)}</span>
            <span>
              <Link
                href={`/candidates/${result.resume_id}`}
                className="text-accent-100 underline-offset-4 hover:underline"
              >
                Open candidate
              </Link>
            </span>
          </div>
        </article>
      ))}
      <p className="text-xs text-slate-500">Job #{jobId}</p>
    </div>
  );
}
