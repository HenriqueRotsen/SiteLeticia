import { NextResponse } from "next/server";
import { requireNutritionist } from "@/lib/auth";
import { createSupabaseAdmin } from "@/lib/supabaseAdmin";
import { writeAuditLog, getClientIp } from "@/lib/audit";
import { materialInputSchema, materialRow } from "@/lib/members/content";
import { removeMemberFiles } from "@/lib/members/server";

async function findMaterial(supabase, id) {
  const { data } = await supabase.from("member_materials").select("*").eq("id", id).maybeSingle();
  return data;
}

export async function PATCH(request, { params: paramsPromise }) {
  const params = await paramsPromise;
  const auth = await requireNutritionist();
  if (auth.error) return auth.error;

  let input;
  try {
    input = materialInputSchema.parse(await request.json());
  } catch {
    return NextResponse.json({ message: "Confira o título e o tipo do material." }, { status: 400 });
  }

  const supabase = createSupabaseAdmin();
  const current = await findMaterial(supabase, params.id);
  if (!current) return NextResponse.json({ message: "Material não encontrado." }, { status: 404 });

  const keepFile = current.storage_path
    ? { path: current.storage_path, name: current.file_name, size: current.file_size }
    : null;
  const { row, error: invalid } = materialRow(input, { keepFile });
  if (invalid) return NextResponse.json({ message: invalid }, { status: 400 });

  const { data, error } = await supabase.from("member_materials").update(row).eq("id", params.id).select("*").single();
  if (error) return NextResponse.json({ message: "Não foi possível salvar o material." }, { status: 500 });

  // PDF trocado ou material que deixou de ser PDF: apaga o arquivo antigo.
  if (current.storage_path && current.storage_path !== data.storage_path) {
    await removeMemberFiles([current.storage_path]);
  }

  await writeAuditLog({
    actorId: auth.ctx.user.id,
    action: "member_material_update",
    resourceType: "member_material",
    resourceId: params.id,
    ip: getClientIp(request)
  });
  return NextResponse.json({ material: data });
}

export async function DELETE(request, { params: paramsPromise }) {
  const params = await paramsPromise;
  const auth = await requireNutritionist();
  if (auth.error) return auth.error;

  const supabase = createSupabaseAdmin();
  const current = await findMaterial(supabase, params.id);
  if (!current) return NextResponse.json({ message: "Material não encontrado." }, { status: 404 });

  const { error } = await supabase.from("member_materials").delete().eq("id", params.id);
  if (error) return NextResponse.json({ message: "Não foi possível excluir." }, { status: 500 });
  await removeMemberFiles([current.storage_path]);

  await writeAuditLog({
    actorId: auth.ctx.user.id,
    action: "member_material_delete",
    resourceType: "member_material",
    resourceId: params.id,
    ip: getClientIp(request)
  });
  return NextResponse.json({ ok: true });
}
