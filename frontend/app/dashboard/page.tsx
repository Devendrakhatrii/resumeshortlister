"use client";

import { Briefcase, Mail, Plus, Users } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { AppShell } from "@/components/AppShell";
import { Alert, Button, EmptyState, Panel, Spinner, Stat } from "@/components/ui";
import { api } from "@/lib/api";
import { scoreTone } from "@/lib/format";
import type { DashboardStats } from "@/lib/types";

export default function DashboardPage() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .stats()
      .then(setStats)
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load dashboard"));
  }, []);

  return (
    <AppShell>
      <div className="space-y-6">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">Dashboard</h1>
          <p className="mt-1 text-sm text-slate-400">Hiring pipeline across all your roles.</p>
        </div>

        {error && <Alert>{error}</Alert>}
        {!stats && !error && <Spinner />}

        {stats && (
          <>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Stat
                label="Active jobs"
                value={stats.active_jobs}
                sublabel={`${stats.total_jobs} total`}
              />
              <Stat
                label="Candidates"
                value={stats.total_candidates}
                sublabel={`${stats.evaluated_candidates} analysed${
                  stats.failed_candidates ? ` · ${stats.failed_candidates} failed` : ""
                }`}
              />
              <Stat
                label="Average score"
                value={stats.average_score === null ? "—" : `${stats.average_score.toFixed(1)}%`}
                tone={scoreTone(stats.average_score)}
                sublabel="Across analysed candidates"
              />
              <Stat
                label="Shortlisted"
                value={stats.shortlisted_candidates}
                sublabel={`${stats.emails_sent} email${stats.emails_sent === 1 ? "" : "s"} sent`}
              />
            </div>

            <div className="grid gap-6 lg:grid-cols-5">
              <Panel className="p-6 lg:col-span-2">
                <h2 className="font-display text-lg font-semibold text-white">
                  Score distribution
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  Where your analysed candidates land.
                </p>
                <div className="mt-4 h-64">
                  {stats.evaluated_candidates === 0 ? (
                    <div className="flex h-full items-center justify-center text-sm text-slate-500">
                      No analysed candidates yet
                    </div>
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={stats.score_distribution}
                        margin={{ top: 8, right: 8, left: -24, bottom: 0 }}
                      >
                        <CartesianGrid
                          strokeDasharray="3 3"
                          vertical={false}
                          stroke="rgba(255,255,255,0.06)"
                        />
                        <XAxis
                          dataKey="label"
                          axisLine={false}
                          tickLine={false}
                          tick={{ fill: "#8494a8", fontSize: 12 }}
                        />
                        <YAxis
                          allowDecimals={false}
                          axisLine={false}
                          tickLine={false}
                          tick={{ fill: "#8494a8", fontSize: 12 }}
                        />
                        <Tooltip
                          cursor={{ fill: "rgba(255,255,255,0.04)" }}
                          contentStyle={{
                            background: "#0c1729",
                            border: "1px solid rgba(255,255,255,0.1)",
                            borderRadius: 12,
                            color: "#f5fbff",
                          }}
                        />
                        <Bar dataKey="count" fill="#20b7a8" radius={[6, 6, 0, 0]} maxBarSize={48} />
                      </BarChart>
                    </ResponsiveContainer>
                  )}
                </div>
              </Panel>

              <Panel className="lg:col-span-3">
                <div className="flex items-center justify-between border-b border-white/5 px-6 py-4">
                  <h2 className="font-display text-lg font-semibold text-white">Recent jobs</h2>
                  <Link href="/jobs" className="text-sm text-accent-500 hover:text-accent-100">
                    View all
                  </Link>
                </div>

                {stats.recent_jobs.length === 0 ? (
                  <EmptyState
                    icon={<Briefcase className="h-10 w-10" />}
                    title="No jobs yet"
                    description="Create a job, upload the resumes you have received, and the pipeline will rank them for you."
                    action={
                      <Link href="/jobs/new">
                        <Button className="mt-2">
                          <Plus className="h-4 w-4" />
                          Create your first job
                        </Button>
                      </Link>
                    }
                  />
                ) : (
                  <ul className="divide-y divide-white/5">
                    {stats.recent_jobs.map((job) => (
                      <li key={job.id}>
                        <Link
                          href={`/jobs/${job.id}`}
                          className="flex items-center gap-4 px-6 py-4 transition-colors hover:bg-white/[0.03]"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="truncate font-medium text-white">{job.title}</div>
                            <div className="mt-0.5 flex items-center gap-3 text-xs text-slate-500">
                              <span className="flex items-center gap-1">
                                <Users className="h-3 w-3" />
                                {job.candidate_count} candidate
                                {job.candidate_count === 1 ? "" : "s"}
                              </span>
                              {job.shortlist_count > 0 && (
                                <span className="flex items-center gap-1">
                                  <Mail className="h-3 w-3" />
                                  {job.shortlist_count} shortlist
                                  {job.shortlist_count === 1 ? "" : "s"}
                                </span>
                              )}
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="font-display text-lg font-bold text-accent-500">
                              {job.above_threshold_count}
                            </div>
                            <div className="text-xs text-slate-500">
                              above {job.shortlist_threshold.toFixed(0)}%
                            </div>
                          </div>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </Panel>
            </div>
          </>
        )}
      </div>
    </AppShell>
  );
}
