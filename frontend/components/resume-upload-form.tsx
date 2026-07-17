"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";

import { uploadResumes } from "@/lib/api";

const uploadSchema = z.object({
  candidate_name: z.string().min(2),
  email: z.string().email().optional().or(z.literal("")),
  phone: z.string().optional().or(z.literal("")),
  files: z
    .any()
    .refine((value) => value instanceof FileList && value.length > 0, {
      message: "Select at least one PDF",
    }),
});

type UploadFormValues = z.infer<typeof uploadSchema>;

export function ResumeUploadForm({ jobId }: { jobId: number }) {
  const router = useRouter();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<UploadFormValues>({ resolver: zodResolver(uploadSchema) });

  const onSubmit = async (values: UploadFormValues) => {
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      await uploadResumes(jobId, {
        candidate_name: values.candidate_name,
        email: values.email || undefined,
        phone: values.phone || undefined,
        files: values.files,
      });
      setSuccessMessage("Resumes uploaded successfully.");
      router.refresh();
    } catch {
      setErrorMessage("Failed to upload the resume PDFs.");
    }
  };

  return (
    <form className="space-y-5" onSubmit={handleSubmit(onSubmit)}>
      <div>
        <label
          className="mb-2 block text-sm text-slate-300"
          htmlFor="candidate_name"
        >
          Candidate name
        </label>
        <input
          id="candidate_name"
          className="w-full rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-white outline-none transition placeholder:text-slate-500 focus:border-accent-100"
          placeholder="Aarya Patel"
          {...register("candidate_name")}
        />
        {errors.candidate_name ? (
          <p className="mt-2 text-sm text-rose-300">
            {errors.candidate_name.message}
          </p>
        ) : null}
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div>
          <label className="mb-2 block text-sm text-slate-300" htmlFor="email">
            Email
          </label>
          <input
            id="email"
            className="w-full rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-white outline-none transition placeholder:text-slate-500 focus:border-accent-100"
            placeholder="candidate@example.com"
            {...register("email")}
          />
          {errors.email ? (
            <p className="mt-2 text-sm text-rose-300">{errors.email.message}</p>
          ) : null}
        </div>

        <div>
          <label className="mb-2 block text-sm text-slate-300" htmlFor="phone">
            Phone
          </label>
          <input
            id="phone"
            className="w-full rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-white outline-none transition placeholder:text-slate-500 focus:border-accent-100"
            placeholder="+91 90000 00000"
            {...register("phone")}
          />
        </div>
      </div>

      <div>
        <label className="mb-2 block text-sm text-slate-300" htmlFor="files">
          Resume PDFs
        </label>
        <input
          id="files"
          type="file"
          accept="application/pdf"
          multiple
          className="block w-full rounded-2xl border border-dashed border-white/15 bg-white/5 px-4 py-3 text-sm text-slate-300 file:mr-4 file:rounded-full file:border-0 file:bg-accent-500 file:px-4 file:py-2 file:text-sm file:font-semibold file:text-white"
          {...register("files")}
        />
        {errors.files ? (
          <p className="mt-2 text-sm text-rose-300">
            {errors.files.message as string}
          </p>
        ) : null}
      </div>

      {errorMessage ? (
        <p className="text-sm text-rose-300">{errorMessage}</p>
      ) : null}
      {successMessage ? (
        <p className="text-sm text-emerald-300">{successMessage}</p>
      ) : null}

      <button
        type="submit"
        disabled={isSubmitting}
        className="rounded-full bg-accent-500 px-6 py-3 font-semibold text-white transition hover:bg-accent-600 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {isSubmitting ? "Uploading..." : "Upload resumes"}
      </button>
    </form>
  );
}
