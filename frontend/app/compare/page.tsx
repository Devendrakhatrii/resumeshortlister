import { AppShell } from "@/components/app-shell";
import { fetchJobs, fetchResults } from "@/lib/api";

export default async function ComparePage() {
  const jobs = await fetchJobs().catch(() => []);
  const latestJob = jobs[0];
  const results = latestJob
    ? await fetchResults(latestJob.id).catch(() => [])
    : [];
  const comparison = results.slice(0, 2);

  return (
    <AppShell>
      <section className="glass-panel rounded-[2rem] p-6 sm:p-8">
        <p className="text-sm text-slate-400">Comparison</p>
        <h2 className="mt-2 font-display text-3xl font-semibold text-white">
          Candidate comparison
        </h2>
        <p className="mt-4 text-slate-300">
          {comparison.length > 1
            ? "Side-by-side comparison of the top two shortlisted candidates."
            : "Side-by-side comparison UI scaffold for strengths, weaknesses, and score breakdowns."}
        </p>
        {comparison.length > 1 ? (
          <div className="mt-8 grid gap-4 lg:grid-cols-2">
            {comparison.map((candidate) => (
              <div
                key={candidate.resume_id}
                className="rounded-3xl border border-white/10 bg-white/5 p-5"
              >
                <h3 className="text-lg font-semibold text-white">
                  Resume #{candidate.resume_id}
                </h3>
                <p className="mt-2 text-sm text-slate-300">
                  {candidate.summary}
                </p>
                <div className="mt-4 flex flex-wrap gap-2 text-xs text-slate-300">
                  <span className="rounded-full bg-white/5 px-3 py-1">
                    Overall {candidate.overall_score.toFixed(1)}
                  </span>
                  <span className="rounded-full bg-white/5 px-3 py-1">
                    Gemini {candidate.gemini_score.toFixed(1)}
                  </span>
                  <span className="rounded-full bg-white/5 px-3 py-1">
                    Cosine {(candidate.cosine_similarity * 100).toFixed(1)}%
                  </span>
                </div>
              </div>
            ))}
          </div>
        ) : null}
      </section>
    </AppShell>
  );
}
