import { notFound } from "next/navigation";

import { AppShell } from "@/components/app-shell";
import { EvaluationResults } from "@/components/evaluation-results";
import { evaluateJob, fetchJob, fetchResults } from "@/lib/api";

export default async function JobResultsPage({
  params,
}: {
  params: { id: string };
}) {
  const jobId = Number(params.id);

  if (Number.isNaN(jobId)) {
    notFound();
  }

  const [job, results] = await Promise.all([
    fetchJob(jobId),
    fetchResults(jobId),
  ]);

  return (
    <AppShell>
      <section className="space-y-6">
        <div className="glass-panel rounded-[2rem] p-6 sm:p-8">
          <p className="text-sm text-slate-400">Candidate ranking</p>
          <h2 className="mt-2 font-display text-3xl font-semibold text-white">
            {job.title}
          </h2>
          <p className="mt-4 max-w-3xl text-slate-300">
            Evaluate uploaded resumes for this job, shortlist the strongest
            matches, and compare cosine similarity with Gemini reasoning.
          </p>
          <form
            action={async () => {
              "use server";
              await evaluateJob(jobId);
            }}
            className="mt-6"
          >
            <button
              type="submit"
              className="rounded-full bg-accent-500 px-6 py-3 font-semibold text-white transition hover:bg-accent-600"
            >
              Run evaluation
            </button>
          </form>
        </div>

        <EvaluationResults jobId={jobId} results={results} />
      </section>
    </AppShell>
  );
}
