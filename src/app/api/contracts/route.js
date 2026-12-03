import { NextResponse } from "next/server";
import { requirePatient } from "@/lib/auth";
import { createSupabaseAdmin } from "@/lib/supabaseAdmin";
import { contractRow } from "@/lib/contracts/core";

export async function GET() {
  const auth = await requirePatient();
  if (auth.error) return auth.error;
  const { data, error } = await createSupabaseAdmin()
    .from("contracts")
    .select("*")
    .eq("patient_id", auth.ctx.patient.id)
    .neq("status", "cancelled")
    .order("sent_at", { ascending: false });
  if (error) return NextResponse.json({ contracts: [] });
  return NextResponse.json({
    contracts: (data || []).map((row) => contractRow({ ...row, patient_name: auth.ctx.patient.full_name }))
  });
}
