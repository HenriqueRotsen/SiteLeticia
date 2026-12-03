import { NextResponse } from "next/server";
import { requireNutritionist } from "@/lib/auth";
import { createSupabaseAdmin } from "@/lib/supabaseAdmin";

export async function PUT(request, { params }) {
  const auth = await requireNutritionist();
  if (auth.error) return auth.error;
  const { id } = await params;
  const body = await request.json().catch(() => ({}));
  const title = String(body.title || "").trim().slice(0, 200);
  const text = String(body.body || "").trim().slice(0, 50_000);
  if (!title || !text) return NextResponse.json({ message: "Informe o título e o texto do modelo." }, { status: 400 });
  const { data, error } = await createSupabaseAdmin()
    .from("contract_templates")
    .update({ title, body: text, updated_at: new Date().toISOString() })
    .eq("id", id)
    .select("*")
    .single();
  if (error) return NextResponse.json({ message: "Não foi possível salvar o modelo." }, { status: 500 });
  return NextResponse.json({ template: data });
}

// Arquiva o modelo (contratos já enviados guardam o próprio texto e não são afetados).
export async function DELETE(_request, { params }) {
  const auth = await requireNutritionist();
  if (auth.error) return auth.error;
  const { id } = await params;
  const { error } = await createSupabaseAdmin().from("contract_templates").update({ active: false }).eq("id", id);
  if (error) return NextResponse.json({ message: "Não foi possível arquivar o modelo." }, { status: 500 });
  return NextResponse.json({ ok: true });
}
