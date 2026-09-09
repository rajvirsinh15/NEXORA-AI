"use client";

import { Clock, Activity } from "lucide-react";

export default function ActivityFeed() {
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
        <div>
          <h2 className="text-2xl font-bold text-black dark:text-white">
            Activity Feed
          </h2>

          <p className="text-slate-500 dark:text-slate-400 mt-1">
            Track activity across your NEXORA AI workspace.
          </p>
        </div>

        <Clock className="text-indigo-500" />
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
              <Activity
                size={50}
                className="text-indigo-500"
              />
            </div>
          </div>

          <h3 className="text-2xl font-semibold text-black dark:text-white">
            No Recent Activity
          </h3>

          <p className="text-slate-500 dark:text-slate-400 mt-4">
            Upload datasets, generate reports, and run
            AI analyses to see your recent activity
            here.
          </p>
        </div>
      </div>

      {/* Footer */}
      <div
        className="
          mt-6
          bg-slate-100
          dark:bg-slate-800
          rounded-xl
          p-4
          text-center
        "
      >
        <p className="text-slate-500 dark:text-slate-400">
          Your latest uploads, reports, and AI analyses
          will appear here.
        </p>

        <button
          disabled
          className="
            mt-3
            bg-slate-200
            dark:bg-slate-700
            text-slate-500
            px-5
            py-2
            rounded-lg
            font-semibold
            cursor-not-allowed
          "
        >
          Awaiting Activity
        </button>
      </div>
    </div>
  );
}