import { NextResponse } from "next/server";
import { requireNutritionist } from "@/lib/auth";
import { createSupabaseAdmin } from "@/lib/supabaseAdmin";
import { getClientIp, writeAuditLog } from "@/lib/audit";
import { emailContract } from "@/lib/contracts/notify";
import { getSiteUrl } from "@/lib/site-url";
import {
  MIGRATION,
  PROFESSIONAL,
  contractHash,
  contractRow,
  contractVariables,
  humanizeVariable,
  missingVariables,
  renderContract,
  sanitizeCustomValues,
  signatureRecord
} from "@/lib/contracts/core";

export async function GET(request) {
  const auth = await requireNutritionist();
  if (auth.error) return auth.error;
  const patientId = request.nextUrl.searchParams.get("patientId");
  let query = createSupabaseAdmin().from("contracts").select("*, patients(full_name)").order("sent_at", { ascending: false });
  if (patientId) query = query.eq("patient_id", patientId);
  const { data, error } = await query;
  if (error) return NextResponse.json({ contracts: [], message: MIGRATION });
  return NextResponse.json({ contracts: (data || []).map(contractRow) });
}

// Envia um contrato: preenche os campos, congela o texto, calcula o hash e registra a
// assinatura da nutricionista.
export async function POST(request) {
  const auth = await requireNutritionist();
  if (auth.error) return auth.error;
  const body = await request.json().catch(() => ({}));
  const supabase = createSupabaseAdmin();

  const [{ data: template }, { data: patient }, { data: settings }] = await Promise.all([
    supabase.from("contract_templates").select("*").eq("id", body.templateId).eq("active", true).maybeSingle(),
    supabase.from("patients").select("id, full_name, cpf, phone, user_id").eq("id", body.patientId).maybeSingle(),
    supabase.from("payment_settings").select("consultation_price_cents").limit(1).maybeSingle()
  ]);
  if (!template) return NextResponse.json({ message: "Modelo não encontrado." }, { status: 404 });
  if (!patient) return NextResponse.json({ message: "Paciente não encontrado." }, { status: 404 });

  const text = renderContract(template.body, {
    ...sanitizeCustomValues(template.body, body.values),
    ...contractVariables({ patient, priceCents: settings?.consultation_price_cents || 0 })
  });
  const missing = missingVariables(text);
  if (missing.length) {
    return NextResponse.json(
      {
        message: `Faltam dados para preencher o contrato: ${missing.map(humanizeVariable).join(", ")}. Preencha os campos ou complete o cadastro do paciente.`
      },
      { status: 400 }
    );
  }

  const hash = await contractHash(template.title, text);
  const ip = getClientIp(request);
  const { data, error } = await supabase
    .from("contracts")
    .insert({
      template_id: template.id,
      patient_id: patient.id,
      title: template.title,
      body: text,
      content_hash: hash,
      created_by: auth.ctx.user.id,
      professional_signature: signatureRecord({
        role: "professional",
        name: auth.ctx.profile?.full_name || PROFESSIONAL.name,
        email: auth.ctx.user.email,
        userId: auth.ctx.user.id,
        ip,
        userAgent: request.headers.get("user-agent"),
        hash
      })
    })
    .select("*, patients(full_name)")
    .single();
  if (error) {
    console.error("Contract insert failed:", error);
    return NextResponse.json({ message: MIGRATION }, { status: 503 });
  }

  await writeAuditLog({ actorId: auth.ctx.user.id, action: "contract_send", resourceType: "contract", resourceId: data.id, ip });
  const contract = contractRow(data);
  const email = await emailContract({
    supabase,
    contract,
    patient,
    kind: "sent",
    origin: request.nextUrl.origin,
    siteUrl: getSiteUrl(request)
  });
  return NextResponse.json({ contract, emailSent: email.sent, hasAccount: Boolean(patient.user_id) });
}
