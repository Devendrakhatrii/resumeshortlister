"use client";

import { ChevronLeft, Mail, Send, Users } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

import { AppShell } from "@/components/AppShell";
import {
  Alert,
  Button,
  Field,
  Input,
  Panel,
  Spinner,
  Stat,
  Textarea,
} from "@/components/ui";
import { api } from "@/lib/api";
import { recommendationTone, scoreTone } from "@/lib/format";
import type { JobDetail, ShortlistPreview } from "@/lib/types";

export default function ShortlistPage() {
  const params = useParams<{ id: string }>();
  const jobId = Number(params.id);
  const router = useRouter();

  const [job, setJob] = useState<JobDetail | null>(null);
  const [threshold, setThreshold] = useState(70);
  const [limitEnabled, setLimitEnabled] = useState(false);
  const [topN, setTopN] = useState(5);
  const [preview, setPreview] = useState<ShortlistPreview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);

  const [name, setName] = useState("");
  const [creating, setCreating] = useState(false);
  const [created, setCreated] = useState<number | null>(null);

  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [notifying, setNotifying] = useState(false);
  const [notifyResult, setNotifyResult] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([api.getJob(jobId), api.notificationDefaults()])
      .then(([detail, defaults]) => {
        setJob(detail);
        setThreshold(detail.shortlist_threshold);
        setName(`${detail.title} shortlist`);
        setSubject(defaults.subject);
        setBody(defaults.body_template);
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load the job"))
      .finally(() => setLoaded(true));
  }, [jobId]);

  const runPreview = useCallback(async () => {
    try {
      setPreview(
        await api.previewShortlist(jobId, {
          threshold,
          top_n: limitEnabled ? topN : null,
        }),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Preview failed");
    }
  }, [jobId, threshold, limitEnabled, topN]);

  // Debounced so dragging the slider does not fire a request per step.
  useEffect(() => {
    if (!job) return;
    const timer = setTimeout(runPreview, 250);
    return () => clearTimeout(timer);
  }, [job, runPreview]);

  const create = async () => {
    setCreating(true);
    setError(null);
    try {
      const shortlist = await api.createShortlist(jobId, {
        threshold,
        top_n: limitEnabled ? topN : null,
        name,
      });
      setCreated(shortlist.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create the shortlist");
    } finally {
      setCreating(false);
    }
  };

  const notify = async () => {
    if (created === null) return;
    setNotifying(true);
    setError(null);
    try {
      const result = await api.notify(created, { subject, body_template: body });
      const skipped = result.skipped.length
        ? ` ${result.skipped.length} skipped (${result.skipped
            .map((item) => `${item.filename}: ${item.reason}`)
            .join("; ")}).`
        : "";
      setNotifyResult(`Queued ${result.queued} email${result.queued === 1 ? "" : "s"}.${skipped}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send notifications");
    } finally {
      setNotifying(false);
    }
  };

  if (!loaded) {
    return (
      <AppShell>
        <Spinner />
      </AppShell>
    );
  }

  if (!job) {
    return (
      <AppShell>
        <Alert>{error ?? "Job not found"}</Alert>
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
            {job.title}
          </Link>
          <h1 className="mt-2 font-display text-2xl font-bold text-white">Build a shortlist</h1>
          <p className="mt-1 text-sm text-slate-400">
            First decide who is qualified, then decide how many of them you can interview.
          </p>
        </div>

        {error && <Alert>{error}</Alert>}

        <div className="grid gap-6 lg:grid-cols-2">
          <Panel className="space-y-4 p-6">
            <div className="flex items-baseline justify-between">
              <div>
                <h2 className="font-display text-lg font-semibold text-white">
                  Step 1 · Quality bar
                </h2>
                <p className="mt-1 text-sm text-slate-400">Who is qualified for this role?</p>
              </div>
              <span className={`font-display text-3xl font-bold ${scoreTone(threshold)}`}>
                {threshold}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              step={1}
              value={threshold}
              onChange={(event) => setThreshold(Number(event.target.value))}
              className="w-full accent-accent-500"
            />
          </Panel>

          <Panel className="space-y-4 p-6">
            <div>
              <h2 className="font-display text-lg font-semibold text-white">
                Step 2 · Interview capacity
              </h2>
              <p className="mt-1 text-sm text-slate-400">
                How many of the qualified candidates do you want to take forward?
              </p>
            </div>

            <label className="flex items-center gap-2.5 text-sm text-slate-200">
              <input
                type="checkbox"
                checked={limitEnabled}
                onChange={(event) => setLimitEnabled(event.target.checked)}
                className="h-4 w-4 accent-accent-500"
              />
              Limit to the top
            </label>

            {limitEnabled && (
              <Input
                type="number"
                min={1}
                max={1000}
                value={topN}
                onChange={(event) => setTopN(Math.max(1, Number(event.target.value)))}
                className="w-32"
              />
            )}

            {!limitEnabled && (
              <p className="text-xs text-slate-500">
                Everyone who clears the threshold will be shortlisted.
              </p>
            )}
          </Panel>
        </div>

        {preview && (
          <>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Stat label="Analysed" value={preview.evaluated_count} />
              <Stat
                label="Qualified"
                value={preview.passed_threshold_count}
                tone="text-accent-500"
                sublabel={`At or above ${preview.threshold.toFixed(0)}%`}
              />
              <Stat
                label="Being shortlisted"
                value={preview.selected_count}
                tone="text-emerald-400"
              />
              <Stat
                label="Left behind"
                value={preview.excluded_by_top_n}
                tone={preview.excluded_by_top_n > 0 ? "text-sand-500" : undefined}
                sublabel="Qualified but over your limit"
              />
            </div>

            {preview.excluded_by_top_n > 0 && (
              <Alert tone="warning">
                {preview.excluded_by_top_n} qualified candidate
                {preview.excluded_by_top_n === 1 ? "" : "s"} will not be shortlisted because of your
                top-{topN} limit. They stay on the job and can be shortlisted later.
              </Alert>
            )}

            {preview.missing_email_count > 0 && (
              <Alert tone="warning">
                {preview.missing_email_count} selected candidate
                {preview.missing_email_count === 1 ? " has" : "s have"} no email address in their
                resume and cannot be notified automatically.
              </Alert>
            )}

            <Panel>
              <div className="border-b border-white/5 px-6 py-4">
                <h2 className="font-display text-lg font-semibold text-white">
                  Selected candidates
                </h2>
              </div>

              {preview.candidates.length === 0 ? (
                <div className="flex flex-col items-center gap-2 px-6 py-12 text-center">
                  <Users className="h-9 w-9 text-slate-600" />
                  <p className="text-sm text-slate-400">
                    Nobody clears {preview.threshold.toFixed(0)}% yet. Lower the bar, or wait for
                    the remaining resumes to finish analysing.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[640px] text-sm">
                    <thead>
                      <tr className="border-b border-white/5 text-left text-xs uppercase tracking-wide text-slate-500">
                        <th className="px-6 py-3 font-medium">Rank</th>
                        <th className="px-3 py-3 font-medium">Candidate</th>
                        <th className="px-3 py-3 font-medium">Email</th>
                        <th className="px-3 py-3 font-medium">Score</th>
                        <th className="px-6 py-3 font-medium">Recommendation</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5">
                      {preview.candidates.map((candidate) => (
                        <tr key={candidate.candidate_id}>
                          <td className="px-6 py-3 font-display font-bold text-slate-400">
                            {candidate.rank}
                          </td>
                          <td className="px-3 py-3">
                            <Link
                              href={`/candidates/${candidate.candidate_id}`}
                              className="font-medium text-white hover:text-accent-500"
                            >
                              {candidate.full_name ?? `Candidate #${candidate.candidate_id}`}
                            </Link>
                            {candidate.current_title && (
                              <div className="text-xs text-slate-500">{candidate.current_title}</div>
                            )}
                          </td>
                          <td className="px-3 py-3">
                            {candidate.has_email ? (
                              <span className="text-slate-300">{candidate.email}</span>
                            ) : (
                              <span className="text-sand-500">Not found</span>
                            )}
                          </td>
                          <td className="px-3 py-3">
                            <span
                              className={`font-display text-lg font-bold ${scoreTone(
                                candidate.overall_score,
                              )}`}
                            >
                              {candidate.overall_score.toFixed(1)}%
                            </span>
                          </td>
                          <td className="px-6 py-3">
                            <span
                              className={`rounded-md border px-2 py-0.5 text-xs font-medium ${recommendationTone(
                                candidate.recommendation,
                              )}`}
                            >
                              {candidate.recommendation}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Panel>
          </>
        )}

        {created === null ? (
          <Panel className="space-y-4 p-6">
            <h2 className="font-display text-lg font-semibold text-white">
              Step 3 · Save the shortlist
            </h2>
            <p className="text-sm text-slate-400">
              Scores are copied in at this moment, so this record keeps showing what you saw even
              if a candidate is re-analysed later.
            </p>
            <Field label="Shortlist name">
              <Input value={name} onChange={(event) => setName(event.target.value)} />
            </Field>
            <Button
              onClick={create}
              loading={creating}
              disabled={!preview || preview.selected_count === 0}
            >
              Create shortlist with {preview?.selected_count ?? 0} candidate
              {preview?.selected_count === 1 ? "" : "s"}
            </Button>
          </Panel>
        ) : (
          <Panel className="space-y-4 p-6">
            <div className="flex items-center gap-2">
              <Mail className="h-5 w-5 text-accent-500" />
              <h2 className="font-display text-lg font-semibold text-white">
                Step 4 · Notify the candidates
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
                className="min-h-[240px] font-mono text-xs"
              />
            </Field>

            <div className="flex flex-wrap gap-3">
              <Button onClick={notify} loading={notifying}>
                <Send className="h-4 w-4" />
                Send to shortlisted candidates
              </Button>
              <Button variant="secondary" onClick={() => router.push(`/jobs/${jobId}/history`)}>
                View delivery status
              </Button>
            </div>
          </Panel>
        )}
      </div>
    </AppShell>
  );
}
