"use client";

import { nexoraApi } from "@/lib/endpoint";
import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";

type Dataset = {
  id: number;
  name: string;
  original_filename: string;
  processed_filename: string;
};

type ProcessedInfo = {
  rows: number;
  columns: number;
  missing_values: number;
  duplicate_rows: number;
};

type ApiResponse = {
  records?: Record<string, any>[];
  success: boolean;
  message?: string;
  dataset?: Dataset;
  processed?: ProcessedInfo;
  columns?: string[];
  data?: Record<string, any>[];
};

export default function ProcessedDatasetPage() {
  const params = useParams();
  const router = useRouter();

  const id = params?.id;

  const [dataset, setDataset] =
    useState<Dataset | null>(null);

  const [processed, setProcessed] =
    useState<ProcessedInfo | null>(null);

  const [columns, setColumns] =
    useState<string[]>([]);

  const [data, setData] =
    useState<Record<string, any>[]>([]);

  const [loading, setLoading] =
    useState(true);

  const [error, setError] =
    useState("");

  // =====================================================
  // LOAD PROCESSED DATASET
  // =====================================================

  useEffect(() => {
    if (!id) return;

    const loadProcessedDataset =
      async () => {
        try {
          setLoading(true);
          setError("");

          const token =
            localStorage.getItem("token");

          if (!token) {
            router.push("/login");
            return;
          }

          const response =
            await fetch(
              `${nexoraApi}/preprocessing/${id}/processed`,
              {
                method: "GET",

                headers: {
                  Authorization:
                    `Bearer ${token}`,

                  "Content-Type":
                    "application/json",
                },
              }
            );

          const result: ApiResponse =
            await response.json();

          if (!response.ok || !result.success) {
            throw new Error(
              result.message ||
                "Unable to load processed dataset."
            );
          }

          setDataset(
            result.dataset || null
          );

          setProcessed(
            result.processed || null
          );

          setColumns(
            result.columns || []
          );

          setData(
            result.records ?? result.data ?? []
          );
        } catch (err: any) {
          console.error(
            "❌ Processed dataset error:",
            err
          );

          setError(
            err.message ||
              "Failed to load processed dataset."
          );
        } finally {
          setLoading(false);
        }
      };

    loadProcessedDataset();
  }, [id, router]);

  // =====================================================
  // LOADING
  // =====================================================

  if (loading) {
    return (
      <main
        style={{
          minHeight: "100vh",
          background: "#f4f6fb",
          padding: "40px",
          fontFamily:
            "Arial, sans-serif",
        }}
      >
        <div
          style={{
            maxWidth: "1400px",
            margin: "0 auto",
            background: "white",
            borderRadius: "16px",
            padding: "50px",
            textAlign: "center",
          }}
        >
          <h2>
            Loading cleaned dataset...
          </h2>

          <p>
            NEXORA AI is loading your
            processed data.
          </p>
        </div>
      </main>
    );
  }

  // =====================================================
  // ERROR
  // =====================================================

  if (error) {
    return (
      <main
        style={{
          minHeight: "100vh",
          background: "#f4f6fb",
          padding: "40px",
          fontFamily:
            "Arial, sans-serif",
        }}
      >
        <div
          style={{
            maxWidth: "1000px",
            margin: "0 auto",
          }}
        >
          <button
            onClick={() =>
              router.back()
            }
            style={{
              padding:
                "12px 20px",
              borderRadius:
                "10px",
              border:
                "1px solid #ddd",
              background:
                "white",
              cursor: "pointer",
              marginBottom:
                "20px",
            }}
          >
            ← Back
          </button>

          <div
            style={{
              background: "#fff",
              border:
                "1px solid #fecaca",
              borderRadius:
                "16px",
              padding: "30px",
            }}
          >
            <h2
              style={{
                color: "#dc2626",
              }}
            >
              Unable to load
              processed dataset
            </h2>

            <p>{error}</p>

            <button
              onClick={() =>
                window.location.reload()
              }
              style={{
                marginTop:
                  "15px",
                padding:
                  "12px 20px",
                border: "none",
                borderRadius:
                  "10px",
                background:
                  "#4f46e5",
                color: "white",
                cursor:
                  "pointer",
                fontWeight:
                  "600",
              }}
            >
              Try Again
            </button>
          </div>
        </div>
      </main>
    );
  }

  // =====================================================
  // PAGE
  // =====================================================

  return (
    <main
      style={{
        minHeight: "100vh",
        background: "#f4f6fb",
        padding: "30px",
        fontFamily:
          "Arial, sans-serif",
      }}
    >
      <div
        style={{
          maxWidth: "1450px",
          margin: "0 auto",
        }}
      >

        {/* =================================================
            HEADER
        ================================================= */}

        <div
          style={{
            display: "flex",
            justifyContent:
              "space-between",
            alignItems: "center",
            background:
              "white",
            borderRadius:
              "16px",
            padding:
              "24px 30px",
            marginBottom:
              "20px",
            boxShadow:
              "0 2px 10px rgba(0,0,0,0.05)",
          }}
        >
          <div>
            <button
              onClick={() =>
                router.back()
              }
              style={{
                border: "none",
                background:
                  "transparent",
                cursor:
                  "pointer",
                color:
                  "#4f46e5",
                fontWeight:
                  "600",
                marginBottom:
                  "10px",
              }}
            >
              ← Back
            </button>

            <div
              style={{
                fontSize:
                  "12px",
                letterSpacing:
                  "2px",
                color:
                  "#4f46e5",
                fontWeight:
                  "700",
              }}
            >
              CLEANED DATASET
            </div>

            <h1
              style={{
                margin:
                  "6px 0",
                fontSize:
                  "30px",
              }}
            >
              {dataset?.name ||
                "Processed Dataset"}
            </h1>

            <p
              style={{
                margin: 0,
                color:
                  "#64748b",
              }}
            >
              {
                dataset?.processed_filename
              }
            </p>
          </div>

          <button
            onClick={() =>
              router.push(
                `/analytics?dataset=${id}`
              )
            }
            style={{
              padding:
                "14px 24px",
              border: "none",
              borderRadius:
                "10px",
              background:
                "#4f46e5",
              color: "white",
              fontWeight:
                "700",
              cursor:
                "pointer",
            }}
          >
            Continue to Analytics →
          </button>
        </div>

        {/* =================================================
            SUCCESS
        ================================================= */}

        <div
          style={{
            background:
              "#ecfdf5",
            border:
              "1px solid #86efac",
            color:
              "#047857",
            borderRadius:
              "12px",
            padding:
              "16px 20px",
            marginBottom:
              "20px",
            fontWeight:
              "600",
          }}
        >
          ✓ Dataset preprocessing
          completed successfully.
        </div>

        {/* =================================================
            STATISTICS
        ================================================= */}

        <div
          style={{
            display:
              "grid",
            gridTemplateColumns:
              "repeat(4, 1fr)",
            gap: "18px",
            marginBottom:
              "20px",
          }}
        >

          {/* ROWS */}

          <StatCard
            title="Rows"
            value={
              processed?.rows ??
              0
            }
          />

          {/* COLUMNS */}

          <StatCard
            title="Columns"
            value={
              processed?.columns ??
              0
            }
          />

          {/* MISSING */}

          <StatCard
            title="Missing Values"
            value={
              processed
                ?.missing_values ??
              0
            }
          />

          {/* DUPLICATES */}

          <StatCard
            title="Duplicate Rows"
            value={
              processed
                ?.duplicate_rows ??
              0
            }
          />
        </div>

        {/* =================================================
            CLEANING RESULT
        ================================================= */}

        <div
          style={{
            background:
              "white",
            borderRadius:
              "16px",
            padding:
              "24px",
            marginBottom:
              "20px",
            boxShadow:
              "0 2px 10px rgba(0,0,0,0.05)",
          }}
        >
          <h2
            style={{
              marginTop: 0,
            }}
          >
            Cleaning Result
          </h2>

          <div
            style={{
              display:
                "grid",
              gridTemplateColumns:
                "repeat(3, 1fr)",
              gap: "20px",
            }}
          >
            <div>
              <p
                style={{
                  color:
                    "#64748b",
                  marginBottom:
                    "5px",
                }}
              >
                Processed File
              </p>

              <strong>
                {
                  dataset?.processed_filename
                }
              </strong>
            </div>

            <div>
              <p
                style={{
                  color:
                    "#64748b",
                  marginBottom:
                    "5px",
                }}
              >
                Missing Values
              </p>

              <strong>
                {processed
                  ?.missing_values ===
                0
                  ? "✓ Clean"
                  : `${processed?.missing_values} detected`}
              </strong>
            </div>

            <div>
              <p
                style={{
                  color:
                    "#64748b",
                  marginBottom:
                    "5px",
                }}
              >
                Duplicate Rows
              </p>

              <strong>
                {processed
                  ?.duplicate_rows ===
                0
                  ? "✓ None"
                  : `${processed?.duplicate_rows} detected`}
              </strong>
            </div>
          </div>
        </div>

        {/* =================================================
            DATA PREVIEW
        ================================================= */}

        <div
          style={{
            background:
              "white",
            borderRadius:
              "16px",
            padding:
              "24px",
            boxShadow:
              "0 2px 10px rgba(0,0,0,0.05)",
          }}
        >
          <div
            style={{
              display:
                "flex",
              justifyContent:
                "space-between",
              alignItems:
                "center",
              marginBottom:
                "20px",
            }}
          >
            <div>
              <div
                style={{
                  fontSize:
                    "12px",
                  letterSpacing:
                    "2px",
                  color:
                    "#4f46e5",
                  fontWeight:
                    "700",
                }}
              >
                EXPLORER
              </div>

              <h2
                style={{
                  margin:
                    "5px 0",
                }}
              >
                Cleaned Data Preview
              </h2>

              <p
                style={{
                  margin: 0,
                  color:
                    "#64748b",
                }}
              >
                Showing{" "}
                {data.length}{" "}
                processed rows
              </p>
            </div>

            <div
              style={{
                padding:
                  "8px 14px",
                borderRadius:
                  "20px",
                background:
                  "#eef2ff",
                color:
                  "#4f46e5",
                fontWeight:
                  "600",
              }}
            >
              Processed
            </div>
          </div>

          {/* =================================================
              TABLE
          ================================================= */}

          {data.length === 0 ? (
            <div
              style={{
                padding:
                  "60px",
                textAlign:
                  "center",
                color:
                  "#64748b",
              }}
            >
              No processed
              records found.
            </div>
          ) : (
            <div
              style={{
                overflowX:
                  "auto",
                border:
                  "1px solid #e2e8f0",
                borderRadius:
                  "12px",
              }}
            >
              <table
                style={{
                  width:
                    "100%",
                  borderCollapse:
                    "collapse",
                  minWidth:
                    "900px",
                }}
              >
                <thead>
                  <tr
                    style={{
                      background:
                        "#f8fafc",
                    }}
                  >
                    {columns.map(
                      (
                        column
                      ) => (
                        <th
                          key={
                            column
                          }
                          style={{
                            padding:
                              "14px 16px",
                            textAlign:
                              "left",
                            fontSize:
                              "13px",
                            color:
                              "#475569",
                            borderBottom:
                              "1px solid #e2e8f0",
                            whiteSpace:
                              "nowrap",
                          }}
                        >
                          {
                            column
                          }
                        </th>
                      )
                    )}
                  </tr>
                </thead>

                <tbody>
                  {data.map(
                    (
                      row,
                      rowIndex
                    ) => (
                      <tr
                        key={
                          rowIndex
                        }
                        style={{
                          borderBottom:
                            "1px solid #f1f5f9",
                        }}
                      >
                        {columns.map(
                          (
                            column
                          ) => (
                            <td
                              key={
                                column
                              }
                              style={{
                                padding:
                                  "13px 16px",
                                color:
                                  "#334155",
                                fontSize:
                                  "14px",
                                whiteSpace:
                                  "nowrap",
                              }}
                            >
                              {row[
                                column
                              ] ===
                              null ||
                              row[
                                column
                              ] ===
                              undefined ||
                              row[
                                column
                              ] ===
                              ""
                                ? "—"
                                : String(
                                    row[
                                      column
                                    ]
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
          )}
        </div>

        {/* =================================================
            NEXT STEP
        ================================================= */}

        <div
          style={{
            marginTop:
              "20px",
            background:
              "linear-gradient(135deg, #4f46e5, #7c3aed)",
            borderRadius:
              "16px",
            padding:
              "28px",
            color: "white",
            display:
              "flex",
            justifyContent:
              "space-between",
            alignItems:
              "center",
          }}
        >
          <div>
            <h2
              style={{
                margin:
                  "0 0 8px",
              }}
            >
              Your data is ready
            </h2>

            <p
              style={{
                margin: 0,
                opacity:
                  0.9,
              }}
            >
              Use the cleaned dataset
              for analytics,
              visualization and
              machine learning.
            </p>
          </div>

          <button
            onClick={() =>
              router.push(
                `/analytics?dataset=${id}`
              )
            }
            style={{
              padding:
                "14px 24px",
              border: "none",
              borderRadius:
                "10px",
              background:
                "white",
              color:
                "#4f46e5",
              fontWeight:
                "700",
              cursor:
                "pointer",
            }}
          >
            Start Analytics →
          </button>
        </div>
      </div>
    </main>
  );
}

// =====================================================
// STAT CARD
// =====================================================

function StatCard({
  title,
  value,
}: {
  title: string;
  value: number;
}) {
  return (
    <div
      style={{
        background:
          "white",
        borderRadius:
          "16px",
        padding:
          "22px",
        boxShadow:
          "0 2px 10px rgba(0,0,0,0.05)",
      }}
    >
      <div
        style={{
          color:
            "#64748b",
          fontSize:
            "14px",
          marginBottom:
            "10px",
        }}
      >
        {title}
      </div>

      <div
        style={{
          fontSize:
            "30px",
          fontWeight:
            "700",
          color:
            "#0f172a",
        }}
      >
        {value}
      </div>
    </div>
  );
}