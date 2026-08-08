"use client";

import { AlertTriangle, ChevronDown, Loader2 } from "lucide-react";
import type {
  ButtonHTMLAttributes,
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from "react";

import type { CandidateStatus, DeliveryStatus } from "@/lib/types";

export function Tooltip({ label, children }: { label: string; children: ReactNode }) {
  return (
    <span className="group relative inline-flex">
      {children}
      <span
        role="tooltip"
        className="pointer-events-none absolute -top-2 left-1/2 z-30 w-max max-w-[min(20rem,90vw)] -translate-x-1/2 -translate-y-full rounded-md bg-ink-950 px-2.5 py-1.5 text-xs text-white opacity-0 shadow-lg ring-1 ring-white/10 transition-opacity duration-75 group-hover:opacity-100"
      >
        {label}
      </span>
    </span>
  );
}

export function Panel({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return <div className={`glass-panel rounded-2xl ${className}`}>{children}</div>;
}

export function Button({
  children,
  variant = "primary",
  loading = false,
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger";
  loading?: boolean;
}) {
  const variants = {
    primary: "bg-accent-500 hover:bg-accent-600 text-ink-950 font-semibold",
    secondary: "bg-white/5 hover:bg-white/10 text-white border border-white/10",
    ghost: "hover:bg-white/5 text-slate-300",
    danger: "bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 border border-rose-500/30",
  };
  return (
    <button
      {...props}
      disabled={props.disabled || loading}
      className={`inline-flex items-center justify-center gap-2 rounded-xl px-5 py-3 text-base transition-colors
        disabled:pointer-events-none disabled:opacity-50 ${variants[variant]} ${className}`}
    >
      {loading && <Loader2 className="h-5 w-5 animate-spin" />}
      {children}
    </button>
  );
}

export function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <label className="block space-y-1.5">
      <span className="text-sm font-medium text-slate-200">{label}</span>
      {children}
      {hint && <span className="block text-xs text-slate-500">{hint}</span>}
    </label>
  );
}

const inputClass =
  "w-full rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-sm text-white " +
  "placeholder:text-slate-500 focus:border-accent-500/50 focus:outline-none focus:ring-2 focus:ring-accent-500/20";

export function Input(props: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={`${inputClass} ${props.className ?? ""}`} />;
}

export function Textarea(props: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...props} className={`${inputClass} ${props.className ?? ""}`} />;
}

export function Select({
  className,
  children,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <div className="relative">
      <select
        {...props}
        className={`${inputClass} appearance-none pr-10 [&>option]:bg-ink-950 [&>option]:text-white ${className ?? ""}`}
      >
        {children}
      </select>
      <ChevronDown className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
    </div>
  );
}

export function Alert({
  children,
  tone = "error",
}: {
  children: ReactNode;
  tone?: "error" | "warning" | "info";
}) {
  const tones = {
    error: "border-rose-500/30 bg-rose-500/10 text-rose-200",
    warning: "border-sand-500/30 bg-sand-500/10 text-sand-100",
    info: "border-accent-500/30 bg-accent-500/10 text-accent-100",
  };
  return (
    <div className={`flex gap-2.5 rounded-xl border px-4 py-3 text-sm ${tones[tone]}`}>
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
      <div className="space-y-1">{children}</div>
    </div>
  );
}

export function StatusPill({ status }: { status: CandidateStatus }) {
  const config = {
    pending: { label: "Queued", className: "bg-white/5 text-slate-400 border-white/10" },
    processing: { label: "Analysing", className: "bg-accent-500/10 text-accent-100 border-accent-500/30" },
    completed: { label: "Analysed", className: "bg-emerald-500/10 text-emerald-300 border-emerald-500/30" },
    failed: { label: "Failed", className: "bg-rose-500/10 text-rose-300 border-rose-500/30" },
  }[status];

  return (
    <span className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-sm font-medium ${config.className}`}>
      {status === "processing" && <Loader2 className="h-4 w-4 animate-spin" />}
      {config.label}
    </span>
  );
}

export function DeliveryPill({ status }: { status: DeliveryStatus | null }) {
  if (status === null) {
    return <span className="text-xs text-slate-500">Not sent</span>;
  }
  const config = {
    pending: { label: "Sending…", className: "bg-white/5 text-slate-300 border-white/10" },
    sent: { label: "Sent", className: "bg-emerald-500/10 text-emerald-300 border-emerald-500/30" },
    failed: { label: "Failed", className: "bg-rose-500/10 text-rose-300 border-rose-500/30" },
  }[status];
  return (
    <span className={`inline-flex rounded-md border px-2 py-0.5 text-xs font-medium ${config.className}`}>
      {config.label}
    </span>
  );
}

export function Stat({
  label,
  value,
  sublabel,
  tone = "",
}: {
  label: string;
  value: ReactNode;
  sublabel?: string;
  tone?: string;
}) {
  return (
    <Panel className="p-6">
      <div className="text-base font-medium text-slate-400">{label}</div>
      <div className={`mt-1 font-display text-4xl font-bold ${tone || "text-white"}`}>{value}</div>
      {sublabel && <div className="mt-1.5 text-sm text-slate-500">{sublabel}</div>}
    </Panel>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 px-6 py-16 text-center">
      <div className="text-slate-600">{icon}</div>
      <h3 className="font-display text-lg font-semibold text-white">{title}</h3>
      <p className="max-w-md text-sm text-slate-400">{description}</p>
      {action}
    </div>
  );
}

export function Spinner({ label = "Loading…" }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-2 py-16 text-sm text-slate-400">
      <Loader2 className="h-4 w-4 animate-spin" />
      {label}
    </div>
  );
}
