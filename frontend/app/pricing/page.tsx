import Link from "next/link";

const plans = [
  {
    name: "Starter",
    description: "For individuals exploring data analytics.",
    price: "Free",
    period: "",
    features: [
      "Basic dataset analysis",
      "Essential visualizations",
      "Personal workspace",
      "Basic reports",
    ],
    button: "Get Started",
    highlighted: false,
  },
  {
    name: "Professional",
    description: "For teams that need deeper analysis and insights.",
    price: "Coming soon",
    period: "",
    features: [
      "Advanced analytics",
      "AI-powered insights",
      "Interactive dashboards",
      "Advanced reports",
      "Team collaboration",
    ],
    button: "Get Started",
    highlighted: true,
  },
  {
    name: "Enterprise",
    description: "For organizations with larger analytics workflows.",
    price: "Let's talk",
    period: "",
    features: [
      "Advanced analytics workflows",
      "Secure team workspace",
      "Custom integrations",
      "Priority support",
      "Scalable infrastructure",
    ],
    button: "Contact Us",
    highlighted: false,
  },
];

export default function PricingPage() {
  return (
    <main className="min-h-screen bg-slate-100 text-slate-900">
      {/* Background */}
      <div className="pointer-events-none fixed inset-0 -z-0">
        <div
          className="absolute inset-0 opacity-30"
          style={{
            backgroundImage:
              "linear-gradient(rgba(148,163,184,0.08) 1px, transparent 1px), linear-gradient(90deg, rgba(148,163,184,0.08) 1px, transparent 1px)",
            backgroundSize: "56px 56px",
          }}
        />

        <div className="absolute left-1/2 top-[-260px] h-[600px] w-[850px] -translate-x-1/2 rounded-full bg-indigo-100/60 blur-3xl" />
      </div>

      {/* Header */}
      <section className="relative border-b border-slate-200 bg-white/70">
        <div className="mx-auto max-w-7xl px-6 py-16 text-center sm:px-8 lg:px-10 lg:py-20">
          <div className="mx-auto inline-flex items-center rounded-full border border-indigo-200 bg-indigo-50 px-3.5 py-1.5">
            <span className="mr-2 h-1.5 w-1.5 rounded-full bg-indigo-600" />

            <span className="text-xs font-semibold uppercase tracking-[0.14em] text-indigo-700">
              Simple and transparent
            </span>
          </div>

          <h1 className="mx-auto mt-5 max-w-3xl text-4xl font-bold tracking-[-0.035em] text-slate-950 sm:text-5xl">
            Choose the workspace that fits your needs
          </h1>

          <p className="mx-auto mt-5 max-w-2xl text-base leading-7 text-slate-600 sm:text-lg">
            Start with the essentials and move to more advanced analytics as
            your workflow grows.
          </p>
        </div>
      </section>

      {/* Pricing */}
      <section className="relative mx-auto max-w-7xl px-6 py-16 sm:px-8 lg:px-10 lg:py-20">
        <div className="grid gap-6 lg:grid-cols-3">
          {plans.map((plan) => (
            <div
              key={plan.name}
              className={`relative flex flex-col rounded-2xl border p-7 ${
                plan.highlighted
                  ? "border-indigo-300 bg-white shadow-[0_24px_60px_-35px_rgba(79,70,229,0.45)]"
                  : "border-slate-200 bg-white"
              }`}
            >
              {plan.highlighted && (
                <div className="absolute right-5 top-5 rounded-full bg-indigo-100 px-3 py-1 text-[11px] font-semibold text-indigo-700">
                  Recommended
                </div>
              )}

              <div>
                <h2 className="text-xl font-semibold text-slate-900">
                  {plan.name}
                </h2>

                <p className="mt-3 min-h-[48px] text-sm leading-6 text-slate-500">
                  {plan.description}
                </p>
              </div>

              <div className="mt-7 border-b border-slate-200 pb-7">
                <p
                  className={`text-2xl font-bold tracking-tight ${
                    plan.price === "Free"
                      ? "text-slate-950"
                      : "text-indigo-700"
                  }`}
                >
                  {plan.price}
                </p>

                {plan.period && (
                  <p className="mt-1 text-sm text-slate-400">
                    {plan.period}
                  </p>
                )}
              </div>

              <ul className="mt-7 flex-1 space-y-4">
                {plan.features.map((feature) => (
                  <li
                    key={feature}
                    className="flex gap-3 text-sm text-slate-600"
                  >
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-indigo-50 text-xs font-bold text-indigo-600">
                      ✓
                    </span>

                    <span>{feature}</span>
                  </li>
                ))}
              </ul>

              <div className="mt-8">
                <Link
                  href="/register"
                  className={`flex h-11 w-full items-center justify-center rounded-lg text-sm font-semibold transition ${
                    plan.highlighted
                      ? "bg-indigo-600 text-white hover:bg-indigo-700"
                      : "border border-slate-300 bg-white text-slate-700 hover:border-slate-400 hover:bg-slate-50"
                  }`}
                >
                  {plan.button}
                </Link>
              </div>
            </div>
          ))}
        </div>

        {/* Bottom note */}
        <div className="mx-auto mt-12 max-w-3xl rounded-2xl border border-slate-200 bg-white p-6 text-center">
          <h3 className="text-base font-semibold text-slate-900">
            Need more information?
          </h3>

          <p className="mt-2 text-sm leading-6 text-slate-500">
            Nexora AI is being built to support everything from individual
            analysis to larger data workflows.
          </p>
        </div>
      </section>
    </main>
  );
}