"use client";

import { ChevronLeft, History as HistoryIcon } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

import { AppShell } from "@/components/AppShell";
import { Alert, DeliveryPill, EmptyState, Panel, Spinner } from "@/components/ui";
import { api } from "@/lib/api";
import { formatDateTime, scoreTone } from "@/lib/format";
import type { Shortlist, ShortlistDetail } from "@/lib/types";

export default function HistoryPage() {
  const params = useParams<{ id: string }>();
  const jobId = Number(params.id);

  const [shortlists, setShortlists] = useState<Shortlist[]>([]);
  const [openId, setOpenId] = useState<number | null>(null);
  const [detail, setDetail] = useState<ShortlistDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    api
      .listShortlists(jobId)
      .then((rows) => {
        setShortlists(rows);
        if (rows.length > 0) setOpenId(rows[0].id);
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load history"))
      .finally(() => setLoaded(true));
  }, [jobId]);

  const loadDetail = useCallback(async (id: number) => {
    try {
      setDetail(await api.getShortlist(id));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load the shortlist");
    }
  }, []);

  useEffect(() => {
    if (openId !== null) loadDetail(openId);
  }, [openId, loadDetail]);

  // Deliveries are sent by a worker, so keep polling while any are still pending.
  useEffect(() => {
    if (!detail) return;
    const pending = detail.entries.some((entry) => entry.delivery_status === "pending");
    if (!pending) return;
    const timer = setInterval(() => loadDetail(detail.id), 3000);
    return () => clearInterval(timer);
  }, [detail, loadDetail]);

  if (!loaded) {
    return (
      <AppShell>
        <Spinner />
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="space-y-6">
        <div>
          <Link
            href={`/jobs/${jobId}`}
            className="inline-flex items-center gap-1 text-sm text-slate-400 hover:text-white"
          >
            <ChevronLeft className="h-4 w-4" />
            Back to job
          </Link>
          <h1 className="mt-2 font-display text-2xl font-bold text-white">Shortlist history</h1>
          <p className="mt-1 text-sm text-slate-400">
            Every selection you have made for this role, with the scores as they stood at the time.
          </p>
        </div>

        {error && <Alert>{error}</Alert>}

        {shortlists.length === 0 ? (
          <Panel>
            <EmptyState
              icon={<HistoryIcon className="h-10 w-10" />}
              title="No shortlists yet"
              description="Once you build a shortlist it is recorded here, along with who was emailed and whether it was delivered."
            />
          </Panel>
        ) : (
          <div className="grid gap-6 lg:grid-cols-3">
            <div className="space-y-2">
              {shortlists.map((shortlist) => (
                <button
                  key={shortlist.id}
                  onClick={() => setOpenId(shortlist.id)}
                  className={`w-full rounded-xl border p-4 text-left transition-colors ${
                    openId === shortlist.id
                      ? "border-accent-500/40 bg-accent-500/10"
                      : "border-white/10 bg-white/[0.02] hover:bg-white/[0.05]"
                  }`}
                >
                  <div className="font-medium text-white">{shortlist.name}</div>
                  <div className="mt-1 text-xs text-slate-400">
                    {shortlist.candidate_count} selected of {shortlist.passed_threshold_count}{" "}
                    qualified
                  </div>
                  <div className="mt-1 text-xs text-slate-500">
                    Threshold {shortlist.threshold_used.toFixed(0)}%
                    {shortlist.top_n ? ` · top ${shortlist.top_n}` : ""} ·{" "}
                    {formatDateTime(shortlist.created_at)}
                  </div>
                </button>
              ))}
            </div>

            <div className="lg:col-span-2">
              {detail === null ? (
                <Spinner />
              ) : (
                <Panel>
                  <div className="border-b border-white/5 px-6 py-4">
                    <h2 className="font-display text-lg font-semibold text-white">
                      {detail.name}
                    </h2>
                    <p className="mt-1 text-sm text-slate-400">
                      {detail.notified_count} of {detail.entries.length} candidate
                      {detail.entries.length === 1 ? "" : "s"} notified
                    </p>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[600px] text-sm">
                      <thead>
                        <tr className="border-b border-white/5 text-left text-xs uppercase tracking-wide text-slate-500">
                          <th className="px-6 py-3 font-medium">Rank</th>
                          <th className="px-3 py-3 font-medium">Candidate</th>
                          <th className="px-3 py-3 font-medium">Score then</th>
                          <th className="px-6 py-3 font-medium">Email</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/5">
                        {detail.entries.map((entry) => (
                          <tr key={entry.id}>
                            <td className="px-6 py-3 font-display font-bold text-slate-400">
                              {entry.rank}
                            </td>
                            <td className="px-3 py-3">
                              <Link
                                href={`/candidates/${entry.candidate_id}`}
                                className="font-medium text-white hover:text-accent-500"
                              >
                                {entry.full_name ?? `Candidate #${entry.candidate_id}`}
                              </Link>
                              {entry.email && (
                                <div className="text-xs text-slate-500">{entry.email}</div>
                              )}
                            </td>
                            <td className="px-3 py-3">
                              <span
                                className={`font-display font-bold ${scoreTone(
                                  entry.score_at_selection,
                                )}`}
                              >
                                {entry.score_at_selection.toFixed(1)}%
                              </span>
                            </td>
                            <td className="px-6 py-3">
                              <DeliveryPill status={entry.delivery_status} />
                              {entry.delivery_error && (
                                <div className="mt-1 text-xs text-rose-300">
                                  {entry.delivery_error}
                                </div>
                              )}
                              {entry.sent_at && (
                                <div className="mt-1 text-xs text-slate-500">
                                  {formatDateTime(entry.sent_at)}
                                </div>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </Panel>
              )}
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
