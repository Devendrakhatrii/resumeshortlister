import { AppShell } from "@/components/app-shell";
import { DashboardCharts } from "@/components/dashboard-charts";
import { StatCard } from "@/components/stat-card";
import { fetchDashboardSummary } from "@/lib/api";

export default async function DashboardPage() {
  const summary = await fetchDashboardSummary().catch(() => null);

  const stats = summary
    ? [
        {
          label: "Total Jobs",
          value: summary.total_jobs,
          detail: "Active job descriptions in review",
        },
        {
          label: "Total Candidates",
          value: summary.total_candidates,
          detail: "Uploaded PDFs across all jobs",
        },
        {
          label: "Shortlisted Candidates",
          value: summary.shortlisted_candidates,
          detail: "Reached Top K and Gemini review",
        },
        {
          label: "Average Match Score",
          value: `${summary.average_match_score.toFixed(1)}%`,
          detail: "Weighted score across evaluations",
        },
      ]
    : [
        {
          label: "Total Jobs",
          value: 0,
          detail: "API unavailable",
        },
        {
          label: "Total Candidates",
          value: 0,
          detail: "API unavailable",
        },
        {
          label: "Shortlisted Candidates",
          value: 0,
          detail: "API unavailable",
        },
        {
          label: "Average Match Score",
          value: "0.0%",
          detail: "API unavailable",
        },
      ];

  return (
    <AppShell>
      <div className="space-y-8">
        <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {stats.map((item) => (
            <StatCard
              key={item.label}
              label={item.label}
              value={item.value}
              detail={item.detail}
            />
          ))}
        </section>
        <DashboardCharts />
      </div>
    </AppShell>
  );
}
