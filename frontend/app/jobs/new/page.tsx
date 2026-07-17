import { AppShell } from "@/components/app-shell";
import { JobCreateForm } from "@/components/job-create-form";

export default function NewJobPage() {
  return (
    <AppShell>
      <section className="glass-panel rounded-[2rem] p-6 sm:p-8">
        <p className="text-sm text-slate-400">Create job</p>
        <h2 className="mt-2 font-display text-3xl font-semibold text-white">
          Create a new job description
        </h2>
        <p className="mt-4 max-w-2xl text-slate-300">
          Add a role description that will be embedded, compared against
          uploaded resumes, and evaluated by Gemini after Top K filtering.
        </p>
        <div className="mt-8 max-w-3xl">
          <JobCreateForm />
        </div>
      </section>
    </AppShell>
  );
}
