import type {
  CandidateDetail,
  CandidateListItem,
  CandidateStatus,
  DashboardStats,
  Evaluation,
  JobDetail,
  JobListItem,
  NotifyResult,
  Shortlist,
  ShortlistDetail,
  ShortlistPreview,
  TokenResponse,
  UploadResult,
  User,
} from "./types";

const BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8000";
const TOKEN_KEY = "resume_shortlisting_token";

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export function getToken(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string | null) {
  if (typeof window === "undefined") return;
  if (token) window.localStorage.setItem(TOKEN_KEY, token);
  else window.localStorage.removeItem(TOKEN_KEY);
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getToken();
  const headers = new Headers(init.headers);
  if (token) headers.set("Authorization", `Bearer ${token}`);
  if (init.body && !(init.body instanceof FormData)) {
    headers.set("Content-Type", "application/json");
  }

  let response: Response;
  try {
    response = await fetch(`${BASE_URL}${path}`, { ...init, headers });
  } catch {
    throw new ApiError("Cannot reach the API. Is the backend running?", 0);
  }

  if (response.status === 401) {
    setToken(null);
    if (typeof window !== "undefined" && !window.location.pathname.startsWith("/login")) {
      window.location.href = "/login";
    }
    throw new ApiError("Your session has expired. Please sign in again.", 401);
  }

  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    try {
      const body = await response.json();
      if (typeof body.detail === "string") message = body.detail;
      else if (Array.isArray(body.detail) && body.detail[0]?.msg) message = body.detail[0].msg;
    } catch {
      /* keep the generic message */
    }
    throw new ApiError(message, response.status);
  }

  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

const json = (body: unknown) => ({ body: JSON.stringify(body) });

export const api = {
  // auth
  register: (payload: {
    email: string;
    password: string;
    full_name: string;
    company_name?: string;
  }) => request<TokenResponse>("/auth/register", { method: "POST", ...json(payload) }),

  login: (payload: { email: string; password: string }) =>
    request<TokenResponse>("/auth/login", { method: "POST", ...json(payload) }),

  me: () => request<User>("/auth/me"),

  // jobs
  listJobs: () => request<JobListItem[]>("/jobs"),
  getJob: (id: number) => request<JobDetail>(`/jobs/${id}`),
  createJob: (form: FormData) => request<JobDetail>("/jobs", { method: "POST", body: form }),
  updateJob: (id: number, payload: Record<string, unknown>) =>
    request<JobDetail>(`/jobs/${id}`, { method: "PATCH", ...json(payload) }),
  deleteJob: (id: number) => request<void>(`/jobs/${id}`, { method: "DELETE" }),
  retagJob: (id: number) => request<JobDetail>(`/jobs/${id}/retag`, { method: "POST" }),
  updateJobDescription: (id: number, form: FormData) =>
    request<JobDetail>(`/jobs/${id}/jd`, { method: "PUT", body: form }),
  jdFileToken: (id: number) =>
    request<{ token: string; job_id: number }>(`/jobs/${id}/jd-token`),
  jdFileUrl: (id: number, token: string) =>
    `${BASE_URL}/jobs/${id}/jd-file?token=${encodeURIComponent(token)}`,

  // candidates
  uploadResumes: (jobId: number, files: File[]) => {
    const form = new FormData();
    files.forEach((file) => form.append("files", file));
    return request<UploadResult>(`/jobs/${jobId}/resumes`, { method: "POST", body: form });
  },
  listCandidates: (
    jobId: number,
    params: { status?: CandidateStatus; min_score?: number; sort?: string } = {},
  ) => {
    const query = new URLSearchParams();
    if (params.status) query.set("status", params.status);
    if (params.min_score !== undefined) query.set("min_score", String(params.min_score));
    if (params.sort) query.set("sort", params.sort);
    const suffix = query.toString() ? `?${query}` : "";
    return request<CandidateListItem[]>(`/jobs/${jobId}/candidates${suffix}`);
  },
  getCandidate: (id: number) => request<CandidateDetail>(`/candidates/${id}`),
  candidateHistory: (id: number) => request<Evaluation[]>(`/candidates/${id}/evaluations`),
  reevaluate: (id: number) => request<void>(`/candidates/${id}/reevaluate`, { method: "POST" }),
  reevaluateAll: (jobId: number) =>
    request<{ queued: number }>(`/jobs/${jobId}/candidates/reevaluate`, { method: "POST" }),
  deleteCandidate: (id: number) => request<void>(`/candidates/${id}`, { method: "DELETE" }),

  fileToken: (id: number) =>
    request<{ token: string; candidate_id: number }>(`/candidates/${id}/file-token`),
  fileUrl: (id: number, token: string) =>
    `${BASE_URL}/candidates/${id}/file?token=${encodeURIComponent(token)}`,

  // shortlists
  previewShortlist: (jobId: number, payload: { threshold: number; top_n: number | null }) =>
    request<ShortlistPreview>(`/jobs/${jobId}/shortlist/preview`, { method: "POST", ...json(payload) }),
  createShortlist: (
    jobId: number,
    payload: { threshold: number; top_n: number | null; name: string },
  ) => request<ShortlistDetail>(`/jobs/${jobId}/shortlist`, { method: "POST", ...json(payload) }),
  listShortlists: (jobId: number) => request<Shortlist[]>(`/jobs/${jobId}/shortlists`),
  getShortlist: (id: number) => request<ShortlistDetail>(`/shortlists/${id}`),
  notificationDefaults: () =>
    request<{ subject: string; body_template: string }>("/notification-defaults"),
  notify: (id: number, payload: { subject: string; body_template: string }) =>
    request<NotifyResult>(`/shortlists/${id}/notify`, { method: "POST", ...json(payload) }),
  notifyEntry: (
    shortlistId: number,
    entryId: number,
    payload: { subject: string; body_template: string },
  ) =>
    request<NotifyResult>(`/shortlists/${shortlistId}/entries/${entryId}/notify`, {
      method: "POST",
      ...json(payload),
    }),

  // dashboard
  stats: () => request<DashboardStats>("/dashboard/stats"),
};
