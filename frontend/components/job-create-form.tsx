"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";

import api, { createJob } from "@/lib/api";

const jobSchema = z.object({
  title: z.string().min(2).max(255),
  description: z.string().min(10),
});

type JobFormValues = z.infer<typeof jobSchema>;

export function JobCreateForm() {
  const router = useRouter();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<JobFormValues>({ resolver: zodResolver(jobSchema) });

  const onSubmit = async (values: JobFormValues) => {
    setErrorMessage(null);
    try {
      const job = await createJob(values);
      router.push(`/jobs/${job.id}`);
      router.refresh();
    } catch {
      setErrorMessage("Failed to create the job description.");
    }
  };

  return (
    <form className="space-y-5" onSubmit={handleSubmit(onSubmit)}>
      <div>
        <label className="mb-2 block text-sm text-slate-300" htmlFor="title">
          Job title
        </label>
        <input
          id="title"
          className="w-full rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-white outline-none transition placeholder:text-slate-500 focus:border-accent-100"
          placeholder="Frontend Developer Intern"
          {...register("title")}
        />
        {errors.title ? (
          <p className="mt-2 text-sm text-rose-300">{errors.title.message}</p>
        ) : null}
      </div>

      <div>
        <label
          className="mb-2 block text-sm text-slate-300"
          htmlFor="description"
        >
          Job description
        </label>
        <textarea
          id="description"
          rows={8}
          className="w-full rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-white outline-none transition placeholder:text-slate-500 focus:border-accent-100"
          placeholder="Describe the role, skills, required experience, and responsibilities."
          {...register("description")}
        />
        {errors.description ? (
          <p className="mt-2 text-sm text-rose-300">
            {errors.description.message}
          </p>
        ) : null}
      </div>

      {errorMessage ? (
        <p className="text-sm text-rose-300">{errorMessage}</p>
      ) : null}

      <button
        type="submit"
        disabled={isSubmitting}
        className="rounded-full bg-accent-500 px-6 py-3 font-semibold text-white transition hover:bg-accent-600 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {isSubmitting ? "Creating..." : "Create job"}
      </button>
    </form>
  );
}
