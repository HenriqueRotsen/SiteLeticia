import { NextResponse } from "next/server";
import { requireNutritionist } from "@/lib/auth";
import { createSupabaseAdmin } from "@/lib/supabaseAdmin";
import { contractRow } from "@/lib/contracts/core";
import { buildContractPdf, fetchLogoBytes, pdfResponse } from "@/lib/contracts/pdf";
import { getSiteUrl } from "@/lib/site-url";

export async function GET(request, { params }) {
  const auth = await requireNutritionist();
  if (auth.error) return auth.error;
  const { id } = await params;
  const { data } = await createSupabaseAdmin().from("contracts").select("*, patients(full_name)").eq("id", id).maybeSingle();
  if (!data) return NextResponse.json({ message: "Contrato não encontrado." }, { status: 404 });
  const contract = contractRow(data);
  const bytes = await buildContractPdf({
    title: contract.title,
    body: contract.body,
    contract,
    logoBytes: await fetchLogoBytes(request.nextUrl.origin),
    siteUrl: getSiteUrl(request)
  });
  return pdfResponse(bytes, contract.title);
}
