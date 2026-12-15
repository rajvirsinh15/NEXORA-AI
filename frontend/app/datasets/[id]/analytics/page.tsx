"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import axios from "axios";
import WorkspaceShell from "@/components/WorkspaceShell";
import {
  ArrowLeft,
  RefreshCw,
  Database,
  CheckCircle2,
  AlertTriangle,
  BarChart3,
  Hash,
  Type,
  CalendarDays,
  Search,
  ChevronDown,
  ChevronUp,
  Info,
  Activity,
  FileSpreadsheet,
} from "lucide-react";

/* =========================================================
   TYPES
========================================================= */

type NumericStats = {
  mean?: number | null;
  median?: number | null;
  minimum?: number | null;
  maximum?: number | null;
  standard_deviation?: number | null;
  mode?: string | null;
};

type TopCategory = {
  value: string;
  count: number;
};

type ColumnAnalysis = {
  name: string;
  type: string;
  total_values: number;
  valid_values: number;
  missing_values: number;
  unique_values: number;
  statistics?: NumericStats;
  top_categories?: TopCategory[];
};

type AnalyticsResponse = {
  success: boolean;

  dataset: {
    source_key?: string;
    source_label?: string;
    id: number;
    name: string;
    original_filename: string;
    processed_filename?: string;
    source?: string;
    visualization_source?: string;
  };

  overview: {
    rows: number;
    columns: number;
    numeric_columns: number;
    categorical_columns: number;
    text_columns: number;
    identifier_columns: number;
    quality_score: number;
  };

  columns: ColumnAnalysis[];

  charts?: unknown[];

  capabilities?: {
    filtering?: boolean;
    grouping?: boolean;
    topN?: boolean;

    filter_options?: Record<string, string[]>;

    numeric_ranges?: Record<
      string,
      {
        min: number | null;
        max: number | null;
      }
    >;
  };
};

type FilterType =
  | "all"
  | "numeric"
  | "categorical"
  | "text"
  | "date"
  | "identifier";

/* =========================================================
   CONFIG
========================================================= */

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000/api";

/* =========================================================
   HELPERS
========================================================= */

function getToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem("token");
}

function formatNumber(value: unknown): string {
  if (value === null || value === undefined || value === "") {
    return "—";
  }

  const number = Number(value);

  if (!Number.isFinite(number)) {
    return String(value);
  }

  return new Intl.NumberFormat("en-IN", {
    maximumFractionDigits: 2,
  }).format(number);
}

function formatPercentage(value: number): string {
  if (!Number.isFinite(value)) return "0%";

  return `${Math.max(0, Math.min(100, value)).toFixed(1)}%`;
}

function humanType(type: string): string {
  const normalized = String(type || "").toLowerCase();

  if (normalized === "numeric" || normalized === "number") {
    return "Number";
  }

  if (
    normalized === "categorical" ||
    normalized === "category"
  ) {
    return "Category";
  }

  if (normalized === "text" || normalized === "string") {
    return "Text";
  }

  if (normalized === "date" || normalized === "datetime") {
    return "Date";
  }

  if (
    normalized === "identifier" ||
    normalized === "id"
  ) {
    return "Identifier";
  }

  return type || "Unknown";
}

function normalizedType(type: string): FilterType {
  const normalized = String(type || "").toLowerCase();

  if (normalized === "numeric" || normalized === "number") {
    return "numeric";
  }

  if (
    normalized === "categorical" ||
    normalized === "category"
  ) {
    return "categorical";
  }

  if (normalized === "text" || normalized === "string") {
    return "text";
  }

  if (normalized === "date" || normalized === "datetime") {
    return "date";
  }

  if (
    normalized === "identifier" ||
    normalized === "id"
  ) {
    return "identifier";
  }

  return "all";
}

function getColumnIcon(type: string) {
  const t = normalizedType(type);

  if (t === "numeric") return <Hash size={17} />;
  if (t === "categorical") return <BarChart3 size={17} />;
  if (t === "date") return <CalendarDays size={17} />;
  if (t === "identifier") return <Database size={17} />;

  return <Type size={17} />;
}

function getTypeClass(type: string): string {
  const t = normalizedType(type);

  if (t === "numeric") return "type-number";
  if (t === "categorical") return "type-category";
  if (t === "date") return "type-date";
  if (t === "identifier") return "type-id";

  return "type-text";
}

/* =========================================================
   PAGE
========================================================= */

export default function AnalyticsPage() {
  const params = useParams();
  const router = useRouter();

  const rawId = params?.id;
  const id = Array.isArray(rawId) ? rawId[0] : rawId;
  const numericDatasetId = id ? Number(id) : undefined;

  function handleBackToDataset() {
    if (id) router.push(`/datasets/${id}`);
  }


  const [analytics, setAnalytics] =
    useState<AnalyticsResponse | null>(null);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const [filterType, setFilterType] =
    useState<FilterType>("all");

  const [search, setSearch] = useState("");

  const [expandedColumns, setExpandedColumns] =
    useState<Record<string, boolean>>({});

  /* =======================================================
     LOAD ANALYTICS
  ======================================================= */

  async function loadAnalytics(refresh = false) {
    if (!id) return;

    try {
      if (refresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }

      setError("");

      const token = getToken();

      if (!token) {
        router.replace("/login");
        return;
      }

      const response = await axios.get(
        `${API}/analytics/${id}`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      if (!response.data?.success) {
        throw new Error(
          response.data?.message ||
            "Analytics could not be loaded."
        );
      }

      setAnalytics(response.data);
    } catch (err: any) {
      console.error("Analytics load error:", err);

      const status = err?.response?.status;
      const message =
        err?.response?.data?.message ||
        err?.message ||
        "Unable to load analytics.";

      if (
        status === 400 &&
        message.toLowerCase().includes("processed dataset")
      ) {
        router.replace(`/datasets/${id}/preprocessing`);
        return;
      }

      setError(message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }

  useEffect(() => {
    if (id) {
      loadAnalytics();
    }
  }, [id]);

  /* =======================================================
     DERIVED DATA
  ======================================================= */

  const columns = analytics?.columns || [];

  const numericColumns = useMemo(
    () =>
      columns.filter(
        (column) =>
          normalizedType(column.type) === "numeric"
      ),
    [columns]
  );

  const categoricalColumns = useMemo(
    () =>
      columns.filter(
        (column) =>
          normalizedType(column.type) === "categorical"
      ),
    [columns]
  );

  const textColumns = useMemo(
    () =>
      columns.filter(
        (column) =>
          normalizedType(column.type) === "text"
      ),
    [columns]
  );

  const dateColumns = useMemo(
    () =>
      columns.filter(
        (column) =>
          normalizedType(column.type) === "date"
      ),
    [columns]
  );

  const identifierColumns = useMemo(
    () =>
      columns.filter(
        (column) =>
          normalizedType(column.type) === "identifier"
      ),
    [columns]
  );

  const totalMissing = useMemo(
    () =>
      columns.reduce(
        (sum, column) =>
          sum + Number(column.missing_values || 0),
        0
      ),
    [columns]
  );

  const totalValues = useMemo(
    () =>
      columns.reduce(
        (sum, column) =>
          sum + Number(column.total_values || 0),
        0
      ),
    [columns]
  );

  const missingPercentage =
    totalValues > 0
      ? (totalMissing / totalValues) * 100
      : 0;

  const filteredColumns = useMemo(() => {
    const query = search.trim().toLowerCase();

    return columns.filter((column) => {
      const matchesType =
        filterType === "all" ||
        normalizedType(column.type) === filterType;

      const matchesSearch =
        !query ||
        column.name.toLowerCase().includes(query);

      return matchesType && matchesSearch;
    });
  }, [columns, filterType, search]);

  /* =======================================================
     COLUMN TOGGLE
  ======================================================= */

  function toggleColumn(name: string) {
    setExpandedColumns((previous) => ({
      ...previous,
      [name]: !previous[name],
    }));
  }

  const shellActions = (
    <>
      <button
        type="button"
        className="nav-action-button"
        onClick={handleBackToDataset}
      >
        <ArrowLeft size={16} />
        <span>Back to Dataset</span>
      </button>
      <button
        type="button"
        className="refresh-button"
        onClick={() => loadAnalytics(true)}
        disabled={refreshing}
      >
        <RefreshCw size={17} className={refreshing ? "spin" : ""} />
        {refreshing ? "Refreshing..." : "Refresh"}
      </button>
    </>
  );

  /* =======================================================
     LOADING
  ======================================================= */

  if (loading) {
    return (
      <WorkspaceShell
        title="Analyze your dataset"
        eyebrow="DATA ANALYTICS"
        description="Statistics, patterns and data-quality insights"
        datasetId={numericDatasetId}
      >
        <div className="analytics-page">
        <div className="loading-wrapper">
          <div className="loading-spinner">
            <RefreshCw size={24} />
          </div>

          <h2>Analyzing your data...</h2>

          <p>
            Nexora AI is calculating statistics, patterns,
            relationships and data-quality insights.
          </p>
        </div>

        <AnalyticsStyles />
        </div>
      </WorkspaceShell>
    );
  }

  /* =======================================================
     ERROR
  ======================================================= */

  if (error) {
    return (
      <WorkspaceShell
        title="Analytics unavailable"
        eyebrow="DATA ANALYTICS"
        description="We could not load this dataset's analytics."
        datasetId={numericDatasetId}
      >
        <div className="analytics-page">
        <div className="error-wrapper">
          <div className="error-icon">
            <AlertTriangle size={28} />
          </div>

          <h2>Could not load analytics</h2>

          <p>{error}</p>

          <div className="error-actions">
            <button
              className="primary-button"
              onClick={() => loadAnalytics()}
            >
              <RefreshCw size={17} />
              Try again
            </button>

            <button
              className="secondary-button"
              onClick={() => router.back()}
            >
              <ArrowLeft size={17} />
              Go back
            </button>
          </div>
        </div>

        <AnalyticsStyles />
        </div>
      </WorkspaceShell>
    );
  }

  if (!analytics) {
    return null;
  }

  /* =======================================================
     DATA
  ======================================================= */

  const quality = Number(
    analytics.overview?.quality_score || 0
  );

  const qualityLabel =
    quality >= 90
      ? "Excellent"
      : quality >= 75
      ? "Good"
      : quality >= 50
      ? "Needs attention"
      : "Poor";

  const qualityDescription =
    quality >= 90
      ? "Your dataset is in very good shape."
      : quality >= 75
      ? "Most of your data looks healthy."
      : quality >= 50
      ? "Some cleaning may be useful before modeling."
      : "This dataset needs significant preparation.";

  return (
    <WorkspaceShell
      title="Analyze your dataset"
      eyebrow="DATA ANALYTICS"
      description="Statistics, patterns, relationships and data-quality insights"
      datasetId={numericDatasetId}
      actions={shellActions}
    >
    <div className="analytics-page">

      {/* =================================================
          DATASET BANNER
      ================================================= */}

      <section className="dataset-banner">
        <div className="dataset-icon">
          <FileSpreadsheet size={25} />
        </div>

        <div className="dataset-info">
          <span className="dataset-label">
            DATASET
          </span>

          <h2>
            {analytics.dataset?.name ||
              analytics.dataset?.original_filename ||
              "Dataset"}
          </h2>

          <p>
            {analytics.dataset?.original_filename ||
              "Uploaded dataset"}
          </p>
        </div>

        <div className="dataset-status">
          <CheckCircle2 size={17} />
          {analytics.dataset?.source_label || "Analytics complete"}
        </div>
      </section>

      {/* =================================================
          OVERVIEW CARDS
      ================================================= */}

      <section className="section">
        <div className="section-heading">
          <div>
            <span className="section-kicker">
              AT A GLANCE
            </span>

            <h2>What is in your data?</h2>

            <p>
              A quick summary before you start analysis.
            </p>
          </div>
        </div>

        <div className="overview-grid">
          <MetricCard
            label="Rows"
            value={formatNumber(
              analytics.overview.rows
            )}
            description="Records in your dataset"
            icon={<Database size={20} />}
            className="metric-purple"
          />

          <MetricCard
            label="Columns"
            value={formatNumber(
              analytics.overview.columns
            )}
            description="Fields available for analysis"
            icon={<BarChart3 size={20} />}
            className="metric-orange"
          />

          <MetricCard
            label="Numeric"
            value={formatNumber(
              analytics.overview.numeric_columns
            )}
            description="Columns containing numbers"
            icon={<Hash size={20} />}
            className="metric-green"
          />

          <MetricCard
            label="Categories"
            value={formatNumber(
              analytics.overview.categorical_columns
            )}
            description="Columns containing groups"
            icon={<Activity size={20} />}
            className="metric-red"
          />
        </div>
      </section>

      {/* =================================================
          QUALITY
      ================================================= */}

      <section className="quality-layout">
        <div className="quality-card">
          <div className="quality-top">
            <div>
              <span className="section-kicker">
                DATA QUALITY
              </span>

              <h2>How healthy is your dataset?</h2>

              <p>
                Nexora checks missing values and basic
                data structure before analysis.
              </p>
            </div>

            <div className="quality-score">
              <strong>
                {Math.round(quality)}
              </strong>

              <span>/100</span>
            </div>
          </div>

          <div className="quality-progress">
            <div
              className="quality-progress-fill"
              style={{
                width: `${Math.max(
                  0,
                  Math.min(100, quality)
                )}%`,
              }}
            />
          </div>

          <div className="quality-footer">
            <div>
              <strong>{qualityLabel}</strong>
              <span>{qualityDescription}</span>
            </div>

            <div className="quality-check">
              {quality >= 75 ? (
                <CheckCircle2 size={18} />
              ) : (
                <AlertTriangle size={18} />
              )}
            </div>
          </div>
        </div>

        <div className="quality-stats">
          <QualityStat
            label="Missing values"
            value={formatNumber(totalMissing)}
            detail={formatPercentage(
              missingPercentage
            )}
            warning={totalMissing > 0}
          />

          <QualityStat
            label="Numeric fields"
            value={formatNumber(
              analytics.overview.numeric_columns
            )}
            detail="For calculations"
          />

          <QualityStat
            label="Category fields"
            value={formatNumber(
              analytics.overview.categorical_columns
            )}
            detail="For grouping"
          />

          <QualityStat
            label="Text fields"
            value={formatNumber(
              analytics.overview.text_columns
            )}
            detail="Free-form information"
          />
        </div>
      </section>

      {/* =================================================
          COLUMN TYPES
      ================================================= */}

      <section className="section">
        <div className="section-heading">
          <div>
            <span className="section-kicker">
              DATA STRUCTURE
            </span>

            <h2>What kind of information do you have?</h2>

            <p>
              Each column type tells Nexora which
              analysis makes sense.
            </p>
          </div>
        </div>

        <div className="type-grid">
          <TypeSummary
            title="Numbers"
            count={numericColumns.length}
            description="Salary, age, revenue, quantity..."
            icon={<Hash size={21} />}
            className="type-number-card"
          />

          <TypeSummary
            title="Categories"
            count={categoricalColumns.length}
            description="City, department, status..."
            icon={<BarChart3 size={21} />}
            className="type-category-card"
          />

          <TypeSummary
            title="Text"
            count={textColumns.length}
            description="Descriptions and free-form text"
            icon={<Type size={21} />}
            className="type-text-card"
          />

          <TypeSummary
            title="Dates"
            count={dateColumns.length}
            description="Dates and time information"
            icon={<CalendarDays size={21} />}
            className="type-date-card"
          />
        </div>
      </section>

      {/* =================================================
          NUMERIC ANALYSIS
      ================================================= */}

      {numericColumns.length > 0 && (
        <section className="section">
          <div className="section-heading">
            <div>
              <span className="section-kicker">
                NUMERIC ANALYSIS
              </span>

              <h2>Your numbers at a glance</h2>

              <p>
                These statistics help you understand
                the range and typical value of each
                numeric field.
              </p>
            </div>
          </div>

          <div className="numeric-grid">
            {numericColumns.map((column) => {
              const stats = column.statistics || {};

              return (
                <div
                  className="numeric-card"
                  key={column.name}
                >
                  <div className="numeric-card-header">
                    <div className="column-icon number-icon">
                      <Hash size={17} />
                    </div>

                    <div>
                      <h3>{column.name}</h3>

                      <span>
                        {formatNumber(
                          column.valid_values
                        )}{" "}
                        valid values
                      </span>
                    </div>
                  </div>

                  <div className="stat-row">
                    <StatBox
                      label="Average"
                      value={formatNumber(
                        stats.mean
                      )}
                    />

                    <StatBox
                      label="Median"
                      value={formatNumber(
                        stats.median
                      )}
                    />
                  </div>

                  <div className="range-row">
                    <div>
                      <span>Minimum</span>
                      <strong>
                        {formatNumber(
                          stats.minimum
                        )}
                      </strong>
                    </div>

                    <div className="range-line">
                      <span />
                    </div>

                    <div className="range-right">
                      <span>Maximum</span>
                      <strong>
                        {formatNumber(
                          stats.maximum
                        )}
                      </strong>
                    </div>
                  </div>

                  {stats.standard_deviation !==
                    undefined && (
                    <div className="small-stat">
                      <span>
                        Standard deviation
                      </span>

                      <strong>
                        {formatNumber(
                          stats.standard_deviation
                        )}
                      </strong>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* =================================================
          CATEGORICAL ANALYSIS
      ================================================= */}

      {categoricalColumns.length > 0 && (
        <section className="section">
          <div className="section-heading">
            <div>
              <span className="section-kicker">
                CATEGORY ANALYSIS
              </span>

              <h2>How are your categories distributed?</h2>

              <p>
                See the most common values in each
                categorical column.
              </p>
            </div>
          </div>

          <div className="category-grid">
            {categoricalColumns.map((column) => (
              <CategoryCard
                key={column.name}
                column={column}
              />
            ))}
          </div>
        </section>
      )}

      {/* =================================================
          ALL COLUMNS
      ================================================= */}

      <section className="section">
        <div className="section-heading row-heading">
          <div>
            <span className="section-kicker">
              COLUMN EXPLORER
            </span>

            <h2>Explore every column</h2>

            <p>
              Click a column to see more information
              about it.
            </p>
          </div>

          <div className="column-count">
            {filteredColumns.length} of{" "}
            {columns.length} columns
          </div>
        </div>

        {/* Filters */}

        <div className="explorer-toolbar">
          <div className="search-box">
            <Search size={17} />

            <input
              value={search}
              onChange={(event) =>
                setSearch(event.target.value)
              }
              placeholder="Search columns..."
            />
          </div>

          <div className="filter-buttons">
            <FilterButton
              active={filterType === "all"}
              onClick={() => setFilterType("all")}
            >
              All
            </FilterButton>

            <FilterButton
              active={filterType === "numeric"}
              onClick={() =>
                setFilterType("numeric")
              }
            >
              Numbers
            </FilterButton>

            <FilterButton
              active={filterType === "categorical"}
              onClick={() =>
                setFilterType("categorical")
              }
            >
              Categories
            </FilterButton>

            <FilterButton
              active={filterType === "text"}
              onClick={() =>
                setFilterType("text")
              }
            >
              Text
            </FilterButton>

            <FilterButton
              active={filterType === "date"}
              onClick={() =>
                setFilterType("date")
              }
            >
              Dates
            </FilterButton>
          </div>
        </div>

        <div className="column-list">
          {filteredColumns.length === 0 ? (
            <div className="empty-columns">
              <Search size={24} />
              <strong>No columns found</strong>
              <span>
                Try another search or filter.
              </span>
            </div>
          ) : (
            filteredColumns.map((column) => {
              const expanded =
                !!expandedColumns[column.name];

              const missing =
                Number(
                  column.missing_values || 0
                );

              const total =
                Number(
                  column.total_values || 0
                );

              const missingRate =
                total > 0
                  ? (missing / total) * 100
                  : 0;

              return (
                <div
                  className="column-item"
                  key={column.name}
                >
                  <button
                    className="column-main"
                    onClick={() =>
                      toggleColumn(column.name)
                    }
                  >
                    <div
                      className={`column-icon ${getTypeClass(
                        column.type
                      )}`}
                    >
                      {getColumnIcon(
                        column.type
                      )}
                    </div>

                    <div className="column-main-info">
                      <div className="column-title-line">
                        <strong>
                          {column.name}
                        </strong>

                        <span
                          className={`type-badge ${getTypeClass(
                            column.type
                          )}`}
                        >
                          {humanType(
                            column.type
                          )}
                        </span>
                      </div>

                      <span>
                        {formatNumber(
                          column.unique_values
                        )}{" "}
                        unique values
                      </span>
                    </div>

                    <div className="column-health">
                      {missing > 0 ? (
                        <>
                          <AlertTriangle
                            size={16}
                          />

                          <span>
                            {formatPercentage(
                              missingRate
                            )}{" "}
                            missing
                          </span>
                        </>
                      ) : (
                        <>
                          <CheckCircle2
                            size={16}
                          />

                          <span>
                            No missing values
                          </span>
                        </>
                      )}
                    </div>

                    <div className="expand-icon">
                      {expanded ? (
                        <ChevronUp size={19} />
                      ) : (
                        <ChevronDown size={19} />
                      )}
                    </div>
                  </button>

                  {expanded && (
                    <div className="column-details">
                      <div className="detail-grid">
                        <DetailItem
                          label="Total values"
                          value={formatNumber(
                            column.total_values
                          )}
                        />

                        <DetailItem
                          label="Valid values"
                          value={formatNumber(
                            column.valid_values
                          )}
                        />

                        <DetailItem
                          label="Missing values"
                          value={formatNumber(
                            column.missing_values
                          )}
                        />

                        <DetailItem
                          label="Unique values"
                          value={formatNumber(
                            column.unique_values
                          )}
                        />
                      </div>

                      {normalizedType(
                        column.type
                      ) === "numeric" &&
                        column.statistics && (
                          <div className="detail-explanation">
                            <Info size={17} />

                            <span>
                              This is a numeric
                              column, so Nexora
                              can use it for
                              averages, totals,
                              distributions,
                              correlations and
                              machine-learning
                              features.
                            </span>
                          </div>
                        )}

                      {normalizedType(
                        column.type
                      ) === "categorical" && (
                        <div className="detail-explanation">
                          <Info size={17} />

                          <span>
                            This is a categorical
                            column, so Nexora can
                            group your data by
                            these values for
                            comparisons and
                            distributions.
                          </span>
                        </div>
                      )}

                      {normalizedType(
                        column.type
                      ) === "date" && (
                        <div className="detail-explanation">
                          <Info size={17} />

                          <span>
                            This is a date column.
                            It can be used for
                            time trends, periods,
                            forecasting and
                            time-based analysis.
                          </span>
                        </div>
                      )}

                      {normalizedType(
                        column.type
                      ) === "text" && (
                        <div className="detail-explanation">
                          <Info size={17} />

                          <span>
                            This is text data.
                            Nexora can use it for
                            text exploration and
                            preparation, but it
                            is not automatically
                            treated as a numeric
                            measurement.
                          </span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </section>

      {/* =================================================
          NEXT STEP
      ================================================= */}

      <section className="next-step-card">
        <div className="next-step-icon">
          <Activity size={24} />
        </div>

        <div>
          <span className="section-kicker">
            NEXT STEP
          </span>

          <h2>Analytics complete</h2>

          <p>
            Your selected dataset has been analyzed.
            Continue to Visualization to explore charts,
            relationships and visual patterns in your data.
          </p>
        </div>

        <button
          className="next-step-button"
          onClick={() =>
            router.push(
              `/datasets/${id}/visualization`
            )
          }
        >
          Open Visualization
          <BarChart3 size={17} />
        </button>
      </section>

      <AnalyticsStyles />
    </div>
    </WorkspaceShell>
  );
}

/* =========================================================
   METRIC CARD
========================================================= */

function MetricCard({
  label,
  value,
  description,
  icon,
  className,
}: {
  label: string;
  value: string;
  description: string;
  icon: React.ReactNode;
  className: string;
}) {
  return (
    <div className={`metric-card ${className}`}>
      <div className="metric-icon">
        {icon}
      </div>

      <div className="metric-content">
        <span>{label}</span>

        <strong>{value}</strong>

        <p>{description}</p>
      </div>
    </div>
  );
}

/* =========================================================
   QUALITY STAT
========================================================= */

function QualityStat({
  label,
  value,
  detail,
  warning,
}: {
  label: string;
  value: string;
  detail: string;
  warning?: boolean;
}) {
  return (
    <div className="quality-stat">
      <span>{label}</span>

      <strong>{value}</strong>

      <small className={warning ? "warning-text" : ""}>
        {detail}
      </small>
    </div>
  );
}

/* =========================================================
   TYPE SUMMARY
========================================================= */

function TypeSummary({
  title,
  count,
  description,
  icon,
  className,
}: {
  title: string;
  count: number;
  description: string;
  icon: React.ReactNode;
  className: string;
}) {
  return (
    <div className={`type-summary ${className}`}>
      <div className="type-summary-icon">
        {icon}
      </div>

      <div>
        <strong>{count}</strong>

        <h3>{title}</h3>

        <p>{description}</p>
      </div>
    </div>
  );
}

/* =========================================================
   NUMERIC STAT BOX
========================================================= */

function StatBox({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
    <div className="stat-box">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

/* =========================================================
   CATEGORY CARD
========================================================= */

function CategoryCard({
  column,
}: {
  column: ColumnAnalysis;
}) {
  const categories =
    column.top_categories || [];

  const maxCount = Math.max(
    ...categories.map(
      (item) => Number(item.count || 0)
    ),
    1
  );

  return (
    <div className="category-card">
      <div className="category-header">
        <div className="column-icon category-icon">
          <BarChart3 size={17} />
        </div>

        <div>
          <h3>{column.name}</h3>

          <p>
            {formatNumber(
              column.unique_values
            )}{" "}
            unique values
          </p>
        </div>
      </div>

      {categories.length === 0 ? (
        <div className="no-category-data">
          No category distribution available.
        </div>
      ) : (
        <div className="category-list">
          {categories
            .slice(0, 8)
            .map((item) => {
              const count = Number(
                item.count || 0
              );

              const percentage =
                column.total_values > 0
                  ? (count /
                      column.total_values) *
                    100
                  : 0;

              return (
                <div
                  className="category-row"
                  key={`${column.name}-${item.value}`}
                >
                  <div className="category-row-top">
                    <span>
                      {String(item.value)}
                    </span>

                    <strong>
                      {formatNumber(count)}
                    </strong>
                  </div>

                  <div className="category-track">
                    <div
                      className="category-fill"
                      style={{
                        width: `${(count /
                          maxCount) *
                          100}%`,
                      }}
                    />
                  </div>

                  <span className="category-percent">
                    {formatPercentage(
                      percentage
                    )}{" "}
                    of records
                  </span>
                </div>
              );
            })}
        </div>
      )}
    </div>
  );
}

/* =========================================================
   FILTER BUTTON
========================================================= */

function FilterButton({
  active,
  children,
  onClick,
}: {
  active: boolean;
  children: React.ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      className={`filter-button ${
        active ? "active" : ""
      }`}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

/* =========================================================
   DETAIL ITEM
========================================================= */

function DetailItem({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
    <div className="detail-item">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

/* =========================================================
   STYLES
========================================================= */

function AnalyticsStyles() {
  return (
    <style jsx global>{`
      * {
        box-sizing: border-box;
      }

      .analytics-page {
        min-height: 100vh;
        background:
          radial-gradient(
            circle at 10% 0%,
            rgba(124, 58, 237, 0.07),
            transparent 28%
          ),
          var(--studio-bg,#f7f8fc);
        color: var(--studio-ink,#101828);
        padding: 0 0 60px;
        font-family:
          Inter,
          ui-sans-serif,
          system-ui,
          -apple-system,
          BlinkMacSystemFont,
          "Segoe UI",
          sans-serif;
      }

      .analytics-header {
        max-width: 1420px;
        margin: 0 auto;
        padding: 34px 0 28px;
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 30px;
        border-bottom: 1px solid var(--studio-line,#e7eaf1);
      }

      .header-left {
        display: flex;
        align-items: flex-start;
        gap: 17px;
      }

      .back-button {
        width: 42px;
        height: 42px;
        border-radius: 12px;
        border: 1px solid var(--studio-line,#e3e6ee);
        background: var(--studio-card,#ffffff);
        display: grid;
        place-items: center;
        cursor: pointer;
        color: var(--studio-ink,#344054);
        transition: 0.2s ease;
        flex-shrink: 0;
      }

      .back-button:hover {
        transform: translateY(-1px);
        border-color: #c7cbd8;
      }

      .eyebrow,
      .section-kicker {
        color: var(--studio-link,#7c3aed);
        font-size: 11px;
        font-weight: 800;
        letter-spacing: 1.7px;
        text-transform: uppercase;
      }

      .analytics-header h1 {
        margin: 5px 0 7px;
        font-size: 32px;
        line-height: 1.15;
        letter-spacing: -0.8px;
      }

      .header-description {
        margin: 0;
        color: var(--studio-faint,#667085);
        font-size: 14px;
      }

      .analytics-actions {
        display: flex;
        align-items: center;
        justify-content: flex-end;
        gap: 9px;
        flex-wrap: wrap;
      }

      .nav-action-button,
      .logout-button {
        min-height: 42px;
        padding: 0 14px;
        border-radius: 11px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 8px;
        font-size: 13px;
        font-weight: 750;
        cursor: pointer;
        transition: 0.2s ease;
        white-space: nowrap;
      }

      .nav-action-button {
        background: var(--studio-card,#ffffff);
        border: 1px solid var(--studio-line,#dfe3ec);
        color: var(--studio-ink,#344054);
      }

      .nav-action-button:hover {
        border-color: #bfc5d3;
        transform: translateY(-1px);
      }

      .logout-button {
        border: 1px solid #fecaca;
        background: var(--studio-bg,#fff7f7);
        color: #b42318;
      }

      .logout-button:hover {
        background: var(--studio-bg,#fef2f2);
        border-color: #fca5a5;
        transform: translateY(-1px);
      }

      .refresh-button,
      .primary-button,
      .secondary-button {
        border: 0;
        border-radius: 11px;
        min-height: 42px;
        padding: 0 16px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 8px;
        font-weight: 700;
        cursor: pointer;
      }

      .refresh-button {
        background: var(--studio-card,#ffffff);
        border: 1px solid var(--studio-line,#dfe3ec);
        color: var(--studio-ink,#344054);
      }

      .refresh-button:hover {
        border-color: #bfc5d3;
      }

      .refresh-button:disabled {
        opacity: 0.65;
        cursor: default;
      }

      .spin {
        animation: spin 0.9s linear infinite;
      }

      @keyframes spin {
        from {
          transform: rotate(0deg);
        }

        to {
          transform: rotate(360deg);
        }
      }

      .dataset-banner {
        max-width: 1420px;
        margin: 26px auto 0;
        background: var(--studio-card,#ffffff);
        border: 1px solid var(--studio-line,#e2e6ee);
        border-radius: 17px;
        padding: 20px 22px;
        display: flex;
        align-items: center;
        gap: 16px;
        box-shadow: 0 4px 18px rgba(16, 24, 40, 0.035);
      }

      .dataset-icon {
        width: 48px;
        height: 48px;
        border-radius: 14px;
        display: grid;
        place-items: center;
        background: var(--studio-bg,#f0eaff);
        color: var(--studio-link,#7c3aed);
        flex-shrink: 0;
      }

      .dataset-info {
        min-width: 0;
        flex: 1;
      }

      .dataset-label {
        font-size: 10px;
        font-weight: 800;
        letter-spacing: 1.3px;
        color: #98a2b3;
      }

      .dataset-info h2 {
        margin: 3px 0 2px;
        font-size: 17px;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }

      .dataset-info p {
        margin: 0;
        color: var(--studio-faint,#667085);
        font-size: 12px;
      }

      .dataset-status {
        display: flex;
        align-items: center;
        gap: 7px;
        color: var(--studio-ink,#027a48);
        background: var(--studio-bg,#ecfdf3);
        border: 1px solid #abefc6;
        border-radius: 999px;
        padding: 8px 12px;
        font-size: 12px;
        font-weight: 700;
        white-space: nowrap;
      }

      .section {
        max-width: 1420px;
        margin: 42px auto 0;
      }

      .section-heading {
        margin-bottom: 18px;
      }

      .section-heading h2 {
        margin: 5px 0 4px;
        font-size: 21px;
        letter-spacing: -0.35px;
      }

      .section-heading p {
        margin: 0;
        color: var(--studio-faint,#667085);
        font-size: 13px;
      }

      .overview-grid {
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        gap: 15px;
      }

      .metric-card {
        background: var(--studio-card,#ffffff);
        border: 1px solid var(--studio-line,#e3e7ef);
        border-radius: 16px;
        padding: 20px;
        min-height: 142px;
        display: flex;
        gap: 15px;
        position: relative;
        overflow: hidden;
      }

      .metric-card::after {
        content: "";
        position: absolute;
        width: 100px;
        height: 100px;
        border-radius: 50%;
        right: -50px;
        bottom: -50px;
        opacity: 0.08;
      }

      .metric-icon {
        width: 43px;
        height: 43px;
        border-radius: 12px;
        display: grid;
        place-items: center;
        flex-shrink: 0;
      }

      .metric-content {
        min-width: 0;
      }

      .metric-content > span {
        display: block;
        color: var(--studio-faint,#667085);
        font-size: 12px;
        font-weight: 700;
      }

      .metric-content strong {
        display: block;
        margin-top: 4px;
        font-size: 29px;
        letter-spacing: -0.8px;
      }

      .metric-content p {
        margin: 5px 0 0;
        color: #98a2b3;
        font-size: 11px;
        line-height: 1.45;
      }

      .metric-purple .metric-icon {
        background: var(--studio-bg,#f0eaff);
        color: var(--studio-link,#7c3aed);
      }

      .metric-purple::after {
        background: #7c3aed;
      }

      .metric-orange .metric-icon {
        background: var(--studio-bg,#fff2e6);
        color: #ea580c;
      }

      .metric-orange::after {
        background: #ea580c;
      }

      .metric-green .metric-icon {
        background: var(--studio-bg,#e9f9f1);
        color: var(--studio-ink,#079455);
      }

      .metric-green::after {
        background: #079455;
      }

      .metric-red .metric-icon {
        background: var(--studio-bg,#ffebef);
        color: #e11d48;
      }

      .metric-red::after {
        background: #e11d48;
      }

      .quality-layout {
        max-width: 1420px;
        margin: 20px auto 0;
        display: grid;
        grid-template-columns: minmax(0, 1.55fr) minmax(340px, 1fr);
        gap: 16px;
      }

      .quality-card,
      .quality-stats {
        background: var(--studio-card,#ffffff);
        border: 1px solid var(--studio-line,#e3e7ef);
        border-radius: 17px;
        box-shadow: 0 4px 18px rgba(16, 24, 40, 0.035);
      }

      .quality-card {
        padding: 24px;
      }

      .quality-top {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 20px;
      }

      .quality-top h2 {
        margin: 5px 0 5px;
        font-size: 19px;
      }

      .quality-top p {
        margin: 0;
        color: var(--studio-faint,#667085);
        font-size: 12px;
        max-width: 580px;
        line-height: 1.5;
      }

      .quality-score {
        min-width: 92px;
        height: 92px;
        border-radius: 50%;
        border: 9px solid #eee9ff;
        display: flex;
        align-items: baseline;
        justify-content: center;
        padding-top: 25px;
        color: var(--studio-link,#7c3aed);
        background: var(--studio-card,#ffffff);
      }

      .quality-score strong {
        font-size: 25px;
        letter-spacing: -1px;
      }

      .quality-score span {
        font-size: 11px;
        color: #98a2b3;
        margin-left: 2px;
      }

      .quality-progress {
        height: 10px;
        background: var(--studio-bg,#edf0f5);
        border-radius: 999px;
        margin-top: 28px;
        overflow: hidden;
      }

      .quality-progress-fill {
        height: 100%;
        background: #7c3aed;
        border-radius: inherit;
        transition: width 0.5s ease;
      }

      .quality-footer {
        display: flex;
        align-items: center;
        justify-content: space-between;
        margin-top: 16px;
      }

      .quality-footer > div:first-child {
        display: flex;
        flex-direction: column;
        gap: 3px;
      }

      .quality-footer strong {
        font-size: 13px;
      }

      .quality-footer span {
        color: var(--studio-faint,#667085);
        font-size: 11px;
      }

      .quality-check {
        color: var(--studio-ink,#079455);
      }

      .quality-stats {
        display: grid;
        grid-template-columns: 1fr 1fr;
        overflow: hidden;
      }

      .quality-stat {
        padding: 20px;
        border-bottom: 1px solid var(--studio-line,#edf0f5);
        border-right: 1px solid var(--studio-line,#edf0f5);
      }

      .quality-stat:nth-child(2n) {
        border-right: 0;
      }

      .quality-stat:nth-child(3),
      .quality-stat:nth-child(4) {
        border-bottom: 0;
      }

      .quality-stat span {
        display: block;
        color: var(--studio-faint,#667085);
        font-size: 11px;
        font-weight: 700;
      }

      .quality-stat strong {
        display: block;
        margin-top: 6px;
        font-size: 21px;
      }

      .quality-stat small {
        display: block;
        margin-top: 3px;
        color: #98a2b3;
        font-size: 10px;
      }

      .warning-text {
        color: #d97706 !important;
      }

      .type-grid {
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        gap: 15px;
      }

      .type-summary {
        background: var(--studio-card,#ffffff);
        border: 1px solid var(--studio-line,#e3e7ef);
        border-radius: 15px;
        padding: 19px;
        display: flex;
        gap: 13px;
      }

      .type-summary-icon {
        width: 42px;
        height: 42px;
        border-radius: 11px;
        display: grid;
        place-items: center;
        flex-shrink: 0;
      }

      .type-summary strong {
        display: block;
        font-size: 22px;
      }

      .type-summary h3 {
        display: inline;
        margin: 0;
        font-size: 14px;
      }

      .type-summary p {
        margin: 4px 0 0;
        color: var(--studio-faint,#667085);
        font-size: 10px;
        line-height: 1.4;
      }

      .type-number-card .type-summary-icon {
        background: var(--studio-bg,#e9f9f1);
        color: var(--studio-ink,#079455);
      }

      .type-category-card .type-summary-icon {
        background: var(--studio-bg,#f0eaff);
        color: var(--studio-link,#7c3aed);
      }

      .type-text-card .type-summary-icon {
        background: var(--studio-bg,#fff2e6);
        color: #ea580c;
      }

      .type-date-card .type-summary-icon {
        background: var(--studio-bg,#ffebef);
        color: #e11d48;
      }

      .numeric-grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 16px;
      }

      .numeric-card {
        background: var(--studio-card,#ffffff);
        border: 1px solid var(--studio-line,#e3e7ef);
        border-radius: 17px;
        padding: 21px;
        box-shadow: 0 4px 18px rgba(16, 24, 40, 0.025);
      }

      .numeric-card-header,
      .category-header {
        display: flex;
        align-items: center;
        gap: 11px;
      }

      .column-icon {
        width: 38px;
        height: 38px;
        border-radius: 10px;
        display: grid;
        place-items: center;
        flex-shrink: 0;
      }

      .number-icon {
        background: var(--studio-bg,#e9f9f1);
        color: var(--studio-ink,#079455);
      }

      .category-icon {
        background: var(--studio-bg,#f0eaff);
        color: var(--studio-link,#7c3aed);
      }

      .numeric-card-header h3,
      .category-header h3 {
        margin: 0;
        font-size: 14px;
      }

      .numeric-card-header span,
      .category-header p {
        margin: 3px 0 0;
        color: #98a2b3;
        font-size: 10px;
      }

      .stat-row {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 10px;
        margin-top: 19px;
      }

      .stat-box {
        padding: 13px;
        background: var(--studio-bg,#f8f9fc);
        border-radius: 11px;
      }

      .stat-box span {
        display: block;
        color: var(--studio-faint,#667085);
        font-size: 10px;
      }

      .stat-box strong {
        display: block;
        margin-top: 4px;
        font-size: 16px;
      }

      .range-row {
        display: grid;
        grid-template-columns: auto 1fr auto;
        gap: 14px;
        align-items: center;
        margin-top: 17px;
      }

      .range-row > div:not(.range-line) {
        display: flex;
        flex-direction: column;
        gap: 3px;
      }

      .range-row span {
        color: #98a2b3;
        font-size: 9px;
      }

      .range-row strong {
        font-size: 12px;
      }

      .range-right {
        text-align: right;
      }

      .range-line {
        height: 4px;
        background: var(--studio-bg,#e7e9ef);
        border-radius: 999px;
        position: relative;
      }

      .range-line span {
        position: absolute;
        left: 0;
        top: 0;
        width: 100%;
        height: 100%;
        border-radius: inherit;
        background: #079455;
      }

      .small-stat {
        display: flex;
        justify-content: space-between;
        border-top: 1px solid var(--studio-line,#edf0f5);
        margin-top: 16px;
        padding-top: 12px;
        color: var(--studio-faint,#667085);
        font-size: 10px;
      }

      .small-stat strong {
        color: var(--studio-ink,#344054);
        font-size: 11px;
      }

      .category-grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 16px;
      }

      .category-card {
        background: var(--studio-card,#ffffff);
        border: 1px solid var(--studio-line,#e3e7ef);
        border-radius: 17px;
        padding: 21px;
        box-shadow: 0 4px 18px rgba(16, 24, 40, 0.025);
      }

      .category-list {
        margin-top: 20px;
      }

      .category-row {
        margin-bottom: 14px;
      }

      .category-row:last-child {
        margin-bottom: 0;
      }

      .category-row-top {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 15px;
        font-size: 11px;
      }

      .category-row-top span {
        overflow: hidden;
        white-space: nowrap;
        text-overflow: ellipsis;
      }

      .category-row-top strong {
        font-size: 11px;
      }

      .category-track {
        height: 7px;
        background: var(--studio-bg,#edf0f5);
        border-radius: 999px;
        margin-top: 6px;
        overflow: hidden;
      }

      .category-fill {
        height: 100%;
        background: #7c3aed;
        border-radius: inherit;
        min-width: 2px;
      }

      .category-percent {
        display: block;
        margin-top: 4px;
        color: #98a2b3;
        font-size: 9px;
      }

      .no-category-data {
        margin-top: 20px;
        border: 1px dashed #d7dce6;
        border-radius: 11px;
        padding: 22px;
        text-align: center;
        color: #98a2b3;
        font-size: 11px;
      }

      .row-heading {
        display: flex;
        align-items: flex-end;
        justify-content: space-between;
        gap: 20px;
      }

      .column-count {
        color: var(--studio-faint,#667085);
        font-size: 11px;
        padding-bottom: 3px;
      }

      .explorer-toolbar {
        background: var(--studio-card,#ffffff);
        border: 1px solid var(--studio-line,#e3e7ef);
        border-radius: 15px;
        padding: 12px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        margin-bottom: 12px;
      }

      .search-box {
        height: 39px;
        min-width: 260px;
        display: flex;
        align-items: center;
        gap: 9px;
        padding: 0 12px;
        background: var(--studio-bg,#f8f9fc);
        border: 1px solid var(--studio-line,#e5e8ef);
        border-radius: 10px;
        color: #98a2b3;
      }

      .search-box input {
        width: 100%;
        border: 0;
        outline: 0;
        background: transparent;
        font-size: 12px;
        color: var(--studio-ink,#101828);
      }

      .search-box input::placeholder {
        color: #98a2b3;
      }

      .filter-buttons {
        display: flex;
        align-items: center;
        gap: 5px;
        flex-wrap: wrap;
        justify-content: flex-end;
      }

      .filter-button {
        border: 1px solid transparent;
        background: transparent;
        color: var(--studio-faint,#667085);
        border-radius: 8px;
        padding: 8px 10px;
        font-size: 11px;
        font-weight: 700;
        cursor: pointer;
      }

      .filter-button:hover {
        background: var(--studio-bg,#f5f6fa);
      }

      .filter-button.active {
        color: var(--studio-link,#7c3aed);
        background: var(--studio-bg,#f0eaff);
        border-color: #dfd2ff;
      }

      .column-list {
        background: var(--studio-card,#ffffff);
        border: 1px solid var(--studio-line,#e3e7ef);
        border-radius: 15px;
        overflow: hidden;
      }

      .column-item {
        border-bottom: 1px solid var(--studio-line,#edf0f5);
      }

      .column-item:last-child {
        border-bottom: 0;
      }

      .column-main {
        width: 100%;
        border: 0;
        background: var(--studio-card,#ffffff);
        display: grid;
        grid-template-columns: 40px minmax(0, 1fr) auto 30px;
        align-items: center;
        gap: 12px;
        padding: 14px 17px;
        text-align: left;
        cursor: pointer;
      }

      .column-main:hover {
        background: var(--studio-bg,#fafaff);
      }

      .column-main-info {
        min-width: 0;
      }

      .column-title-line {
        display: flex;
        align-items: center;
        gap: 8px;
        min-width: 0;
      }

      .column-title-line strong {
        font-size: 12px;
        overflow: hidden;
        white-space: nowrap;
        text-overflow: ellipsis;
      }

      .column-main-info > span {
        display: block;
        margin-top: 3px;
        color: #98a2b3;
        font-size: 10px;
      }

      .type-badge {
        border-radius: 999px;
        padding: 3px 7px;
        font-size: 9px;
        font-weight: 800;
        white-space: nowrap;
      }

      .type-number {
        color: var(--studio-ink,#027a48);
        background: var(--studio-bg,#ecfdf3);
      }

      .type-category {
        color: #6941c6;
        background: var(--studio-bg,#f4f0ff);
      }

      .type-text {
        color: #c2410c;
        background: var(--studio-bg,#fff4ed);
      }

      .type-date {
        color: #be123c;
        background: var(--studio-bg,#fff1f3);
      }

      .type-id {
        color: var(--studio-faint,#475467);
        background: var(--studio-bg,#f2f4f7);
      }

      .column-health {
        display: flex;
        align-items: center;
        gap: 5px;
        color: var(--studio-ink,#079455);
        font-size: 10px;
        white-space: nowrap;
      }

      .column-health svg {
        flex-shrink: 0;
      }

      .column-item
        .column-health:has(svg:first-child) {
        color: #d97706;
      }

      .expand-icon {
        color: #98a2b3;
        display: grid;
        place-items: center;
      }

      .column-details {
        background: var(--studio-bg,#fafbfe);
        border-top: 1px solid var(--studio-line,#edf0f5);
        padding: 17px 70px 19px;
      }

      .detail-grid {
        display: grid;
        grid-template-columns: repeat(4, 1fr);
        gap: 9px;
      }

      .detail-item {
        background: var(--studio-card,#ffffff);
        border: 1px solid var(--studio-line,#e7eaf0);
        border-radius: 10px;
        padding: 11px;
      }

      .detail-item span {
        display: block;
        color: #98a2b3;
        font-size: 9px;
      }

      .detail-item strong {
        display: block;
        margin-top: 4px;
        font-size: 13px;
      }

      .detail-explanation {
        display: flex;
        align-items: flex-start;
        gap: 8px;
        margin-top: 12px;
        background: var(--studio-bg,#f4f0ff);
        color: #6941c6;
        border-radius: 10px;
        padding: 11px 13px;
        font-size: 10px;
        line-height: 1.5;
      }

      .detail-explanation svg {
        flex-shrink: 0;
        margin-top: 1px;
      }

      .empty-columns {
        min-height: 180px;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 6px;
        color: #98a2b3;
      }

      .empty-columns strong {
        color: var(--studio-ink,#344054);
        font-size: 13px;
      }

      .empty-columns span {
        font-size: 11px;
      }

      .next-step-card {
        max-width: 1420px;
        margin: 45px auto 0;
        background: #15101f;
        color: #ffffff;
        border-radius: 18px;
        padding: 25px;
        display: flex;
        align-items: center;
        gap: 17px;
      }

      .next-step-icon {
        width: 47px;
        height: 47px;
        border-radius: 13px;
        background: var(--studio-card,#ffffff);
        color: var(--studio-link,#7c3aed);
        display: grid;
        place-items: center;
        flex-shrink: 0;
      }

      .next-step-card .section-kicker {
        color: #c4b5fd;
      }

      .next-step-card h2 {
        margin: 4px 0;
        font-size: 18px;
      }

      .next-step-card p {
        margin: 0;
        color: #c9c3d3;
        font-size: 11px;
        line-height: 1.5;
        max-width: 720px;
      }

      .next-step-button {
        margin-left: auto;
        border: 0;
        border-radius: 10px;
        background: var(--studio-card,#ffffff);
        color: var(--studio-ink,#1f1630);
        padding: 11px 15px;
        font-size: 11px;
        font-weight: 800;
        display: inline-flex;
        align-items: center;
        gap: 8px;
        cursor: pointer;
        white-space: nowrap;
      }

      .loading-wrapper,
      .error-wrapper {
        min-height: 75vh;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        text-align: center;
      }

      .loading-spinner,
      .error-icon {
        width: 60px;
        height: 60px;
        border-radius: 18px;
        display: grid;
        place-items: center;
        margin-bottom: 16px;
      }

      .loading-spinner {
        background: var(--studio-bg,#f0eaff);
        color: var(--studio-link,#7c3aed);
      }

      .error-icon {
        background: var(--studio-bg,#fff1f3);
        color: #e11d48;
      }

      .loading-wrapper h2,
      .error-wrapper h2 {
        margin: 0 0 7px;
        font-size: 21px;
      }

      .loading-wrapper p,
      .error-wrapper p {
        margin: 0;
        color: var(--studio-faint,#667085);
        font-size: 13px;
        max-width: 500px;
        line-height: 1.5;
      }

      .error-actions {
        display: flex;
        gap: 9px;
        margin-top: 20px;
      }

      .primary-button {
        background: #7c3aed;
        color: #ffffff;
      }

      .primary-button:hover {
        background: #6d28d9;
      }

      .secondary-button {
        background: var(--studio-card,#ffffff);
        border: 1px solid var(--studio-line,#dfe3ec);
        color: var(--studio-ink,#344054);
      }

      @media (max-width: 1100px) {
        .analytics-page {
          padding-left: 24px;
          padding-right: 24px;
        }

        .overview-grid,
        .type-grid {
          grid-template-columns: repeat(2, 1fr);
        }

        .quality-layout {
          grid-template-columns: 1fr;
        }

        .numeric-grid,
        .category-grid {
          grid-template-columns: 1fr;
        }
      }

      @media (max-width: 720px) {
        .analytics-page {
          padding-left: 14px;
          padding-right: 14px;
        }

        .analytics-header {
          flex-direction: column;
        }

        .analytics-header h1 {
          font-size: 26px;
        }

        .dataset-banner {
          align-items: flex-start;
          flex-wrap: wrap;
        }

        .dataset-status {
          width: 100%;
          justify-content: center;
        }

        .overview-grid,
        .type-grid {
          grid-template-columns: 1fr;
        }

        .quality-stats {
          grid-template-columns: 1fr 1fr;
        }

        .explorer-toolbar {
          flex-direction: column;
          align-items: stretch;
        }

        .search-box {
          min-width: 0;
        }

        .filter-buttons {
          justify-content: flex-start;
        }

        .column-main {
          grid-template-columns: 38px minmax(0, 1fr) 25px;
        }

        .column-health {
          display: none;
        }

        .column-details {
          padding: 15px;
        }

        .detail-grid {
          grid-template-columns: 1fr 1fr;
        }

        .next-step-card {
          align-items: flex-start;
          flex-wrap: wrap;
        }

        .next-step-button {
          margin-left: 0;
        }
      }
    `}</style>
  );
}