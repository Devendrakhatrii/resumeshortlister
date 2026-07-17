export type Job = {
  id: number;
  title: string;
  description: string;
  parsed_text?: string | null;
  embedding?: number[] | null;
  created_at?: string;
};

export type Resume = {
  id: number;
  job_id?: number | null;
  candidate_name: string;
  email?: string | null;
  phone?: string | null;
  pdf_path: string;
  parsed_text?: string | null;
  embedding?: number[] | null;
  uploaded_at?: string;
};

export type Evaluation = {
  id: number;
  job_id: number;
  resume_id: number;
  cosine_similarity: number;
  gemini_score: number;
  overall_score: number;
  recommendation: "Strong Hire" | "Hire" | "Review" | "No Hire";
  matching_skills: string[];
  missing_skills: string[];
  strengths: string[];
  weaknesses: string[];
  experience_score: number;
  education_score: number;
  skills_score: number;
  summary: string;
  created_at?: string;
};

export type DashboardSummary = {
  total_jobs: number;
  total_candidates: number;
  shortlisted_candidates: number;
  average_match_score: number;
  score_distribution: Array<{ label: string; count: number }>;
  recommendation_distribution: Array<{ label: string; count: number }>;
  top_skills: Array<{ label: string; count: number }>;
};

export type JobCreatePayload = {
  title: string;
  description: string;
};

export type JobUpdatePayload = Partial<JobCreatePayload>;

export type UploadResumesPayload = {
  candidate_name: string;
  email?: string;
  phone?: string;
  files: FileList | File[];
};
