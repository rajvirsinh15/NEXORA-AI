"use client";

import { Upload, FileText } from "lucide-react";

export default function RecentUploads() {
  return (
    <div
      className="
        bg-white
        dark:bg-slate-900
        border
        border-slate-200
        dark:border-slate-800
        rounded-2xl
        p-6
        transition-all
      "
    >
      {/* Header */}
      <div className="flex justify-between items-center mb-6">
        <h2 className="text-2xl font-bold text-black dark:text-white">
          Recent Uploads
        </h2>

        <span className="text-slate-500 text-sm">
          0 Files
        </span>
      </div>

      {/* Empty State */}
      <div className="h-[320px] flex items-center justify-center">
        <div className="text-center max-w-md">
          <div className="flex justify-center mb-5">
            <div
              className="
                bg-slate-100
                dark:bg-slate-800
                p-5
                rounded-2xl
              "
            >
              <FileText
                size={50}
                className="text-cyan-500"
              />
            </div>
          </div>

          <h3 className="text-2xl font-semibold text-black dark:text-white">
            No Uploads Yet
          </h3>

          <p className="text-slate-500 dark:text-slate-400 mt-4">
            Upload your first CSV, Excel, or PDF file
            to begin generating analytics and AI
            insights.
          </p>
        </div>
      </div>

      {/* Footer */}
      <button
        className="
          mt-6
          w-full
          bg-indigo-600
          hover:bg-indigo-700
          text-white
          rounded-xl
          py-3
          font-semibold
          transition
          flex
          items-center
          justify-center
          gap-2
        "
      >
        <Upload size={18} />
        Upload Dataset
      </button>
    </div>
  );
}