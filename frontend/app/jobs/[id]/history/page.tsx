"use client";

import { ChevronLeft, History as HistoryIcon, Send } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

import { AppShell } from "@/components/AppShell";
import {
  Alert,
  Button,
  DeliveryPill,
  EmptyState,
  Field,
  Input,
  Panel,
  Spinner,
  Textarea,
} from "@/components/ui";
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

  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [notifyingAll, setNotifyingAll] = useState(false);
  const [notifyingEntryId, setNotifyingEntryId] = useState<number | null>(null);
  const [notifyResult, setNotifyResult] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([api.listShortlists(jobId), api.notificationDefaults()])
      .then(([rows, defaults]) => {
        setShortlists(rows);
        if (rows.length > 0) setOpenId(rows[0].id);
        setSubject(defaults.subject);
        setBody(defaults.body_template);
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
    if (openId !== null) {
      setNotifyResult(null);
      loadDetail(openId);
    }
  }, [openId, loadDetail]);

  // Deliveries are sent by a worker, so keep polling while any are still pending.
  useEffect(() => {
    if (!detail) return;
    const pending = detail.entries.some((entry) => entry.delivery_status === "pending");
    if (!pending) return;
    const timer = setInterval(() => loadDetail(detail.id), 3000);
    return () => clearInterval(timer);
  }, [detail, loadDetail]);

  const notifyAll = async () => {
    if (detail === null) return;
    setNotifyingAll(true);
    setError(null);
    try {
      const result = await api.notify(detail.id, { subject, body_template: body });
      const skipped = result.skipped.length
        ? ` ${result.skipped.length} skipped (${result.skipped
            .map((item) => `${item.filename}: ${item.reason}`)
            .join("; ")}).`
        : "";
      setNotifyResult(`Queued ${result.queued} email${result.queued === 1 ? "" : "s"}.${skipped}`);
      await loadDetail(detail.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send notifications");
    } finally {
      setNotifyingAll(false);
    }
  };

  const notifyOne = async (entryId: number) => {
    if (detail === null) return;
    setNotifyingEntryId(entryId);
    setError(null);
    try {
      const result = await api.notifyEntry(detail.id, entryId, { subject, body_template: body });
      setNotifyResult(
        result.queued > 0
          ? "Email queued."
          : result.skipped[0]?.reason ?? "Could not queue this email.",
      );
      await loadDetail(detail.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send this notification");
    } finally {
      setNotifyingEntryId(null);
    }
  };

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
                <div className="space-y-6">
                  <Panel className="space-y-4 p-6">
                    <div className="flex items-center gap-2">
                      <Send className="h-5 w-5 text-accent-500" />
                      <h2 className="font-display text-lg font-semibold text-white">
                        Notify candidates
                      </h2>
                    </div>
                    <p className="text-sm text-slate-400">
                      Available placeholders:{" "}
                      <code className="text-accent-100">
                        {"{{candidate_name}} {{job_title}} {{company}} {{recruiter_name}}"}
                      </code>
                    </p>

                    {notifyResult && <Alert tone="info">{notifyResult}</Alert>}

                    <Field label="Subject">
                      <Input value={subject} onChange={(event) => setSubject(event.target.value)} />
                    </Field>
                    <Field label="Message">
                      <Textarea
                        value={body}
                        onChange={(event) => setBody(event.target.value)}
                        className="min-h-[160px] font-mono text-xs"
                      />
                    </Field>

                    <Button onClick={notifyAll} loading={notifyingAll}>
                      <Send className="h-4 w-4" />
                      Notify all {detail.entries.length} candidate
                      {detail.entries.length === 1 ? "" : "s"}
                    </Button>
                  </Panel>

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
                      <table className="w-full min-w-[680px] text-sm">
                        <thead>
                          <tr className="border-b border-white/5 text-left text-xs uppercase tracking-wide text-slate-500">
                            <th className="px-6 py-3 font-medium">Rank</th>
                            <th className="px-3 py-3 font-medium">Candidate</th>
                            <th className="px-3 py-3 font-medium">Score then</th>
                            <th className="px-3 py-3 font-medium">Email</th>
                            <th className="px-6 py-3 text-right font-medium">Actions</th>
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
                              <td className="px-3 py-3">
                                <DeliveryPill status={entry.delivery_status} />
                                {entry.email && (
                                  <div className="mt-1 text-xs text-slate-500">{entry.email}</div>
                                )}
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
                              <td className="px-6 py-3 text-right">
                                <Button
                                  variant="secondary"
                                  onClick={() => notifyOne(entry.id)}
                                  loading={notifyingEntryId === entry.id}
                                  disabled={!entry.email || entry.delivery_status === "sent"}
                                >
                                  <Send className="h-4 w-4" />
                                  {entry.delivery_status === "sent" ? "Sent" : "Notify"}
                                </Button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </Panel>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
