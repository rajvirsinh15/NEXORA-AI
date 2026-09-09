import Link from "next/link";

export default function Hero() {
  return (
    <section className="relative overflow-hidden border-b border-slate-200 bg-slate-100">
      {/* Subtle professional background */}
      <div className="pointer-events-none absolute inset-0">
        <div
          className="absolute inset-0 opacity-50"
          style={{
            backgroundImage:
              "linear-gradient(rgba(148,163,184,0.10) 1px, transparent 1px), linear-gradient(90deg, rgba(148,163,184,0.10) 1px, transparent 1px)",
            backgroundSize: "48px 48px",
            maskImage:
              "linear-gradient(to bottom, black 0%, transparent 75%)",
            WebkitMaskImage:
              "linear-gradient(to bottom, black 0%, transparent 75%)",
          }}
        />

        <div className="absolute left-1/2 top-[-280px] h-[600px] w-[850px] -translate-x-1/2 rounded-full bg-indigo-100/60 blur-3xl" />

        <div className="absolute right-[-180px] top-[260px] h-[400px] w-[400px] rounded-full bg-blue-100/40 blur-3xl" />
      </div>

      <div className="relative mx-auto max-w-7xl px-6 py-20 sm:px-8 lg:px-10 lg:py-24">
        <div className="grid items-center gap-16 lg:grid-cols-[1fr_0.9fr]">
          {/* Content */}
          <div className="max-w-2xl">
            <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-indigo-200 bg-white/80 px-3.5 py-2 shadow-sm">
              <span className="h-1.5 w-1.5 rounded-full bg-indigo-600" />

              <span className="text-xs font-semibold uppercase tracking-[0.13em] text-indigo-700">
                Intelligent data analytics
              </span>
            </div>

            <h1 className="text-4xl font-bold leading-[1.08] tracking-[-0.04em] text-slate-950 sm:text-5xl lg:text-[60px]">
              Understand your data.
              <span className="mt-2 block text-indigo-700">
                Make better decisions.
              </span>
            </h1>

            <p className="mt-7 max-w-xl text-base leading-7 text-slate-600 sm:text-lg sm:leading-8">
              Nexora AI helps you analyze datasets, discover meaningful
              patterns, and transform complex information into clear,
              actionable insights.
            </p>

            <div className="mt-9 flex flex-col gap-3 sm:flex-row">
              <Link
                href="/register"
                className="inline-flex h-12 items-center justify-center rounded-lg bg-indigo-600 px-6 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2"
              >
                Get Started
                <span className="ml-2">→</span>
              </Link>

              <Link
                href="/login"
                className="inline-flex h-12 items-center justify-center rounded-lg border border-slate-300 bg-white px-6 text-sm font-semibold text-slate-700 shadow-sm transition hover:border-slate-400 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2"
              >
                Explore Dashboard
              </Link>
            </div>

            <div className="mt-9 flex flex-wrap gap-x-6 gap-y-3 text-sm text-slate-500">
              <span>Dataset analysis</span>
              <span className="text-slate-300">•</span>
              <span>AI-powered insights</span>
              <span className="text-slate-300">•</span>
              <span>Automated reports</span>
            </div>
          </div>

          {/* Product preview */}
          <div className="relative">
            <div className="rounded-2xl border border-slate-200 bg-white/90 p-3 shadow-[0_25px_70px_-35px_rgba(15,23,42,0.35)] backdrop-blur-sm sm:p-4">
              <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                {/* Window header */}
                <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
                  <div>
                    <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                      Nexora workspace
                    </p>

                    <p className="mt-1 text-sm font-semibold text-slate-900">
                      Dataset analysis
                    </p>
                  </div>

                  <div className="flex gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-slate-200" />
                    <span className="h-2 w-2 rounded-full bg-slate-200" />
                    <span className="h-2 w-2 rounded-full bg-slate-200" />
                  </div>
                </div>

                <div className="p-5">
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Analysis workflow
                  </p>

                  <div className="mt-5 space-y-3">
                    <WorkflowStep
                      number="01"
                      title="Upload your dataset"
                      description="Bring your supported data files into the workspace."
                      status="complete"
                    />

                    <WorkflowLine />

                    <WorkflowStep
                      number="02"
                      title="Analyze the data"
                      description="Understand structure, trends and relationships."
                      status="active"
                    />

                    <WorkflowLine />

                    <WorkflowStep
                      number="03"
                      title="Discover insights"
                      description="Turn analysis into understandable findings."
                      status="insight"
                    />
                  </div>

                  <div className="mt-5 rounded-xl border border-indigo-100 bg-indigo-50/70 p-4">
                    <div className="flex gap-3">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-indigo-600 shadow-sm">
                        ✦
                      </div>

                      <div>
                        <p className="text-xs font-semibold text-indigo-900">
                          AI insight
                        </p>

                        <p className="mt-1 text-sm leading-6 text-indigo-900/70">
                          Nexora can highlight important patterns,
                          relationships and changes within your dataset.
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <p className="mt-4 text-center text-xs text-slate-400">
              Product workflow preview — no sample business metrics.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

function WorkflowStep({
  number,
  title,
  description,
  status,
}: {
  number: string;
  title: string;
  description: string;
  status: "complete" | "active" | "insight";
}) {
  const icon =
    status === "complete" ? "✓" : status === "active" ? "→" : "✦";

  return (
    <div className="flex items-center gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-100 text-xs font-bold text-indigo-700">
        {number}
      </div>

      <div className="min-w-0">
        <p className="text-sm font-semibold text-slate-900">{title}</p>

        <p className="mt-0.5 text-xs leading-5 text-slate-500">
          {description}
        </p>
      </div>

      <span
        className={`ml-auto shrink-0 ${
          status === "complete"
            ? "text-emerald-600"
            : "text-indigo-600"
        }`}
      >
        {icon}
      </span>
    </div>
  );
}

function WorkflowLine() {
  return (
    <div className="ml-8 h-3 border-l border-dashed border-slate-300" />
  );
}