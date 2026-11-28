import { NextResponse } from "next/server";
import { requireNutritionist } from "@/lib/auth";
import { createSupabaseAdmin } from "@/lib/supabaseAdmin";
import { writeAuditLog, getClientIp } from "@/lib/audit";
import { postInputSchema, postRow } from "@/lib/members/content";
import { removeMemberFiles } from "@/lib/members/server";

async function findPost(supabase, id) {
  const { data } = await supabase.from("member_posts").select("*").eq("id", id).maybeSingle();
  return data;
}

export async function PATCH(request, { params: paramsPromise }) {
  const params = await paramsPromise;
  const auth = await requireNutritionist();
  if (auth.error) return auth.error;

  let raw;
  let input;
  try {
    raw = await request.json();
    input = postInputSchema.parse(raw);
  } catch {
    return NextResponse.json({ message: "Escreva o recado." }, { status: 400 });
  }

  const supabase = createSupabaseAdmin();
  const current = await findPost(supabase, params.id);
  if (!current) return NextResponse.json({ message: "Recado não encontrado." }, { status: 404 });

  const keepFile = current.storage_path
    ? { path: current.storage_path, name: current.file_name, size: current.file_size }
    : null;
  const { row, error: invalid } = postRow(input, { keepFile, removeFile: raw?.removeFile === true });
  if (invalid) return NextResponse.json({ message: invalid }, { status: 400 });

  const { data, error } = await supabase.from("member_posts").update(row).eq("id", params.id).select("*").single();
  if (error) return NextResponse.json({ message: "Não foi possível salvar o recado." }, { status: 500 });
  if (current.storage_path && current.storage_path !== data.storage_path) {
    await removeMemberFiles([current.storage_path]);
  }

  await writeAuditLog({
    actorId: auth.ctx.user.id,
    action: "member_post_update",
    resourceType: "member_post",
    resourceId: params.id,
    ip: getClientIp(request)
  });
  return NextResponse.json({ post: data });
}

export async function DELETE(request, { params: paramsPromise }) {
  const params = await paramsPromise;
  const auth = await requireNutritionist();
  if (auth.error) return auth.error;

  const supabase = createSupabaseAdmin();
  const current = await findPost(supabase, params.id);
  if (!current) return NextResponse.json({ message: "Recado não encontrado." }, { status: 404 });

  const { error } = await supabase.from("member_posts").delete().eq("id", params.id);
  if (error) return NextResponse.json({ message: "Não foi possível excluir." }, { status: 500 });
  await removeMemberFiles([current.storage_path]);

  await writeAuditLog({
    actorId: auth.ctx.user.id,
    action: "member_post_delete",
    resourceType: "member_post",
    resourceId: params.id,
    ip: getClientIp(request)
  });
  return NextResponse.json({ ok: true });
}
