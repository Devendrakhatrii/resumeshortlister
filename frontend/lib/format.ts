export function formatDate(value: string | null | undefined): string {
  if (!value) return "—";
  return new Date(value).toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return "—";
  return new Date(value).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/** Shared score-to-colour mapping, so a score reads the same everywhere. */
export function scoreTone(score: number | null | undefined): string {
  if (score === null || score === undefined) return "text-slate-400";
  if (score >= 80) return "text-emerald-400";
  if (score >= 65) return "text-accent-500";
  if (score >= 45) return "text-sand-500";
  return "text-rose-400";
}

export function recommendationTone(recommendation: string | null | undefined): string {
  switch (recommendation) {
    case "Strong Hire":
      return "bg-emerald-500/10 text-emerald-300 border-emerald-500/30";
    case "Hire":
      return "bg-accent-500/10 text-accent-100 border-accent-500/30";
    case "No Hire":
      return "bg-rose-500/10 text-rose-300 border-rose-500/30";
    default:
      return "bg-sand-500/10 text-sand-100 border-sand-500/30";
  }
}
