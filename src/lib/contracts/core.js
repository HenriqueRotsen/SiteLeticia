/**
 * Contratos: modelos com campos, envio para o paciente e assinatura eletrônica dentro da
 * plataforma. Funções puras, usadas pelas rotas reais e pelo modo demo.
 *
 * Trilha de evidências guardada em cada assinatura: quem (conta autenticada, nome
 * digitado, CPF conferido), quando, de onde (IP e navegador) e o hash SHA-256 do texto
 * assinado, que permite provar que o documento não foi alterado depois.
 */

import { TIMEZONE } from "@/lib/constants";

export const MIGRATION = "Para usar contratos é preciso rodar o SQL migrate-contratos.sql no Supabase.";

export const CONTRACT_STATUS = {
  pending: "Aguardando assinatura",
  signed: "Assinado",
  cancelled: "Cancelado"
};

/** Quem assina pela clínica. O registro profissional (CRN) entra quando estiver configurado. */
export const PROFESSIONAL = {
  name: "Letícia Cunha",
  role: "Nutricionista",
  registration: process.env.NEXT_PUBLIC_NUTRITIONIST_REGISTRATION || "",
  city: "Belo Horizonte"
};

export const CONTRACT_VARIABLES = [
  { key: "paciente_nome", label: "Nome do paciente" },
  { key: "paciente_cpf", label: "CPF do paciente" },
  { key: "paciente_telefone", label: "Telefone do paciente" },
  { key: "nutricionista_nome", label: "Nome da nutricionista" },
  ...(PROFESSIONAL.registration ? [{ key: "nutricionista_registro", label: "Registro profissional (CRN)" }] : []),
  { key: "valor_consulta", label: "Valor da consulta" },
  { key: "cidade", label: "Cidade" },
  { key: "data", label: "Data de hoje" }
];

export function formatCpf(value) {
  const d = String(value || "").replace(/\D/g, "");
  return d.length === 11 ? d.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, "$1.$2.$3-$4") : "";
}

export function maskCpfForRecord(value) {
  const d = String(value || "").replace(/\D/g, "");
  return d.length === 11 ? `***.${d.slice(3, 6)}.${d.slice(6, 9)}-**` : "";
}

export function formatMoney(cents) {
  return ((Number(cents) || 0) / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

export function contractVariables({ patient = {}, now = new Date(), priceCents = 0 } = {}) {
  return {
    paciente_nome: patient.full_name || "",
    paciente_cpf: formatCpf(patient.cpf) || "",
    paciente_telefone: patient.phone || "",
    nutricionista_nome: PROFESSIONAL.name,
    ...(PROFESSIONAL.registration ? { nutricionista_registro: PROFESSIONAL.registration } : {}),
    valor_consulta: priceCents ? formatMoney(priceCents) : "",
    cidade: PROFESSIONAL.city,
    data: now.toLocaleDateString("pt-BR", { day: "numeric", month: "long", year: "numeric", timeZone: TIMEZONE })
  };
}

const VARIABLE = /\{\{\s*([a-z0-9_]+)\s*\}\}/gi;
const SYSTEM_KEYS = new Set(["paciente_nome", "paciente_cpf", "paciente_telefone", "nutricionista_nome", "nutricionista_registro", "valor_consulta", "cidade", "data"]);

/** "Valor do plano" → "valor_do_plano" (nome de um campo próprio). */
export function slugifyVariable(label) {
  return String(label || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 40);
}

/**
 * Campos próprios mais usados nos modelos: rótulo amigável, exemplo e sugestões prontas.
 * Opcional sem valor = a linha inteira que o usa sai do contrato.
 */
export const FIELD_INFO = {
  plano_contratado: {
    label: "Plano contratado",
    options: ["Consulta avulsa", "Acompanhamento 3 meses", "Acompanhamento 6 meses"]
  },
  numero_de_consultas: { label: "Número de consultas", placeholder: "Ex.: 3 (três) consultas, uma por mês" },
  valor_do_plano: { label: "Valor do plano", placeholder: "Ex.: R$ 1.080,00 (mil e oitenta reais)" },
  forma_de_pagamento: {
    label: "Forma de pagamento",
    options: ["PIX à vista", "Cartão de crédito, em até 3 parcelas", "Cartão de crédito, em até 6 parcelas"]
  },
  prazo_para_usar_as_consultas: { label: "Prazo para usar as consultas", placeholder: "Ex.: 4 (quatro) meses a partir da primeira consulta" },
  modalidade: { label: "Modalidade", options: ["presencial", "online (teleconsulta)", "presencial ou online, à escolha do paciente"] },
  observacoes: { label: "Observações", optional: true, placeholder: "Combinações específicas deste paciente" }
};

export const isOptionalVariable = (key) => Boolean(FIELD_INFO[key]?.optional);

/** "valor_do_plano" → "Valor do plano" (rótulo mostrado na hora do envio). */
export function humanizeVariable(key) {
  if (FIELD_INFO[key]?.label) return FIELD_INFO[key].label;
  const system = CONTRACT_VARIABLES.find((item) => item.key === key);
  if (system) return system.label;
  const text = String(key || "").replace(/_/g, " ").trim();
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Campos próprios do modelo: tudo o que está entre {{ }} e não é preenchido pelo sistema. */
export function customVariables(body) {
  const keys = [...String(body || "").matchAll(VARIABLE)].map((m) => m[1].toLowerCase());
  return [...new Set(keys)].filter((key) => !SYSTEM_KEYS.has(key));
}

/** Limpa os valores digitados para os campos próprios (só chaves que existem no modelo). */
export function sanitizeCustomValues(body, values = {}) {
  const out = {};
  for (const key of customVariables(body)) {
    let value = String(values?.[key] ?? "").trim().slice(0, 2000);
    if (key.endsWith("_cpf")) value = formatCpf(value) || value;
    if (value) out[key] = value;
  }
  return out;
}

/** Troca {{campo}} pelo valor. Campos sem valor ficam como estão, para a nutricionista perceber. */
export function renderContract(body, variables = {}) {
  const filled = String(body || "").replace(VARIABLE, (match, key) => {
    const value = variables[key.toLowerCase()];
    return value == null || value === "" ? match : String(value);
  });
  // Campo opcional em branco: a linha que o usa sai do contrato.
  return filled
    .split("\n")
    .filter((line) => ![...line.matchAll(VARIABLE)].some((m) => isOptionalVariable(m[1].toLowerCase())))
    .join("\n");
}

/** Paciente fictício para pré-visualizar um modelo antes de escolher o paciente. */
export const SAMPLE_PATIENT = { full_name: "Maria Exemplo da Silva", cpf: "00000000000", phone: "(31) 90000-0000" };

/** Texto para pré-visualização: dados do paciente (ou de exemplo) e campos já digitados. */
export function composeContract({ title, body, patient, values, priceCents }) {
  const text = renderContract(body, {
    ...sanitizeCustomValues(body, values),
    ...contractVariables({ patient: patient || SAMPLE_PATIENT, priceCents })
  });
  return { title: String(title || "").trim(), body: text, missing: missingVariables(text), sample: !patient };
}

/** No PDF de prévia, o que ainda falta preencher aparece como [Nome do campo]. */
export function bracketMissing(text) {
  return String(text || "").replace(VARIABLE, (_m, key) => `[${humanizeVariable(key)}]`);
}

/** Campos que sobraram sem valor depois de preencher. */
export function missingVariables(rendered) {
  return [...new Set([...String(rendered || "").matchAll(VARIABLE)].map((m) => m[1].toLowerCase()))];
}

/** SHA-256 (hex) do documento: título + texto. */
export async function contractHash(title, body) {
  const data = new TextEncoder().encode(`${String(title || "").trim()}\n\n${String(body || "")}`);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function normalizeName(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

/** Confere os dados digitados pelo paciente na hora de assinar. Retorna a mensagem de erro ou null. */
export function validateSignature({ typedName, typedCpf, accepted, patient }) {
  if (!accepted) return "Marque que você leu e concorda com o documento.";
  if (normalizeName(typedName) !== normalizeName(patient?.full_name)) {
    return "Digite seu nome completo exatamente como está no cadastro.";
  }
  const cpf = String(typedCpf || "").replace(/\D/g, "");
  if (cpf.length !== 11) return "Informe seu CPF com 11 dígitos.";
  if (patient?.cpf && String(patient.cpf).replace(/\D/g, "") !== cpf) {
    return "O CPF informado não confere com o do seu cadastro.";
  }
  return null;
}

/** Registro de uma assinatura (vai para o banco em JSON). */
export function signatureRecord({ role, name, cpf, email, userId, ip, userAgent, hash, at = new Date() }) {
  return {
    role,
    name,
    cpf_masked: maskCpfForRecord(cpf) || null,
    email: email || null,
    user_id: userId || null,
    ip: ip || null,
    user_agent: String(userAgent || "").slice(0, 300) || null,
    content_hash: hash,
    method: "Assinatura eletrônica na plataforma (conta autenticada, nome e CPF conferidos)",
    signed_at: at.toISOString()
  };
}

/** "Maria Demo Silva" → "Maria D. S." (o verificador público não expõe o nome completo). */
export function abbreviateName(name) {
  const parts = String(name || "").trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "";
  return [parts[0], ...parts.slice(1).filter((p) => p.length > 2).map((p) => `${p[0].toUpperCase()}.`)].join(" ");
}

/** Aceita o código com espaços, maiúsculas ou colado de um PDF. */
export function normalizeVerificationCode(value) {
  const code = String(value || "").toLowerCase().replace(/[^0-9a-f]/g, "");
  return code.length === 64 ? code : null;
}

/**
 * Resultado público da verificação: confirma que o documento existe, se o texto guardado
 * ainda bate com o código e quem assinou e quando. Não mostra o texto, e o nome do
 * paciente aparece abreviado (o da nutricionista é público).
 */
export async function verificationResult(contract) {
  const intact = (await contractHash(contract.title, contract.body)) === contract.content_hash;
  const signer = (record, role, publicName) =>
    record
      ? {
          role,
          name: publicName ? record.name : abbreviateName(record.name),
          cpf_masked: record.cpf_masked || null,
          signed_at: record.signed_at,
          hash_ok: record.content_hash === contract.content_hash
        }
      : null;
  return {
    found: true,
    intact,
    status: contract.status,
    title: contract.title,
    code: contract.content_hash,
    sent_at: contract.sent_at,
    signed_at: contract.signed_at || null,
    signatures: [
      signer(contract.professional_signature, "Nutricionista", true),
      signer(contract.patient_signature, "Paciente", false)
    ].filter(Boolean)
  };
}

export function contractRow(row) {
  return {
    id: row.id,
    template_id: row.template_id || null,
    patient_id: row.patient_id,
    patient_name: row.patient_name || row.patients?.full_name || "",
    title: row.title,
    body: row.body,
    content_hash: row.content_hash,
    status: row.status,
    status_label: CONTRACT_STATUS[row.status] || row.status,
    sent_at: row.sent_at,
    signed_at: row.signed_at || null,
    cancelled_at: row.cancelled_at || null,
    professional_signature: row.professional_signature || null,
    patient_signature: row.patient_signature || null
  };
}

export function isMissingContractsTable(error) {
  const text = `${error?.code || ""} ${error?.message || ""}`;
  return /42P01|PGRST205|contract_templates|contracts/.test(text);
}

/**
 * Modelos iniciais. São EXEMPLOS para a Letícia adaptar: revisar com um advogado
 * antes de usar com pacientes.
 */
export const SEED_TEMPLATES = [
  {
    id: "tpl-acompanhamento",
    title: "Contrato de prestação de serviços de acompanhamento nutricional",
    body: `CONTRATANTE: {{paciente_nome}}, CPF {{paciente_cpf}}, telefone {{paciente_telefone}}.
CONTRATADA: {{nutricionista_nome}}, nutricionista.

1. OBJETO
Prestação de serviços de acompanhamento nutricional individualizado: avaliação, plano alimentar, orientações e acompanhamento da evolução pela plataforma on-line.

2. PLANO CONTRATADO
Plano: {{plano_contratado}}.
Consultas incluídas: {{numero_de_consultas}}, na modalidade {{modalidade}}.
As consultas do plano devem ser realizadas em até {{prazo_para_usar_as_consultas}}.

3. VALOR E PAGAMENTO
Valor do plano: {{valor_do_plano}}, pago por {{forma_de_pagamento}}.
O pagamento é confirmado pela CONTRATADA antes da primeira consulta do plano.

4. AGENDAMENTO, REMARCAÇÃO E FALTAS
As consultas são marcadas pela plataforma. A remarcação ou o cancelamento devem ser feitos com pelo menos 24 (vinte e quatro) horas de antecedência. A ausência sem aviso nesse prazo conta como consulta realizada.

5. RESPONSABILIDADES
O acompanhamento nutricional não substitui o acompanhamento médico. Os resultados dependem da adesão do CONTRATANTE às orientações, da sua condição de saúde e de outros fatores, não havendo garantia de resultado específico. O CONTRATANTE se compromete a informar com veracidade sua história de saúde, medicamentos e exames.

6. SIGILO E DADOS PESSOAIS
As informações de saúde, os exames e as fotos de evolução são tratados com sigilo profissional e conforme a Lei Geral de Proteção de Dados (Lei 13.709/2018), apenas para a finalidade do acompanhamento.

7. CANCELAMENTO DO PLANO
O CONTRATANTE pode cancelar o plano a qualquer momento. Os valores das consultas não realizadas serão devolvidos, descontadas as consultas já feitas pelo valor da consulta avulsa ({{valor_consulta}}).

Observações: {{observacoes}}

{{cidade}}, {{data}}.`
  },
  {
    id: "tpl-teleconsulta",
    title: "Termo de consentimento para teleconsulta de nutrição",
    body: `Eu, {{paciente_nome}}, CPF {{paciente_cpf}}, declaro que:

1. Fui informado(a) de que o atendimento com a nutricionista {{nutricionista_nome}} poderá ser realizado on-line, por vídeo, em plataforma segura.

2. Entendo os benefícios e as limitações desse formato, entre elas a impossibilidade de avaliação física presencial completa (como a bioimpedância), e sei que posso ser orientado(a) a realizar uma consulta presencial quando necessário.

3. Comprometo-me a estar em local reservado durante a consulta e a não gravá-la sem o consentimento da nutricionista.

4. Autorizo o registro do atendimento em prontuário e o tratamento dos meus dados de saúde para essa finalidade.

5. Sei que posso revogar este consentimento a qualquer momento.

{{cidade}}, {{data}}.`
  },
  {
    id: "tpl-imagem",
    title: "Termo de consentimento para fotos de evolução",
    body: `Eu, {{paciente_nome}}, CPF {{paciente_cpf}}, autorizo a nutricionista {{nutricionista_nome}} a registrar e guardar fotos da minha evolução corporal na plataforma, exclusivamente para o acompanhamento nutricional.

1. As fotos ficam em área privada, visíveis apenas para mim e para a nutricionista.

2. As fotos não serão divulgadas em redes sociais, materiais de divulgação ou qualquer outro meio sem uma autorização específica, por escrito, para cada uso.

3. Posso pedir a exclusão das fotos a qualquer momento, pela plataforma ou por mensagem.

{{cidade}}, {{data}}.`
  }
];
