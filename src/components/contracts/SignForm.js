"use client";

import { useState } from "react";
import { PenLine } from "lucide-react";
import { Card, btnPrimary, inputClassName } from "@/components/layout/AppShell";

function formatCpfInput(value) {
  const d = String(value || "").replace(/\D/g, "").slice(0, 11);
  return d
    .replace(/(\d{3})(\d)/, "$1.$2")
    .replace(/(\d{3})\.(\d{3})(\d)/, "$1.$2.$3")
    .replace(/(\d{3})\.(\d{3})\.(\d{3})(\d)/, "$1.$2.$3-$4");
}

/** Formulário de assinatura: nome, CPF e aceite. onSign(form) devolve a mensagem de erro ou nada. */
export default function SignForm({ onSign }) {
  const [form, setForm] = useState({ name: "", cpf: "", accepted: false });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const message = await onSign(form);
    setBusy(false);
    if (message) setError(message);
  }

  return (
    <Card className="mx-auto mt-6 max-w-3xl" title="Assinar este documento">
      <p className="-mt-2 text-sm leading-6 text-graphite/65">
        Leia o documento acima com calma. Para assinar, confirme seus dados. A assinatura fica registrada com data, hora e o
        código de verificação do texto, e uma cópia fica guardada aqui na sua área.
      </p>
      <form onSubmit={submit} className="mt-5 space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-sm font-medium text-graphite">
            Nome completo, como no cadastro
            <input
              className={inputClassName("mt-1")}
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              autoComplete="name"
              required
            />
          </label>
          <label className="block text-sm font-medium text-graphite">
            CPF
            <input
              className={inputClassName("mt-1")}
              value={form.cpf}
              onChange={(e) => setForm({ ...form, cpf: formatCpfInput(e.target.value) })}
              inputMode="numeric"
              placeholder="000.000.000-00"
              required
            />
          </label>
        </div>
        <label className="flex items-start gap-3 text-sm leading-6 text-graphite/85">
          <input
            type="checkbox"
            className="mt-1 h-4 w-4"
            checked={form.accepted}
            onChange={(e) => setForm({ ...form, accepted: e.target.checked })}
          />
          Li o documento inteiro, concordo com os seus termos e reconheço esta assinatura eletrônica como minha.
        </label>
        {error ? <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">{error}</p> : null}
        <button type="submit" className={btnPrimary()} disabled={busy || !form.accepted}>
          <PenLine className="h-4 w-4" />
          {busy ? "Assinando…" : "Assinar documento"}
        </button>
      </form>
    </Card>
  );
}
