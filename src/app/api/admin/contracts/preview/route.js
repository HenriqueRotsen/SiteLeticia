import { NextResponse } from "next/server";
import { requireNutritionist } from "@/lib/auth";
import { createSupabaseAdmin } from "@/lib/supabaseAdmin";
import { bracketMissing, composeContract } from "@/lib/contracts/core";
import { buildContractPdf, fetchLogoBytes, pdfResponse } from "@/lib/contracts/pdf";

// Pré-visualização de um modelo (com paciente de exemplo) ou de um contrato antes do envio
// (com o paciente real). Nada é gravado. format: "json" (padrão) devolve o texto; "pdf", o arquivo.
export async function POST(request) {
  const auth = await requireNutritionist();
  if (auth.error) return auth.error;
  const body = await request.json().catch(() => ({}));
  const supabase = createSupabaseAdmin();

  let template = { title: body.title, body: body.body };
  if (body.templateId) {
    const { data } = await supabase.from("contract_templates").select("title, body").eq("id", body.templateId).maybeSingle();
    if (!data) return NextResponse.json({ message: "Modelo não encontrado." }, { status: 404 });
    template = data;
  }
  if (!String(template.body || "").trim()) {
    return NextResponse.json({ message: "Escreva o texto do contrato para pré-visualizar." }, { status: 400 });
  }

  let patient = null;
  if (body.patientId) {
    const { data } = await supabase.from("patients").select("id, full_name, cpf, phone").eq("id", body.patientId).maybeSingle();
    if (!data) return NextResponse.json({ message: "Paciente não encontrado." }, { status: 404 });
    patient = data;
  }
  const { data: settings } = await supabase.from("payment_settings").select("consultation_price_cents").limit(1).maybeSingle();

  const preview = composeContract({ ...template, patient, values: body.values, priceCents: settings?.consultation_price_cents || 0 });
  if (body.format !== "pdf") return NextResponse.json({ preview: { ...preview, patient_name: patient?.full_name || null } });

  const bytes = await buildContractPdf({
    title: preview.title || "Contrato",
    body: bracketMissing(preview.body),
    preview: true,
    contract: { patient_name: patient?.full_name || "" },
    logoBytes: await fetchLogoBytes(request.nextUrl.origin)
  });
  return pdfResponse(bytes, `previa-${preview.title || "contrato"}`);
}
