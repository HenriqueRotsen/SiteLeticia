import { NextResponse } from "next/server";
import { requireNutritionist } from "@/lib/auth";
import { createSupabaseAdmin } from "@/lib/supabaseAdmin";
import { getClientIp, writeAuditLog } from "@/lib/audit";
import { contractRow } from "@/lib/contracts/core";

export async function GET(request, { params }) {
  const auth = await requireNutritionist();
  if (auth.error) return auth.error;
  const { id } = await params;
  const { data } = await createSupabaseAdmin().from("contracts").select("*, patients(full_name)").eq("id", id).maybeSingle();
  if (!data) return NextResponse.json({ message: "Contrato não encontrado." }, { status: 404 });
  await writeAuditLog({ actorId: auth.ctx.user.id, action: "contract_view", resourceType: "contract", resourceId: id, ip: getClientIp(request) });
  return NextResponse.json({ contract: contractRow(data) });
}

// Cancela um contrato ainda não assinado (contrato assinado fica guardado para sempre).
export async function DELETE(request, { params }) {
  const auth = await requireNutritionist();
  if (auth.error) return auth.error;
  const { id } = await params;
  const supabase = createSupabaseAdmin();
  const { data } = await supabase.from("contracts").select("status").eq("id", id).maybeSingle();
  if (!data) return NextResponse.json({ message: "Contrato não encontrado." }, { status: 404 });
  if (data.status === "signed") return NextResponse.json({ message: "Contrato assinado não pode ser cancelado." }, { status: 409 });
  const { error } = await supabase
    .from("contracts")
    .update({ status: "cancelled", cancelled_at: new Date().toISOString() })
    .eq("id", id)
    .eq("status", "pending");
  if (error) return NextResponse.json({ message: "Não foi possível cancelar." }, { status: 500 });
  await writeAuditLog({ actorId: auth.ctx.user.id, action: "contract_cancel", resourceType: "contract", resourceId: id, ip: getClientIp(request) });
  return NextResponse.json({ ok: true });
}
