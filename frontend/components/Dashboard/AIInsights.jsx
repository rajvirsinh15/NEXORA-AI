"use client";

import { Brain } from "lucide-react";

export default function AIInsights() {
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
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-2xl font-bold text-black dark:text-white">
          AI Insights
        </h2>

        <span
          className="
            bg-slate-100
            dark:bg-slate-800
            px-3
            py-1
            rounded-full
            text-sm
            text-slate-600
            dark:text-slate-300
          "
        >
          Waiting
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
              <Brain
                size={50}
                className="text-indigo-500"
              />
            </div>
          </div>

          <h3 className="text-2xl font-semibold text-black dark:text-white">
            No AI Insights Available
          </h3>

          <p className="text-slate-500 dark:text-slate-400 mt-4">
            Upload a CSV, Excel, or PDF file to generate
            AI-powered insights, predictions, and
            recommendations using NEXORA AI.
          </p>
        </div>
      </div>

      {/* Footer */}
      <button
        disabled
        className="
          w-full
          mt-6
          bg-slate-100
          dark:bg-slate-800
          text-slate-500
          rounded-xl
          py-3
          font-semibold
          cursor-not-allowed
          transition-all
        "
      >
        Awaiting Dataset Upload
      </button>
    </div>
  );
}