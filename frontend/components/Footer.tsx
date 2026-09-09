import Link from "next/link";

export default function Footer() {
  return (
    <footer className="border-t border-slate-200 bg-slate-50">
      <div className="mx-auto flex max-w-7xl flex-col gap-6 px-6 py-10 sm:px-8 md:flex-row md:items-center md:justify-between lg:px-10">
        <div>
          <Link
            href="/"
            className="text-base font-bold tracking-[-0.02em] text-slate-900"
          >
            NEXORA <span className="text-indigo-600">AI</span>
          </Link>

          <p className="mt-1 text-sm text-slate-500">
            Intelligent analytics for clearer decisions.
          </p>
        </div>

        <div className="flex flex-wrap gap-5 text-sm text-slate-500">
          <Link
            href="/"
            className="transition hover:text-indigo-600"
          >
            Home
          </Link>

          <Link
            href="/analytics"
            className="transition hover:text-indigo-600"
          >
            Features
          </Link>

          <Link
            href="/pricing"
            className="transition hover:text-indigo-600"
          >
            Pricing
          </Link>

          <Link
            href="/dashboard"
            className="transition hover:text-indigo-600"
          >
            Dashboard
          </Link>
        </div>
      </div>

      <div className="border-t border-slate-200">
        <div className="mx-auto max-w-7xl px-6 py-5 text-center text-xs text-slate-400 sm:px-8 lg:px-10">
          © 2026 NEXORA AI. All rights reserved.
        </div>
      </div>
    </footer>
  );
}