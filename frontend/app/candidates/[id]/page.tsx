"use client";

import {
  CheckCircle2,
  ChevronLeft,
  Github,
  Linkedin,
  Mail,
  MapPin,
  Phone,
  RefreshCw,
  XCircle,
} from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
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
import { Alert, Button, Panel, Spinner, StatusPill } from "@/components/ui";
import { api } from "@/lib/api";
import { formatDateTime, recommendationTone, scoreTone } from "@/lib/format";
import type { CandidateDetail, Evaluation } from "@/lib/types";

export default function CandidatePage() {
  const params = useParams<{ id: string }>();
  const candidateId = Number(params.id);

  const [candidate, setCandidate] = useState<CandidateDetail | null>(null);
  const [history, setHistory] = useState<Evaluation[]>([]);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);

  const load = useCallback(async () => {
    const [detail, evaluations] = await Promise.all([
      api.getCandidate(candidateId),
      api.candidateHistory(candidateId),
    ]);
    setCandidate(detail);
    setHistory(evaluations);
  }, [candidateId]);

  useEffect(() => {
    load()
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load candidate"))
      .finally(() => setLoaded(true));
  }, [load]);

  // The preview token is short-lived and separate from the session token, because
  // an <iframe> request cannot carry an Authorization header.
  useEffect(() => {
    api
      .fileToken(candidateId)
      .then(({ token }) => setPreviewUrl(api.fileUrl(candidateId, token)))
      .catch(() => setPreviewUrl(null));
  }, [candidateId]);

  useEffect(() => {
    if (!candidate) return;
    if (candidate.status !== "pending" && candidate.status !== "processing") return;
    const timer = setInterval(() => load().catch(() => undefined), 4000);
    return () => clearInterval(timer);
  }, [candidate, load]);

  const reanalyse = async () => {
    await api.reevaluate(candidateId);
    await load();
  };

  if (!loaded) {
    return (
      <AppShell>
        <Spinner />
      </AppShell>
    );
  }

  if (!candidate) {
    return (
      <AppShell>
        <Alert>{error ?? "Candidate not found"}</Alert>
      </AppShell>
    );
  }

  const evaluation = candidate.latest_evaluation;
  const contact = [
    { icon: Mail, value: candidate.email, href: candidate.email ? `mailto:${candidate.email}` : null },
    { icon: Phone, value: candidate.phone, href: null },
    { icon: MapPin, value: candidate.location, href: null },
    { icon: Linkedin, value: candidate.linkedin_url, href: candidate.linkedin_url },
    { icon: Github, value: candidate.github_url, href: candidate.github_url },
  ].filter((item) => item.value);

  return (
    <AppShell>
      <div className="space-y-6">
        <div>
          <Link
            href={`/jobs/${candidate.job_id}`}
            className="inline-flex items-center gap-1 text-sm text-slate-400 hover:text-white"
          >
            <ChevronLeft className="h-4 w-4" />
            {candidate.job_title}
          </Link>

          <div className="mt-2 flex flex-wrap items-start justify-between gap-4">
            <div>
              <h1 className="font-display text-2xl font-bold text-white">
                {candidate.full_name ?? candidate.original_filename}
              </h1>
              <p className="mt-1 text-sm text-slate-400">
                {[candidate.current_title, candidate.current_company].filter(Boolean).join(" at ") ||
                  "Role not detected"}
                {candidate.total_experience_years !== null &&
                  ` · ${candidate.total_experience_years} yrs experience`}
              </p>
            </div>
            <div className="flex items-center gap-3">
              <StatusPill status={candidate.status} />
              <Button
                variant="secondary"
                onClick={reanalyse}
                disabled={candidate.status === "processing"}
              >
                <RefreshCw className="h-4 w-4" />
                Re-analyse
              </Button>
            </div>
          </div>
        </div>

        {error && <Alert>{error}</Alert>}

        {candidate.status === "failed" && candidate.failure_reason && (
          <Alert>
            <div className="font-medium">This resume could not be analysed</div>
            <p>{candidate.failure_reason}</p>
          </Alert>
        )}

        {evaluation && !evaluation.llm_available && (
          <Alert tone="warning">
            <div className="font-medium">AI review unavailable for this run</div>
            <p>
              The score below reflects semantic match and required-skill coverage only —
              Gemini couldn&apos;t be reached (quota or outage), so contact details,
              strengths/weaknesses and the narrative summary were not extracted. This isn&apos;t
              necessarily the resume&apos;s fault: re-analyse once the AI service is back to get
              the full picture.
            </p>
          </Alert>
        )}

        <div className="grid gap-6 lg:grid-cols-2">
          {/* Resume preview */}
          <Panel className="flex flex-col overflow-hidden">
            <div className="flex items-center justify-between border-b border-white/5 px-6 py-4">
              <h2 className="font-display text-lg font-semibold text-white">Resume</h2>
              <span className="text-xs text-slate-500">
                {candidate.original_filename}
                {candidate.page_count ? ` · ${candidate.page_count} page${candidate.page_count > 1 ? "s" : ""}` : ""}
              </span>
            </div>
            {previewUrl ? (
              <iframe
                src={previewUrl}
                title="Resume preview"
                className="h-[720px] w-full bg-white"
              />
            ) : (
              <div className="flex h-[720px] items-center justify-center text-sm text-slate-500">
                Preview unavailable
              </div>
            )}
          </Panel>

          {/* Analysis */}
          <div className="space-y-6">
            {contact.length > 0 && (
              <Panel className="p-6">
                <h2 className="font-display text-lg font-semibold text-white">Contact details</h2>
                <p className="mt-1 text-xs text-slate-500">Extracted from the resume.</p>
                <ul className="mt-4 space-y-2">
                  {contact.map(({ icon: Icon, value, href }) => (
                    <li key={value} className="flex items-center gap-2.5 text-sm">
                      <Icon className="h-4 w-4 shrink-0 text-slate-500" />
                      {href ? (
                        <a
                          href={href}
                          target="_blank"
                          rel="noreferrer"
                          className="truncate text-accent-100 hover:text-accent-500"
                        >
                          {value}
                        </a>
                      ) : (
                        <span className="truncate text-slate-200">{value}</span>
                      )}
                    </li>
                  ))}
                </ul>
                {candidate.highest_education && (
                  <div className="mt-4 border-t border-white/5 pt-4">
                    <div className="text-xs text-slate-500">Highest education</div>
                    <div className="mt-0.5 text-sm text-slate-200">
                      {candidate.highest_education}
                    </div>
                  </div>
                )}
              </Panel>
            )}

            {evaluation ? (
              <>
                <Panel className="p-6">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <div className="text-sm font-medium text-slate-400">Overall match</div>
                      <div
                        className={`font-display text-5xl font-bold ${scoreTone(
                          evaluation.overall_score,
                        )}`}
                      >
                        {evaluation.overall_score.toFixed(1)}%
                      </div>
                      <div className="mt-1 text-xs text-slate-500">
                        Threshold for this job is {candidate.shortlist_threshold.toFixed(0)}%
                      </div>
                    </div>
                    <span
                      className={`rounded-lg border px-3 py-1.5 text-sm font-semibold ${recommendationTone(
                        evaluation.recommendation,
                      )}`}
                    >
                      {evaluation.recommendation}
                    </span>
                  </div>

                  <div className="mt-6 grid grid-cols-3 gap-3 border-t border-white/5 pt-4">
                    {[
                      { label: "Semantic", value: evaluation.semantic_score, hint: "Cross-encoder" },
                      { label: "Skills", value: evaluation.skill_score, hint: "Keyword coverage" },
                      { label: "AI review", value: evaluation.gemini_score, hint: "Gemini" },
                    ].map((item) => (
                      <div key={item.label}>
                        <div className="text-xs text-slate-500">{item.label}</div>
                        <div className={`font-display text-xl font-bold ${scoreTone(item.value)}`}>
                          {item.value.toFixed(0)}%
                        </div>
                        <div className="text-[10px] text-slate-600">{item.hint}</div>
                      </div>
                    ))}
                  </div>
                </Panel>

                <Panel className="p-6">
                  <h2 className="font-display text-lg font-semibold text-white">Summary</h2>
                  <p className="mt-2 text-sm leading-relaxed text-slate-300">
                    {evaluation.summary}
                  </p>
                </Panel>

                <Panel className="p-6">
                  <h2 className="font-display text-lg font-semibold text-white">
                    Category breakdown
                  </h2>
                  <div className="mt-4 h-56">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={[
                          { name: "Experience", score: evaluation.experience_score },
                          { name: "Education", score: evaluation.education_score },
                          { name: "Skills", score: evaluation.skills_score },
                        ]}
                        margin={{ top: 8, right: 8, left: -24, bottom: 0 }}
                      >
                        <CartesianGrid
                          strokeDasharray="3 3"
                          vertical={false}
                          stroke="rgba(255,255,255,0.06)"
                        />
                        <XAxis
                          dataKey="name"
                          axisLine={false}
                          tickLine={false}
                          tick={{ fill: "#8494a8", fontSize: 12 }}
                        />
                        <YAxis
                          domain={[0, 100]}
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
                        <Bar dataKey="score" fill="#20b7a8" radius={[6, 6, 0, 0]} maxBarSize={56} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </Panel>

                <Panel className="space-y-5 p-6">
                  {evaluation.matching_skills.length > 0 && (
                    <div>
                      <h3 className="flex items-center gap-1.5 text-sm font-semibold text-white">
                        <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                        Matching skills
                      </h3>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {evaluation.matching_skills.map((skill) => (
                          <span
                            key={skill}
                            className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-xs text-emerald-300"
                          >
                            {skill}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {evaluation.missing_skills.length > 0 && (
                    <div>
                      <h3 className="flex items-center gap-1.5 text-sm font-semibold text-white">
                        <XCircle className="h-4 w-4 text-rose-400" />
                        Missing skills
                      </h3>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {evaluation.missing_skills.map((skill) => (
                          <span
                            key={skill}
                            className="rounded-md border border-rose-500/30 bg-rose-500/10 px-2 py-0.5 text-xs text-rose-300"
                          >
                            {skill}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {evaluation.strengths.length > 0 && (
                    <div>
                      <h3 className="text-sm font-semibold text-white">Strengths</h3>
                      <ul className="mt-2 space-y-1.5">
                        {evaluation.strengths.map((item, index) => (
                          <li key={index} className="flex gap-2 text-sm text-slate-300">
                            <span className="text-emerald-400">•</span>
                            {item}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {evaluation.weaknesses.length > 0 && (
                    <div>
                      <h3 className="text-sm font-semibold text-white">Weaknesses</h3>
                      <ul className="mt-2 space-y-1.5">
                        {evaluation.weaknesses.map((item, index) => (
                          <li key={index} className="flex gap-2 text-sm text-slate-300">
                            <span className="text-rose-400">•</span>
                            {item}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </Panel>

                {history.length > 1 && (
                  <Panel className="p-6">
                    <h2 className="font-display text-lg font-semibold text-white">
                      Analysis history
                    </h2>
                    <p className="mt-1 text-xs text-slate-500">
                      Evaluations are never overwritten, so earlier scores stay auditable.
                    </p>
                    <ul className="mt-4 divide-y divide-white/5">
                      {history.map((item) => (
                        <li key={item.id} className="flex items-center justify-between py-2.5">
                          <div>
                            <div className="text-sm text-slate-300">
                              {formatDateTime(item.created_at)}
                            </div>
                            <div className="text-xs text-slate-600">{item.model_version}</div>
                          </div>
                          <span className={`font-display font-bold ${scoreTone(item.overall_score)}`}>
                            {item.overall_score.toFixed(1)}%
                          </span>
                        </li>
                      ))}
                    </ul>
                  </Panel>
                )}
              </>
            ) : (
              candidate.status !== "failed" && (
                <Panel className="p-6">
                  <Spinner label="Waiting for the analysis to finish…" />
                </Panel>
              )
            )}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
