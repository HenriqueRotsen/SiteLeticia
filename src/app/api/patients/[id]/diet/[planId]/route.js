import { NextResponse } from "next/server";
import { requireNutritionist } from "@/lib/auth";
import { writeAuditLog, getClientIp } from "@/lib/audit";
import { createSupabaseAdmin } from "@/lib/supabaseAdmin";
import {
  deletePlanChildren,
  insertPlanChildren,
  maybeUploadDietCsv,
  parseDietBody,
  planChildIds
} from "@/lib/diets/plan-write";

/**
 * Edita uma prescrição já publicada (ex.: incluir mais um suplemento).
 * O plano continua o mesmo (status e data); o conteúdo é trocado pelo que veio.
 * Os resultados dos exames vêm dentro do próprio pedido e são preservados.
 */
export async function PUT(request, { params: paramsPromise }) {
  const params = await paramsPromise;
  const auth = await requireNutritionist();
  if (auth.error) return auth.error;

  let body;
  let file;
  try {
    ({ body, file } = await parseDietBody(request));
  } catch {
    return NextResponse.json({ message: "Plano inválido." }, { status: 400 });
  }
  if (!body.meals?.length) {
    return NextResponse.json({ message: "Inclua ao menos uma refeição com itens antes de salvar." }, { status: 400 });
  }

  // Cliente de serviço: a autorização já foi feita acima (só a nutricionista edita).
  const supabase = createSupabaseAdmin();
  const { data: existing } = await supabase
    .from("diet_plans")
    .select("id, source_pdf_path")
    .eq("id", params.planId)
    .eq("patient_id", params.id)
    .maybeSingle();
  if (!existing) {
    return NextResponse.json({ message: "Plano não encontrado." }, { status: 404 });
  }

  // Grava o conteúdo novo antes de apagar o antigo: se algo falhar, o plano fica como estava.
  const before = await planChildIds(supabase, existing.id);
  const childError = await insertPlanChildren(supabase, existing.id, body);
  if (childError) {
    const after = await planChildIds(supabase, existing.id);
    const added = Object.fromEntries(
      Object.entries(after).map(([table, ids]) => [table, ids.filter((id) => !before[table]?.includes(id))])
    );
    await deletePlanChildren(supabase, added);
    return childError;
  }
  const deleteError = await deletePlanChildren(supabase, before);
  if (deleteError) {
    console.error("Diet plan edit cleanup failed:", deleteError);
    return NextResponse.json({ message: "Não foi possível concluir a edição." }, { status: 500 });
  }

  const uploadedPath = file ? await maybeUploadDietCsv(params.id, file) : null;
  const { data: plan, error } = await supabase
    .from("diet_plans")
    .update({
      title: body.title,
      notes: body.notes || null,
      ...(uploadedPath ? { source_pdf_path: uploadedPath, source: body.source || "fatsecret_csv" } : {}),
      ...(body.extractionSummary !== undefined ? { extraction_summary: body.extractionSummary || null } : {}),
      ...(body.extractionMethod !== undefined ? { extraction_method: body.extractionMethod || null } : {}),
      updated_at: new Date().toISOString()
    })
    .eq("id", existing.id)
    .select("*")
    .single();
  if (error) {
    console.error("Diet plan edit failed:", error);
    return NextResponse.json({ message: "Erro ao salvar o plano." }, { status: 500 });
  }

  await writeAuditLog({
    actorId: auth.ctx.user.id,
    action: "diet_plan_update",
    resourceType: "diet_plan",
    resourceId: existing.id,
    ip: getClientIp(request)
  });

  return NextResponse.json({ ok: true, planId: existing.id, plan });
}

export async function PATCH(request, { params: paramsPromise }) {
  const params = await paramsPromise;
  const auth = await requireNutritionist();
  if (auth.error) return auth.error;

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ message: "Dados inválidos." }, { status: 400 });
  }

  const status = body.status;
  if (!["active", "archived", "draft"].includes(status)) {
    return NextResponse.json({ message: "Status inválido." }, { status: 400 });
  }

  const { data: existing, error: existingError } = await auth.ctx.supabase
    .from("diet_plans")
    .select("id, patient_id, status")
    .eq("id", params.planId)
    .eq("patient_id", params.id)
    .maybeSingle();

  if (existingError || !existing) {
    return NextResponse.json({ message: "Plano não encontrado." }, { status: 404 });
  }

  if (status === "active") {
    const { error: archiveError } = await auth.ctx.supabase
      .from("diet_plans")
      .update({ status: "archived", updated_at: new Date().toISOString() })
      .eq("patient_id", params.id)
      .eq("status", "active")
      .neq("id", params.planId);

    if (archiveError) {
      console.error("Diet plan archive failed:", archiveError);
      return NextResponse.json(
        { message: "Não foi possível desativar o plano anterior." },
        { status: 500 }
      );
    }
  }

  const { data: plan, error } = await auth.ctx.supabase
    .from("diet_plans")
    .update({ status, updated_at: new Date().toISOString() })
    .eq("id", params.planId)
    .eq("patient_id", params.id)
    .select("*")
    .single();

  if (error || !plan) {
    console.error("Diet plan status update failed:", error);
    return NextResponse.json({ message: "Erro ao atualizar plano." }, { status: 500 });
  }

  await writeAuditLog({
    actorId: auth.ctx.user.id,
    action: status === "archived" ? "diet_plan_deactivate" : "diet_plan_status_update",
    resourceType: "diet_plan",
    resourceId: params.planId,
    ip: getClientIp(request)
  });

  return NextResponse.json({ ok: true, plan });
}

export async function DELETE(request, { params: paramsPromise }) {
  const params = await paramsPromise;
  const auth = await requireNutritionist();
  if (auth.error) return auth.error;

  const { data: existing, error: existingError } = await auth.ctx.supabase
    .from("diet_plans")
    .select("id")
    .eq("id", params.planId)
    .eq("patient_id", params.id)
    .maybeSingle();

  if (existingError || !existing) {
    return NextResponse.json({ message: "Plano não encontrado." }, { status: 404 });
  }

  const { error } = await auth.ctx.supabase
    .from("diet_plans")
    .delete()
    .eq("id", params.planId)
    .eq("patient_id", params.id);

  if (error) {
    console.error("Diet plan delete failed:", error);
    return NextResponse.json({ message: "Erro ao excluir plano." }, { status: 500 });
  }

  await writeAuditLog({
    actorId: auth.ctx.user.id,
    action: "diet_plan_delete",
    resourceType: "diet_plan",
    resourceId: params.planId,
    ip: getClientIp(request)
  });

  return NextResponse.json({ ok: true });
}
