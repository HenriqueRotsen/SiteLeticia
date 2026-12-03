"use client";

// Contratos (Letícia): modelos com campos, envio para o paciente e acompanhamento das assinaturas.

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Eye, FileDown, FilePlus2, ListFilter, Pencil, Send, Trash2 } from "lucide-react";
import SmartTable from "@/components/ui/SmartTable";
import ContractDocument from "@/components/contracts/ContractDocument";
import AdminShell from "@/components/layout/AdminShell";
import { Card, btnPrimary, btnSecondary, inputClassName } from "@/components/layout/AppShell";
import Modal from "@/components/ui/Modal";
import SearchableSelect from "@/components/ui/SearchableSelect";
import { useDialog } from "@/components/ui/ConfirmDialog";
import { CONTRACT_STATUS, CONTRACT_VARIABLES, FIELD_INFO, customVariables, humanizeVariable, slugifyVariable } from "@/lib/contracts/core";

const TONE = { pending: "bg-gold-100 text-gold-700", signed: "bg-emerald-50 text-emerald-800", cancelled: "bg-rose-50 text-rose-800" };

const STATUS_FILTER = {
  key: "status",
  label: "Situação",
  icon: ListFilter,
  options: [{ value: "all", label: "Todas as situações" }, ...Object.entries(CONTRACT_STATUS).map(([value, label]) => ({ value, label }))],
  predicate: (row, value) => row.status === value
};

const ms = (iso) => (iso ? new Date(iso).getTime() : null);

function date(iso) {
  return iso ? new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "short", year: "numeric" }) : "—";
}

function Feedback({ tone = "success", children }) {
  const cls =
    tone === "warning"
      ? "border-amber-200 bg-amber-50 text-amber-900"
      : tone === "error"
        ? "border-rose-200 bg-rose-50 text-rose-800"
        : "border-emerald-200 bg-emerald-50 text-emerald-900";
  return <div className={`mb-4 rounded-xl border px-4 py-3 text-sm ${cls}`}>{children}</div>;
}

export default function AdminContractsPage() {
  const { confirm } = useDialog();
  const router = useRouter();
  const [tab, setTab] = useState("contracts");
  const [contracts, setContracts] = useState([]);
  const [templates, setTemplates] = useState([]);
  const [patients, setPatients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState("");
  const [editing, setEditing] = useState(null); // modelo em edição ({} = novo)
  const [sending, setSending] = useState(null); // { templateId, patientId, values }
  const [newField, setNewField] = useState("");
  const bodyRef = useRef(null);
  const [preview, setPreview] = useState(null); // { request, data, loading, error, canSend }
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    const [c, t, p] = await Promise.all([
      fetch("/api/admin/contracts").then((r) => r.json()).catch(() => ({})),
      fetch("/api/admin/contracts/templates").then((r) => r.json()).catch(() => ({})),
      fetch("/api/admin/patients?pageSize=1000").then((r) => r.json()).catch(() => ({}))
    ]);
    setContracts(c.contracts || []);
    setTemplates(t.templates || []);
    setPatients((p.patients || []).slice().sort((a, b) => String(a.full_name).localeCompare(String(b.full_name), "pt-BR")));
    setNotice(c.message || t.message || "");
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Pré-visualização: modelo (com paciente de exemplo) ou contrato antes do envio (com o paciente escolhido).
  async function openPreview(request, { canSend = false } = {}) {
    setPreview({ request, data: null, loading: true, error: "", canSend });
    const res = await fetch("/api/admin/contracts/preview", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(request)
    });
    const data = await res.json().catch(() => ({}));
    setPreview({
      request,
      data: res.ok ? data.preview : null,
      loading: false,
      error: res.ok ? "" : data.message || "Não foi possível pré-visualizar.",
      canSend
    });
  }

  // Abre o PDF da prévia em outra aba (é o mesmo arquivo que segue no e-mail).
  async function openPreviewPdf() {
    const win = window.open("", "_blank");
    const res = await fetch("/api/admin/contracts/preview", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...preview.request, format: "pdf" })
    });
    if (!res.ok) {
      win?.close();
      return;
    }
    const url = URL.createObjectURL(await res.blob());
    if (win) win.location.href = url;
    else window.location.href = url;
  }

  async function saveTemplate(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const res = await fetch(editing.id ? `/api/admin/contracts/templates/${editing.id}` : "/api/admin/contracts/templates", {
      method: editing.id ? "PUT" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: editing.title, body: editing.body })
    });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) return setError(data.message || "Não foi possível salvar.");
    setEditing(null);
    load();
  }

  async function archiveTemplate(template) {
    const ok = await confirm({
      title: "Arquivar modelo?",
      message: `“${template.title}” deixa de aparecer para novos envios. Contratos já enviados não são afetados.`,
      confirmLabel: "Arquivar",
      tone: "danger"
    });
    if (!ok) return;
    await fetch(`/api/admin/contracts/templates/${template.id}`, { method: "DELETE" });
    load();
  }

  async function send(event) {
    event?.preventDefault();
    setBusy(true);
    setError("");
    const res = await fetch("/api/admin/contracts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(sending)
    });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    setPreview(null);
    if (!res.ok) return setError(data.message || "Não foi possível enviar.");
    setSent({ title: data.contract?.title, patient: data.contract?.patient_name, emailSent: data.emailSent, hasAccount: data.hasAccount });
    setSending(null);
    setTab("contracts");
    load();
  }

  async function cancel(contract) {
    const ok = await confirm({
      title: "Cancelar contrato?",
      message: `“${contract.title}” de ${contract.patient_name} é cancelado e o paciente deixa de vê-lo.`,
      confirmLabel: "Cancelar contrato",
      cancelLabel: "Manter",
      tone: "danger"
    });
    if (!ok) return;
    await fetch(`/api/admin/contracts/${contract.id}`, { method: "DELETE" });
    load();
  }

  // Insere o campo onde está o cursor no texto (ou no lugar do trecho selecionado).
  function insertVariable(key) {
    const token = `{{${key}}}`;
    const el = bodyRef.current;
    const text = editing?.body || "";
    const start = el ? el.selectionStart ?? text.length : text.length;
    const end = el ? el.selectionEnd ?? start : start;
    setEditing((current) => ({ ...current, body: text.slice(0, start) + token + text.slice(end) }));
    requestAnimationFrame(() => {
      if (!bodyRef.current) return;
      bodyRef.current.focus();
      bodyRef.current.setSelectionRange(start + token.length, start + token.length);
    });
  }

  // Campo próprio: a Letícia dá um nome e ele vira {{nome_do_campo}} no texto.
  function addCustomField() {
    const key = slugifyVariable(newField);
    if (!key) return;
    insertVariable(key);
    setNewField("");
  }

  function startSend(templateId) {
    setError("");
    setSent(null);
    setSending({ templateId: templateId || templates[0]?.id || "", patientId: "", values: {} });
  }

  const sendingTemplate = sending ? templates.find((t) => t.id === sending.templateId) : null;
  const sendingFields = sendingTemplate ? customVariables(sendingTemplate.body) : [];
  const editingFields = editing ? customVariables(editing.body) : [];
  const pending = contracts.filter((c) => c.status === "pending").length;
  const usesOf = (templateId) => contracts.filter((c) => c.template_id === templateId).length;

  return (
    <AdminShell title="Contratos" subtitle="Modelos, envio e assinatura digital" breadcrumbs={["Admin", "Contratos"]} userName="Letícia">
      {notice ? <Feedback tone="warning">{notice}</Feedback> : null}
      {error && !sending && !editing ? <Feedback tone="error">{error}</Feedback> : null}
      {sent ? (
        <Feedback>
          “{sent.title}” enviado para {sent.patient}.{" "}
          {sent.emailSent
            ? "O paciente recebeu um e-mail com o PDF e o link para assinar."
            : sent.hasAccount
              ? "O contrato já está na área do paciente. O e-mail não foi enviado (envio de e-mails não configurado)."
              : "O paciente ainda não tem conta: o contrato aparece quando ele criar o acesso."}
        </Feedback>
      ) : null}

      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="inline-flex w-fit rounded-2xl border border-olive-900/10 bg-white/70 p-1" role="tablist">
          {[
            ["contracts", "Enviados"],
            ["templates", "Modelos"]
          ].map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={tab === key}
              onClick={() => setTab(key)}
              className={`flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition ${
                tab === key ? "bg-olive-800 text-white shadow-xs" : "text-graphite/65 hover:bg-white"
              }`}
            >
              {label}
              {key === "contracts" && pending ? (
                <span className={`rounded-full px-2 py-0.5 text-[10px] ${tab === key ? "bg-white/20" : "bg-gold-100 text-gold-700"}`}>
                  {pending}
                </span>
              ) : null}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className={btnSecondary()}
            onClick={() => {
              setError("");
              setEditing({ title: "", body: "" });
            }}
          >
            <FilePlus2 className="h-4 w-4" /> Novo modelo
          </button>
          <button type="button" className={btnPrimary()} disabled={!templates.length} onClick={() => startSend()}>
            <Send className="h-4 w-4" /> Enviar contrato
          </button>
        </div>
      </div>

      {tab === "contracts" ? (
        <Card title="Contratos enviados">
          <SmartTable
            rows={contracts}
            loading={loading}
            itemLabel={["contrato", "contratos"]}
            searchPlaceholder="Paciente ou nome do contrato"
            searchFields={(row) => [row.patient_name, row.title, row.status_label]}
            filters={[STATUS_FILTER]}
            defaultSort={{ key: "sent", dir: "desc" }}
            emptyMessage="Nenhum contrato enviado ainda. Escolha um modelo e envie para um paciente."
            noResultsMessage="Nenhum contrato com esses filtros."
            onRowDoubleClick={(row) => router.push(`/admin/contratos/${row.id}`)}
            columns={[
              {
                key: "patient",
                label: "Paciente",
                mobile: "title",
                sortValue: (row) => row.patient_name,
                sortLabels: ["A–Z", "Z–A"],
                render: (row) => (
                  <Link href={`/admin/contratos/${row.id}`} className="font-medium text-graphite underline-offset-2 hover:underline">
                    {row.patient_name}
                  </Link>
                )
              },
              { key: "title", label: "Contrato", mobile: "subtitle", sortValue: (row) => row.title, sortLabels: ["A–Z", "Z–A"], render: (row) => row.title },
              {
                key: "status",
                label: "Situação",
                mobile: "badges",
                sortValue: (row) => row.status_label,
                sortLabels: ["A–Z", "Z–A"],
                render: (row) => (
                  <span className={`inline-block rounded-full px-3 py-1 text-xs font-semibold sm:whitespace-nowrap ${TONE[row.status]}`}>{row.status_label}</span>
                )
              },
              { key: "sent", label: "Enviado", nowrap: true, sortValue: (row) => ms(row.sent_at), sortLabels: ["mais antigos", "mais recentes"], render: (row) => date(row.sent_at) },
              { key: "signed", label: "Assinado", nowrap: true, sortValue: (row) => ms(row.signed_at), sortLabels: ["mais antigos", "mais recentes"], render: (row) => date(row.signed_at) },
              {
                key: "actions",
                label: "",
                mobile: "actions",
                render: (row) => (
                  <span className="flex items-center justify-end gap-4">
                    {row.status === "pending" ? (
                      <button type="button" onClick={() => cancel(row)} className="text-sm text-graphite/50 hover:text-rose-700">
                        Cancelar
                      </button>
                    ) : null}
                    <Link href={`/admin/contratos/${row.id}`} className="font-semibold text-olive-800 hover:underline">
                      Abrir
                    </Link>
                  </span>
                )
              }
            ]}
          />
        </Card>
      ) : (
        <Card title="Modelos de contrato">
          <p className="-mt-2 mb-4 text-sm leading-6 text-graphite/55">
            Os modelos que vêm prontos são exemplos: revise o texto com um advogado antes de enviar para pacientes.
          </p>
          <SmartTable
            rows={templates}
            loading={loading}
            itemLabel={["modelo", "modelos"]}
            searchPlaceholder="Nome ou trecho do modelo"
            searchFields={(row) => [row.title, row.body]}
            defaultSort={{ key: "title", dir: "asc" }}
            emptyMessage="Nenhum modelo. Crie o primeiro em “Novo modelo”."
            noResultsMessage="Nenhum modelo com essa busca."
            onRowDoubleClick={(row) => openPreview({ templateId: row.id })}
            columns={[
              {
                key: "title",
                label: "Modelo",
                mobile: "title",
                sortValue: (row) => row.title,
                sortLabels: ["A–Z", "Z–A"],
                render: (row) => (
                  <button
                    type="button"
                    onClick={() => openPreview({ templateId: row.id })}
                    className="text-left font-medium text-graphite underline-offset-2 hover:underline"
                  >
                    {row.title}
                  </button>
                )
              },
              {
                key: "fields",
                label: "Campos para preencher no envio",
                mobile: "subtitle",
                sortValue: (row) => customVariables(row.body).length,
                sortLabels: ["menos campos", "mais campos"],
                render: (row) => {
                  const fields = customVariables(row.body);
                  return fields.length ? fields.map(humanizeVariable).join(", ") : <span className="text-graphite/40">Nenhum</span>;
                }
              },
              { key: "uses", label: "Envios", nowrap: true, sortValue: (row) => usesOf(row.id), sortLabels: ["menos usados", "mais usados"], render: (row) => usesOf(row.id) },
              {
                key: "actions",
                label: "",
                mobile: "actions",
                render: (row) => (
                  <span className="flex flex-wrap items-center justify-end gap-x-4 gap-y-2 text-sm">
                    <button type="button" onClick={() => openPreview({ templateId: row.id })} className="inline-flex items-center gap-1.5 text-graphite/70 hover:text-graphite">
                      <Eye className="h-4 w-4" /> Ver
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setError("");
                        setEditing({ ...row });
                      }}
                      className="inline-flex items-center gap-1.5 text-graphite/70 hover:text-graphite"
                    >
                      <Pencil className="h-4 w-4" /> Editar
                    </button>
                    <button type="button" onClick={() => archiveTemplate(row)} className="inline-flex items-center gap-1.5 text-graphite/50 hover:text-rose-700">
                      <Trash2 className="h-4 w-4" /> Arquivar
                    </button>
                    <button type="button" onClick={() => startSend(row.id)} className="inline-flex items-center gap-1.5 font-semibold text-olive-800 hover:underline">
                      <Send className="h-4 w-4" /> Enviar
                    </button>
                  </span>
                )
              }
            ]}
          />
        </Card>
      )}

      <Modal open={Boolean(editing)} onClose={() => setEditing(null)} title={editing?.id ? "Editar modelo" : "Novo modelo de contrato"} size="xl">
        {editing ? (
          <form onSubmit={saveTemplate} className="space-y-4">
            <label className="block text-sm font-medium text-graphite">
              Título
              <input className={inputClassName("mt-1")} value={editing.title} onChange={(e) => setEditing({ ...editing, title: e.target.value })} required />
            </label>
            <div>
              <p className="text-sm font-medium text-graphite">Campos automáticos</p>
              <p className="text-xs text-graphite/55">Toque para inserir. O sistema preenche sozinho com os dados do paciente na hora do envio.</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {CONTRACT_VARIABLES.map((v) => (
                  <button
                    key={v.key}
                    type="button"
                    onClick={() => insertVariable(v.key)}
                    className="rounded-full border border-taupe/50 px-3 py-1 text-xs text-graphite transition hover:border-gold-500 hover:bg-gold-50"
                  >
                    {v.label}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <p className="text-sm font-medium text-graphite">Campos próprios</p>
              <p className="text-xs text-graphite/55">
                Campos que você preenche na hora de enviar, como o plano contratado ou o valor combinado.
              </p>
              <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                <input
                  className={inputClassName("sm:max-w-xs")}
                  value={newField}
                  onChange={(e) => setNewField(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      addCustomField();
                    }
                  }}
                  placeholder="Nome do campo. Ex.: Meta de peso"
                />
                <button type="button" className={btnSecondary()} onClick={addCustomField} disabled={!slugifyVariable(newField)}>
                  Criar e inserir
                </button>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                <span className="text-xs text-graphite/55">{editingFields.length ? "Neste modelo:" : "Sugestões:"}</span>
                {(editingFields.length ? editingFields : Object.keys(FIELD_INFO)).map((key) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => insertVariable(key)}
                    className="rounded-full bg-gold-50 px-3 py-1 text-xs font-medium text-gold-700 transition hover:bg-gold-100"
                  >
                    {humanizeVariable(key)}
                  </button>
                ))}
              </div>
            </div>
            <label className="block text-sm font-medium text-graphite">
              Texto do contrato
              <textarea
                ref={bodyRef}
                className={inputClassName("mt-1 min-h-[20rem] font-mono text-[13px] leading-6")}
                value={editing.body}
                onChange={(e) => setEditing({ ...editing, body: e.target.value })}
                required
              />
            </label>
            {error ? <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">{error}</p> : null}
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                className={`${btnSecondary()} sm:mr-auto`}
                onClick={() => openPreview({ title: editing.title, body: editing.body })}
                disabled={!editing.body?.trim()}
              >
                <Eye className="h-4 w-4" /> Pré-visualizar
              </button>
              <button type="button" className={btnSecondary()} onClick={() => setEditing(null)}>
                Cancelar
              </button>
              <button type="submit" className={btnPrimary()} disabled={busy}>
                {busy ? "Salvando…" : "Salvar modelo"}
              </button>
            </div>
          </form>
        ) : null}
      </Modal>

      <Modal open={Boolean(sending)} onClose={() => setSending(null)} title="Enviar contrato para assinatura">
        {sending ? (
          <form onSubmit={send} className="space-y-4">
            <div className="text-sm font-medium text-graphite">
              Modelo
              <SearchableSelect
                className="mt-1"
                value={sending.templateId}
                onChange={(v) => setSending({ ...sending, templateId: v, values: {} })}
                options={templates.map((t) => ({ value: t.id, label: t.title }))}
                placeholder="Escolha o modelo…"
              />
            </div>
            <div className="text-sm font-medium text-graphite">
              Paciente
              <SearchableSelect
                className="mt-1"
                value={sending.patientId}
                onChange={(v) => setSending({ ...sending, patientId: v })}
                placeholder="Escolha o paciente…"
                searchPlaceholder="Buscar pelo nome…"
                emptyMessage="Nenhum paciente com esse nome"
                options={patients.map((p) => ({
                  value: p.id,
                  label: p.full_name,
                  hint: p.has_account === false || p.user_id === null ? "Ainda sem conta na plataforma" : undefined
                }))}
              />
            </div>
            {sendingFields.length ? (
              <div className="space-y-3 border-t border-olive-900/10 pt-4">
                <p className="text-sm font-medium text-graphite">Campos deste contrato</p>
                {sendingFields.map((key) => {
                  const info = FIELD_INFO[key] || {};
                  const listId = `contract-field-${key}`;
                  return (
                    <label key={key} className="block text-sm text-graphite/80">
                      {humanizeVariable(key)}
                      {info.optional ? <span className="ml-1 text-xs text-graphite/45">(opcional; em branco, sai do contrato)</span> : null}
                      <input
                        className={inputClassName("mt-1")}
                        value={sending.values?.[key] || ""}
                        onChange={(e) => setSending({ ...sending, values: { ...sending.values, [key]: e.target.value } })}
                        required={!info.optional}
                        placeholder={info.placeholder || (info.options ? "Escolha ou escreva" : "")}
                        list={info.options ? listId : undefined}
                      />
                      {info.options ? (
                        <datalist id={listId}>
                          {info.options.map((option) => (
                            <option key={option} value={option} />
                          ))}
                        </datalist>
                      ) : null}
                    </label>
                  );
                })}
              </div>
            ) : null}
            <p className="rounded-xl bg-cream px-4 py-3 text-sm leading-6 text-graphite/75">
              Ao enviar, o texto é preenchido com os dados do paciente e não pode mais ser alterado. A sua assinatura como
              nutricionista é registrada neste momento, e o paciente assina pela área dele.
            </p>
            {error ? <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">{error}</p> : null}
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button type="button" className={btnSecondary()} onClick={() => setSending(null)}>
                Cancelar
              </button>
              <button type="button" className={btnSecondary()} onClick={() => openPreview(sending, { canSend: true })} disabled={!sending.patientId || !sending.templateId}>
                <Eye className="h-4 w-4" /> Pré-visualizar
              </button>
              <button type="submit" className={btnPrimary()} disabled={busy || !sending.patientId || !sending.templateId}>
                {busy ? "Enviando…" : "Assinar e enviar"}
              </button>
            </div>
          </form>
        ) : null}
      </Modal>

      <Modal open={Boolean(preview)} onClose={() => setPreview(null)} title="Pré-visualização" size="xl">
        {preview?.loading ? (
          <p className="text-sm text-graphite/55">Montando o documento…</p>
        ) : preview?.error ? (
          <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">{preview.error}</p>
        ) : preview?.data ? (
          <div>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <p className="max-w-xl text-sm leading-6 text-graphite/70">
                {preview.data.sample ? "Modelo preenchido com um paciente de exemplo." : `Como ${preview.data.patient_name} vai receber.`}{" "}
                {preview.data.missing.length ? "Os trechos destacados ainda precisam ser preenchidos no envio." : ""}
              </p>
              <div className="flex gap-2">
                <button type="button" className={btnSecondary()} onClick={openPreviewPdf}>
                  <FileDown className="h-4 w-4" /> Ver PDF
                </button>
                {preview.canSend ? (
                  <button type="button" className={btnPrimary()} onClick={() => send()} disabled={busy || preview.data.missing.length > 0}>
                    <Send className="h-4 w-4" /> {busy ? "Enviando…" : "Assinar e enviar"}
                  </button>
                ) : null}
              </div>
            </div>
            <div className="rounded-2xl bg-cream p-2 sm:p-6">
              <ContractDocument
                preview
                contract={{ title: preview.data.title || "Sem título", body: preview.data.body, status: "pending", professional_signature: null, patient_signature: null }}
              />
            </div>
          </div>
        ) : null}
      </Modal>
    </AdminShell>
  );
}
