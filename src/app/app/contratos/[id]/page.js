"use client";

import { use, useEffect, useState } from "react";
import PatientShell from "@/components/layout/PatientShell";
import ContractDocument from "@/components/contracts/ContractDocument";
import SignForm from "@/components/contracts/SignForm";

export default function PatientContractPage({ params }) {
  const { id } = use(params);
  const [state, setState] = useState({ loading: true, contract: null, message: "" });

  useEffect(() => {
    fetch(`/api/contracts/${id}`)
      .then(async (r) => ({ ok: r.ok, data: await r.json().catch(() => ({})) }))
      .then(({ ok, data }) => setState({ loading: false, contract: ok ? data.contract : null, message: data.message || "" }));
  }, [id]);

  async function sign(form) {
    const res = await fetch(`/api/contracts/${id}/sign`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return data.message || "Não foi possível assinar.";
    setState({ loading: false, contract: data.contract, message: "" });
    window.scrollTo({ top: 0, behavior: "smooth" });
    return null;
  }

  const contract = state.contract;
  return (
    <PatientShell title="Contrato" subtitle={contract?.title || ""} breadcrumbs={["Paciente", { label: "Contratos", href: "/app/contratos" }, "Documento"]}>
      {state.loading ? (
        <p className="text-sm text-graphite/55">Carregando…</p>
      ) : !contract ? (
        <p className="text-sm text-rose-800">{state.message || "Contrato não encontrado."}</p>
      ) : (
        <>
          <ContractDocument contract={contract} pdfHref={`/api/contracts/${id}/pdf`} />
          {contract.status === "pending" && !contract.patient_signature ? <SignForm onSign={sign} /> : null}
        </>
      )}
    </PatientShell>
  );
}
