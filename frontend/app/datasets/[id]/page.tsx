"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import axios from "axios";

import {
  ArrowLeft,
  ArrowRight,
  BarChart3,
  CheckCircle2,
  Database,
  FileJson,
  FileText,
  Loader2,
  AlertTriangle,
  Copy,
  Sparkles,
  Table2,
  Activity,
  BookOpen,
  ListChecks,
  Target,
  Lightbulb,
} from "lucide-react";

// =====================================================
// TYPES
// =====================================================

interface Dataset {
  id: number;
  name: string;
  original_filename: string;
  file_type: string;
  file_size: number;
  status: string;
  row_count?: number;
  column_count?: number;
  rows?: number;
  columns?: number;
  created_at?: string;
  updated_at?: string;
}

interface DataPreview {
  headers: string[];
  rows: Record<string, unknown>[];
}

interface NumericStatistics {
  min: number;
  max: number;
  mean: number;
  median: number;
}

interface TopValue {
  value: string;
  count: number;
}

interface ColumnAnalysis {
  name: string;
  data_type: string;
  total_values: number;
  missing_values: number;
  unique_values: number;
  numeric_statistics?: NumericStatistics | null;
  top_values?: TopValue[];
}

interface Analysis {
  rows: number;
  columns: number;
  file_size: number;
  status: string;
  processing_stage?: string;

  quality: {
    completeness: number;
    missing_values: number;
    duplicate_rows: number;
  };

  column_analysis: ColumnAnalysis[];
}

// =====================================================
// PAGE
// =====================================================

export default function DatasetDetailsPage() {
  const params = useParams();
  const router = useRouter();

  const datasetId = params?.id;

  const [dataset, setDataset] =
    useState<Dataset | null>(null);

  const [preview, setPreview] =
    useState<DataPreview | null>(null);

  const [analysis, setAnalysis] =
    useState<Analysis | null>(null);

  const [loading, setLoading] =
    useState(true);

  const [previewLoading, setPreviewLoading] =
    useState(false);

  const [analyzing, setAnalyzing] =
    useState(false);

  const [error, setError] =
    useState("");

  const [message, setMessage] =
    useState("");

  // =====================================================
  // TOKEN
  // =====================================================

  const getToken = () => {
    if (typeof window === "undefined") {
      return null;
    }

    return localStorage.getItem("token");
  };

  // =====================================================
  // LOAD DATASET
  // =====================================================

  const loadDataset = async () => {
    try {
      setLoading(true);
      setError("");

      const token = getToken();

      if (!token) {
        router.replace("/login");
        return;
      }

      const response = await axios.get(
        "http://localhost:5000/api/upload/datasets",
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      if (!response.data.success) {
        throw new Error(
          "Unable to load datasets."
        );
      }

      const datasets =
        response.data.datasets || [];

      const found = datasets.find(
        (item: Dataset) =>
          String(item.id) ===
          String(datasetId)
      );

      if (!found) {
        setError("Dataset was not found.");
        return;
      }

      setDataset(found);

      await loadPreview(found);
    } catch (err: any) {
      console.error(
        "Dataset loading error:",
        err
      );

      setError(
        err?.response?.data?.message ||
          err?.message ||
          "Failed to load dataset."
      );
    } finally {
      setLoading(false);
    }
  };

  // =====================================================
  // LOAD PREVIEW
  // =====================================================

  const loadPreview = async (
    currentDataset: Dataset
  ) => {
    try {
      setPreviewLoading(true);

      const token = getToken();

      if (!token) {
        return;
      }

      const response = await axios.get(
        `http://localhost:5000/api/upload/datasets/${currentDataset.id}/preview`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      if (response.data.success) {
        setPreview(
          response.data.preview || null
        );
      }
    } catch (err) {
      console.log(
        "Preview endpoint unavailable."
      );
    } finally {
      setPreviewLoading(false);
    }
  };

  // =====================================================
  // PAGE LOAD
  // =====================================================

  useEffect(() => {
    if (datasetId) {
      loadDataset();
    }
  }, [datasetId]);

  // Automatically generate the dataset understanding when the dataset opens.
  useEffect(() => {
    if (dataset && !analysis && !analyzing) {
      handleAnalyze();
    }
  }, [dataset]);

  // =====================================================
  // ANALYZE
  // =====================================================

  const handleAnalyze = async () => {
    if (!dataset) {
      return;
    }

    try {
      setAnalyzing(true);
      setMessage("");
      setError("");

      const token = getToken();

      if (!token) {
        router.replace("/login");
        return;
      }

      const response = await axios.post(
        `http://localhost:5000/api/analysis/${dataset.id}/analyze`,
        {},
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      console.log(
        "NEXORA analysis response:",
        response.data
      );

      if (response.data.success) {
        // =================================================
        // SAVE REAL ANALYSIS RESULT
        // =================================================

        const result =
          response.data.dataset;

        setAnalysis(result);

        setMessage(
          "Dataset analysis completed successfully."
        );

        // Update visible dataset status
        setDataset((previous) =>
          previous
            ? {
                ...previous,
                row_count:
                  result.rows ??
                  previous.row_count,
                column_count:
                  result.columns ??
                  previous.column_count,
                status:
                  result.status ||
                  "analyzed",
              }
            : previous
        );
      } else {
        setError(
          response.data.message ||
            "Analysis failed."
        );
      }
    } catch (err: any) {
      console.error(
        "❌ Analysis error:",
        err
      );

      setError(
        err?.response?.data?.message ||
          "Dataset analysis failed."
      );
    } finally {
      setAnalyzing(false);
    }
  };

  // =====================================================
  // CONTINUE TO PREPROCESSING
  // =====================================================

  const handleContinueToPreprocessing = () => {
    if (!dataset || !analysis) {
      return;
    }

    router.push(`/datasets/${dataset.id}/preprocessing`);
  };

  // =====================================================
  // FILE TYPE
  // =====================================================

  const getFileType = () => {
    const filename =
      dataset?.original_filename
        ?.toLowerCase() || "";

    if (filename.endsWith(".csv")) {
      return "CSV";
    }

    if (filename.endsWith(".json")) {
      return "JSON";
    }

    if (filename.endsWith(".docx")) {
      return "DOCX";
    }

    return "FILE";
  };

  // =====================================================
  // FILE ICON
  // =====================================================

  const getFileIcon = () => {
    const type = getFileType();

    if (type === "JSON") {
      return FileJson;
    }

    if (type === "DOCX") {
      return FileText;
    }

    return Table2;
  };

  // =====================================================
  // FILE SIZE
  // =====================================================

  const formatFileSize = (
    bytes?: number
  ) => {
    if (!bytes) {
      return "0 KB";
    }

    if (bytes < 1024 * 1024) {
      return (
        (bytes / 1024).toFixed(1) +
        " KB"
      );
    }

    return (
      (bytes / (1024 * 1024)).toFixed(
        2
      ) + " MB"
    );
  };

  // =====================================================
  // DATE
  // =====================================================

  const formatDate = (
    date?: string
  ) => {
    if (!date) {
      return "Not available";
    }

    try {
      return new Date(
        date
      ).toLocaleString();
    } catch {
      return "Not available";
    }
  };

  // =====================================================
  // DATA TYPE BADGE
  // =====================================================

  const getTypeBadge = (
    type: string
  ) => {
    switch (type) {
      case "numeric":
        return "bg-blue-50 text-blue-700 border-blue-100";

      case "categorical":
        return "bg-purple-50 text-purple-700 border-purple-100";

      case "date":
        return "bg-amber-50 text-amber-700 border-amber-100";

      default:
        return "bg-slate-50 text-slate-700 border-slate-200";
    }
  };

  // =====================================================
  // DATASET SUMMARY VALUES
  // =====================================================

  // The dataset is loaded asynchronously. Never read dataset.*
  // until the dataset object is available.
  if (!dataset) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#eef1f5] px-6">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-slate-100 text-slate-500">
            <Database size={22} />
          </div>

          <h1 className="mt-5 text-xl font-bold text-slate-900">
            Dataset unavailable
          </h1>

          <p className="mt-2 text-sm leading-6 text-slate-500">
            {error || "The requested dataset could not be loaded."}
          </p>

          <button
            type="button"
            onClick={() => router.push("/datasets")}
            className="mt-6 inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-indigo-700"
          >
            <ArrowLeft size={16} />
            Back to Datasets
          </button>
        </div>
      </main>
    );
  }

  const rows = Number(
    analysis?.rows ?? dataset.row_count ?? dataset.rows ?? 0
  );

  const columns = Number(
    analysis?.columns ?? dataset.column_count ?? dataset.columns ?? 0
  );

  const missingValues = analysis?.quality?.missing_values ?? 0;
  const duplicateRows = analysis?.quality?.duplicate_rows ?? 0;
  const completeness = analysis?.quality?.completeness ?? 0;

  // =====================================================
  // DATASET UNDERSTANDING
  // =====================================================

  const typeCounts = analysis?.column_analysis?.reduce(
    (acc, column) => {
      const type = (column.data_type || "unknown").toLowerCase();

      if (type.includes("numeric") || type.includes("number") || type.includes("integer") || type.includes("float")) {
        acc.numeric += 1;
      } else if (type.includes("categorical") || type.includes("category")) {
        acc.categorical += 1;
      } else if (type.includes("date") || type.includes("time")) {
        acc.date += 1;
      } else if (type.includes("identifier") || type.includes("id")) {
        acc.identifier += 1;
      } else {
        acc.text += 1;
      }

      return acc;
    },
    { numeric: 0, categorical: 0, date: 0, identifier: 0, text: 0 }
  ) || { numeric: 0, categorical: 0, date: 0, identifier: 0, text: 0 };

  const missingColumns =
    analysis?.column_analysis?.filter((column) => column.missing_values > 0) || [];

  const numericColumns =
    analysis?.column_analysis?.filter((column) => column.numeric_statistics) || [];

  const categoricalColumns =
    analysis?.column_analysis?.filter(
      (column) => column.top_values && column.top_values.length > 0
    ) || [];

  // =====================================================
  // DATASET UNDERSTANDING
  // =====================================================

  const datasetParagraph = analysis
    ? `${dataset.name} is a ${getFileType()} dataset containing ${rows.toLocaleString()} records across ${columns.toLocaleString()} fields. NEXORA AI identified ${typeCounts.numeric} numeric, ${typeCounts.categorical} categorical, ${typeCounts.date} date/time, ${typeCounts.text} text and ${typeCounts.identifier} identifier-like fields. The dataset has ${completeness.toFixed(1)}% completeness, with ${missingValues.toLocaleString()} missing values and ${duplicateRows.toLocaleString()} duplicate rows. This summary helps you understand the dataset before moving into analytics, visualization, preprocessing or machine learning.`
    : `${dataset.name} is a ${getFileType()} dataset containing ${rows.toLocaleString()} records and ${columns.toLocaleString()} fields. The Dataset 360° page gives you a complete starting point for understanding the file, its structure and its current readiness for analytics.`;

  const understandingPoints: string[] = analysis
    ? [
        `Dataset structure: ${rows.toLocaleString()} rows and ${columns.toLocaleString()} columns are available for analysis.`,
        `Field composition: ${typeCounts.numeric} numeric, ${typeCounts.categorical} categorical, ${typeCounts.date} date/time, ${typeCounts.text} text and ${typeCounts.identifier} identifier-like fields were detected.`,
        missingValues === 0
          ? "Data completeness: no missing values were detected across the analyzed dataset."
          : `Data completeness: ${missingValues.toLocaleString()} missing values were detected across ${missingColumns.length} field${missingColumns.length === 1 ? "" : "s"}.`,
        duplicateRows === 0
          ? "Duplicate check: no duplicate rows were detected."
          : `Duplicate check: ${duplicateRows.toLocaleString()} duplicate row${duplicateRows === 1 ? "" : "s"} were detected and should be reviewed before modeling.`,
        numericColumns.length > 0
          ? `Numeric understanding: ${numericColumns.length} field${numericColumns.length === 1 ? "" : "s"} have statistics such as minimum, maximum, mean and median available below.`
          : "Numeric understanding: no numeric fields were identified by the profiler.",
        categoricalColumns.length > 0
          ? `Category understanding: ${categoricalColumns.length} categorical/text field${categoricalColumns.length === 1 ? "" : "s"} have frequent values available in the column analysis.`
          : "Category understanding: no categorical frequency profile is currently available.",
        completeness >= 95 && duplicateRows === 0
          ? "Overall readiness: the basic data-quality checks look strong, so the dataset is a good candidate for analytics and further modeling preparation."
          : "Overall readiness: review the data-quality findings above before using the dataset for modeling or production analysis.",
      ]
    : [
        `Identity: ${dataset.name} (${dataset.original_filename}) is currently loaded in the workspace.`,
        `Size: the dataset contains ${rows.toLocaleString()} records and ${columns.toLocaleString()} fields.`,
        `Format: the uploaded file is ${getFileType()} and occupies ${formatFileSize(dataset.file_size)}.`,
        "Next step: run NEXORA AI Analysis to inspect missing values, duplicates, field types, unique values and column statistics.",
      ];

  const recommendedActions = analysis
    ? [
        "Review the detected data types, missing values and duplicate rows.",
        "Clean missing values, duplicates and inconsistent fields in Data Preprocessing.",
        "Keep the original uploaded dataset unchanged; NEXORA creates a processed copy.",
        "After preprocessing, continue to Analytics to explore distributions, relationships and correlations.",
        "Then use Visualization to build business-ready charts with explicit axes and aggregations.",
        "Use Machine Learning after preprocessing, analytics and target/feature selection are complete.",
      ]
    : [
        "Run NEXORA AI Analysis for detailed profiling.",
        "Review the detected schema and data quality.",
        "Continue to Data Preprocessing after analysis is complete.",
        "Analytics, Visualization and Machine Learning follow preprocessing in the NEXORA workflow.",
      ];

  // =====================================================
  // LOADING
  // =====================================================

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#eef1f5]">
        <div className="text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-white shadow-sm">
            <Loader2
              size={24}
              className="animate-spin text-indigo-600"
            />
          </div>

          <p className="mt-4 text-sm font-medium text-slate-600">
            Loading dataset...
          </p>
        </div>
      </main>
    );
  }

  // =====================================================
  // ERROR
  // =====================================================

  if (error && !dataset) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#eef1f5] px-6">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-red-50 text-red-500">
            <Database size={22} />
          </div>

          <h1 className="mt-5 text-xl font-bold text-slate-900">
            Dataset unavailable
          </h1>

          <p className="mt-2 text-sm leading-6 text-slate-500">
            {error}
          </p>

          <button
            type="button"
            onClick={() =>
              router.push("/datasets")
            }
            className="mt-6 inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white hover:bg-indigo-700"
          >
            <ArrowLeft size={16} />
            Back to Datasets
          </button>
        </div>
      </main>
    );
  }

  if (!dataset) {
    return null;
  }

  const FileIcon = getFileIcon();

  const isAnalyzed =
    Boolean(analysis) ||
    dataset.status === "analyzed";

  // =====================================================
  // UI
  // =====================================================

  return (
    <main className="min-h-screen bg-[#eef1f5] text-slate-900">
      <div className="mx-auto w-full max-w-[1700px] p-5 sm:p-7 lg:p-8">

        {/* =================================================
            TOP BAR
            ================================================= */}

        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <button
            type="button"
            onClick={() =>
              router.push("/datasets")
            }
            className="inline-flex w-fit items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-600 shadow-sm transition hover:border-indigo-200 hover:bg-indigo-50 hover:text-indigo-700"
          >
            <ArrowLeft size={17} />
            Back to Datasets
          </button>

          <div className="flex items-center gap-2">
            <span className="rounded-lg bg-white px-3 py-2 text-xs font-semibold text-slate-500 shadow-sm ring-1 ring-slate-200">
              Dataset #{dataset.id}
            </span>

            <span className="rounded-lg bg-indigo-50 px-3 py-2 text-xs font-semibold text-indigo-700">
              {getFileType()}
            </span>

            {isAnalyzed && (
              <span className="flex items-center gap-1.5 rounded-lg bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700">
                <CheckCircle2 size={13} />
                Analyzed
              </span>
            )}
          </div>
        </div>

        {/* =================================================
            HEADER
            ================================================= */}

        <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-7">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">

            <div className="flex min-w-0 items-center gap-4">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
                <FileIcon
                  size={26}
                  strokeWidth={1.7}
                />
              </div>

              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-indigo-600">
                  Dataset Explorer
                </p>

                <h1 className="mt-1 truncate text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">
                  {dataset.name}
                </h1>

                <p className="mt-1 truncate text-sm text-slate-400">
                  {dataset.original_filename}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleAnalyze}
              disabled={analyzing}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {analyzing ? (
                <>
                  <Loader2
                    size={17}
                    className="animate-spin"
                  />
                  Analyzing...
                </>
              ) : (
                <>
                  <Sparkles size={17} />
                  Analyze with NEXORA AI
                </>
              )}
            </button>
          </div>
        </div>

        {/* =================================================
            MESSAGES
            ================================================= */}

        {message && (
          <div className="mt-5 flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700">
            <CheckCircle2 size={18} />
            {message}
          </div>
        )}

        {error && dataset && (
          <div className="mt-5 flex items-center gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
            <AlertTriangle size={18} />
            {error}
          </div>
        )}

        {/* =================================================
            BASIC STATS
            ================================================= */}

        <div className="mt-6 grid grid-cols-2 gap-4 xl:grid-cols-4">

          <InfoCard
            icon={Database}
            title="File Type"
            value={getFileType()}
          />

          <InfoCard
            icon={Table2}
            title="Rows"
            value={rows.toLocaleString()}
          />

          <InfoCard
            icon={BarChart3}
            title="Columns"
            value={columns.toLocaleString()}
          />

          <InfoCard
            icon={Activity}
            title="File Size"
            value={formatFileSize(
              dataset.file_size
            )}
          />
        </div>

        {/* =================================================
            DATASET UNDERSTANDING
            ================================================= */}

        <section className="mt-6 overflow-hidden rounded-2xl border border-indigo-100 bg-white shadow-sm">
          <div className="border-b border-slate-100 bg-gradient-to-r from-indigo-50 via-white to-white px-6 py-6 sm:px-7">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex items-start gap-4">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-indigo-600 text-white shadow-sm">
                  <BookOpen size={21} />
                </div>
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-indigo-600">
                    Understand your data
                  </p>
                  <h2 className="mt-1 text-xl font-bold text-slate-950 sm:text-2xl">
                    Dataset Understanding
                  </h2>
                  <p className="mt-1 max-w-3xl text-sm leading-6 text-slate-500">
                    A plain-English explanation of what this dataset contains, what NEXORA AI found, and what you should do next.
                  </p>
                </div>
              </div>

              {analyzing && (
                <div className="inline-flex w-fit items-center gap-2 rounded-xl border border-indigo-100 bg-white px-4 py-2.5 text-xs font-semibold text-indigo-700">
                  <Loader2 size={15} className="animate-spin" />
                  Preparing data understanding...
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 p-6 lg:grid-cols-3 lg:p-7">
            <div className="lg:col-span-2">
              <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-5">
                <div className="flex items-center gap-2">
                  <BookOpen size={17} className="text-indigo-600" />
                  <h3 className="text-sm font-bold text-slate-900">
                    In simple words
                  </h3>
                </div>
                <p className="mt-3 text-sm leading-7 text-slate-600">
                  {datasetParagraph}
                </p>
              </div>

              <div className="mt-5">
                <div className="flex items-center gap-2">
                  <ListChecks size={17} className="text-indigo-600" />
                  <h3 className="text-sm font-bold text-slate-900">
                    What this dataset tells you
                  </h3>
                </div>

                <div className="mt-3 space-y-2.5">
                  {understandingPoints.map((point, index) => (
                    <div key={index} className="flex items-start gap-3 rounded-xl border border-slate-100 bg-white px-4 py-3">
                      <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-indigo-50 text-[10px] font-bold text-indigo-700">
                        {index + 1}
                      </span>
                      <p className="text-sm leading-6 text-slate-600">{point}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div>
              <div className="rounded-2xl border border-amber-100 bg-amber-50/70 p-5">
                <div className="flex items-center gap-2">
                  <Lightbulb size={17} className="text-amber-600" />
                  <h3 className="text-sm font-bold text-slate-900">
                    Recommended next steps
                  </h3>
                </div>

                <div className="mt-4 space-y-3">
                  {recommendedActions.map((action, index) => (
                    <div key={index} className="flex items-start gap-2.5">
                      <Target size={14} className="mt-1 shrink-0 text-amber-600" />
                      <p className="text-xs leading-5 text-slate-600">{action}</p>
                    </div>
                  ))}
                </div>
              </div>

              {analysis && (
                <div className="mt-4 rounded-2xl border border-emerald-100 bg-emerald-50/70 p-5">
                  <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-emerald-700">
                    Quick read
                  </p>
                  <p className="mt-2 text-sm font-semibold leading-6 text-emerald-900">
                    {completeness >= 95 && duplicateRows === 0
                      ? "Your basic data-quality checks look healthy."
                      : "Your dataset needs a little quality review before advanced modeling."}
                  </p>
                  <p className="mt-2 text-xs leading-5 text-emerald-800/80">
                    Use the detailed quality and column sections below to understand exactly where attention is needed.
                  </p>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* =================================================
            DATA QUALITY
            ================================================= */}

        {analysis && (
          <>
            <div className="mt-6">
              <div className="mb-4">
                <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-indigo-600">
                  NEXORA AI
                </p>

                <h2 className="mt-1 text-xl font-bold text-slate-950">
                  Data Quality
                </h2>

                <p className="mt-1 text-sm text-slate-500">
                  Automatic quality assessment of your dataset.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">

                {/* COMPLETENESS */}

                <QualityCard
                  icon={CheckCircle2}
                  title="Completeness"
                  value={`${completeness.toFixed(2)}%`}
                  description={
                    completeness >= 95
                      ? "Excellent data completeness"
                      : completeness >= 80
                      ? "Some missing data detected"
                      : "Significant missing data"
                  }
                  type={
                    completeness >= 95
                      ? "success"
                      : "warning"
                  }
                />

                {/* MISSING */}

                <QualityCard
                  icon={AlertTriangle}
                  title="Missing Values"
                  value={missingValues.toLocaleString()}
                  description={
                    missingValues === 0
                      ? "No missing values detected"
                      : `${missingValues} missing cell${
                          missingValues === 1
                            ? ""
                            : "s"
                        } detected`
                  }
                  type={
                    missingValues === 0
                      ? "success"
                      : "warning"
                  }
                />

                {/* DUPLICATES */}

                <QualityCard
                  icon={Copy}
                  title="Duplicate Rows"
                  value={duplicateRows.toLocaleString()}
                  description={
                    duplicateRows === 0
                      ? "No duplicate rows detected"
                      : `${duplicateRows} duplicate row${
                          duplicateRows === 1
                            ? ""
                            : "s"
                        } detected`
                  }
                  type={
                    duplicateRows === 0
                      ? "success"
                      : "warning"
                  }
                />
              </div>
            </div>

            {/* =================================================
                COLUMN ANALYSIS
                ================================================= */}

            <div className="mt-8">
              <div className="mb-4">
                <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-indigo-600">
                  Profiling
                </p>

                <h2 className="mt-1 text-xl font-bold text-slate-950">
                  Column Analysis
                </h2>

                <p className="mt-1 text-sm text-slate-500">
                  NEXORA AI automatically detected the structure and quality of each field.
                </p>
              </div>

              <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                <div className="overflow-x-auto">
                  <table className="min-w-full text-left">

                    <thead className="bg-slate-50">
                      <tr>
                        <th className="border-b border-slate-200 px-5 py-4 text-xs font-bold uppercase tracking-wide text-slate-500">
                          Column
                        </th>

                        <th className="border-b border-slate-200 px-5 py-4 text-xs font-bold uppercase tracking-wide text-slate-500">
                          Data Type
                        </th>

                        <th className="border-b border-slate-200 px-5 py-4 text-xs font-bold uppercase tracking-wide text-slate-500">
                          Values
                        </th>

                        <th className="border-b border-slate-200 px-5 py-4 text-xs font-bold uppercase tracking-wide text-slate-500">
                          Missing
                        </th>

                        <th className="border-b border-slate-200 px-5 py-4 text-xs font-bold uppercase tracking-wide text-slate-500">
                          Unique
                        </th>

                        <th className="border-b border-slate-200 px-5 py-4 text-xs font-bold uppercase tracking-wide text-slate-500">
                          Statistics
                        </th>
                      </tr>
                    </thead>

                    <tbody className="divide-y divide-slate-100">
                      {analysis.column_analysis.map(
                        (column) => (
                          <tr
                            key={column.name}
                            className="transition hover:bg-slate-50"
                          >
                            <td className="px-5 py-4">
                              <p className="font-semibold text-slate-800">
                                {column.name}
                              </p>
                            </td>

                            <td className="px-5 py-4">
                              <span
                                className={`rounded-lg border px-2.5 py-1 text-xs font-semibold capitalize ${getTypeBadge(
                                  column.data_type
                                )}`}
                              >
                                {column.data_type}
                              </span>
                            </td>

                            <td className="px-5 py-4 text-sm text-slate-600">
                              {column.total_values.toLocaleString()}
                            </td>

                            <td className="px-5 py-4">
                              <span
                                className={`text-sm font-semibold ${
                                  column.missing_values >
                                  0
                                    ? "text-amber-600"
                                    : "text-emerald-600"
                                }`}
                              >
                                {column.missing_values}
                              </span>
                            </td>

                            <td className="px-5 py-4 text-sm text-slate-600">
                              {column.unique_values.toLocaleString()}
                            </td>

                            <td className="px-5 py-4">
                              {column.numeric_statistics ? (
                                <div className="space-y-1 text-xs text-slate-500">
                                  <p>
                                    Min:{" "}
                                    <span className="font-semibold text-slate-700">
                                      {column.numeric_statistics.min}
                                    </span>
                                  </p>

                                  <p>
                                    Max:{" "}
                                    <span className="font-semibold text-slate-700">
                                      {column.numeric_statistics.max}
                                    </span>
                                  </p>

                                  <p>
                                    Mean:{" "}
                                    <span className="font-semibold text-slate-700">
                                      {column.numeric_statistics.mean}
                                    </span>
                                  </p>

                                  <p>
                                    Median:{" "}
                                    <span className="font-semibold text-slate-700">
                                      {column.numeric_statistics.median}
                                    </span>
                                  </p>
                                </div>
                              ) : column.top_values &&
                                column.top_values.length >
                                  0 ? (
                                <div className="space-y-1">
                                  {column.top_values
                                    .slice(0, 3)
                                    .map(
                                      (item) => (
                                        <div
                                          key={`${column.name}-${item.value}`}
                                          className="flex max-w-[230px] items-center justify-between gap-4 text-xs"
                                        >
                                          <span className="truncate text-slate-600">
                                            {item.value}
                                          </span>

                                          <span className="shrink-0 rounded-md bg-slate-100 px-1.5 py-0.5 font-semibold text-slate-600">
                                            {item.count}
                                          </span>
                                        </div>
                                      )
                                    )}
                                </div>
                              ) : (
                                <span className="text-xs text-slate-400">
                                  No statistics
                                </span>
                              )}
                            </td>
                          </tr>
                        )
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </>
        )}

        {/* =================================================
            PREVIEW
            ================================================= */}

        <div className="mt-8 grid grid-cols-1 gap-6 xl:grid-cols-3">

          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm xl:col-span-2">

            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-5">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-indigo-600">
                  Explorer
                </p>

                <h2 className="mt-1 text-lg font-bold text-slate-950">
                  Data Preview
                </h2>
              </div>

              <Table2
                size={20}
                className="text-slate-400"
              />
            </div>

            {previewLoading ? (
              <div className="flex min-h-[300px] items-center justify-center">
                <div className="text-center">
                  <Loader2
                    size={25}
                    className="mx-auto animate-spin text-indigo-600"
                  />

                  <p className="mt-3 text-sm text-slate-500">
                    Preparing preview...
                  </p>
                </div>
              </div>
            ) : preview &&
              preview.headers.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="min-w-full text-left">

                  <thead className="bg-slate-50">
                    <tr>
                      {preview.headers.map(
                        (header) => (
                          <th
                            key={header}
                            className="whitespace-nowrap border-b border-slate-200 px-5 py-3 text-xs font-bold uppercase tracking-wide text-slate-500"
                          >
                            {header}
                          </th>
                        )
                      )}
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-slate-100">
                    {preview.rows.map(
                      (row, index) => (
                        <tr
                          key={index}
                          className="hover:bg-slate-50"
                        >
                          {preview.headers.map(
                            (header) => (
                              <td
                                key={header}
                                className="max-w-[240px] truncate whitespace-nowrap px-5 py-3 text-sm text-slate-600"
                              >
                                {String(
                                  row[header] ??
                                    ""
                                )}
                              </td>
                            )
                          )}
                        </tr>
                      )
                    )}
                  </tbody>

                </table>
              </div>
            ) : (
              <div className="flex min-h-[300px] flex-col items-center justify-center px-6 text-center">
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
                  <Table2 size={25} />
                </div>

                <h3 className="mt-4 text-sm font-bold text-slate-700">
                  Preview is not available
                </h3>

                <p className="mt-2 max-w-md text-xs leading-5 text-slate-400">
                  Dataset preview could not be loaded.
                </p>
              </div>
            )}
          </div>

          {/* =================================================
              FILE DETAILS
              ================================================= */}

          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">

            <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-indigo-600">
              Dataset Information
            </p>

            <h2 className="mt-1 text-lg font-bold text-slate-950">
              File Details
            </h2>

            <div className="mt-6 space-y-4">

              <Detail
                label="File name"
                value={
                  dataset.original_filename
                }
              />

              <Detail
                label="File type"
                value={getFileType()}
              />

              <Detail
                label="File size"
                value={formatFileSize(
                  dataset.file_size
                )}
              />

              <Detail
                label="Rows"
                value={rows.toLocaleString()}
              />

              <Detail
                label="Columns"
                value={columns.toLocaleString()}
              />

              <Detail
                label="Status"
                value={
                  analysis
                    ? "Analyzed"
                    : dataset.status ||
                      "Uploaded"
                }
              />

              <Detail
                label="Created"
                value={formatDate(
                  dataset.created_at
                )}
              />

            </div>

            {/* =================================================
                ANALYSIS SUMMARY
                ================================================= */}

            <div className="mt-7 rounded-xl border border-indigo-100 bg-indigo-50/60 p-4">

              <div className="flex items-start gap-3">

                <Sparkles
                  size={18}
                  className="mt-0.5 shrink-0 text-indigo-600"
                />

                <div>
                  <p className="text-sm font-bold text-indigo-800">
                    NEXORA AI Analysis
                  </p>

                  <p className="mt-1 text-xs leading-5 text-indigo-700">
                    {analysis
                      ? "Analysis completed. Data quality and column profiling are available above."
                      : "Run analysis to discover data quality, patterns and useful insights."}
                  </p>
                </div>

              </div>
            </div>

            {!analysis && (
              <button
                type="button"
                onClick={handleAnalyze}
                disabled={analyzing}
                className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl border border-indigo-200 bg-white px-4 py-3 text-sm font-semibold text-indigo-700 transition hover:bg-indigo-50 disabled:opacity-50"
              >
                {analyzing ? (
                  <>
                    <Loader2
                      size={16}
                      className="animate-spin"
                    />
                    Analyzing...
                  </>
                ) : (
                  <>
                    <BarChart3 size={16} />
                    Run Analysis
                  </>
                )}
              </button>
            )}

          </div>
        </div>

        {/* =================================================
            NEXT WORKFLOW STEP
            ================================================= */}

        {analysis && (
          <section className="mt-6 overflow-hidden rounded-2xl border border-indigo-200 bg-white shadow-sm">
            <div className="bg-gradient-to-r from-indigo-600 via-indigo-600 to-violet-600 px-6 py-6 sm:px-7">
              <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
                <div className="flex items-start gap-4">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/15 text-white ring-1 ring-white/20">
                    <ArrowRight size={22} />
                  </div>

                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-indigo-100">
                      Next step in your workflow
                    </p>
                    <h2 className="mt-1 text-xl font-bold text-white sm:text-2xl">
                      Data Preprocessing
                    </h2>
                    <p className="mt-1 max-w-2xl text-sm leading-6 text-indigo-100">
                      Analysis is complete. Clean and prepare your dataset before moving to Analytics, Visualization and Machine Learning.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleContinueToPreprocessing}
                  className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-bold text-indigo-700 shadow-sm transition hover:bg-indigo-50 focus:outline-none focus:ring-2 focus:ring-white/60"
                >
                  Continue to Preprocessing
                  <ArrowRight size={17} />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 border-t border-indigo-100 bg-indigo-50/40 px-6 py-4 sm:grid-cols-3 sm:px-7">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-600">
                <CheckCircle2 size={15} className="text-emerald-600" />
                Upload complete
              </div>
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-600">
                <CheckCircle2 size={15} className="text-emerald-600" />
                Analysis complete
              </div>
              <div className="flex items-center gap-2 text-xs font-semibold text-indigo-700">
                <ArrowRight size={15} className="text-indigo-600" />
                Preprocessing next
              </div>
            </div>
          </section>
        )}

        {/* =================================================
            SUPPORTED FORMATS
            ================================================= */}

        <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">

          <div className="flex items-center gap-3">

            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
              <Sparkles size={19} />
            </div>

            <div>
              <h2 className="text-base font-bold text-slate-900">
                NEXORA Data Pipeline
              </h2>

              <p className="text-xs text-slate-400">
                Supported dataset formats
              </p>
            </div>

          </div>

          <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">

            <FormatCard
              title="CSV"
              description="Tabular data and analytics"
              active={getFileType() === "CSV"}
            />

            <FormatCard
              title="JSON"
              description="Structured data processing"
              active={getFileType() === "JSON"}
            />

            <FormatCard
              title="DOCX"
              description="Business document extraction"
              active={getFileType() === "DOCX"}
            />

          </div>
        </div>

        <div className="h-10" />
      </div>
    </main>
  );
}

// =====================================================
// INFO CARD
// =====================================================

function InfoCard({
  icon: Icon,
  title,
  value,
}: {
  icon: React.ElementType;
  title: string;
  value: string;
}) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between">

        <div>
          <p className="text-xs font-medium text-slate-500">
            {title}
          </p>

          <p className="mt-2 truncate text-xl font-bold text-slate-950">
            {value}
          </p>
        </div>

        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
          <Icon
            size={18}
            strokeWidth={1.8}
          />
        </div>

      </div>
    </div>
  );
}

// =====================================================
// QUALITY CARD
// =====================================================

function QualityCard({
  icon: Icon,
  title,
  value,
  description,
  type,
}: {
  icon: React.ElementType;
  title: string;
  value: string;
  description: string;
  type: "success" | "warning";
}) {
  const iconClass =
    type === "success"
      ? "bg-emerald-50 text-emerald-600"
      : "bg-amber-50 text-amber-600";

  const valueClass =
    type === "success"
      ? "text-emerald-700"
      : "text-amber-700";

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">

      <div className="flex items-start justify-between">

        <div>
          <p className="text-sm font-medium text-slate-500">
            {title}
          </p>

          <p
            className={`mt-2 text-3xl font-bold ${valueClass}`}
          >
            {value}
          </p>

          <p className="mt-2 text-xs text-slate-400">
            {description}
          </p>
        </div>

        <div
          className={`flex h-11 w-11 items-center justify-center rounded-xl ${iconClass}`}
        >
          <Icon size={19} />
        </div>

      </div>
    </div>
  );
}

// =====================================================
// DETAIL
// =====================================================

function Detail({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
    <div className="border-b border-slate-100 pb-3">
      <p className="text-[11px] font-medium text-slate-400">
        {label}
      </p>

      <p className="mt-1 break-words text-sm font-semibold text-slate-700">
        {value}
      </p>
    </div>
  );
}

// =====================================================
// FORMAT CARD
// =====================================================

function FormatCard({
  title,
  description,
  active,
}: {
  title: string;
  description: string;
  active: boolean;
}) {
  return (
    <div
      className={`rounded-xl border p-4 transition ${
        active
          ? "border-indigo-200 bg-indigo-50"
          : "border-slate-200 bg-slate-50"
      }`}
    >
      <div className="flex items-center gap-3">

        <div
          className={`flex h-9 w-9 items-center justify-center rounded-lg text-xs font-bold ${
            active
              ? "bg-indigo-600 text-white"
              : "bg-white text-slate-500"
          }`}
        >
          {title}
        </div>

        <div>
          <p className="text-sm font-semibold text-slate-800">
            {title}
          </p>

          <p className="mt-0.5 text-xs text-slate-400">
            {description}
          </p>
        </div>

      </div>
    </div>
  );
}