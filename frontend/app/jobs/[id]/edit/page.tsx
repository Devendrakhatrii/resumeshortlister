import { notFound } from "next/navigation";

import { AppShell } from "@/components/app-shell";
import { JobEditForm } from "@/components/job-edit-form";
import { fetchJob } from "@/lib/api";

export default async function EditJobPage({
  params,
}: {
  params: { id: string };
}) {
  const jobId = Number(params.id);

  if (Number.isNaN(jobId)) {
    notFound();
  }

  const job = await fetchJob(jobId).catch(() => null);
  if (!job) {
    notFound();
  }

  return (
    <AppShell>
      <section className="glass-panel rounded-[2rem] p-6 sm:p-8">
        <p className="text-sm text-slate-400">Edit job</p>
        <h2 className="mt-2 font-display text-3xl font-semibold text-white">
          Update job description
        </h2>
        <div className="mt-8 max-w-3xl">
          <JobEditForm job={job} />
        </div>
      </section>
    </AppShell>
  );
}
