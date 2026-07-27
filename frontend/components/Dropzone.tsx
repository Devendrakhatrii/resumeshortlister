"use client";

import { FileText, UploadCloud, X } from "lucide-react";
import { useRef, useState } from "react";

import { formatBytes } from "@/lib/format";

export function Dropzone({
  label,
  hint,
  multiple = false,
  files,
  onChange,
}: {
  label: string;
  hint?: string;
  multiple?: boolean;
  files: File[];
  onChange: (files: File[]) => void;
}) {
  const [isDragging, setIsDragging] = useState(false);
  const [rejected, setRejected] = useState<string[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);

  const accept = (incoming: FileList | null) => {
    if (!incoming) return;
    const list = Array.from(incoming);
    const pdfs = list.filter((file) => file.type === "application/pdf");
    const others = list.filter((file) => file.type !== "application/pdf");
    setRejected(others.map((file) => file.name));
    if (pdfs.length === 0) return;
    onChange(multiple ? [...files, ...pdfs] : [pdfs[0]]);
  };

  const remove = (index: number) => onChange(files.filter((_, i) => i !== index));

  return (
    <div className="space-y-3">
      <div
        onDragOver={(event) => {
          event.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={(event) => {
          event.preventDefault();
          setIsDragging(false);
        }}
        onDrop={(event) => {
          event.preventDefault();
          setIsDragging(false);
          accept(event.dataTransfer.files);
        }}
        onClick={() => inputRef.current?.click()}
        className={`cursor-pointer rounded-xl border-2 border-dashed p-8 text-center transition-colors ${
          isDragging
            ? "border-accent-500 bg-accent-500/10"
            : "border-white/10 bg-white/[0.02] hover:border-white/20"
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          className="hidden"
          accept="application/pdf"
          multiple={multiple}
          onChange={(event) => {
            accept(event.target.files);
            event.target.value = "";
          }}
        />
        <div className="flex flex-col items-center gap-2">
          <UploadCloud className="h-9 w-9 text-slate-500" />
          <span className="text-sm font-medium text-white">{label}</span>
          <span className="text-xs text-slate-500">
            {hint ?? `Drag and drop ${multiple ? "PDFs" : "a PDF"} here, or click to browse`}
          </span>
        </div>
      </div>

      {rejected.length > 0 && (
        <p className="text-xs text-rose-300">
          Skipped {rejected.length} non-PDF file{rejected.length > 1 ? "s" : ""}: {rejected.join(", ")}
        </p>
      )}

      {files.length > 0 && (
        <ul className="space-y-1.5">
          {files.map((file, index) => (
            <li
              key={`${file.name}-${index}`}
              className="flex items-center gap-3 rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2"
            >
              <FileText className="h-4 w-4 shrink-0 text-accent-500" />
              <span className="flex-1 truncate text-sm text-white">{file.name}</span>
              <span className="shrink-0 text-xs text-slate-500">{formatBytes(file.size)}</span>
              <button
                type="button"
                onClick={(event) => {
                  event.stopPropagation();
                  remove(index);
                }}
                className="shrink-0 rounded p-1 text-slate-500 hover:bg-white/5 hover:text-white"
                aria-label={`Remove ${file.name}`}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
