"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { deleteJob } from "@/lib/api";

export function DeleteJobButton({ jobId }: { jobId: number }) {
  const router = useRouter();
  const [isDeleting, setIsDeleting] = useState(false);

  const handleDelete = async () => {
    const confirmed = window.confirm(
      "Delete this job and all related resumes and evaluations?",
    );
    if (!confirmed) {
      return;
    }

    setIsDeleting(true);
    try {
      await deleteJob(jobId);
      router.push("/jobs");
      router.refresh();
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <button
      type="button"
      onClick={handleDelete}
      disabled={isDeleting}
      className="rounded-full border border-rose-400/30 bg-rose-500/10 px-5 py-3 font-semibold text-rose-100 transition hover:bg-rose-500/20 disabled:cursor-not-allowed disabled:opacity-60"
    >
      {isDeleting ? "Deleting..." : "Delete job"}
    </button>
  );
}
