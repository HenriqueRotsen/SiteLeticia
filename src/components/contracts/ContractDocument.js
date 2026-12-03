"use client";

import { FileDown, ShieldCheck } from "lucide-react";
import { btnSecondary } from "@/components/layout/AppShell";
import { TIMEZONE } from "@/lib/constants";
import { CONTRACT_STATUS, PROFESSIONAL, humanizeVariable } from "@/lib/contracts/core";

function when(iso) {
  return iso
    ? new Date(iso).toLocaleString("pt-BR", {
        day: "2-digit",
        month: "long",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        timeZone: TIMEZONE
      })
    : "—";
}

function Signature({ label, record, pending }) {
  return (
    <div className="border-t border-taupe/40 pt-4">
      <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-gold-600">{label}</p>
      {record ? (
        <>
          <p className="mt-2 font-display text-2xl italic text-graphite">{record.name}</p>
          <dl className="mt-2 space-y-0.5 text-xs leading-5 text-graphite/65">
            {record.cpf_masked ? <div>CPF {record.cpf_masked}</div> : null}
            {record.email ? <div>{record.email}</div> : null}
            <div>Assinado em {when(record.signed_at)} (horário de Brasília)</div>
            {record.ip ? <div>IP {record.ip}</div> : null}
          </dl>
        </>
      ) : (
        <p className="mt-2 text-sm text-graphite/45">{pending}</p>
      )}
    </div>
  );
}

/** Texto do contrato; na prévia, o que ainda falta preencher aparece destacado. */
function Body({ text }) {
  const parts = String(text || "").split(/(\{\{\s*[a-z0-9_]+\s*\}\})/gi);
  return (
    <div className="mt-6 whitespace-pre-wrap break-words text-[15px] leading-7 text-graphite/85">
      {parts.map((part, i) => {
        const match = part.match(/^\{\{\s*([a-z0-9_]+)\s*\}\}$/i);
        return match ? (
          <mark key={i} className="rounded bg-gold-100 px-1.5 py-0.5 text-gold-700">
            {humanizeVariable(match[1])}
          </mark>
        ) : (
          part
        );
      })}
    </div>
  );
}

/**
 * O contrato como folha: timbre, texto, registro de assinaturas e código de verificação.
 * - pdfHref: endereço do PDF do contrato já enviado.
 * - preview: a folha antes do envio (sem barra de status; assinaturas em branco).
 */
export default function ContractDocument({ contract, pdfHref = null, preview = false }) {
  const signed = contract.status === "signed";
  return (
    <div>
      {preview ? null : (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <span
            className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-semibold ${
              signed ? "bg-emerald-50 text-emerald-800" : contract.status === "cancelled" ? "bg-rose-50 text-rose-800" : "bg-gold-100 text-gold-700"
            }`}
          >
            {signed ? <ShieldCheck className="h-4 w-4" /> : null}
            {contract.status_label || CONTRACT_STATUS[contract.status]}
          </span>
          {pdfHref ? (
            <a href={pdfHref} target="_blank" rel="noopener noreferrer" className={btnSecondary()}>
              <FileDown className="h-4 w-4" /> Abrir PDF
            </a>
          ) : null}
        </div>
      )}

      <article className="mx-auto max-w-3xl rounded-2xl border border-taupe/30 bg-white p-6 shadow-card sm:p-12">
        <header className="flex items-end justify-between gap-6 border-b border-taupe/40 pb-6">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand-lockup.png" alt={PROFESSIONAL.name} className="h-9 w-auto sm:h-11" />
          <p className="text-right text-[10px] uppercase leading-5 tracking-[0.2em] text-taupe">
            {PROFESSIONAL.role}
            <br />
            {PROFESSIONAL.registration || "Saúde & Nutrição"}
          </p>
        </header>

        <h1 className="mt-8 font-display text-2xl leading-tight text-graphite sm:text-3xl">{contract.title}</h1>
        <Body text={contract.body} />

        <section className="mt-12">
          <h2 className="font-display text-xl text-graphite">Registro de assinaturas</h2>
          <div className="mt-4 grid gap-6 sm:grid-cols-2">
            <Signature
              label="Nutricionista"
              record={contract.professional_signature}
              pending={preview ? "Assinatura registrada no envio." : "—"}
            />
            <Signature
              label="Paciente"
              record={contract.patient_signature}
              pending={preview ? "Assinatura eletrônica do paciente." : "Aguardando assinatura do paciente."}
            />
          </div>
          {preview ? null : (
            <div className="mt-8 rounded-xl bg-cream p-4 text-[11px] leading-5 text-graphite/65">
              <p>
                <strong className="font-semibold text-graphite/80">Código de verificação (SHA-256):</strong>{" "}
                <span className="break-all font-mono">{contract.content_hash}</span>
              </p>
              <p className="mt-2">
                Documento assinado eletronicamente na plataforma de {PROFESSIONAL.name}, nos termos do art. 10, § 2º, da MP
                2.200-2/2001 e da Lei 14.063/2020. Cada assinatura registra a conta autenticada, o nome e o CPF conferidos, a
                data, o IP e o código acima, que identifica este texto: qualquer alteração no documento muda o código.
              </p>
              <p className="mt-2">
                <a
                  href={`/verificar?codigo=${contract.content_hash}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-gold-700 underline underline-offset-2"
                >
                  Verificar a autenticidade deste documento
                </a>
              </p>
            </div>
          )}
        </section>
      </article>
    </div>
  );
}
