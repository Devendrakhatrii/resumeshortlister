"use client";

import { useState, useRef } from "react";
import { UploadCloud, FileText, CheckCircle2, XCircle, ChevronRight } from "lucide-react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";

function FileDropzone({
  label,
  file,
  onFileChange,
}: {
  label: string;
  file: File | null;
  onFileChange: (f: File | null) => void;
}) {
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      const droppedFile = e.dataTransfer.files[0];
      if (droppedFile.type === "application/pdf") {
        onFileChange(droppedFile);
      } else {
        alert("Please upload a PDF file.");
      }
    }
  };

  return (
    <div
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      onClick={() => fileInputRef.current?.click()}
      className={`border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-colors
        ${isDragging ? "border-blue-500 bg-blue-50" : "border-gray-300 hover:border-gray-400 bg-gray-50/50"}
      `}
    >
      <input
        type="file"
        ref={fileInputRef}
        className="hidden"
        accept="application/pdf"
        onChange={(e) => {
          if (e.target.files && e.target.files[0]) {
            onFileChange(e.target.files[0]);
          }
        }}
      />

      {file ? (
        <div className="flex flex-col items-center space-y-2">
          <FileText className="w-10 h-10 text-blue-600" />
          <span className="text-sm font-medium text-gray-900">{file.name}</span>
          <span className="text-xs text-gray-500">{(file.size / 1024 / 1024).toFixed(2)} MB</span>
        </div>
      ) : (
        <div className="flex flex-col items-center space-y-2">
          <UploadCloud className="w-10 h-10 text-gray-400" />
          <span className="text-sm font-medium text-gray-900">{label}</span>
          <span className="text-xs text-gray-500">Drag & drop your PDF here or click to browse</span>
        </div>
      )}
    </div>
  );
}

export default function Home() {
  const [jdMode, setJdMode] = useState<"text" | "pdf">("text");
  const [jdText, setJdText] = useState("");
  const [jdFile, setJdFile] = useState<File | null>(null);
  const [resumeFile, setResumeFile] = useState<File | null>(null);
  const [result, setResult] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  const handleEvaluate = async () => {
    if (!resumeFile) {
      alert("Please upload a Resume PDF.");
      return;
    }
    if (jdMode === "text" && !jdText.trim()) {
      alert("Please paste the job description text.");
      return;
    }
    if (jdMode === "pdf" && !jdFile) {
      alert("Please upload a Job Description PDF.");
      return;
    }

    setLoading(true);
    setResult(null);

    const formData = new FormData();
    if (jdMode === "text") {
      formData.append("jd_text", jdText);
    } else if (jdMode === "pdf" && jdFile) {
      formData.append("jd_pdf", jdFile);
    }
    formData.append("resume_pdf", resumeFile);

    try {
      const res = await fetch("http://localhost:8000/evaluate", {
        method: "POST",
        body: formData,
      });

      if (!res.ok) {
        throw new Error("Evaluation failed");
      }

      const data = await res.json();
      setResult(data);
    } catch (err: any) {
      alert(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen p-6 md:p-12 bg-gray-50 text-gray-900 font-sans">
      <div className="max-w-5xl mx-auto space-y-8">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight">AI Resume Shortlister</h1>
          <p className="text-gray-500 mt-2 text-lg">Evaluate candidate resumes against your job descriptions instantly.</p>
        </div>

        <div className="grid gap-8 md:grid-cols-2">
          {/* Job Description Panel */}
          <div className="bg-white border border-gray-200 rounded-2xl shadow-sm p-6 space-y-6">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-semibold tracking-tight">1. Job Description</h2>
              <div className="flex p-1 bg-gray-100 rounded-lg">
                <button
                  onClick={() => setJdMode("text")}
                  className={`px-3 py-1 text-sm font-medium rounded-md transition-colors ${jdMode === "text" ? "bg-white shadow-sm text-gray-900" : "text-gray-500 hover:text-gray-700"}`}
                >
                  Text
                </button>
                <button
                  onClick={() => setJdMode("pdf")}
                  className={`px-3 py-1 text-sm font-medium rounded-md transition-colors ${jdMode === "pdf" ? "bg-white shadow-sm text-gray-900" : "text-gray-500 hover:text-gray-700"}`}
                >
                  PDF
                </button>
              </div>
            </div>

            {jdMode === "text" ? (
              <div className="space-y-2">
                <textarea
                  className="flex w-full rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-sm placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-gray-900/10 min-h-[220px]"
                  placeholder="Paste the job description here..."
                  value={jdText}
                  onChange={(e) => setJdText(e.target.value)}
                />
              </div>
            ) : (
              <FileDropzone label="Upload Job Description PDF" file={jdFile} onFileChange={setJdFile} />
            )}
          </div>

          {/* Resume Panel */}
          <div className="bg-white border border-gray-200 rounded-2xl shadow-sm p-6 space-y-6 flex flex-col">
            <h2 className="text-xl font-semibold tracking-tight">2. Candidate Resume</h2>
            <div className="flex-1 flex flex-col justify-center">
              <FileDropzone label="Upload Resume PDF" file={resumeFile} onFileChange={setResumeFile} />
            </div>
          </div>
        </div>

        <button
          onClick={handleEvaluate}
          disabled={loading}
          className="flex items-center justify-center whitespace-nowrap rounded-xl text-base font-semibold transition-colors focus-visible:outline-none disabled:pointer-events-none disabled:opacity-50 bg-blue-600 hover:bg-blue-700 text-white shadow-lg shadow-blue-600/20 h-14 w-full"
        >
          {loading ? "Analyzing Candidate..." : "Evaluate Match"}
          {!loading && <ChevronRight className="ml-2 w-5 h-5" />}
        </button>

        {/* Results Section */}
        {result && (
          <div className="bg-white border border-gray-200 rounded-2xl shadow-sm p-8 space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div>
                <h2 className="text-3xl font-bold tracking-tight">Evaluation Results</h2>
                <p className="text-gray-500 mt-1">Comprehensive AI analysis of the candidate's fit.</p>
              </div>
              <div className={`px-4 py-2 rounded-lg font-bold text-lg border-2 ${
                  result.recommendation === 'Strong Hire' ? 'bg-green-50 text-green-700 border-green-200' :
                  result.recommendation === 'No Hire' ? 'bg-red-50 text-red-700 border-red-200' :
                  'bg-yellow-50 text-yellow-700 border-yellow-200'
                }`}>
                {result.recommendation.toUpperCase()}
              </div>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
               <div className="p-5 rounded-xl bg-gray-50 border border-gray-100 flex flex-col justify-center">
                  <div className="text-sm text-gray-500 font-medium mb-1">Overall Match</div>
                  <div className="text-3xl font-extrabold text-gray-900">{result.overall_score}%</div>
               </div>
               <div className="p-5 rounded-xl bg-gray-50 border border-gray-100 flex flex-col justify-center">
                  <div className="text-sm text-gray-500 font-medium mb-1">Semantic Match</div>
                  <div className="text-3xl font-extrabold text-gray-900">{(result.cosine_similarity * 100).toFixed(1)}%</div>
               </div>
               <div className="p-5 rounded-xl bg-gray-50 border border-gray-100 flex flex-col justify-center">
                  <div className="text-sm text-gray-500 font-medium mb-1">AI Analysis</div>
                  <div className="text-3xl font-extrabold text-gray-900">{result.gemini_score}%</div>
               </div>
               <div className="p-5 rounded-xl bg-blue-50 border border-blue-100 flex flex-col justify-center">
                 <div className="text-sm text-blue-700 font-medium mb-1">Status</div>
                 <div className="text-xl font-bold text-blue-900">Analyzed</div>
               </div>
            </div>

            <div className="grid md:grid-cols-2 gap-8 pt-4">
              {/* Chart */}
              <div className="space-y-4">
                <h3 className="font-semibold text-lg">Category Breakdown</h3>
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={[
                      { name: "Experience", score: result.experience_score },
                      { name: "Education", score: result.education_score },
                      { name: "Skills", score: result.skills_score },
                    ]} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E5E7EB" />
                      <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{fill: '#6B7280', fontSize: 13}} />
                      <YAxis domain={[0, 100]} axisLine={false} tickLine={false} tick={{fill: '#6B7280', fontSize: 13}} />
                      <Tooltip
                        cursor={{fill: '#F3F4F6'}}
                        contentStyle={{borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)'}}
                      />
                      <Bar dataKey="score" fill="#2563EB" radius={[4, 4, 0, 0]} maxBarSize={60} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Summary & Skills */}
              <div className="space-y-6">
                <div>
                  <h3 className="font-semibold text-lg mb-2">Executive Summary</h3>
                  <p className="text-gray-700 text-sm leading-relaxed">{result.summary}</p>
                </div>

                <div className="space-y-4">
                  {result.matching_skills?.length > 0 && (
                    <div>
                      <h4 className="flex items-center text-sm font-semibold text-gray-900 mb-2">
                        <CheckCircle2 className="w-4 h-4 mr-1.5 text-green-600" /> Matching Skills
                      </h4>
                      <div className="flex flex-wrap gap-1.5">
                        {result.matching_skills.map((skill: string) => (
                          <span key={skill} className="px-2.5 py-1 bg-green-50 text-green-700 border border-green-200 text-xs font-medium rounded-md">
                            {skill}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {result.missing_skills?.length > 0 && (
                    <div>
                      <h4 className="flex items-center text-sm font-semibold text-gray-900 mb-2">
                        <XCircle className="w-4 h-4 mr-1.5 text-red-500" /> Missing Skills
                      </h4>
                      <div className="flex flex-wrap gap-1.5">
                        {result.missing_skills.map((skill: string) => (
                          <span key={skill} className="px-2.5 py-1 bg-red-50 text-red-700 border border-red-200 text-xs font-medium rounded-md">
                            {skill}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {(result.strengths?.length > 0 || result.weaknesses?.length > 0) && (
              <div className="grid md:grid-cols-2 gap-6 pt-4 border-t border-gray-100">
                {result.strengths?.length > 0 && (
                  <div>
                    <h3 className="font-semibold text-lg mb-3">Key Strengths</h3>
                    <ul className="space-y-2">
                      {result.strengths.map((s: string, i: number) => (
                        <li key={i} className="flex items-start">
                          <span className="text-green-500 mr-2 mt-0.5">•</span>
                          <span className="text-gray-700 text-sm">{s}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {result.weaknesses?.length > 0 && (
                  <div>
                    <h3 className="font-semibold text-lg mb-3">Potential Weaknesses</h3>
                    <ul className="space-y-2">
                      {result.weaknesses.map((w: string, i: number) => (
                        <li key={i} className="flex items-start">
                          <span className="text-red-400 mr-2 mt-0.5">•</span>
                          <span className="text-gray-700 text-sm">{w}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
