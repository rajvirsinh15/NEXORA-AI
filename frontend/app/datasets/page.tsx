"use client";

import {
  ChangeEvent,
  DragEvent,
  useEffect,
  useMemo,
  useState,
} from "react";

import axios from "axios";
import { useRouter } from "next/navigation";

import {
  Activity,
  ArrowDown,
  ArrowRight,
  BarChart3,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock3,
  Database,
  FileJson,
  FileSpreadsheet,
  FileText,
  Filter,
  FolderOpen,
  Grid2X2,
  HardDrive,
  LayoutList,
  Loader2,
  MoreHorizontal,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Table2,
  UploadCloud,
  X,
} from "lucide-react";

/* =========================================================
   TYPES
   ========================================================= */

interface Dataset {
  id: number;
  name: string;
  original_filename?: string;
  file_type?: string;
  file_size?: number;

  status?: string;

  row_count?: number;
  column_count?: number;

  rows?: number;
  columns?: number;

  created_at?: string;
  uploaded_at?: string;
  updated_at?: string;
}

type ViewMode = "table" | "grid";

type SortOption =
  | "recent"
  | "name"
  | "rows"
  | "columns"
  | "size";

type StatusFilter = "all" | "analyzed" | "ready" | "processing" | "error";

/* =========================================================
   CONSTANTS
   ========================================================= */

const API = "http://localhost:5000/api";

const SUPPORTED_EXTENSIONS = [".csv", ".json", ".docx"];

/* =========================================================
   PAGE
   ========================================================= */

export default function DataWorkspace() {
  const router = useRouter();

  const [datasets, setDatasets] = useState<Dataset[]>([]);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [search, setSearch] = useState("");

  const [viewMode, setViewMode] = useState<ViewMode>("table");

  const [sortBy, setSortBy] = useState<SortOption>("recent");

  const [statusFilter, setStatusFilter] =
    useState<StatusFilter>("all");

  const [showFilters, setShowFilters] = useState(false);

  const [showUpload, setShowUpload] = useState(false);

  const [selectedFile, setSelectedFile] =
    useState<File | null>(null);

  const [dragging, setDragging] = useState(false);

  const [uploading, setUploading] = useState(false);

  const [analyzing, setAnalyzing] =
    useState<number | null>(null);

  const [openMenu, setOpenMenu] =
    useState<number | null>(null);

  const [message, setMessage] = useState("");

  const [messageType, setMessageType] =
    useState<"success" | "error">("success");

  /* =======================================================
     TOKEN
     ======================================================= */

  const getToken = () => {
    if (typeof window === "undefined") {
      return null;
    }

    return localStorage.getItem("token");
  };

  /* =======================================================
     LOAD DATASETS
     ======================================================= */

  const loadDatasets = async (
    showRefresh = false
  ) => {
    try {
      if (showRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }

      const token = getToken();

      if (!token) {
        router.replace("/login");
        return;
      }

      const response = await axios.get(
        `${API}/upload/datasets`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      if (response.data?.success) {
        setDatasets(
          response.data.datasets || []
        );
      } else {
        throw new Error(
          response.data?.message ||
            "Unable to load datasets."
        );
      }
    } catch (error: any) {
      console.error(
        "Dataset loading error:",
        error
      );

      showMessage(
        error?.response?.data?.message ||
          "Unable to load your datasets.",
        "error"
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  /* =======================================================
     INITIAL LOAD
     ======================================================= */

  useEffect(() => {
    loadDatasets();
  }, []);

  /* =======================================================
     MESSAGE
     ======================================================= */

  const showMessage = (
    text: string,
    type: "success" | "error" = "success"
  ) => {
    setMessage(text);
    setMessageType(type);

    window.setTimeout(() => {
      setMessage("");
    }, 4500);
  };

  /* =======================================================
     DATA HELPERS
     ======================================================= */

  const getRows = (dataset: Dataset) =>
    Number(
      dataset.row_count ??
        dataset.rows ??
        0
    );

  const getColumns = (dataset: Dataset) =>
    Number(
      dataset.column_count ??
        dataset.columns ??
        0
    );

  const getStatus = (dataset: Dataset) => {
    const value =
      dataset.status?.toLowerCase() || "";

    if (
      value.includes("error") ||
      value.includes("failed")
    ) {
      return "error";
    }

    if (
      value.includes("process") ||
      value.includes("upload")
    ) {
      return "processing";
    }

    if (
      value.includes("analy") ||
      value.includes("complete")
    ) {
      return "analyzed";
    }

    return "ready";
  };

  const getFileExtension = (
    dataset: Dataset
  ) => {
    const filename =
      dataset.original_filename ||
      dataset.name ||
      "";

    const extension =
      filename
        .split(".")
        .pop()
        ?.toLowerCase();

    return extension
      ? extension.toUpperCase()
      : (
          dataset.file_type ||
          "FILE"
        ).toUpperCase();
  };

  const getFileIcon = (
    dataset: Dataset
  ) => {
    const filename =
      dataset.original_filename?.toLowerCase() ||
      "";

    if (filename.endsWith(".json")) {
      return FileJson;
    }

    if (filename.endsWith(".docx")) {
      return FileText;
    }

    return FileSpreadsheet;
  };

  const formatBytes = (
    bytes = 0
  ) => {
    if (!bytes) {
      return "0 KB";
    }

    if (bytes < 1024) {
      return `${bytes} B`;
    }

    if (bytes < 1024 * 1024) {
      return `${(bytes / 1024).toFixed(1)} KB`;
    }

    if (bytes < 1024 * 1024 * 1024) {
      return `${(
        bytes /
        (1024 * 1024)
      ).toFixed(2)} MB`;
    }

    return `${(
      bytes /
      (1024 * 1024 * 1024)
    ).toFixed(2)} GB`;
  };

  const formatDate = (
    dataset: Dataset
  ) => {
    const raw =
      dataset.updated_at ||
      dataset.uploaded_at ||
      dataset.created_at;

    if (!raw) {
      return "Recently";
    }

    const date = new Date(raw);

    if (Number.isNaN(date.getTime())) {
      return "Recently";
    }

    return date.toLocaleDateString(
      "en-IN",
      {
        day: "2-digit",
        month: "short",
        year: "numeric",
      }
    );
  };

  /* =======================================================
     WORKSPACE STATS
     ======================================================= */

  const stats = useMemo(() => {
    const rows = datasets.reduce(
      (sum, dataset) =>
        sum + getRows(dataset),
      0
    );

    const columns = datasets.reduce(
      (sum, dataset) =>
        sum + getColumns(dataset),
      0
    );

    const storage = datasets.reduce(
      (sum, dataset) =>
        sum +
        Number(
          dataset.file_size || 0
        ),
      0
    );

    const analyzed = datasets.filter(
      (dataset) =>
        getStatus(dataset) === "analyzed"
    ).length;

    return {
      datasets: datasets.length,
      rows,
      columns,
      storage,
      analyzed,
    };
  }, [datasets]);

  /* =======================================================
     FILTER + SORT
     ======================================================= */

  const filteredDatasets = useMemo(() => {
    const query =
      search.trim().toLowerCase();

    let result = datasets.filter(
      (dataset) => {
        const matchesSearch =
          !query ||
          dataset.name
            ?.toLowerCase()
            .includes(query) ||
          dataset.original_filename
            ?.toLowerCase()
            .includes(query);

        const status =
          getStatus(dataset);

        const matchesStatus =
          statusFilter === "all" ||
          status === statusFilter;

        return (
          matchesSearch &&
          matchesStatus
        );
      }
    );

    result = [...result].sort(
      (a, b) => {
        if (sortBy === "name") {
          return (
            a.name || ""
          ).localeCompare(
            b.name || ""
          );
        }

        if (sortBy === "rows") {
          return (
            getRows(b) -
            getRows(a)
          );
        }

        if (sortBy === "columns") {
          return (
            getColumns(b) -
            getColumns(a)
          );
        }

        if (sortBy === "size") {
          return (
            Number(
              b.file_size || 0
            ) -
            Number(
              a.file_size || 0
            )
          );
        }

        const aDate = new Date(
          a.updated_at ||
            a.uploaded_at ||
            a.created_at ||
            0
        ).getTime();

        const bDate = new Date(
          b.updated_at ||
            b.uploaded_at ||
            b.created_at ||
            0
        ).getTime();

        return bDate - aDate;
      }
    );

    return result;
  }, [
    datasets,
    search,
    statusFilter,
    sortBy,
  ]);

  /* =======================================================
     FILE SELECTION
     ======================================================= */

  const validateFile = (
    file: File
  ) => {
    const filename =
      file.name.toLowerCase();

    const valid =
      SUPPORTED_EXTENSIONS.some(
        (extension) =>
          filename.endsWith(extension)
      );

    if (!valid) {
      showMessage(
        "Unsupported file. Please upload CSV, JSON or DOCX.",
        "error"
      );

      return;
    }

    if (
      file.size >
      100 * 1024 * 1024
    ) {
      showMessage(
        "File is larger than the 100 MB upload limit.",
        "error"
      );

      return;
    }

    setSelectedFile(file);
  };

  const handleFileChange = (
    event: ChangeEvent<HTMLInputElement>
  ) => {
    const file =
      event.target.files?.[0];

    if (file) {
      validateFile(file);
    }

    event.target.value = "";
  };

  /* =======================================================
     DRAG & DROP
     ======================================================= */

  const handleDragOver = (
    event: DragEvent<HTMLDivElement>
  ) => {
    event.preventDefault();
    setDragging(true);
  };

  const handleDragLeave = (
    event: DragEvent<HTMLDivElement>
  ) => {
    event.preventDefault();
    setDragging(false);
  };

  const handleDrop = (
    event: DragEvent<HTMLDivElement>
  ) => {
    event.preventDefault();
    setDragging(false);

    const file =
      event.dataTransfer.files?.[0];

    if (file) {
      validateFile(file);
    }
  };

  /* =======================================================
     REMOVE FILE
     ======================================================= */

  const removeSelectedFile = () => {
    setSelectedFile(null);
  };

  /* =======================================================
     UPLOAD
     ======================================================= */

  const handleUpload = async () => {
    if (!selectedFile) {
      showMessage(
        "Select a dataset first.",
        "error"
      );

      return;
    }

    try {
      setUploading(true);

      const token = getToken();

      if (!token) {
        router.replace("/login");
        return;
      }

      const formData =
        new FormData();

      formData.append(
        "file",
        selectedFile
      );

      const response =
        await axios.post(
          `${API}/upload/dataset`,
          formData,
          {
            headers: {
              Authorization: `Bearer ${token}`,
            },
          }
        );

      if (!response.data?.success) {
        throw new Error(
          response.data?.message ||
            "Upload failed."
        );
      }

      setSelectedFile(null);
      setShowUpload(false);

      showMessage(
        "Dataset uploaded successfully."
      );

      await loadDatasets(true);
    } catch (error: any) {
      console.error(
        "Upload error:",
        error
      );

      showMessage(
        error?.response?.data?.message ||
          "Dataset upload failed.",
        "error"
      );
    } finally {
      setUploading(false);
    }
  };

  /* =======================================================
     ANALYZE DATASET
     ======================================================= */

  const handleAnalyze = async (
    datasetId: number
  ) => {
    try {
      setAnalyzing(datasetId);

      const token = getToken();

      if (!token) {
        router.replace("/login");
        return;
      }

      const response =
        await axios.post(
          `${API}/analysis/${datasetId}/analyze`,
          {},
          {
            headers: {
              Authorization: `Bearer ${token}`,
            },
          }
        );

      if (!response.data?.success) {
        throw new Error(
          response.data?.message ||
            "Analysis failed."
        );
      }

      showMessage(
        "Dataset analysis completed successfully."
      );

      await loadDatasets(true);
    } catch (error: any) {
      console.error(
        "Analysis error:",
        error
      );

      showMessage(
        error?.response?.data?.message ||
          "Dataset analysis failed.",
        "error"
      );
    } finally {
      setAnalyzing(null);
    }
  };

  /* =======================================================
     NAVIGATION
     ======================================================= */

  const openDataset = (
    id: number
  ) => {
    router.push(
      `/datasets/${id}`
    );
  };

  const openAnalytics = (
    id: number
  ) => {
    router.push(
      `/datasets/${id}/analytics`
    );
  };

  const openVisualization = (
    id: number
  ) => {
    router.push(
      `/datasets/${id}/visualization`
    );
  };

  const openML = (
    id: number
  ) => {
    router.push(
      `/datasets/${id}/ml`
    );
  };

  /* =======================================================
     CLOSE MENU WHEN CLICKING OUTSIDE
     ======================================================= */

  useEffect(() => {
    const close = () => {
      setOpenMenu(null);
    };

    window.addEventListener(
      "click",
      close
    );

    return () => {
      window.removeEventListener(
        "click",
        close
      );
    };
  }, []);

  /* =======================================================
     LOADING
     ======================================================= */

  if (loading) {
    return (
      <main className="min-h-screen bg-[#f6f8fb] text-slate-900">
        <div className="mx-auto max-w-[1600px] px-6 py-8 lg:px-10">
          <div className="animate-pulse">
            <div className="h-4 w-28 rounded bg-slate-200" />

            <div className="mt-4 h-9 w-72 rounded-lg bg-slate-200" />

            <div className="mt-3 h-5 w-[460px] max-w-full rounded bg-slate-200" />

            <div className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
              {Array.from({
                length: 4,
              }).map((_, index) => (
                <div
                  key={index}
                  className="h-28 rounded-2xl border border-slate-200 bg-white"
                />
              ))}
            </div>

            <div className="mt-8 h-[500px] rounded-2xl border border-slate-200 bg-white" />
          </div>
        </div>
      </main>
    );
  }

  /* =======================================================
     PAGE
     ======================================================= */

  return (
    <main className="min-h-screen bg-[#f6f8fb] text-slate-900">
      <div className="mx-auto w-full max-w-[1600px] px-5 py-7 sm:px-7 lg:px-10 lg:py-9">

        {/* =================================================
            HEADER
            ================================================= */}

        <header className="flex flex-col gap-6 xl:flex-row xl:items-end xl:justify-between">

          <div>
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm">
                <Database
                  size={18}
                  strokeWidth={2}
                />
              </div>

              <span className="text-[11px] font-bold uppercase tracking-[0.18em] text-indigo-600">
                Data Intelligence
              </span>
            </div>

            <h1 className="mt-4 text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl">
              Data Library
            </h1>

            <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500 sm:text-[15px]">
              Manage your datasets, explore data,
              build visualizations and train machine
              learning models from one workspace.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() =>
                loadDatasets(true)
              }
              disabled={refreshing}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 shadow-sm transition hover:border-slate-300 hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw
                size={16}
                className={
                  refreshing
                    ? "animate-spin"
                    : ""
                }
              />

              <span className="hidden sm:inline">
                Refresh
              </span>
            </button>

            <button
              type="button"
              onClick={() =>
                setShowUpload(true)
              }
              className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 active:scale-[0.98]"
            >
              <Plus size={18} />
              Upload Dataset
            </button>
          </div>
        </header>

        {/* =================================================
            MESSAGE
            ================================================= */}

        {message && (
          <div
            className={`mt-6 flex items-center gap-3 rounded-xl border px-4 py-3 text-sm font-medium ${
              messageType === "success"
                ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                : "border-red-200 bg-red-50 text-red-700"
            }`}
          >
            {messageType ===
            "success" ? (
              <CheckCircle2
                size={17}
              />
            ) : (
              <X size={17} />
            )}

            <span>{message}</span>
          </div>
        )}

        {/* =================================================
            KPI STRIP
            ================================================= */}

        <section className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">

          <MetricCard
            icon={Database}
            label="Datasets"
            value={stats.datasets.toLocaleString()}
            description="Data assets in workspace"
          />

          <MetricCard
            icon={Table2}
            label="Total records"
            value={stats.rows.toLocaleString()}
            description="Rows across all datasets"
          />

          <MetricCard
            icon={BarChart3}
            label="Data fields"
            value={stats.columns.toLocaleString()}
            description="Columns across datasets"
          />

          <MetricCard
            icon={HardDrive}
            label="Storage used"
            value={formatBytes(
              stats.storage
            )}
            description={`${stats.analyzed} analyzed dataset${
              stats.analyzed === 1
                ? ""
                : "s"
            }`}
          />

        </section>

        {/* =================================================
            WORKSPACE TOOLBAR
            ================================================= */}

        <section className="mt-8 overflow-visible rounded-2xl border border-slate-200 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.04)]">

          <div className="flex flex-col gap-4 p-4 lg:flex-row lg:items-center lg:justify-between">

            <div className="relative min-w-0 flex-1 lg:max-w-[560px]">
              <Search
                size={18}
                className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-400"
              />

              <input
                type="text"
                value={search}
                onChange={(event) =>
                  setSearch(
                    event.target.value
                  )
                }
                placeholder="Search datasets by name or filename..."
                className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 pl-11 pr-10 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-indigo-400 focus:bg-white focus:ring-4 focus:ring-indigo-500/10"
              />

              {search && (
                <button
                  type="button"
                  onClick={() =>
                    setSearch("")
                  }
                  className="absolute right-3 top-1/2 flex -translate-y-1/2 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                >
                  <X size={15} />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">

              {/* FILTER */}

              <div className="relative">
                <button
                  type="button"
                  onClick={(event) => {
                    event.stopPropagation();
                    setShowFilters(
                      !showFilters
                    );
                  }}
                  className={`inline-flex h-11 items-center gap-2 rounded-xl border px-4 text-sm font-semibold transition ${
                    statusFilter !==
                    "all"
                      ? "border-indigo-200 bg-indigo-50 text-indigo-700"
                      : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  <Filter size={16} />

                  Filter

                  {statusFilter !==
                    "all" && (
                    <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-indigo-600 px-1.5 text-[10px] font-bold text-white">
                      1
                    </span>
                  )}

                  <ChevronDown
                    size={15}
                  />
                </button>

                {showFilters && (
                  <div
                    onClick={(event) =>
                      event.stopPropagation()
                    }
                    className="absolute right-0 top-[calc(100%+8px)] z-40 w-64 rounded-xl border border-slate-200 bg-white p-2 shadow-xl"
                  >
                    <p className="px-3 py-2 text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">
                      Dataset status
                    </p>

                    {[
                      [
                        "all",
                        "All datasets",
                      ],
                      [
                        "analyzed",
                        "Analyzed",
                      ],
                      [
                        "ready",
                        "Ready",
                      ],
                      [
                        "processing",
                        "Processing",
                      ],
                      [
                        "error",
                        "Needs attention",
                      ],
                    ].map(
                      ([value, label]) => (
                        <button
                          key={value}
                          type="button"
                          onClick={() => {
                            setStatusFilter(
                              value as StatusFilter
                            );
                            setShowFilters(
                              false
                            );
                          }}
                          className="flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left text-sm text-slate-700 transition hover:bg-slate-50"
                        >
                          <span>
                            {label}
                          </span>

                          {statusFilter ===
                            value && (
                            <Check
                              size={16}
                              className="text-indigo-600"
                            />
                          )}
                        </button>
                      )
                    )}
                  </div>
                )}
              </div>

              {/* SORT */}

              <div className="relative">
                <select
                  value={sortBy}
                  onChange={(event) =>
                    setSortBy(
                      event.target
                        .value as SortOption
                    )
                  }
                  className="h-11 appearance-none rounded-xl border border-slate-200 bg-white py-0 pl-4 pr-9 text-sm font-semibold text-slate-600 outline-none transition hover:bg-slate-50 focus:border-indigo-400"
                >
                  <option value="recent">
                    Recently updated
                  </option>

                  <option value="name">
                    Name
                  </option>

                  <option value="rows">
                    Most rows
                  </option>

                  <option value="columns">
                    Most columns
                  </option>

                  <option value="size">
                    Largest file
                  </option>
                </select>

                <ArrowDown
                  size={14}
                  className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400"
                />
              </div>

              {/* VIEW */}

              <div className="flex h-11 items-center rounded-xl border border-slate-200 bg-slate-50 p-1">
                <button
                  type="button"
                  title="Table view"
                  onClick={() =>
                    setViewMode(
                      "table"
                    )
                  }
                  className={`flex h-9 w-9 items-center justify-center rounded-lg transition ${
                    viewMode ===
                    "table"
                      ? "bg-white text-indigo-600 shadow-sm"
                      : "text-slate-400 hover:text-slate-600"
                  }`}
                >
                  <LayoutList
                    size={17}
                  />
                </button>

                <button
                  type="button"
                  title="Grid view"
                  onClick={() =>
                    setViewMode(
                      "grid"
                    )
                  }
                  className={`flex h-9 w-9 items-center justify-center rounded-lg transition ${
                    viewMode ===
                    "grid"
                      ? "bg-white text-indigo-600 shadow-sm"
                      : "text-slate-400 hover:text-slate-600"
                  }`}
                >
                  <Grid2X2
                    size={17}
                  />
                </button>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-xs text-slate-400 sm:px-5">
            <span>
              Showing{" "}
              <strong className="font-semibold text-slate-600">
                {filteredDatasets.length}
              </strong>{" "}
              of{" "}
              <strong className="font-semibold text-slate-600">
                {datasets.length}
              </strong>{" "}
              datasets
            </span>

            {statusFilter !==
              "all" && (
              <button
                type="button"
                onClick={() =>
                  setStatusFilter(
                    "all"
                  )
                }
                className="font-semibold text-indigo-600 hover:text-indigo-700"
              >
                Clear filter
              </button>
            )}
          </div>
        </section>

        {/* =================================================
            DATASETS
            ================================================= */}

        <section className="mt-5">

          <div className="mb-4 flex items-end justify-between">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-indigo-600">
                Workspace
              </p>

              <h2 className="mt-1 text-xl font-bold tracking-tight text-slate-950">
                Your datasets
              </h2>
            </div>

            <div className="hidden items-center gap-2 text-xs text-slate-400 sm:flex">
              <Activity
                size={14}
              />
              Live workspace
            </div>
          </div>

          {/* EMPTY */}

          {filteredDatasets.length ===
          0 ? (
            <EmptyState
              hasSearch={
                Boolean(
                  search ||
                    statusFilter !==
                      "all"
                )
              }
              onUpload={() =>
                setShowUpload(true)
              }
              onClear={() => {
                setSearch("");
                setStatusFilter(
                  "all"
                );
              }}
            />
          ) : viewMode ===
            "table" ? (
            <DatasetTable
              datasets={
                filteredDatasets
              }
              analyzing={
                analyzing
              }
              openMenu={
                openMenu
              }
              onOpenMenu={(
                event,
                id
              ) => {
                event.stopPropagation();
                setOpenMenu(
                  openMenu === id
                    ? null
                    : id
                );
              }}
              onOpen={
                openDataset
              }
              onAnalytics={
                openAnalytics
              }
              onVisualization={
                openVisualization
              }
              onML={openML}
              onAnalyze={
                handleAnalyze
              }
            />
          ) : (
            <DatasetGrid
              datasets={
                filteredDatasets
              }
              analyzing={
                analyzing
              }
              openMenu={
                openMenu
              }
              onOpenMenu={(
                event,
                id
              ) => {
                event.stopPropagation();
                setOpenMenu(
                  openMenu === id
                    ? null
                    : id
                );
              }}
              onOpen={
                openDataset
              }
              onAnalytics={
                openAnalytics
              }
              onVisualization={
                openVisualization
              }
              onML={openML}
              onAnalyze={
                handleAnalyze
              }
            />
          )}
        </section>

        <div className="h-16" />
      </div>

      {/* =================================================
          UPLOAD MODAL
          ================================================= */}

      {showUpload && (
        <UploadModal
          selectedFile={
            selectedFile
          }
          dragging={dragging}
          uploading={uploading}
          onClose={() => {
            if (!uploading) {
              setShowUpload(false);
              setSelectedFile(
                null
              );
            }
          }}
          onFileChange={
            handleFileChange
          }
          onDragOver={
            handleDragOver
          }
          onDragLeave={
            handleDragLeave
          }
          onDrop={handleDrop}
          onRemove={
            removeSelectedFile
          }
          onUpload={
            handleUpload
          }
        />
      )}
    </main>
  );
}

/* =========================================================
   METRIC CARD
   ========================================================= */

function MetricCard({
  icon: Icon,
  label,
  value,
  description,
}: {
  icon: any;
  label: string;
  value: string;
  description: string;
}) {
  return (
    <div className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] transition hover:-translate-y-[1px] hover:shadow-md">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-slate-500">
            {label}
          </p>

          <p className="mt-2 truncate text-2xl font-bold tracking-tight text-slate-950">
            {value}
          </p>

          <p className="mt-1.5 truncate text-xs text-slate-400">
            {description}
          </p>
        </div>

        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 transition group-hover:bg-indigo-100">
          <Icon
            size={18}
            strokeWidth={1.9}
          />
        </div>
      </div>
    </div>
  );
}

/* =========================================================
   DATASET TABLE
   ========================================================= */

function DatasetTable({
  datasets,
  analyzing,
  openMenu,
  onOpenMenu,
  onOpen,
  onAnalytics,
  onVisualization,
  onML,
  onAnalyze,
}: {
  datasets: Dataset[];
  analyzing: number | null;
  openMenu: number | null;

  onOpenMenu: (
    event: React.MouseEvent<HTMLButtonElement>,
    id: number
  ) => void;

  onOpen: (id: number) => void;
  onAnalytics: (id: number) => void;
  onVisualization: (id: number) => void;
  onML: (id: number) => void;
  onAnalyze: (
    id: number
  ) => void;
}) {
  return (
    <div className="overflow-visible rounded-2xl border border-slate-200 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.04)]">

      {/* TABLE HEADER */}

      <div className="hidden border-b border-slate-100 bg-slate-50/70 px-5 py-3 lg:grid lg:grid-cols-[minmax(300px,2fr)_110px_110px_110px_130px_145px_60px] lg:items-center lg:gap-4">
        <TableHeading>
          Dataset
        </TableHeading>

        <TableHeading>
          Status
        </TableHeading>

        <TableHeading align="right">
          Rows
        </TableHeading>

        <TableHeading align="right">
          Columns
        </TableHeading>

        <TableHeading align="right">
          Size
        </TableHeading>

        <TableHeading>
          Updated
        </TableHeading>

        <TableHeading align="right">
          Actions
        </TableHeading>
      </div>

      {/* ROWS */}

      <div className="divide-y divide-slate-100">
        {datasets.map(
          (dataset) => {
            const Icon =
              getDatasetFileIcon(
                dataset
              );

            const status =
              getDatasetStatus(
                dataset
              );

            return (
              <div
                key={dataset.id}
                className="group relative px-4 py-4 transition hover:bg-slate-50/80 sm:px-5 lg:grid lg:grid-cols-[minmax(300px,2fr)_110px_110px_110px_130px_145px_60px] lg:items-center lg:gap-4"
              >

                {/* DATASET */}

                <button
                  type="button"
                  onClick={() =>
                    onOpen(
                      dataset.id
                    )
                  }
                  className="flex min-w-0 items-center gap-3.5 text-left"
                >
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-indigo-600 shadow-sm">
                    <Icon
                      size={19}
                      strokeWidth={1.8}
                    />
                  </div>

                  <div className="min-w-0">
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="truncate text-sm font-bold text-slate-900 group-hover:text-indigo-700">
                        {dataset.name}
                      </span>

                      <span className="shrink-0 rounded-md bg-slate-100 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-slate-500">
                        {getDatasetExtension(
                          dataset
                        )}
                      </span>
                    </div>

                    <p className="mt-1 truncate text-xs text-slate-400">
                      {dataset.original_filename ||
                        "Dataset file"}
                    </p>
                  </div>
                </button>

                {/* STATUS */}

                <div className="mt-3 lg:mt-0">
                  <StatusBadge
                    status={status}
                  />
                </div>

                {/* ROWS */}

                <div className="mt-3 lg:mt-0 lg:text-right">
                  <span className="text-xs text-slate-400 lg:hidden">
                    Rows{" "}
                  </span>

                  <span className="text-sm font-semibold text-slate-700">
                    {getDatasetRows(
                      dataset
                    ).toLocaleString()}
                  </span>
                </div>

                {/* COLUMNS */}

                <div className="mt-2 lg:mt-0 lg:text-right">
                  <span className="text-xs text-slate-400 lg:hidden">
                    Columns{" "}
                  </span>

                  <span className="text-sm font-semibold text-slate-700">
                    {getDatasetColumns(
                      dataset
                    ).toLocaleString()}
                  </span>
                </div>

                {/* SIZE */}

                <div className="mt-2 lg:mt-0 lg:text-right">
                  <span className="text-xs text-slate-400 lg:hidden">
                    Size{" "}
                  </span>

                  <span className="text-sm font-medium text-slate-600">
                    {formatDatasetBytes(
                      dataset.file_size
                    )}
                  </span>
                </div>

                {/* UPDATED */}

                <div className="mt-2 flex items-center gap-1.5 lg:mt-0">
                  <Clock3
                    size={13}
                    className="text-slate-400"
                  />

                  <span className="text-xs font-medium text-slate-500">
                    {formatDatasetDate(
                      dataset
                    )}
                  </span>
                </div>

                {/* ACTIONS */}

                <div className="mt-4 flex items-center gap-2 lg:mt-0 lg:justify-end">
                  <button
                    type="button"
                    onClick={() =>
                      onOpen(
                        dataset.id
                      )
                    }
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-slate-950 px-3.5 text-xs font-semibold text-white transition hover:bg-indigo-600"
                  >
                    Open
                    <ArrowRight
                      size={13}
                    />
                  </button>

                  <div className="relative">
                    <button
                      type="button"
                      onClick={(event) =>
                        onOpenMenu(
                          event,
                          dataset.id
                        )
                      }
                      className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 transition hover:border-slate-300 hover:bg-slate-50 hover:text-slate-800"
                    >
                      <MoreHorizontal
                        size={17}
                      />
                    </button>

                    {openMenu ===
                      dataset.id && (
                      <DatasetActionMenu
                        dataset={
                          dataset
                        }
                        analyzing={
                          analyzing
                        }
                        onAnalytics={
                          onAnalytics
                        }
                        onVisualization={
                          onVisualization
                        }
                        onML={onML}
                        onAnalyze={
                          onAnalyze
                        }
                      />
                    )}
                  </div>
                </div>
              </div>
            );
          }
        )}
      </div>
    </div>
  );
}

/* =========================================================
   DATASET GRID
   ========================================================= */

function DatasetGrid({
  datasets,
  analyzing,
  openMenu,
  onOpenMenu,
  onOpen,
  onAnalytics,
  onVisualization,
  onML,
  onAnalyze,
}: {
  datasets: Dataset[];
  analyzing: number | null;
  openMenu: number | null;

  onOpenMenu: (
    event: React.MouseEvent<HTMLButtonElement>,
    id: number
  ) => void;

  onOpen: (id: number) => void;
  onAnalytics: (id: number) => void;
  onVisualization: (id: number) => void;
  onML: (id: number) => void;
  onAnalyze: (
    id: number
  ) => void;
}) {
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
      {datasets.map(
        (dataset) => {
          const Icon =
            getDatasetFileIcon(
              dataset
            );

          const status =
            getDatasetStatus(
              dataset
            );

          return (
            <article
              key={dataset.id}
              className="group relative rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] transition hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-lg"
            >
              <div className="flex items-start justify-between gap-4">
                <button
                  type="button"
                  onClick={() =>
                    onOpen(
                      dataset.id
                    )
                  }
                  className="flex min-w-0 items-center gap-3 text-left"
                >
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                    <Icon
                      size={20}
                    />
                  </div>

                  <div className="min-w-0">
                    <h3 className="truncate text-sm font-bold text-slate-900 group-hover:text-indigo-700">
                      {dataset.name}
                    </h3>

                    <p className="mt-1 truncate text-xs text-slate-400">
                      {dataset.original_filename}
                    </p>
                  </div>
                </button>

                <div className="relative">
                  <button
                    type="button"
                    onClick={(event) =>
                      onOpenMenu(
                        event,
                        dataset.id
                      )
                    }
                    className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                  >
                    <MoreHorizontal
                      size={17}
                    />
                  </button>

                  {openMenu ===
                    dataset.id && (
                    <DatasetActionMenu
                      dataset={
                        dataset
                      }
                      analyzing={
                        analyzing
                      }
                      onAnalytics={
                        onAnalytics
                      }
                      onVisualization={
                        onVisualization
                      }
                      onML={onML}
                      onAnalyze={
                        onAnalyze
                      }
                    />
                  )}
                </div>
              </div>

              <div className="mt-5">
                <StatusBadge
                  status={status}
                />
              </div>

              <div className="mt-5 grid grid-cols-3 divide-x divide-slate-100 rounded-xl border border-slate-100 bg-slate-50/70 py-3">
                <MiniStat
                  label="Rows"
                  value={getDatasetRows(
                    dataset
                  ).toLocaleString()}
                />

                <MiniStat
                  label="Columns"
                  value={getDatasetColumns(
                    dataset
                  ).toLocaleString()}
                />

                <MiniStat
                  label="Size"
                  value={formatDatasetBytes(
                    dataset.file_size
                  )}
                />
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-4">
                <div className="flex items-center gap-1.5 text-xs text-slate-400">
                  <Clock3
                    size={13}
                  />
                  {formatDatasetDate(
                    dataset
                  )}
                </div>

                <button
                  type="button"
                  onClick={() =>
                    onOpen(
                      dataset.id
                    )
                  }
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-600 hover:text-indigo-700"
                >
                  Open dataset
                  <ArrowRight
                    size={13}
                  />
                </button>
              </div>
            </article>
          );
        }
      )}
    </div>
  );
}

/* =========================================================
   DATASET ACTION MENU
   ========================================================= */

function DatasetActionMenu({
  dataset,
  analyzing,
  onAnalytics,
  onVisualization,
  onML,
  onAnalyze,
}: {
  dataset: Dataset;
  analyzing: number | null;

  onAnalytics: (id: number) => void;
  onVisualization: (
    id: number
  ) => void;
  onML: (id: number) => void;
  onAnalyze: (
    id: number
  ) => void;
}) {
  return (
    <div
      onClick={(event) =>
        event.stopPropagation()
      }
      className="absolute right-0 top-[calc(100%+7px)] z-50 w-56 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl"
    >
      <p className="px-3 py-2 text-[10px] font-bold uppercase tracking-[0.13em] text-slate-400">
        Explore dataset
      </p>

      <ActionItem
        icon={BarChart3}
        label="Analytics"
        description="Understand the data"
        onClick={() =>
          onAnalytics(
            dataset.id
          )
        }
      />

      <ActionItem
        icon={Sparkles}
        label="Visualizations"
        description="Build charts and dashboards"
        onClick={() =>
          onVisualization(
            dataset.id
          )
        }
      />

      <ActionItem
        icon={Activity}
        label="Machine Learning"
        description="Train predictive models"
        onClick={() =>
          onML(dataset.id)
        }
      />

      <div className="my-1.5 border-t border-slate-100" />

      <button
        type="button"
        onClick={() =>
          onAnalyze(dataset.id)
        }
        disabled={
          analyzing ===
          dataset.id
        }
        className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left transition hover:bg-indigo-50"
      >
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
          {analyzing ===
          dataset.id ? (
            <Loader2
              size={15}
              className="animate-spin"
            />
          ) : (
            <Sparkles
              size={15}
            />
          )}
        </span>

        <span>
          <span className="block text-xs font-semibold text-slate-800">
            {analyzing ===
            dataset.id
              ? "Analyzing..."
              : "Run AI analysis"}
          </span>

          <span className="mt-0.5 block text-[10px] text-slate-400">
            Refresh dataset intelligence
          </span>
        </span>
      </button>
    </div>
  );
}

/* =========================================================
   ACTION ITEM
   ========================================================= */

function ActionItem({
  icon: Icon,
  label,
  description,
  onClick,
}: {
  icon: any;
  label: string;
  description: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left transition hover:bg-slate-50"
    >
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
        <Icon size={15} />
      </span>

      <span className="min-w-0">
        <span className="block text-xs font-semibold text-slate-800">
          {label}
        </span>

        <span className="mt-0.5 block truncate text-[10px] text-slate-400">
          {description}
        </span>
      </span>
    </button>
  );
}

/* =========================================================
   STATUS BADGE
   ========================================================= */

function StatusBadge({
  status,
}: {
  status:
    | "analyzed"
    | "ready"
    | "processing"
    | "error";
}) {
  const config = {
    analyzed: {
      label: "Analyzed",
      className:
        "border-emerald-200 bg-emerald-50 text-emerald-700",
      dot: "bg-emerald-500",
    },

    ready: {
      label: "Ready",
      className:
        "border-blue-200 bg-blue-50 text-blue-700",
      dot: "bg-blue-500",
    },

    processing: {
      label: "Processing",
      className:
        "border-amber-200 bg-amber-50 text-amber-700",
      dot: "bg-amber-500",
    },

    error: {
      label: "Needs attention",
      className:
        "border-red-200 bg-red-50 text-red-700",
      dot: "bg-red-500",
    },
  };

  const current =
    config[status];

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-bold ${current.className}`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${current.dot}`}
      />

      {current.label}
    </span>
  );
}

/* =========================================================
   MINI STAT
   ========================================================= */

function MiniStat({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
    <div className="px-3 text-center">
      <p className="text-[9px] font-bold uppercase tracking-[0.12em] text-slate-400">
        {label}
      </p>

      <p className="mt-1 text-xs font-bold text-slate-700">
        {value}
      </p>
    </div>
  );
}

/* =========================================================
   TABLE HEADING
   ========================================================= */

function TableHeading({
  children,
  align = "left",
}: {
  children: React.ReactNode;
  align?: "left" | "right";
}) {
  return (
    <span
      className={`text-[9px] font-bold uppercase tracking-[0.13em] text-slate-400 ${
        align === "right"
          ? "text-right"
          : ""
      }`}
    >
      {children}
    </span>
  );
}

/* =========================================================
   EMPTY STATE
   ========================================================= */

function EmptyState({
  hasSearch,
  onUpload,
  onClear,
}: {
  hasSearch: boolean;
  onUpload: () => void;
  onClear: () => void;
}) {
  return (
    <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-20 text-center">
      <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
        {hasSearch ? (
          <Search size={26} />
        ) : (
          <Database size={26} />
        )}
      </div>

      <h3 className="mt-5 text-lg font-bold text-slate-900">
        {hasSearch
          ? "No datasets match your search"
          : "Your data library is empty"}
      </h3>

      <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-slate-500">
        {hasSearch
          ? "Try a different dataset name, filename or filter."
          : "Upload your first dataset to start exploring data, generating insights and building machine learning models."}
      </p>

      <div className="mt-6 flex flex-wrap justify-center gap-3">
        {hasSearch ? (
          <button
            type="button"
            onClick={onClear}
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Clear search
          </button>
        ) : null}

        <button
          type="button"
          onClick={onUpload}
          className="inline-flex h-10 items-center gap-2 rounded-xl bg-indigo-600 px-4 text-sm font-semibold text-white hover:bg-indigo-700"
        >
          <Plus size={16} />
          Upload Dataset
        </button>
      </div>
    </div>
  );
}

/* =========================================================
   UPLOAD MODAL
   ========================================================= */

function UploadModal({
  selectedFile,
  dragging,
  uploading,
  onClose,
  onFileChange,
  onDragOver,
  onDragLeave,
  onDrop,
  onRemove,
  onUpload,
}: {
  selectedFile: File | null;
  dragging: boolean;
  uploading: boolean;

  onClose: () => void;

  onFileChange: (
    event: ChangeEvent<HTMLInputElement>
  ) => void;

  onDragOver: (
    event: DragEvent<HTMLDivElement>
  ) => void;

  onDragLeave: (
    event: DragEvent<HTMLDivElement>
  ) => void;

  onDrop: (
    event: DragEvent<HTMLDivElement>
  ) => void;

  onRemove: () => void;
  onUpload: () => void;
}) {
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm">

      <div className="w-full max-w-xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">

        {/* HEADER */}

        <div className="flex items-start justify-between border-b border-slate-100 px-6 py-5">
          <div>
            <div className="flex items-center gap-2">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                <UploadCloud
                  size={18}
                />
              </div>

              <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-indigo-600">
                Dataset ingestion
              </span>
            </div>

            <h2 className="mt-3 text-xl font-bold text-slate-950">
              Upload a dataset
            </h2>

            <p className="mt-1 text-sm text-slate-500">
              Add a new data asset to your NEXORA workspace.
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={uploading}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-40"
          >
            <X size={18} />
          </button>
        </div>

        {/* BODY */}

        <div className="p-6">

          <input
            id="datasetUploadInput"
            type="file"
            accept=".csv,.json,.docx"
            onChange={
              onFileChange
            }
            className="hidden"
          />

          {!selectedFile ? (
            <div
              onDragOver={
                onDragOver
              }
              onDragLeave={
                onDragLeave
              }
              onDrop={onDrop}
              className={`rounded-2xl border-2 border-dashed p-10 text-center transition ${
                dragging
                  ? "border-indigo-500 bg-indigo-50"
                  : "border-slate-200 bg-slate-50/70 hover:border-indigo-300 hover:bg-indigo-50/40"
              }`}
            >
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-white text-indigo-600 shadow-sm">
                <UploadCloud
                  size={26}
                />
              </div>

              <h3 className="mt-5 text-base font-bold text-slate-900">
                Drop your dataset here
              </h3>

              <p className="mt-2 text-sm text-slate-500">
                or choose a file from your computer
              </p>

              <label
                htmlFor="datasetUploadInput"
                className="mt-5 inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl bg-slate-950 px-5 text-sm font-semibold text-white transition hover:bg-indigo-600"
              >
                <FolderOpen
                  size={16}
                />
                Browse files
              </label>

              <div className="mt-6 flex justify-center gap-2">
                <FileType
                  label="CSV"
                />

                <FileType
                  label="JSON"
                />

                <FileType
                  label="DOCX"
                />
              </div>

              <p className="mt-5 text-[11px] text-slate-400">
                Maximum file size: 100 MB
              </p>
            </div>
          ) : (
            <div className="rounded-2xl border border-indigo-100 bg-indigo-50/50 p-5">

              <div className="flex items-center gap-4">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white text-indigo-600 shadow-sm">
                  <FileSpreadsheet
                    size={21}
                  />
                </div>

                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold text-slate-900">
                    {selectedFile.name}
                  </p>

                  <p className="mt-1 text-xs text-slate-500">
                    {formatFileBytes(
                      selectedFile.size
                    )}
                  </p>
                </div>

                {!uploading && (
                  <button
                    type="button"
                    onClick={
                      onRemove
                    }
                    className="flex h-9 w-9 items-center justify-center rounded-lg bg-white text-slate-400 shadow-sm hover:text-red-500"
                  >
                    <X size={16} />
                  </button>
                )}
              </div>

              <div className="mt-5 rounded-xl border border-indigo-100 bg-white p-4">
                <div className="flex items-start gap-3">
                  <CheckCircle2
                    size={17}
                    className="mt-0.5 shrink-0 text-emerald-500"
                  />

                  <div>
                    <p className="text-xs font-semibold text-slate-800">
                      Ready to upload
                    </p>

                    <p className="mt-1 text-xs leading-5 text-slate-400">
                      NEXORA AI will add this file to your dataset library.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* FOOTER */}

          <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={onClose}
              disabled={uploading}
              className="h-11 rounded-xl border border-slate-200 bg-white px-5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              Cancel
            </button>

            <button
              type="button"
              onClick={onUpload}
              disabled={
                !selectedFile ||
                uploading
              }
              className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-6 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {uploading ? (
                <>
                  <Loader2
                    size={17}
                    className="animate-spin"
                  />
                  Uploading...
                </>
              ) : (
                <>
                  <UploadCloud
                    size={17}
                  />
                  Upload Dataset
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/* =========================================================
   FILE TYPE
   ========================================================= */

function FileType({
  label,
}: {
  label: string;
}) {
  return (
    <span className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-[10px] font-bold text-slate-500 shadow-sm">
      {label}
    </span>
  );
}

/* =========================================================
   DATASET HELPERS
   ========================================================= */

function getDatasetRows(
  dataset: Dataset
) {
  return Number(
    dataset.row_count ??
      dataset.rows ??
      0
  );
}

function getDatasetColumns(
  dataset: Dataset
) {
  return Number(
    dataset.column_count ??
      dataset.columns ??
      0
  );
}

function getDatasetStatus(
  dataset: Dataset
): "analyzed" | "ready" | "processing" | "error" {
  const value =
    dataset.status?.toLowerCase() ||
    "";

  if (
    value.includes("error") ||
    value.includes("failed")
  ) {
    return "error";
  }

  if (
    value.includes("process") ||
    value.includes("upload")
  ) {
    return "processing";
  }

  if (
    value.includes("analy") ||
    value.includes("complete")
  ) {
    return "analyzed";
  }

  return "ready";
}

function getDatasetExtension(
  dataset: Dataset
) {
  const filename =
    dataset.original_filename ||
    dataset.name ||
    "";

  return (
    filename
      .split(".")
      .pop()
      ?.toUpperCase() ||
    dataset.file_type?.toUpperCase() ||
    "FILE"
  );
}

function getDatasetFileIcon(
  dataset: Dataset
) {
  const filename =
    dataset.original_filename?.toLowerCase() ||
    "";

  if (
    filename.endsWith(".json")
  ) {
    return FileJson;
  }

  if (
    filename.endsWith(".docx")
  ) {
    return FileText;
  }

  return FileSpreadsheet;
}

function formatDatasetBytes(
  bytes = 0
) {
  if (!bytes) {
    return "0 KB";
  }

  if (bytes < 1024) {
    return `${bytes} B`;
  }

  if (
    bytes <
    1024 * 1024
  ) {
    return `${(
      bytes / 1024
    ).toFixed(1)} KB`;
  }

  if (
    bytes <
    1024 * 1024 * 1024
  ) {
    return `${(
      bytes /
      (1024 * 1024)
    ).toFixed(2)} MB`;
  }

  return `${(
    bytes /
    (1024 *
      1024 *
      1024)
  ).toFixed(2)} GB`;
}

function formatFileBytes(
  bytes = 0
) {
  return formatDatasetBytes(
    bytes
  );
}

function formatDatasetDate(
  dataset: Dataset
) {
  const raw =
    dataset.updated_at ||
    dataset.uploaded_at ||
    dataset.created_at;

  if (!raw) {
    return "Recently";
  }

  const date = new Date(raw);

  if (
    Number.isNaN(
      date.getTime()
    )
  ) {
    return "Recently";
  }

  return date.toLocaleDateString(
    "en-IN",
    {
      day: "2-digit",
      month: "short",
      year: "numeric",
    }
  );
}