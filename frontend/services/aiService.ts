import api from "@/lib/api";

/* =========================================================
   TYPES
   ========================================================= */

export interface AskNexoraRequest {
  message: string;
  conversationId?: string | null;
}

export interface AskNexoraResponse {
  success: boolean;

  message?: string;

  conversationId?: string | null;

  interactionId?: string;

  model?: string;

  dataset?: {
    id?: number;
    name?: string;
    filename?: string;
    rows?: number;
    columns?: number;
  };

  routing?: {
    route?: string;
    operation?: string;
    confidence?: number;
  };

  enginePlan?: {
    data?: boolean;
    rag?: boolean;
    ml?: boolean;
    llm?: boolean;
  };

  toolsUsed?: string[];

  toolRounds?: number;

  evidence?: unknown[];

  citations?: unknown[];

  calculations?: unknown[];

  insights?: unknown[];

  visualization?: unknown;

  validation?: unknown;

  grounded?: boolean;

  error?: string;
}

/* =========================================================
   ASK NEXORA
   ========================================================= */

export async function askNexora(
  datasetId: number | string,
  request: AskNexoraRequest
): Promise<AskNexoraResponse> {
  const response = await api.post<AskNexoraResponse>(
    `/ai/ask/${datasetId}`,
    request
  );

  return response.data;
}

/* =========================================================
   UNDERSTAND DATASET
   ========================================================= */

export async function understandDataset(
  datasetId: number | string
) {
  const response = await api.get(
    `/ai/understand/${datasetId}`
  );

  return response.data;
}

/* =========================================================
   RUN AI TOOL
   ========================================================= */

export async function runAITool(
  datasetId: number | string,
  tool: string,
  args: Record<string, unknown> = {}
) {
  const response = await api.post(
    `/ai/tool/${datasetId}`,
    {
      tool,
      args,
    }
  );

  return response.data;
}