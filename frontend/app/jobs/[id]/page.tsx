import Link from "next/link";
import { notFound } from "next/navigation";

import { AppShell } from "@/components/app-shell";
import { DeleteJobButton } from "@/components/delete-job-button";
import { fetchJob, fetchResults } from "@/lib/api";

export default async function JobDetailsPage({
  params,
}: {
  params: { id: string };
}) {
  const jobId = Number(params.id);

  if (Number.isNaN(jobId)) {
    notFound();
  }

  const job = await fetchJob(jobId).catch(() => null);
  const results = await fetchResults(jobId).catch(() => []);

  if (!job) {
    notFound();
  }

  return (
    <AppShell>
      <section className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="glass-panel rounded-[2rem] p-6 sm:p-8">
          <p className="text-sm text-slate-400">Job details</p>
          <h2 className="mt-2 font-display text-3xl font-semibold text-white">
            {job.title}
          </h2>
          <p className="mt-4 max-w-3xl text-slate-300">{job.description}</p>
          <div className="mt-6 flex flex-wrap gap-3 text-sm text-slate-300">
            <span className="rounded-full border border-white/10 bg-white/5 px-4 py-2">
              Job ID #{job.id}
            </span>
            <span className="rounded-full border border-white/10 bg-white/5 px-4 py-2">
              Results: {results.length}
            </span>
            <span className="rounded-full border border-white/10 bg-white/5 px-4 py-2">
              Created:{" "}
              {job.created_at
                ? new Date(job.created_at).toLocaleDateString()
                : "n/a"}
            </span>
          </div>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              href={`/jobs/${params.id}/upload`}
              className="rounded-full bg-accent-500 px-5 py-3 font-semibold text-white transition hover:bg-accent-600"
            >
              Upload resumes
            </Link>
            <Link
              href={`/jobs/${params.id}/results`}
              className="rounded-full border border-white/15 bg-white/5 px-5 py-3 font-semibold text-white transition hover:bg-white/10"
            >
              View ranking
            </Link>
            <Link
              href={`/jobs/${params.id}/edit`}
              className="rounded-full border border-white/15 bg-white/5 px-5 py-3 font-semibold text-white transition hover:bg-white/10"
            >
              Edit job
            </Link>
            <DeleteJobButton jobId={job.id} />
          </div>
          <div className="mt-8 grid gap-4 md:grid-cols-3">
            <div className="rounded-3xl border border-white/10 bg-white/5 p-4">
              <p className="text-sm text-slate-400">Parsed text</p>
              <p className="mt-2 text-sm text-slate-200">
                {job.parsed_text
                  ? job.parsed_text.slice(0, 140)
                  : "Pending extraction"}
              </p>
            </div>
            <div className="rounded-3xl border border-white/10 bg-white/5 p-4">
              <p className="text-sm text-slate-400">Embedding</p>
              <p className="mt-2 text-sm text-slate-200">
                {job.embedding
                  ? `${job.embedding.length} dimensions`
                  : "Pending generation"}
              </p>
            </div>
            <div className="rounded-3xl border border-white/10 bg-white/5 p-4">
              <p className="text-sm text-slate-400">Evaluation status</p>
              <p className="mt-2 text-sm text-slate-200">
                {results.length > 0 ? "Completed" : "Awaiting evaluation"}
              </p>
            </div>
          </div>
        </div>

        <aside className="glass-panel rounded-[2rem] p-6 sm:p-8">
          <h3 className="font-display text-2xl font-semibold text-white">
            Evaluation flow
          </h3>
          <ol className="mt-5 space-y-3 text-sm text-slate-300">
            <li>1. Upload PDFs.</li>
            <li>2. API stores metadata.</li>
            <li>3. AI service extracts text and embeddings.</li>
            <li>4. Top K resumes go to Gemini.</li>
            <li>5. Results return to the dashboard.</li>
          </ol>
        </aside>
      </section>
    </AppShell>
  );
}
