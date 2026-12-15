"use client";

import {
  FileText,
  Database,
  BarChart3,
  Sparkles,
} from "lucide-react";

export default function WelcomeBanner() {
  return (
    <div
      className="
        bg-gradient-to-r
        from-indigo-600
        via-purple-600
        to-cyan-500
        rounded-3xl
        p-10
        shadow-2xl
      "
    >
      {/* Header */}
      <div>
        <div className="flex items-center gap-3">
          <Sparkles size={35} />

          <h1 className="text-5xl font-bold text-white">
            Welcome to NEXORA AI
          </h1>
        </div>

        <p className="mt-4 text-lg text-slate-100 max-w-3xl">
          Transform your data into actionable insights.
          Upload CSV, Excel, or PDF files and let NEXORA AI
          generate analytics, visualizations, and intelligent
          reports in seconds.
        </p>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mt-10">
        {/* Files */}
        <div className="bg-white/10 backdrop-blur-md rounded-2xl p-5">
          <div className="flex items-center gap-3">
            <FileText className="text-white" size={28} />

            <div>
              <p className="text-sm text-slate-200">
                Uploaded Files
              </p>

              <h2 className="text-3xl font-bold text-white">
                0
              </h2>
            </div>
          </div>
        </div>

        {/* Reports */}
        <div className="bg-white/10 backdrop-blur-md rounded-2xl p-5">
          <div className="flex items-center gap-3">
            <BarChart3 className="text-white" size={28} />

            <div>
              <p className="text-sm text-slate-200">
                Generated Reports
              </p>

              <h2 className="text-3xl font-bold text-white">
                0
              </h2>
            </div>
          </div>
        </div>

        {/* Storage */}
        <div className="bg-white/10 backdrop-blur-md rounded-2xl p-5">
          <div className="flex items-center gap-3">
            <Database className="text-white" size={28} />

            <div>
              <p className="text-sm text-slate-200">
                Storage Used
              </p>

              <h2 className="text-3xl font-bold text-white">
                0 MB
              </h2>
            </div>
          </div>
        </div>
      </div>

      {/* Footer */}
      <div className="mt-8 flex flex-wrap gap-4">
        <button className="bg-white text-indigo-700 px-6 py-3 rounded-xl font-semibold hover:scale-105 transition">
          Upload Dataset
        </button>

        <button className="bg-slate-900 text-white px-6 py-3 rounded-xl font-semibold hover:scale-105 transition">
          Explore Features
        </button>
      </div>
    </div>
  );
}