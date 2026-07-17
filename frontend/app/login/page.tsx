export default function LoginPage() {
  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-10">
      <section className="glass-panel w-full max-w-md rounded-[2rem] p-8 sm:p-10">
        <p className="text-xs uppercase tracking-[0.35em] text-accent-100">
          Authentication
        </p>
        <h1 className="mt-4 font-display text-3xl font-semibold text-white">
          Login
        </h1>
        <p className="mt-3 text-slate-300">
          Optional JWT login can be wired into the API service when you are
          ready.
        </p>
        <div className="mt-8 rounded-3xl border border-dashed border-white/15 bg-white/5 p-8 text-sm text-slate-300">
          Login form scaffold goes here.
        </div>
      </section>
    </main>
  );
}
