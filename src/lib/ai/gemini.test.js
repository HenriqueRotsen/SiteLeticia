import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { generateGeminiContent, rankGeminiModels, resetGeminiModelCache } from "@/lib/ai/gemini";

const ok = (text = '{"ok":true}') => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] }), { status: 200 });
const modelList = (names) =>
  new Response(
    JSON.stringify({ models: names.map((name) => ({ name: `models/${name}`, supportedGenerationMethods: ["generateContent"] })) }),
    { status: 200 }
  );
const calledModel = (call) => String(call[0]).match(/models\/([^:?]+):generateContent/)?.[1];

describe("rankGeminiModels", () => {
  it("prefers the newest stable flash and skips special models", () => {
    const ranked = rankGeminiModels([
      "models/gemini-2.0-flash",
      "models/gemini-2.5-pro",
      "models/gemini-3.5-flash",
      "models/gemini-3.6-flash-preview-05-20",
      "models/gemini-flash-latest",
      "models/gemini-2.5-flash-lite",
      "models/gemini-2.5-flash-preview-tts",
      "models/gemini-2.5-flash-image",
      "models/text-embedding-004",
      "models/gemma-3-27b-it"
    ]);
    expect(ranked.slice(0, 4)).toEqual(["gemini-3.5-flash", "gemini-2.0-flash", "gemini-flash-latest", "gemini-3.6-flash-preview-05-20"]);
    expect(ranked).not.toContain("gemini-2.5-flash-preview-tts");
    expect(ranked).not.toContain("gemini-2.5-flash-image");
    expect(ranked).not.toContain("text-embedding-004");
    expect(ranked.at(-1)).toBe("gemini-2.5-pro");
  });
});

describe("generateGeminiContent", () => {
  beforeEach(() => {
    vi.stubEnv("GEMINI_API_KEY", "chave-de-teste");
    vi.stubEnv("GEMINI_MODEL", "");
    resetGeminiModelCache();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("picks the model automatically from the models the key can use", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(modelList(["gemini-2.5-flash", "gemini-9.0-flash", "gemini-2.5-pro"])).mockResolvedValueOnce(ok());
    vi.stubGlobal("fetch", fetchMock);

    const result = await generateGeminiContent({ prompt: "oi" });
    expect(result).toMatchObject({ data: { ok: true }, model: "gemini-9.0-flash" });
    expect(calledModel(fetchMock.mock.calls[1])).toBe("gemini-9.0-flash");
  });

  it("moves on when a model was retired or is out of quota", async () => {
    vi.stubEnv("GEMINI_MODEL", "gemini-1.0-flash");
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(modelList(["gemini-2.5-flash"]))
      .mockResolvedValueOnce(new Response("not found", { status: 404 }))
      .mockResolvedValueOnce(new Response("quota", { status: 429 }))
      .mockResolvedValueOnce(ok());
    vi.stubGlobal("fetch", fetchMock);

    const result = await generateGeminiContent({ prompt: "oi" });
    expect(result.data).toEqual({ ok: true });
    expect(fetchMock.mock.calls.slice(1).map(calledModel)).toEqual(["gemini-1.0-flash", "gemini-2.5-flash", "gemini-flash-latest"]);
  });

  it("still works with the built-in list when the model list is unavailable", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(new Response("boom", { status: 500 })).mockResolvedValueOnce(ok());
    vi.stubGlobal("fetch", fetchMock);

    const result = await generateGeminiContent({ prompt: "oi" });
    expect(result.model).toBe("gemini-flash-latest");
  });

  it("fails fast with a clear message when the API key is rejected", async () => {
    const fetchMock = vi.fn(async () => new Response('{"error":{"code":401}}', { status: 401 }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(generateGeminiContent({ prompt: "oi" })).rejects.toThrow(/GEMINI_API_KEY/);
    // Uma chamada para listar modelos e uma para gerar: nada de insistir com a chave inválida.
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("treats Google's 'API key not valid' 400 as a key problem", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response("bad", { status: 400 }))
      .mockResolvedValueOnce(new Response('{"error":{"message":"API key not valid. Please pass a valid API key."}}', { status: 400 }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(generateGeminiContent({ prompt: "oi" })).rejects.toThrow(/GEMINI_API_KEY/);
  });

  it("stops trying when the time budget runs out", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(modelList(["gemini-2.5-flash"]))
      .mockImplementation(async () => {
        await new Promise((resolve) => setTimeout(resolve, 80));
        return new Response("busy", { status: 503 });
      });
    vi.stubGlobal("fetch", fetchMock);

    await expect(generateGeminiContent({ prompt: "oi", budgetMs: 4_040 })).rejects.toThrow(/indisponível/);
    // Só cabe uma tentativa de geração no orçamento (as demais precisariam de pelo menos 4 s).
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
