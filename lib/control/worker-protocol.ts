// Contrato da API usada pelo worker do PC. Valida tudo o que chega de fora antes de
// tocar na base de dados. Sem dependências em tempo de execução (testável com node:test).

export const WORKER_KINDS = ["social.new_animal", "contact.reply"] as const;

/** Maximum accepted request body, in characters. */
export const MAX_WORKER_BODY = 50_000;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** The worker's self-chosen name, namespaced so it can never pose as the server. */
export function workerName(header: string | null): string | null {
  const name = (header ?? "pc").trim();
  return /^[A-Za-z0-9._-]{1,40}$/.test(name) ? `agente:${name}` : null;
}

/** Worker tokens shorter than this are treated as not configured. */
export const MIN_WORKER_TOKEN_LENGTH = 32;

export type ClaimRequest = { kinds: string[] | null; limit: number };

export function parseClaimRequest(value: unknown): ClaimRequest | null {
  if (value === null || value === undefined) return { kinds: null, limit: 5 };
  if (!isRecord(value)) return null;
  let kinds: string[] | null = null;
  if (value.kinds !== undefined) {
    if (
      !Array.isArray(value.kinds) ||
      value.kinds.length === 0 ||
      !value.kinds.every(
        (k) =>
          typeof k === "string" &&
          (WORKER_KINDS as readonly string[]).includes(k),
      )
    )
      return null;
    kinds = [...new Set(value.kinds as string[])];
  }
  const limit = value.limit === undefined ? 5 : value.limit;
  if (
    typeof limit !== "number" ||
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > 20
  )
    return null;
  return { kinds, limit };
}

export type RunReport = {
  model: string | null;
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
  durationMs: number;
};

export type TaskReport =
  | {
      action: "propose";
      title: string;
      body: string;
      details: Record<string, string | number | boolean>;
      model: string | null;
      run: RunReport | null;
    }
  | { action: "fail"; error: string; retry: boolean; run: RunReport | null };

const count = (value: unknown, max: number) =>
  value === undefined
    ? 0
    : typeof value === "number" &&
        Number.isFinite(value) &&
        value >= 0 &&
        value <= max
      ? value
      : null;

function parseRun(value: unknown): RunReport | null | undefined {
  if (value === undefined || value === null) return null;
  if (!isRecord(value)) return undefined;
  const model =
    value.model === undefined || value.model === null
      ? null
      : typeof value.model === "string" && value.model.length <= 80
        ? value.model.trim() || null
        : undefined;
  const inputTokens = count(value.input_tokens, 10_000_000),
    outputTokens = count(value.output_tokens, 10_000_000),
    costUsd = count(value.cost_usd, 1000),
    durationMs = count(value.duration_ms, 86_400_000);
  if (
    model === undefined ||
    inputTokens === null ||
    outputTokens === null ||
    costUsd === null ||
    durationMs === null
  )
    return undefined;
  return {
    model,
    inputTokens: Math.round(inputTokens),
    outputTokens: Math.round(outputTokens),
    costUsd,
    durationMs: Math.round(durationMs),
  };
}

/** Only flat, small, primitive details are kept; the UI never renders them as HTML. */
function parseDetails(value: unknown) {
  if (value === undefined || value === null) return {};
  if (!isRecord(value)) return null;
  const entries = Object.entries(value);
  if (entries.length > 12) return null;
  const details: Record<string, string | number | boolean> = {};
  for (const [key, item] of entries) {
    if (!/^[a-z_]{1,40}$/.test(key)) return null;
    if (typeof item === "string" && item.length <= 500) details[key] = item;
    else if (typeof item === "number" && Number.isFinite(item))
      details[key] = item;
    else if (typeof item === "boolean") details[key] = item;
    else return null;
  }
  return details;
}

export function parseTaskReport(value: unknown): TaskReport | null {
  if (!isRecord(value)) return null;
  const run = parseRun(value.run);
  if (run === undefined) return null;
  if (value.action === "propose") {
    const title = typeof value.title === "string" ? value.title.trim() : "";
    const body = typeof value.body === "string" ? value.body.trim() : "";
    const details = parseDetails(value.details);
    const model =
      value.model === undefined || value.model === null
        ? null
        : typeof value.model === "string" && value.model.length <= 80
          ? value.model.trim() || null
          : undefined;
    if (
      !title ||
      title.length > 200 ||
      !body ||
      body.length > 10_000 ||
      !details ||
      model === undefined
    )
      return null;
    return { action: "propose", title, body, details, model, run };
  }
  if (value.action === "fail") {
    const error =
      typeof value.error === "string" ? value.error.trim().slice(0, 500) : "";
    if (!error) return null;
    if (value.retry !== undefined && typeof value.retry !== "boolean")
      return null;
    return { action: "fail", error, retry: value.retry !== false, run };
  }
  return null;
}
