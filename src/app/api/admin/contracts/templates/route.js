import { NextResponse } from "next/server";
import { requireNutritionist } from "@/lib/auth";
import { createSupabaseAdmin } from "@/lib/supabaseAdmin";
import { MIGRATION, SEED_TEMPLATES } from "@/lib/contracts/core";

export async function GET() {
  const auth = await requireNutritionist();
  if (auth.error) return auth.error;
  const supabase = createSupabaseAdmin();
  const { data, error } = await supabase.from("contract_templates").select("*").order("title");
  if (error) return NextResponse.json({ templates: [], message: MIGRATION });

  let templates = data || [];
  if (!templates.length) {
    // Primeira vez: grava os modelos de exemplo para a Letícia adaptar.
    const seeded = await supabase
      .from("contract_templates")
      .insert(SEED_TEMPLATES.map(({ title, body }) => ({ title, body })))
      .select("*");
    templates = seeded.data || [];
  }
  return NextResponse.json({ templates: templates.filter((item) => item.active) });
}

export async function POST(request) {
  const auth = await requireNutritionist();
  if (auth.error) return auth.error;
  const body = await request.json().catch(() => ({}));
  const title = String(body.title || "").trim().slice(0, 200);
  const text = String(body.body || "").trim().slice(0, 50_000);
  if (!title || !text) return NextResponse.json({ message: "Informe o título e o texto do modelo." }, { status: 400 });
  const { data, error } = await createSupabaseAdmin().from("contract_templates").insert({ title, body: text }).select("*").single();
  if (error) return NextResponse.json({ message: MIGRATION }, { status: 503 });
  return NextResponse.json({ template: data });
}
