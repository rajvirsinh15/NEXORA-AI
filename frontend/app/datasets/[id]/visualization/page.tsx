/* 
  Nexora AI Visualization Page
  Replace your existing:
  app/datasets/[id]/visualization/page.tsx

  Main UI goals:
  - AI-first analysis experience
  - Beautiful charts with one solid color per chart
  - Explicit X-axis / Y-axis / bins / aggregation labels
  - Dashboard-style visualizations instead of plain progress bars
  - Trend, comparison, distribution, scatter, donut and KPI visuals
*/

"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import axios from "axios";
import WorkspaceShell from "@/components/WorkspaceShell";
import {
  ArrowLeft,
  BarChart3,
  LineChart,
  ScatterChart,
  Activity,
  Database,
  RefreshCw,
  AlertTriangle,
  Plus,
  Trash2,
  Sparkles,
  ChevronDown,
  Info,
  Filter,
  RotateCcw,
  Users,
  ShieldCheck,
  Table2,
  Send,
  Brain,
  Code2,
  SlidersHorizontal,
  Lightbulb,
  CheckCircle2,
  Copy,
  X,
  TrendingUp,
  Target,
  Layers3,
} from "lucide-react";

type Column = {
  name: string;
  type: string;
  total_values: number;
  valid_values: number;
  missing_values: number;
  unique_values: number;
  statistics?: {
    mean: number | null;
    median: number | null;
    minimum: number | null;
    maximum: number | null;
    standard_deviation: number | null;
    mode?: string | null;
  };
  top_categories?: {
    value: string;
    count: number;
  }[];
};

type AnalyticsResponse = {
  success: boolean;
  dataset: {
    source_key?: string;
    source_label?: string;
    id: number;
    name: string;
    original_filename: string;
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
  columns: Column[];
  charts?: any[];
  capabilities?: {
    filter_options?: Record<string, string[]>;
    numeric_ranges?: Record<
      string,
      { min: number | null; max: number | null }
    >;
  };
};

type ChartType = "bar" | "line" | "histogram" | "scatter" | "pie";
type Aggregation =
  | "count"
  | "average"
  | "sum"
  | "minimum"
  | "maximum";

type DashboardChart = {
  id: string;
  type: ChartType;
  title: string;
  xColumn: string;
  yColumn: string;
  aggregation: Aggregation;
  insight?: string;
};

type Point = {
  label?: string;
  value?: number | null;
  count?: number;
  x?: number;
  y?: number;
  binStart?: number;
  binEnd?: number;
};

type QueryResult = {
  success: boolean;
  data: Point[];
  total_rows: number;
  filtered_rows: number;
  returned_rows?: number;
  limited?: boolean;
  groups_found?: number;
};

type AIAnalysis = {
  question: string;
  chart: DashboardChart;
  result: QueryResult;
  explanation: string;
  insight: string;
};

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000/api";
const MAX_CATEGORY_LABELS = 10;



export default function VisualizationPage() {
  const params = useParams();
  const router = useRouter();
  const rawId = params?.id;
  const id = Array.isArray(rawId) ? rawId[0] : rawId;
  const numericDatasetId = id ? Number(id) : undefined;

  const [analytics, setAnalytics] =
    useState<AnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const [question, setQuestion] = useState("");
  const [questionError, setQuestionError] = useState("");
  const [asking, setAsking] = useState(false);
  const [aiAnalysis, setAiAnalysis] =
    useState<AIAnalysis | null>(null);

  const [dashboardCharts, setDashboardCharts] =
    useState<DashboardChart[]>([]);
  const [queryResults, setQueryResults] =
    useState<Record<string, QueryResult>>({});
  const [queryLoading, setQueryLoading] =
    useState<Record<string, boolean>>({});

  const [showFilters, setShowFilters] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [showCode, setShowCode] = useState(false);

  const [draftFilters, setDraftFilters] =
    useState<Record<string, any>>({});
  const [appliedFilters, setAppliedFilters] =
    useState<Record<string, any>>({});
  const [filtering, setFiltering] = useState(false);

  const [chartType, setChartType] =
    useState<ChartType>("bar");
  const [xColumn, setXColumn] = useState("");
  const [yColumn, setYColumn] = useState("");
  const [aggregation, setAggregation] =
    useState<Aggregation>("average");

  const getToken = () =>
    typeof window !== "undefined"
      ? localStorage.getItem("token")
      : null;

  async function loadAnalytics(refresh = false) {
    try {
      refresh ? setRefreshing(true) : setLoading(true);
      setError("");

      const token = getToken();

      if (!token) {
        router.replace("/login");
        return;
      }

      const [analyticsRes, visualizationRes] =
        await Promise.all([
          axios.get(`${API}/analytics/${id}`, {
            headers: { Authorization: `Bearer ${token}` },
          }),
          axios.get(`${API}/visualization/${id}`, {
            headers: { Authorization: `Bearer ${token}` },
          }),
        ]);

      if (!analyticsRes.data?.success) {
        throw new Error(
          analyticsRes.data?.message ||
            "Analytics could not be loaded."
        );
      }

      if (analytics?.dataset.source_key !== analyticsRes.data.dataset.source_key || analytics?.dataset.id !== analyticsRes.data.dataset.id) {
        setAiAnalysis(null);
        setDashboardCharts([]);
        setQueryResults({});
      }
      setAnalytics({
        ...analyticsRes.data,
        capabilities:
          visualizationRes.data?.capabilities,
      });
    } catch (e: any) {
      console.error(e);
      setError(
        e?.response?.data?.message ||
          e?.message ||
          "Unable to load visualization data."
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }

  useEffect(() => {
    if (id) loadAnalytics();
  }, [id]);

  const numeric = useMemo(
    () =>
      analytics?.columns.filter(
        (c) => c.type === "numeric"
      ) || [],
    [analytics]
  );

  const categorical = useMemo(
    () =>
      analytics?.columns.filter(
        (c) => c.type === "categorical"
      ) || [],
    [analytics]
  );

  const dates = useMemo(
    () =>
      analytics?.columns.filter(
        (c) => c.type === "date"
      ) || [],
    [analytics]
  );

  const primaryMetric = useMemo(
    () =>
      numeric.find(c=>/^(revenue|sales|profit|total_sales)$/i.test(c.name)) || numeric.find((c) =>
        /revenue|sales|salary|income|price|amount|cost|profit|value|total/i.test(
          c.name
        )
      ) || numeric[0],
    [numeric]
  );

  const primaryCategory = useMemo(
    () =>
      categorical.find(
        (c) =>
          !/id|code|number|zip|postal/i.test(
            c.name
          )
      ) || categorical[0],
    [categorical]
  );

  const missingValues = useMemo(
    () =>
      analytics?.columns.reduce(
        (sum, c) =>
          sum + Number(c.missing_values || 0),
        0
      ) || 0,
    [analytics]
  );

  useEffect(() => {
    if (!analytics) return;

    const numericX =
      chartType === "scatter" ||
      chartType === "histogram";

    const validX = numericX
      ? numeric.some((c) => c.name === xColumn)
      : chartType === "pie"
      ? analytics.columns.some(
          (c) => c.name === xColumn && c.type !== "numeric"
        )
      : [...categorical, ...numeric, ...dates].some(
          (c) => c.name === xColumn
        );

    if (!xColumn || !validX) {
      setXColumn(
        numericX
          ? numeric[0]?.name || ""
          : chartType === "pie"
          ? analytics.columns.find((c) => c.type !== "numeric")?.name || ""
          : primaryCategory?.name ||
            dates[0]?.name ||
            numeric[0]?.name ||
            ""
      );
    }

    if (chartType === "histogram" || chartType === "pie") {
      if (yColumn) setYColumn("");
    } else if (
      !yColumn ||
      !numeric.some((c) => c.name === yColumn)
    ) {
      setYColumn(
        primaryMetric?.name ||
        numeric[0]?.name ||
        ""
      );
    }
  }, [
    analytics,
    chartType,
    primaryCategory,
    primaryMetric,
    numeric,
    categorical,
    dates,
    xColumn,
    yColumn,
  ]);

  async function queryChart(
    chart: DashboardChart,
    filtersOverride: Record<string, any> = appliedFilters
  ): Promise<QueryResult> {
    const token = getToken();

    const empty: QueryResult = {
      success: false,
      data: [],
      total_rows: 0,
      filtered_rows: 0,
    };

    if (!token) {
      router.replace("/login");
      return empty;
    }

    setQueryLoading((p) => ({
      ...p,
      [chart.id]: true,
    }));

    try {
      const response = await axios.post(
        `${API}/visualization/${id}/query`,
        {
          sourceKey: analytics?.dataset.source_key,
          chartType: chart.type,
          xColumn: chart.xColumn || undefined,
          yColumn: chart.yColumn || undefined,
          aggregation:
            chart.type === "scatter"
              ? "count"
              : chart.aggregation,
          filters: sanitizeFilters(filtersOverride),
        },
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      if (!response.data?.success) {
        return empty;
      }

      const result = normalizeQueryResult(response.data);

      setQueryResults((p) => ({
        ...p,
        [chart.id]: result,
      }));

      return result;
    } catch (e) {
      console.error(e);
      setQueryResults((p) => ({
        ...p,
        [chart.id]: empty,
      }));
      return empty;
    } finally {
      setQueryLoading((p) => ({
        ...p,
        [chart.id]: false,
      }));
    }
  }

  function questionMode(
    text: string
  ):
    | "trend"
    | "distribution"
    | "relationship"
    | "share"
    | "comparison"
    | "summary" {
    const q = text.toLowerCase();

    if (
      /forecast|trend|over time|monthly|weekly|daily|yearly|growth|timeline/.test(
        q
      )
    )
      return "trend";

    if (
      /distribution|histogram|spread|range|frequency|bins/.test(
        q
      )
    )
      return "distribution";

    if (
      /correlation|relationship|versus| vs |against/.test(
        q
      )
    )
      return "relationship";

    if (
      /share|percentage|percent|proportion|breakdown/.test(
        q
      )
    )
      return "share";

    if (
      /compare|comparison|highest|lowest|top|bottom|by category/.test(
        q
      )
    )
      return "comparison";

    return "summary";
  }

  function mentionedColumn(text: string) {
    const normalize = (value: string) =>
      value.toLowerCase().replace(/[_-]+/g, " ").replace(/[^a-z0-9]+/g, " ").trim();

    const query = ` ${normalize(text)} `;
    return [...(analytics?.columns || [])]
      .sort((a, b) => normalize(b.name).length - normalize(a.name).length)
      .find((column) => {
        const name = normalize(column.name);
        const displayName = normalize(human(column.name));
        return (
          (name && query.includes(` ${name} `)) ||
          (displayName && query.includes(` ${displayName} `))
        );
      });
  }

  function createAIChart(
    text: string
  ): DashboardChart {
    const mode = questionMode(text);
    const mentioned = mentionedColumn(text);
    const matches = (c:Column)=>text.toLowerCase().replaceAll("_"," ").includes(c.name.toLowerCase().replaceAll("_"," "));
    if(mode==="trend"&&!dates.length) throw new Error("A trend needs a date field. Try a comparison by category instead.");
    if(/\b(sum|total)\b/i.test(text)){
      const metric=numeric.find(matches)||primaryMetric;
      const group=categorical.find(matches)||primaryCategory;
      if(!metric||!group) throw new Error("Choose a numeric measure and a category to group by.");
      return {id:makeId(),type:"bar",title:"Total "+human(metric.name)+" by "+human(group.name),xColumn:group.name,yColumn:metric.name,aggregation:"sum"};
    }

    if (mode === "relationship") {
      const first =
        mentioned?.type === "numeric"
          ? mentioned.name
          : numeric[0]?.name || "";

      const second =
        numeric.find(
          (n) => n.name !== first
        )?.name ||
        numeric[1]?.name ||
        "";

      return {
        id: makeId(),
        type: "scatter",
        title: `${human(first)} vs ${human(second)}`,
        xColumn: first,
        yColumn: second,
        aggregation: "count",
      };
    }

    if (mode === "distribution") {
      const column =
        mentioned?.type === "numeric"
          ? mentioned.name
          : primaryMetric?.name || "";

      return {
        id: makeId(),
        type: "histogram",
        title: `${human(column)} Distribution`,
        xColumn: column,
        yColumn: "",
        aggregation: "count",
      };
    }

    if (mode === "trend") {
      const x =
        mentioned?.type === "date"
          ? mentioned.name
          : dates[0]?.name ||
            categorical[0]?.name ||
            "";

      const y =
        mentioned?.type === "numeric"
          ? mentioned.name
          : primaryMetric?.name || "";

      return {
        id: makeId(),
        type: "line",
        title: `${human(y)} Trend`,
        xColumn: x,
        yColumn: y,
        aggregation: "sum",
      };
    }

    if (mode === "share") {
      const x =
        mentioned?.type === "categorical"
          ? mentioned.name
          : primaryCategory?.name || "";

      return {
        id: makeId(),
        type: "pie",
        title: `${human(x)} Share`,
        xColumn: x,
        yColumn: "",
        aggregation: "count",
      };
    }

    const x =
      mentioned?.type === "categorical"
        ? mentioned.name
        : primaryCategory?.name || "";

    const y =
      mentioned?.type === "numeric"
        ? mentioned.name
        : primaryMetric?.name || "";

    return {
      id: makeId(),
      type:
        mode === "comparison"
          ? "bar"
          : "bar",
      title: y
        ? `${human(y)} by ${human(x)}`
        : `Records by ${human(x)}`,
      xColumn: x,
      yColumn: y,
      aggregation: y ? "average" : "count",
    };
  }

  function explain(chart: DashboardChart, result: QueryResult) {
    if (!result.success || !result.data?.length) {
      return "Nexora could not calculate this visualization from the returned dataset rows. Check the selected columns and filters, then try again.";
    }

    const rows = Number(result.filtered_rows ?? result.total_rows ?? 0);
    const points = result.data;
    const rowText = `${rows.toLocaleString()} ${rows === 1 ? "record" : "records"}`;

    if (chart.type === "histogram") {
      const bins = points.filter((point) => Number.isFinite(Number(point.count)));
      const peak = [...bins].sort((a, b) => Number(b.count || 0) - Number(a.count || 0))[0];
      const first = bins[0];
      const last = bins[bins.length - 1];
      if (!peak) return `The histogram was requested for ${human(chart.xColumn)}, but the query returned no usable bin frequencies.`;
      return `This histogram shows the distribution of ${human(chart.xColumn)} across ${rowText}. The X-axis represents value intervals (bins), and the Y-axis represents the number of records in each interval. Nexora created ${bins.length} bins; the most populated interval is ${formatNumber(peak.binStart)} to ${formatNumber(peak.binEnd)}, containing ${Number(peak.count || 0).toLocaleString()} records. The displayed range runs from ${formatNumber(first?.binStart)} to ${formatNumber(last?.binEnd)}.`;
    }

    if (chart.type === "scatter") {
      const valid = points.filter((point) => Number.isFinite(Number(point.x)) && Number.isFinite(Number(point.y)));
      const correlation = pearsonCorrelation(valid);
      const relationshipText =
        correlation === null
          ? "There are not enough valid paired observations to estimate a linear relationship."
          : `The Pearson correlation is ${correlation.toFixed(3)}, indicating a ${Math.abs(correlation) < 0.2 ? "very weak" : Math.abs(correlation) < 0.4 ? "weak" : Math.abs(correlation) < 0.7 ? "moderate" : "strong"} ${correlation >= 0 ? "positive" : "negative"} linear association in the displayed observations.`;
      return `Each point represents one record. The X-axis shows ${human(chart.xColumn)} and the Y-axis shows ${human(chart.yColumn)}. Nexora plotted ${valid.length.toLocaleString()} valid paired observations from ${rowText}. ${relationshipText} Correlation describes association, not causation.`;
    }

    if (chart.type === "pie") {
      const total = points.reduce((sum, point) => sum + Math.max(0, Number(point.value || 0)), 0);
      const largest = [...points].sort((a, b) => Number(b.value || 0) - Number(a.value || 0))[0];
      const share = total > 0 && largest ? (Number(largest.value || 0) / total) * 100 : 0;
      return `This donut chart shows how ${rowText} are distributed across ${human(chart.xColumn)} categories. Each slice represents a category's share of the displayed total. ${largest ? `${String(largest.label)} is the largest displayed category at ${share.toFixed(1)}%.` : ""}`;
    }

    const values = points.map((point) => Number(point.value)).filter(Number.isFinite);
    if (chart.type === "line") {
      const first = points[0];
      const last = points[points.length - 1];
      const firstValue = Number(first?.value);
      const lastValue = Number(last?.value);
      const direction =
        Number.isFinite(firstValue) && Number.isFinite(lastValue)
          ? lastValue > firstValue ? "increased" : lastValue < firstValue ? "decreased" : "remained broadly unchanged"
          : "could not be compared";
      return `This line chart tracks ${formatAggregation(chart.aggregation).toLowerCase()} ${human(chart.yColumn)} across ${human(chart.xColumn)}. The X-axis shows the ordered periods or groups, while the Y-axis shows the calculated ${human(chart.yColumn)} value. Nexora calculated ${points.length} plotted points from ${rowText}; from the first displayed point to the last, the measure ${direction} (${formatNumber(firstValue)} to ${formatNumber(lastValue)}).`;
    }

    return `This bar chart groups ${rowText} by ${human(chart.xColumn)}. The X-axis lists the categories, and the Y-axis shows the ${formatAggregation(chart.aggregation).toLowerCase()} of ${chart.yColumn ? human(chart.yColumn) : "records"} for each category. Nexora returned ${points.length} groups${values.length ? `, with values ranging from ${formatNumber(Math.min(...values))} to ${formatNumber(Math.max(...values))}` : ""}.`;
  }

  function insight(chart: DashboardChart, result: QueryResult) {
    if (!result.success || !result.data?.length) {
      return "No reliable insight is available because the query returned no usable chart data.";
    }

    if (chart.type === "histogram") {
      const peak = [...result.data].sort((a, b) => Number(b.count || 0) - Number(a.count || 0))[0];
      const total = result.data.reduce((sum, point) => sum + Number(point.count || 0), 0);
      if (!peak) return "The histogram does not contain valid frequency values.";
      const pct = total ? (Number(peak.count || 0) / total) * 100 : 0;
      return `The modal interval is ${formatNumber(peak.binStart)}–${formatNumber(peak.binEnd)}: ${Number(peak.count || 0).toLocaleString()} records (${pct.toFixed(1)}% of the records represented in the bins).`;
    }

    if (chart.type === "scatter") {
      const valid = result.data.filter((point) => Number.isFinite(Number(point.x)) && Number.isFinite(Number(point.y)));
      const r = pearsonCorrelation(valid);
      if (r === null) return `${valid.length} valid paired observations were plotted. More observations are needed to estimate a linear association.`;
      return `Across ${valid.length.toLocaleString()} observations, the Pearson correlation between ${human(chart.xColumn)} and ${human(chart.yColumn)} is ${r.toFixed(3)} (${Math.abs(r) < 0.2 ? "very weak" : Math.abs(r) < 0.4 ? "weak" : Math.abs(r) < 0.7 ? "moderate" : "strong"} ${r >= 0 ? "positive" : "negative"} association). This does not establish causation.`;
    }

    const top = [...result.data].sort((a, b) => Number(b.value || 0) - Number(a.value || 0))[0];
    if (!top) return "The visualization highlights the returned data, but no leading group could be identified.";
    if (chart.type === "pie") {
      const total = result.data.reduce((sum, point) => sum + Math.max(0, Number(point.value || 0)), 0);
      const share = total ? (Number(top.value || 0) / total) * 100 : 0;
      return `${String(top.label)} has the largest share: ${formatNumber(top.value)} (${share.toFixed(1)}% of the displayed total).`;
    }
    return `${String(top.label)} has the highest displayed ${formatAggregation(chart.aggregation).toLowerCase()} for ${chart.yColumn ? human(chart.yColumn) : "record count"} at ${formatNumber(Number(top.value || 0))}.`;
  }

  async function askNexora(
    suppliedQuestion?: string
  ) {
    const q = (
      suppliedQuestion ?? question
    ).trim();

    if (!q || !analytics) return;

    setQuestion(q);
    setQuestionError("");
    setAsking(true);

    try {
      const chart = createAIChart(q);
      if (!chart.xColumn) {
        throw new Error("Nexora could not identify a suitable column for this question. Try including the exact column name.");
      }

      const result = await queryChart(chart);
      if(!result.success) throw new Error("Chart unavailable. Refresh the page and check the dataset version.");
      setAiAnalysis({
        question: q,
        chart,
        result,
        explanation: explain(chart, result),
        insight: insight(chart, result),
      });
    } catch (e: any) {
      console.error("Nexora visualization request failed:", e);
      setQuestionError(e?.message || "Nexora could not complete this analysis.");
    } finally {
      setAsking(false);
    }
  }

  function addChart(
    override?: Partial<DashboardChart>
  ) {
    const type =
      override?.type || chartType;

    const x =
      override?.xColumn || xColumn;

    const y =
      override?.yColumn || yColumn;

    if (!x) return;

    console.log("NEXORA custom chart selection:", {
      type,
      xColumn: x,
      yColumn: y,
      aggregation,
    });

    const chart: DashboardChart = {
      id: makeId(),
      type,
      title:
        override?.title ||
        chartTitle(
          type,
          x,
          y,
          override?.aggregation ||
            aggregation
        ),
      xColumn: x,
      yColumn:
        type === "histogram" ||
        type === "pie"
          ? ""
          : y,
      aggregation:
        override?.aggregation ||
        (type === "histogram" ||
        type === "pie" ||
        type === "scatter"
          ? "count"
          : aggregation),
      insight: override?.insight,
    };

    setDashboardCharts((p) => [
      ...p,
      chart,
    ]);

    setTimeout(() => queryChart(chart), 0);
  }

  function buildSmartDashboard() {
    const c =
      primaryCategory?.name;
    const n =
      primaryMetric?.name;
    const n2 =
      numeric.find(
        (x) => x.name !== n
      )?.name;

    if (c) {
      addChart({
        type: "bar",
        xColumn: c,
        yColumn: n || "",
        aggregation: n
          ? "average"
          : "count",
        title: n
          ? `Average ${human(n)} by ${human(c)}`
          : `Records by ${human(c)}`,
      });
    }

    if (n) {
      addChart({
        type: "histogram",
        xColumn: n,
        title: `${human(n)} Distribution`,
        aggregation: "count",
      });
    }

    if (n && n2) {
      addChart({
        type: "scatter",
        xColumn: n,
        yColumn: n2,
        title: `${human(n)} vs ${human(n2)}`,
        aggregation: "count",
      });
    }

    if (c) {
      addChart({
        type: "pie",
        xColumn: c,
        title: `${human(c)} Share`,
        aggregation: "count",
      });
    }
  }

  async function applyFilters() {
    const nextFilters = { ...draftFilters };
    setAppliedFilters(nextFilters);
    setFiltering(true);

    try {
      await Promise.all(
        dashboardCharts.map((chart) =>
          queryChart(chart, nextFilters)
        )
      );

      if (aiAnalysis) {
        const result = await queryChart(
          aiAnalysis.chart,
          nextFilters
        );

        setAiAnalysis((prev) =>
          prev
            ? {
                ...prev,
                result,
                explanation: explain(prev.chart, result),
                insight: insight(prev.chart, result),
              }
            : prev
        );
      }
    } finally {
      setFiltering(false);
    }
  }

  async function clearFilters() {
    setDraftFilters({});
    setAppliedFilters({});
    setFiltering(true);

    try {
      await Promise.all(
        dashboardCharts.map((chart) =>
          queryChart(chart, {})
        )
      );

      if (aiAnalysis) {
        const result = await queryChart(
          aiAnalysis.chart,
          {}
        );

        setAiAnalysis((prev) =>
          prev
            ? {
                ...prev,
                result,
                explanation: explain(prev.chart, result),
                insight: insight(prev.chart, result),
              }
            : prev
        );
      }
    } finally {
      setFiltering(false);
    }
  }

  const shellActions = (
    <div className="flex flex-wrap items-center gap-2">
      <span className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-500">
        {(analytics?.overview.rows || 0).toLocaleString()} rows
      </span>
      <span className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-500">
        {analytics?.overview.columns || 0} columns
      </span>
      <button
        onClick={() => router.push(`/datasets/${id}/analytics`)}
        className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-black text-slate-600 hover:bg-indigo-50"
      >
        <ArrowLeft size={14} /> Analytics
      </button>
      <button
        onClick={() => loadAnalytics(true)}
        disabled={refreshing}
        className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-black text-slate-600 hover:bg-indigo-50 disabled:opacity-50"
      >
        <RefreshCw size={14} className={refreshing ? "animate-spin" : ""} /> Refresh
      </button>
    </div>
  );

  if (loading) {
    return (
      <WorkspaceShell
        title="Visualization"
        eyebrow="NEXORA AI"
        description="Preparing your dataset visualization workspace."
        datasetId={numericDatasetId}
      >
      <main className="min-h-screen bg-slate-950 flex items-center justify-center">
        <div className="text-center">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-indigo-500 text-white shadow-2xl shadow-indigo-500/30">
            <Sparkles
              size={28}
              className="animate-pulse"
            />
          </div>
          <h1 className="mt-5 text-xl font-black text-white">
            Nexora is preparing your data
          </h1>
          <p className="mt-2 text-sm text-slate-400">
            Building your analysis workspace...
          </p>
        </div>
      </main>
      </WorkspaceShell>
    );
  }

  if (!analytics || error) {
    return (
      <WorkspaceShell
        title="Visualization unavailable"
        eyebrow="NEXORA AI"
        description="There was a problem loading this dataset's visualization."
        datasetId={numericDatasetId}
      >
      <main className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="max-w-md rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-xl">
          <AlertTriangle
            size={34}
            className="mx-auto text-red-500"
          />
          <h1 className="mt-4 text-xl font-black">
            Visualization unavailable
          </h1>
          <p className="mt-2 text-sm text-slate-500">
            {error ||
              "Dataset analytics could not be loaded."}
          </p>
          <button
            onClick={() =>
              loadAnalytics(true)
            }
            className="mt-6 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-black text-white"
          >
            Try again
          </button>
        </div>
      </main>
      </WorkspaceShell>
    );
  }

  return (
    <WorkspaceShell
      title="Visualization"
      eyebrow="AI DATA ANALYST"
      description={`Explore ${analytics.dataset.name} with AI-generated charts, custom visualizations and data-driven insights.`}
      datasetId={numericDatasetId}
      actions={shellActions}
    >
    <main className="min-h-screen bg-[#F7F8FC] text-slate-900">
      <div className="mx-auto max-w-[1600px] px-4 py-5 sm:px-6 lg:px-8">
        <section className="mx-auto max-w-5xl pt-2">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div><p className="text-xs font-bold text-indigo-600">{analytics.dataset.source_label}</p><h2 className="text-xl font-semibold">Quick charts</h2></div>
            <button className="rounded-xl border border-indigo-200 bg-white px-4 py-2 text-sm font-semibold text-indigo-700" onClick={()=>window.dispatchEvent(new Event("nexora:open"))}>Ask Nexora about this data</button>
          </div>
          {questionError && (
            <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700">
              {questionError}
            </div>
          )}

          {primaryMetric && primaryCategory && <button type="button" className="mt-4 w-full rounded-xl bg-indigo-600 p-3 font-semibold text-white hover:bg-indigo-700 disabled:opacity-50" disabled={asking} onClick={()=>askNexora("Total "+primaryMetric.name+" by "+primaryCategory.name)}>Chart total {human(primaryMetric.name)} by {human(primaryCategory.name)}</button>}
          {/* PROMPTS */}
          <div className="mt-4 grid gap-2 sm:grid-cols-2">
            {[
              primaryMetric
                ? `Show ${human(primaryMetric.name)} distribution`
                : "Show the data distribution",
              primaryCategory &&
              primaryMetric
                ? `Compare ${human(primaryMetric.name)} by ${human(primaryCategory.name)}`
                : "Compare categories",
              dates[0] && primaryMetric
                ? `Show ${human(primaryMetric.name)} trend over time`
                : primaryCategory ? `Show share by ${human(primaryCategory.name)}` : "Compare categories",
              numeric.length >= 2
                ? `Find relationship between ${human(numeric[0].name)} and ${human(numeric[1].name)}`
                : "Find relationships in my data",
            ].map((q) => (
              <button
                key={q}
                onClick={() =>
                  askNexora(q)
                }
                className="rounded-2xl border border-slate-200 bg-white px-4 py-3 text-left text-xs font-bold text-slate-600 transition hover:border-indigo-200 hover:bg-indigo-50 hover:text-indigo-700"
              >
                <Sparkles
                  size={13}
                  className="mr-2 inline text-indigo-500"
                />
                {q}
              </button>
            ))}
          </div>
        </section>

        {/* AI RESULT */}
        {aiAnalysis && (
          <section className="mx-auto mt-9 max-w-6xl">
            <div className="overflow-hidden rounded-[30px] border border-slate-200 bg-white shadow-xl shadow-slate-200/50">

              <div className="border-b border-indigo-100 bg-gradient-to-r from-indigo-50 via-white to-purple-50 p-5 sm:p-6">
                <div className="flex items-start gap-4">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-purple-600 text-white">
                    <Sparkles size={19} />
                  </div>

                  <div className="flex-1">
                    <p className="text-[10px] font-black tracking-[0.18em] text-indigo-600">
                      YOUR QUESTION
                    </p>
                    <h2 className="mt-1 text-lg font-black">
                      {aiAnalysis.question}
                    </h2>
                  </div>

                  <button
                    onClick={() =>
                      setAiAnalysis(null)
                    }
                    className="rounded-xl p-2 text-slate-400 hover:bg-white hover:text-slate-700"
                  >
                    <X size={17} />
                  </button>
                </div>
              </div>

              <div className="grid lg:grid-cols-[1.55fr_.65fr]">

                {/* CHART AREA */}
                <div className="p-5 sm:p-7">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-[10px] font-black tracking-[0.16em] text-indigo-600">
                        ANALYSIS
                      </p>

                      <h3 className="mt-1 text-2xl font-black">
                        {aiAnalysis.chart.title}
                      </h3>

                      <p className="mt-1 text-xs font-semibold text-slate-400">
                        {chartTypeLabel(
                          aiAnalysis.chart
                        )}
                      </p>
                    </div>

                    <div className="flex gap-2">
                      <button
                        onClick={() => {
                          const chart = {
                            ...aiAnalysis.chart,
                            id: makeId(),
                            insight:
                              aiAnalysis.insight,
                          };

                          setDashboardCharts(
                            (p) => [
                              ...p,
                              chart,
                            ]
                          );

                          setQueryResults(
                            (p) => ({
                              ...p,
                              [chart.id]:
                                aiAnalysis.result,
                            })
                          );
                        }}
                        className="inline-flex items-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-black text-indigo-700"
                      >
                        <Plus size={14} />
                        Save Analysis
                      </button>

                      <button
                        onClick={() =>
                          setShowCode(
                            (v) => !v
                          )
                        }
                        className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-xs font-black text-slate-600"
                      >
                        <Code2 size={14} />
                        Code
                      </button>
                    </div>
                  </div>

                  <div className="mt-6">
                    {aiAnalysis.result.success && aiAnalysis.chart.aggregation==="sum" && aiAnalysis.result.data.length>0 && (
                      <div className="mb-4 flex flex-wrap justify-between gap-3 rounded-xl bg-indigo-50 px-5 py-4 text-sm text-indigo-950">
                        <strong>Displayed groups total · {formatNumber(aiAnalysis.result.data.reduce((sum,point)=>sum+Number(point.value??0),0))}</strong>
                        <span>{aiAnalysis.result.filtered_rows} filtered rows · {aiAnalysis.result.data.length} groups shown</span>
                      </div>
                    )}
                    {aiAnalysis.result.success ? (
                      <BeautifulChart
                        chart={
                          aiAnalysis.chart
                        }
                        result={
                          aiAnalysis.result
                        }
                      />
                    ) : (
                      <ChartEmpty />
                    )}
                  </div>

                  {/* EXPLICIT CHART CONFIG */}
                  <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
                    <ConfigCard
                      label="Chart"
                      value={capitalize(
                        aiAnalysis.chart.type
                      )}
                    />

                    <ConfigCard
                      label="X-axis"
                      value={
                        human(
                          aiAnalysis.chart
                            .xColumn
                        ) || "—"
                      }
                    />

                    <ConfigCard
                      label="Y-axis"
                      value={
                        aiAnalysis.chart
                          .yColumn
                          ? human(
                              aiAnalysis.chart
                                .yColumn
                            )
                          : aiAnalysis.chart
                              .type ===
                            "histogram"
                          ? "Frequency"
                          : "Record count"
                      }
                    />

                    <ConfigCard
                      label={
                        aiAnalysis.chart
                          .type ===
                        "histogram"
                          ? "Bins"
                          : "Calculation"
                      }
                      value={
                        aiAnalysis.chart
                          .type ===
                        "histogram"
                          ? `${aiAnalysis.result.data.length || 0} bins`
                          : formatAggregation(
                              aiAnalysis.chart
                                .aggregation
                            )
                      }
                    />
                  </div>

                  {showCode && (
                    <div className="mt-5 overflow-hidden rounded-2xl bg-slate-950">
                      <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
                        <span className="text-xs font-black text-white">
                          Nexora analysis code
                        </span>
                        <button
                          onClick={() =>
                            navigator.clipboard?.writeText(
                              makePythonCode(
                                aiAnalysis.chart
                              )
                            )
                          }
                          className="inline-flex items-center gap-2 rounded-lg bg-white/10 px-3 py-1.5 text-[10px] font-bold text-white"
                        >
                          <Copy size={12} />
                          Copy
                        </button>
                      </div>

                      <pre className="overflow-x-auto p-5 text-xs leading-6 text-slate-300">
                        {makePythonCode(
                          aiAnalysis.chart
                        )}
                      </pre>
                    </div>
                  )}
                </div>

                {/* AI INSIGHT */}
                <aside className="border-t border-slate-100 bg-gradient-to-b from-indigo-50/80 to-white p-5 sm:p-7 lg:border-l lg:border-t-0">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white text-indigo-600 shadow-sm">
                    <Lightbulb size={19} />
                  </div>

                  <p className="mt-5 text-[10px] font-black tracking-[0.16em] text-indigo-600">
                    NEXORA'S ANALYSIS
                  </p>

                  <h3 className="mt-1 text-lg font-black">
                    What this means
                  </h3>

                  <p className="mt-4 text-sm leading-6 text-slate-600">
                    {aiAnalysis.explanation}
                  </p>

                  <div className="mt-5 rounded-2xl border border-white bg-white p-4 shadow-sm">
                    <div className="flex items-center gap-2">
                      <Target
                        size={16}
                        className="text-indigo-600"
                      />
                      <span className="text-[10px] font-black tracking-[0.15em] text-indigo-600">
                        KEY INSIGHT
                      </span>
                    </div>

                    <p className="mt-3 text-sm font-bold leading-6 text-slate-700">
                      {aiAnalysis.insight}
                    </p>
                  </div>

                  <div className="mt-6 space-y-3">
                    <MiniStat
                      label="Rows analyzed"
                      value={(
                        aiAnalysis.result
                          .filtered_rows ||
                        aiAnalysis.result
                          .total_rows ||
                        0
                      ).toLocaleString()}
                    />

                    <MiniStat
                      label="Groups / points"
                      value={String(
                        aiAnalysis.result
                          .groups_found ??
                          aiAnalysis.result
                            .data?.length ??
                          0
                      )}
                    />
                  </div>

                  <div className="mt-6 rounded-2xl border border-emerald-100 bg-emerald-50 p-4">
                    <div className="flex items-center gap-2">
                      <CheckCircle2
                        size={16}
                        className="text-emerald-600"
                      />
                      <span className="text-xs font-black text-emerald-700">
                        Analysis complete
                      </span>
                    </div>

                    <p className="mt-2 text-[11px] leading-5 text-emerald-700/70">
                      Nexora selected the visualization
                      based on your question.
                    </p>
                  </div>
                </aside>
              </div>
            </div>
          </section>
        )}

        {/* FILTERS */}
        <section className="mx-auto mt-6 max-w-6xl">
          <button
            onClick={() =>
              setShowFilters((v) => !v)
            }
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-black text-slate-600 shadow-sm"
          >
            <SlidersHorizontal size={15} />
            {showFilters
              ? "Hide Filters"
              : "Filter Data"}
            <ChevronDown
              size={14}
              className={
                showFilters
                  ? "rotate-180"
                  : ""
              }
            />
          </button>

          {showFilters && (
            <FilterPanel
              analytics={analytics}
              filters={draftFilters}
              setFilters={
                setDraftFilters
              }
              onApply={applyFilters}
              onClear={clearFilters}
              filtering={filtering}
            />
          )}
        </section>

        {/* SAVED WORKSPACE */}
        {dashboardCharts.length > 0 && (
          <section className="mt-10">
            <div className="flex flex-col gap-3 border-b border-slate-200 pb-4 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="text-[10px] font-black tracking-[0.16em] text-indigo-600">
                  ANALYSIS WORKSPACE
                </p>
                <h2 className="mt-1 text-2xl font-black">
                  Your visual analysis
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  Saved charts generated from your
                  questions and custom analysis.
                </p>
              </div>

              <button
                onClick={() =>
                  setDashboardCharts([])
                }
                className="text-xs font-bold text-slate-400 hover:text-red-600"
              >
                Clear all
              </button>
            </div>

            <div className="mt-5 grid gap-5 lg:grid-cols-2">
              {dashboardCharts.map(
                (chart) => (
                  <DashboardCard
                    key={chart.id}
                    chart={chart}
                    result={
                      queryResults[
                        chart.id
                      ]
                    }
                    loading={
                      !!queryLoading[
                        chart.id
                      ]
                    }
                    onRemove={() =>
                      setDashboardCharts(
                        (p) =>
                          p.filter(
                            (x) =>
                              x.id !==
                              chart.id
                          )
                      )
                    }
                  />
                )
              )}
            </div>
          </section>
        )}

        {/* ADVANCED */}
        <section className="mt-10">
          <button
            onClick={() =>
              setShowAdvanced((v) => !v)
            }
            className="flex w-full items-center justify-between rounded-3xl border border-slate-200 bg-white p-5 text-left shadow-sm"
          >
            <div className="flex items-center gap-4">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-100 text-slate-600">
                <SlidersHorizontal size={20} />
              </div>
              <div>
                <p className="text-[10px] font-black tracking-[0.16em] text-slate-400">
                  ADVANCED ANALYSIS
                </p>
                <h2 className="mt-1 text-lg font-black">
                  Custom Chart Builder
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  Manual control for chart type, axes
                  and calculations.
                </p>
              </div>
            </div>

            <ChevronDown
              size={19}
              className={
                showAdvanced
                  ? "rotate-180 text-indigo-600"
                  : ""
              }
            />
          </button>

          {showAdvanced && (
            <Builder
              chartType={chartType}
              setChartType={setChartType}
              x={xColumn}
              setX={setXColumn}
              y={yColumn}
              setY={setYColumn}
              aggregation={aggregation}
              setAggregation={setAggregation}
              analytics={analytics}
              add={addChart}
              smart={buildSmartDashboard}
            />
          )}
        </section>

        {/* DATA PROFILE */}
        <section className="mt-10 overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-100 p-5">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-100">
                <Table2 size={20} />
              </div>
              <div>
                <p className="text-[10px] font-black tracking-[0.16em] text-slate-400">
                  DATA PROFILE
                </p>
                <h2 className="text-xl font-black">
                  Understand your columns
                </h2>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-px bg-slate-100 sm:grid-cols-4">
            <Kpi
              icon={<Users size={19} />}
              label="Records"
              value={analytics.overview.rows.toLocaleString()}
              help="Rows"
            />
            <Kpi
              icon={<BarChart3 size={19} />}
              label="Numeric"
              value={String(
                analytics.overview
                  .numeric_columns
              )}
              help="Numeric fields"
            />
            <Kpi
              icon={<Layers3 size={19} />}
              label="Categories"
              value={String(
                analytics.overview
                  .categorical_columns
              )}
              help="Categorical fields"
            />
            <Kpi
              icon={<ShieldCheck size={19} />}
              label="Quality"
              value={`${analytics.overview.quality_score}%`}
              help={
                missingValues === 0
                  ? "No missing values"
                  : `${missingValues} missing`
              }
            />
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-left">
              <thead className="bg-slate-50">
                <tr>
                  {[
                    "Column",
                    "Type",
                    "Valid",
                    "Missing",
                    "Unique",
                    "Summary",
                  ].map((h) => (
                    <th
                      key={h}
                      className="px-5 py-3 text-[10px] font-black tracking-wide text-slate-400"
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>

              <tbody className="divide-y">
                {analytics.columns.map(
                  (column) => (
                    <tr
                      key={column.name}
                      className="hover:bg-slate-50"
                    >
                      <td className="px-5 py-4">
                        <b className="text-sm">
                          {human(
                            column.name
                          )}
                        </b>
                        <div className="text-[11px] text-slate-400">
                          {column.name}
                        </div>
                      </td>

                      <td className="px-5 py-4">
                        <span className="rounded-lg bg-indigo-50 px-2 py-1 text-[10px] font-black text-indigo-700">
                          {column.type}
                        </span>
                      </td>

                      <td className="px-5 py-4 text-sm">
                        {Number(
                          column.valid_values || 0
                        ).toLocaleString()}
                      </td>

                      <td className="px-5 py-4 text-sm font-black">
                        {Number(
                          column.missing_values || 0
                        ).toLocaleString()}
                      </td>

                      <td className="px-5 py-4 text-sm">
                        {Number(
                          column.unique_values || 0
                        ).toLocaleString()}
                      </td>

                      <td className="px-5 py-4 text-xs text-slate-500">
                        {column.type === "numeric" &&
                        column.statistics
                          ? `Mean ${formatNumber(
                              column.statistics.mean
                            )} • Median ${formatNumber(
                              column.statistics.median
                            )} • Range ${formatNumber(
                              column.statistics.minimum
                            )}–${formatNumber(
                              column.statistics.maximum
                            )}`
                          : column.top_categories?.[0]
                          ? `Top: ${column.top_categories[0].value}`
                          : "Ready for analysis"}
                      </td>
                    </tr>
                  )
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* NEXT */}
        <section className="mt-10 overflow-hidden rounded-3xl bg-gradient-to-r from-indigo-600 via-purple-600 to-fuchsia-600 p-7 text-white shadow-xl shadow-indigo-200">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <p className="text-[10px] font-black tracking-[0.18em] text-indigo-100">
                NEXT NEXORA STAGE
              </p>
              <h2 className="mt-2 text-2xl font-black">
                Ready to prepare your data for ML?
              </h2>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-indigo-100">
                Move from data understanding into
                preparation, feature engineering,
                machine learning and evaluation.
              </p>
            </div>

            <button
              onClick={() =>
                router.push(
                  `/datasets/${id}/ml`
                )
              }
              className="rounded-xl bg-white px-6 py-3 text-sm font-black text-indigo-700"
            >
              Continue to ML
            </button>
          </div>
        </section>
      </div>
    </main>
    </WorkspaceShell>
  );
}

/* ============================================================
   BEAUTIFUL CHARTS
============================================================ */

function BeautifulChart({
  chart,
  result,
}: {
  chart: DashboardChart;
  result: QueryResult;
}) {
  if (chart.type === "histogram") {
    return (
      <BeautifulHistogram
        data={result.data}
        column={chart.xColumn}
      />
    );
  }

  if (chart.type === "scatter") {
    return (
      <BeautifulScatter
        data={result.data}
        x={chart.xColumn}
        y={chart.yColumn}
      />
    );
  }

  if (chart.type === "pie") {
    return (
      <BeautifulDonut
        data={result.data}
        title={chart.title}
      />
    );
  }

  if (chart.type === "line") {
    return (
      <BeautifulLine
        data={result.data}
        x={chart.xColumn}
        y={chart.yColumn}
      />
    );
  }

  return (
    <BeautifulBar
      data={result.data}
      x={chart.xColumn}
      y={chart.yColumn}
      aggregation={chart.aggregation}
    />
  );
}

/* ---------------- BAR ---------------- */

function BeautifulBar({
  data,
  x,
  y,
  aggregation,
}: {
  data: Point[];
  x: string;
  y: string;
  aggregation: Aggregation;
}) {
  const points = [...data]
    .filter((d) => Number.isFinite(Number(d.value)))
    .sort(
      (a, b) =>
        Number(b.value || 0) -
        Number(a.value || 0)
    )
    .slice(0, MAX_CATEGORY_LABELS);

  if (!points.length) return <ChartEmpty />;

  const width = 1000;
  const height = 440;
  const left = 82;
  const right = 30;
  const top = 34;
  const bottom = 86;
  const plotWidth = width - left - right;
  const plotHeight = height - top - bottom;
  const maxValue = Math.max(
    ...points.map((p) => Number(p.value || 0)),
    1
  );
  const yScale = (v: number) =>
    top + plotHeight - (v / maxValue) * plotHeight;
  const slot = plotWidth / points.length;
  const barWidth = Math.min(72, slot * 0.62);
  const ticks = 5;

  return (
    <div className="rounded-[26px] border border-slate-200 bg-white p-5 sm:p-6">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm font-black">
            {formatAggregation(aggregation)}{" "}
            {human(y || "Records")} by {human(x)}
          </p>
          <p className="mt-1 text-[11px] text-slate-400">
            X-axis: {human(x)} • Y-axis:{" "}
            {human(y || "Record count")}
          </p>
        </div>
        <span className="rounded-xl bg-violet-50 px-3 py-2 text-[10px] font-black text-violet-700">
          {points.length} groups
        </span>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-[340px] w-full sm:h-[390px]"
        role="img"
        aria-label={`${human(y || "Record count")} by ${human(x)}`}
      >
        {Array.from({ length: ticks + 1 }, (_, i) => {
          const value = (maxValue * i) / ticks;
          const yPos = yScale(value);
          return (
            <g key={`tick-${i}`}>
              <line
                x1={left}
                x2={width - right}
                y1={yPos}
                y2={yPos}
                stroke="#E2E8F0"
              />
              <text
                x={left - 12}
                y={yPos + 4}
                textAnchor="end"
                fontSize="11"
                fill="#64748B"
              >
                {formatNumber(value)}
              </text>
            </g>
          );
        })}

        {points.map((p, i) => {
          const value = Number(p.value || 0);
          const h = (value / maxValue) * plotHeight;
          const bx =
            left + i * slot + (slot - barWidth) / 2;
          const by = top + plotHeight - h;

          return (
            <g key={i}>
              <rect
                x={bx}
                y={by}
                width={barWidth}
                height={Math.max(1, h)}
                rx="4"
                fill="#7C3AED"
              >
                <title>
                  {String(p.label ?? "")}: {formatNumber(value)}
                </title>
              </rect>
              <text
                x={bx + barWidth / 2}
                y={Math.max(top + 15, by - 8)}
                textAnchor="middle"
                fontSize="10"
                fontWeight="700"
                fill="#334155"
              >
                {formatNumber(value)}
              </text>
              <text
                x={bx + barWidth / 2}
                y={top + plotHeight + 20}
                textAnchor="middle"
                fontSize="10"
                fill="#64748B"
              >
                {String(p.label ?? "").slice(0, 13)}
              </text>
            </g>
          );
        })}

        <line
          x1={left}
          x2={width - right}
          y1={top + plotHeight}
          y2={top + plotHeight}
          stroke="#334155"
          strokeWidth="1.5"
        />
        <line
          x1={left}
          x2={left}
          y1={top}
          y2={top + plotHeight}
          stroke="#334155"
          strokeWidth="1.5"
        />

        <text
          x={left + plotWidth / 2}
          y={height - 17}
          textAnchor="middle"
          fontSize="13"
          fontWeight="700"
          fill="#334155"
        >
          {human(x)}
        </text>
        <text
          x="19"
          y={top + plotHeight / 2}
          textAnchor="middle"
          fontSize="13"
          fontWeight="700"
          fill="#334155"
          transform={`rotate(-90 19 ${
            top + plotHeight / 2
          })`}
        >
          {human(y || "Record count")}
        </text>
      </svg>
    </div>
  );
}

/* ---------------- LINE ---------------- */

function BeautifulLine({
  data,
  x,
  y,
}: {
  data: Point[];
  x: string;
  y: string;
}) {
  const points = data
    .filter((d) =>
      d.value !== null &&
      d.value !== undefined &&
      Number.isFinite(Number(d.value))
    )
    .sort((a, b) => compareAxisLabels(a.label, b.label));

  if (!points.length) return <ChartEmpty />;

  const width = 1000;
  const height = 420;
  const left = 70;
  const right = 35;
  const top = 35;
  const bottom = 70;

  const values = points.map(
    (p) => Number(p.value)
  );

  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;

  const getX = (i: number) =>
    left +
    (i /
      Math.max(
        points.length - 1,
        1
      )) *
      (width - left - right);

  const getY = (value: number) =>
    height -
    bottom -
    ((value - min) /
      range) *
      (height - top - bottom);

  const line = points
    .map(
      (p, i) =>
        `${getX(i)},${getY(
          Number(p.value)
        )}`
    )
    .join(" ");



  return (
    <div className="rounded-[26px] border border-slate-200 bg-white p-4 sm:p-6">
      <div className="mb-4">
        <p className="text-xs font-black">
          {human(y)} Trend
        </p>
        <p className="mt-1 text-[11px] text-slate-400">
          X-axis: {human(x)} • Y-axis:{" "}
          {human(y)} • Aggregation: Trend
        </p>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-[330px] w-full"
      >
        {[0, 0.25, 0.5, 0.75, 1].map(
          (ratio) => {
            const yPos =
              top +
              ratio *
                (height -
                  top -
                  bottom);

            const value =
              max -
              ratio * range;

            return (
              <g key={ratio}>
                <line
                  x1={left}
                  x2={width - right}
                  y1={yPos}
                  y2={yPos}
                  stroke="#E2E8F0"
                  strokeDasharray="5 6"
                />
                <text
                  x={left - 10}
                  y={yPos + 4}
                  textAnchor="end"
                  fontSize="11"
                  fill="#94A3B8"
                >
                  {formatNumber(value)}
                </text>
              </g>
            );
          }
        )}

        <polyline
          points={line}
          fill="none"
          stroke="#059669"
          strokeWidth="5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {points.map((p, i) => (
          <circle
            key={i}
            cx={getX(i)}
            cy={getY(
              Number(p.value)
            )}
            r="5.5"
            fill="white"
            stroke="#059669"
            strokeWidth="3"
          />
        ))}

        {points.map((p, i) => {
          if (
            points.length > 12 &&
            i %
              Math.ceil(
                points.length / 8
              ) !==
              0 &&
            i !== points.length - 1
          ) {
            return null;
          }

          return (
            <text
              key={`label-${i}`}
              x={getX(i)}
              y={height - 30}
              textAnchor="middle"
              fontSize="10"
              fill="#64748B"
            >
              {String(
                p.label ?? ""
              ).slice(0, 12)}
            </text>
          );
        })}

        <text
          x={width / 2}
          y={height - 5}
          textAnchor="middle"
          fontSize="12"
          fontWeight="700"
          fill="#334155"
        >
          {human(x)}
        </text>
        <text
          x="18"
          y={height / 2}
          textAnchor="middle"
          fontSize="12"
          fontWeight="700"
          fill="#334155"
          transform={`rotate(-90 18 ${height / 2})`}
        >
          {human(y)}
        </text>
      </svg>
    </div>
  );
}

/* ---------------- HISTOGRAM ---------------- */

function BeautifulHistogram({
  data,
  column,
}: {
  data: Point[];
  column: string;
}) {
  const points = data.filter((d) =>
    Number.isFinite(Number(d.count))
  );

  if (!points.length) return <ChartEmpty />;

  const width = 1000;
  const height = 430;
  const left = 78;
  const right = 28;
  const top = 28;
  const bottom = 78;
  const plotWidth = width - left - right;
  const plotHeight = height - top - bottom;

  const counts = points.map((p) => Number(p.count || 0));
  const maxCount = Math.max(...counts, 1);
  const xMin = Number(points[0]?.binStart ?? 0);
  const xMax = Number(points[points.length - 1]?.binEnd ?? xMin + 1);
  const xRange = xMax - xMin || 1;

  const x = (value: number) =>
    left + ((value - xMin) / xRange) * plotWidth;
  const y = (count: number) =>
    top + plotHeight - (count / maxCount) * plotHeight;

  const yTicks = [0, 0.25, 0.5, 0.75, 1];
  const xTicks = Array.from({ length: Math.min(6, points.length + 1) }, (_, i) =>
    xMin + (xRange * i) / Math.max(Math.min(5, points.length), 1)
  );

  return (
    <div className="rounded-[26px] border border-slate-200 bg-white p-5 sm:p-6">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm font-black">
            {human(column)} Distribution
          </p>
          <p className="mt-1 text-[11px] text-slate-400">
            Histogram • {points.length} bins
          </p>
        </div>
        <div className="rounded-xl bg-indigo-50 px-3 py-2 text-[10px] font-black text-indigo-700">
          {points.length} bins
        </div>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-[330px] w-full sm:h-[390px]"
        role="img"
        aria-label={`${human(column)} histogram`}
      >
        {yTicks.map((ratio) => {
          const count = ratio * maxCount;
          const yPos = y(count);
          return (
            <g key={`y-${ratio}`}>
              <line
                x1={left}
                x2={width - right}
                y1={yPos}
                y2={yPos}
                stroke="#E2E8F0"
                strokeDasharray="4 5"
              />
              <text
                x={left - 12}
                y={yPos + 4}
                textAnchor="end"
                fontSize="11"
                fill="#64748B"
              >
                {Math.round(count).toLocaleString()}
              </text>
            </g>
          );
        })}

        {points.map((p, i) => {
          const start = Number(p.binStart ?? xMin);
          const end = Number(p.binEnd ?? start);
          const count = Number(p.count || 0);
          const barX = x(start) + 2;
          const barWidth = Math.max(4, x(end) - x(start) - 4);
          const barY = y(count);
          return (
            <rect
              key={i}
              x={barX}
              y={barY}
              width={barWidth}
              height={Math.max(0, top + plotHeight - barY)}
              rx="5"
              fill="#0F766E"
            >
              <title>
                {formatNumber(start)} – {formatNumber(end)}: {count.toLocaleString()} records
              </title>
            </rect>
          );
        })}

        <line
          x1={left}
          x2={width - right}
          y1={top + plotHeight}
          y2={top + plotHeight}
          stroke="#334155"
          strokeWidth="1.5"
        />
        <line
          x1={left}
          x2={left}
          y1={top}
          y2={top + plotHeight}
          stroke="#334155"
          strokeWidth="1.5"
        />

        {xTicks.map((value, i) => {
          const xPos = x(value);
          return (
            <g key={`x-${i}`}>
              <line
                x1={xPos}
                x2={xPos}
                y1={top + plotHeight}
                y2={top + plotHeight + 6}
                stroke="#334155"
              />
              <text
                x={xPos}
                y={top + plotHeight + 22}
                textAnchor="middle"
                fontSize="10"
                fill="#64748B"
              >
                {formatNumber(value)}
              </text>
            </g>
          );
        })}

        <text
          x={left + plotWidth / 2}
          y={height - 16}
          textAnchor="middle"
          fontSize="13"
          fontWeight="700"
          fill="#334155"
        >
          {human(column)}
        </text>

        <text
          x="18"
          y={top + plotHeight / 2}
          textAnchor="middle"
          fontSize="13"
          fontWeight="700"
          fill="#334155"
          transform={`rotate(-90 18 ${top + plotHeight / 2})`}
        >
          Frequency
        </text>
      </svg>

      <div className="mt-3 grid grid-cols-3 gap-2">
        <StatBadge label="Bins" value={String(points.length)} />
        <StatBadge label="Highest frequency" value={maxCount.toLocaleString()} />
        <StatBadge label="Range" value={`${formatNumber(xMin)}–${formatNumber(xMax)}`} />
      </div>
    </div>
  );
}

/* ---------------- SCATTER ---------------- */

function BeautifulScatter({
  data,
  x,
  y,
}: {
  data: Point[];
  x: string;
  y: string;
}) {
  const points = data
    .filter(
      (p) =>
        Number.isFinite(Number(p.x)) &&
        Number.isFinite(Number(p.y))
    )
    .slice(0, 1500);

  if (!points.length) return <ChartEmpty />;

  const width = 1000;
  const height = 440;
  const left = 75;
  const right = 35;
  const top = 30;
  const bottom = 70;

  const xs = points.map(
    (p) => Number(p.x)
  );
  const ys = points.map(
    (p) => Number(p.y)
  );

  const minX = Math.min(...xs);
  const maxX = Math.max(
    ...xs,
    minX + 1
  );

  const minY = Math.min(...ys);
  const maxY = Math.max(
    ...ys,
    minY + 1
  );

  const px = (value: number) =>
    left +
    ((value - minX) /
      (maxX - minX)) *
      (width - left - right);

  const py = (value: number) =>
    height -
    bottom -
    ((value - minY) /
      (maxY - minY)) *
      (height - top - bottom);

  return (
    <div className="rounded-[26px] border border-slate-200 bg-white p-5 sm:p-6">
      <div className="mb-5">
        <p className="text-sm font-black">
          {human(x)} vs {human(y)}
        </p>
        <p className="mt-1 text-[11px] text-slate-400">
          X-axis: {human(x)} • Y-axis:{" "}
          {human(y)} • Each dot = one observation
        </p>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-[340px] w-full"
      >
        {[0, 0.25, 0.5, 0.75, 1].map(
          (ratio) => {
            const gy =
              top +
              ratio *
                (height -
                  top -
                  bottom);

            const yValue =
              maxY -
              ratio *
                (maxY - minY);

            return (
              <g key={ratio}>
                <line
                  x1={left}
                  x2={width - right}
                  y1={gy}
                  y2={gy}
                  stroke="#E2E8F0"
                  strokeDasharray="5 6"
                />
                <text
                  x={left - 10}
                  y={gy + 4}
                  textAnchor="end"
                  fontSize="11"
                  fill="#94A3B8"
                >
                  {formatNumber(yValue)}
                </text>
              </g>
            );
          }
        )}

        {points.map((p, i) => (
          <circle
            key={i}
            cx={px(Number(p.x))}
            cy={py(Number(p.y))}
            r="5"
            fill="#EA580C"
          />
        ))}

        <text
          x={width / 2}
          y={height - 15}
          textAnchor="middle"
          fontSize="12"
          fontWeight="700"
          fill="#475569"
        >
          {human(x)}
        </text>

        <text
          x="18"
          y={height / 2}
          textAnchor="middle"
          fontSize="12"
          fontWeight="700"
          fill="#475569"
          transform={`rotate(-90 18 ${
            height / 2
          })`}
        >
          {human(y)}
        </text>

        <text
          x={left}
          y={height - 35}
          fontSize="10"
          fill="#94A3B8"
        >
          {formatNumber(minX)}
        </text>

        <text
          x={width - right}
          y={height - 35}
          textAnchor="end"
          fontSize="10"
          fill="#94A3B8"
        >
          {formatNumber(maxX)}
        </text>
      </svg>

      <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
        <StatBadge
          label="Observations"
          value={points.length.toLocaleString()}
        />
        <StatBadge
          label="X range"
          value={`${formatNumber(
            minX
          )}–${formatNumber(maxX)}`}
        />
        <StatBadge
          label="Y range"
          value={`${formatNumber(
            minY
          )}–${formatNumber(maxY)}`}
        />
        <StatBadge
          label="Chart"
          value="Scatter"
        />
      </div>
    </div>
  );
}

/* ---------------- DONUT ---------------- */
function BeautifulDonut({
  data,
  title,
}: {
  data: Point[];
  title: string;
}) {
  const points = data
    .filter(
      (p) =>
        Number(p.value || 0) > 0
    )
    .sort(
      (a, b) =>
        Number(b.value || 0) -
        Number(a.value || 0)
    )
    .slice(0, 6);

  const total = points.reduce(
    (sum, p) =>
      sum + Number(p.value || 0),
    0
  );

  if (!points.length) return <ChartEmpty />;

  let angle = -90;

  const polar = (
    deg: number,
    radius: number
  ) => ({
    x:
      150 +
      radius *
        Math.cos(
          ((deg - 90) *
            Math.PI) /
            180
        ),
    y:
      150 +
      radius *
        Math.sin(
          ((deg - 90) *
            Math.PI) /
            180
        ),
  });

  const arcPath = (
    start: number,
    end: number
  ) => {
    const a = polar(end, 110);
    const b = polar(start, 110);

    return `M150 150 L${a.x} ${a.y} A110 110 0 ${
      end - start > 180
        ? 1
        : 0
    } 0 ${b.x} ${b.y} Z`;
  };

  return (
    <div className="rounded-[26px] border border-slate-200 bg-white p-5 sm:p-6">
      <div className="mb-5">
        <p className="text-sm font-black">
          {title}
        </p>
        <p className="mt-1 text-[11px] text-slate-400">
          Share of displayed categories • Total:
          {total.toLocaleString()}
        </p>
      </div>

      <div className="flex flex-col items-center gap-7 md:flex-row">
        <svg
          viewBox="0 0 300 300"
          className="h-64 w-64 shrink-0"
        >
          {points.map((p, i) => {
            const amount =
              (Number(p.value || 0) /
                total) *
              360;

            const start = angle;
            const end =
              angle + amount;

            angle = end;

            return (
              <path
                key={i}
                d={arcPath(
                  start,
                  end
                )}
                fill="#DB2777"
                stroke="white"
                strokeWidth="3"
              />
            );
          })}

          <circle
            cx="150"
            cy="150"
            r="65"
            fill="white"
          />

          <text
            x="150"
            y="146"
            textAnchor="middle"
            fontSize="24"
            fontWeight="900"
            fill="#0F172A"
          >
            {total.toLocaleString()}
          </text>

          <text
            x="150"
            y="167"
            textAnchor="middle"
            fontSize="11"
            fill="#94A3B8"
          >
            records
          </text>
        </svg>

        <div className="w-full space-y-2">
          {points.map((p, i) => {
            const pct =
              (Number(p.value || 0) /
                total) *
              100;

            return (
              <div
                key={i}
                className="flex items-center gap-3 rounded-xl bg-white px-3 py-2 shadow-sm"
              >
                <span
                  className="h-3 w-3 rounded-full"
                  style={{
                    background: "#DB2777",
                  }}
                />

                <span className="min-w-0 flex-1 truncate text-xs font-bold">
                  {p.label}
                </span>

                <b className="text-xs">
                  {pct.toFixed(1)}%
                </b>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/* ============================================================
   DASHBOARD CARD
============================================================ */

function DashboardCard({
  chart,
  result,
  loading,
  onRemove,
}: {
  chart: DashboardChart;
  result?: QueryResult;
  loading: boolean;
  onRemove: () => void;
}) {
  return (
    <article className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
      <div className="flex items-start justify-between border-b border-slate-100 p-5">
        <div className="flex items-start gap-3">
          <ChartIcon type={chart.type} />
          <div>
            <h3 className="font-black">
              {chart.title}
            </h3>
            <p className="mt-1 text-[11px] text-slate-400">
              {chartTypeLabel(chart)}
            </p>
          </div>
        </div>

        <button
          onClick={onRemove}
          className="rounded-xl p-2 text-slate-300 hover:bg-red-50 hover:text-red-600"
        >
          <Trash2 size={16} />
        </button>
      </div>

      <div className="p-5">
        {loading ? (
          <div className="flex h-72 items-center justify-center rounded-2xl bg-slate-50">
            <RefreshCw
              size={28}
              className="animate-spin text-indigo-500"
            />
          </div>
        ) : result?.success ? (
          <BeautifulChart
            chart={chart}
            result={result}
          />
        ) : (
          <ChartEmpty />
        )}

        {chart.insight && (
          <div className="mt-4 rounded-2xl bg-indigo-50 p-4">
            <p className="text-[10px] font-black tracking-[0.15em] text-indigo-600">
              NEXORA INSIGHT
            </p>
            <p className="mt-2 text-xs font-semibold leading-5 text-slate-600">
              {chart.insight}
            </p>
          </div>
        )}
      </div>
    </article>
  );
}

/* ============================================================
   FILTER PANEL
============================================================ */

function FilterPanel({
  analytics,
  filters,
  setFilters,
  onApply,
  onClear,
  filtering,
}: any) {
  const categorical =
    analytics.columns.filter(
      (c: Column) =>
        c.type === "categorical"
    );

  const numeric =
    analytics.columns.filter(
      (c: Column) =>
        c.type === "numeric"
    );

  return (
    <div className="mt-4 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-[10px] font-black tracking-[0.16em] text-slate-400">
            EXPLORE
          </p>
          <h3 className="mt-1 text-lg font-black">
            Interactive filters
          </h3>
        </div>

        <div className="flex gap-2">
          <button
            onClick={onClear}
            className="inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-xs font-black"
          >
            <RotateCcw size={14} />
            Clear
          </button>

          <button
            onClick={onApply}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-black text-white"
          >
            <Filter size={14} />
            {filtering
              ? "Updating..."
              : "Apply"}
          </button>
        </div>
      </div>

      <div className="mt-5 grid gap-4 lg:grid-cols-2">
        {categorical.map(
          (column: Column) => {
            const options =
              analytics.capabilities
                ?.filter_options?.[
                column.name
              ] ||
              column.top_categories?.map(
                (x) => x.value
              ) ||
              [];

            const selected =
              Array.isArray(
                filters[
                  column.name
                ]
              )
                ? filters[
                    column.name
                  ]
                : [];

            return (
              <div
                key={column.name}
                className="rounded-2xl border border-slate-200 p-4"
              >
                <b className="text-sm">
                  {human(column.name)}
                </b>

                <div className="mt-3 max-h-36 space-y-1 overflow-auto">
                  {options
                    .slice(0, 50)
                    .map(
                      (
                        option: string
                      ) => (
                        <label
                          key={option}
                          className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-xs font-semibold hover:bg-slate-50"
                        >
                          <input
                            type="checkbox"
                            checked={selected.includes(
                              option
                            )}
                            onChange={(
                              e
                            ) => {
                              const next =
                                e
                                  .target
                                  .checked
                                  ? [
                                      ...selected,
                                      option,
                                    ]
                                  : selected.filter(
                                      (
                                        v: string
                                      ) =>
                                        v !==
                                        option
                                    );

                              setFilters(
                                (
                                  p: any
                                ) => ({
                                  ...p,
                                  [column.name]:
                                    next,
                                })
                              );
                            }}
                          />
                          {option}
                        </label>
                      )
                    )}
                </div>
              </div>
            );
          }
        )}

        {numeric.map(
          (column: Column) => {
            const range =
              analytics.capabilities
                ?.numeric_ranges?.[
                column.name
              ] || {
                min:
                  column.statistics
                    ?.minimum ??
                  null,
                max:
                  column.statistics
                    ?.maximum ??
                  null,
              };

            const value =
              filters[
                column.name
              ] || {};

            return (
              <div
                key={column.name}
                className="rounded-2xl border border-slate-200 p-4"
              >
                <b className="text-sm">
                  {human(column.name)}
                </b>

                <p className="mt-1 text-[11px] text-slate-400">
                  {formatNumber(
                    range.min
                  )}{" "}
                  to{" "}
                  {formatNumber(
                    range.max
                  )}
                </p>

                <div className="mt-3 grid grid-cols-2 gap-3">
                  <input
                    type="number"
                    placeholder="Minimum"
                    value={
                      value.min ??
                      ""
                    }
                    onChange={(e) =>
                      setFilters(
                        (
                          p: any
                        ) => ({
                          ...p,
                          [column.name]:
                            {
                              ...value,
                              min:
                                e
                                  .target
                                  .value ===
                                ""
                                  ? undefined
                                  : Number(
                                      e
                                        .target
                                        .value
                                    ),
                            },
                        })
                      )
                    }
                    className="rounded-xl border px-3 py-2.5 text-xs outline-none focus:border-indigo-400"
                  />

                  <input
                    type="number"
                    placeholder="Maximum"
                    value={
                      value.max ??
                      ""
                    }
                    onChange={(e) =>
                      setFilters(
                        (
                          p: any
                        ) => ({
                          ...p,
                          [column.name]:
                            {
                              ...value,
                              max:
                                e
                                  .target
                                  .value ===
                                ""
                                  ? undefined
                                  : Number(
                                      e
                                        .target
                                        .value
                                    ),
                            },
                        })
                      )
                    }
                    className="rounded-xl border px-3 py-2.5 text-xs outline-none focus:border-indigo-400"
                  />
                </div>
              </div>
            );
          }
        )}
      </div>
    </div>
  );
}

/* ============================================================
   BUILDER
============================================================ */

function Builder({
  chartType,
  setChartType,
  x,
  setX,
  y,
  setY,
  aggregation,
  setAggregation,
  analytics,
  add,
  smart,
}: any) {
  const numeric =
    analytics.columns.filter(
      (c: Column) =>
        c.type === "numeric"
    );

  const categorical =
    analytics.columns.filter(
      (c: Column) =>
        c.type === "categorical"
    );

  const xOptions =
    chartType === "scatter" ||
    chartType === "histogram"
      ? numeric
      : chartType === "pie"
      ? analytics.columns.filter(
          (c: Column) => c.type !== "numeric"
        )
      : [
          ...categorical,
          ...analytics.columns.filter(
            (c: Column) => c.type === "date"
          ),
          ...numeric,
        ];

  return (
    <div className="mt-4 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="grid gap-5 lg:grid-cols-4">
        <Select
          label="Chart type"
          value={chartType}
          onChange={(next: ChartType) => {
            setChartType(next);

            if (
              next === "histogram" ||
              next === "scatter"
            ) {
              setX(numeric[0]?.name || "");
              setY(
                numeric[1]?.name ||
                numeric[0]?.name ||
                ""
              );
            } else if (next === "pie") {
              const firstCategory = analytics.columns.find(
                (c: Column) => c.type !== "numeric"
              );
              setX(firstCategory?.name || "");
              setY("");
            } else {
              setX(
                categorical[0]?.name ||
                analytics.columns.find(
                  (c: Column) => c.type === "date"
                )?.name ||
                numeric[0]?.name ||
                ""
              );
              setY(numeric[0]?.name || "");
            }
          }}
          options={[
            ["bar", "Bar — comparison"],
            ["line", "Line — trend"],
            [
              "histogram",
              "Histogram — distribution",
            ],
            [
              "scatter",
              "Scatter — relationship",
            ],
            ["pie", "Donut — share"],
          ]}
        />

        <Select
          label={
            chartType === "histogram"
              ? "Value / X-axis"
              : "X-axis"
          }
          value={x}
          onChange={setX}
          options={xOptions.map(
            (c: Column) => [
              c.name,
              human(c.name),
            ]
          )}
        />

        {chartType !== "histogram" &&
          chartType !== "pie" && (
            <Select
              label="Y-axis / measure"
              value={y}
              onChange={setY}
              options={numeric.map(
                (c: Column) => [
                  c.name,
                  human(c.name),
                ]
              )}
            />
          )}

        {chartType !== "histogram" &&
          chartType !== "pie" &&
          chartType !== "scatter" && (
            <Select
              label="Aggregation"
              value={aggregation}
              onChange={setAggregation}
              options={[
                ["count", "Count"],
                ["average", "Average"],
                ["sum", "Sum / Total"],
                ["minimum", "Minimum"],
                ["maximum", "Maximum"],
              ]}
            />
          )}
      </div>

      <div className="mt-5 flex flex-wrap gap-2">
        <button
          onClick={() =>
            add()
          }
          disabled={!x}
          className="rounded-xl bg-indigo-600 px-5 py-3 text-sm font-black text-white disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Plus
            size={16}
            className="mr-2 inline"
          />
          Add chart
        </button>

        <button
          onClick={smart}
          className="rounded-xl border border-indigo-200 bg-indigo-50 px-5 py-3 text-sm font-black text-indigo-700"
        >
          <Sparkles
            size={16}
            className="mr-2 inline"
          />
          Build smart dashboard
        </button>
      </div>
    </div>
  );
}

/* ============================================================
   SMALL COMPONENTS
============================================================ */

function Select({
  label,
  value,
  onChange,
  options,
}: any) {
  return (
    <label>
      <span className="mb-2 block text-[10px] font-black tracking-wide text-slate-500">
        {label}
      </span>

      <div className="relative">
        <select
          value={value}
          onChange={(e) =>
            onChange(
              e.target.value
            )
          }
          className="w-full appearance-none rounded-xl border border-slate-200 bg-white px-3 py-3 pr-8 text-sm font-semibold outline-none focus:border-indigo-400"
        >
          {options.map(
            (o: string[]) => (
              <option
                key={o[0]}
                value={o[0]}
              >
                {o[1]}
              </option>
            )
          )}
        </select>

        <ChevronDown
          size={15}
          className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400"
        />
      </div>
    </label>
  );
}

function InfoPill({
  icon,
  text,
}: any) {
  return (
    <span className="inline-flex items-center gap-2 rounded-xl bg-white px-3.5 py-2.5 text-xs font-black text-slate-500">
      {icon}
      {text}
    </span>
  );
}

function ChartIcon({
  type,
}: {
  type: ChartType;
}) {
  const Icon =
    type === "scatter"
      ? ScatterChart
      : type === "line"
      ? LineChart
      : type === "histogram"
      ? Activity
      : BarChart3;

  return (
    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
      <Icon size={18} />
    </div>
  );
}

function ConfigCard({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
    <div className="rounded-2xl border border-slate-100 bg-slate-50 p-3">
      <p className="text-[9px] font-black tracking-wide text-slate-400">
        {label}
      </p>
      <p className="mt-1 truncate text-xs font-black text-slate-700">
        {value}
      </p>
    </div>
  );
}

function MiniStat({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-center justify-between border-b border-indigo-100 pb-3 last:border-0 last:pb-0">
      <span className="text-xs text-slate-500">
        {label}
      </span>
      <b className="text-xs">
        {value}
      </b>
    </div>
  );
}

function StatBadge({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
    <div className="rounded-xl border border-slate-100 bg-white p-3">
      <p className="text-[9px] font-black tracking-wide text-slate-400">
        {label}
      </p>
      <p className="mt-1 truncate text-xs font-black text-slate-700">
        {value}
      </p>
    </div>
  );
}

function Kpi({
  icon,
  label,
  value,
  help,
}: any) {
  return (
    <div className="bg-white p-5">
      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
        {icon}
      </div>
      <p className="mt-4 text-[10px] font-black tracking-wide text-slate-400">
        {label}
      </p>
      <p className="mt-1 text-2xl font-black">
        {value}
      </p>
      <p className="mt-1 text-[11px] text-slate-400">
        {help}
      </p>
    </div>
  );
}

function ChartEmpty() {
  return (
    <div className="flex h-72 items-center justify-center rounded-3xl border border-dashed border-slate-200 bg-slate-50 text-center">
      <div>
        <BarChart3
          size={35}
          className="mx-auto text-slate-300"
        />
        <p className="mt-3 text-xs font-bold text-slate-400">
          No visualization data available.
        </p>
      </div>
    </div>
  );
}

/* ============================================================
   HELPERS
============================================================ */

function normalizeQueryResult(payload: any): QueryResult {
  const candidate = payload?.result ?? payload?.data ?? payload;
  const rawRows = Array.isArray(candidate) ? candidate : candidate?.data;
  const rows = Array.isArray(rawRows) ? rawRows : [];
  const normalized = rows.map((row: any) => ({
    ...row,
    label: row?.label ?? row?.category ?? row?.x_label ?? row?.bin_label ?? "",
    value: row?.value ?? row?.aggregate ?? row?.y_value ?? row?.sum ?? row?.average ?? null,
    count: row?.count ?? row?.frequency ?? row?.record_count ?? null,
    x: row?.x ?? row?.x_value ?? null,
    y: row?.y ?? row?.y_value ?? null,
    binStart: row?.binStart ?? row?.bin_start ?? row?.start ?? null,
    binEnd: row?.binEnd ?? row?.bin_end ?? row?.end ?? null,
  }));

  return {
    success: Boolean(payload?.success ?? candidate?.success ?? rows.length),
    data: normalized,
    total_rows: Number(candidate?.total_rows ?? payload?.total_rows ?? 0),
    filtered_rows: Number(candidate?.filtered_rows ?? payload?.filtered_rows ?? candidate?.total_rows ?? payload?.total_rows ?? 0),
    returned_rows: Number(candidate?.returned_rows ?? payload?.returned_rows ?? normalized.length),
    limited: Boolean(candidate?.limited ?? payload?.limited ?? false),
    groups_found: Number(candidate?.groups_found ?? payload?.groups_found ?? normalized.length),
  };
}

function pearsonCorrelation(points: Point[]): number | null {
  const pairs = points
    .map((point) => [Number(point.x), Number(point.y)] as const)
    .filter(([x, y]) => Number.isFinite(x) && Number.isFinite(y));
  if (pairs.length < 2) return null;

  const meanX = pairs.reduce((sum, pair) => sum + pair[0], 0) / pairs.length;
  const meanY = pairs.reduce((sum, pair) => sum + pair[1], 0) / pairs.length;
  let numerator = 0;
  let sumX = 0;
  let sumY = 0;
  for (const [x, y] of pairs) {
    const dx = x - meanX;
    const dy = y - meanY;
    numerator += dx * dy;
    sumX += dx * dx;
    sumY += dy * dy;
  }
  const denominator = Math.sqrt(sumX * sumY);
  return denominator === 0 ? null : numerator / denominator;
}

function sanitizeFilters(filters: Record<string, any> = {}) {
  const cleaned: Record<string, any> = {};

  for (const [column, rawValue] of Object.entries(filters)) {
    if (Array.isArray(rawValue)) {
      if (rawValue.length > 0) cleaned[column] = rawValue;
      continue;
    }

    if (rawValue && typeof rawValue === "object") {
      const range: Record<string, number> = {};
      if (rawValue.min !== undefined && rawValue.min !== null && rawValue.min !== "") {
        range.min = Number(rawValue.min);
      }
      if (rawValue.max !== undefined && rawValue.max !== null && rawValue.max !== "") {
        range.max = Number(rawValue.max);
      }
      if (Object.keys(range).length > 0) cleaned[column] = range;
      continue;
    }

    if (rawValue !== undefined && rawValue !== null && rawValue !== "") {
      cleaned[column] = rawValue;
    }
  }

  return cleaned;
}

function compareAxisLabels(a?: string, b?: string) {
  const left = String(a ?? "").trim();
  const right = String(b ?? "").trim();

  if (left === right) return 0;

  const leftNumber = Number(left);
  const rightNumber = Number(right);
  if (left !== "" && right !== "" && Number.isFinite(leftNumber) && Number.isFinite(rightNumber)) {
    return leftNumber - rightNumber;
  }

  const leftDate = Date.parse(left);
  const rightDate = Date.parse(right);
  if (Number.isFinite(leftDate) && Number.isFinite(rightDate)) {
    return leftDate - rightDate;
  }

  return left.localeCompare(right, undefined, {
    numeric: true,
    sensitivity: "base",
  });
}

function human(value: string) {
  return String(value || "")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(
      /^./,
      (c) => c.toUpperCase()
    );
}

function capitalize(value: string) {
  return value
    ? value.charAt(0).toUpperCase() +
        value.slice(1)
    : value;
}

function formatNumber(
  value:
    | number
    | null
    | undefined
) {
  if (
    value == null ||
    !Number.isFinite(value)
  )
    return "—";

  return value.toLocaleString(
    undefined,
    {
      maximumFractionDigits: 2,
    }
  );
}

function formatAggregation(
  value: Aggregation
) {
  switch (value) {
    case "average":
      return "Average";
    case "sum":
      return "Sum";
    case "minimum":
      return "Minimum";
    case "maximum":
      return "Maximum";
    default:
      return "Count";
  }
}

function chartTitle(
  type: ChartType,
  x: string,
  y: string,
  aggregation: Aggregation
) {
  if (type === "histogram")
    return `${human(x)} Distribution`;

  if (type === "scatter")
    return `${human(x)} vs ${human(y)}`;

  if (type === "pie")
    return `${human(x)} Share`;

  return y
    ? `${formatAggregation(
        aggregation
      )} ${human(y)} by ${human(x)}`
    : `Records by ${human(x)}`;
}

function chartTypeLabel(
  chart: DashboardChart
) {
  if (chart.type === "histogram") {
    return `X-axis: ${human(
      chart.xColumn
    )} • Y-axis: Frequency • Bins`;
  }

  if (chart.type === "scatter") {
    return `X-axis: ${human(
      chart.xColumn
    )} • Y-axis: ${human(
      chart.yColumn
    )} • Observation-level`;
  }

  if (chart.type === "pie") {
    return `Category: ${human(chart.xColumn)} • Measure: Record count`;
  }

  return `X-axis: ${human(
    chart.xColumn
  )} • Y-axis: ${
    chart.yColumn
      ? human(chart.yColumn)
      : "Record count"
  } • ${formatAggregation(
    chart.aggregation
  )}`;
}

function makeId() {
  return `${Date.now()}-${Math.random()
    .toString(36)
    .slice(2)}`;
}

function makePythonCode(
  chart: DashboardChart
) {
  return `import pandas as pd
import matplotlib.pyplot as plt

df = pd.read_csv("your_dataset.csv")

x_column = ${JSON.stringify(
    chart.xColumn
  )}
y_column = ${JSON.stringify(
    chart.yColumn
  )}
chart_type = ${JSON.stringify(
    chart.type
  )}
aggregation = ${JSON.stringify(
    chart.aggregation
  )}

# Nexora analysis configuration
print("Chart:", chart_type)
print("X-axis:", x_column)
print("Y-axis:", y_column or "Record count")
print("Aggregation:", aggregation)

# Continue the analysis with your dataset.`;
}
