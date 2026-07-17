import { AppShell } from "@/components/app-shell";
import { fetchJobs, fetchResults } from "@/lib/api";

export default async function CandidateDetailsPage({
  params,
}: {
  params: { id: string };
}) {
  const jobs = await fetchJobs().catch(() => []);
  const latestJob = jobs[0];
  const results = latestJob
    ? await fetchResults(latestJob.id).catch(() => [])
    : [];
  const candidate = results.find(
    (item) => item.resume_id === Number(params.id),
  );

  return (
    <AppShell>
      <section className="glass-panel rounded-[2rem] p-6 sm:p-8">
        <p className="text-sm text-slate-400">Candidate details</p>
        <h2 className="mt-2 font-display text-3xl font-semibold text-white">
          Candidate #{params.id}
        </h2>
        <p className="mt-4 text-slate-300">
          {candidate
            ? candidate.summary
            : "This page will surface the Gemini summary, matching skills, gaps, and score breakdown."}
        </p>
        {candidate ? (
          <div className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-3xl border border-white/10 bg-white/5 p-4">
              <p className="text-sm text-slate-400">Overall score</p>
              <p className="mt-2 text-2xl font-semibold text-white">
                {candidate.overall_score.toFixed(1)}
              </p>
            </div>
            <div className="rounded-3xl border border-white/10 bg-white/5 p-4">
              <p className="text-sm text-slate-400">Recommendation</p>
              <p className="mt-2 text-2xl font-semibold text-white">
                {candidate.recommendation}
              </p>
            </div>
            <div className="rounded-3xl border border-white/10 bg-white/5 p-4">
              <p className="text-sm text-slate-400">Experience</p>
              <p className="mt-2 text-2xl font-semibold text-white">
                {candidate.experience_score.toFixed(1)}
              </p>
            </div>
            <div className="rounded-3xl border border-white/10 bg-white/5 p-4">
              <p className="text-sm text-slate-400">Skills</p>
              <p className="mt-2 text-2xl font-semibold text-white">
                {candidate.skills_score.toFixed(1)}
              </p>
            </div>
          </div>
        ) : null}
      </section>
    </AppShell>
  );
}
