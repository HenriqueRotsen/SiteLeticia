import { describe, expect, it } from "vitest";
import {
  SEED_TEMPLATES,
  abbreviateName,
  composeContract,
  contractHash,
  contractVariables,
  customVariables,
  humanizeVariable,
  missingVariables,
  normalizeVerificationCode,
  renderContract,
  sanitizeCustomValues,
  signatureRecord,
  slugifyVariable,
  validateSignature,
  verificationResult
} from "@/lib/contracts/core";

const patient = { full_name: "Maria José da Silva", cpf: "52998224725", phone: "31999990000" };

describe("renderContract", () => {
  it("fills known fields and keeps unknown ones visible", () => {
    const vars = contractVariables({ patient, now: new Date("2026-12-01T15:00:00Z"), priceCents: 40000 });
    const out = renderContract("Eu, {{paciente_nome}}, CPF {{ paciente_cpf }}, {{valor_consulta}}. {{nao_existe}}", vars);
    expect(out).toContain("Eu, Maria José da Silva, CPF 529.982.247-25, R$");
    expect(out).toContain("400,00");
    expect(missingVariables(out)).toEqual(["nao_existe"]);
  });

  it("drops the line of an empty optional field", () => {
    const body = "Plano: 3 meses\nObservações: {{observacoes}}\nFim.";
    expect(renderContract(body, {})).toBe("Plano: 3 meses\nFim.");
  });
});

describe("contractHash", () => {
  it("is stable and changes when the text changes", async () => {
    const a = await contractHash("Título", "Texto");
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(await contractHash("Título", "Texto")).toBe(a);
    expect(await contractHash("Título", "Texto.")).not.toBe(a);
  });
});

describe("validateSignature", () => {
  const ok = { typedName: "maria jose da silva", typedCpf: "529.982.247-25", accepted: true, patient };
  it("accepts the registered name (ignoring accents and case) and CPF", () => {
    expect(validateSignature(ok)).toBeNull();
  });
  it("requires the agreement checkbox", () => {
    expect(validateSignature({ ...ok, accepted: false })).toMatch(/concorda/);
  });
  it("rejects a different name", () => {
    expect(validateSignature({ ...ok, typedName: "Maria Silva" })).toMatch(/nome completo/);
  });
  it("rejects a CPF that does not match the record", () => {
    expect(validateSignature({ ...ok, typedCpf: "111.444.777-35" })).toMatch(/não confere/);
  });
});

describe("signatureRecord", () => {
  it("never stores the full CPF", () => {
    const record = signatureRecord({ role: "patient", name: "Maria", cpf: "52998224725", hash: "abc" });
    expect(record.cpf_masked).toBe("***.982.247-**");
    expect(JSON.stringify(record)).not.toContain("52998224725");
  });
});

describe("campos próprios", () => {
  const body = "Plano: {{plano_contratado}}. Valor: {{valor_do_plano}}. Paciente: {{paciente_nome}}.";
  it("finds only the fields the system does not fill", () => {
    expect(customVariables(body)).toEqual(["plano_contratado", "valor_do_plano"]);
  });
  it("turns a label into a field name and back", () => {
    expect(slugifyVariable("Valor do Plano (R$)")).toBe("valor_do_plano_r");
    expect(humanizeVariable("valor_do_plano")).toBe("Valor do plano");
    expect(humanizeVariable("meta_de_peso")).toBe("Meta de peso");
  });
  it("fills custom values but never lets them override system fields", () => {
    const values = sanitizeCustomValues(body, { plano_contratado: " 3 meses ", paciente_nome: "Outra pessoa", intruso: "x" });
    expect(values).toEqual({ plano_contratado: "3 meses" });
    const out = renderContract(body, { ...values, ...contractVariables({ patient }) });
    expect(out).toContain("Plano: 3 meses.");
    expect(out).toContain("Paciente: Maria José da Silva.");
    expect(missingVariables(out)).toEqual(["valor_do_plano"]);
  });
});

describe("modelos de exemplo", () => {
  it("only need the fields the nutritionist fills on sending", () => {
    for (const template of SEED_TEMPLATES) {
      const preview = composeContract({ ...template, patient, priceCents: 40000 });
      const missing = preview.missing.filter((key) => !customVariables(template.body).includes(key));
      expect(missing).toEqual([]);
    }
  });
});

describe("verificador", () => {
  it("normalizes pasted codes and rejects invalid ones", () => {
    const code = "AB".repeat(32);
    expect(normalizeVerificationCode(` ${code.slice(0, 30)} ${code.slice(30)}\n`)).toBe(code.toLowerCase());
    expect(normalizeVerificationCode("123")).toBeNull();
  });
  it("abbreviates names", () => {
    expect(abbreviateName("Maria José da Silva")).toBe("Maria J. S.");
  });
  it("reports integrity and never exposes the contract text or full names", async () => {
    const hash = await contractHash("Título", "Texto secreto");
    const sig = signatureRecord({ role: "patient", name: "Maria José da Silva", cpf: "52998224725", hash });
    const contract = {
      title: "Título",
      body: "Texto secreto",
      content_hash: hash,
      status: "signed",
      sent_at: "2026-12-01T10:00:00Z",
      signed_at: sig.signed_at,
      patient_signature: sig
    };
    const ok = await verificationResult(contract);
    expect(ok.intact).toBe(true);
    expect(ok.signatures[0]).toMatchObject({ role: "Paciente", name: "Maria J. S.", hash_ok: true });
    expect(JSON.stringify(ok)).not.toContain("Texto secreto");
    expect(JSON.stringify(ok)).not.toContain("Maria José da Silva");
    const tampered = await verificationResult({ ...contract, body: "Texto alterado" });
    expect(tampered.intact).toBe(false);
  });
});
