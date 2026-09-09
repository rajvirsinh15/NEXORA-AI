import Link from "next/link";

const features = [
  {
    number: "01",
    title: "Dataset Analysis",
    description:
      "Upload your data and quickly understand its structure, fields, values, and overall quality.",
    points: [
      "Understand dataset structure",
      "Review columns and data types",
      "Identify missing or unusual values",
    ],
  },
  {
    number: "02",
    title: "AI-Powered Insights",
    description:
      "Let Nexora identify meaningful patterns and relationships that may be difficult to spot manually.",
    points: [
      "Discover important patterns",
      "Understand relationships",
      "Generate clear explanations",
    ],
  },
  {
    number: "03",
    title: "Interactive Analytics",
    description:
      "Explore your data through visual analytics that make trends and comparisons easier to understand.",
    points: [
      "Visualize important metrics",
      "Explore trends and comparisons",
      "Turn data into understandable views",
    ],
  },
  {
    number: "04",
    title: "Automated Reports",
    description:
      "Turn your analysis into organized reports that are easier to review, communicate, and share.",
    points: [
      "Create structured reports",
      "Summarize important findings",
      "Keep analysis organized",
    ],
  },
  {
    number: "05",
    title: "Secure Workspace",
    description:
      "Keep your analytics workflow organized inside a protected workspace built around user authentication.",
    points: [
      "Authenticated user access",
      "Organized workspace",
      "Controlled application access",
    ],
  },
  {
    number: "06",
    title: "Connected Workflow",
    description:
      "Bring uploading, analysis, insights, dashboards, and reporting together instead of working across separate tools.",
    points: [
      "One analytics workspace",
      "Connected analysis workflow",
      "Designed for future integrations",
    ],
  },
];

const workflow = [
  {
    step: "01",
    title: "Upload",
    description: "Bring your dataset into Nexora.",
  },
  {
    step: "02",
    title: "Analyze",
    description: "Understand structure, trends, and relationships.",
  },
  {
    step: "03",
    title: "Discover",
    description: "Find useful patterns and meaningful insights.",
  },
  {
    step: "04",
    title: "Report",
    description: "Turn your findings into clear reports.",
  },
];

export default function FeaturesPage() {
  return (
    <main className="min-h-screen bg-slate-100 text-slate-900">
      {/* Background */}
      <div className="pointer-events-none fixed inset-0 -z-0 overflow-hidden">
        <div
          className="absolute inset-0 opacity-35"
          style={{
            backgroundImage:
              "linear-gradient(rgba(148,163,184,0.08) 1px, transparent 1px), linear-gradient(90deg, rgba(148,163,184,0.08) 1px, transparent 1px)",
            backgroundSize: "56px 56px",
          }}
        />

        <div className="absolute left-1/2 top-[-300px] h-[650px] w-[900px] -translate-x-1/2 rounded-full bg-indigo-100/60 blur-3xl" />

        <div className="absolute right-[-180px] top-[500px] h-[420px] w-[420px] rounded-full bg-blue-100/50 blur-3xl" />
      </div>

      {/* Hero */}
      <section className="relative border-b border-slate-200 bg-white/70">
        <div className="mx-auto max-w-7xl px-6 py-20 sm:px-8 lg:px-10 lg:py-24">
          <div className="mx-auto max-w-3xl text-center">
            <div className="inline-flex items-center rounded-full border border-indigo-200 bg-indigo-50 px-4 py-2">
              <span className="mr-2 h-1.5 w-1.5 rounded-full bg-indigo-600" />

              <span className="text-xs font-semibold uppercase tracking-[0.14em] text-indigo-700">
                Nexora capabilities
              </span>
            </div>

            <h1 className="mt-6 text-4xl font-bold leading-tight tracking-[-0.035em] text-slate-950 sm:text-5xl lg:text-6xl">
              Everything you need to
              <span className="block text-indigo-700">
                work with your data.
              </span>
            </h1>

            <p className="mx-auto mt-6 max-w-2xl text-base leading-7 text-slate-600 sm:text-lg sm:leading-8">
              Nexora AI brings data analysis, intelligent insights,
              visualization, and reporting into one focused workspace.
            </p>
          </div>
        </div>
      </section>

      {/* Features */}
      <section className="relative py-20 sm:py-24">
        <div className="mx-auto max-w-7xl px-6 sm:px-8 lg:px-10">
          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {features.map((feature) => (
              <article
                key={feature.number}
                className="group rounded-2xl border border-slate-200 bg-white p-7 shadow-sm transition duration-200 hover:-translate-y-1 hover:border-indigo-200 hover:shadow-[0_20px_50px_-35px_rgba(15,23,42,0.45)]"
              >
                <div className="flex items-center justify-between">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-xs font-bold text-indigo-700">
                    {feature.number}
                  </div>

                  <span className="text-lg text-slate-300 transition-colors group-hover:text-indigo-500">
                    →
                  </span>
                </div>

                <h2 className="mt-6 text-xl font-semibold tracking-[-0.015em] text-slate-900">
                  {feature.title}
                </h2>

                <p className="mt-3 text-sm leading-6 text-slate-600">
                  {feature.description}
                </p>

                <ul className="mt-6 space-y-3 border-t border-slate-100 pt-5">
                  {feature.points.map((point) => (
                    <li
                      key={point}
                      className="flex items-start gap-3 text-sm text-slate-600"
                    >
                      <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-[11px] font-bold text-emerald-600">
                        ✓
                      </span>

                      <span>{point}</span>
                    </li>
                  ))}
                </ul>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* Workflow */}
      <section className="relative border-y border-slate-200 bg-white py-20 sm:py-24">
        <div className="mx-auto max-w-7xl px-6 sm:px-8 lg:px-10">
          <div className="grid gap-12 lg:grid-cols-[0.8fr_1.2fr] lg:items-center">
            {/* Text */}
            <div>
              <div className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-3.5 py-1.5">
                <span className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-600">
                  Simple workflow
                </span>
              </div>

              <h2 className="mt-5 text-3xl font-bold tracking-[-0.03em] text-slate-950 sm:text-4xl">
                From raw data to useful insight.
              </h2>

              <p className="mt-5 max-w-lg text-base leading-7 text-slate-600">
                Nexora is designed around a straightforward process so you can
                spend less time moving between tools and more time
                understanding your data.
              </p>

              <Link
                href="/register"
                className="mt-8 inline-flex h-11 items-center justify-center rounded-lg bg-indigo-600 px-5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2"
              >
                Start with Nexora
                <span className="ml-2">→</span>
              </Link>
            </div>

            {/* Workflow cards */}
            <div className="grid gap-4 sm:grid-cols-2">
              {workflow.map((item) => (
                <div
                  key={item.step}
                  className="rounded-2xl border border-slate-200 bg-slate-50 p-6"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold tracking-wider text-indigo-600">
                      {item.step}
                    </span>

                    <span className="text-slate-300">→</span>
                  </div>

                  <h3 className="mt-7 text-lg font-semibold text-slate-900">
                    {item.title}
                  </h3>

                  <p className="mt-2 text-sm leading-6 text-slate-600">
                    {item.description}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="relative py-20 sm:py-24">
        <div className="mx-auto max-w-5xl px-6 sm:px-8">
          <div className="overflow-hidden rounded-3xl border border-indigo-200 bg-indigo-50 px-7 py-12 text-center sm:px-12">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-indigo-600">
              Ready to explore your data?
            </p>

            <h2 className="mt-4 text-3xl font-bold tracking-[-0.03em] text-slate-950 sm:text-4xl">
              Make your data easier to understand.
            </h2>

            <p className="mx-auto mt-4 max-w-xl text-sm leading-6 text-slate-600 sm:text-base">
              Start with your dataset and explore the analytics workflow
              inside Nexora AI.
            </p>

            <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
              <Link
                href="/register"
                className="inline-flex h-11 items-center justify-center rounded-lg bg-indigo-600 px-6 text-sm font-semibold text-white transition hover:bg-indigo-700"
              >
                Get Started
              </Link>

              <Link
                href="/dashboard"
                className="inline-flex h-11 items-center justify-center rounded-lg border border-slate-300 bg-white px-6 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
              >
                Explore Dashboard
              </Link>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}