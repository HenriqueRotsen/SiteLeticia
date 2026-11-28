// Área de membros no servidor: acesso do paciente e arquivos no bucket privado.

import { createSupabaseAdmin } from "@/lib/supabaseAdmin";
import { MEMBERS_BUCKET, hasMemberAccess } from "@/lib/members/content";

export function membersBucket() {
  return process.env.SUPABASE_STORAGE_BUCKET_MEMBERS || MEMBERS_BUCKET;
}

/** O paciente já tem consulta ou pacote pago? */
export async function getMemberAccess(patientId) {
  if (!patientId) return false;
  const supabase = createSupabaseAdmin();
  const [{ data: appointments }, { data: packages }] = await Promise.all([
    supabase
      .from("appointments")
      .select("payment_status")
      .eq("patient_id", patientId)
      .in("payment_status", ["paid", "waived"])
      .limit(1),
    supabase.from("patient_packages").select("payment_status").eq("patient_id", patientId).eq("payment_status", "paid").limit(1)
  ]);
  return hasMemberAccess({ appointments: appointments || [], packages: packages || [] });
}

/** Link temporário para abrir o PDF (expira em 10 minutos). */
export async function memberFileUrl(path, ttlSeconds = 600) {
  if (!path) return null;
  const supabase = createSupabaseAdmin();
  const { data, error } = await supabase.storage.from(membersBucket()).createSignedUrl(path, ttlSeconds);
  return error ? null : data.signedUrl;
}

export async function removeMemberFiles(paths = []) {
  const list = paths.filter(Boolean);
  if (!list.length) return;
  const supabase = createSupabaseAdmin();
  const { error } = await supabase.storage.from(membersBucket()).remove(list);
  if (error) console.error("Member file remove failed:", error);
}
