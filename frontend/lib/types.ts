export type JobStatus = "draft" | "active" | "closed";
export type CandidateStatus = "pending" | "processing" | "completed" | "failed";
export type DeliveryStatus = "pending" | "sent" | "failed";

export interface User {
  id: number;
  email: string;
  full_name: string;
  company_name: string | null;
  created_at: string;
}

export interface TokenResponse {
  access_token: string;
  token_type: string;
  user: User;
}

export interface PipelineCounts {
  total: number;
  pending: number;
  processing: number;
  completed: number;
  failed: number;
}

export interface Job {
  id: number;
  title: string;
  department: string | null;
  location: string | null;
  employment_type: string | null;
  status: JobStatus;
  shortlist_threshold: number;
  jd_filename: string | null;
  created_at: string;
  updated_at: string;
}

export interface JobListItem extends Job {
  candidate_count: number;
  completed_count: number;
  above_threshold_count: number;
  shortlist_count: number;
}

export interface JobDetail extends Job {
  description_text: string;
  counts: PipelineCounts;
  above_threshold_count: number;
  shortlist_count: number;
}

export interface Evaluation {
  id: number;
  semantic_score: number;
  skill_score: number;
  gemini_score: number;
  overall_score: number;
  recommendation: string;
  experience_score: number;
  education_score: number;
  skills_score: number;
  matching_skills: string[];
  missing_skills: string[];
  strengths: string[];
  weaknesses: string[];
  section_scores: Record<string, number>;
  summary: string;
  model_version: string;
  llm_available: boolean;
  created_at: string;
}

export interface Candidate {
  id: number;
  job_id: number;
  full_name: string | null;
  email: string | null;
  phone: string | null;
  location: string | null;
  linkedin_url: string | null;
  github_url: string | null;
  current_title: string | null;
  current_company: string | null;
  total_experience_years: number | null;
  highest_education: string | null;
  original_filename: string;
  file_size: number;
  page_count: number | null;
  status: CandidateStatus;
  failure_reason: string | null;
  created_at: string;
}

export interface CandidateListItem extends Candidate {
  overall_score: number | null;
  recommendation: string | null;
  evaluated_at: string | null;
  above_threshold: boolean;
  llm_available: boolean | null;
}

export interface CandidateDetail extends Candidate {
  job_title: string;
  shortlist_threshold: number;
  latest_evaluation: Evaluation | null;
}

export interface UploadRejection {
  filename: string;
  reason: string;
}

export interface UploadResult {
  accepted: Candidate[];
  rejected: UploadRejection[];
  queued: number;
}

export interface ShortlistCandidate {
  rank: number;
  candidate_id: number;
  full_name: string | null;
  email: string | null;
  current_title: string | null;
  overall_score: number;
  recommendation: string;
  has_email: boolean;
}

export interface ShortlistPreview {
  threshold: number;
  top_n: number | null;
  evaluated_count: number;
  passed_threshold_count: number;
  selected_count: number;
  excluded_by_top_n: number;
  excluded_by_missing_email: number;
  candidates: ShortlistCandidate[];
}

export interface Shortlist {
  id: number;
  job_id: number;
  name: string;
  threshold_used: number;
  top_n: number | null;
  candidate_count: number;
  passed_threshold_count: number;
  created_at: string;
}

export interface ShortlistEntry {
  id: number;
  rank: number;
  candidate_id: number;
  full_name: string | null;
  email: string | null;
  current_title: string | null;
  score_at_selection: number;
  delivery_status: DeliveryStatus | null;
  delivery_error: string | null;
  sent_at: string | null;
}

export interface ShortlistDetail extends Shortlist {
  job_title: string;
  entries: ShortlistEntry[];
  notified_count: number;
}

export interface NotifyResult {
  queued: number;
  skipped: UploadRejection[];
}

export interface ScoreBucket {
  label: string;
  count: number;
}

export interface DashboardStats {
  total_jobs: number;
  active_jobs: number;
  total_candidates: number;
  evaluated_candidates: number;
  failed_candidates: number;
  shortlisted_candidates: number;
  emails_sent: number;
  average_score: number | null;
  score_distribution: ScoreBucket[];
  recent_jobs: JobListItem[];
}
