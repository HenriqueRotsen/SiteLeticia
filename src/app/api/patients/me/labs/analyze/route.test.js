import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  analyze: vi.fn(),
  afterTasks: []
}));

vi.mock("next/server", async (importOriginal) => {
  const actual = await importOriginal();
  return { ...actual, after: (task) => mocks.afterTasks.push(task) };
});
vi.mock("@/lib/auth", () => ({
  requirePatient: async () => ({ ctx: { patient: { id: "p1" } } })
}));
vi.mock("@/lib/labs/analyze-report", () => ({ analyzeStoredLabReport: mocks.analyze }));
vi.mock("@/lib/supabaseAdmin", () => {
  function query(table) {
    const chain = {
      select: () => chain,
      eq: () => chain,
      in: () => chain,
      order: async () => ({ data: [], error: null }),
      maybeSingle: async () => ({
        data: table === "lab_reports" ? { id: "r1", uploaded_by: "patient", status: "draft" } : null,
        error: null
      })
    };
    return chain;
  }
  return { createSupabaseAdmin: () => ({ from: query }) };
});

const { POST } = await import("./route");

function call(body) {
  return POST(
    new Request("http://localhost/api/patients/me/labs/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body)
    })
  );
}

describe("POST /api/patients/me/labs/analyze", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.afterTasks = [];
  });

  it("returns the result when the analysis is quick", async () => {
    mocks.analyze.mockResolvedValue({
      report: { id: "r1", status: "draft", created_at: "2026-12-04T10:00:00Z", uploaded_by: "patient" },
      fulfillment: { doneCount: 2 },
      validation: { ok: true }
    });
    const res = await call({ reportId: "r1", declaredTiming: "after", waitMs: 5_000 });
    expect(res.status).toBe(200);
    expect((await res.json()).fulfillment.doneCount).toBe(2);
    expect(mocks.afterTasks).toHaveLength(0);
  });

  it("answers in time and keeps a slow analysis running in the background", async () => {
    let finish;
    mocks.analyze.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    const started = Date.now();
    const res = await call({ reportId: "r1", declaredTiming: "after", waitMs: 1_500 });
    const elapsed = Date.now() - started;

    expect(res.status).toBe(202);
    expect((await res.json()).pending).toBe(true);
    expect(elapsed).toBeGreaterThanOrEqual(1_400);
    expect(elapsed).toBeLessThan(4_000);
    expect(mocks.afterTasks).toHaveLength(1);

    // A tarefa em segundo plano espera a análise terminar.
    const background = mocks.afterTasks[0]();
    finish({ report: { id: "r1" } });
    await expect(background).resolves.toBeUndefined();
  });

  it("still reports a wrong-patient PDF when it is detected in time", async () => {
    const err = Object.assign(new Error("Este exame não é seu."), { code: "wrong_patient", validation: { code: "wrong_patient" } });
    mocks.analyze.mockRejectedValue(err);
    const res = await call({ reportId: "r1", declaredTiming: "after" });
    expect(res.status).toBe(422);
    expect((await res.json()).code).toBe("wrong_patient");
  });
});
