import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { createSupabaseAdmin } from "@/lib/supabaseAdmin";
import { getMemberAccess, memberFileUrl } from "@/lib/members/server";

const TABLES = { material: "member_materials", post: "member_posts" };

// Abre o PDF de um material ou recado: confere o acesso e redireciona para um
// link temporário do Storage (o bucket é privado).
export async function GET(_request, { params: paramsPromise }) {
  const params = await paramsPromise;
  const table = TABLES[params.type];
  if (!table) return NextResponse.json({ message: "Arquivo não encontrado." }, { status: 404 });

  const auth = await requireAuth();
  if (auth.error) return auth.error;
  const isNutritionist = auth.ctx.profile?.role === "nutritionist";
  if (!isNutritionist && !(await getMemberAccess(auth.ctx.patient?.id))) {
    return NextResponse.json({ message: "Área de membros não liberada." }, { status: 403 });
  }

  let query = createSupabaseAdmin().from(table).select("storage_path").eq("id", params.id);
  if (table === "member_materials" && !isNutritionist) query = query.eq("published", true);
  const { data } = await query.maybeSingle();
  if (!data?.storage_path) return NextResponse.json({ message: "Arquivo não encontrado." }, { status: 404 });

  const url = await memberFileUrl(data.storage_path);
  if (!url) return NextResponse.json({ message: "Não foi possível abrir o arquivo." }, { status: 500 });
  return NextResponse.redirect(url, 302);
}
