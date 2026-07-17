import Link from "next/link";

import { AppShell } from "@/components/app-shell";
import { fetchJobs, fetchResults } from "@/lib/api";

export default async function CandidatesPage() {
  const jobs = await fetchJobs().catch(() => []);
  const latestJob = jobs[0];
  const candidates = latestJob
    ? await fetchResults(latestJob.id).catch(() => [])
    : [];

  return (
    <AppShell>
      <section className="glass-panel rounded-[2rem] p-6 sm:p-8">
        <div>
          <p className="text-sm text-slate-400">Candidates</p>
          <h2 className="font-display text-3xl font-semibold text-white">
            Shortlisted resumes
          </h2>
        </div>
        <div className="mt-6 grid gap-4">
          {candidates.length > 0 ? (
            candidates.map((candidate) => (
              <Link
                key={candidate.resume_id}
                href={`/candidates/${candidate.resume_id}`}
                className="rounded-3xl border border-white/10 bg-white/5 p-5 transition hover:border-accent-100 hover:bg-white/10"
              >
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h3 className="text-lg font-semibold text-white">
                      Resume #{candidate.resume_id}
                    </h3>
                    <p className="mt-1 text-sm text-slate-400">
                      Recommendation: {candidate.recommendation} · Matching
                      skills: {candidate.matching_skills.length}
                    </p>
                  </div>
                  <span className="rounded-full bg-sand-500/10 px-4 py-2 text-sm text-sand-100">
                    {candidate.overall_score.toFixed(1)}
                  </span>
                </div>
              </Link>
            ))
          ) : (
            <div className="rounded-3xl border border-dashed border-white/15 bg-white/5 p-6 text-slate-300">
              No evaluated candidates yet. Run evaluation from the latest job.
            </div>
          )}
        </div>
      </section>
    </AppShell>
  );
}
