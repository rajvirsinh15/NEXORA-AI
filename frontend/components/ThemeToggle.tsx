"use client";

import { Moon, Sun } from "lucide-react";
import { useTheme } from "@/context/ThemeContext";

export default function ThemeToggle() {
  const { theme, toggleTheme } = useTheme();

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={
        theme === "light"
          ? "Switch to dark mode"
          : "Switch to light mode"
      }
      title={
        theme === "light"
          ? "Switch to dark mode"
          : "Switch to light mode"
      }
      className="
        relative
        flex
        h-10
        w-10
        items-center
        justify-center
        rounded-lg
        border
        border-slate-200
        bg-white
        text-slate-600
        shadow-sm
        transition-all
        duration-200
        hover:border-indigo-200
        hover:bg-indigo-50
        hover:text-indigo-600

        dark:border-slate-700
        dark:bg-slate-800
        dark:text-slate-300
        dark:hover:border-indigo-500/40
        dark:hover:bg-slate-700
        dark:hover:text-indigo-400
      "
    >
      {theme === "light" ? (
        <Moon size={18} strokeWidth={1.8} />
      ) : (
        <Sun size={18} strokeWidth={1.8} />
      )}
    </button>
  );
}