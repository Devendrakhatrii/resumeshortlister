"use client";

import { Briefcase, Plus } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

import { AppShell } from "@/components/AppShell";
import { Alert, Button, EmptyState, Panel, Spinner } from "@/components/ui";
import { api } from "@/lib/api";
import { formatDate } from "@/lib/format";
import type { JobListItem } from "@/lib/types";

const STATUS_TONE: Record<string, string> = {
  active: "bg-emerald-500/10 text-emerald-300 border-emerald-500/30",
  draft: "bg-white/5 text-slate-400 border-white/10",
  closed: "bg-white/5 text-slate-500 border-white/10",
};

export default function JobsPage() {
  const [jobs, setJobs] = useState<JobListItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .listJobs()
      .then(setJobs)
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load jobs"));
  }, []);

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="font-display text-2xl font-bold text-white">Jobs</h1>
            <p className="mt-1 text-sm text-slate-400">Every role you are hiring for.</p>
          </div>
          <Link href="/jobs/new">
            <Button>
              <Plus className="h-4 w-4" />
              New job
            </Button>
          </Link>
        </div>

        {error && <Alert>{error}</Alert>}
        {!jobs && !error && <Spinner />}

        {jobs && jobs.length === 0 && (
          <Panel>
            <EmptyState
              icon={<Briefcase className="h-10 w-10" />}
              title="No jobs yet"
              description="A job holds the description, the resumes you upload against it, and every shortlist you build from them."
              action={
                <Link href="/jobs/new">
                  <Button className="mt-2">
                    <Plus className="h-4 w-4" />
                    Create a job
                  </Button>
                </Link>
              }
            />
          </Panel>
        )}

        {jobs && jobs.length > 0 && (
          <Panel className="p-0">
            <ul className="divide-y divide-white/5">
              {jobs.map((job) => {
                const analysing = job.candidate_count - job.completed_count;
                return (
                  <li key={job.id}>
                    <Link
                      href={`/jobs/${job.id}`}
                      className="grid grid-cols-[2fr_1fr_1fr_1fr_1fr] items-center gap-4 px-6 py-4 transition-colors hover:bg-white/[0.03]"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-3">
                          <h2 className="truncate font-display text-base font-semibold text-white">
                            {job.title}
                          </h2>
                          <span
                            className={`shrink-0 rounded-md border px-2 py-0.5 text-xs font-medium ${
                              STATUS_TONE[job.status]
                            }`}
                          >
                            {job.status}
                          </span>
                        </div>
                        {(job.department || job.location) && (
                          <p className="mt-1 truncate text-xs text-slate-500">
                            {[job.department, job.location].filter(Boolean).join(" · ")}
                          </p>
                        )}
                      </div>

                      <div>
                        <div className="font-display text-lg font-semibold text-white">
                          {job.candidate_count}
                        </div>
                        <div className="text-xs text-slate-500">
                          {analysing > 0 ? `${analysing} analysing` : "candidates"}
                        </div>
                      </div>

                      <div>
                        <div className="font-display text-lg font-semibold text-accent-500">
                          {job.above_threshold_count}
                        </div>
                        <div className="text-xs text-slate-500">
                          ≥ {job.shortlist_threshold.toFixed(0)}%
                        </div>
                      </div>

                      <div>
                        <div className="font-display text-lg font-semibold text-white">
                          {job.shortlist_count}
                        </div>
                        <div className="text-xs text-slate-500">shortlists</div>
                      </div>

                      <div className="text-right text-xs text-slate-500">
                        {formatDate(job.created_at)}
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </Panel>
        )}
      </div>
    </AppShell>
  );
}
