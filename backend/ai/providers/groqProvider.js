"use strict";

const OpenAI = require("openai");
const { getProviderConfig } = require("./aiProvider");

const GROQ_BASE_URL = "https://api.groq.com/openai/v1";
let client = null;
let clientApiKey = null;

function getGroqClient() {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey || !apiKey.trim()) throw new Error("GROQ_API_KEY is missing. Configure it in backend/.env.");
  if (!client || clientApiKey !== apiKey) {
    client = new OpenAI({ apiKey, baseURL: GROQ_BASE_URL, timeout: 60000, maxRetries: 0 });
    clientApiKey = apiKey;
  }
  return client;
}

function getModel() { return getProviderConfig("groq").model; }
function normalizeMessages(messages) {
  if (!Array.isArray(messages) || !messages.length) throw new Error("messages must be a non-empty array.");
  return messages.map((message) => {
    if (!message || typeof message !== "object" || typeof message.role !== "string") throw new Error("Each message must contain a valid role.");
    if (!["system", "user", "assistant", "tool"].includes(message.role)) throw new Error(`Unsupported message role: ${message.role}`);
    return { ...message };
  });
}
function normalizeUsage(usage) {
  if (!usage) return null;
  return { promptTokens: usage.prompt_tokens ?? 0, completionTokens: usage.completion_tokens ?? 0, totalTokens: usage.total_tokens ?? 0 };
}
function makeMessages({ messages, systemPrompt, prompt }) {
  if (Array.isArray(messages) && messages.length) return normalizeMessages(messages);
  if (typeof prompt === "string" && prompt.trim()) {
    const result = [];
    if (typeof systemPrompt === "string" && systemPrompt.trim()) result.push({ role: "system", content: systemPrompt });
    result.push({ role: "user", content: prompt });
    return result;
  }
  throw new Error("Provide either a non-empty messages array or a non-empty prompt.");
}
async function generate(options = {}) {
  const messages = makeMessages(options);
  const request = { model: options.model || getModel(), messages, max_completion_tokens: Number.isInteger(options.maxTokens) && options.maxTokens > 0 ? options.maxTokens : 1024 };
  if (typeof options.temperature === "number" && Number.isFinite(options.temperature)) request.temperature = options.temperature;
  const response = await getGroqClient().chat.completions.create(request);
  const choice = response.choices?.[0];
  if (!choice) throw new Error("Groq returned no response choices.");
  const content = choice.message?.content;
  const text = typeof content === "string" ? content : Array.isArray(content) ? content.filter(p => p.type === "text").map(p => p.text || "").join("") : "";
  return { text, model: response.model || request.model, usage: normalizeUsage(response.usage), finishReason: choice.finish_reason || null };
}
async function generateStructured(options = {}) {
  const messages = makeMessages(options);
  const request = { model: options.model || getModel(), messages, response_format: { type: "json_object" }, max_completion_tokens: Number.isInteger(options.maxTokens) && options.maxTokens > 0 ? options.maxTokens : 1024 };
  if (typeof options.temperature === "number" && Number.isFinite(options.temperature)) request.temperature = options.temperature;
  const response = await getGroqClient().chat.completions.create(request);
  const choice = response.choices?.[0];
  if (!choice) throw new Error("Groq returned no response choices for structured output.");
  const text = choice.message?.content;
  if (typeof text !== "string" || !text.trim()) throw new Error("Groq returned an empty structured response.");
  let data;
  try { data = JSON.parse(text); } catch { throw new Error("Groq returned invalid JSON. Please retry the structured request."); }
  return { data, text, model: response.model || request.model, usage: normalizeUsage(response.usage), finishReason: choice.finish_reason || null };
}
async function embed() { throw new Error("Groq embeddings are not configured. Use NEXORA AI's separately configured embedding service."); }
async function healthCheck() {
  try {
    const response = await getGroqClient().chat.completions.create({ model: getModel(), messages: [{ role: "user", content: "Reply with exactly: OK" }], max_completion_tokens: 16 });
    return { provider: "groq", configured: true, healthy: Boolean(response.choices?.[0]?.message), model: response.model || getModel() };
  } catch (error) {
    return { provider: "groq", configured: Boolean(process.env.GROQ_API_KEY), healthy: false, model: getModel(), error: error.message, status: error.status || null };
  }
}
module.exports = { name: "groq", generate, generateStructured, embed, healthCheck, getGroqClient, getModel };
