import Link from "next/link";

export default function LandingPage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-7xl items-center px-4 py-10 sm:px-6 lg:px-8">
      <div className="grid w-full gap-8 lg:grid-cols-[1.2fr_0.8fr]">
        <section className="glass-panel rounded-[2rem] p-8 sm:p-10">
          <p className="text-xs uppercase tracking-[0.4em] text-accent-100">
            AI resume shortlisting
          </p>
          <h1 className="mt-5 max-w-3xl font-display text-5xl font-semibold leading-tight text-white sm:text-6xl">
            Rank resumes with embeddings first, then let Gemini explain the fit.
          </h1>
          <p className="mt-6 max-w-2xl text-lg leading-8 text-slate-300">
            A microservices-based recruiter dashboard for job descriptions,
            multi-PDF resume uploads, cosine similarity ranking, and structured
            AI evaluation.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              href="/dashboard"
              className="rounded-full bg-accent-500 px-6 py-3 font-semibold text-white transition hover:bg-accent-600"
            >
              Open dashboard
            </Link>
            <Link
              href="/jobs"
              className="rounded-full border border-white/15 bg-white/5 px-6 py-3 font-semibold text-white transition hover:bg-white/10"
            >
              View jobs
            </Link>
          </div>
          <div className="mt-10 grid gap-3 sm:grid-cols-3">
            {["Google embeddings", "pgvector ranking", "Gemini analysis"].map(
              (item) => (
                <div
                  key={item}
                  className="rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-slate-200"
                >
                  {item}
                </div>
              ),
            )}
          </div>
        </section>

        <aside className="glass-panel rounded-[2rem] p-8 sm:p-10">
          <h2 className="font-display text-2xl font-semibold text-white">
            What the system covers
          </h2>
          <ul className="mt-6 space-y-4 text-slate-300">
            <li>Job CRUD and resume uploads.</li>
            <li>Resume parsing and semantic matching.</li>
            <li>Top K shortlisting before Gemini analysis.</li>
            <li>Ranking, comparison, and export-ready results.</li>
          </ul>
          <div className="mt-8 rounded-3xl border border-white/10 bg-ink-900/70 p-5 text-sm text-slate-300">
            The scaffold is wired for extension, not a toy prototype: each
            service has a clear boundary, typed contracts, and Docker support.
          </div>
        </aside>
      </div>
    </main>
  );
}
