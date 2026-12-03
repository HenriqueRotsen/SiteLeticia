import { describe, expect, it } from "vitest";
import { SEED_TEMPLATES, contractHash, signatureRecord } from "@/lib/contracts/core";
import { buildContractPdf } from "@/lib/contracts/pdf";

describe("buildContractPdf", () => {
  it("builds a preview PDF even with characters the PDF font lacks", async () => {
    const bytes = await buildContractPdf({ title: "Contrato — prévia", body: "Olá, Maria.\n\nValor: R$ 400,00 😀", preview: true });
    expect(Buffer.from(bytes.slice(0, 5)).toString()).toBe("%PDF-");
  });

  it("builds a signed contract across pages without throwing", async () => {
    const body = `${SEED_TEMPLATES[0].body}\n\n`.repeat(6);
    const hash = await contractHash("Contrato", body);
    const sig = (role) =>
      signatureRecord({ role, name: "Maria José da Silva", cpf: "52998224725", email: "maria@email.com", ip: "189.6.0.1", hash });
    const bytes = await buildContractPdf({
      title: SEED_TEMPLATES[0].title,
      body,
      contract: { content_hash: hash, patient_name: "Maria", professional_signature: sig("professional"), patient_signature: sig("patient") },
      siteUrl: "https://www.leticiavrcunha.com.br"
    });
    expect(bytes.length).toBeGreaterThan(3000);
  });
});
