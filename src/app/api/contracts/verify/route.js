import { NextResponse } from "next/server";
import { createSupabaseAdmin } from "@/lib/supabaseAdmin";
import { getClientIp } from "@/lib/audit";
import { checkRateLimit, rateLimitResponse } from "@/lib/rate-limit";
import { normalizeVerificationCode, verificationResult } from "@/lib/contracts/core";

// Verificador público: confirma a autenticidade de um documento pelo código de verificação.
// Não exige login e não devolve o texto do contrato.
export async function GET(request) {
  const rate = checkRateLimit(`contract-verify:${getClientIp(request)}`, { limit: 20, windowMs: 10 * 60_000 });
  if (!rate.allowed) return rateLimitResponse(rate.retryAfterMs);

  const code = normalizeVerificationCode(request.nextUrl.searchParams.get("code"));
  if (!code) {
    return NextResponse.json(
      { found: false, message: "Código inválido. Ele tem 64 caracteres (letras de a a f e números)." },
      { status: 400 }
    );
  }

  const { data } = await createSupabaseAdmin()
    .from("contracts")
    .select("*")
    .eq("content_hash", code)
    .neq("status", "cancelled")
    .limit(1)
    .maybeSingle();
  if (!data) return NextResponse.json({ found: false });
  return NextResponse.json(await verificationResult(data));
}
