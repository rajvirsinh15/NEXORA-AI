"use client";

import {
  Upload,
  Brain,
  FileDown,
  Users,
  BarChart3,
  Settings,
} from "lucide-react";

const actions = [
  {
    title: "Upload Dataset",
    description: "Upload CSV, Excel, PDF files",
    icon: Upload,
  },
  {
    title: "Run AI Analysis",
    description: "Generate AI-powered insights",
    icon: Brain,
  },
  {
    title: "Export Reports",
    description: "Download reports in PDF format",
    icon: FileDown,
  },
  {
    title: "Invite Team",
    description: "Collaborate with your team",
    icon: Users,
  },
  {
    title: "View Analytics",
    description: "Explore detailed dashboards",
    icon: BarChart3,
  },
  {
    title: "Settings",
    description: "Manage account preferences",
    icon: Settings,
  },
];

export default function QuickActions() {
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
      <div className="mb-6">
        <h2 className="text-2xl font-bold text-black dark:text-white">
          Quick Actions
        </h2>

        <p className="text-slate-500 dark:text-slate-400 mt-1">
          Access frequently used tools instantly.
        </p>
      </div>

      {/* Actions Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {actions.map((action) => {
          const Icon = action.icon;

          return (
            <button
              key={action.title}
              className="
                bg-slate-100
                dark:bg-slate-800
                rounded-2xl
                p-5
                text-left
                border
                border-transparent
                hover:border-indigo-500
                hover:-translate-y-1
                transition-all
                duration-300
              "
            >
              <div className="w-12 h-12 bg-indigo-600 rounded-xl flex items-center justify-center mb-4">
                <Icon
                  size={22}
                  className="text-white"
                />
              </div>

              <h3 className="text-lg font-semibold text-black dark:text-white">
                {action.title}
              </h3>

              <p className="text-sm text-slate-500 dark:text-slate-400 mt-2">
                {action.description}
              </p>
            </button>
          );
        })}
      </div>

      {/* Footer */}
      <div className="mt-6 bg-indigo-600 rounded-2xl p-5">
        <h3 className="text-lg font-bold text-white">
          Ready to Analyze Your Data?
        </h3>

        <p className="text-sm mt-2 text-slate-100">
          Upload your datasets and let NEXORA AI generate
          intelligent insights in seconds.
        </p>

        <button className="mt-4 bg-white text-indigo-700 px-5 py-2 rounded-lg font-semibold hover:scale-105 transition">
          Get Started
        </button>
      </div>
    </div>
  );
}