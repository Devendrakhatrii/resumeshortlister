import Link from "next/link";

import { AppShell } from "@/components/app-shell";
import { fetchJobs } from "@/lib/api";

export default async function JobsPage() {
  const jobs = await fetchJobs().catch(() => []);

  return (
    <AppShell>
      <section className="glass-panel rounded-[2rem] p-6 sm:p-8">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-sm text-slate-400">Jobs</p>
            <h2 className="font-display text-3xl font-semibold text-white">
              Job descriptions
            </h2>
          </div>
          <Link
            href="/jobs/new"
            className="rounded-full bg-accent-500 px-5 py-3 font-semibold text-white transition hover:bg-accent-600"
          >
            Create job
          </Link>
        </div>

        <div className="mt-6 grid gap-4">
          {jobs.length > 0 ? (
            jobs.map((job, index) => (
              <Link
                key={job.id}
                href={`/jobs/${job.id}`}
                className="rounded-3xl border border-white/10 bg-white/5 p-5 transition hover:border-accent-100 hover:bg-white/10"
              >
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h3 className="text-xl font-semibold text-white">
                      {job.title}
                    </h3>
                    <p className="mt-1 text-sm text-slate-400">
                      Job ID {job.id} · Description length{" "}
                      {job.description.length} chars
                    </p>
                  </div>
                  <span className="rounded-full bg-accent-500/10 px-4 py-2 text-sm text-accent-100">
                    {index === 0 ? "Latest" : index === 1 ? "Recent" : "Saved"}
                  </span>
                </div>
              </Link>
            ))
          ) : (
            <div className="rounded-3xl border border-dashed border-white/15 bg-white/5 p-6 text-slate-300">
              No jobs found. Create the first job description to begin.
            </div>
          )}
        </div>
      </section>
    </AppShell>
  );
}
