"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { AppShell } from "@/components/AppShell";
import { Dropzone } from "@/components/Dropzone";
import { Alert, Button, Field, Input, Panel, Select, Textarea } from "@/components/ui";
import { api } from "@/lib/api";

const DEPARTMENTS = [
  "Engineering",
  "Product",
  "Design",
  "Data & Analytics",
  "Sales",
  "Marketing",
  "Customer Support",
  "Operations",
  "Finance",
  "Human Resources",
];

const LOCATIONS = ["Remote", "Hybrid", "On-site"];

const EMPLOYMENT_TYPES = ["Full-time", "Part-time", "Contract", "Internship"];

const CUSTOM_OPTION = "__custom__";

function OptionOrCustomField({
  label,
  options,
  value,
  isCustom,
  placeholder,
  onSelect,
  onCustomChange,
  onReset,
}: {
  label: string;
  options: string[];
  value: string;
  isCustom: boolean;
  placeholder: string;
  onSelect: (value: string) => void;
  onCustomChange: (event: React.ChangeEvent<HTMLInputElement>) => void;
  onReset: () => void;
}) {
  return (
    <Field label={label}>
      {isCustom ? (
        <div className="space-y-1">
          <Input value={value} onChange={onCustomChange} placeholder={placeholder} autoFocus />
          <button
            type="button"
            onClick={onReset}
            className="text-xs text-slate-500 hover:text-slate-300"
          >
            Choose from list instead
          </button>
        </div>
      ) : (
        <Select value={value} onChange={(event) => onSelect(event.target.value)}>
          <option value="">{placeholder}</option>
          {options.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
          <option value={CUSTOM_OPTION}>Other (type manually)…</option>
        </Select>
      )}
    </Field>
  );
}

export default function NewJobPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"text" | "pdf">("text");
  const [form, setForm] = useState({
    title: "",
    department: "",
    location: "",
    employment_type: "",
    description_text: "",
  });
  const [customFields, setCustomFields] = useState({
    department: false,
    location: false,
    employment_type: false,
  });
  const [threshold, setThreshold] = useState(70);
  const [jdFiles, setJdFiles] = useState<File[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const update =
    (key: keyof typeof form) =>
    (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
      setForm((previous) => ({ ...previous, [key]: event.target.value }));

  const selectOption = (key: keyof typeof customFields) => (value: string) => {
    if (value === CUSTOM_OPTION) {
      setCustomFields((previous) => ({ ...previous, [key]: true }));
      setForm((previous) => ({ ...previous, [key]: "" }));
    } else {
      setForm((previous) => ({ ...previous, [key]: value }));
    }
  };

  const resetToList = (key: keyof typeof customFields) => () => {
    setCustomFields((previous) => ({ ...previous, [key]: false }));
    setForm((previous) => ({ ...previous, [key]: "" }));
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);

    if (mode === "text" && !form.description_text.trim()) {
      setError("Paste the job description, or switch to PDF upload.");
      return;
    }
    if (mode === "pdf" && jdFiles.length === 0) {
      setError("Upload the job description PDF, or switch to pasting text.");
      return;
    }

    const payload = new FormData();
    payload.append("title", form.title);
    if (form.department) payload.append("department", form.department);
    if (form.location) payload.append("location", form.location);
    if (form.employment_type) payload.append("employment_type", form.employment_type);
    payload.append("shortlist_threshold", String(threshold));
    if (mode === "text") payload.append("description_text", form.description_text);
    else payload.append("jd_pdf", jdFiles[0]);

    setSubmitting(true);
    try {
      const job = await api.createJob(payload);
      router.push(`/jobs/${job.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create the job");
      setSubmitting(false);
    }
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-3xl space-y-6">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">New job</h1>
          <p className="mt-1 text-sm text-slate-400">
            Every candidate you upload will be scored against this description.
          </p>
        </div>

        <form onSubmit={submit} className="space-y-6">
          {error && <Alert>{error}</Alert>}

          <Panel className="space-y-4 p-6">
            <Field label="Job title">
              <Input
                required
                value={form.title}
                onChange={update("title")}
                placeholder="Senior Backend Engineer"
              />
            </Field>

            <div className="grid gap-4 sm:grid-cols-3">
              <OptionOrCustomField
                label="Department"
                options={DEPARTMENTS}
                value={form.department}
                isCustom={customFields.department}
                placeholder="Select department…"
                onSelect={selectOption("department")}
                onCustomChange={update("department")}
                onReset={resetToList("department")}
              />
              <OptionOrCustomField
                label="Location"
                options={LOCATIONS}
                value={form.location}
                isCustom={customFields.location}
                placeholder="Select location…"
                onSelect={selectOption("location")}
                onCustomChange={update("location")}
                onReset={resetToList("location")}
              />
              <OptionOrCustomField
                label="Type"
                options={EMPLOYMENT_TYPES}
                value={form.employment_type}
                isCustom={customFields.employment_type}
                placeholder="Select type…"
                onSelect={selectOption("employment_type")}
                onCustomChange={update("employment_type")}
                onReset={resetToList("employment_type")}
              />
            </div>
          </Panel>

          <Panel className="space-y-4 p-6">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold text-white">Job description</h2>
              <div className="flex rounded-lg bg-white/5 p-1">
                {(["text", "pdf"] as const).map((option) => (
                  <button
                    key={option}
                    type="button"
                    onClick={() => {
                      setMode(option);
                      if (option === "text") setJdFiles([]);
                      else setForm((previous) => ({ ...previous, description_text: "" }));
                    }}
                    className={`rounded-md px-3 py-1 text-sm font-medium transition-colors ${
                      mode === option ? "bg-white/10 text-white" : "text-slate-400 hover:text-white"
                    }`}
                  >
                    {option === "text" ? "Paste text" : "Upload PDF"}
                  </button>
                ))}
              </div>
            </div>

            {mode === "text" ? (
              <Textarea
                value={form.description_text}
                onChange={update("description_text")}
                placeholder="Paste the full job description, including required skills…"
                className="min-h-[240px]"
              />
            ) : (
              <Dropzone
                label="Upload job description PDF"
                files={jdFiles}
                onChange={setJdFiles}
              />
            )}
          </Panel>

          <Panel className="space-y-3 p-6">
            <div className="flex items-baseline justify-between">
              <h2 className="font-display text-lg font-semibold text-white">
                Shortlist threshold
              </h2>
              <span className="font-display text-2xl font-bold text-accent-500">
                {threshold}%
              </span>
            </div>
            <p className="text-sm text-slate-400">
              Candidates scoring at or above this are treated as qualified. You can change it at
              any time, and choose how many of them to actually shortlist later.
            </p>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={threshold}
              onChange={(event) => setThreshold(Number(event.target.value))}
              className="w-full accent-accent-500"
            />
          </Panel>

          <div className="flex justify-end gap-3">
            <Button type="button" variant="secondary" onClick={() => router.back()}>
              Cancel
            </Button>
            <Button type="submit" loading={submitting}>
              Create job
            </Button>
          </div>
        </form>
      </div>
    </AppShell>
  );
}
