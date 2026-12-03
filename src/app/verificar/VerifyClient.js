"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ShieldAlert, ShieldCheck, ShieldQuestion } from "lucide-react";
import { btnPrimary, inputClassName } from "@/components/layout/AppShell";
import { TIMEZONE } from "@/lib/constants";
import { CONTRACT_STATUS, PROFESSIONAL } from "@/lib/contracts/core";

function when(iso) {
  return iso
    ? new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: TIMEZONE })
    : "—";
}

export default function VerifyClient() {
  const params = useSearchParams();
  const [code, setCode] = useState(params.get("codigo") || "");
  const [state, setState] = useState({ loading: false, result: null, error: "" });

  async function verify(value) {
    setState({ loading: true, result: null, error: "" });
    const res = await fetch(`/api/contracts/verify?code=${encodeURIComponent(value)}`);
    const data = await res.json().catch(() => ({}));
    setState({ loading: false, result: res.ok ? data : null, error: res.ok ? "" : data.message || "Não foi possível verificar agora." });
  }

  useEffect(() => {
    const initial = params.get("codigo");
    if (initial) verify(initial);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const r = state.result;
  const valid = r?.found && r.intact && r.signatures.every((s) => s.hash_ok);

  return (
    <main className="min-h-dvh bg-cream px-5 py-8 sm:px-8">
      <div className="mx-auto max-w-2xl">
        <div className="flex items-center justify-between border-b border-taupe/40 pb-5">
          <Link href="/" aria-label="Voltar ao site">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/brand-lockup.png" alt={PROFESSIONAL.name} className="h-9 w-auto" />
          </Link>
          <Link href="/" className="text-[10px] font-semibold uppercase tracking-[0.24em] text-taupe transition hover:text-graphite">
            ← Voltar ao site
          </Link>
        </div>

        <p className="mt-12 flex items-center gap-4 text-[10px] font-semibold uppercase tracking-[0.32em] text-gold-600">
          <span className="h-px w-10 bg-taupe" />
          Verificador de assinatura
        </p>
        <h1 className="mt-5 font-display text-[2.4rem] leading-[1.1] text-graphite sm:text-5xl">Este documento é autêntico?</h1>
        <p className="mt-4 text-[15px] leading-7 text-graphite/70">
          Digite o código de verificação que aparece no final do documento. Conferimos se ele foi assinado nesta plataforma e se
          o texto continua o mesmo.
        </p>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            verify(code);
          }}
          className="mt-8 space-y-3"
        >
          <label className="block text-sm font-medium text-graphite">
            Código de verificação (SHA-256)
            <textarea
              className={inputClassName("mt-1 min-h-[5rem] break-all font-mono text-[13px]")}
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="64 caracteres, por exemplo: 9063801947…"
              required
              spellCheck={false}
            />
          </label>
          <button type="submit" className={btnPrimary()} disabled={state.loading || !code.trim()}>
            {state.loading ? "Verificando…" : "Verificar documento"}
          </button>
        </form>

        {state.error ? <p className="mt-6 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{state.error}</p> : null}

        {r && !r.found ? (
          <div className="mt-8 flex gap-4 rounded-2xl border border-taupe/40 bg-white p-6">
            <ShieldQuestion className="h-8 w-8 shrink-0 text-taupe" strokeWidth={1.4} />
            <div>
              <p className="font-display text-xl text-graphite">Nenhum documento com este código</p>
              <p className="mt-1 text-sm leading-6 text-graphite/70">
                Confira se o código foi copiado inteiro. Se ele veio de um documento em seu poder, o texto pode ter sido alterado
                ou o documento não foi emitido por esta plataforma.
              </p>
            </div>
          </div>
        ) : null}

        {r?.found ? (
          <div className={`mt-8 rounded-2xl border bg-white p-6 sm:p-8 ${valid ? "border-emerald-200" : "border-rose-200"}`}>
            <div className="flex gap-4">
              {valid ? (
                <ShieldCheck className="h-9 w-9 shrink-0 text-emerald-700" strokeWidth={1.4} />
              ) : (
                <ShieldAlert className="h-9 w-9 shrink-0 text-rose-700" strokeWidth={1.4} />
              )}
              <div>
                <p className={`font-display text-2xl ${valid ? "text-emerald-800" : "text-rose-800"}`}>
                  {valid
                    ? r.status === "signed"
                      ? "Documento autêntico e assinado"
                      : "Documento autêntico, aguardando assinatura"
                    : "Atenção: o documento não confere"}
                </p>
                <p className="mt-1 text-sm leading-6 text-graphite/70">
                  {valid
                    ? "O código corresponde a um documento emitido nesta plataforma, e o texto guardado não foi alterado."
                    : `O texto guardado não corresponde mais ao código de verificação. Fale com ${PROFESSIONAL.name}.`}
                </p>
              </div>
            </div>

            <dl className="mt-6 grid gap-4 border-t border-taupe/40 pt-6 text-sm sm:grid-cols-2">
              <div className="sm:col-span-2">
                <dt className="text-[10px] font-semibold uppercase tracking-[0.22em] text-gold-600">Documento</dt>
                <dd className="mt-1 font-display text-xl text-graphite">{r.title}</dd>
              </div>
              <div>
                <dt className="text-[10px] font-semibold uppercase tracking-[0.22em] text-gold-600">Situação</dt>
                <dd className="mt-1 text-graphite">{CONTRACT_STATUS[r.status]}</dd>
              </div>
              <div>
                <dt className="text-[10px] font-semibold uppercase tracking-[0.22em] text-gold-600">Emitido em</dt>
                <dd className="mt-1 text-graphite">{when(r.sent_at)}</dd>
              </div>
              {r.signatures.map((s) => (
                <div key={s.role} className="border-t border-taupe/40 pt-4">
                  <dt className="text-[10px] font-semibold uppercase tracking-[0.22em] text-gold-600">{s.role}</dt>
                  <dd className="mt-1">
                    <span className="block font-display text-lg italic text-graphite">{s.name}</span>
                    {s.cpf_masked ? <span className="block text-xs text-graphite/65">CPF {s.cpf_masked}</span> : null}
                    <span className="block text-xs text-graphite/65">Assinou em {when(s.signed_at)}</span>
                  </dd>
                </div>
              ))}
            </dl>
            <p className="mt-6 text-xs leading-5 text-graphite/50">
              Por privacidade, o verificador não mostra o texto do documento nem os nomes completos. Horários de Brasília.
            </p>
          </div>
        ) : null}
      </div>
    </main>
  );
}
