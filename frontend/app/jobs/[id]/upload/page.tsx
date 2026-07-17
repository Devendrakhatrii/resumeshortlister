import { AppShell } from "@/components/app-shell";
import { ResumeUploadForm } from "@/components/resume-upload-form";

export default function UploadResumesPage({
  params,
}: {
  params: { id: string };
}) {
  const jobId = Number(params.id);

  return (
    <AppShell>
      <section className="glass-panel rounded-[2rem] p-6 sm:p-8">
        <p className="text-sm text-slate-400">Resume upload</p>
        <h2 className="mt-2 font-display text-3xl font-semibold text-white">
          Upload multiple resume PDFs
        </h2>
        <p className="mt-4 max-w-2xl text-slate-300">
          Wire this page to the API service to submit candidate details and
          attach one or more PDFs for job #{params.id}.
        </p>
        <div className="mt-8 max-w-3xl">
          {Number.isFinite(jobId) ? (
            <ResumeUploadForm jobId={jobId} />
          ) : (
            <div className="rounded-3xl border border-dashed border-white/15 bg-white/5 p-8 text-sm text-slate-300">
              Invalid job identifier.
            </div>
          )}
        </div>
      </section>
    </AppShell>
  );
}
