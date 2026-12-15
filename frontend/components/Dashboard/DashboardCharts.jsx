"use client";

export default function DashboardCharts() {
  return (
    <div className="grid lg:grid-cols-2 gap-6">
      {/* Analytics Card */}
      <div
        className="
          bg-white
          dark:bg-slate-900
          rounded-2xl
          border
          border-slate-200
          dark:border-slate-800
          p-6
          transition-all
        "
      >
        <h2 className="text-2xl font-bold text-black dark:text-white mb-6">
          Analytics Overview
        </h2>

        <div className="h-80 flex items-center justify-center">
          <div className="text-center">
            <h3 className="text-xl font-semibold text-slate-700 dark:text-slate-300">
              No Analytics Available
            </h3>

            <p className="mt-3 text-slate-500 max-w-sm">
              Upload a CSV, Excel, or PDF file to generate
              charts, visualizations, and AI-powered insights.
            </p>
          </div>
        </div>
      </div>

      {/* Upload Activity */}
      <div
        className="
          bg-white
          dark:bg-slate-900
          rounded-2xl
          border
          border-slate-200
          dark:border-slate-800
          p-6
          transition-all
        "
      >
        <h2 className="text-2xl font-bold text-black dark:text-white mb-6">
          Upload Activity
        </h2>

        <div className="h-80 flex items-center justify-center">
          <div className="text-center">
            <h3 className="text-xl font-semibold text-slate-700 dark:text-slate-300">
              No Upload Activity
            </h3>

            <p className="mt-3 text-slate-500 max-w-sm">
              Your uploaded datasets and generated reports
              will appear here.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}