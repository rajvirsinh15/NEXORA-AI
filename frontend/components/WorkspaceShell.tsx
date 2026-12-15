"use client";
import Appearance from "./Appearance";
import NexoraMark from "./NexoraMark";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";

import {

  BarChart3,
  BrainCircuit,
  Database,
  FileBarChart2,
  Home,
  Layers3,
  LineChart,
  LogOut,
  Menu,
  MessageSquareText,
  Settings,
  X,
} from "lucide-react";

type Props = {
  children: React.ReactNode;
  title: string;
  eyebrow?: string;
  description?: string;
  actions?: React.ReactNode;
  datasetId?: number;
};

const mainLinks = [
  {
    label: "Dashboard",
    href: "/dashboard",
    icon: Home,
  },
  {
    label: "Data Library",
    href: "/datasets",
    icon: Database,
  },
  {
    label: "Reports",
    href: "/reports",
    icon: FileBarChart2,
  },
];

const workflowLinks = [
  {
    label: "Analytics",
    key: "analytics",
    icon: BarChart3,
  },
  {
    label: "Visualizations",
    key: "visualization",
    icon: LineChart,
  },
  {
    label: "Data Preparation",
    key: "preprocessing",
    icon: Layers3,
  },
  {
    label: "Machine Learning",
    key: "ml",
    icon: BrainCircuit,
  },
  {
    label: "Ask Nexora AI",
    key: "ask-nexora",
    icon: MessageSquareText,
  },
];

export default function WorkspaceShell({
  children,
  title,
  eyebrow = "NEXORA AI WORKSPACE",
  description,
  actions,
  datasetId,
}: Props) {
  const router = useRouter();
  const pathname = usePathname();

  // Extract the dataset ID from the current route.
  // Example: /datasets/9/analytics -> 9
  const routeDatasetId = pathname.match(
    /^\/datasets\/(\d+)/
  )?.[1];

  // Prefer the explicitly provided dataset ID.
  // Otherwise, use the ID extracted from the URL.
  const activeDatasetId =
    datasetId ??
    (routeDatasetId ? Number(routeDatasetId) : undefined);

  const [mobileOpen, setMobileOpen] = useState(false);

  const [userName, setUserName] = useState("NEXORA Workspace");

  const [userEmail, setUserEmail] = useState(
    "Personal data environment"
  );

  // Authentication and user information.
  useEffect(() => {
    const token = localStorage.getItem("token");

    if (!token) {
      window.location.replace("/login");
      return;
    }

    try {
      const user = JSON.parse(
        localStorage.getItem("user") || "{}"
      );

      setUserName(
        user.name ||
          user.fullName ||
          user.username ||
          "NEXORA Workspace"
      );

      setUserEmail(
        user.email || "Personal data environment"
      );
    } catch {
      // Keep safe fallback labels if stored user data is invalid.
      setUserName("NEXORA Workspace");
      setUserEmail("Personal data environment");
    }
  }, [router]);

  // Close mobile navigation after route changes.
  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  // Other tabs and pages restored from browser history must recheck the session.
  useEffect(() => {
    const original = localStorage.getItem("token");
    const checkSession = () => {
      const current = localStorage.getItem("token");
      if (!current || current !== original) {
        sessionStorage.removeItem("nexora-email-request");
        window.location.replace(current ? "/dashboard" : "/login");
      }
    };
    window.addEventListener("storage", checkSession);
    window.addEventListener("pageshow", checkSession);
    return () => {
      window.removeEventListener("storage", checkSession);
      window.removeEventListener("pageshow", checkSession);
    };
  }, []);

  // Logout.
  const logout = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    localStorage.removeItem("verifyEmail");
    sessionStorage.removeItem("nexora-email-request");

    window.location.replace("/login");
  };

  // Main navigation active state.
  const isMainActive = (href: string) => {
    if (href === "/datasets") {
      return (
        pathname === "/datasets" ||
        /^\/datasets\/\d+$/.test(pathname)
      );
    }

    return pathname === href || pathname.startsWith(`${href}/`);
  };

  // Navigate to a workflow while preserving the selected dataset.
  const navigateToWorkflow = (key: string) => {
    if (!activeDatasetId) {
      router.push("/dashboard?tool=" + key);
      return;
    }

    router.push(`/datasets/${activeDatasetId}/${key}`);
  };

  return (
    <div className="nx-work min-h-screen bg-[#f5f7fb] text-slate-900">

      {/* Mobile navigation overlay */}
      {mobileOpen && (
        <button
          aria-label="Close navigation overlay"
          onClick={() => setMobileOpen(false)}
          className="fixed inset-0 z-40 bg-slate-950/35 lg:hidden"
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-[255px] flex-col border-r border-slate-200 bg-white transition-transform duration-200 lg:translate-x-0 ${
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >

        {/* Logo */}
        <div className="flex h-[76px] shrink-0 items-center border-b border-slate-100 px-3">

          <NexoraMark/>
          <div className="ml-3">
            <p className="text-sm font-extrabold tracking-tight text-slate-950">
              NEXORA AI
            </p>

            <p className="text-[9px] font-bold uppercase tracking-[0.16em] text-slate-400">
              Data Intelligence
            </p>
          </div>

          <div className="ml-auto"><Appearance/></div>
          <button
            aria-label="Close sidebar"
            onClick={() => setMobileOpen(false)}
            className="ml-auto rounded-lg p-2 text-slate-400 hover:bg-slate-100 lg:hidden"
          >
            <X size={17} />
          </button>
        </div>

        {/* Sidebar navigation */}
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">

          {/* Main workspace */}
          <p className="px-3 text-[10px] font-bold uppercase tracking-[0.18em] text-slate-400">
            Workspace
          </p>

          <nav className="mt-3 space-y-1">
            {mainLinks.map(({ label, href, icon: Icon }) => {
              const active = isMainActive(href);

              return (
                <button
                  key={href}
                  onClick={() => router.push(href === "/reports" && activeDatasetId ? `/reports?id=${activeDatasetId}` : href)}
                  aria-current={active ? "page" : undefined}
                  className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-semibold transition ${
                    active
                      ? "bg-indigo-50 text-indigo-700"
                      : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                  }`}
                >
                  <Icon size={17} />

                  {label}

                  {active && (
                    <span className="ml-auto h-1.5 w-1.5 rounded-full bg-indigo-600" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Dataset workflows */}
          <p className="mt-4 px-3 text-[10px] font-bold uppercase tracking-[0.18em] text-slate-400">
            Data workflows
          </p>

          {activeDatasetId && (
            <div className="mx-3 mt-3 rounded-lg bg-indigo-50 px-3 py-2">
              <p className="text-[9px] font-semibold uppercase tracking-wider text-indigo-500">
                Selected dataset
              </p>

              <p className="mt-0.5 text-xs font-bold text-indigo-800">
                Dataset #{activeDatasetId}
              </p>
            </div>
          )}

          <nav className="mt-3 space-y-1">
            {workflowLinks.map(({ label, key, icon: Icon }) => {
              const href = activeDatasetId
                ? `/datasets/${activeDatasetId}/${key}`
                : "/datasets";

              const active =
                Boolean(activeDatasetId) &&
                pathname === href;

              return (
                <button
                  key={key}
                  title={
                    !activeDatasetId
                      ? "Choose a dataset on the dashboard"
                      : label
                  }
                  onClick={() => navigateToWorkflow(key)}
                  aria-current={active ? "page" : undefined}
                  className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-medium transition ${
                    active
                      ? "bg-indigo-50 text-indigo-700"
                      : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                  }`}
                >
                  <Icon size={17} />

                  {label}

                  {active && (
                    <span className="ml-auto h-1.5 w-1.5 rounded-full bg-indigo-600" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Management */}
          <p className="mt-4 px-3 text-[10px] font-bold uppercase tracking-[0.18em] text-slate-400">
            Manage
          </p>

          <nav className="mt-3 space-y-1">

            <button
              onClick={() => router.push("/settings")}
              className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-medium transition ${
                pathname.startsWith("/settings")
                  ? "bg-indigo-50 text-indigo-700"
                  : "text-slate-600 hover:bg-slate-50"
              }`}
            >
              <Settings size={17} />
              Settings
            </button>

            <button
              onClick={logout}
              className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-medium text-slate-600 transition hover:bg-red-50 hover:text-red-600"
            >
              <LogOut size={17} />
              Sign out
            </button>

          </nav>

        </div>

        {/* User profile */}
        <div className="border-t border-slate-100 p-4">

          <div className="flex items-center gap-3 rounded-xl bg-slate-50 p-3">

            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-indigo-100 text-sm font-bold text-indigo-700">
              {(userName[0] || "N").toUpperCase()}
            </div>

            <div className="min-w-0">
              <p className="truncate text-xs font-bold text-slate-800">
                {userName}
              </p>

              <p className="truncate text-[10px] text-slate-400">
                {userEmail}
              </p>
            </div>

          </div>
        </div>

      </aside>

      {/* Main workspace area */}
      <div className="min-h-screen lg:pl-[255px]">

        {/* Topbar */}
        <header className="sticky top-0 z-30 flex min-h-[76px] items-center justify-between gap-4 border-b border-slate-200 bg-white/95 px-4 backdrop-blur sm:px-7 lg:px-9">

          <div className="flex min-w-0 items-center gap-3">

            {/* Mobile menu */}
            <button
              aria-label="Open navigation"
              onClick={() => setMobileOpen(true)}
              className="rounded-xl border border-slate-200 p-2.5 text-slate-600 hover:bg-slate-50 lg:hidden"
            >
              <Menu size={18} />
            </button>

            <div className="min-w-0">

              <p className="text-[9px] font-bold uppercase tracking-[0.18em] text-indigo-600">
                {eyebrow}
              </p>

              <h1 className="truncate text-lg font-bold tracking-tight text-slate-950 sm:text-xl">
                {title}
              </h1>

              {description && (
                <p className="hidden truncate text-xs text-slate-500 sm:block">
                  {description}
                </p>
              )}

            </div>
          </div>

          {/* Page actions */}
          {actions && (
            <div className="flex shrink-0 items-center gap-2">
              {actions}
            </div>
          )}

        </header>

        {/* Page content */}
        <main className="mx-auto w-full max-w-[1600px] px-4 py-6 sm:px-7 lg:px-9 lg:py-8">
          {children}
        </main>

      </div>
    </div>
  );
}
