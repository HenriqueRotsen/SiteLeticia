"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { FileSignature, ListFilter } from "lucide-react";
import SmartTable from "@/components/ui/SmartTable";
import PatientShell from "@/components/layout/PatientShell";
import { Card } from "@/components/layout/AppShell";
import { CONTRACT_STATUS } from "@/lib/contracts/core";

const STATUS_FILTER = {
  key: "status",
  label: "Situação",
  icon: ListFilter,
  options: [
    { value: "all", label: "Todos" },
    { value: "pending", label: "Para assinar" },
    { value: "signed", label: "Assinados" }
  ],
  predicate: (row, value) => row.status === value
};

const ms = (iso) => (iso ? new Date(iso).getTime() : null);

function date(iso) {
  return iso ? new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "short", year: "numeric" }) : "";
}

export default function PatientContractsPage() {
  const router = useRouter();
  const [contracts, setContracts] = useState(null);

  useEffect(() => {
    fetch("/api/contracts")
      .then((r) => r.json())
      .then((data) => setContracts(data.contracts || []))
      .catch(() => setContracts([]));
  }, []);

  const pending = (contracts || []).filter((c) => c.status === "pending");

  return (
    <PatientShell title="Contratos" subtitle="Seus documentos, para ler, assinar e guardar" breadcrumbs={["Paciente", "Contratos"]}>
      {contracts === null ? (
        <p className="text-sm text-graphite/55">Carregando…</p>
      ) : !contracts.length ? (
        <Card>
          <div className="flex flex-col items-center px-4 py-10 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-olive-100 text-olive-800">
              <FileSignature className="h-6 w-6" strokeWidth={1.6} />
            </span>
            <p className="mt-3 max-w-sm text-sm leading-6 text-graphite/60">
              Você ainda não recebeu nenhum documento. Quando a Letícia enviar um contrato ou termo, ele aparece aqui.
            </p>
          </div>
        </Card>
      ) : (
        <div className="space-y-6">
          {pending.length ? (
            <Link
              href={`/app/contratos/${pending[0].id}`}
              className="flex items-center gap-4 rounded-2xl bg-olive-800 p-5 text-white shadow-card transition hover:bg-olive-900 sm:p-6"
            >
              <FileSignature className="h-7 w-7 shrink-0 text-gold-200" strokeWidth={1.4} />
              <span className="min-w-0 flex-1">
                <span className="block font-display text-xl leading-snug">
                  {pending.length === 1 ? "Você tem 1 documento para assinar" : `Você tem ${pending.length} documentos para assinar`}
                </span>
                <span className="mt-0.5 block truncate text-sm text-white/70">{pending[0].title}</span>
              </span>
              <span className="hidden shrink-0 rounded-full bg-white px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-olive-900 sm:inline">
                Assinar
              </span>
            </Link>
          ) : null}
          <Card title="Meus documentos">
            <SmartTable
              rows={contracts}
              itemLabel={["documento", "documentos"]}
              searchPlaceholder="Nome do documento"
              searchFields={(row) => [row.title, CONTRACT_STATUS[row.status]]}
              filters={[STATUS_FILTER]}
              defaultSort={{ key: "sent", dir: "desc" }}
              noResultsMessage="Nenhum documento com esses filtros."
              onRowDoubleClick={(row) => router.push(`/app/contratos/${row.id}`)}
              columns={[
                {
                  key: "title",
                  label: "Documento",
                  mobile: "title",
                  sortValue: (row) => row.title,
                  sortLabels: ["A–Z", "Z–A"],
                  render: (row) => (
                    <Link href={`/app/contratos/${row.id}`} className="font-medium text-graphite underline-offset-2 hover:underline">
                      {row.title}
                    </Link>
                  )
                },
                {
                  key: "status",
                  label: "Situação",
                  mobile: "badges",
                  sortValue: (row) => CONTRACT_STATUS[row.status],
                  sortLabels: ["A–Z", "Z–A"],
                  render: (row) => (
                    <span
                      className={`inline-block rounded-full px-3 py-1 text-xs font-semibold sm:whitespace-nowrap ${
                        row.status === "signed" ? "bg-emerald-50 text-emerald-800" : "bg-gold-100 text-gold-700"
                      }`}
                    >
                      {CONTRACT_STATUS[row.status]}
                    </span>
                  )
                },
                { key: "sent", label: "Recebido", nowrap: true, sortValue: (row) => ms(row.sent_at), sortLabels: ["mais antigos", "mais recentes"], render: (row) => date(row.sent_at) },
                { key: "signed", label: "Assinado", nowrap: true, sortValue: (row) => ms(row.signed_at), sortLabels: ["mais antigos", "mais recentes"], render: (row) => date(row.signed_at) || "—" },
                {
                  key: "actions",
                  label: "",
                  mobile: "actions",
                  render: (row) => (
                    <Link href={`/app/contratos/${row.id}`} className="font-semibold text-olive-800 hover:underline">
                      {row.status === "pending" ? "Ler e assinar" : "Abrir"}
                    </Link>
                  )
                }
              ]}
            />
          </Card>
        </div>
      )}
    </PatientShell>
  );
}
