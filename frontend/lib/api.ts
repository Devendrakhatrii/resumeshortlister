import axios from "axios";

import type {
  DashboardSummary,
  Evaluation,
  Job,
  JobCreatePayload,
  JobUpdatePayload,
  Resume,
  UploadResumesPayload,
} from "@/lib/types";

const api = axios.create({
  baseURL: process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8000",
  headers: {
    "Content-Type": "application/json",
  },
});

export async function fetchJobs(): Promise<Job[]> {
  const response = await api.get<Job[]>("/jobs");
  return response.data;
}

export async function fetchDashboardSummary(): Promise<DashboardSummary> {
  const response = await api.get<DashboardSummary>("/dashboard/summary");
  return response.data;
}

export async function fetchJob(jobId: number): Promise<Job> {
  const response = await api.get<Job>(`/jobs/${jobId}`);
  return response.data;
}

export async function fetchResults(jobId: number): Promise<Evaluation[]> {
  const response = await api.get<{ results: Evaluation[] }>(
    `/jobs/${jobId}/results`,
  );
  return response.data.results;
}

export async function createJob(payload: JobCreatePayload): Promise<Job> {
  const response = await api.post<Job>("/jobs", payload);
  return response.data;
}

export async function updateJob(
  jobId: number,
  payload: JobUpdatePayload,
): Promise<Job> {
  const response = await api.put<Job>(`/jobs/${jobId}`, payload);
  return response.data;
}

export async function deleteJob(jobId: number): Promise<void> {
  await api.delete(`/jobs/${jobId}`);
}

export async function uploadResumes(
  jobId: number,
  payload: UploadResumesPayload,
) {
  const formData = new FormData();
  formData.append("candidate_name", payload.candidate_name);
  if (payload.email) {
    formData.append("email", payload.email);
  }
  if (payload.phone) {
    formData.append("phone", payload.phone);
  }

  Array.from(payload.files).forEach((file) => {
    formData.append("files", file);
  });

  const response = await api.post(`/jobs/${jobId}/upload-resumes`, formData, {
    headers: { "Content-Type": "multipart/form-data" },
  });
  return response.data;
}

export async function evaluateJob(jobId: number) {
  const response = await api.post(`/jobs/${jobId}/evaluate`);
  return response.data as {
    job_id: number;
    processed: number;
    shortlisted: number;
    top_k: number;
  };
}

export async function fetchResume(resumeId: number): Promise<Resume> {
  const response = await api.get<Resume>(`/resume/${resumeId}`);
  return response.data;
}

export default api;
