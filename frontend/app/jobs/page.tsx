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
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {jobs.map((job) => {
              const analysing = job.candidate_count - job.completed_count;
              return (
                <Link key={job.id} href={`/jobs/${job.id}`}>
                  <Panel className="h-full p-6 transition-colors hover:border-accent-500/30">
                    <div className="flex items-start justify-between gap-3">
                      <h2 className="font-display text-lg font-semibold leading-tight text-white">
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
                      <p className="mt-1 text-sm text-slate-400">
                        {[job.department, job.location].filter(Boolean).join(" · ")}
                      </p>
                    )}

                    <div className="mt-5 grid grid-cols-3 gap-3 border-t border-white/5 pt-4">
                      <div>
                        <div className="font-display text-xl font-bold text-white">
                          {job.candidate_count}
                        </div>
                        <div className="text-xs text-slate-500">candidates</div>
                      </div>
                      <div>
                        <div className="font-display text-xl font-bold text-accent-500">
                          {job.above_threshold_count}
                        </div>
                        <div className="text-xs text-slate-500">
                          ≥ {job.shortlist_threshold.toFixed(0)}%
                        </div>
                      </div>
                      <div>
                        <div className="font-display text-xl font-bold text-white">
                          {job.shortlist_count}
                        </div>
                        <div className="text-xs text-slate-500">shortlists</div>
                      </div>
                    </div>

                    <div className="mt-4 flex items-center justify-between text-xs text-slate-500">
                      <span>{formatDate(job.created_at)}</span>
                      {analysing > 0 && (
                        <span className="text-accent-100">{analysing} still analysing</span>
                      )}
                    </div>
                  </Panel>
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </AppShell>
  );
}
