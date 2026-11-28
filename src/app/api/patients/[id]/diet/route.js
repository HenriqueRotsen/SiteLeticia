import { NextResponse } from "next/server";
import { requireNutritionist } from "@/lib/auth";
import { writeAuditLog, getClientIp } from "@/lib/audit";
import { insertPlanChildren, maybeUploadDietCsv, parseDietBody } from "@/lib/diets/plan-write";

export async function GET(_request, { params: paramsPromise }) {
  const params = await paramsPromise;
  const auth = await requireNutritionist();
  if (auth.error) return auth.error;

  const { data } = await auth.ctx.supabase
    .from("diet_plans")
    .select(
      "*, diet_meals(*, diet_items(*)), diet_supplements(*), diet_referrals(*), diet_exam_orders(*)"
    )
    .eq("patient_id", params.id)
    .order("created_at", { ascending: false });

  let plans = [...(data || [])];

  // Autocorreção: no máximo um plano ativo por paciente (mantém o mais recente).
  const actives = plans
    .filter((plan) => plan.status === "active")
    .sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0));
  if (actives.length > 1) {
    const staleIds = actives.slice(1).map((plan) => plan.id);
    const { error: healError } = await auth.ctx.supabase
      .from("diet_plans")
      .update({ status: "archived", updated_at: new Date().toISOString() })
      .in("id", staleIds);
    if (!healError) {
      plans = plans.map((plan) =>
        staleIds.includes(plan.id) ? { ...plan, status: "archived" } : plan
      );
    } else {
      console.error("Diet plan active heal failed:", healError);
    }
  }

  plans.sort((a, b) => {
    if (a.status === "active" && b.status !== "active") return -1;
    if (b.status === "active" && a.status !== "active") return 1;
    return new Date(b.created_at || 0) - new Date(a.created_at || 0);
  });

  return NextResponse.json({ dietPlans: plans });
}

export async function POST(request, { params: paramsPromise }) {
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
    return NextResponse.json(
      { message: "Inclua ao menos uma refeição com itens antes de salvar." },
      { status: 400 }
    );
  }

  // Arquiva planos ativos anteriores ao publicar um novo.
  if (body.status === "active") {
    const { error: archiveError } = await auth.ctx.supabase
      .from("diet_plans")
      .update({ status: "archived", updated_at: new Date().toISOString() })
      .eq("patient_id", params.id)
      .eq("status", "active");

    if (archiveError) {
      console.error("Diet plan archive failed:", archiveError);
      return NextResponse.json(
        { message: "Não foi possível desativar o plano anterior." },
        { status: 500 }
      );
    }
  }

  const uploadedPath = body.sourcePdfPath || (await maybeUploadDietCsv(params.id, file));

  const planInsert = {
    patient_id: params.id,
    title: body.title,
    notes: body.notes || null,
    status: body.status,
    source: body.source || "manual",
    source_pdf_path: uploadedPath || null,
    extraction_summary: body.extractionSummary || null,
    extraction_method: body.extractionMethod || null
  };

  const { data: plan, error } = await auth.ctx.supabase
    .from("diet_plans")
    .insert(planInsert)
    .select("*")
    .single();

  if (error) {
    console.error("Diet plan insert failed:", error);
    const message =
      error.message?.includes("source") || error.message?.includes("column")
        ? "Banco desatualizado: execute supabase/migrate-diet-pdf.sql no Supabase."
        : "Erro ao salvar plano.";
    return NextResponse.json({ message }, { status: 500 });
  }

  const childError = await insertPlanChildren(auth.ctx.supabase, plan.id, body);
  if (childError) return childError;

  await writeAuditLog({
    actorId: auth.ctx.user.id,
    action: "diet_plan_create",
    resourceType: "patient",
    resourceId: params.id,
    ip: getClientIp(request)
  });

  return NextResponse.json({
    ok: true,
    planId: plan.id,
    plan,
    uploaded: Boolean(uploadedPath)
  });
}
