"use client";

import { useEffect, useMemo, useState } from "react";
import axios from "axios";
import { usePathname, useRouter } from "next/navigation";
import {
  Activity,
  ArrowRight,
  BarChart3,
  Bell,
  BrainCircuit,
  CheckCircle2,
  ChevronRight,
  Clock3,
  Database,
  FileBarChart2,
  FileSpreadsheet,
  Gauge,
  HardDrive,
  Home,
  Layers3,
  LineChart,
  LogOut,
  Menu,
  MessageSquareText,
  MoreHorizontal,
  Plus,
  RefreshCw,
  Search,
  Settings,
  Sparkles,
  Table2,
  Target,
  UploadCloud,
  X,
} from "lucide-react";

const API = "http://localhost:5000/api";

interface Dataset {
  id: number;
  name: string;
  original_filename?: string;
  file_type?: string;
  file_size?: number;
  status?: string;
  processing_stage?: string;
  row_count?: number;
  column_count?: number;
  rows?: number;
  columns?: number;
  created_at?: string;
  updated_at?: string;
}

const navItems = [
  { label: "Dashboard", icon: Home, path: "/dashboard" },
  { label: "Data Library", icon: Database, path: "/datasets" },
  { label: "Reports", icon: FileBarChart2, path: "/reports" },
];

const workspaceItems = [
  { label: "Analytics", icon: BarChart3 },
  { label: "Visualizations", icon: LineChart },
  { label: "Data Preparation", icon: Layers3 },
  { label: "Machine Learning", icon: BrainCircuit },
  { label: "Ask Nexora AI", icon: MessageSquareText },
];

function rowsOf(d: Dataset) {
  return Number(d.row_count ?? d.rows ?? 0);
}

function columnsOf(d: Dataset) {
  return Number(d.column_count ?? d.columns ?? 0);
}

function sizeOf(d: Dataset) {
  return Number(d.file_size ?? 0);
}

function formatBytes(bytes: number) {
  if (!bytes) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function relativeTime(value?: string) {
  if (!value) return "Recently";
  const time = new Date(value).getTime();
  if (Number.isNaN(time)) return "Recently";

  const seconds = Math.max(0, Math.floor((Date.now() - time) / 1000));
  if (seconds < 60) return "Just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;

  return new Date(value).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
  });
}

function statusOf(d: Dataset) {
  const status = `${d.status || ""} ${d.processing_stage || ""}`.toLowerCase();
  if (status.includes("error") || status.includes("fail")) return "attention";
  if (status.includes("process") || status.includes("upload")) return "processing";
  if (status.includes("analy")) return "analyzed";
  return "ready";
}

function fileTypeOf(d: Dataset) {
  const filename = d.original_filename || d.name || "";
  return filename.split(".").pop()?.toUpperCase() || d.file_type?.toUpperCase() || "FILE";
}

export default function DashboardPage() {
  const router = useRouter();
  const pathname = usePathname();

  const handleLogout = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    localStorage.removeItem("verifyEmail");

    router.replace("/login");
  };

  const [datasets, setDatasets] = useState<Dataset[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [message, setMessage] = useState("");

  const token = () =>
    typeof window === "undefined" ? null : localStorage.getItem("token");

  const loadDatasets = async (refresh = false) => {
    try {
      refresh ? setRefreshing(true) : setLoading(true);
      const t = token();

      if (!t) {
        router.replace("/login");
        return;
      }

      const response = await axios.get(`${API}/upload/datasets`, {
        headers: { Authorization: `Bearer ${t}` },
      });

      setDatasets(response.data?.datasets || []);
    } catch (error: any) {
      console.error("Dashboard load failed:", error);
      setMessage(error?.response?.data?.message || "Could not load workspace data.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadDatasets();
  }, []);

  const sortedDatasets = useMemo(
    () =>
      [...datasets].sort(
        (a, b) =>
          new Date(b.updated_at || b.created_at || 0).getTime() -
          new Date(a.updated_at || a.created_at || 0).getTime()
      ),
    [datasets]
  );

  const latest = sortedDatasets[0];

  const stats = useMemo(() => {
    const analyzed = datasets.filter((d) => statusOf(d) === "analyzed").length;
    const processing = datasets.filter((d) => statusOf(d) === "processing").length;
    const attention = datasets.filter((d) => statusOf(d) === "attention").length;

    return {
      datasets: datasets.length,
      records: datasets.reduce((sum, d) => sum + rowsOf(d), 0),
      fields: datasets.reduce((sum, d) => sum + columnsOf(d), 0),
      storage: datasets.reduce((sum, d) => sum + sizeOf(d), 0),
      analyzed,
      processing,
      attention,
    };
  }, [datasets]);

  const readiness = stats.datasets
    ? Math.round((stats.analyzed / stats.datasets) * 100)
    : 0;

  const upload = async () => {
    if (!selectedFile) {
      setMessage("Please choose a dataset first.");
      return;
    }

    try {
      setUploading(true);
      const t = token();

      if (!t) {
        router.replace("/login");
        return;
      }

      const form = new FormData();
      form.append("file", selectedFile);

      const response = await axios.post(`${API}/upload/dataset`, form, {
        headers: { Authorization: `Bearer ${t}` },
      });

      if (!response.data?.success) {
        throw new Error(response.data?.message || "Upload failed.");
      }

      setSelectedFile(null);
      setUploadOpen(false);
      setMessage("Dataset uploaded successfully.");
      await loadDatasets(true);
    } catch (error: any) {
      setMessage(error?.response?.data?.message || "Dataset upload failed.");
    } finally {
      setUploading(false);
    }
  };

  const goToDataset = (id: number) => router.push(`/datasets/${id}`);

  const goToWorkspace = (label: string) => {
    if (!latest) {
      setMessage("Upload a dataset first to use this workspace.");
      return;
    }

    if (label === "Analytics") router.push(`/datasets/${latest.id}/analytics`);
    else if (label === "Visualizations") router.push(`/datasets/${latest.id}/visualization`);
    else if (label === "Machine Learning") router.push(`/datasets/${latest.id}/ml`);
    else if (label === "Data Preparation") router.push(`/datasets/${latest.id}/preprocessing`);
    else goToDataset(latest.id);
  };

  if (loading) {
    return (
      <main className="min-h-screen bg-[#f5f7fb] p-6">
        <div className="mx-auto max-w-[1600px] animate-pulse">
          <div className="h-12 w-full rounded-2xl bg-white" />
          <div className="mt-5 grid gap-4 xl:grid-cols-[250px_1fr]">
            <div className="h-[760px] rounded-2xl bg-white" />
            <div>
              <div className="h-48 rounded-3xl bg-white" />
              <div className="mt-5 grid gap-4 md:grid-cols-4">
                {[1, 2, 3, 4].map((n) => <div key={n} className="h-32 rounded-2xl bg-white" />)}
              </div>
              <div className="mt-5 h-[430px] rounded-3xl bg-white" />
            </div>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#f5f7fb] text-slate-900">
      <div className="flex min-h-screen">
        {sidebarOpen && (
          <button
            aria-label="Close sidebar"
            className="fixed inset-0 z-30 bg-slate-950/25 lg:hidden"
            onClick={() => setSidebarOpen(false)}
          />
        )}

        <aside
          className={`fixed inset-y-0 left-0 z-40 flex w-[255px] flex-col border-r border-slate-200 bg-white transition-transform lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 ${
            sidebarOpen ? "translate-x-0" : "-translate-x-full"
          }`}
        >
          <div className="flex h-[76px] items-center border-b border-slate-100 px-6">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-lg shadow-indigo-600/20">
              <Sparkles size={19} />
            </div>
            <div className="ml-3">
              <p className="text-sm font-extrabold tracking-tight text-slate-950">NEXORA AI</p>
              <p className="text-[9px] font-bold uppercase tracking-[0.16em] text-slate-400">Data Intelligence</p>
            </div>
            <button
              onClick={() => setSidebarOpen(false)}
              className="ml-auto rounded-lg p-2 text-slate-400 hover:bg-slate-100 lg:hidden"
            >
              <X size={17} />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto px-4 py-5">
            <p className="px-3 text-[9px] font-bold uppercase tracking-[0.18em] text-slate-400">
              Workspace
            </p>

            <nav className="mt-2 space-y-1">
              {navItems.map((item) => {
                const active = pathname === item.path;
                const Icon = item.icon;

                return (
                  <button
                    key={item.label}
                    onClick={() => {
                      router.push(item.path);
                      setSidebarOpen(false);
                    }}
                    className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-semibold transition ${
                      active
                        ? "bg-indigo-50 text-indigo-700"
                        : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                    }`}
                  >
                    <Icon size={17} />
                    {item.label}
                    {active && <span className="ml-auto h-1.5 w-1.5 rounded-full bg-indigo-600" />}
                  </button>
                );
              })}
            </nav>

            <p className="mt-7 px-3 text-[9px] font-bold uppercase tracking-[0.18em] text-slate-400">
              Data workflows
            </p>

            <nav className="mt-2 space-y-1">
              {workspaceItems.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.label}
                    onClick={() => goToWorkspace(item.label)}
                    className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-medium text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
                  >
                    <Icon size={17} />
                    {item.label}
                  </button>
                );
              })}
            </nav>

            <p className="mt-7 px-3 text-[9px] font-bold uppercase tracking-[0.18em] text-slate-400">
              Manage
            </p>

            <nav className="mt-2 space-y-1">
              {/* Settings */}
              <button
                onClick={() => router.push("/settings")}
                className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-medium text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
              >
                <Settings size={17} />
                Settings
              </button>

              {/* Logout */}
              <button
                type="button"
                onClick={handleLogout}
                className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-medium text-slate-600 transition hover:bg-red-50 hover:text-red-600"
              >
                <LogOut size={17} />
                Logout
              </button>
            </nav>

            <div className="mt-8 rounded-2xl bg-slate-950 p-4 text-white">
              <div className="flex items-center gap-2">
                <Gauge size={16} className="text-indigo-300" />
                <span className="text-xs font-bold">Workspace readiness</span>
              </div>
              <p className="mt-3 text-3xl font-bold">{readiness}%</p>
              <p className="mt-1 text-[10px] leading-4 text-slate-400">
                Based on datasets currently analyzed in your workspace.
              </p>
              <div className="mt-4 h-1.5 rounded-full bg-white/10">
                <div className="h-full rounded-full bg-indigo-400" style={{ width: `${readiness}%` }} />
              </div>
            </div>
          </div>

          <div className="border-t border-slate-100 p-4">
            <div className="flex items-center gap-3 rounded-xl bg-slate-50 p-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-indigo-100 text-sm font-bold text-indigo-700">
                N
              </div>
              <div className="min-w-0">
                <p className="truncate text-xs font-bold text-slate-800">NEXORA Workspace</p>
                <p className="truncate text-[10px] text-slate-400">Personal data environment</p>
              </div>
            </div>
          </div>
        </aside>

        <div className="min-w-0 flex-1">
          <header className="sticky top-0 z-20 flex h-[76px] items-center justify-between border-b border-slate-200 bg-white/95 px-5 backdrop-blur sm:px-7 lg:px-9">
            <div className="flex items-center gap-3">
              <button
                onClick={() => setSidebarOpen(true)}
                className="rounded-xl border border-slate-200 p-2.5 text-slate-600 lg:hidden"
              >
                <Menu size={18} />
              </button>

              <div>
                <p className="text-[9px] font-bold uppercase tracking-[0.18em] text-indigo-600">
                  Command Center
                </p>
                <h1 className="text-lg font-bold tracking-tight text-slate-950 sm:text-xl">
                  Workspace Overview
                </h1>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => loadDatasets(true)}
                disabled={refreshing}
                className="hidden h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 sm:flex"
              >
                <RefreshCw size={15} className={refreshing ? "animate-spin" : ""} />
                Refresh
              </button>

              <button
                className="relative flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 hover:bg-slate-50"
                title="Workspace notifications"
              >
                <Bell size={17} />
                {(stats.processing > 0 || stats.attention > 0) && (
                  <span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-amber-500" />
                )}
              </button>

              <button
                onClick={() => setUploadOpen(true)}
                className="inline-flex h-10 items-center gap-2 rounded-xl bg-indigo-600 px-4 text-xs font-bold text-white shadow-sm hover:bg-indigo-700"
              >
                <Plus size={16} />
                <span className="hidden sm:inline">Upload Dataset</span>
              </button>
            </div>
          </header>

          <div className="mx-auto max-w-[1450px] px-5 py-6 sm:px-7 lg:px-9 lg:py-8">
            {message && (
              <div className="mb-5 flex items-center justify-between rounded-xl border border-indigo-100 bg-indigo-50 px-4 py-3 text-xs font-semibold text-indigo-700">
                {message}
                <button onClick={() => setMessage("")}><X size={15} /></button>
              </div>
            )}

            <section className="grid gap-5 xl:grid-cols-[1.45fr_.55fr]">
              <div className="relative overflow-hidden rounded-[28px] bg-slate-950 p-7 text-white shadow-xl shadow-slate-900/10 sm:p-9">
                <div className="absolute -right-20 -top-28 h-72 w-72 rounded-full bg-indigo-500/20 blur-3xl" />
                <div className="absolute bottom-0 right-1/3 h-48 w-48 rounded-full bg-violet-500/10 blur-3xl" />

                <div className="relative">
                  <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.18em] text-indigo-300">
                    <Sparkles size={13} />
                    Intelligent data workspace
                  </div>

                  <h2 className="mt-5 max-w-2xl text-3xl font-bold leading-tight tracking-tight sm:text-4xl">
                    Everything happening across your data, in one place.
                  </h2>

                  <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-400">
                    Track your datasets, understand their readiness, continue analysis,
                    create visualizations and move into machine learning without losing context.
                  </p>

                  <div className="mt-7 flex flex-wrap gap-3">
                    {latest ? (
                      <>
                        <button
                          onClick={() => goToDataset(latest.id)}
                          className="inline-flex h-11 items-center gap-2 rounded-xl bg-white px-5 text-xs font-bold text-slate-950 hover:bg-slate-100"
                        >
                          Open latest dataset
                          <ArrowRight size={15} />
                        </button>
                        <button
                          onClick={() => goToWorkspace("Ask Nexora AI")}
                          className="inline-flex h-11 items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-5 text-xs font-semibold text-white hover:bg-white/10"
                        >
                          <MessageSquareText size={15} />
                          Continue with AI
                        </button>
                      </>
                    ) : (
                      <button
                        onClick={() => setUploadOpen(true)}
                        className="inline-flex h-11 items-center gap-2 rounded-xl bg-white px-5 text-xs font-bold text-slate-950"
                      >
                        <UploadCloud size={15} />
                        Upload your first dataset
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div className="rounded-[28px] border border-slate-200 bg-white p-6 shadow-sm">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-[9px] font-bold uppercase tracking-[0.18em] text-indigo-600">
                      Live workspace
                    </p>
                    <h2 className="mt-1 text-lg font-bold text-slate-950">Current status</h2>
                  </div>
                  <Activity size={19} className="text-slate-300" />
                </div>

                <div className="mt-6 space-y-4">
                  <LiveStatus icon={Database} label="Data assets" value={`${stats.datasets}`} />
                  <LiveStatus icon={CheckCircle2} label="Analyzed" value={`${stats.analyzed}`} />
                  <LiveStatus icon={Clock3} label="Processing" value={`${stats.processing}`} />
                  <LiveStatus icon={Target} label="Needs attention" value={`${stats.attention}`} />
                </div>

                <div className="mt-6 rounded-xl bg-slate-50 p-3 text-[10px] leading-5 text-slate-500">
                  Values are calculated from the datasets currently available in your workspace.
                </div>
              </div>
            </section>

            <section className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <Metric icon={Database} title="Datasets" value={stats.datasets.toLocaleString()} note="Data assets" />
              <Metric icon={Table2} title="Records" value={stats.records.toLocaleString()} note="Rows across datasets" />
              <Metric icon={Layers3} title="Data fields" value={stats.fields.toLocaleString()} note="Columns across datasets" />
              <Metric icon={HardDrive} title="Storage" value={formatBytes(stats.storage)} note="Workspace usage" />
            </section>

            <section className="mt-5 grid gap-5 xl:grid-cols-[1.15fr_.85fr]">
              <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-7">
                <div className="flex items-start justify-between">
                  <div>
                    <p className="text-[9px] font-bold uppercase tracking-[0.18em] text-indigo-600">
                      Continue working
                    </p>
                    <h2 className="mt-1.5 text-xl font-bold tracking-tight text-slate-950">
                      Data workflow
                    </h2>
                    <p className="mt-1 text-xs leading-5 text-slate-500">
                      Move through NexoraAI from understanding to modeling.
                    </p>
                  </div>
                  <Layers3 size={20} className="text-slate-300" />
                </div>

                <div className="mt-6 grid gap-3 sm:grid-cols-2">
                  {[
                    ["Understand data", "Quality, schema and dataset intelligence", BarChart3, "Analytics"],
                    ["Explore visually", "Build analytical charts and relationships", LineChart, "Visualizations"],
                    ["Prepare data", "Clean and prepare fields for analysis", Layers3, "Data Preparation"],
                    ["Train models", "Train and evaluate predictive models", BrainCircuit, "Machine Learning"],
                  ].map(([title, text, Icon, label]) => (
                    <button
                      key={String(title)}
                      onClick={() => goToWorkspace(String(label))}
                      className="group rounded-2xl border border-slate-200 p-4 text-left transition hover:border-indigo-200 hover:bg-indigo-50/40"
                    >
                      <div className="flex items-center justify-between">
                        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-600 group-hover:bg-indigo-100 group-hover:text-indigo-600">
                          <Icon size={17} />
                        </span>
                        <ChevronRight size={15} className="text-slate-300 group-hover:text-indigo-500" />
                      </div>
                      <p className="mt-4 text-sm font-bold text-slate-900">{String(title)}</p>
                      <p className="mt-1 text-[11px] leading-5 text-slate-400">{String(text)}</p>
                    </button>
                  ))}
                </div>
              </div>

              <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-7">
                <div className="flex items-start justify-between">
                  <div>
                    <p className="text-[9px] font-bold uppercase tracking-[0.18em] text-indigo-600">
                      Readiness
                    </p>
                    <h2 className="mt-1.5 text-xl font-bold tracking-tight text-slate-950">
                      Data health overview
                    </h2>
                  </div>
                  <Gauge size={20} className="text-slate-300" />
                </div>

                <div className="mt-7 flex items-center gap-6">
                  <div
                    className="relative flex h-28 w-28 shrink-0 items-center justify-center rounded-full"
                    style={{
                      background: `conic-gradient(#4f46e5 ${readiness * 3.6}deg, #e2e8f0 0deg)`,
                    }}
                  >
                    <div className="flex h-20 w-20 flex-col items-center justify-center rounded-full bg-white">
                      <span className="text-2xl font-bold text-slate-950">{readiness}%</span>
                      <span className="text-[9px] text-slate-400">ready</span>
                    </div>
                  </div>

                  <div className="min-w-0">
                    <p className="text-sm font-bold text-slate-900">
                      {stats.analyzed === stats.datasets && stats.datasets > 0
                        ? "All datasets analyzed"
                        : "Workspace is progressing"}
                    </p>
                    <p className="mt-1 text-xs leading-5 text-slate-400">
                      {stats.analyzed} of {stats.datasets} dataset{stats.datasets === 1 ? "" : "s"} currently marked as analyzed.
                    </p>
                  </div>
                </div>

                <div className="mt-7 space-y-4">
                  <HealthRow label="Analyzed" value={stats.analyzed} total={stats.datasets} />
                  <HealthRow label="Processing" value={stats.processing} total={stats.datasets} />
                  <HealthRow label="Attention" value={stats.attention} total={stats.datasets} />
                </div>
              </div>
            </section>

            <section className="mt-5 grid gap-5 xl:grid-cols-[1.2fr_.8fr]">
              <div className="rounded-3xl border border-slate-200 bg-white shadow-sm">
                <div className="flex items-center justify-between border-b border-slate-100 px-6 py-5 sm:px-7">
                  <div>
                    <p className="text-[9px] font-bold uppercase tracking-[0.18em] text-indigo-600">
                      Activity
                    </p>
                    <h2 className="mt-1.5 text-xl font-bold text-slate-950">Recent workspace activity</h2>
                  </div>
                  <Activity size={19} className="text-slate-300" />
                </div>

                {sortedDatasets.length ? (
                  <div className="divide-y divide-slate-100">
                    {sortedDatasets.slice(0, 5).map((dataset) => (
                      <button
                        key={dataset.id}
                        onClick={() => goToDataset(dataset.id)}
                        className="flex w-full items-center gap-4 px-6 py-4 text-left transition hover:bg-slate-50 sm:px-7"
                      >
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                          <FileSpreadsheet size={17} />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <p className="truncate text-xs font-bold text-slate-800">{dataset.name}</p>
                            <Status status={statusOf(dataset)} />
                          </div>
                          <p className="mt-1 truncate text-[10px] text-slate-400">
                            {rowsOf(dataset).toLocaleString()} records · {columnsOf(dataset)} fields · {fileTypeOf(dataset)}
                          </p>
                        </div>
                        <div className="hidden text-right sm:block">
                          <p className="text-[10px] font-semibold text-slate-500">
                            {relativeTime(dataset.updated_at || dataset.created_at)}
                          </p>
                          <p className="mt-1 text-[9px] text-slate-400">Open dataset</p>
                        </div>
                        <ArrowRight size={15} className="shrink-0 text-slate-300" />
                      </button>
                    ))}
                  </div>
                ) : (
                  <EmptyActivity onUpload={() => setUploadOpen(true)} />
                )}
              </div>

              <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-7">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-[9px] font-bold uppercase tracking-[0.18em] text-indigo-600">
                      Latest asset
                    </p>
                    <h2 className="mt-1.5 text-xl font-bold text-slate-950">What are you working on?</h2>
                  </div>
                  <MoreHorizontal size={18} className="text-slate-300" />
                </div>

                {latest ? (
                  <>
                    <div className="mt-6 rounded-2xl border border-slate-200 bg-slate-50 p-5">
                      <div className="flex items-start gap-3">
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white text-indigo-600 shadow-sm">
                          <FileSpreadsheet size={19} />
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold text-slate-900">{latest.name}</p>
                          <p className="mt-1 truncate text-[10px] text-slate-400">{latest.original_filename}</p>
                        </div>
                      </div>

                      <div className="mt-5 grid grid-cols-3 gap-3">
                        <Mini label="Records" value={rowsOf(latest).toLocaleString()} />
                        <Mini label="Fields" value={columnsOf(latest).toLocaleString()} />
                        <Mini label="Size" value={formatBytes(sizeOf(latest))} />
                      </div>
                    </div>

                    <div className="mt-4 grid gap-2">
                      <button
                        onClick={() => goToDataset(latest.id)}
                        className="flex items-center justify-between rounded-xl bg-slate-950 px-4 py-3 text-xs font-bold text-white hover:bg-indigo-600"
                      >
                        Dataset 360°
                        <ArrowRight size={14} />
                      </button>
                      <button
                        onClick={() => goToWorkspace("Analytics")}
                        className="flex items-center justify-between rounded-xl border border-slate-200 px-4 py-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        Open Analytics
                        <BarChart3 size={14} />
                      </button>
                      <button
                        onClick={() => goToWorkspace("Machine Learning")}
                        className="flex items-center justify-between rounded-xl border border-slate-200 px-4 py-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        Machine Learning
                        <BrainCircuit size={14} />
                      </button>
                    </div>
                  </>
                ) : (
                  <EmptyLatest onUpload={() => setUploadOpen(true)} />
                )}
              </div>
            </section>

            <section className="mt-5 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-7">
              <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                <div>
                  <p className="text-[9px] font-bold uppercase tracking-[0.18em] text-indigo-600">
                    NexoraAI platform
                  </p>
                  <h2 className="mt-1.5 text-xl font-bold text-slate-950">
                    Your complete data journey
                  </h2>
                  <p className="mt-1 text-xs text-slate-500">
                    Every major stage is available from the workspace.
                  </p>
                </div>

                <button
                  onClick={() => router.push("/datasets")}
                  className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-slate-200 px-4 text-xs font-bold text-slate-700 hover:bg-slate-50"
                >
                  Open Data Library
                  <ArrowRight size={14} />
                </button>
              </div>

              <div className="mt-6 grid gap-2 md:grid-cols-3 xl:grid-cols-6">
                {[
                  ["01", "Upload", UploadCloud],
                  ["02", "Understand", Search],
                  ["03", "Analyze", BarChart3],
                  ["04", "Visualize", LineChart],
                  ["05", "Model", BrainCircuit],
                  ["06", "Report", FileBarChart2],
                ].map(([number, label, Icon], index) => (
                  <div key={String(number)} className="relative rounded-2xl border border-slate-200 bg-slate-50 p-4">
                    <div className="flex items-center justify-between">
                      <span className="text-[9px] font-bold text-indigo-600">{String(number)}</span>
                      <Icon size={16} className="text-slate-400" />
                    </div>
                    <p className="mt-5 text-xs font-bold text-slate-800">{String(label)}</p>
                    {index < 5 && (
                      <ArrowRight className="absolute -right-2.5 top-1/2 z-10 hidden h-5 w-5 -translate-y-1/2 rounded-full bg-white text-slate-300 xl:block" />
                    )}
                  </div>
                ))}
              </div>
            </section>
          </div>
        </div>
      </div>

      {uploadOpen && (
        <UploadModal
          selectedFile={selectedFile}
          uploading={uploading}
          onClose={() => {
            if (!uploading) {
              setUploadOpen(false);
              setSelectedFile(null);
            }
          }}
          onSelect={setSelectedFile}
          onRemove={() => setSelectedFile(null)}
          onUpload={upload}
        />
      )}
    </main>
  );
}

function Metric({ icon: Icon, title, value, note }: any) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-xs font-semibold text-slate-500">{title}</p>
          <p className="mt-2 text-2xl font-bold tracking-tight text-slate-950">{value}</p>
          <p className="mt-1 text-[10px] text-slate-400">{note}</p>
        </div>
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
          <Icon size={18} />
        </div>
      </div>
    </div>
  );
}

function LiveStatus({ icon: Icon, label, value }: any) {
  return (
    <div className="flex items-center justify-between border-b border-slate-100 pb-3 last:border-0 last:pb-0">
      <div className="flex items-center gap-3">
        <Icon size={15} className="text-slate-400" />
        <span className="text-xs font-medium text-slate-600">{label}</span>
      </div>
      <span className="text-sm font-bold text-slate-900">{value}</span>
    </div>
  );
}

function HealthRow({ label, value, total }: { label: string; value: number; total: number }) {
  const percent = total ? Math.round((value / total) * 100) : 0;

  return (
    <div>
      <div className="flex justify-between text-[10px]">
        <span className="font-medium text-slate-500">{label}</span>
        <span className="font-bold text-slate-700">{value}</span>
      </div>
      <div className="mt-2 h-1.5 rounded-full bg-slate-100">
        <div className="h-full rounded-full bg-indigo-600" style={{ width: `${percent}%` }} />
      </div>
    </div>
  );
}

function Status({ status }: { status: string }) {
  const config: Record<string, string> = {
    analyzed: "bg-emerald-50 text-emerald-700 border-emerald-100",
    ready: "bg-blue-50 text-blue-700 border-blue-100",
    processing: "bg-amber-50 text-amber-700 border-amber-100",
    attention: "bg-red-50 text-red-700 border-red-100",
  };

  const labels: Record<string, string> = {
    analyzed: "Analyzed",
    ready: "Ready",
    processing: "Processing",
    attention: "Attention",
  };

  return (
    <span className={`rounded-full border px-2 py-0.5 text-[8px] font-bold ${config[status] || config.ready}`}>
      {labels[status] || "Ready"}
    </span>
  );
}

function Mini({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-white p-3">
      <p className="text-[8px] font-bold uppercase tracking-[0.12em] text-slate-400">{label}</p>
      <p className="mt-1 text-xs font-bold text-slate-800">{value}</p>
    </div>
  );
}

function EmptyActivity({ onUpload }: { onUpload: () => void }) {
  return (
    <div className="p-10 text-center">
      <Database size={28} className="mx-auto text-slate-300" />
      <p className="mt-3 text-sm font-bold text-slate-700">No workspace activity yet</p>
      <p className="mt-1 text-xs text-slate-400">Upload a dataset to start your data journey.</p>
      <button onClick={onUpload} className="mt-5 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-bold text-white">
        Upload Dataset
      </button>
    </div>
  );
}

function EmptyLatest({ onUpload }: { onUpload: () => void }) {
  return (
    <div className="mt-6 rounded-2xl border border-dashed border-slate-300 p-8 text-center">
      <UploadCloud size={27} className="mx-auto text-slate-300" />
      <p className="mt-3 text-sm font-bold text-slate-700">No active dataset</p>
      <button onClick={onUpload} className="mt-4 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-bold text-white">
        Upload Dataset
      </button>
    </div>
  );
}

function UploadModal({
  selectedFile,
  uploading,
  onClose,
  onSelect,
  onRemove,
  onUpload,
}: {
  selectedFile: File | null;
  uploading: boolean;
  onClose: () => void;
  onSelect: (file: File) => void;
  onRemove: () => void;
  onUpload: () => void;
}) {
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/40 p-4 backdrop-blur-sm">
      <div className="w-full max-w-lg overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-start justify-between border-b border-slate-100 px-6 py-5">
          <div>
            <p className="text-[9px] font-bold uppercase tracking-[0.17em] text-indigo-600">Data ingestion</p>
            <h2 className="mt-2 text-xl font-bold text-slate-950">Upload Dataset</h2>
            <p className="mt-1 text-xs text-slate-500">Add a data asset to your NEXORA workspace.</p>
          </div>
          <button onClick={onClose} disabled={uploading} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100">
            <X size={17} />
          </button>
        </div>

        <div className="p-6">
          <label
            htmlFor="dashboard-file"
            className="block cursor-pointer rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50 p-9 text-center transition hover:border-indigo-300 hover:bg-indigo-50/30"
          >
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-white text-indigo-600 shadow-sm">
              <UploadCloud size={25} />
            </div>
            <p className="mt-4 text-sm font-bold text-slate-800">
              {selectedFile ? selectedFile.name : "Choose a dataset"}
            </p>
            <p className="mt-1 text-xs text-slate-400">CSV, JSON or DOCX · maximum 100 MB</p>
            <span className="mt-5 inline-flex rounded-xl bg-slate-950 px-4 py-2.5 text-xs font-bold text-white">
              Browse files
            </span>
          </label>

          <input
            id="dashboard-file"
            type="file"
            accept=".csv,.json,.docx"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onSelect(file);
              e.target.value = "";
            }}
          />

          {selectedFile && (
            <div className="mt-4 flex items-center gap-3 rounded-xl border border-indigo-100 bg-indigo-50/60 p-3">
              <FileSpreadsheet size={17} className="text-indigo-600" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-bold text-slate-800">{selectedFile.name}</p>
                <p className="text-[10px] text-slate-400">{formatBytes(selectedFile.size)}</p>
              </div>
              <button onClick={onRemove} disabled={uploading} className="rounded-lg p-1.5 text-slate-400 hover:text-red-500">
                <X size={15} />
              </button>
            </div>
          )}

          <div className="mt-6 flex justify-end gap-3">
            <button onClick={onClose} disabled={uploading} className="rounded-xl border border-slate-200 px-5 py-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-50">
              Cancel
            </button>
            <button
              onClick={onUpload}
              disabled={!selectedFile || uploading}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-xs font-bold text-white hover:bg-indigo-700 disabled:opacity-40"
            >
              {uploading ? <RefreshCw size={14} className="animate-spin" /> : <UploadCloud size={14} />}
              {uploading ? "Uploading..." : "Upload Dataset"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
