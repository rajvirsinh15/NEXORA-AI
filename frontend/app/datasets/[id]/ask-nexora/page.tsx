"use client";

import { useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import axios from "axios";

const API = "http://localhost:5000/api";

interface Dataset {
  id: number;
  name?: string;
  original_filename?: string;
  row_count?: number;
  column_count?: number;
  status?: string;
}

interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  toolsUsed?: string[];
}

const suggestedQuestions = [
  {
    title: "Understand my dataset",
    description: "Get a complete overview of the data",
    prompt: "Give me a complete understanding of this dataset. Explain its structure, columns, data quality, missing values, duplicates, and important observations.",
    icon: "◈",
  },
  {
    title: "Find data quality issues",
    description: "Check missing values and duplicates",
    prompt: "Analyze the data quality of this dataset. Find missing values, duplicate records, unusual columns, and other data quality issues.",
    icon: "✓",
  },
  {
    title: "Analyze relationships",
    description: "Find important numeric relationships",
    prompt: "Analyze the relationships between the numeric columns in this dataset. Tell me which variables are strongly related and what that could mean.",
    icon: "⌁",
  },
  {
    title: "Give me insights",
    description: "Discover important patterns",
    prompt: "Analyze this dataset and give me the most important insights and patterns I should know before doing further analysis or machine learning.",
    icon: "✦",
  },
];

function formatContent(text: string) {
  if (!text) return null;

  return text.split("\n").map((line, index) => {
    const trimmed = line.trim();

    if (!trimmed) {
      return <div key={index} className="h-2" />;
    }

    if (/^#{1,3}\s/.test(trimmed)) {
      return (
        <div
          key={index}
          className="mt-4 mb-2 text-[15px] font-bold text-slate-900"
        >
          {trimmed.replace(/^#{1,3}\s/, "")}
        </div>
      );
    }

    if (/^[-*]\s/.test(trimmed)) {
      return (
        <div key={index} className="flex gap-2 leading-7">
          <span className="mt-[2px] text-indigo-500">•</span>
          <span>{formatInline(trimmed.replace(/^[-*]\s/, ""))}</span>
        </div>
      );
    }

    if (/^\d+\.\s/.test(trimmed)) {
      const match = trimmed.match(/^(\d+)\.\s(.*)$/);

      return (
        <div key={index} className="flex gap-2 leading-7">
          <span className="font-semibold text-indigo-600">
            {match?.[1]}.
          </span>
          <span>{formatInline(match?.[2] || "")}</span>
        </div>
      );
    }

    return (
      <div key={index} className="leading-7">
        {formatInline(trimmed)}
      </div>
    );
  });
}

function formatInline(text: string) {
  const parts = text.split(/(\*\*.*?\*\*)/g);

  return parts.map((part, index) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return (
        <strong key={index} className="font-semibold text-slate-900">
          {part.slice(2, -2)}
        </strong>
      );
    }

    return <span key={index}>{part}</span>;
  });
}

export default function AskNexoraPage() {
  const params = useParams();
  const router = useRouter();

  const datasetId = params?.id;

  const [dataset, setDataset] = useState<Dataset | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [conversationId, setConversationId] = useState<string | null>(null);

  const [loadingDataset, setLoadingDataset] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const getToken = () => {
    if (typeof window === "undefined") return null;
    return localStorage.getItem("token");
  };

  useEffect(() => {
    if (!datasetId) return;

    loadDataset();
  }, [datasetId]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({
      behavior: "smooth",
    });
  }, [messages, sending]);

  async function loadDataset() {
    try {
      setLoadingDataset(true);
      setError("");

      const token = getToken();

      if (!token) {
        router.push("/login");
        return;
      }

      const response = await axios.get(`${API}/upload/datasets`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      const datasets = Array.isArray(response.data)
        ? response.data
        : response.data?.datasets || [];

      const found = datasets.find(
        (item: Dataset) => String(item.id) === String(datasetId)
      );

      if (!found) {
        setError("Dataset not found or you do not have access to it.");
        return;
      }

      setDataset(found);

      setMessages([
        {
          id: "welcome",
          role: "assistant",
          content: `I'm Nexora AI, your data analyst.

I'm ready to analyze **${found.name || found.original_filename || "this dataset"}**.

You can ask me about the dataset structure, data quality, columns, relationships, patterns, insights, or what you should do next.

What would you like to know?`,
        },
      ]);
    } catch (err: any) {
      console.error("Dataset loading error:", err);

      if (err?.response?.status === 401) {
        localStorage.removeItem("token");
        router.push("/login");
        return;
      }

      setError(
        err?.response?.data?.message ||
          "Unable to load this dataset. Please try again."
      );
    } finally {
      setLoadingDataset(false);
    }
  }

  async function sendMessage(customPrompt?: string) {
    const messageToSend = (customPrompt ?? input).trim();

    if (!messageToSend || sending || !datasetId) return;

    const token = getToken();

    if (!token) {
      router.push("/login");
      return;
    }

    setError("");
    setInput("");

    const userMessage: Message = {
      id: `user-${Date.now()}`,
      role: "user",
      content: messageToSend,
    };

    setMessages((previous) => [...previous, userMessage]);
    setSending(true);

    try {
      const response = await axios.post(
        `${API}/ai/ask/${datasetId}`,
        {
          message: messageToSend,
          conversationId,
        },
        {
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
        }
      );

      const data = response.data;

      if (data?.conversationId) {
        setConversationId(data.conversationId);
      }

      const assistantMessage: Message = {
        id: `assistant-${Date.now()}`,
        role: "assistant",
        content:
          data?.message ||
          "I couldn't generate an answer for that question.",
        toolsUsed: data?.toolsUsed || [],
      };

      setMessages((previous) => [...previous, assistantMessage]);
    } catch (err: any) {
      console.error("Nexora AI error:", err);

      const status = err?.response?.status;

      if (status === 401) {
        localStorage.removeItem("token");
        router.push("/login");
        return;
      }

      if (status === 404) {
        setError(
          "The AI endpoint or dataset could not be found. Make sure the backend is running."
        );
      } else if (status === 500) {
        setError(
          err?.response?.data?.message ||
            "Nexora AI encountered a server error. Check the backend terminal."
        );
      } else {
        setError(
          err?.response?.data?.message ||
            "Something went wrong while contacting Nexora AI."
        );
      }

      setMessages((previous) => [
        ...previous,
        {
          id: `error-${Date.now()}`,
          role: "assistant",
          content:
            "I couldn't complete that analysis. Please check the error message below and try again.",
        },
      ]);
    } finally {
      setSending(false);

      setTimeout(() => {
        textareaRef.current?.focus();
      }, 50);
    }
  }

  function handleKeyDown(
    event: React.KeyboardEvent<HTMLTextAreaElement>
  ) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      sendMessage();
    }
  }

  function clearConversation() {
    setConversationId(null);

    if (dataset) {
      setMessages([
        {
          id: `welcome-${Date.now()}`,
          role: "assistant",
          content: `I'm ready to analyze **${
            dataset.name || dataset.original_filename || "this dataset"
          }**.

Ask me anything about your data.`,
        },
      ]);
    }
  }

  if (loadingDataset) {
    return (
      <main className="min-h-screen bg-[#f5f7fa] flex items-center justify-center">
        <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-5 py-4 shadow-sm">
          <div className="h-5 w-5 animate-spin rounded-full border-2 border-slate-200 border-t-indigo-600" />
          <span className="text-sm font-medium text-slate-600">
            Loading dataset...
          </span>
        </div>
      </main>
    );
  }

  if (!dataset) {
    return (
      <main className="min-h-screen bg-[#f5f7fa] p-6">
        <div className="mx-auto max-w-2xl rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
          <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-red-50 text-xl text-red-600">
            !
          </div>

          <h1 className="text-xl font-bold text-slate-900">
            Unable to open dataset
          </h1>

          <p className="mt-2 text-sm text-slate-500">
            {error || "This dataset could not be loaded."}
          </p>

          <button
            onClick={() => router.push("/datasets")}
            className="mt-6 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800"
          >
            Back to Datasets
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#f5f7fa] text-slate-900">
      {/* TOP HEADER */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="flex h-[68px] items-center justify-between px-5 lg:px-7">
          <div className="flex min-w-0 items-center gap-4">
            <button
              onClick={() => router.push(`/datasets/${datasetId}`)}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
              title="Back to dataset"
            >
              ←
            </button>

            <div className="h-7 w-px bg-slate-200" />

            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-600 text-sm font-bold text-white shadow-sm">
                N
              </div>

              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h1 className="truncate text-sm font-bold text-slate-900">
                    Ask Nexora AI
                  </h1>

                  <span className="hidden rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-emerald-700 sm:inline-flex">
                    AI Analyst
                  </span>
                </div>

                <p className="truncate text-xs text-slate-500">
                  {dataset.name || dataset.original_filename || "Dataset"}
                </p>
              </div>
            </div>
          </div>

          <div className="hidden items-center gap-2 md:flex">
            <button
              onClick={() =>
                router.push(`/datasets/${datasetId}/analytics`)
              }
              className="rounded-lg px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 hover:text-slate-900"
            >
              Analytics
            </button>

            <button
              onClick={() =>
                router.push(`/datasets/${datasetId}/visualization`)
              }
              className="rounded-lg px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 hover:text-slate-900"
            >
              Visualization
            </button>

            <button
              onClick={() => router.push(`/datasets/${datasetId}/ml`)}
              className="rounded-lg px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 hover:text-slate-900"
            >
              ML Modeling
            </button>

            <button
              onClick={clearConversation}
              className="ml-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              New Chat
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto flex max-w-[1500px]">
        {/* LEFT SIDEBAR */}
        <aside className="hidden w-[245px] shrink-0 border-r border-slate-200 bg-white lg:block">
          <div className="sticky top-[68px] p-5">
            <div className="mb-5">
              <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">
                Workspace
              </p>

              <div className="mt-3 rounded-xl border border-indigo-100 bg-indigo-50/60 p-3">
                <div className="flex items-center gap-2">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-xs font-bold text-white">
                    AI
                  </div>

                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900">
                      Ask Nexora
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Dataset analyst
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <nav className="space-y-1">
              <button
                onClick={() =>
                  router.push(`/datasets/${datasetId}`)
                }
                className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                <span className="w-5 text-center">▣</span>
                Dataset Overview
              </button>

              <button
                onClick={() =>
                  router.push(`/datasets/${datasetId}/analytics`)
                }
                className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                <span className="w-5 text-center">◫</span>
                Analytics
              </button>

              <button
                onClick={() =>
                  router.push(`/datasets/${datasetId}/visualization`)
                }
                className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                <span className="w-5 text-center">▥</span>
                Visual Analysis
              </button>

              <button
                onClick={() =>
                  router.push(`/datasets/${datasetId}/preprocessing`)
                }
                className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                <span className="w-5 text-center">⌘</span>
                Data Preparation
              </button>

              <button
                onClick={() => router.push(`/datasets/${datasetId}/ml`)}
                className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                <span className="w-5 text-center">◉</span>
                ML Modeling
              </button>
            </nav>

            <div className="my-6 border-t border-slate-100" />

            <div>
              <p className="mb-3 text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">
                Dataset Snapshot
              </p>

              <div className="space-y-2">
                <div className="rounded-lg border border-slate-100 bg-slate-50 p-3">
                  <p className="text-[10px] font-medium uppercase tracking-wide text-slate-400">
                    Rows
                  </p>
                  <p className="mt-1 text-lg font-bold text-slate-900">
                    {dataset.row_count?.toLocaleString() ?? "—"}
                  </p>
                </div>

                <div className="rounded-lg border border-slate-100 bg-slate-50 p-3">
                  <p className="text-[10px] font-medium uppercase tracking-wide text-slate-400">
                    Columns
                  </p>
                  <p className="mt-1 text-lg font-bold text-slate-900">
                    {dataset.column_count?.toLocaleString() ?? "—"}
                  </p>
                </div>

                <div className="rounded-lg border border-emerald-100 bg-emerald-50/50 p-3">
                  <p className="text-[10px] font-medium uppercase tracking-wide text-emerald-600">
                    Status
                  </p>
                  <div className="mt-1 flex items-center gap-2">
                    <span className="h-2 w-2 rounded-full bg-emerald-500" />
                    <p className="text-xs font-bold text-emerald-700">
                      {dataset.status || "Ready"}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </aside>

        {/* MAIN CHAT */}
        <section className="flex min-h-[calc(100vh-68px)] min-w-0 flex-1 flex-col">
          <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col px-4 py-7 sm:px-6 lg:px-8">
            {messages.length === 1 && !sending && (
              <div className="mb-7">
                <div className="mb-5">
                  <p className="text-xs font-semibold text-indigo-600">
                    NEXORA AI
                  </p>

                  <h2 className="mt-1 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
                    What would you like to know?
                  </h2>

                  <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">
                    Ask questions in plain English. Nexora AI will inspect
                    your actual dataset and explain the results.
                  </p>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  {suggestedQuestions.map((item) => (
                    <button
                      key={item.title}
                      onClick={() => sendMessage(item.prompt)}
                      className="group rounded-xl border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:-translate-y-[1px] hover:border-indigo-200 hover:shadow-md"
                    >
                      <div className="flex items-start gap-3">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-sm font-bold text-indigo-600 transition group-hover:bg-indigo-50">
                          {item.icon}
                        </div>

                        <div>
                          <p className="text-sm font-bold text-slate-800">
                            {item.title}
                          </p>

                          <p className="mt-1 text-xs leading-5 text-slate-500">
                            {item.description}
                          </p>
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* CONVERSATION */}
            <div className="flex-1 space-y-6">
              {messages.map((message) => (
                <div
                  key={message.id}
                  className={
                    message.role === "user"
                      ? "flex justify-end"
                      : "flex items-start gap-3"
                  }
                >
                  {message.role === "assistant" && (
                    <div className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-600 text-[11px] font-bold text-white shadow-sm">
                      N
                    </div>
                  )}

                  <div
                    className={
                      message.role === "user"
                        ? "max-w-[82%] rounded-2xl rounded-br-md bg-slate-900 px-4 py-3 text-sm leading-6 text-white shadow-sm"
                        : "min-w-0 max-w-[88%] rounded-2xl rounded-tl-md border border-slate-200 bg-white px-5 py-4 text-sm text-slate-600 shadow-sm"
                    }
                  >
                    <div className="whitespace-pre-wrap">
                      {message.role === "assistant"
                        ? formatContent(message.content)
                        : message.content}
                    </div>

                    {message.role === "assistant" &&
                      message.toolsUsed &&
                      message.toolsUsed.length > 0 && (
                        <div className="mt-4 flex items-center gap-2 border-t border-slate-100 pt-3">
                          <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-50 text-[10px] text-emerald-600">
                            ✓
                          </span>

                          <span className="text-[10px] font-medium text-slate-400">
                            Analyzed your dataset
                          </span>
                        </div>
                      )}
                  </div>
                </div>
              ))}

              {sending && (
                <div className="flex items-start gap-3">
                  <div className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-600 text-[11px] font-bold text-white">
                    N
                  </div>

                  <div className="rounded-2xl rounded-tl-md border border-slate-200 bg-white px-5 py-4 shadow-sm">
                    <div className="flex items-center gap-3">
                      <div className="flex gap-1">
                        <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-indigo-500 [animation-delay:-0.3s]" />
                        <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-indigo-500 [animation-delay:-0.15s]" />
                        <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-indigo-500" />
                      </div>

                      <span className="text-xs font-medium text-slate-500">
                        Nexora is analyzing your data...
                      </span>
                    </div>
                  </div>
                </div>
              )}

              <div ref={messagesEndRef} />
            </div>

            {/* ERROR */}
            {error && (
              <div className="mt-4 flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3">
                <span className="mt-0.5 font-bold text-red-600">!</span>

                <div>
                  <p className="text-xs font-bold text-red-800">
                    Something went wrong
                  </p>

                  <p className="mt-1 text-xs leading-5 text-red-700">
                    {error}
                  </p>
                </div>
              </div>
            )}

            {/* INPUT */}
            <div className="sticky bottom-0 mt-7 bg-[#f5f7fa] pb-2 pt-2">
              <div className="rounded-2xl border border-slate-300 bg-white shadow-lg shadow-slate-200/50 focus-within:border-indigo-400 focus-within:ring-4 focus-within:ring-indigo-50">
                <textarea
                  ref={textareaRef}
                  value={input}
                  onChange={(event) => setInput(event.target.value)}
                  onKeyDown={handleKeyDown}
                  disabled={sending}
                  rows={2}
                  placeholder="Ask anything about your dataset..."
                  className="max-h-40 min-h-[76px] w-full resize-none rounded-2xl bg-transparent px-4 pt-4 text-sm leading-6 text-slate-800 outline-none placeholder:text-slate-400 disabled:cursor-not-allowed disabled:opacity-60"
                />

                <div className="flex items-center justify-between px-3 pb-3">
                  <div className="hidden items-center gap-2 text-[10px] text-slate-400 sm:flex">
                    <span className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-medium">
                      Enter
                    </span>
                    <span>to send</span>
                    <span className="ml-1 rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-medium">
                      Shift + Enter
                    </span>
                    <span>new line</span>
                  </div>

                  <span className="text-[10px] text-slate-400 sm:hidden">
                    Enter to send
                  </span>

                  <button
                    onClick={() => sendMessage()}
                    disabled={!input.trim() || sending}
                    className="flex h-9 items-center gap-2 rounded-lg bg-indigo-600 px-4 text-xs font-bold text-white shadow-sm transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400"
                  >
                    {sending ? "Analyzing..." : "Ask Nexora"}
                    {!sending && <span>→</span>}
                  </button>
                </div>
              </div>

              <p className="mt-2 text-center text-[10px] text-slate-400">
                Nexora AI analyzes your actual dataset. Always verify
                important decisions against the underlying data.
              </p>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}