"use client";

import WorkspaceShell from "@/components/WorkspaceShell";
import { nexoraApi } from "@/lib/endpoint";
import { useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import axios from "axios";
import {
  ArrowLeft,
  Brain,
  Database,
  Target,
  Sparkles,
  Play,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  ChevronDown,
  BarChart3,
  TrendingUp,
  Activity,
  Layers3,
  SlidersHorizontal,
  ShieldCheck,
  Zap,
  FileText,
  Download,
  Rocket,
  CircleHelp,
} from "lucide-react";

const API = nexoraApi;

type Column = {
  name: string;
  type: string;
  total_values: number;
  valid_values: number;
  missing_values: number;
  unique_values: number;
  statistics?: {
    mean?: number | null;
    median?: number | null;
    minimum?: number | null;
    maximum?: number | null;
    standard_deviation?: number | null;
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
};

type ModelResult = {
  model_name?: string;
  task_type?: string;

  metrics?: {
    accuracy?: number;
    precision?: number;
    recall?: number;
    f1_score?: number;

    r2?: number;
    mae?: number;
    mse?: number;
    rmse?: number;
  };

  train_rows?: number;
  test_rows?: number;

  feature_importance?: {
    feature: string;
    importance: number;
  }[];

  prediction?: any;

  message?: string;
};

export default function MLPage() {
  const params = useParams();
  const router = useRouter();

  const id = params?.id;

  const [analytics, setAnalytics] =
    useState<AnalyticsResponse | null>(null);

  const [loading, setLoading] = useState(true);

  const [error, setError] = useState("");

  const [target, setTarget] = useState("");

  const [features, setFeatures] = useState<string[]>([]);

  const [taskType, setTaskType] =
    useState<"auto" | "classification" | "regression">(
      "auto"
    );

  const [testSize, setTestSize] = useState(20);

  const [modelStrategy, setModelStrategy] =
    useState<"automatic" | "manual">("automatic");

  const [selectedModel, setSelectedModel] =
    useState("Random Forest");

  const [training, setTraining] = useState(false);

  const [trained, setTrained] = useState(false);

  const [result, setResult] =
    useState<ModelResult | null>(null);

  const [activeSection, setActiveSection] =
    useState("setup");

  const [predictionValues, setPredictionValues] =
    useState<Record<string, string>>({});

  const [predicting, setPredicting] =
    useState(false);

  const [prediction, setPrediction] =
    useState<any>(null);

  const [showAdvanced, setShowAdvanced] =
    useState(false);

  const getToken = () => {
    if (typeof window === "undefined") {
      return null;
    }

    return localStorage.getItem("token");
  };

  async function loadAnalytics() {
    try {
      setLoading(true);
      setError("");

      const token = getToken();

      if (!token) {
        router.replace("/login");
        return;
      }

      if (!id) {
        throw new Error("Dataset ID is missing.");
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

      const columns: Column[] =
        response.data.columns || [];

      const usable = columns.filter(
        (column) =>
          column.type === "numeric" ||
          column.type === "categorical"
      );

      const suggestedTarget = usable.find(c=>/^(target|label|outcome|class|churn)$/i.test(c.name)) || usable.find(c=>/^revenue$/i.test(c.name)) ||
        usable.find((column) =>
          /target|label|price|salary|income|revenue|profit|churn|status|class|outcome|score/i.test(
            column.name
          )
        );

      const defaultTarget =
        suggestedTarget?.name ||
        usable[usable.length - 1]?.name ||
        "";

      setTarget(defaultTarget);

      const defaultFeatures = usable
        .filter(
          (column) =>
            column.name !== defaultTarget
        )
        .slice(0, 8)
        .map((column) => column.name);

      setFeatures(defaultFeatures);
    } catch (err: any) {
      console.error("ML analytics error:", err);

      setError(
        err?.response?.data?.message ||
          err?.message ||
          "Unable to load dataset information."
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (id) {
      loadAnalytics();
    }
  }, [id]);

  const columns = analytics?.columns || [];

  const usableColumns = useMemo(
    () =>
      columns.filter(
        (column) =>
          column.type === "numeric" ||
          column.type === "categorical"
      ),
    [columns]
  );

  const numericColumns = useMemo(
    () =>
      columns.filter(
        (column) => column.type === "numeric"
      ),
    [columns]
  );

  const categoricalColumns = useMemo(
    () =>
      columns.filter(
        (column) =>
          column.type === "categorical"
      ),
    [columns]
  );

  const targetColumn = useMemo(
    () =>
      columns.find(
        (column) => column.name === target
      ),
    [columns, target]
  );

  const inferredTask = useMemo(() => {
    if (!targetColumn) {
      return "unknown";
    }

    if (
      targetColumn.type === "categorical"
    ) {
      return "classification";
    }

    if (
      targetColumn.type === "numeric"
    ) {
      const unique =
        targetColumn.unique_values || 0;

      if (
        unique <= 10 &&
        analytics?.overview.rows &&
        unique <
          analytics.overview.rows * 0.05
      ) {
        return "classification";
      }

      return "regression";
    }

    return "unknown";
  }, [targetColumn, analytics]);

  const finalTask =
    taskType === "auto"
      ? inferredTask
      : taskType;

  const availableFeatures =
    usableColumns.filter(
      (column) =>
        column.name !== target
    );

  function toggleFeature(
    columnName: string
  ) {
    setFeatures((current) => {
      if (current.includes(columnName)) {
        return current.filter(
          (name) => name !== columnName
        );
      }

      return [...current, columnName];
    });
  }

  function selectAllFeatures() {
    setFeatures(
      availableFeatures.map(
        (column) => column.name
      )
    );
  }

  function clearFeatures() {
    setFeatures([]);
  }

  function handleTargetChange(
    value: string
  ) {
    setTarget(value);

    setFeatures((current) =>
      current.filter(
        (feature) => feature !== value
      )
    );

    setTrained(false);
    setResult(null);
    setPrediction(null);
  }

  async function trainModel() {
    try {
      setTraining(true);
      setError("");
      setTrained(false);
      setResult(null);
      setPrediction(null);

      const token = getToken();

      if (!token) {
        router.replace("/login");
        return;
      }

      if (!target) {
        throw new Error(
          "Please select a target column."
        );
      }

      if (features.length === 0) {
        throw new Error(
          "Please select at least one feature."
        );
      }

      /*
       * NEXORA ML BACKEND
       *
       * POST /api/ml/train/:id
       *
       * The backend performs the real model training.
       * We keep the request explicit so the backend receives
       * the selected target, features, task and training settings.
       */

      const response = await axios.post(
        `${API}/ml/train/${id}`,
        {
          sourceKey: analytics?.dataset.source_key,
          target,
          features,
          taskType:
            taskType === "auto"
              ? undefined
              : taskType,
          testSize: testSize / 100,
          modelStrategy,
          selectedModel,
        },
        {
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type":
              "application/json",
          },
        }
      );

      if (!response.data?.success) {
        throw new Error(
          response.data?.message ||
            "Model training failed."
        );
      }

      setResult(
        response.data.result ||
          response.data
      );

      setTrained(true);
      setActiveSection("results");
    } catch (err: any) {
      console.error("❌ NEXORA ML TRAINING ERROR");
      console.error("HTTP status:", err?.response?.status);
      console.error("Backend response:", err?.response?.data);
      console.error("Request URL:", err?.config?.url);
      console.error("Request method:", err?.config?.method);
      console.error("Request payload:", err?.config?.data);
      console.error("Error message:", err?.message);

      const status = err?.response?.status;
      const backendMessage =
        err?.response?.data?.message ||
        err?.response?.data?.error;

      let message =
        backendMessage ||
        err?.message ||
        "Model training failed.";

      /*
       * Give the user a useful explanation for common backend failures.
       * The original backend response is always preferred.
       */
      if (!backendMessage && status === 404) {
        message =
          "ML training endpoint or dataset file was not found (404). " +
          "Check the backend terminal for the exact error.";
      } else if (!backendMessage && status === 401) {
        message =
          "Your login session is invalid or expired. Please log in again.";
      } else if (!backendMessage && status === 403) {
        message =
          "You are not authorized to train a model for this dataset.";
      } else if (!backendMessage && status === 500) {
        message =
          "The ML backend failed while training the model. " +
          "Check the backend terminal for the Python/model error.";
      }

      setError(
        status
          ? `HTTP ${status}: ${message}`
          : message
      );
    } finally {
      setTraining(false);
    }
  }

  async function makePrediction() {
    try {
      setPredicting(true);
      setError("");

      const token = getToken();

      if (!token) {
        router.replace("/login");
        return;
      }

      const response = await axios.post(
        `${API}/ml/predict/${id}`,
        {
          sourceKey: analytics?.dataset.source_key,
          values: predictionValues,
        },
        {
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type":
              "application/json",
          },
        }
      );

      if (!response.data?.success) {
        throw new Error(
          response.data?.message ||
            "Prediction failed."
        );
      }

      setPrediction(
        response.data.prediction
      );
    } catch (err: any) {
      console.error("❌ NEXORA ML PREDICTION ERROR");
      console.error("HTTP status:", err?.response?.status);
      console.error("Backend response:", err?.response?.data);
      console.error("Request URL:", err?.config?.url);
      console.error("Request payload:", err?.config?.data);
      console.error("Error message:", err?.message);

      const status = err?.response?.status;
      const message =
        err?.response?.data?.message ||
        err?.response?.data?.error ||
        err?.message ||
        "Prediction failed.";

      setError(
        status
          ? `HTTP ${status}: ${message}`
          : message
      );
    } finally {
      setPredicting(false);
    }
  }

  function metricValue(
    value: number | undefined,
    percentage = false
  ) {
    if (
      value === undefined ||
      value === null ||
      Number.isNaN(value)
    ) {
      return "—";
    }

    if (percentage) {
      return `${(
        Number(value) * 100
      ).toFixed(1)}%`;
    }

    return Number(value).toFixed(3);
  }

  const topImportance =
    result?.feature_importance
      ?.slice()
      .sort(
        (a, b) =>
          b.importance - a.importance
      )
      .slice(0, 8) || [];

  if (loading) {
    return (
      <div className="page">
        <div className="loading">
          <div className="spinner" />
          <h2>Preparing ML workspace</h2>
          <p>
            Nexora AI is reading your dataset
            structure...
          </p>
        </div>

        <style jsx>{styles}</style>
      </div>
    );
  }

  if (error && !analytics) {
    return (
      <div className="page">
        <div className="errorCard">
          <AlertTriangle size={32} />
          <h2>Unable to load ML workspace</h2>
          <p>{error}</p>

          <button
            className="primaryButton"
            onClick={loadAnalytics}
          >
            <RefreshCw size={17} />
            Try Again
          </button>
        </div>

        <style jsx>{styles}</style>
      </div>
    );
  }

  return (
    <WorkspaceShell title="Machine learning" eyebrow="Model studio" description={analytics?.dataset?.name} datasetId={Number(id)}>
    <div className="page">
      <div className="content">
        <p className="mb-4 text-sm font-semibold text-indigo-700">{analytics?.dataset?.source_label} · {analytics?.dataset?.original_filename}</p>
        {target.toLowerCase()==="revenue" && ["units","unit_price","discount_pct"].every(n=>columns.some(c=>c.name===n)) && <p className="mb-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">Demo target: revenue is calculated from units, price and discount in the sales sample. Use this to demonstrate regression, not to claim forecast accuracy.</p>}
        <section className="hero">
          <div>
            <div className="heroBadge">
              <Sparkles size={14} />
              Predictive Analysis
            </div>

            <h2>
              Turn your dataset into
              <span> predictions.</span>
            </h2>

            <p>
              Select what you want to predict,
              choose the information the model
              should learn from, and Nexora AI
              will train and evaluate the model.
            </p>
          </div>

          <div className="heroStats">
            <div>
              <strong>
                {analytics?.overview.rows?.toLocaleString() ||
                  "0"}
              </strong>
              <span>Rows</span>
            </div>

            <div>
              <strong>
                {analytics?.overview.columns ||
                  "0"}
              </strong>
              <span>Columns</span>
            </div>

            <div>
              <strong>
                {analytics?.overview.quality_score ??
                  "—"}
              </strong>
              <span>Data Quality</span>
            </div>
          </div>
        </section>

        {error && (
          <div className="warning">
            <AlertTriangle size={17} />
            <span>{error}</span>

            <button
              onClick={() => setError("")}
            >
              ×
            </button>
          </div>
        )}

        <div className="workspace">
          <aside className="sidebar">
            <button
              className={
                activeSection === "setup"
                  ? "navItem active"
                  : "navItem"
              }
              onClick={() =>
                setActiveSection("setup")
              }
            >
              <Target size={17} />
              <span>1. Model Setup</span>
            </button>

            <button
              className={
                activeSection === "results"
                  ? "navItem active"
                  : "navItem"
              }
              onClick={() =>
                trained &&
                setActiveSection("results")
              }
            >
              <BarChart3 size={17} />
              <span>2. Model Results</span>
            </button>

            <button
              className={
                activeSection ===
                "prediction"
                  ? "navItem active"
                  : "navItem"
              }
              onClick={() =>
                trained &&
                setActiveSection(
                  "prediction"
                )
              }
            >
              <Zap size={17} />
              <span>3. Make Prediction</span>
            </button>

            <div className="sidebarBottom">
              <div className="sidebarTip">
                <ShieldCheck size={18} />

                <div>
                  <strong>
                    Real evaluation
                  </strong>

                  <p>
                    Nexora will evaluate the
                    model on unseen test data.
                  </p>
                </div>
              </div>
            </div>
          </aside>

          <section className="mainPanel">
            {activeSection === "setup" && (
              <>
                <div className="sectionHeader">
                  <div>
                    <div className="sectionNumber">
                      STEP 01
                    </div>

                    <h3>
                      Configure your model
                    </h3>

                    <p>
                      Tell Nexora AI what you
                      want to predict.
                    </p>
                  </div>

                  <div className="autoBadge">
                    <Sparkles size={14} />
                    AI Assisted
                  </div>
                </div>

                <div className="setupGrid">
                  <div className="setupCard targetCard">
                    <div className="cardIcon target">
                      <Target size={20} />
                    </div>

                    <div className="cardTitle">
                      <h4>
                        What do you want to
                        predict?
                      </h4>

                      <p>
                        Select the target column.
                      </p>
                    </div>

                    <label>
                      Target column
                    </label>

                    <div className="selectWrap">
                      <select
                        value={target}
                        onChange={(e) =>
                          handleTargetChange(
                            e.target.value
                          )
                        }
                      >
                        <option value="">
                          Select target...
                        </option>

                        {usableColumns.map(
                          (column) => (
                            <option
                              key={column.name}
                              value={
                                column.name
                              }
                            >
                              {column.name}
                            </option>
                          )
                        )}
                      </select>

                      <ChevronDown
                        size={17}
                      />
                    </div>

                    {targetColumn && (
                      <div className="detectedInfo">
                        <div>
                          <span>
                            Column type
                          </span>

                          <strong>
                            {
                              targetColumn.type
                            }
                          </strong>
                        </div>

                        <div>
                          <span>
                            Unique values
                          </span>

                          <strong>
                            {
                              targetColumn.unique_values
                            }
                          </strong>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="setupCard taskCard">
                    <div className="cardIcon task">
                      <Layers3 size={20} />
                    </div>

                    <div className="cardTitle">
                      <h4>
                        What type of problem?
                      </h4>

                      <p>
                        Nexora can automatically
                        detect this.
                      </p>
                    </div>

                    <div className="taskOptions">
                      <button
                        className={
                          taskType === "auto"
                            ? "taskOption selected"
                            : "taskOption"
                        }
                        onClick={() =>
                          setTaskType("auto")
                        }
                      >
                        <div>
                          <Sparkles
                            size={17}
                          />
                        </div>

                        <span>
                          <strong>
                            Automatic
                          </strong>

                          <small>
                            Let Nexora detect
                            the task
                          </small>
                        </span>

                        {taskType ===
                          "auto" && (
                          <CheckCircle2
                            size={18}
                          />
                        )}
                      </button>

                      <button
                        className={
                          taskType ===
                          "regression"
                            ? "taskOption selected"
                            : "taskOption"
                        }
                        onClick={() =>
                          setTaskType(
                            "regression"
                          )
                        }
                      >
                        <div>
                          <TrendingUp
                            size={17}
                          />
                        </div>

                        <span>
                          <strong>
                            Regression
                          </strong>

                          <small>
                            Predict a numeric
                            value
                          </small>
                        </span>

                        {taskType ===
                          "regression" && (
                          <CheckCircle2
                            size={18}
                          />
                        )}
                      </button>

                      <button
                        className={
                          taskType ===
                          "classification"
                            ? "taskOption selected"
                            : "taskOption"
                        }
                        onClick={() =>
                          setTaskType(
                            "classification"
                          )
                        }
                      >
                        <div>
                          <Activity
                            size={17}
                          />
                        </div>

                        <span>
                          <strong>
                            Classification
                          </strong>

                          <small>
                            Predict a category
                          </small>
                        </span>

                        {taskType ===
                          "classification" && (
                          <CheckCircle2
                            size={18}
                          />
                        )}
                      </button>
                    </div>

                    <div className="detectedTask">
                      <span>
                        Detected problem
                      </span>

                      <strong>
                        {finalTask ===
                        "regression"
                          ? "Regression"
                          : finalTask ===
                            "classification"
                          ? "Classification"
                          : "Select a target"}
                      </strong>
                    </div>
                  </div>
                </div>

                <div className="featureSection">
                  <div className="featureHeader">
                    <div>
                      <h3>
                        Select features
                      </h3>

                      <p>
                        These columns will be
                        used by the model to
                        learn patterns.
                      </p>
                    </div>

                    <div className="featureActions">
                      <button
                        onClick={
                          selectAllFeatures
                        }
                      >
                        Select all
                      </button>

                      <button
                        onClick={
                          clearFeatures
                        }
                      >
                        Clear
                      </button>
                    </div>
                  </div>

                  <div className="featureList">
                    {availableFeatures.length ===
                    0 ? (
                      <div className="empty">
                        No usable feature
                        columns available.
                      </div>
                    ) : (
                      availableFeatures.map(
                        (column) => {
                          const selected =
                            features.includes(
                              column.name
                            );

                          return (
                            <button
                              key={
                                column.name
                              }
                              className={
                                selected
                                  ? "feature selected"
                                  : "feature"
                              }
                              onClick={() =>
                                toggleFeature(
                                  column.name
                                )
                              }
                            >
                              <div
                                className={
                                  selected
                                    ? "checkbox checked"
                                    : "checkbox"
                                }
                              >
                                {selected && (
                                  <CheckCircle2
                                    size={15}
                                  />
                                )}
                              </div>

                              <div className="featureInfo">
                                <strong>
                                  {
                                    column.name
                                  }
                                </strong>

                                <span>
                                  {
                                    column.type
                                  }
                                </span>
                              </div>

                              <span className="featureValues">
                                {
                                  column.unique_values
                                }{" "}
                                unique
                              </span>
                            </button>
                          );
                        }
                      )
                    )}
                  </div>

                  <div className="featureSummary">
                    <div>
                      <strong>
                        {features.length}
                      </strong>

                      <span>
                        features selected
                      </span>
                    </div>

                    <div>
                      <strong>
                        {numericColumns.length}
                      </strong>

                      <span>
                        numeric columns
                      </span>
                    </div>

                    <div>
                      <strong>
                        {
                          categoricalColumns.length
                        }
                      </strong>

                      <span>
                        categorical columns
                      </span>
                    </div>
                  </div>
                </div>

                <div className="advancedSection">
                  <button
                    className="advancedToggle"
                    onClick={() =>
                      setShowAdvanced(
                        !showAdvanced
                      )
                    }
                  >
                    <SlidersHorizontal
                      size={17}
                    />

                    <span>
                      Advanced training
                      settings
                    </span>

                    <ChevronDown
                      size={17}
                      className={
                        showAdvanced
                          ? "rotate"
                          : ""
                      }
                    />
                  </button>

                  {showAdvanced && (
                    <div className="advancedGrid">
                      <div>
                        <label>
                          Test data
                        </label>

                        <select
                          value={testSize}
                          onChange={(e) =>
                            setTestSize(
                              Number(
                                e.target.value
                              )
                            )
                          }
                        >
                          <option value={10}>
                            10%
                          </option>

                          <option value={20}>
                            20%
                          </option>

                          <option value={25}>
                            25%
                          </option>

                          <option value={30}>
                            30%
                          </option>
                        </select>

                        <small>
                          Data reserved for
                          final evaluation.
                        </small>
                      </div>

                      <div>
                        <label>
                          Model selection
                        </label>

                        <select
                          value={
                            modelStrategy
                          }
                          onChange={(e) =>
                            setModelStrategy(
                              e.target.value as
                                | "automatic"
                                | "manual"
                            )
                          }
                        >
                          <option value="automatic">
                            Automatic comparison
                          </option>

                          <option value="manual">
                            Choose manually
                          </option>
                        </select>
                      </div>

                      {modelStrategy ===
                        "manual" && (
                        <div>
                          <label>
                            Algorithm
                          </label>

                          <select
                            value={
                              selectedModel
                            }
                            onChange={(e) =>
                              setSelectedModel(
                                e.target.value
                              )
                            }
                          >
                            <option>
                              Random Forest
                            </option>

                            <option>
                              Linear Regression
                            </option>

                            <option>
                              Logistic Regression
                            </option>

                            <option>
                              Gradient Boosting
                            </option>
                          </select>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                <div className="trainArea">
                  <div className="trainExplanation">
                    <ShieldCheck size={19} />

                    <div>
                      <strong>
                        Nexora will evaluate
                        unseen data
                      </strong>

                      <p>
                        Accuracy and other
                        metrics will come from
                        the test set, not from
                        invented values.
                      </p>
                    </div>
                  </div>

                  <button
                    className="trainButton"
                    disabled={
                      training ||
                      !target ||
                      features.length === 0
                    }
                    onClick={trainModel}
                  >
                    {training ? (
                      <>
                        <span className="buttonSpinner" />
                        Training model...
                      </>
                    ) : (
                      <>
                        <Play
                          size={18}
                          fill="currentColor"
                        />
                        Train Model
                      </>
                    )}
                  </button>
                </div>
              </>
            )}

            {activeSection ===
              "results" && (
              <>
                <div className="sectionHeader">
                  <div>
                    <div className="sectionNumber">
                      STEP 02
                    </div>

                    <h3>
                      Model performance
                    </h3>

                    <p>
                      Understand how your model
                      performs on unseen data.
                    </p>
                  </div>

                  <div className="successBadge">
                    <CheckCircle2
                      size={15}
                    />
                    Model trained
                  </div>
                </div>

                {!result ? (
                  <div className="emptyResults">
                    <BarChart3 size={38} />

                    <h3>
                      No model results yet
                    </h3>

                    <p>
                      Configure your model and
                      train it first.
                    </p>

                    <button
                      className="primaryButton"
                      onClick={() =>
                        setActiveSection(
                          "setup"
                        )
                      }
                    >
                      Configure Model
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="resultHero">
                      <div>
                        <span>
                          BEST MODEL
                        </span>

                        <h2>
                          {result.model_name ||
                            "Trained Model"}
                        </h2>

                        <p>
                          {result.task_type ||
                            finalTask}
                        </p>
                      </div>

                      <div className="resultIcon">
                        <Brain size={32} />
                      </div>
                    </div>

                    <div className="metricsGrid">
                      {finalTask ===
                        "classification" ? (
                        <>
                          <MetricCard
                            title="Accuracy"
                            value={metricValue(
                              result.metrics
                                ?.accuracy,
                              true
                            )}
                            description="Correct predictions"
                          />

                          <MetricCard
                            title="Precision"
                            value={metricValue(
                              result.metrics
                                ?.precision,
                              true
                            )}
                            description="Prediction precision"
                          />

                          <MetricCard
                            title="Recall"
                            value={metricValue(
                              result.metrics
                                ?.recall,
                              true
                            )}
                            description="Classes detected"
                          />

                          <MetricCard
                            title="F1 Score"
                            value={metricValue(
                              result.metrics
                                ?.f1_score,
                              true
                            )}
                            description="Balanced score"
                          />
                        </>
                      ) : (
                        <>
                          <MetricCard
                            title="R² Score"
                            value={metricValue(
                              result.metrics
                                ?.r2
                            )}
                            description="Variance explained"
                          />

                          <MetricCard
                            title="MAE"
                            value={metricValue(
                              result.metrics
                                ?.mae
                            )}
                            description="Average error"
                          />

                          <MetricCard
                            title="RMSE"
                            value={metricValue(
                              result.metrics
                                ?.rmse
                            )}
                            description="Error magnitude"
                          />

                          <MetricCard
                            title="Test Rows"
                            value={
                              result.test_rows
                                ?.toLocaleString() ||
                              "—"
                            }
                            description="Unseen examples"
                          />
                        </>
                      )}
                    </div>

                    <div className="resultGrid">
                      <div className="resultCard">
                        <div className="resultCardHeader">
                          <div>
                            <h3>
                              Feature importance
                            </h3>

                            <p>
                              Which inputs had the
                              strongest influence
                              on the model?
                            </p>
                          </div>

                          <Layers3 size={20} />
                        </div>

                        {topImportance.length ===
                        0 ? (
                          <div className="notAvailable">
                            Feature importance
                            will be available
                            from the backend model.
                          </div>
                        ) : (
                          <div className="importanceList">
                            {topImportance.map(
                              (
                                item,
                                index
                              ) => {
                                const max =
                                  topImportance[0]
                                    ?.importance ||
                                  1;

                                const width =
                                  Math.max(
                                    4,
                                    (item.importance /
                                      max) *
                                      100
                                  );

                                return (
                                  <div
                                    className="importanceItem"
                                    key={
                                      item.feature
                                    }
                                  >
                                    <div className="importanceTop">
                                      <span>
                                        <b>
                                          {index +
                                            1}
                                        </b>

                                        {
                                          item.feature
                                        }
                                      </span>

                                      <strong>
                                        {Number(
                                          item.importance
                                        ).toFixed(
                                          3
                                        )}
                                      </strong>
                                    </div>

                                    <div className="importanceTrack">
                                      <div
                                        className="importanceBar"
                                        style={{
                                          width: `${width}%`,
                                        }}
                                      />
                                    </div>
                                  </div>
                                );
                              }
                            )}
                          </div>
                        )}
                      </div>

                      <div className="resultCard">
                        <div className="resultCardHeader">
                          <div>
                            <h3>
                              Training summary
                            </h3>

                            <p>
                              How the dataset was
                              divided.
                            </p>
                          </div>

                          <Database size={20} />
                        </div>

                        <div className="summaryRows">
                          <SummaryRow
                            label="Target"
                            value={
                              target || "—"
                            }
                          />

                          <SummaryRow
                            label="Features"
                            value={`${features.length}`}
                          />

                          <SummaryRow
                            label="Task"
                            value={
                              result.task_type ||
                              finalTask
                            }
                          />

                          <SummaryRow
                            label="Training rows"
                            value={
                              result.train_rows?.toLocaleString() ||
                              "—"
                            }
                          />

                          <SummaryRow
                            label="Test rows"
                            value={
                              result.test_rows?.toLocaleString() ||
                              "—"
                            }
                          />
                        </div>
                      </div>
                    </div>

                    <div className="nextActions">
                      <button
                        onClick={() =>
                          setActiveSection(
                            "prediction"
                          )
                        }
                      >
                        <Zap size={17} />
                        Make a Prediction
                      </button>

                      <button
                        onClick={() =>
                          setActiveSection(
                            "setup"
                          )
                        }
                      >
                        <RefreshCw
                          size={17}
                        />
                        Train Another Model
                      </button>

                      <button
                        onClick={() => router.push(`/reports?id=${id}`)} title="Export the current version from Reports"
                      >
                        <Download
                          size={17}
                        />
                        Open report
                      </button>
                    </div>
                  </>
                )}
              </>
            )}

            {activeSection ===
              "prediction" && (
              <>
                <div className="sectionHeader">
                  <div>
                    <div className="sectionNumber">
                      STEP 03
                    </div>

                    <h3>
                      Make a prediction
                    </h3>

                    <p>
                      Enter new values and let
                      the trained model generate
                      a prediction.
                    </p>
                  </div>

                  <div className="predictionBadge">
                    <Zap size={15} />
                    Live Prediction
                  </div>
                </div>

                {!trained ? (
                  <div className="emptyResults">
                    <Zap size={38} />

                    <h3>
                      Train a model first
                    </h3>

                    <p>
                      Prediction becomes
                      available after a model has
                      been successfully trained.
                    </p>

                    <button
                      className="primaryButton"
                      onClick={() =>
                        setActiveSection(
                          "setup"
                        )
                      }
                    >
                      Go to Model Setup
                    </button>
                  </div>
                ) : (
                  <div className="predictionLayout">
                    <div className="predictionCard">
                      <div className="predictionHeader">
                        <div className="cardIcon prediction">
                          <Zap size={20} />
                        </div>

                        <div>
                          <h3>
                            Input values
                          </h3>

                          <p>
                            Provide values for
                            each feature.
                          </p>
                        </div>
                      </div>

                      <div className="predictionFields">
                        {features.map(
                          (feature) => {
                            const column =
                              columns.find(
                                (item) =>
                                  item.name ===
                                  feature
                              );

                            return (
                              <div
                                className="predictionField"
                                key={
                                  feature
                                }
                              >
                                <label>
                                  {feature}

                                  <span>
                                    {
                                      column?.type
                                    }
                                  </span>
                                </label>

                                {column?.type ===
                                "categorical" ? (
                                  <select
                                    value={
                                      predictionValues[
                                        feature
                                      ] || ""
                                    }
                                    onChange={(e) =>
                                      setPredictionValues(
                                        (
                                          current
                                        ) => ({
                                          ...current,
                                          [feature]:
                                            e.target
                                              .value,
                                        })
                                      )
                                    }
                                  >
                                    <option value="">
                                      Select...
                                    </option>

                                    {(
                                      column.top_categories ||
                                      []
                                    ).map(
                                      (
                                        category
                                      ) => (
                                        <option
                                          key={
                                            category.value
                                          }
                                          value={
                                            category.value
                                          }
                                        >
                                          {
                                            category.value
                                          }
                                        </option>
                                      )
                                    )}
                                  </select>
                                ) : (
                                  <input
                                    type="number"
                                    placeholder="Enter value"
                                    value={
                                      predictionValues[
                                        feature
                                      ] || ""
                                    }
                                    onChange={(e) =>
                                      setPredictionValues(
                                        (
                                          current
                                        ) => ({
                                          ...current,
                                          [feature]:
                                            e.target
                                              .value,
                                        })
                                      )
                                    }
                                  />
                                )}
                              </div>
                            );
                          }
                        )}
                      </div>

                      <button
                        className="predictButton"
                        onClick={
                          makePrediction
                        }
                        disabled={predicting}
                      >
                        {predicting ? (
                          <>
                            <span className="buttonSpinner" />
                            Predicting...
                          </>
                        ) : (
                          <>
                            <Zap
                              size={18}
                              fill="currentColor"
                            />
                            Generate Prediction
                          </>
                        )}
                      </button>
                    </div>

                    <div className="predictionResult">
                      <div className="predictionResultHeader">
                        <Activity size={20} />

                        <span>
                          MODEL OUTPUT
                        </span>
                      </div>

                      {prediction ===
                      null ? (
                        <div className="predictionPlaceholder">
                          <Brain size={34} />

                          <h3>
                            Ready to predict
                          </h3>

                          <p>
                            Enter the feature
                            values and click
                            Generate Prediction.
                          </p>
                        </div>
                      ) : (
                        <div className="predictionValue">
                          <span>
                            Predicted{" "}
                            {target}
                          </span>

                          <strong>
                            {typeof prediction ===
                            "object"
                              ? JSON.stringify(
                                  prediction
                                )
                              : String(
                                  prediction
                                )}
                          </strong>

                          <div className="predictionNote">
                            <ShieldCheck
                              size={16}
                            />

                            Prediction generated
                            using the trained
                            Nexora model.
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </>
            )}
          </section>
        </div>

        <section className="workflow">
          <div className="workflowTitle">
            <Sparkles size={17} />

            <span>
              NEXORA ML WORKFLOW
            </span>
          </div>

          <div className="workflowSteps">
            <WorkflowStep
              number="01"
              title="Target"
              active={activeSection === "setup"}
            />

            <div className="workflowLine" />

            <WorkflowStep
              number="02"
              title="Features"
            />

            <div className="workflowLine" />

            <WorkflowStep
              number="03"
              title="Training"
            />

            <div className="workflowLine" />

            <WorkflowStep
              number="04"
              title="Evaluation"
              active={trained}
            />

            <div className="workflowLine" />

            <WorkflowStep
              number="05"
              title="Prediction"
              active={
                activeSection ===
                "prediction"
              }
            />

            <div className="workflowLine" />

            <WorkflowStep
              number="06"
              title="PDF Report"
            />

            
          </div>
        </section>
      </div>

      <style jsx>{styles}</style>
    </div>
    </WorkspaceShell>
  );
}

function MetricCard({
  title,
  value,
  description,
}: {
  title: string;
  value: string;
  description: string;
}) {
  return (
    <div className="metricCard">
      <span>{title}</span>

      <strong>{value}</strong>

      <small>{description}</small>
    </div>
  );
}

function SummaryRow({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
    <div className="summaryRow">
      <span>{label}</span>

      <strong>{value}</strong>
    </div>
  );
}

function WorkflowStep({
  number,
  title,
  active = false,
}: {
  number: string;
  title: string;
  active?: boolean;
}) {
  return (
    <div
      className={
        active
          ? "workflowStep active"
          : "workflowStep"
      }
    >
      <div className="workflowNumber">
        {number}
      </div>

      <span>{title}</span>
    </div>
  );
}

const styles = `
  * {
    box-sizing: border-box;
  }

  .page {
    min-height: 100vh;
    background:
      radial-gradient(
        circle at 90% 0%,
        rgba(124, 58, 237, 0.08),
        transparent 28%
      ),
      var(--studio-bg,#f7f8fb);
    color: var(--studio-ink,#172033);
    font-family:
      Inter,
      ui-sans-serif,
      system-ui,
      -apple-system,
      BlinkMacSystemFont,
      "Segoe UI",
      sans-serif;
  }

  .topbar {
    height: 72px;
    background: rgba(255,255,255,0.92);
    border-bottom: 1px solid var(--studio-line,#e6e9ef);
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 0 32px;
    position: sticky;
    top: 0;
    z-index: 20;
    backdrop-filter: blur(16px);
  }

  .topLeft {
    display: flex;
    align-items: center;
    gap: 12px;
  }

  .backButton {
    width: 36px;
    height: 36px;
    border-radius: 10px;
    border: 1px solid var(--studio-line,#e2e5eb);
    background: var(--studio-card,white);
    display: flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    color: var(--studio-faint,#536071);
  }

  .backButton:hover {
    background: var(--studio-bg,#f5f6f9);
  }

  .brandMark {
    width: 36px;
    height: 36px;
    border-radius: 10px;
    display: flex;
    align-items: center;
    justify-content: center;
    background: #172033;
    color: white;
  }

  .eyebrow {
    font-size: 9px;
    letter-spacing: 0.16em;
    font-weight: 800;
    color: var(--studio-link,#7c3aed);
    margin-bottom: 1px;
  }

  .topbar h1 {
    margin: 0;
    font-size: 17px;
    letter-spacing: -0.02em;
  }

  .datasetPill {
    display: flex;
    align-items: center;
    gap: 8px;
    border: 1px solid var(--studio-line,#e3e6ec);
    background: var(--studio-card,white);
    border-radius: 999px;
    padding: 8px 13px;
    font-size: 13px;
    color: var(--studio-faint,#566173);
    max-width: 320px;
  }

  .datasetPill span {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .content {
    max-width: 1380px;
    margin: 0 auto;
    padding: 16px 12px 36px;
  }

  .hero {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    gap: 40px;
    margin-bottom: 28px;
  }

  .heroBadge {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    padding: 6px 10px;
    border-radius: 999px;
    background: var(--studio-bg,#f0eafe);
    color: var(--studio-link,#6d28d9);
    font-size: 11px;
    font-weight: 800;
    margin-bottom: 12px;
  }

  .hero h2 {
    margin: 0;
    font-size: 38px;
    line-height: 1.08;
    letter-spacing: -0.04em;
    max-width: 680px;
  }

  .hero h2 span {
    color: var(--studio-link,#7c3aed);
  }

  .hero p {
    margin: 12px 0 0;
    max-width: 700px;
    color: var(--studio-faint,#687386);
    font-size: 14px;
    line-height: 1.7;
  }

  .heroStats {
    display: flex;
    border: 1px solid var(--studio-line,#e5e8ee);
    background: var(--studio-card,white);
    border-radius: 15px;
    overflow: hidden;
    flex-shrink: 0;
  }

  .heroStats div {
    min-width: 105px;
    padding: 15px 18px;
    border-right: 1px solid var(--studio-line,#edf0f4);
  }

  .heroStats div:last-child {
    border-right: 0;
  }

  .heroStats strong {
    display: block;
    font-size: 18px;
    color: var(--studio-ink,#172033);
  }

  .heroStats span {
    display: block;
    margin-top: 3px;
    font-size: 10px;
    color: var(--studio-faint,#8992a2);
    text-transform: uppercase;
    letter-spacing: .08em;
    font-weight: 700;
  }

  .warning {
    display: flex;
    align-items: center;
    gap: 10px;
    background: var(--studio-bg,#fff7ed);
    border: 1px solid #fed7aa;
    color: var(--studio-faint,#9a3412);
    padding: 12px 14px;
    border-radius: 12px;
    margin-bottom: 18px;
    font-size: 13px;
  }

  .warning span {
    flex: 1;
  }

  .warning button {
    border: 0;
    background: transparent;
    color: inherit;
    font-size: 20px;
    cursor: pointer;
  }

  .workspace {
    display: grid;
    grid-template-columns: 220px 1fr;
    gap: 18px;
    align-items: start;
  }

  .sidebar {
    background: var(--studio-card,white);
    border: 1px solid var(--studio-line,#e4e7ed);
    border-radius: 16px;
    padding: 10px;
    min-height: 570px;
    display: flex;
    flex-direction: column;
  }

  .navItem {
    display: flex;
    align-items: center;
    gap: 10px;
    border: 0;
    background: transparent;
    color: var(--studio-faint,#667085);
    width: 100%;
    text-align: left;
    padding: 11px 12px;
    border-radius: 10px;
    font-size: 12px;
    font-weight: 650;
    cursor: pointer;
    margin-bottom: 3px;
  }

  .navItem:hover {
    background: var(--studio-bg,#f6f7fa);
    color: var(--studio-ink,#30394a);
  }

  .navItem.active {
    background: var(--studio-bg,#f0eafe);
    color: var(--studio-link,#6d28d9);
  }

  .sidebarBottom {
    margin-top: auto;
  }

  .sidebarTip {
    border-top: 1px solid var(--studio-line,#edf0f4);
    padding: 15px 8px 5px;
    display: flex;
    gap: 9px;
    color: var(--studio-faint,#64748b);
  }

  .sidebarTip strong {
    font-size: 11px;
    display: block;
    color: var(--studio-faint,#475569);
  }

  .sidebarTip p {
    font-size: 10px;
    line-height: 1.5;
    margin: 4px 0 0;
    color: #94a3b8;
  }

  .mainPanel {
    background: var(--studio-card,white);
    border: 1px solid var(--studio-line,#e4e7ed);
    border-radius: 16px;
    overflow: hidden;
  }

  .sectionHeader {
    padding: 25px 28px 20px;
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    border-bottom: 1px solid var(--studio-line,#edf0f4);
  }

  .sectionNumber {
    color: var(--studio-link,#7c3aed);
    font-size: 9px;
    font-weight: 850;
    letter-spacing: .15em;
    margin-bottom: 5px;
  }

  .sectionHeader h3 {
    margin: 0;
    font-size: 20px;
    letter-spacing: -.025em;
  }

  .sectionHeader p {
    margin: 5px 0 0;
    color: var(--studio-faint,#7b8494);
    font-size: 12px;
  }

  .autoBadge,
  .successBadge,
  .predictionBadge {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 7px 10px;
    border-radius: 999px;
    font-size: 10px;
    font-weight: 750;
  }

  .autoBadge {
    background: var(--studio-bg,#f0eafe);
    color: var(--studio-link,#6d28d9);
  }

  .successBadge {
    background: var(--studio-bg,#ecfdf5);
    color: var(--studio-ink,#047857);
  }

  .predictionBadge {
    background: var(--studio-bg,#eff6ff);
    color: #1d4ed8;
  }

  .setupGrid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 15px;
    padding: 22px 28px 18px;
  }

  .setupCard {
    border: 1px solid var(--studio-line,#e6e9ee);
    border-radius: 14px;
    padding: 19px;
  }

  .targetCard {
    background: var(--studio-bg,#fcfbff);
  }

  .taskCard {
    background: var(--studio-bg,#fbfcfe);
  }

  .cardIcon {
    width: 38px;
    height: 38px;
    border-radius: 10px;
    display: flex;
    align-items: center;
    justify-content: center;
    margin-bottom: 13px;
  }

  .cardIcon.target {
    background: var(--studio-bg,#ede9fe);
    color: var(--studio-link,#6d28d9);
  }

  .cardIcon.task {
    background: var(--studio-bg,#e0f2fe);
    color: var(--studio-ink,#0369a1);
  }

  .cardIcon.prediction {
    background: #fef3c7;
    color: var(--studio-faint,#a16207);
  }

  .cardTitle h4 {
    margin: 0;
    font-size: 14px;
  }

  .cardTitle p {
    margin: 4px 0 16px;
    font-size: 11px;
    color: var(--studio-faint,#87909f);
  }

  label {
    display: block;
    font-size: 10px;
    color: var(--studio-faint,#687386);
    font-weight: 750;
    margin-bottom: 7px;
  }

  .selectWrap {
    position: relative;
  }

  select,
  input {
    width: 100%;
    border: 1px solid var(--studio-line,#dfe3e9);
    background: var(--studio-card,white);
    border-radius: 9px;
    padding: 10px 12px;
    font-size: 12px;
    color: var(--studio-ink,#273142);
    outline: none;
  }

  select:focus,
  input:focus {
    border-color: #a78bfa;
    box-shadow: 0 0 0 3px #f3f0ff;
  }

  .selectWrap select {
    appearance: none;
    padding-right: 35px;
  }

  .selectWrap svg {
    position: absolute;
    right: 11px;
    top: 10px;
    pointer-events: none;
    color: var(--studio-faint,#8992a2);
  }

  .detectedInfo {
    margin-top: 13px;
    display: flex;
    gap: 8px;
  }

  .detectedInfo div {
    flex: 1;
    background: var(--studio-card,white);
    border: 1px solid var(--studio-line,#e8eaf0);
    padding: 8px 9px;
    border-radius: 8px;
  }

  .detectedInfo span,
  .detectedInfo strong {
    display: block;
  }

  .detectedInfo span {
    font-size: 9px;
    color: var(--studio-faint,#8b95a5);
  }

  .detectedInfo strong {
    margin-top: 2px;
    font-size: 11px;
    color: var(--studio-faint,#475569);
  }

  .taskOptions {
    display: grid;
    gap: 7px;
  }

  .taskOption {
    border: 1px solid var(--studio-line,#e5e8ed);
    background: var(--studio-card,white);
    border-radius: 9px;
    padding: 9px;
    display: flex;
    align-items: center;
    gap: 9px;
    cursor: pointer;
    text-align: left;
  }

  .taskOption:hover {
    border-color: #c4b5fd;
  }

  .taskOption.selected {
    border-color: #a78bfa;
    background: var(--studio-bg,#faf8ff);
  }

  .taskOption > div {
    width: 29px;
    height: 29px;
    border-radius: 7px;
    background: var(--studio-bg,#f4f5f7);
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--studio-faint,#687386);
  }

  .taskOption.selected > div {
    background: var(--studio-bg,#ede9fe);
    color: var(--studio-link,#6d28d9);
  }

  .taskOption span {
    flex: 1;
  }

  .taskOption strong,
  .taskOption small {
    display: block;
  }

  .taskOption strong {
    font-size: 11px;
    color: var(--studio-ink,#394354);
  }

  .taskOption small {
    margin-top: 2px;
    font-size: 9px;
    color: #929aaa;
  }

  .taskOption > svg {
    color: var(--studio-link,#7c3aed);
  }

  .detectedTask {
    margin-top: 10px;
    display: flex;
    justify-content: space-between;
    padding: 8px 9px;
    background: var(--studio-bg,#f5f7fa);
    border-radius: 8px;
  }

  .detectedTask span {
    font-size: 9px;
    color: var(--studio-faint,#7f8999);
  }

  .detectedTask strong {
    font-size: 10px;
    color: var(--studio-faint,#475569);
  }

  .featureSection {
    border-top: 1px solid var(--studio-line,#edf0f4);
    padding: 20px 28px;
  }

  .featureHeader {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 12px;
  }

  .featureHeader h3 {
    margin: 0;
    font-size: 14px;
  }

  .featureHeader p {
    margin: 4px 0 0;
    color: var(--studio-faint,#8992a2);
    font-size: 10px;
  }

  .featureActions {
    display: flex;
    gap: 5px;
  }

  .featureActions button {
    border: 1px solid var(--studio-line,#e1e5ea);
    background: var(--studio-card,white);
    color: var(--studio-faint,#657084);
    padding: 6px 9px;
    border-radius: 7px;
    font-size: 9px;
    cursor: pointer;
  }

  .featureActions button:hover {
    background: var(--studio-bg,#f7f8fa);
  }

  .featureList {
    border: 1px solid var(--studio-line,#e6e9ee);
    border-radius: 11px;
    overflow: hidden;
  }

  .feature {
    width: 100%;
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 10px 12px;
    background: var(--studio-card,white);
    border: 0;
    border-bottom: 1px solid var(--studio-line,#edf0f3);
    cursor: pointer;
    text-align: left;
  }

  .feature:last-child {
    border-bottom: 0;
  }

  .feature:hover {
    background: var(--studio-bg,#fafbfc);
  }

  .feature.selected {
    background: var(--studio-bg,#faf8ff);
  }

  .checkbox {
    width: 19px;
    height: 19px;
    border: 1px solid var(--studio-line,#d8dde5);
    border-radius: 5px;
    display: flex;
    align-items: center;
    justify-content: center;
    color: white;
    flex-shrink: 0;
  }

  .checkbox.checked {
    background: #7c3aed;
    border-color: var(--studio-link,#7c3aed);
  }

  .featureInfo {
    flex: 1;
  }

  .featureInfo strong,
  .featureInfo span {
    display: block;
  }

  .featureInfo strong {
    font-size: 11px;
    color: var(--studio-ink,#374151);
  }

  .featureInfo span {
    margin-top: 2px;
    font-size: 9px;
    color: #9aa2af;
    text-transform: capitalize;
  }

  .featureValues {
    font-size: 9px;
    color: #9aa2af;
  }

  .featureSummary {
    display: flex;
    gap: 24px;
    padding-top: 13px;
  }

  .featureSummary div {
    display: flex;
    align-items: baseline;
    gap: 5px;
  }

  .featureSummary strong {
    font-size: 14px;
    color: var(--studio-faint,#475569);
  }

  .featureSummary span {
    font-size: 9px;
    color: #98a0ad;
  }

  .advancedSection {
    border-top: 1px solid var(--studio-line,#edf0f4);
    padding: 0 28px;
  }

  .advancedToggle {
    width: 100%;
    border: 0;
    background: transparent;
    padding: 15px 0;
    display: flex;
    align-items: center;
    gap: 8px;
    color: var(--studio-faint,#596579);
    cursor: pointer;
    font-size: 11px;
    font-weight: 700;
    text-align: left;
  }

  .advancedToggle svg:last-child {
    margin-left: auto;
  }

  .rotate {
    transform: rotate(180deg);
  }

  .advancedGrid {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 12px;
    padding-bottom: 18px;
  }

  .advancedGrid small {
    display: block;
    margin-top: 5px;
    color: #99a1ae;
    font-size: 9px;
  }

  .trainArea {
    border-top: 1px solid var(--studio-line,#edf0f4);
    padding: 19px 28px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 20px;
    background: var(--studio-bg,#fbfbfd);
  }

  .trainExplanation {
    display: flex;
    gap: 9px;
    color: var(--studio-faint,#64748b);
  }

  .trainExplanation strong {
    display: block;
    font-size: 11px;
    color: var(--studio-faint,#475569);
  }

  .trainExplanation p {
    margin: 3px 0 0;
    font-size: 9px;
    color: var(--studio-faint,#8b95a5);
  }

  .trainButton,
  .predictButton,
  .primaryButton {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    border: 0;
    background: #172033;
    color: white;
    border-radius: 9px;
    padding: 11px 17px;
    font-size: 11px;
    font-weight: 750;
    cursor: pointer;
    transition: .15s ease;
  }

  .trainButton:hover,
  .predictButton:hover,
  .primaryButton:hover {
    background: #252f43;
    transform: translateY(-1px);
  }

  .trainButton:disabled,
  .predictButton:disabled {
    opacity: .45;
    cursor: not-allowed;
    transform: none;
  }

  .buttonSpinner,
  .spinner {
    border: 2px solid rgba(255,255,255,.3);
    border-top-color: white;
    border-radius: 50%;
    animation: spin .7s linear infinite;
  }

  .buttonSpinner {
    width: 14px;
    height: 14px;
  }

  .spinner {
    width: 30px;
    height: 30px;
    border-color: #ddd6fe;
    border-top-color: var(--studio-link,#7c3aed);
  }

  @keyframes spin {
    to {
      transform: rotate(360deg);
    }
  }

  .resultHero {
    margin: 22px 28px 16px;
    border-radius: 14px;
    padding: 20px;
    background:
      linear-gradient(
        135deg,
        var(--studio-bg,#f7f4ff),
        var(--studio-bg,#fbfbff)
      );
    border: 1px solid var(--studio-line,#e5defd);
    display: flex;
    justify-content: space-between;
    align-items: center;
  }

  .resultHero > div:first-child > span {
    font-size: 9px;
    letter-spacing: .14em;
    color: var(--studio-link,#7c3aed);
    font-weight: 850;
  }

  .resultHero h2 {
    margin: 5px 0 2px;
    font-size: 21px;
  }

  .resultHero p {
    margin: 0;
    color: var(--studio-faint,#858fa0);
    font-size: 10px;
    text-transform: capitalize;
  }

  .resultIcon {
    width: 58px;
    height: 58px;
    border-radius: 15px;
    background: var(--studio-bg,#ede9fe);
    color: var(--studio-link,#7c3aed);
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .metricsGrid {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 10px;
    padding: 0 28px 16px;
  }

  .metricCard {
    border: 1px solid var(--studio-line,#e7e9ee);
    border-radius: 12px;
    padding: 15px;
    background: var(--studio-card,white);
  }

  .metricCard span,
  .metricCard strong,
  .metricCard small {
    display: block;
  }

  .metricCard span {
    font-size: 9px;
    color: var(--studio-faint,#8a94a3);
    text-transform: uppercase;
    letter-spacing: .08em;
    font-weight: 750;
  }

  .metricCard strong {
    margin-top: 7px;
    font-size: 23px;
    letter-spacing: -.04em;
    color: var(--studio-ink,#202938);
  }

  .metricCard small {
    margin-top: 3px;
    color: #9aa2ae;
    font-size: 9px;
  }

  .resultGrid {
    display: grid;
    grid-template-columns: 1.2fr .8fr;
    gap: 12px;
    padding: 0 28px 20px;
  }

  .resultCard {
    border: 1px solid var(--studio-line,#e6e9ee);
    border-radius: 13px;
    padding: 17px;
  }

  .resultCardHeader {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    margin-bottom: 16px;
  }

  .resultCardHeader h3 {
    margin: 0;
    font-size: 13px;
  }

  .resultCardHeader p {
    margin: 4px 0 0;
    font-size: 9px;
    color: #929baa;
  }

  .resultCardHeader > svg {
    color: var(--studio-faint,#8b95a5);
  }

  .importanceList {
    display: grid;
    gap: 13px;
  }

  .importanceTop {
    display: flex;
    justify-content: space-between;
    font-size: 10px;
    margin-bottom: 5px;
  }

  .importanceTop span {
    display: flex;
    gap: 7px;
    align-items: center;
    color: var(--studio-faint,#526074);
  }

  .importanceTop b {
    width: 17px;
    height: 17px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    border-radius: 5px;
    background: var(--studio-bg,#f2f3f6);
    color: var(--studio-faint,#8992a2);
    font-size: 8px;
  }

  .importanceTop strong {
    font-size: 9px;
    color: var(--studio-faint,#6b7280);
  }

  .importanceTrack {
    height: 5px;
    border-radius: 999px;
    background: var(--studio-bg,#eef0f4);
    overflow: hidden;
  }

  .importanceBar {
    height: 100%;
    border-radius: inherit;
    background: #7c3aed;
  }

  .summaryRows {
    display: grid;
  }

  .summaryRow {
    display: flex;
    justify-content: space-between;
    padding: 10px 0;
    border-bottom: 1px solid var(--studio-line,#edf0f4);
  }

  .summaryRow:last-child {
    border-bottom: 0;
  }

  .summaryRow span {
    font-size: 10px;
    color: var(--studio-faint,#8a94a3);
  }

  .summaryRow strong {
    font-size: 10px;
    color: var(--studio-faint,#475569);
    max-width: 160px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .notAvailable {
    border: 1px dashed #d9dde4;
    border-radius: 9px;
    padding: 20px;
    color: #9aa2af;
    font-size: 10px;
    text-align: center;
  }

  .nextActions {
    border-top: 1px solid var(--studio-line,#edf0f4);
    background: var(--studio-bg,#fbfbfd);
    padding: 15px 28px;
    display: flex;
    gap: 8px;
  }

  .nextActions button {
    display: flex;
    align-items: center;
    gap: 7px;
    border: 1px solid var(--studio-line,#dfe3e9);
    background: var(--studio-card,white);
    color: var(--studio-faint,#596579);
    border-radius: 8px;
    padding: 9px 12px;
    font-size: 10px;
    font-weight: 700;
    cursor: pointer;
  }

  .nextActions button:first-child {
    background: #172033;
    border-color: #172033;
    color: white;
  }

  .nextActions button:disabled {
    opacity: .45;
    cursor: not-allowed;
  }

  .predictionLayout {
    display: grid;
    grid-template-columns: 1fr .75fr;
    gap: 15px;
    padding: 22px 28px;
  }

  .predictionCard,
  .predictionResult {
    border: 1px solid var(--studio-line,#e5e8ed);
    border-radius: 14px;
    padding: 18px;
  }

  .predictionHeader {
    display: flex;
    align-items: center;
    gap: 10px;
    margin-bottom: 17px;
  }

  .predictionHeader h3 {
    margin: 0;
    font-size: 14px;
  }

  .predictionHeader p {
    margin: 3px 0 0;
    font-size: 10px;
    color: var(--studio-faint,#9098a6);
  }

  .predictionFields {
    display: grid;
    gap: 12px;
  }

  .predictionField label {
    display: flex;
    justify-content: space-between;
    color: var(--studio-faint,#556174);
  }

  .predictionField label span {
    color: #a0a7b2;
    font-size: 8px;
    font-weight: 500;
    text-transform: capitalize;
  }

  .predictButton {
    width: 100%;
    margin-top: 18px;
  }

  .predictionResult {
    background: var(--studio-bg,#fbfbfd);
    min-height: 320px;
  }

  .predictionResultHeader {
    display: flex;
    align-items: center;
    gap: 8px;
    color: var(--studio-link,#7c3aed);
  }

  .predictionResultHeader span {
    font-size: 9px;
    font-weight: 850;
    letter-spacing: .12em;
  }

  .predictionPlaceholder {
    min-height: 245px;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    text-align: center;
    color: #9aa2af;
  }

  .predictionPlaceholder h3 {
    margin: 11px 0 4px;
    color: var(--studio-faint,#64748b);
    font-size: 14px;
  }

  .predictionPlaceholder p {
    max-width: 220px;
    font-size: 10px;
    line-height: 1.6;
    margin: 0;
  }

  .predictionValue {
    padding-top: 65px;
    text-align: center;
  }

  .predictionValue > span {
    display: block;
    color: var(--studio-faint,#8b95a5);
    font-size: 10px;
  }

  .predictionValue > strong {
    display: block;
    margin-top: 10px;
    font-size: 32px;
    letter-spacing: -.04em;
    color: var(--studio-ink,#172033);
    word-break: break-word;
  }

  .predictionNote {
    margin: 25px auto 0;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    color: var(--studio-ink,#059669);
    font-size: 9px;
  }

  .workflow {
    margin-top: 20px;
    border: 1px solid var(--studio-line,#e4e7ed);
    border-radius: 14px;
    background: var(--studio-card,white);
    padding: 14px 18px;
  }

  .workflowTitle {
    display: flex;
    align-items: center;
    gap: 7px;
    color: var(--studio-link,#7c3aed);
    font-size: 9px;
    font-weight: 850;
    letter-spacing: .13em;
    margin-bottom: 15px;
  }

  .workflowSteps {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }

  .workflowStep {
    display: flex;
    align-items: center;
    gap: 7px;
    color: #a0a7b2;
    font-size: 9px;
    font-weight: 700;
    white-space: nowrap;
  }

  .workflowNumber {
    width: 23px;
    height: 23px;
    border: 1px solid var(--studio-line,#e1e5eb);
    border-radius: 7px;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 8px;
    color: #9aa2af;
    background: var(--studio-bg,#fafbfc);
  }

  .workflowStep.active {
    color: var(--studio-link,#6d28d9);
  }

  .workflowStep.active .workflowNumber {
    border-color: #c4b5fd;
    background: var(--studio-bg,#f0eafe);
    color: var(--studio-link,#7c3aed);
  }

  .workflowLine {
    height: 1px;
    background: var(--studio-bg,#e8ebef);
    flex: 1;
    margin: 0 8px;
  }

  .emptyResults {
    min-height: 390px;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    color: #9aa2af;
    text-align: center;
    padding: 30px;
  }

  .emptyResults h3 {
    margin: 12px 0 4px;
    color: var(--studio-faint,#596579);
    font-size: 15px;
  }

  .emptyResults p {
    margin: 0 0 18px;
    font-size: 11px;
    max-width: 320px;
    line-height: 1.6;
  }

  .loading {
    min-height: 70vh;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    text-align: center;
  }

  .loading h2 {
    margin: 16px 0 5px;
    font-size: 18px;
  }

  .loading p {
    color: var(--studio-faint,#8992a2);
    font-size: 12px;
  }

  .errorCard {
    width: min(500px, calc(100% - 40px));
    margin: 120px auto;
    padding: 30px;
    border: 1px solid #fed7d7;
    background: var(--studio-card,white);
    border-radius: 16px;
    text-align: center;
    color: #dc2626;
  }

  .errorCard h2 {
    color: var(--studio-ink,#374151);
    margin: 12px 0 6px;
    font-size: 18px;
  }

  .errorCard p {
    color: var(--studio-faint,#7b8494);
    font-size: 12px;
    margin-bottom: 20px;
  }

  .errorCard .primaryButton {
    margin: auto;
  }

  .empty {
    padding: 20px;
    text-align: center;
    color: #9aa2af;
    font-size: 11px;
  }

  @media (max-width: 1050px) {
    .hero {
      align-items: flex-start;
      flex-direction: column;
    }

    .heroStats {
      width: 100%;
    }

    .heroStats div {
      flex: 1;
    }

    .workspace {
      grid-template-columns: 1fr;
    }

    .sidebar {
      min-height: auto;
      flex-direction: row;
      gap: 5px;
    }

    .sidebarBottom {
      display: none;
    }

    .navItem {
      margin: 0;
      flex: 1;
      justify-content: center;
    }

    .metricsGrid {
      grid-template-columns: repeat(2, 1fr);
    }
  }

  @media (max-width: 760px) {
    .content {
      padding: 20px 14px 40px;
    }

    .topbar {
      padding: 0 15px;
    }

    .datasetPill {
      display: none;
    }

    .hero h2 {
      font-size: 30px;
    }

    .setupGrid,
    .resultGrid,
    .predictionLayout {
      grid-template-columns: 1fr;
    }

    .setupGrid,
    .featureSection,
    .sectionHeader,
    .trainArea,
    .predictionLayout,
    .nextActions {
      padding-left: 17px;
      padding-right: 17px;
    }

    .metricsGrid {
      grid-template-columns: 1fr 1fr;
      padding-left: 17px;
      padding-right: 17px;
    }

    .resultHero {
      margin-left: 17px;
      margin-right: 17px;
    }

    .workflowSteps {
      overflow-x: auto;
      justify-content: flex-start;
      padding-bottom: 5px;
    }

    .workflowLine {
      min-width: 25px;
    }

    .workflowStep {
      flex-shrink: 0;
    }

    .trainArea {
      align-items: stretch;
      flex-direction: column;
    }

    .trainButton {
      width: 100%;
    }

    .nextActions {
      flex-wrap: wrap;
    }

    .advancedGrid {
      grid-template-columns: 1fr;
    }
  }
`;
