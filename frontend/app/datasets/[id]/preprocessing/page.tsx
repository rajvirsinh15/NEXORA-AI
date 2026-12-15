"use client";

import { nexoraApi } from "@/lib/endpoint";
import {
  useCallback,
  useEffect,
  useState,
  type ReactNode,
} from "react";

import { useParams, useRouter } from "next/navigation";

import axios from "axios";

import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BarChart3,
  Check,
  CheckCircle2,
  ChevronRight,
  Copy,
  Database,
  Download,
  FileCheck2,
  FileSpreadsheet,
  Loader2,
  RefreshCw,
  Sparkles,
  WandSparkles,
} from "lucide-react";


// ======================================================
// API
// ======================================================

const API_BASE = nexoraApi.replace(/\/api$/, "");


// ======================================================
// TYPES
// ======================================================

interface Dataset {
  id: number;
  name: string;
  original_filename: string;
  file_type?: string;
  file_size?: number;
  status?: string;

  row_count?: number;
  column_count?: number;

  rows?: number;
  columns?: number;
}


interface ColumnInfo {
  name: string;

  detected_type?: string;

  missing_values?: number;

  unique_values?: number;

  outliers_detected?: number;
}


interface PreprocessingInfo {
  missing_values: number;

  duplicate_rows: number;

  column_info?: ColumnInfo[];
}


interface ValidationResult {
  passed?: boolean;

  missing_values?: number;

  duplicate_rows?: number;

  unresolved_missing?: Array<{
    column: string;
    missing_values: number;
  }>;
}


interface PreprocessingResult {
  version_number?: number;
  dataset_id?: number;

  original_rows?: number;

  processed_rows?: number;

  original_columns?: number;

  processed_columns?: number;

  rows_removed?: number;

  columns_removed?: number;

  duplicates_removed?: number;

  missing_values_before?: number;

  missing_values_handled?: number;

  missing_values_after?: number;

  duplicate_rows_after?: number;

  outliers_detected?: number;

  processed_file?: string;

  report_file?: string;

  validation?: ValidationResult;

  processing_log?: unknown[];

  changes?: Record<string, unknown>;

  status?: string;

  next_step?: string;
}


interface PreprocessingResponse {
  success?: boolean;

  message?: string;

  result?: PreprocessingResult;
}


interface ProcessedDatasetResponse {
  saved_result?: PreprocessingResult;
  success?: boolean;

  dataset?: {
    id?: number;

    name?: string;

    original_filename?: string;

    processed_filename?: string;
  };

  processed?: {
    rows?: number;

    columns?: number;

    missing_values?: number;

    duplicate_rows?: number;

    status?: string;
  };

  columns?: string[];

  column_info?: ColumnInfo[];

  data?: Record<string, unknown>[];
}


type MissingStrategy =
  | "auto"
  | "none"
  | "remove_rows"
  | "mean"
  | "median"
  | "mode";


type EmptyColumnAction =
  | "remove"
  | "keep";


// ======================================================
// HELPERS
// ======================================================

function getToken(): string | null {
  if (typeof window === "undefined") {
    return null;
  }

  return localStorage.getItem("token");
}


function authConfig(token: string) {
  return {
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
  };
}


function formatNumber(
  value?: number | null
): string {
  return Number(value ?? 0).toLocaleString();
}


function formatFileSize(
  bytes?: number
): string {
  if (!bytes) {
    return "0 KB";
  }

  if (bytes < 1024 * 1024) {
    return `${(
      bytes / 1024
    ).toFixed(1)} KB`;
  }

  return `${(
    bytes /
    (1024 * 1024)
  ).toFixed(2)} MB`;
}


// ======================================================
// CSV DOWNLOAD
// ======================================================

function downloadRecordsAsCSV(
  records: Record<string, unknown>[],
  columns: string[],
  filename: string
) {
  const escapeCSV = (
    value: unknown
  ): string => {
    if (
      value === null ||
      value === undefined
    ) {
      return "";
    }

    const text = String(value);

    if (
      text.includes(",") ||
      text.includes('"') ||
      text.includes("\n") ||
      text.includes("\r")
    ) {
      return `"${text.replace(
        /"/g,
        '""'
      )}"`;
    }

    return text;
  };


  const header =
    columns
      .map(escapeCSV)
      .join(",");


  const rows =
    records.map(
      (row) =>
        columns
          .map(
            (column) =>
              escapeCSV(
                row[column]
              )
          )
          .join(",")
    );


  const csv = [
    header,
    ...rows,
  ].join("\n");


  const blob =
    new Blob(
      [csv],
      {
        type:
          "text/csv;charset=utf-8;",
      }
    );


  const url =
    URL.createObjectURL(blob);


  const link =
    document.createElement("a");


  link.href = url;


  link.download =
    filename.endsWith(".csv")
      ? filename
      : `${filename}.csv`;


  document.body.appendChild(link);

  link.click();

  document.body.removeChild(link);

  URL.revokeObjectURL(url);
}


// ======================================================
// MAIN PAGE
// ======================================================

export default function DatasetPreprocessingPage() {
  const params = useParams();

  const router = useRouter();


  const rawId = params?.id;


  const datasetId =
    Array.isArray(rawId)
      ? rawId[0]
      : rawId;


  // ----------------------------------------------------
  // DATA
  // ----------------------------------------------------

  const [dataset, setDataset] =
    useState<Dataset | null>(
      null
    );


  const [quality, setQuality] =
    useState<PreprocessingInfo | null>(
      null
    );


  const [result, setResult] =
    useState<PreprocessingResponse | null>(
      null
    );


  const [
    processedPayload,
    setProcessedPayload,
  ] =
    useState<ProcessedDatasetResponse | null>(
      null
    );


  // ----------------------------------------------------
  // OPTIONS
  // ----------------------------------------------------

  const [
    missingStrategy,
    setMissingStrategy,
  ] =
    useState<MissingStrategy>(
      "median"
    );


  const [
    removeDuplicates,
    setRemoveDuplicates,
  ] =
    useState(true);


  const [
    normalizeText,
    setNormalizeText,
  ] =
    useState(true);


  const [
    detectOutliers,
    setDetectOutliers,
  ] =
    useState(true);


  const [
    emptyColumnAction,
    setEmptyColumnAction,
  ] =
    useState<EmptyColumnAction>(
      "remove"
    );


  // ----------------------------------------------------
  // STATES
  // ----------------------------------------------------

  const [loading, setLoading] =
    useState(true);


  const [processing, setProcessing] =
    useState(false);


  const [
    loadingProcessed,
    setLoadingProcessed,
  ] =
    useState(false);


  const [error, setError] =
    useState("");


  const [message, setMessage] =
    useState("");


  const processedReady =
    Boolean(
      processedPayload?.success
    );


  // ====================================================
  // LOAD DATASET
  // ====================================================

  const loadData =
    useCallback(async () => {
      if (!datasetId) {
        return;
      }

      try {
        setLoading(true);

        setError("");

        const token =
          getToken();


        if (!token) {
          router.replace(
            "/login"
          );

          return;
        }


        const response =
          await axios.get(
            `${API_BASE}/api/upload/datasets`,
            authConfig(token)
          );


        if (
          !response.data?.success
        ) {
          throw new Error(
            response.data?.message ||
              "Unable to load datasets."
          );
        }


        const datasets:
          Dataset[] =
          response.data.datasets ||
          [];


        const found =
          datasets.find(
            (item) =>
              String(item.id) ===
              String(datasetId)
          );


        if (!found) {
          throw new Error(
            "Dataset was not found."
          );
        }


        setDataset(found);


        const preprocessing =
          await axios.get(
            `${API_BASE}/api/preprocessing/${found.id}`,
            authConfig(token)
          );


        if (
          preprocessing.data?.success
        ) {
          setQuality(
            preprocessing.data
              .preprocessing ||
              null
          );
        }
      } catch (err: any) {
        console.error(
          "NEXORA preprocessing load error:",
          err
        );


        setError(
          err?.response?.data
            ?.message ||
            err?.message ||
            "Failed to load preprocessing information."
        );
      } finally {
        setLoading(false);
      }
    }, [
      datasetId,
      router,
    ]);


  useEffect(() => {
    loadData();
  }, [loadData]);


  // ====================================================
  // LOAD PROCESSED DATASET
  // ====================================================

  const loadProcessedDataset =
    useCallback(async () => {
      if (!dataset) {
        return;
      }

      const token =
        getToken();


      if (!token) {
        return;
      }


      try {
        setLoadingProcessed(
          true
        );


        const response =
          await axios.get(
            `${API_BASE}/api/preprocessing/${dataset.id}/processed`,
            authConfig(token)
          );


        setProcessedPayload(
          response.data ? {...response.data, data:response.data.records ?? response.data.data} : null
        );
      } catch {
        setProcessedPayload(
          null
        );
      } finally {
        setLoadingProcessed(
          false
        );
      }
    }, [dataset]);


  // ====================================================
  // RUN PREPROCESSING
  // ====================================================

  const handlePreprocess =
    async () => {
      if (
        !dataset ||
        processing
      ) {
        return;
      }


      try {
        setProcessing(true);

        setError("");

        setMessage("");

        setResult(null);

        setProcessedPayload(
          null
        );


        const token =
          getToken();


        if (!token) {
          router.replace(
            "/login"
          );

          return;
        }


        const response =
          await axios.post(
            `${API_BASE}/api/preprocessing/${dataset.id}`,
            {
              missingStrategy,

              removeDuplicates,

              normalizeText,

              detectOutliers,

              emptyColumnAction,
            },
            authConfig(token)
          );


        console.log(
          "NEXORA preprocessing response:",
          response.data
        );


        if (
          !response.data?.success
        ) {
          throw new Error(
            response.data?.message ||
              "Dataset preprocessing failed."
          );
        }


        setResult(
          response.data
        );


        setMessage(
          response.data?.message ||
            "Dataset preprocessing completed successfully."
        );


        await loadData();


        await loadProcessedDataset();
      } catch (err: any) {
        // ==================================================
        // DETAILED PREPROCESSING ERROR
        // Keep the real backend error visible so debugging
        // does not get reduced to a generic Axios 500.
        // ==================================================
        console.error(
          "========================================"
        );
        console.error(
          "NEXORA PREPROCESSING ERROR"
        );
        console.error(
          "HTTP status:",
          err?.response?.status
        );
        console.error(
          "Backend response:",
          err?.response?.data
        );
        console.error(
          "Backend message:",
          err?.response?.data?.message
        );
        console.error(
          "Backend error:",
          err?.response?.data?.error
        );
        console.error(
          "Backend code:",
          err?.response?.data?.code
        );
        console.error(
          "Request URL:",
          err?.config?.url
        );
        console.error(
          "Request method:",
          err?.config?.method
        );
        console.error(
          "Full Axios error:",
          err
        );
        console.error(
          "========================================"
        );

        const backendMessage =
          err?.response?.data?.error ||
          err?.response?.data?.message ||
          err?.message ||
          "Dataset preprocessing failed.";

        setError(
          String(backendMessage)
        );
      } finally {
        setProcessing(false);
      }
    };


  // ====================================================
  // LOAD EXISTING PROCESSED DATA
  // ====================================================

  useEffect(() => {
    if (dataset) {
      loadProcessedDataset();
    }
  }, [
    dataset,
    loadProcessedDataset,
  ]);


  // ====================================================
  // DOWNLOAD BUTTON
  // ====================================================

  const handleDownloadProcessed =
    async () => {
      try {
        let payload =
          processedPayload;


        if (
          !payload?.data ||
          !payload?.columns
        ) {
          await loadProcessedDataset();

          return;
        }


        const filename =
          payload.dataset
            ?.processed_filename ||
          `dataset-${dataset?.id}-processed.csv`;


        downloadRecordsAsCSV(
          payload.data,
          payload.columns,
          filename
        );
      } catch (err) {
        console.error(
          "Processed dataset download error:",
          err
        );


        setError(
          "Unable to download the processed dataset."
        );
      }
    };


  // ====================================================
  // LOADING
  // ====================================================

  if (loading) {
    return (
      <LoadingScreen />
    );
  }


  // ====================================================
  // DATASET NOT FOUND
  // ====================================================

  if (!dataset) {
    return (
      <main className="min-h-screen bg-[#eef1f5] px-6 py-16">
        <div className="mx-auto max-w-xl rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm">

          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-red-50 text-red-500">
            <AlertTriangle
              size={25}
            />
          </div>


          <h1 className="mt-5 text-2xl font-bold text-slate-950">
            Preprocessing unavailable
          </h1>


          <p className="mt-2 text-sm leading-6 text-slate-500">
            {error ||
              "Dataset could not be loaded."}
          </p>


          <button
            onClick={() =>
              router.push(
                "/datasets"
              )
            }
            className="mt-6 inline-flex items-center gap-2 rounded-xl bg-slate-900 px-5 py-3 text-sm font-semibold text-white hover:bg-slate-800"
          >
            <ArrowLeft
              size={17}
            />

            Back to Datasets
          </button>

        </div>
      </main>
    );
  }


  // ====================================================
  // VALUES
  // ====================================================

  const rows =
    dataset.row_count ??
    dataset.rows ??
    0;


  const columns =
    dataset.column_count ??
    dataset.columns ??
    0;


  const missingValues =
    quality?.missing_values ??
    0;


  const duplicateRows =
    quality?.duplicate_rows ??
    0;


  const resultData =
    result?.result;


  const validation =
    resultData?.validation;


  const validationPassed =
    validation?.passed === true;


  const rowsBefore =
    resultData?.original_rows ??
    rows;


  const rowsAfter =
    resultData?.processed_rows ??
    rows;


  const columnsBefore =
    resultData?.original_columns ??
    columns;


  const columnsAfter =
    resultData?.processed_columns ??
    columns;


  const duplicatesRemoved =
    resultData?.duplicates_removed ??
    0;


  const missingHandled =
    resultData?.missing_values_handled ??
    0;


  const missingAfter =
    resultData?.missing_values_after ??
    0;


  const outliersDetected =
    resultData?.outliers_detected ??
    0;


  // ====================================================
  // PAGE
  // ====================================================

  return (
    <main className="min-h-screen bg-[#eef1f5] text-slate-900">

      <div className="mx-auto w-full max-w-[1500px] px-5 py-6 sm:px-7 lg:px-8 lg:py-8">

        {/* TOP BAR */}

        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">

          <button
            onClick={() =>
              router.push(
                `/datasets/${dataset.id}`
              )
            }
            className="inline-flex w-fit items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-600 shadow-sm hover:bg-slate-50"
          >
            <ArrowLeft
              size={17}
            />

            Back to Dataset
          </button>


          <div className="flex flex-wrap gap-2">

            <span className="rounded-lg bg-white px-3 py-2 text-xs font-semibold text-slate-500 ring-1 ring-slate-200">
              Dataset #{dataset.id}
            </span>


            <span className="rounded-lg bg-indigo-50 px-3 py-2 text-xs font-semibold text-indigo-700">
              {dataset.file_type?.toUpperCase() ||
                "CSV"}
            </span>


            <span className="rounded-lg bg-white px-3 py-2 text-xs font-semibold text-slate-500 ring-1 ring-slate-200">
              {formatFileSize(
                dataset.file_size
              )}
            </span>

          </div>

        </div>


        {/* HEADER */}

        <section className="mt-6 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm lg:p-8">

          <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">

            <div className="flex items-start gap-4">

              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
                <WandSparkles
                  size={27}
                />
              </div>


              <div>

                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-indigo-600">
                  NEXORA AI · DATA WORKFLOW
                </p>


                <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">
                  Data Preprocessing
                </h1>


                <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-500">
                  Clean and prepare your analyzed
                  dataset before Analytics,
                  Visualization and Machine Learning.
                  The original uploaded file remains
                  unchanged.
                </p>

              </div>

            </div>


            <div className="rounded-2xl border border-indigo-100 bg-indigo-50/70 px-5 py-4">

              <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-indigo-600">
                CURRENT STAGE
              </p>


              <p className="mt-1 text-sm font-bold text-indigo-950">
                {result
                  ? "Preprocessing Complete"
                  : "Ready to Process"}
              </p>

            </div>

          </div>

        </section>


        {/* WORKFLOW */}

        <Workflow />


        {/* SUCCESS */}

        {message && (
          <div className="mt-5 flex items-start gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-5 py-4 text-sm font-medium text-emerald-700">

            <CheckCircle2
              size={19}
            />

            <span>
              {message}
            </span>

          </div>
        )}


        {/* ERROR */}

        {error && (
          <div className="mt-5 flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 px-5 py-4 text-sm font-medium text-red-700">

            <AlertTriangle
              size={19}
            />

            <span>
              {error}
            </span>

          </div>
        )}


        {/* DATA QUALITY */}

        <section className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">

          <StatCard
            icon={
              <Database
                size={19}
              />
            }
            label="Rows"
            value={formatNumber(
              rows
            )}
          />


          <StatCard
            icon={
              <Database
                size={19}
              />
            }
            label="Columns"
            value={formatNumber(
              columns
            )}
          />


          <StatCard
            icon={
              <AlertTriangle
                size={19}
              />
            }
            label="Original missing values"
            value={formatNumber(
              missingValues
            )}
            warning={
              missingValues > 0
            }
          />


          <StatCard
            icon={
              <Copy
                size={19}
              />
            }
            label="Original duplicate rows"
            value={formatNumber(
              duplicateRows
            )}
            warning={
              duplicateRows > 0
            }
          />

        </section>


        {processedPayload?.saved_result && !result && !processing && (
          <button type="button" className="mt-5 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-bold text-white"
            onClick={()=>setResult({success:true,result:processedPayload.saved_result})}>
            View saved cleaning report · Version {processedPayload.saved_result.version_number}
          </button>
        )}
        {result && <button type="button" className="mt-4 text-sm font-semibold text-indigo-700" onClick={()=>{setResult(null);setMessage("")}}>Show cleaning options</button>}
        {/* BEFORE PREPROCESSING */}

        {!result && (
          <section className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-3">

            <div className="lg:col-span-2 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm lg:p-7">

              <SectionHeading
                icon={
                  <Sparkles
                    size={20}
                  />
                }
                eyebrow="CLEANING PIPELINE"
                title="Prepare Your Dataset"
                description="Choose how NEXORA should clean and prepare the processed copy."
              />


              <div className="mt-7 space-y-4">

                {/* MISSING */}

                <OptionCard
                  title="Missing Values"
                  description={`Detected ${formatNumber(
                    missingValues
                  )} missing values.`}
                  enabled={
                    missingStrategy !==
                    "none"
                  }
                  onChange={(enabled) =>
                    setMissingStrategy(
                      enabled
                        ? "median"
                        : "none"
                    )
                  }
                >

                  <select
                    value={
                      missingStrategy
                    }
                    onChange={(event) =>
                      setMissingStrategy(
                        event.target
                          .value as MissingStrategy
                      )
                    }
                    className="mt-4 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 outline-none focus:ring-2 focus:ring-indigo-500"
                  >

                    <option value="auto">
                      Automatic Strategy
                    </option>

                    <option value="median">
                      Median Imputation
                    </option>

                    <option value="mean">
                      Mean Imputation
                    </option>

                    <option value="mode">
                      Mode Imputation
                    </option>

                    <option value="remove_rows">
                      Remove Rows
                    </option>

                    <option value="none">
                      Do Not Handle
                    </option>

                  </select>

                </OptionCard>


                {/* DUPLICATES */}

                <OptionCard
                  title="Duplicate Rows"
                  description={`Detected ${formatNumber(
                    duplicateRows
                  )} duplicate rows.`}
                  enabled={
                    removeDuplicates
                  }
                  onChange={
                    setRemoveDuplicates
                  }
                />


                {/* TEXT */}

                <OptionCard
                  title="Text Normalization"
                  description="Clean basic text formatting and normalize whitespace."
                  enabled={
                    normalizeText
                  }
                  onChange={
                    setNormalizeText
                  }
                />


                {/* OUTLIERS */}

                <OptionCard
                  title="Outlier Detection"
                  description="Detect numeric outliers using the IQR method. Detected outliers are reported, not silently deleted."
                  enabled={
                    detectOutliers
                  }
                  onChange={
                    setDetectOutliers
                  }
                />


                {/* EMPTY COLUMNS */}

                <div className="rounded-2xl border border-slate-200 p-5">

                  <h3 className="text-base font-bold text-slate-900">
                    Completely Empty Columns
                  </h3>


                  <p className="mt-1 text-sm leading-6 text-slate-500">
                    Decide whether empty columns should
                    be removed.
                  </p>


                  <div className="mt-4 grid grid-cols-2 gap-3">

                    <ChoiceButton
                      active={
                        emptyColumnAction ===
                        "remove"
                      }
                      onClick={() =>
                        setEmptyColumnAction(
                          "remove"
                        )
                      }
                    >
                      Remove
                    </ChoiceButton>


                    <ChoiceButton
                      active={
                        emptyColumnAction ===
                        "keep"
                      }
                      onClick={() =>
                        setEmptyColumnAction(
                          "keep"
                        )
                      }
                    >
                      Keep
                    </ChoiceButton>

                  </div>

                </div>

              </div>


              {/* RUN */}

              <button
                onClick={
                  handlePreprocess
                }
                disabled={
                  processing
                }
                className="mt-7 flex w-full items-center justify-center gap-2 rounded-2xl bg-indigo-600 px-5 py-4 text-sm font-bold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
              >

                {processing ? (
                  <>
                    <Loader2
                      size={19}
                      className="animate-spin"
                    />

                    Processing Dataset...
                  </>
                ) : (
                  <>
                    <WandSparkles
                      size={19}
                    />

                    Run Preprocessing
                  </>
                )}

              </button>


              <p className="mt-3 text-center text-xs text-slate-400">
                A new processed dataset will be
                created. Your original CSV is never
                modified.
              </p>

            </div>


            <PipelinePanel
              rows={rows}
              columns={columns}
              missingValues={
                missingValues
              }
              duplicateRows={
                duplicateRows
              }
            />

          </section>
        )}


        {/* RESULT */}

        {result && (
          <ResultSection
            resultData={
              resultData
            }

            rowsBefore={
              rowsBefore
            }

            rowsAfter={
              rowsAfter
            }

            columnsBefore={
              columnsBefore
            }

            columnsAfter={
              columnsAfter
            }

            duplicatesRemoved={
              duplicatesRemoved
            }

            missingHandled={
              missingHandled
            }

            missingAfter={
              missingAfter
            }

            outliersDetected={
              outliersDetected
            }

            validation={
              validation
            }

            validationPassed={
              validationPassed
            }

            processedReady={
              processedReady
            }

            loadingProcessed={
              loadingProcessed
            }

            onDownloadProcessed={
              handleDownloadProcessed
            }

            onAnalytics={() =>
              router.push(
                `/datasets/${dataset.id}/analytics`
              )
            }

            onBack={() =>
              router.push(
                `/datasets/${dataset.id}`
              )
            }

            onRefresh={() => window.location.reload()}
          />
        )}

      </div>

    </main>
  );
}


// ======================================================
// LOADING
// ======================================================

function LoadingScreen() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#eef1f5]">

      <div className="text-center">

        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-white shadow-sm">

          <Loader2
            size={27}
            className="animate-spin text-indigo-600"
          />

        </div>


        <p className="mt-4 text-sm font-semibold text-slate-600">
          Loading preprocessing workspace...
        </p>

      </div>

    </main>
  );
}


// ======================================================
// WORKFLOW
// ======================================================

function Workflow() {
  const steps: Array<[string, string, boolean]> = [
    ["01", "Upload", true],
    ["02", "Understand", true],
    ["03", "Preprocess", true],
    ["04", "Analytics", false],
    ["05", "Visualization", false],
    ["06", "ML", false],
  ];


  return (
    <section className="mt-5 rounded-2xl border border-slate-200 bg-white px-4 py-4 shadow-sm">

      <div className="flex flex-wrap items-center gap-3">

        {steps.map(
          (
            [number, title, active],
            index
          ) => (
            <div
              key={number}
              className="flex items-center gap-3"
            >

              <div
                className={`flex items-center gap-2 rounded-xl px-3 py-2 ${
                  active
                    ? "bg-indigo-50 text-indigo-700"
                    : "bg-slate-50 text-slate-400"
                }`}
              >

                <span
                  className={`flex h-6 w-6 items-center justify-center rounded-lg text-[10px] font-bold ${
                    active
                      ? "bg-indigo-600 text-white"
                      : "bg-slate-200 text-slate-500"
                  }`}
                >
                  {number}
                </span>


                <span className="text-xs font-bold">
                  {title}
                </span>

              </div>


              {index <
                steps.length - 1 && (
                <ChevronRight
                  size={15}
                  className="text-slate-300"
                />
              )}

            </div>
          )
        )}

      </div>

    </section>
  );
}


// ======================================================
// STAT CARD
// ======================================================

function StatCard({
  icon,
  label,
  value,
  warning = false,
}: {
  icon: ReactNode;
  label: string;
  value: string;
  warning?: boolean;
}) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">

      <div className="flex items-center justify-between">

        <div>

          <p className="text-xs font-medium text-slate-500">
            {label}
          </p>


          <p
            className={`mt-2 text-2xl font-bold ${
              warning
                ? "text-amber-600"
                : "text-slate-950"
            }`}
          >
            {value}
          </p>

        </div>


        <div
          className={`flex h-10 w-10 items-center justify-center rounded-xl ${
            warning
              ? "bg-amber-50 text-amber-600"
              : "bg-indigo-50 text-indigo-600"
          }`}
        >
          {icon}
        </div>

      </div>

    </div>
  );
}


// ======================================================
// SECTION HEADING
// ======================================================

function SectionHeading({
  icon,
  eyebrow,
  title,
  description,
}: {
  icon: ReactNode;
  eyebrow: string;
  title: string;
  description: string;
}) {
  return (
    <div className="flex items-start gap-3">

      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
        {icon}
      </div>


      <div>

        <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-indigo-600">
          {eyebrow}
        </p>


        <h2 className="mt-1 text-xl font-bold text-slate-950">
          {title}
        </h2>


        <p className="mt-1 text-sm leading-6 text-slate-500">
          {description}
        </p>

      </div>

    </div>
  );
}


// ======================================================
// OPTION CARD
// ======================================================

function OptionCard({
  title,
  description,
  enabled,
  onChange,
  children,
}: {
  title: string;
  description: string;
  enabled: boolean;
  onChange: (
    value: boolean
  ) => void;
  children?: ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-slate-200 p-5">

      <div className="flex items-start justify-between gap-4">

        <div>

          <h3 className="text-base font-bold text-slate-900">
            {title}
          </h3>


          <p className="mt-1 text-sm leading-6 text-slate-500">
            {description}
          </p>

        </div>


        <button
          type="button"
          aria-pressed={
            enabled
          }
          onClick={() =>
            onChange(
              !enabled
            )
          }
          className={`relative h-6 w-11 shrink-0 rounded-full ${
            enabled
              ? "bg-indigo-600"
              : "bg-slate-300"
          }`}
        >

          <span
            className={`absolute top-1 h-4 w-4 rounded-full bg-white transition ${
              enabled
                ? "left-6"
                : "left-1"
            }`}
          />

        </button>

      </div>


      {children}

    </div>
  );
}


// ======================================================
// CHOICE BUTTON
// ======================================================

function ChoiceButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-xl border px-4 py-3 text-sm font-semibold ${
        active
          ? "border-indigo-300 bg-indigo-50 text-indigo-700"
          : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
      }`}
    >
      {children}
    </button>
  );
}


// ======================================================
// PIPELINE PANEL
// ======================================================

function PipelinePanel({
  rows,
  columns,
  missingValues,
  duplicateRows,
}: {
  rows: number;
  columns: number;
  missingValues: number;
  duplicateRows: number;
}) {
  return (
    <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">

      <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-indigo-600">
        PIPELINE
      </p>


      <h2 className="mt-1 text-xl font-bold text-slate-950">
        NEXORA Data Pipeline
      </h2>


      <div className="mt-7 space-y-5">

        <PipelineItem
          number="01"
          title="Raw Dataset"
          description={`${formatNumber(
            rows
          )} rows · ${formatNumber(
            columns
          )} columns`}
          active
          icon={
            <Database
              size={17}
            />
          }
        />


        <PipelineItem
          number="02"
          title="Quality Check"
          description={`${formatNumber(
            missingValues
          )} missing · ${formatNumber(
            duplicateRows
          )} duplicates`}
          active
          icon={
            <AlertTriangle
              size={17}
            />
          }
        />


        <PipelineItem
          number="03"
          title="Preprocessing"
          description="Clean and prepare data"
          active
          icon={
            <WandSparkles
              size={17}
            />
          }
        />


        <PipelineItem
          number="04"
          title="Analytics"
          description="Explore patterns and insights"
          icon={
            <BarChart3
              size={17}
            />
          }
        />


        <PipelineItem
          number="05"
          title="Visualization"
          description="Create meaningful charts"
          icon={
            <Sparkles
              size={17}
            />
          }
        />


        <PipelineItem
          number="06"
          title="Machine Learning"
          description="Train and evaluate models"
          icon={
            <Database
              size={17}
            />
          }
        />

      </div>


      <div className="mt-7 rounded-2xl bg-slate-50 p-4">

        <div className="flex items-start gap-3">

          <FileCheck2
            size={18}
            className="mt-0.5 text-indigo-600"
          />


          <div>

            <p className="text-sm font-bold text-slate-800">
              Transparent processing
            </p>


            <p className="mt-1 text-xs leading-5 text-slate-500">
              NEXORA creates a processed copy and
              shows what changed before Analytics.
            </p>

          </div>

        </div>

      </div>

    </div>
  );
}


// ======================================================
// PIPELINE ITEM
// ======================================================

function PipelineItem({
  number,
  title,
  description,
  active = false,
  icon,
}: {
  number: string;
  title: string;
  description: string;
  active?: boolean;
  icon: ReactNode;
}) {
  return (
    <div className="flex items-center gap-3">

      <div
        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
          active
            ? "bg-indigo-50 text-indigo-600"
            : "bg-slate-100 text-slate-400"
        }`}
      >
        {icon}
      </div>


      <div className="min-w-0 flex-1">

        <p
          className={`text-sm font-bold ${
            active
              ? "text-slate-800"
              : "text-slate-400"
          }`}
        >
          {number} · {title}
        </p>


        <p className="mt-0.5 text-xs text-slate-400">
          {description}
        </p>

      </div>


      {active && (
        <Check
          size={16}
          className="text-emerald-500"
        />
      )}

    </div>
  );
}


// ======================================================
// RESULT SECTION
// ======================================================

function ResultSection({
  resultData,
  rowsBefore,
  rowsAfter,
  columnsBefore,
  columnsAfter,
  duplicatesRemoved,
  missingHandled,
  missingAfter,
  outliersDetected,
  validation,
  validationPassed,
  processedReady,
  loadingProcessed,
  onDownloadProcessed,
  onAnalytics,
  onBack,
  onRefresh,
}: {
  resultData?: PreprocessingResult;
  rowsBefore: number;
  rowsAfter: number;
  columnsBefore: number;
  columnsAfter: number;
  duplicatesRemoved: number;
  missingHandled: number;
  missingAfter: number;
  outliersDetected: number;
  validation?: ValidationResult;
  validationPassed: boolean;
  processedReady: boolean;
  loadingProcessed: boolean;
  onDownloadProcessed: () => void;
  onAnalytics: () => void;
  onBack: () => void;
  onRefresh: () => void;
}) {
  const rowsRemoved =
    resultData?.rows_removed ??
    rowsBefore - rowsAfter;


  const columnsRemoved =
    resultData?.columns_removed ??
    columnsBefore -
      columnsAfter;


  return (
    <div className="mt-6 space-y-6">

      {/* ================================================
          COMPLETE
      ================================================= */}

      <section className="rounded-3xl border border-emerald-200 bg-white p-6 shadow-sm lg:p-8">

        <div className="flex items-start justify-between gap-5">

          <div className="flex items-start gap-4">

            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
              <CheckCircle2
                size={25}
              />
            </div>


            <div>

              <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-emerald-600">
                COMPLETED
              </p>


              <h2 className="mt-1 text-2xl font-bold text-slate-950">
                Cleaning report · Version {resultData?.version_number}
              </h2>


              <p className="mt-2 text-sm leading-6 text-slate-500">
                {validationPassed ? "No missing values or duplicate rows remain." : "Review the remaining issues before continuing."}
              </p>

            </div>

          </div>


          <button
            onClick={onRefresh}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50"
          >
            <RefreshCw
              size={16}
            />

            Reload page
          </button>

        </div>


        {/* BEFORE AFTER */}

        <div className="mt-7 grid grid-cols-2 gap-4 md:grid-cols-4">

          <ResultCard
            title="Rows Before"
            value={rowsBefore}
            detail={
              rowsRemoved > 0
                ? `${formatNumber(
                    rowsRemoved
                  )} removed`
                : "No rows removed"
            }
          />


          <ResultCard
            title="Rows After"
            value={rowsAfter}
            detail="Processed dataset"
          />


          <ResultCard
            title="Columns Before"
            value={
              columnsBefore
            }
            detail={
              columnsRemoved >
              0
                ? `${formatNumber(
                    columnsRemoved
                  )} removed`
                : "No columns removed"
            }
          />


          <ResultCard
            title="Columns After"
            value={
              columnsAfter
            }
            detail="Processed dataset"
          />

        </div>

      </section>


      {/* ================================================
          REPORT
      ================================================= */}

      <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm lg:p-8">

        <SectionHeading
          icon={
            <FileCheck2
              size={20}
            />
          }
          eyebrow="DATA PREPARATION REPORT"
          title="What happened during preprocessing?"
          description="These values come directly from the preprocessing backend."
        />


        <div className="mt-7 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">

          <ReportCard
            title="Duplicates Removed"
            value={
              duplicatesRemoved
            }
            description="Duplicate records removed"
          />


          <ReportCard
            title="Missing Values Handled"
            value={
              missingHandled
            }
            description="Values handled by pipeline"
          />


          <ReportCard
            title="Missing Values After"
            value={
              missingAfter
            }
            description="Unresolved missing values"
            warning={
              missingAfter > 0
            }
          />


          <ReportCard
            title="Outliers Detected"
            value={
              outliersDetected
            }
            description="IQR-based detections"
          />

        </div>


        {/* VALIDATION */}

        <div className="mt-6">

          <StatusPanel
            title="Final Validation"
            passed={
              validationPassed
            }
            description={
              validationPassed
                ? "Validation passed. The processed dataset is ready for downstream analysis."
                : `Review required: ${formatNumber(
                    validation?.missing_values
                  )} missing values and ${formatNumber(
                    validation?.duplicate_rows
                  )} duplicate rows remain.`
            }
          />

        </div>

      </section>


      {/* ================================================
          DOWNLOAD
      ================================================= */}

      <section className="rounded-3xl border border-emerald-200 bg-white p-6 shadow-sm lg:p-8">

        <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">

          <div className="flex items-start gap-4">

            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
              <FileSpreadsheet
                size={25}
              />
            </div>


            <div>

              <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-emerald-600">
                PROCESSED DATASET
              </p>


              <h2 className="mt-1 text-xl font-bold text-slate-950">
                Download Your Cleaned CSV
              </h2>


              <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">
                This is the processed dataset generated
                by NEXORA. You can download it for
                external analysis or keep using it inside
                NEXORA for Analytics and Machine Learning.
              </p>

            </div>

          </div>


          <button
            type="button"
            onClick={
              onDownloadProcessed
            }
            disabled={
              !processedReady ||
              loadingProcessed
            }
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-6 py-4 text-sm font-bold text-white shadow-sm hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
          >

            {loadingProcessed ? (
              <>
                <Loader2
                  size={18}
                  className="animate-spin"
                />

                Preparing...
              </>
            ) : (
              <>
                <Download
                  size={18}
                />

                Download Processed CSV
              </>
            )}

          </button>

        </div>


        <div className="mt-5 rounded-2xl bg-emerald-50 p-4">

          <div className="flex items-start gap-3">

            <CheckCircle2
              size={18}
              className="mt-0.5 text-emerald-600"
            />


            <div>

              <p className="text-sm font-bold text-emerald-900">
                Same processed data for Analytics & ML
              </p>


              <p className="mt-1 text-xs leading-5 text-emerald-700">
                NEXORA will use this processed dataset
                for the next stages. The original uploaded
                CSV remains untouched.
              </p>

            </div>

          </div>

        </div>

      </section>


      {/* ================================================
          NEXT STEP
      ================================================= */}

      <section className="rounded-3xl border border-indigo-200 bg-indigo-50 p-6 lg:p-8">

        <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">

          <div>

            <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-indigo-600">
              NEXT WORKFLOW STEP
            </p>


            <h2 className="mt-1 text-xl font-bold text-slate-950">
              Continue to Analytics
            </h2>


            <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">
              Analytics will work with the processed
              dataset, not the original uploaded dataset.
            </p>

          </div>


          <button
            type="button"
            onClick={
              onAnalytics
            }
            disabled={
              !processedReady
            }
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-2xl bg-indigo-600 px-6 py-4 text-sm font-bold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
          >

            Continue to Analytics

            <ArrowRight
              size={18}
            />

          </button>

        </div>


        {!processedReady &&
          !loadingProcessed && (
            <p className="mt-4 text-xs font-medium text-amber-700">
              The processed dataset is not available yet.
            </p>
          )}

      </section>


      {/* FOOTER ACTIONS */}

      <div className="flex flex-wrap items-center gap-3">

        <button
          onClick={
            onBack
          }
          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-5 py-3 text-sm font-semibold text-slate-600 hover:bg-slate-50"
        >
          <ArrowLeft
            size={17}
          />

          Back to Dataset
        </button>


        {resultData?.processed_file && (
          <div className="rounded-xl bg-white px-4 py-3 text-xs text-slate-500 ring-1 ring-slate-200">

            <span className="font-semibold text-slate-700">
              Processed file:
            </span>{" "}

            {resultData.processed_file.split(
              /[\\/]/
            ).pop()}

          </div>
        )}

      </div>

    </div>
  );
}


// ======================================================
// RESULT CARD
// ======================================================

function ResultCard({
  title,
  value,
  detail,
}: {
  title: string;
  value: string | number;
  detail: string;
}) {
  return (
    <div className="rounded-2xl bg-slate-50 p-4">

      <p className="text-xs font-medium text-slate-400">
        {title}
      </p>


      <p className="mt-2 text-2xl font-bold text-slate-950">
        {typeof value ===
        "number"
          ? value.toLocaleString()
          : value}
      </p>


      <p className="mt-1 text-xs text-slate-400">
        {detail}
      </p>

    </div>
  );
}


// ======================================================
// REPORT CARD
// ======================================================

function ReportCard({
  title,
  value,
  description,
  warning = false,
}: {
  title: string;
  value: number;
  description: string;
  warning?: boolean;
}) {
  return (
    <div className="rounded-2xl border border-slate-200 p-5">

      <p className="text-xs font-medium text-slate-500">
        {title}
      </p>


      <p
        className={`mt-2 text-2xl font-bold ${
          warning
            ? "text-amber-600"
            : "text-slate-950"
        }`}
      >
        {formatNumber(
          value
        )}
      </p>


      <p className="mt-1 text-xs text-slate-400">
        {description}
      </p>

    </div>
  );
}


// ======================================================
// STATUS PANEL
// ======================================================

function StatusPanel({
  title,
  passed,
  description,
}: {
  title: string;
  passed: boolean;
  description: string;
}) {
  return (
    <div
      className={`rounded-2xl border p-5 ${
        passed
          ? "border-emerald-200 bg-emerald-50"
          : "border-amber-200 bg-amber-50"
      }`}
    >

      <div className="flex items-start gap-3">

        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white">

          {passed ? (
            <CheckCircle2
              size={18}
              className="text-emerald-600"
            />
          ) : (
            <AlertTriangle
              size={18}
              className="text-amber-600"
            />
          )}

        </div>


        <div>

          <p
            className={`text-sm font-bold ${
              passed
                ? "text-emerald-900"
                : "text-amber-900"
            }`}
          >
            {title}
          </p>


          <p
            className={`mt-1 text-xs leading-5 ${
              passed
                ? "text-emerald-700"
                : "text-amber-700"
            }`}
          >
            {description}
          </p>

        </div>

      </div>

    </div>
  );
}