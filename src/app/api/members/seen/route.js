import { NextResponse } from "next/server";
import { requirePatient } from "@/lib/auth";
import { createSupabaseAdmin } from "@/lib/supabaseAdmin";

// O paciente abriu o mural: os recados até agora deixam de contar como novos.
export async function POST() {
  const auth = await requirePatient();
  if (auth.error) return auth.error;

  const seenAt = new Date().toISOString();
  const { error } = await createSupabaseAdmin()
    .from("patients")
    .update({ members_seen_at: seenAt })
    .eq("id", auth.ctx.patient.id);
  if (error) console.error("Members seen update failed:", error);
  return NextResponse.json({ ok: !error, seenAt });
}
