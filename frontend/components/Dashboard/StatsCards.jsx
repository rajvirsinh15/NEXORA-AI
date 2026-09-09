"use client";

import {
  FileText,
  Brain,
  BarChart3,
  Database,
  Bot,
  HardDrive,
} from "lucide-react";

const stats = [
  {
    title: "Uploaded Files",
    value: "0",
    subtitle: "No files uploaded",
    icon: FileText,
    color: "text-blue-500",
  },
  {
    title: "AI Analyses",
    value: "0",
    subtitle: "No analyses yet",
    icon: Brain,
    color: "text-purple-500",
  },
  {
    title: "Generated Reports",
    value: "0",
    subtitle: "No reports generated",
    icon: BarChart3,
    color: "text-green-500",
  },
  {
    title: "Datasets",
    value: "0",
    subtitle: "Awaiting uploads",
    icon: Database,
    color: "text-cyan-500",
  },
  {
    title: "Storage Used",
    value: "0 MB",
    subtitle: "Available: Unlimited",
    icon: HardDrive,
    color: "text-orange-500",
  },
  {
    title: "AI Model",
    value: "GPT-5",
    subtitle: "Ready for analysis",
    icon: Bot,
    color: "text-pink-500",
  },
];

export default function StatsCards() {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
      {stats.map((item) => {
        const Icon = item.icon;

        return (
          <div
            key={item.title}
            className="
              bg-white
              dark:bg-slate-900
              border
              border-slate-200
              dark:border-slate-800
              rounded-2xl
              p-6
              hover:border-indigo-500
              hover:-translate-y-1
              transition-all
              duration-300
              shadow-lg
            "
          >
            {/* Top */}
            <div className="flex justify-between items-center">
              <div
                className="
                  w-12
                  h-12
                  rounded-xl
                  bg-slate-100
                  dark:bg-slate-800
                  flex
                  items-center
                  justify-center
                "
              >
                <Icon
                  className={item.color}
                  size={24}
                />
              </div>
            </div>

            {/* Title */}
            <h3 className="mt-5 text-slate-500 dark:text-slate-400">
              {item.title}
            </h3>

            {/* Value */}
            <p className="text-4xl font-bold mt-2 text-black dark:text-white">
              {item.value}
            </p>

            {/* Subtitle */}
            <p className="mt-3 text-slate-500 dark:text-slate-500">
              {item.subtitle}
            </p>
          </div>
        );
      })}
    </div>
  );
}