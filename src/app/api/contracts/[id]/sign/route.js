import { NextResponse } from "next/server";
import { requirePatient } from "@/lib/auth";
import { createSupabaseAdmin } from "@/lib/supabaseAdmin";
import { getClientIp, writeAuditLog } from "@/lib/audit";
import { emailContract } from "@/lib/contracts/notify";
import { getSiteUrl } from "@/lib/site-url";
import { checkRateLimit, rateLimitResponse } from "@/lib/rate-limit";
import { contractHash, contractRow, signatureRecord, validateSignature } from "@/lib/contracts/core";

// O paciente assina: conta autenticada + nome e CPF conferidos + aceite expresso.
export async function POST(request, { params }) {
  const auth = await requirePatient();
  if (auth.error) return auth.error;
  const { id } = await params;
  const ip = getClientIp(request);
  const rate = checkRateLimit(`contract-sign:${auth.ctx.user.id}`, { limit: 10, windowMs: 15 * 60_000 });
  if (!rate.allowed) return rateLimitResponse(rate.retryAfterMs);

  const body = await request.json().catch(() => ({}));
  const patient = auth.ctx.patient;
  const supabase = createSupabaseAdmin();
  const { data: contract } = await supabase.from("contracts").select("*").eq("id", id).eq("patient_id", patient.id).maybeSingle();
  if (!contract || contract.status === "cancelled") return NextResponse.json({ message: "Contrato não encontrado." }, { status: 404 });
  if (contract.status === "signed" || contract.patient_signature) {
    return NextResponse.json({ message: "Este contrato já foi assinado." }, { status: 409 });
  }

  const invalid = validateSignature({ typedName: body.name, typedCpf: body.cpf, accepted: body.accepted === true, patient });
  if (invalid) return NextResponse.json({ message: invalid }, { status: 400 });

  // O texto guardado precisa ser exatamente o que foi enviado.
  const hash = await contractHash(contract.title, contract.body);
  if (hash !== contract.content_hash) {
    return NextResponse.json({ message: "O documento foi alterado depois do envio. Fale com a Letícia." }, { status: 409 });
  }

  const now = new Date();
  const { data, error } = await supabase
    .from("contracts")
    .update({
      status: "signed",
      signed_at: now.toISOString(),
      patient_signature: signatureRecord({
        role: "patient",
        name: patient.full_name,
        cpf: body.cpf,
        email: auth.ctx.user.email,
        userId: auth.ctx.user.id,
        ip,
        userAgent: request.headers.get("user-agent"),
        hash,
        at: now
      })
    })
    .eq("id", id)
    .eq("status", "pending")
    .is("patient_signature", null)
    .select("*")
    .single();
  if (error || !data) return NextResponse.json({ message: "Não foi possível registrar a assinatura." }, { status: 500 });

  await writeAuditLog({ actorId: auth.ctx.user.id, action: "contract_sign", resourceType: "contract", resourceId: id, ip });
  const signed = contractRow({ ...data, patient_name: patient.full_name });
  // Cópia assinada para o paciente, com o PDF em anexo.
  await emailContract({ supabase, contract: signed, patient, kind: "signed", origin: request.nextUrl.origin, siteUrl: getSiteUrl(request) });
  return NextResponse.json({ contract: signed });
}
