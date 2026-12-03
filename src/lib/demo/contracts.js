// Modo demo: contratos em memória (modelos, envio e assinatura), com as mesmas regras das rotas reais.

import { DEMO_ROLE_COOKIE } from "@/lib/demo/config";
import { demoPatient, demoPatientsList, demoPaymentSettings } from "@/lib/demo/data";
import { buildContractPdf, fetchLogoBytes, pdfResponse } from "@/lib/contracts/pdf";
import {
  PROFESSIONAL,
  SEED_TEMPLATES,
  bracketMissing,
  composeContract,
  contractHash,
  contractRow,
  contractVariables,
  humanizeVariable,
  missingVariables,
  normalizeVerificationCode,
  renderContract,
  sanitizeCustomValues,
  signatureRecord,
  validateSignature,
  verificationResult
} from "@/lib/contracts/core";

const DEMO_CPF = "52998224725";

function json(body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

const priceCents = () => demoPaymentSettings.consultation_price_cents || 40000;
const withCpf = (patient) => ({ ...patient, cpf: patient.cpf || DEMO_CPF });

async function build(template, patient, at = Date.now(), values = {}) {
  const body = renderContract(template.body, {
    ...sanitizeCustomValues(template.body, values),
    ...contractVariables({ patient: withCpf(patient), now: new Date(at), priceCents: priceCents() })
  });
  const hash = await contractHash(template.title, body);
  return {
    id: `ctr-${Math.round(at)}-${Math.random().toString(36).slice(2, 7)}`,
    template_id: template.id,
    patient_id: patient.id,
    patient_name: patient.full_name,
    title: template.title,
    body,
    content_hash: hash,
    status: "pending",
    sent_at: new Date(at).toISOString(),
    professional_signature: signatureRecord({
      role: "professional",
      name: PROFESSIONAL.name,
      email: "leticia@demo.local",
      ip: "189.6.0.0",
      userAgent: "Mozilla/5.0 (Macintosh)",
      hash,
      at: new Date(at)
    }),
    patient_signature: null
  };
}

let db = null;

async function data() {
  if (db) return db;
  db = { templates: SEED_TEMPLATES.map((t) => ({ ...t, active: true })), contracts: [] };
  // Um contrato aguardando o paciente e um já assinado, para a demonstração.
  const sent = await build(db.templates[0], demoPatient, Date.now() - 2 * 86_400_000, {
    plano_contratado: "Acompanhamento 3 meses",
    numero_de_consultas: "3 (três) consultas, uma por mês",
    modalidade: "presencial ou online, à escolha do paciente",
    prazo_para_usar_as_consultas: "4 (quatro) meses a partir da primeira consulta",
    valor_do_plano: "R$ 1.080,00 (mil e oitenta reais)",
    forma_de_pagamento: "PIX à vista"
  });
  const signed = await build(db.templates[1], demoPatient, Date.now() - 9 * 86_400_000);
  signed.status = "signed";
  signed.signed_at = new Date(Date.now() - 8 * 86_400_000).toISOString();
  signed.patient_signature = signatureRecord({
    role: "patient",
    name: demoPatient.full_name,
    cpf: DEMO_CPF,
    email: "maria.demo@email.com",
    userId: demoPatient.id,
    ip: "189.6.0.0",
    userAgent: "Mozilla/5.0 (iPhone)",
    hash: signed.content_hash,
    at: new Date(signed.signed_at)
  });
  db.contracts = [sent, signed];
  return db;
}

/** Devolve a resposta da rota de contratos, ou null se a rota não for dela. */
export async function handleDemoContracts(request, path, method) {
  if (!path.startsWith("/api/contracts") && !path.startsWith("/api/admin/contracts")) return null;
  const store = await data();
  const role = request.cookies.get(DEMO_ROLE_COOKIE)?.value;
  const body = method === "GET" || method === "DELETE" ? {} : await request.json().catch(() => ({}));
  if (path.startsWith("/api/admin/") && role !== "nutritionist") return json({ message: "Acesso negado." }, 403);
  const url = new URL(request.url);
  const origin = url.origin;

  // Verificador público
  if (path === "/api/contracts/verify" && method === "GET") {
    const code = normalizeVerificationCode(url.searchParams.get("code"));
    if (!code) return json({ found: false, message: "Código inválido. Ele tem 64 caracteres (letras de a a f e números)." }, 400);
    const found = store.contracts.find((c) => c.content_hash === code && c.status !== "cancelled");
    return json(found ? await verificationResult(found) : { found: false });
  }

  // Modelos
  if (path === "/api/admin/contracts/templates" && method === "GET") {
    return json({ templates: store.templates.filter((t) => t.active) });
  }
  if (path === "/api/admin/contracts/templates" && method === "POST") {
    if (!body.title?.trim() || !body.body?.trim()) return json({ message: "Informe o título e o texto do modelo." }, 400);
    const template = { id: `tpl-${Date.now()}`, title: body.title.trim(), body: body.body.trim(), active: true };
    store.templates.push(template);
    return json({ template });
  }
  const tplMatch = path.match(/^\/api\/admin\/contracts\/templates\/([^/]+)$/);
  if (tplMatch) {
    const template = store.templates.find((t) => t.id === tplMatch[1]);
    if (!template) return json({ message: "Modelo não encontrado." }, 404);
    if (method === "PUT") {
      if (!body.title?.trim() || !body.body?.trim()) return json({ message: "Informe o título e o texto do modelo." }, 400);
      Object.assign(template, { title: body.title.trim(), body: body.body.trim() });
      return json({ template });
    }
    if (method === "DELETE") {
      template.active = false;
      return json({ ok: true });
    }
  }

  // Pré-visualização (nada é gravado)
  if (path === "/api/admin/contracts/preview" && method === "POST") {
    const template = body.templateId ? store.templates.find((t) => t.id === body.templateId) : { title: body.title, body: body.body };
    if (!template) return json({ message: "Modelo não encontrado." }, 404);
    if (!String(template.body || "").trim()) return json({ message: "Escreva o texto do contrato para pré-visualizar." }, 400);
    const found = body.patientId ? demoPatientsList.find((p) => p.id === body.patientId) : null;
    const patient = found ? withCpf(found) : null;
    const preview = composeContract({ ...template, patient, values: body.values, priceCents: priceCents() });
    if (body.format !== "pdf") return json({ preview: { ...preview, patient_name: patient?.full_name || null } });
    const bytes = await buildContractPdf({
      title: preview.title || "Contrato",
      body: bracketMissing(preview.body),
      preview: true,
      contract: { patient_name: patient?.full_name || "" },
      logoBytes: await fetchLogoBytes(origin)
    });
    return pdfResponse(bytes, `previa-${preview.title || "contrato"}`);
  }
  const pdfMatch = path.match(/^\/api\/(admin\/)?contracts\/([^/]+)\/pdf$/);
  if (pdfMatch && method === "GET") {
    const contract = store.contracts.find((c) => c.id === pdfMatch[2] && (pdfMatch[1] || c.patient_id === demoPatient.id));
    if (!contract) return json({ message: "Contrato não encontrado." }, 404);
    const row = contractRow(contract);
    const bytes = await buildContractPdf({ title: row.title, body: row.body, contract: row, logoBytes: await fetchLogoBytes(origin), siteUrl: origin });
    return pdfResponse(bytes, row.title);
  }

  // Contratos (nutricionista)
  if (path === "/api/admin/contracts" && method === "GET") {
    const patientId = url.searchParams.get("patientId");
    return json({ contracts: store.contracts.filter((c) => !patientId || c.patient_id === patientId).map(contractRow) });
  }
  if (path === "/api/admin/contracts" && method === "POST") {
    const template = store.templates.find((t) => t.id === body.templateId && t.active);
    const patient = demoPatientsList.find((p) => p.id === body.patientId);
    if (!template) return json({ message: "Modelo não encontrado." }, 404);
    if (!patient) return json({ message: "Paciente não encontrado." }, 404);
    const contract = await build(template, patient, Date.now(), body.values);
    const missing = missingVariables(contract.body);
    if (missing.length) return json({ message: `Faltam dados para preencher o contrato: ${missing.map(humanizeVariable).join(", ")}.` }, 400);
    store.contracts.unshift(contract);
    return json({ contract: contractRow(contract), emailSent: false, hasAccount: true });
  }
  const adminMatch = path.match(/^\/api\/admin\/contracts\/([^/]+)$/);
  if (adminMatch) {
    const contract = store.contracts.find((c) => c.id === adminMatch[1]);
    if (!contract) return json({ message: "Contrato não encontrado." }, 404);
    if (method === "GET") return json({ contract: contractRow(contract) });
    if (method === "DELETE") {
      if (contract.status === "signed") return json({ message: "Contrato assinado não pode ser cancelado." }, 409);
      Object.assign(contract, { status: "cancelled", cancelled_at: new Date().toISOString() });
      return json({ ok: true });
    }
  }

  // Contratos (paciente)
  const mine = store.contracts.filter((c) => c.patient_id === demoPatient.id && c.status !== "cancelled");
  if (path === "/api/contracts" && method === "GET") return json({ contracts: mine.map(contractRow) });
  const signMatch = path.match(/^\/api\/contracts\/([^/]+)\/sign$/);
  if (signMatch && method === "POST") {
    const contract = mine.find((c) => c.id === signMatch[1]);
    if (!contract) return json({ message: "Contrato não encontrado." }, 404);
    if (contract.status === "signed") return json({ message: "Este contrato já foi assinado." }, 409);
    // No demo o CPF não é conferido com o cadastro (o paciente fictício não tem CPF completo).
    const invalid = validateSignature({ typedName: body.name, typedCpf: body.cpf, accepted: body.accepted === true, patient: { ...demoPatient, cpf: null } });
    if (invalid) return json({ message: invalid }, 400);
    const now = new Date();
    Object.assign(contract, {
      status: "signed",
      signed_at: now.toISOString(),
      patient_signature: signatureRecord({
        role: "patient",
        name: demoPatient.full_name,
        cpf: body.cpf,
        email: "maria.demo@email.com",
        userId: demoPatient.id,
        ip: request.headers.get("x-forwarded-for") || "127.0.0.1",
        userAgent: request.headers.get("user-agent"),
        hash: contract.content_hash,
        at: now
      })
    });
    return json({ contract: contractRow(contract) });
  }
  const oneMatch = path.match(/^\/api\/contracts\/([^/]+)$/);
  if (oneMatch && method === "GET") {
    const contract = mine.find((c) => c.id === oneMatch[1]);
    return contract ? json({ contract: contractRow(contract) }) : json({ message: "Contrato não encontrado." }, 404);
  }

  return null;
}
