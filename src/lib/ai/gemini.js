/**
 * Cliente mínimo da Gemini API (Google AI Studio).
 * Docs: https://ai.google.dev/api/generate-content
 */

// O modelo é escolhido sozinho: o sistema pergunta ao Google quais modelos a chave pode usar
// e fica com o melhor "flash" estável. GEMINI_MODEL só é necessário para forçar um modelo
// (vazio ou "auto" = automático). Se um modelo sair de linha, o próximo da lista é usado.
const STATIC_FALLBACKS = ["gemini-flash-latest", "gemini-2.5-flash", "gemini-flash-lite-latest"];
const MODEL_CACHE_MS = 6 * 60 * 60 * 1000;
const MAX_AUTO_CANDIDATES = 3;
const MAX_INLINE_PDF_BYTES = 8 * 1024 * 1024;
// Tempo máximo por modelo e no total (as rotas de exame têm até 60 s): um modelo lento ou
// travado não pode consumir o tempo das tentativas seguintes.
const PER_MODEL_TIMEOUT_MS = 25_000;
const DEFAULT_BUDGET_MS = 50_000;
const MIN_ATTEMPT_MS = 4_000;

let modelCache = { at: 0, models: null };

export function getGeminiApiKey() {
  return process.env.GEMINI_API_KEY || process.env.GOOGLE_GEMINI_API_KEY || "";
}

/** Modelo forçado pelo ambiente, ou null no modo automático. */
export function getGeminiModel() {
  const forced = String(process.env.GEMINI_MODEL || "").trim();
  return forced && forced.toLowerCase() !== "auto" ? forced.replace(/^models\//, "") : null;
}

export function hasGeminiConfigured() {
  return Boolean(getGeminiApiKey());
}

export function canSendPdfInline(buffer) {
  return Boolean(buffer?.length) && buffer.length <= MAX_INLINE_PDF_BYTES;
}

const EXCLUDED = /(tts|image|imagen|audio|live|embedding|embed|aqa|vision|thinking|computer-use|robotics|learnlm|gemma|native)/;

function versionOf(name) {
  const match = name.match(/^gemini-(\d+(?:\.\d+)?)/);
  return match ? Number(match[1]) : 0;
}

/**
 * Ordena os modelos disponíveis do melhor para o pior para ler laudos:
 * flash estável mais novo → apelido "flash-latest" → flash em prévia → flash-lite → pro.
 * Recebe nomes como "models/gemini-2.5-flash" e devolve sem o prefixo.
 */
export function rankGeminiModels(names = []) {
  const clean = [...new Set(names.map((name) => String(name).replace(/^models\//, "")))].filter(
    (name) => name.startsWith("gemini-") && !EXCLUDED.test(name)
  );
  const tier = (name) => {
    const preview = /(preview|exp|experimental)/.test(name);
    if (/flash-lite/.test(name)) return name.endsWith("-latest") ? 4 : preview ? 6 : 5;
    if (/flash/.test(name)) {
      if (name === "gemini-flash-latest") return 1;
      if (/^gemini-\d+(\.\d+)?-flash(-\d{3})?$/.test(name)) return 0;
      return preview ? 3 : 2;
    }
    if (/pro/.test(name)) return preview ? 8 : 7;
    return 9;
  };
  return clean
    .map((name) => ({ name, tier: tier(name), version: versionOf(name) }))
    .filter((item) => item.tier < 9)
    .sort((a, b) => a.tier - b.tier || b.version - a.version || a.name.length - b.name.length || a.name.localeCompare(b.name))
    .map((item) => item.name);
}

/** Lista (com cache) os modelos que a chave pode usar para gerar conteúdo. */
async function availableModels(apiKey) {
  if (modelCache.models && Date.now() - modelCache.at < MODEL_CACHE_MS) return modelCache.models;
  try {
    const response = await fetch("https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000", {
      headers: { "x-goog-api-key": apiKey },
      signal: AbortSignal.timeout(8000)
    });
    if (!response.ok) return null;
    const payload = await response.json();
    const names = (payload.models || [])
      .filter((model) => (model.supportedGenerationMethods || []).includes("generateContent"))
      .map((model) => model.name);
    const ranked = rankGeminiModels(names);
    if (ranked.length) modelCache = { at: Date.now(), models: ranked };
    return ranked.length ? ranked : null;
  } catch {
    return null;
  }
}

/** Esquece a lista guardada (ex.: um modelo dela deixou de existir). */
export function resetGeminiModelCache() {
  modelCache = { at: 0, models: null };
}

async function modelCandidates(apiKey) {
  const forced = getGeminiModel();
  const auto = (await availableModels(apiKey)) || [];
  return [...new Set([forced, ...auto.slice(0, MAX_AUTO_CANDIDATES), ...STATIC_FALLBACKS].filter(Boolean))];
}

function extractTextFromResponse(payload) {
  const parts = payload?.candidates?.[0]?.content?.parts || [];
  return parts
    .map((part) => part?.text || "")
    .join("\n")
    .trim();
}

function stripJsonFence(text) {
  const trimmed = String(text || "").trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return fenced ? fenced[1].trim() : trimmed;
}

function buildRequestBody({ prompt, system, pdfBuffer, temperature, json }) {
  const parts = [];

  if (pdfBuffer && canSendPdfInline(pdfBuffer)) {
    parts.push({
      inline_data: {
        mime_type: "application/pdf",
        data: Buffer.from(pdfBuffer).toString("base64")
      }
    });
  }

  parts.push({ text: prompt });

  const body = {
    contents: [{ role: "user", parts }],
    generationConfig: {
      temperature,
      ...(json ? { responseMimeType: "application/json" } : {})
    }
  };

  if (system) {
    body.systemInstruction = {
      parts: [{ text: system }]
    };
  }

  return body;
}

async function callGeminiModel(model, body, apiKey, timeoutMs = PER_MODEL_TIMEOUT_MS) {
  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs)
    }
  );

  const details = await response.text().catch(() => "");
  return { response, details };
}

/**
 * @param {{
 *   prompt: string,
 *   system?: string,
 *   pdfBuffer?: Buffer|null,
 *   temperature?: number,
 *   json?: boolean,
 *   budgetMs?: number
 * }} options
 */
export async function generateGeminiContent({
  prompt,
  system = "",
  pdfBuffer = null,
  temperature = 0.1,
  json = true,
  budgetMs = DEFAULT_BUDGET_MS
} = {}) {
  const deadline = Date.now() + budgetMs;
  const apiKey = getGeminiApiKey();
  if (!apiKey) return null;

  const body = buildRequestBody({ prompt, system, pdfBuffer, temperature, json });
  const errors = [];

  for (const model of await modelCandidates(apiKey)) {
    const remaining = deadline - Date.now();
    if (remaining < MIN_ATTEMPT_MS) {
      errors.push("tempo esgotado");
      break;
    }
    try {
      const { response, details } = await callGeminiModel(model, body, apiKey, Math.min(PER_MODEL_TIMEOUT_MS, remaining));

      if (!response.ok) {
        // Chave inválida ou sem permissão vale para todos os modelos: não adianta tentar os próximos.
        if (response.status === 401 || response.status === 403 || /API key not valid|API_KEY_INVALID/i.test(details)) {
          throw new Error(
            `Chave da API do Gemini inválida ou sem permissão (${response.status}). Atualize GEMINI_API_KEY no servidor.`
          );
        }
        errors.push(`${model}: ${response.status} ${details.slice(0, 160)}`);
        // Modelo fora de linha ou inexistente: a lista guardada pode estar velha.
        if (response.status === 404) resetGeminiModelCache();
        // Fora de linha, sem cota, sobrecarregado ou erro do Google → tenta o próximo modelo.
        if ([400, 404, 408, 409, 429].includes(response.status) || response.status >= 500) continue;
        throw new Error(`Gemini falhou (${response.status}): ${details.slice(0, 240)}`);
      }

      const payload = JSON.parse(details);
      const text = extractTextFromResponse(payload);
      if (!text) {
        errors.push(`${model}: resposta vazia`);
        continue;
      }

      if (!json) return { text, raw: payload, model };

      try {
        return { data: JSON.parse(stripJsonFence(text)), text, raw: payload, model };
      } catch {
        errors.push(`${model}: JSON inválido`);
        continue;
      }
    } catch (error) {
      if (error?.message?.startsWith("Chave da API do Gemini")) throw error;
      if (error?.name === "TimeoutError" || error?.name === "AbortError") {
        errors.push(`${model}: timeout`);
        continue;
      }
      errors.push(`${model}: ${error.message || "erro"}`);
    }
  }

  throw new Error(`Gemini indisponível. ${errors.slice(0, 3).join(" | ")}`);
}
