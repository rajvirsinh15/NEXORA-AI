const features = [
  {
    number: "01",
    title: "AI-Powered Analytics",
    description:
      "Analyze your datasets and turn complex information into clear, understandable insights.",
  },
  {
    number: "02",
    title: "Intelligent Insights",
    description:
      "Discover important patterns, relationships, and trends that can support better decisions.",
  },
  {
    number: "03",
    title: "Interactive Dashboards",
    description:
      "Explore your data through clean visualizations and dashboards designed for quick understanding.",
  },
  {
    number: "04",
    title: "Automated Reports",
    description:
      "Transform analysis into structured reports that are easier to review, share, and understand.",
  },
  {
    number: "05",
    title: "Secure Workspace",
    description:
      "Keep your datasets and analytics inside an organized workspace with authentication and access control.",
  },
  {
    number: "06",
    title: "Flexible Integrations",
    description:
      "Connect your analytics workflow with the tools and services your application already uses.",
  },
];

export default function Features() {
  return (
    <section
      id="features"
      className="relative overflow-hidden border-b border-slate-200 bg-white py-24 sm:py-28"
    >
      {/* Subtle background decoration */}
      <div className="pointer-events-none absolute inset-0">
        <div
          className="absolute inset-0 opacity-30"
          style={{
            backgroundImage:
              "linear-gradient(rgba(148,163,184,0.08) 1px, transparent 1px), linear-gradient(90deg, rgba(148,163,184,0.08) 1px, transparent 1px)",
            backgroundSize: "56px 56px",
            maskImage:
              "linear-gradient(to bottom, transparent, black 20%, black 80%, transparent)",
            WebkitMaskImage:
              "linear-gradient(to bottom, transparent, black 20%, black 80%, transparent)",
          }}
        />

        <div className="absolute left-[-180px] top-[180px] h-[360px] w-[360px] rounded-full bg-indigo-50/70 blur-3xl" />

        <div className="absolute right-[-180px] bottom-[80px] h-[360px] w-[360px] rounded-full bg-blue-50/60 blur-3xl" />
      </div>

      <div className="relative mx-auto max-w-7xl px-6 sm:px-8 lg:px-10">
        {/* Section heading */}
        <div className="mx-auto max-w-2xl text-center">
          <div className="mb-4 inline-flex items-center rounded-full border border-indigo-100 bg-indigo-50 px-3.5 py-1.5">
            <span className="mr-2 h-1.5 w-1.5 rounded-full bg-indigo-600" />

            <span className="text-xs font-semibold uppercase tracking-[0.14em] text-indigo-700">
              Built for better decisions
            </span>
          </div>

          <h2 className="text-3xl font-bold tracking-[-0.03em] text-slate-950 sm:text-4xl">
            Everything you need to understand your data
          </h2>

          <p className="mt-5 text-base leading-7 text-slate-600 sm:text-lg">
            Nexora brings analysis, insights, visualization, and reporting
            together in one focused workspace.
          </p>
        </div>

        {/* Feature cards */}
        <div className="mt-14 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {features.map((feature) => (
            <div
              key={feature.number}
              className="group rounded-2xl border border-slate-200 bg-slate-50/80 p-7 transition duration-200 hover:-translate-y-1 hover:border-indigo-200 hover:bg-white hover:shadow-[0_18px_45px_-30px_rgba(15,23,42,0.35)]"
            >
              <div className="flex items-start justify-between">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-100 text-xs font-bold text-indigo-700">
                  {feature.number}
                </div>

                <span className="text-lg text-slate-300 transition group-hover:text-indigo-500">
                  →
                </span>
              </div>

              <h3 className="mt-6 text-lg font-semibold tracking-[-0.01em] text-slate-900">
                {feature.title}
              </h3>

              <p className="mt-3 text-sm leading-6 text-slate-600">
                {feature.description}
              </p>
            </div>
          ))}
        </div>

        {/* Bottom statement */}
        <div className="mx-auto mt-16 max-w-3xl rounded-2xl border border-indigo-100 bg-indigo-50/60 px-6 py-7 text-center sm:px-10">
          <p className="text-sm font-medium leading-6 text-indigo-900 sm:text-base">
            From raw datasets to understandable insights, Nexora is designed
            to make data analysis simpler and more useful.
          </p>
        </div>
      </div>
    </section>
  );
}