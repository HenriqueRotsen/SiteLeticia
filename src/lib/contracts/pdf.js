/**
 * PDF do contrato (pdf-lib): timbre, texto, registro de assinaturas e código de verificação.
 * É o mesmo arquivo da pré-visualização, do download e do anexo do e-mail.
 * Fontes padrão do PDF (Times e Helvetica), para funcionar também no modo demo.
 */
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { TIMEZONE } from "@/lib/constants";
import { PROFESSIONAL } from "@/lib/contracts/core";

export const A4 = [595.28, 841.89];
export const M = 62; // margem

const hex = (value) => {
  const n = parseInt(value.slice(1), 16);
  return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
};

export const C = {
  graphite: hex("#2F2A27"),
  gold: hex("#8C6E4A"),
  taupe: hex("#A3968E"),
  text: hex("#3C3633"),
  cream: hex("#F6F1EA")
};

// Fontes padrão só aceitam WinAnsi: troca o que não existe (emoji etc.) para não quebrar o PDF.
const EXTRA = "€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ";
export function safe(text) {
  return [...String(text ?? "")]
    .map((ch) => (ch === "\t" ? "    " : ch.charCodeAt(0) <= 0xff || EXTRA.includes(ch) ? ch : "?"))
    .join("");
}

export function wrap(text, font, size, maxWidth) {
  const lines = [];
  for (const paragraph of safe(text).split("\n")) {
    if (!paragraph.trim()) {
      lines.push("");
      continue;
    }
    let line = "";
    for (const word of paragraph.split(/\s+/)) {
      const attempt = line ? `${line} ${word}` : word;
      if (font.widthOfTextAtSize(attempt, size) <= maxWidth) {
        line = attempt;
      } else {
        if (line) lines.push(line);
        // Palavra maior que a linha (ex.: o hash): quebra por caracteres.
        let rest = word;
        while (font.widthOfTextAtSize(rest, size) > maxWidth) {
          let cut = rest.length;
          while (cut > 1 && font.widthOfTextAtSize(rest.slice(0, cut), size) > maxWidth) cut -= 1;
          lines.push(rest.slice(0, cut));
          rest = rest.slice(cut);
        }
        line = rest;
      }
    }
    lines.push(line);
  }
  return lines;
}

function when(iso) {
  return new Date(iso).toLocaleString("pt-BR", {
    day: "2-digit",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: TIMEZONE
  });
}

export async function buildContractPdf({ title, body, contract = null, preview = false, logoBytes = null, siteUrl = "" }) {
  const pdf = await PDFDocument.create();
  pdf.setTitle(safe(title));
  pdf.setAuthor(PROFESSIONAL.name);
  const serif = await pdf.embedFont(StandardFonts.TimesRoman);
  const serifItalic = await pdf.embedFont(StandardFonts.TimesRomanItalic);
  const sans = await pdf.embedFont(StandardFonts.Helvetica);
  const sansBold = await pdf.embedFont(StandardFonts.HelveticaBold);
  let logo = null;
  try {
    if (logoBytes) logo = await pdf.embedPng(logoBytes);
  } catch {
    logo = null;
  }

  const width = A4[0] - M * 2;
  let page;
  let y;

  function header() {
    page = pdf.addPage(A4);
    y = A4[1] - M;
    if (logo) {
      const h = 30;
      const w = (logo.width / logo.height) * h;
      page.drawImage(logo, { x: M, y: y - h + 6, width: w, height: h });
    } else {
      page.drawText("LETÍCIA CUNHA", { x: M, y: y - 14, size: 15, font: serif, color: C.graphite });
    }
    const right = [PROFESSIONAL.role.toUpperCase(), PROFESSIONAL.registration || "Saúde & Nutrição"];
    right.forEach((line, i) => {
      const t = safe(line);
      const w = sans.widthOfTextAtSize(t, 7.5);
      page.drawText(t, { x: A4[0] - M - w, y: y - 8 - i * 11, size: 7.5, font: sans, color: C.taupe });
    });
    y -= 44;
    page.drawLine({ start: { x: M, y }, end: { x: A4[0] - M, y }, thickness: 0.6, color: C.taupe });
    y -= 34;
  }

  function need(space) {
    if (y - space < M + 34) header();
  }

  function text(lines, { font = sans, size = 10.5, leading = 16, color = C.text, x = M } = {}) {
    for (const line of lines) {
      need(leading);
      if (line) page.drawText(line, { x, y, size, font, color });
      y -= line ? leading : leading * 0.55;
    }
  }

  header();

  if (preview) {
    text(["PRÉ-VISUALIZAÇÃO · documento ainda não enviado"], { font: sansBold, size: 7.5, leading: 22, color: C.gold });
  }

  text(wrap(title, serif, 21, width), { font: serif, size: 21, leading: 26, color: C.graphite });
  y -= 10;
  text(wrap(body, sans, 10.5, width));

  // Registro de assinaturas
  y -= 18;
  need(150);
  text(["Registro de assinaturas"], { font: serif, size: 14, leading: 22, color: C.graphite });
  const colW = (width - 24) / 2;
  const signers = [
    ["NUTRICIONISTA", contract?.professional_signature, PROFESSIONAL.name],
    ["PACIENTE", contract?.patient_signature, contract?.patient_name || ""]
  ];
  const top = y;
  let lowest = y;
  signers.forEach(([label, record, fallback], i) => {
    const x = M + i * (colW + 24);
    y = top;
    page.drawLine({ start: { x, y: y + 4 }, end: { x: x + colW, y: y + 4 }, thickness: 0.5, color: C.taupe });
    y -= 10;
    page.drawText(label, { x, y, size: 7, font: sansBold, color: C.gold });
    y -= 20;
    if (record) {
      page.drawText(safe(record.name), { x, y, size: 15, font: serifItalic, color: C.graphite });
      y -= 16;
      const details = [
        record.cpf_masked ? `CPF ${record.cpf_masked}` : null,
        record.email,
        `Assinado em ${when(record.signed_at)}`,
        "(horário de Brasília)",
        record.ip ? `IP ${record.ip}` : null
      ].filter(Boolean);
      for (const d of details) {
        page.drawText(safe(d), { x, y, size: 8, font: sans, color: C.text });
        y -= 11;
      }
    } else {
      const pending = preview ? `Assinatura eletrônica${fallback ? ` · ${fallback}` : ""}` : "Aguardando assinatura";
      page.drawText(safe(pending), { x, y, size: 9, font: sans, color: C.taupe });
      y -= 12;
    }
    lowest = Math.min(lowest, y);
  });
  y = lowest - 16;

  // Código de verificação
  const site = String(siteUrl || "").replace(/\/$/, "");
  const note = contract?.content_hash
    ? [
        `Código de verificação (SHA-256): ${contract.content_hash}`,
        "",
        `Documento assinado eletronicamente na plataforma de ${PROFESSIONAL.name}, nos termos do art. 10, § 2º, da MP 2.200-2/2001 e da Lei 14.063/2020. Cada assinatura registra a conta autenticada, o nome e o CPF conferidos, a data, o IP e o código acima, que identifica este texto: qualquer alteração no documento muda o código.`,
        ...(site ? ["", `Para conferir a autenticidade, acesse ${site}/verificar e informe o código acima.`] : [])
      ]
    : ["O código de verificação e o registro das assinaturas são gerados quando o contrato é enviado e assinado."];
  const noteLines = note.flatMap((n) => wrap(n, sans, 7.5, width - 24));
  const boxH = noteLines.length * 10.5 + 18;
  need(boxH + 10);
  page.drawRectangle({ x: M, y: y - boxH + 10, width, height: boxH, color: C.cream });
  y -= 4;
  text(noteLines, { size: 7.5, leading: 10.5, x: M + 12, color: C.text });

  // Rodapé com numeração
  const pages = pdf.getPages();
  pages.forEach((p, i) => {
    p.drawLine({ start: { x: M, y: M - 6 }, end: { x: A4[0] - M, y: M - 6 }, thickness: 0.5, color: C.taupe });
    p.drawText(safe(`${PROFESSIONAL.name} · ${PROFESSIONAL.role}`), { x: M, y: M - 20, size: 7.5, font: sans, color: C.taupe });
    const n = `${i + 1} / ${pages.length}`;
    p.drawText(n, { x: A4[0] - M - sans.widthOfTextAtSize(n, 7.5), y: M - 20, size: 7.5, font: sans, color: C.taupe });
  });

  return pdf.save();
}

/** Busca o logo no próprio site (funciona nas rotas e no modo demo). */
export async function fetchLogoBytes(origin) {
  try {
    const res = await fetch(`${origin}/brand-lockup.png`);
    return res.ok ? await res.arrayBuffer() : null;
  } catch {
    return null;
  }
}

export function pdfResponse(bytes, filename) {
  return new Response(bytes, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${String(filename || "contrato").replace(/[^\w.-]+/g, "-")}.pdf"`,
      "Cache-Control": "no-store"
    }
  });
}
