// Gravação de uma prescrição (dieta, suplementação, encaminhamentos e exames),
// usada para publicar uma nova e para editar uma já publicada.

import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { createSupabaseAdmin } from "@/lib/supabaseAdmin";
import { dietPlanSchema } from "@/lib/validation/schemas";
import { ALLOWED_CSV_TYPES, MAX_CSV_BYTES } from "@/lib/constants";

function isAllowedCsv(file) {
  if (!file || typeof file === "string") return false;
  const type = String(file.type || "").toLowerCase();
  const name = String(file.name || "").toLowerCase();
  if (ALLOWED_CSV_TYPES.includes(type)) return true;
  return name.endsWith(".csv") || type === "" || type === "application/octet-stream";
}

export async function parseDietBody(request) {
  const contentType = request.headers.get("content-type") || "";

  if (contentType.includes("multipart/form-data")) {
    const formData = await request.formData();
    const rawPlan = formData.get("plan");
    if (!rawPlan || typeof rawPlan !== "string") {
      throw new Error("invalid_plan");
    }
    return {
      body: dietPlanSchema.parse(JSON.parse(rawPlan)),
      file: formData.get("file")
    };
  }

  return {
    body: dietPlanSchema.parse(await request.json()),
    file: null
  };
}

export async function maybeUploadDietCsv(patientId, file) {
  if (!isAllowedCsv(file)) return null;
  if (file.size > MAX_CSV_BYTES) return null;

  const supabase = createSupabaseAdmin();
  const bucket = process.env.SUPABASE_STORAGE_BUCKET_DIETS || "diet-plans";
  const path = `${patientId}/${randomUUID()}.csv`;
  const buffer = Buffer.from(await file.arrayBuffer());

  const { error } = await supabase.storage.from(bucket).upload(path, buffer, {
    contentType: "text/csv"
  });

  if (error) {
    console.error("Diet CSV upload on save failed:", error);
    return null;
  }

  return path;
}

/**
 * Grava refeições, suplementos, encaminhamentos e pedidos de exame do plano.
 * Devolve uma resposta de erro (NextResponse) ou null quando deu tudo certo.
 */
export async function insertPlanChildren(supabase, planId, body) {
  for (const meal of body.meals) {
    const { data: mealRow, error: mealError } = await supabase
      .from("diet_meals")
      .insert({ diet_plan_id: planId, name: meal.name, sort_order: meal.sortOrder })
      .select("*")
      .single();

    if (mealError || !mealRow) {
      console.error("Diet meal insert failed:", mealError);
      return NextResponse.json({ message: "Erro ao salvar refeições." }, { status: 500 });
    }

    if (meal.items?.length) {
      const { error: itemsError } = await supabase.from("diet_items").insert(
        meal.items.map((item) => ({
          meal_id: mealRow.id,
          source: item.source,
          external_id: item.externalId ?? null,
          label: item.label,
          quantity: item.quantity,
          portion_g: item.portionG,
          nutrition_snapshot: item.nutritionSnapshot || null
        }))
      );

      if (itemsError) {
        console.error("Diet items insert failed:", itemsError);
        return NextResponse.json(
          {
            message:
              itemsError.message?.includes("fatsecret_csv") ||
              itemsError.message?.includes("fatsecret_pdf")
                ? "Banco desatualizado: execute supabase/migrate-diet-pdf.sql no Supabase."
                : "Erro ao salvar itens da dieta."
          },
          { status: 500 }
        );
      }
    }
  }

  if (body.supplements?.length) {
    const { error: supplementsError } = await supabase.from("diet_supplements").insert(
      body.supplements.map((item, index) => ({
        diet_plan_id: planId,
        sort_order: item.sortOrder ?? index,
        product_name: item.productName,
        dosage: item.dosage,
        posology: item.posology,
        notes: item.notes || null,
        group_id: item.groupId || null,
        group_title: item.groupTitle || null
      }))
    );

    if (supplementsError) {
      console.error("Diet supplements insert failed:", supplementsError);
      const needsGroupMigration =
        supplementsError.message?.includes("group_id") ||
        supplementsError.message?.includes("group_title");
      return NextResponse.json(
        {
          message: needsGroupMigration
            ? "Banco desatualizado: execute supabase/migrate-supplement-groups.sql no Supabase."
            : supplementsError.message?.includes("diet_supplements")
              ? "Banco desatualizado: execute supabase/migrate-diet-prescriptions.sql no Supabase."
              : "Erro ao salvar suplementação."
        },
        { status: 500 }
      );
    }
  }

  if (body.referrals?.length) {
    const { error: referralsError } = await supabase.from("diet_referrals").insert(
      body.referrals.map((item, index) => ({
        diet_plan_id: planId,
        sort_order: item.sortOrder ?? index,
        specialty: item.specialty,
        professional_name: item.professionalName || null,
        reason: item.reason,
        urgency: item.urgency || "routine",
        body_text: item.bodyText || null,
        notes: item.notes || null
      }))
    );

    if (referralsError) {
      console.error("Diet referrals insert failed:", referralsError);
      return NextResponse.json(
        {
          message:
            referralsError.message?.includes("diet_referrals") ||
            referralsError.message?.includes("body_text")
              ? "Banco desatualizado: execute supabase/migrate-prescription-presets.sql no Supabase."
              : "Erro ao salvar encaminhamentos."
        },
        { status: 500 }
      );
    }
  }

  if (body.examOrders?.length) {
    const { error: examsError } = await supabase.from("diet_exam_orders").insert(
      body.examOrders.map((item, index) => ({
        diet_plan_id: planId,
        sort_order: item.sortOrder ?? index,
        title: item.title || "Pedido de exames",
        exams: item.exams || [],
        collection_notes: item.collectionNotes || [],
        observations: item.observations || null,
        meta: item.meta || {}
      }))
    );

    if (examsError) {
      console.error("Diet exam orders insert failed:", examsError);
      return NextResponse.json(
        {
          message: examsError.message?.includes("diet_exam_orders")
            ? "Banco desatualizado: execute supabase/migrate-prescription-presets.sql no Supabase."
            : "Erro ao salvar pedidos de exame."
        },
        { status: 500 }
      );
    }
  }

  return null;
}

const CHILD_TABLES = ["diet_meals", "diet_supplements", "diet_referrals", "diet_exam_orders"];

/** Ids das linhas filhas do plano, por tabela (os itens saem junto com as refeições). */
export async function planChildIds(supabase, planId) {
  const entries = await Promise.all(
    CHILD_TABLES.map(async (table) => {
      const { data } = await supabase.from(table).select("id").eq("diet_plan_id", planId);
      return [table, (data || []).map((row) => row.id)];
    })
  );
  return Object.fromEntries(entries);
}

/** Apaga só as linhas listadas (ids por tabela). */
export async function deletePlanChildren(supabase, ids = {}) {
  for (const table of CHILD_TABLES) {
    if (!ids[table]?.length) continue;
    const { error } = await supabase.from(table).delete().in("id", ids[table]);
    if (error) return error;
  }
  return null;
}
