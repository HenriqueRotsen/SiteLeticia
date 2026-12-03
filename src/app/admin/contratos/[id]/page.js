"use client";

import { use, useEffect, useState } from "react";
import AdminShell from "@/components/layout/AdminShell";
import ContractDocument from "@/components/contracts/ContractDocument";

export default function AdminContractPage({ params }) {
  const { id } = use(params);
  const [state, setState] = useState({ loading: true, contract: null, message: "" });

  useEffect(() => {
    fetch(`/api/admin/contracts/${id}`)
      .then(async (r) => ({ ok: r.ok, data: await r.json().catch(() => ({})) }))
      .then(({ ok, data }) => setState({ loading: false, contract: ok ? data.contract : null, message: data.message || "" }));
  }, [id]);

  return (
    <AdminShell
      title="Contrato"
      subtitle={state.contract?.patient_name || ""}
      breadcrumbs={["Admin", { label: "Contratos", href: "/admin/contratos" }, "Documento"]}
      userName="Letícia"
    >
      {state.loading ? (
        <p className="text-sm text-graphite/55">Carregando…</p>
      ) : state.contract ? (
        <ContractDocument contract={state.contract} pdfHref={`/api/admin/contracts/${id}/pdf`} />
      ) : (
        <p className="text-sm text-rose-800">{state.message || "Contrato não encontrado."}</p>
      )}
    </AdminShell>
  );
}
