"use client";

import {
  ArrowRight,
  ChevronLeft,
  FileText,
  History,
  Pencil,
  RefreshCw,
  Trash2,
  Users,
} from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

import { AppShell } from "@/components/AppShell";
import { Dropzone } from "@/components/Dropzone";
import {
  Alert,
  Button,
  EmptyState,
  Panel,
  Spinner,
  Stat,
  StatusPill,
  Textarea,
  Tooltip,
} from "@/components/ui";
import { api } from "@/lib/api";
import { formatDateTime, recommendationTone, scoreTone } from "@/lib/format";
import type { CandidateListItem, JobDetail, UploadRejection } from "@/lib/types";

export default function JobDetailPage() {
  const params = useParams<{ id: string }>();
  const jobId = Number(params.id);
  const router = useRouter();

  const [job, setJob] = useState<JobDetail | null>(null);
  const [candidates, setCandidates] = useState<CandidateListItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);

  const [files, setFiles] = useState<File[]>([]);
  const [uploading, setUploading] = useState(false);
  const [rejections, setRejections] = useState<UploadRejection[]>([]);

  const [threshold, setThreshold] = useState(70);
  const thresholdTouched = useRef(false);
  const [savingThreshold, setSavingThreshold] = useState(false);
  const [retagging, setRetagging] = useState(false);
  const [reanalysingAll, setReanalysingAll] = useState(false);

  const [jdEditing, setJdEditing] = useState(false);
  const [jdText, setJdText] = useState("");
  const [jdFiles, setJdFiles] = useState<File[]>([]);
  const [jdSaving, setJdSaving] = useState(false);
  const [jdError, setJdError] = useState<string | null>(null);
  const [jdViewing, setJdViewing] = useState(false);
  const [jdPreviewUrl, setJdPreviewUrl] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    const [detail, list] = await Promise.all([
      api.getJob(jobId),
      api.listCandidates(jobId, { sort: "score" }),
    ]);
    setJob(detail);
    setCandidates(list);
    if (!thresholdTouched.current) setThreshold(detail.shortlist_threshold);
    return detail;
  }, [jobId]);

  useEffect(() => {
    refresh()
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load this job"))
      .finally(() => setLoaded(true));
  }, [refresh]);

  // Poll only while the pipeline is still working, then stop.
  useEffect(() => {
    if (!job) return;
    const working = job.counts.pending + job.counts.processing;
    if (working === 0) return;
    const timer = setInterval(() => {
      refresh().catch(() => undefined);
    }, 4000);
    return () => clearInterval(timer);
  }, [job, refresh]);

  const upload = async () => {
    if (files.length === 0) return;
    setUploading(true);
    setError(null);
    try {
      const result = await api.uploadResumes(jobId, files);
      setRejections(result.rejected);
      setFiles([]);
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  };

  const saveThreshold = async () => {
    setSavingThreshold(true);
    try {
      await api.updateJob(jobId, { shortlist_threshold: threshold });
      thresholdTouched.current = false;
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the threshold");
    } finally {
      setSavingThreshold(false);
    }
  };

  const retag = async () => {
    setRetagging(true);
    try {
      await api.retagJob(jobId);
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not retag candidates");
    } finally {
      setRetagging(false);
    }
  };

  const startEditJd = () => {
    if (!job) return;
    setJdText(job.description_text);
    setJdFiles([]);
    setJdError(null);
    setJdEditing(true);
  };

  const saveJd = async () => {
    if (!job) return;
    const isPdf = Boolean(job.jd_filename);
    if (!isPdf && !jdText.trim()) {
      setJdError("The description can't be empty.");
      return;
    }
    if (isPdf && jdFiles.length === 0) {
      setJdError("Upload a replacement PDF.");
      return;
    }
    const form = new FormData();
    if (isPdf) form.append("jd_pdf", jdFiles[0]);
    else form.append("description_text", jdText);

    setJdSaving(true);
    setJdError(null);
    try {
      await api.updateJobDescription(jobId, form);
      setJdEditing(false);
      setJdViewing(false);
      setJdPreviewUrl(null);
      await refresh();
    } catch (err) {
      setJdError(err instanceof Error ? err.message : "Could not update the job description");
    } finally {
      setJdSaving(false);
    }
  };

  const toggleViewJd = async () => {
    if (jdViewing) {
      setJdViewing(false);
      return;
    }
    if (!jdPreviewUrl) {
      try {
        const { token } = await api.jdFileToken(jobId);
        setJdPreviewUrl(api.jdFileUrl(jobId, token));
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not load the PDF preview");
        return;
      }
    }
    setJdViewing(true);
  };

  const removeCandidate = async (id: number) => {
    if (!confirm("Remove this candidate and their stored resume?")) return;
    await api.deleteCandidate(id);
    await refresh();
  };

  const reanalyse = async (id: number) => {
    await api.reevaluate(id);
    await refresh();
  };

  const reanalyseAll = async () => {
    if (
      !confirm(
        `Re-analyse all ${candidates.length} candidate${candidates.length === 1 ? "" : "s"}? This re-runs full scoring, including the AI call, for each one.`,
      )
    ) {
      return;
    }
    setReanalysingAll(true);
    try {
      await api.reevaluateAll(jobId);
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not re-analyse candidates");
    } finally {
      setReanalysingAll(false);
    }
  };

  // Filtered client-side against already-loaded scores, so dragging the slider
  // is instant rather than a request per step.
  const passing = candidates.filter(
    (candidate) => candidate.overall_score !== null && candidate.overall_score >= threshold,
  );
  const dirty = job !== null && threshold !== job.shortlist_threshold;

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

  const working = job.counts.pending + job.counts.processing;

  return (
    <AppShell>
      <div className="space-y-6">
        <div>
          <Link
            href="/jobs"
            className="inline-flex items-center gap-1 text-base text-slate-400 hover:text-white"
          >
            <ChevronLeft className="h-5 w-5" />
            All jobs
          </Link>

          <div className="mt-2 flex flex-wrap items-start justify-between gap-4">
            <div>
              <h1 className="font-display text-3xl font-bold text-white">{job.title}</h1>
              <p className="mt-1 text-base text-slate-400">
                {[job.department, job.location, job.employment_type].filter(Boolean).join(" · ") ||
                  "No additional details"}
              </p>
            </div>
            <div className="flex gap-3">
              <Link href={`/jobs/${jobId}/history`}>
                <Button variant="secondary">
                  <History className="h-5 w-5" />
                  History
                </Button>
              </Link>
              <Link href={`/jobs/${jobId}/shortlist`}>
                <Button>
                  Build shortlist
                  <ArrowRight className="h-5 w-5" />
                </Button>
              </Link>
            </div>
          </div>
        </div>

        {error && <Alert>{error}</Alert>}

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Stat label="Candidates" value={job.counts.total} />
          <Stat
            label="Analysed"
            value={job.counts.completed}
            sublabel={working > 0 ? `${working} in progress` : "All done"}
          />
          <Stat
            label={`At or above ${threshold}%`}
            value={passing.length}
            tone="text-accent-500"
            sublabel="Qualified candidates"
          />
          <Stat
            label="Failed"
            value={job.counts.failed}
            tone={job.counts.failed > 0 ? "text-rose-400" : undefined}
            sublabel={job.counts.failed > 0 ? "See reasons in the table" : "None"}
          />
        </div>

        <Panel className="space-y-4 p-7">
          <div className="flex items-baseline justify-between gap-4">
            <div>
              <h2 className="font-display text-xl font-semibold text-white">
                Job description
              </h2>
              {!jdEditing && (
                <p className="mt-1 text-base text-slate-400">
                  {job.jd_filename
                    ? `Uploaded as a PDF: ${job.jd_filename}`
                    : "Entered as text."}
                </p>
              )}
            </div>
            {!jdEditing && (
              <div className="flex gap-3">
                {job.jd_filename && (
                  <Button variant="secondary" onClick={toggleViewJd}>
                    {jdViewing ? "Hide PDF" : "View PDF"}
                  </Button>
                )}
                <Button variant="secondary" onClick={startEditJd}>
                  <Pencil className="h-5 w-5" />
                  Edit
                </Button>
              </div>
            )}
          </div>

          {jdError && <Alert>{jdError}</Alert>}

          {jdEditing ? (
            <div className="space-y-4">
              {job.jd_filename ? (
                <Dropzone
                  label="Upload a replacement PDF"
                  hint="This job's description was uploaded as a PDF, so it can only be replaced with a new PDF."
                  files={jdFiles}
                  onChange={setJdFiles}
                />
              ) : (
                <Textarea
                  value={jdText}
                  onChange={(event) => setJdText(event.target.value)}
                  placeholder="Paste the full job description, including required skills…"
                  className="min-h-[240px]"
                />
              )}

              <div className="flex gap-3">
                <Button onClick={saveJd} loading={jdSaving}>
                  Save description
                </Button>
                <Button variant="secondary" onClick={() => setJdEditing(false)}>
                  Cancel
                </Button>
              </div>
            </div>
          ) : (
            !job.jd_filename && (
              <p className="whitespace-pre-wrap text-base text-slate-300 line-clamp-6">
                {job.description_text}
              </p>
            )
          )}

          {jdViewing && jdPreviewUrl && !jdEditing && (
            <iframe
              src={jdPreviewUrl}
              title="Job description preview"
              className="h-[600px] w-full rounded-xl bg-white"
            />
          )}
        </Panel>

        <Panel className="space-y-4 p-7">
          <div>
            <h2 className="font-display text-xl font-semibold text-white">Add resumes</h2>
            <p className="mt-1 text-base text-slate-400">
              Upload as many PDFs as you like. Each is queued, parsed and scored against this job.
            </p>
          </div>

          <Dropzone
            label="Upload resume PDFs"
            hint="Drag and drop multiple PDFs here, or click to browse"
            multiple
            files={files}
            onChange={setFiles}
          />

          {rejections.length > 0 && (
            <Alert tone="warning">
              <div className="font-medium">
                {rejections.length} file{rejections.length > 1 ? "s were" : " was"} not accepted
              </div>
              <ul className="mt-1 space-y-0.5 text-sm">
                {rejections.map((rejection) => (
                  <li key={rejection.filename}>
                    <span className="font-medium">{rejection.filename}</span> — {rejection.reason}
                  </li>
                ))}
              </ul>
            </Alert>
          )}

          {files.length > 0 && (
            <Button onClick={upload} loading={uploading}>
              Upload and analyse {files.length} resume{files.length > 1 ? "s" : ""}
            </Button>
          )}
        </Panel>

        <Panel className="space-y-4 p-7">
          <div className="flex items-baseline justify-between">
            <div>
              <h2 className="font-display text-xl font-semibold text-white">
                Selection threshold
              </h2>
              <p className="mt-1 text-base text-slate-400">
                {passing.length} of {job.counts.completed} analysed candidate
                {job.counts.completed === 1 ? "" : "s"} qualify at this score.
              </p>
            </div>
            <span className={`font-display text-4xl font-bold ${scoreTone(threshold)}`}>
              {threshold}%
            </span>
          </div>

          <input
            type="range"
            min={0}
            max={100}
            step={1}
            value={threshold}
            onChange={(event) => {
              thresholdTouched.current = true;
              setThreshold(Number(event.target.value));
            }}
            className="h-2 w-full accent-accent-500"
          />

          {dirty && (
            <div className="flex items-center gap-4">
              <Button onClick={saveThreshold} loading={savingThreshold}>
                Save as the job default
              </Button>
              <button
                onClick={() => {
                  thresholdTouched.current = false;
                  setThreshold(job.shortlist_threshold);
                }}
                className="text-base text-slate-400 hover:text-white"
              >
                Reset to {job.shortlist_threshold.toFixed(0)}%
              </button>
            </div>
          )}

          {!dirty && job.counts.completed > 0 && (
            <div className="flex items-center gap-4 border-t border-white/5 pt-4">
              <Button variant="secondary" onClick={retag} loading={retagging}>
                <RefreshCw className="h-5 w-5" />
                Retag {job.counts.completed} analysed candidate
                {job.counts.completed === 1 ? "" : "s"}
              </Button>
              <span className="text-sm text-slate-500">
                Recomputes recommendations at {job.shortlist_threshold.toFixed(0)}% without
                re-running analysis.
              </span>
            </div>
          )}
        </Panel>

        <Panel>
          <div className="flex items-center justify-between border-b border-white/5 px-7 py-5">
            <h2 className="font-display text-xl font-semibold text-white">Candidates</h2>
            <div className="flex items-center gap-4">
              {working > 0 && (
                <span className="flex items-center gap-2 text-sm text-accent-100">
                  <RefreshCw className="h-4 w-4 animate-spin" />
                  Analysing {working}…
                </span>
              )}
              {candidates.length > 0 && (
                <Button variant="secondary" onClick={reanalyseAll} loading={reanalysingAll}>
                  <RefreshCw className="h-5 w-5" />
                  Re-analyse all
                </Button>
              )}
            </div>
          </div>

          {candidates.length === 0 ? (
            <EmptyState
              icon={<Users className="h-12 w-12" />}
              title="No candidates yet"
              description="Upload resume PDFs above. They are queued immediately and scored in the background."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[960px] text-base">
                <thead>
                  <tr className="border-b border-white/5 text-left text-sm uppercase tracking-wide text-slate-500">
                    <th className="px-7 py-4 font-medium">#</th>
                    <th className="px-4 py-4 font-medium">Candidate</th>
                    <th className="px-4 py-4 font-medium">Current role</th>
                    <th className="px-4 py-4 font-medium">Score</th>
                    <th className="px-4 py-4 font-medium">Recommendation</th>
                    <th className="px-4 py-4 font-medium">Status</th>
                    <th className="px-7 py-4 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {candidates.map((candidate, index) => {
                    const qualifies =
                      candidate.overall_score !== null && candidate.overall_score >= threshold;
                    return (
                      <tr
                        key={candidate.id}
                        className={`transition-colors hover:bg-white/[0.03] ${
                          qualifies ? "bg-accent-500/[0.04]" : ""
                        }`}
                      >
                        <td className="px-7 py-4 text-slate-500">{index + 1}</td>

                        <td className="px-4 py-4">
                          <Link
                            href={`/candidates/${candidate.id}`}
                            className="font-medium text-white hover:text-accent-500"
                          >
                            {candidate.full_name ?? candidate.original_filename}
                          </Link>
                          <div className="mt-0.5 flex items-center gap-2 text-sm text-slate-500">
                            {candidate.email ? (
                              <span className="truncate">{candidate.email}</span>
                            ) : (
                              candidate.status === "completed" &&
                              (candidate.llm_available === false ? (
                                <span className="text-sand-500">AI review unavailable</span>
                              ) : (
                                <span className="text-sand-500">No email found</span>
                              ))
                            )}
                          </div>
                        </td>

                        <td className="px-4 py-4 text-slate-300">
                          {candidate.current_title ?? "—"}
                          {candidate.current_company && (
                            <div className="text-sm text-slate-500">
                              {candidate.current_company}
                            </div>
                          )}
                        </td>

                        <td className="px-4 py-4">
                          {candidate.overall_score === null ? (
                            <span className="text-slate-600">—</span>
                          ) : (
                            <span
                              className={`font-display text-xl font-bold ${scoreTone(
                                candidate.overall_score,
                              )}`}
                            >
                              {candidate.overall_score.toFixed(1)}%
                            </span>
                          )}
                        </td>

                        <td className="px-4 py-4">
                          {candidate.recommendation ? (
                            <span
                              className={`rounded-md border px-2.5 py-1 text-sm font-medium ${recommendationTone(
                                candidate.recommendation,
                              )}`}
                            >
                              {candidate.recommendation}
                            </span>
                          ) : (
                            <span className="text-slate-600">—</span>
                          )}
                        </td>

                        <td className="px-4 py-4">
                          <StatusPill status={candidate.status} />
                          {candidate.failure_reason && (
                            <Tooltip label={candidate.failure_reason}>
                              <div className="mt-1 line-clamp-2 max-w-full text-sm text-rose-300 sm:max-w-[200px] lg:max-w-[280px]">
                                {candidate.failure_reason}
                              </div>
                            </Tooltip>
                          )}
                        </td>

                        <td className="px-7 py-4">
                          <div className="flex items-center justify-end gap-1">
                            <Tooltip label="View resume and analysis">
                              <Link href={`/candidates/${candidate.id}`}>
                                <button
                                  aria-label="View resume and analysis"
                                  className="rounded-lg p-2.5 text-slate-400 hover:bg-white/5 hover:text-white"
                                >
                                  <FileText className="h-5 w-5" />
                                </button>
                              </Link>
                            </Tooltip>
                            <Tooltip label="Re-analyse">
                              <button
                                onClick={() => reanalyse(candidate.id)}
                                disabled={candidate.status === "processing"}
                                aria-label="Re-analyse"
                                className="rounded-lg p-2.5 text-slate-400 hover:bg-white/5 hover:text-white disabled:opacity-30"
                              >
                                <RefreshCw className="h-5 w-5" />
                              </button>
                            </Tooltip>
                            <Tooltip label="Remove">
                              <button
                                onClick={() => removeCandidate(candidate.id)}
                                aria-label="Remove"
                                className="rounded-lg p-2.5 text-slate-400 hover:bg-rose-500/10 hover:text-rose-300"
                              >
                                <Trash2 className="h-5 w-5" />
                              </button>
                            </Tooltip>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Panel>

        <p className="text-sm text-slate-600">
          Last refreshed {formatDateTime(new Date().toISOString())}
        </p>
      </div>
    </AppShell>
  );
}
