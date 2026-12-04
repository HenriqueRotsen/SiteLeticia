// O paciente não pode ficar esperando a verificação do PDF: o envio todo deve caber em
// ~15 s. A tela informa quanto tempo ainda sobra; a rota espera no máximo isso e, se a
// análise não terminar, responde que o PDF foi recebido e segue em segundo plano.

export const PATIENT_TOTAL_MS = 15_000;
export const MAX_WAIT_MS = 13_000;
export const MIN_WAIT_MS = 1_500;

/** Quanto a rota pode esperar a análise (limitado entre 1,5 s e 13 s). */
export function patientWaitMs(requested) {
  if (requested === undefined || requested === null || requested === "") return MAX_WAIT_MS;
  const n = Number(requested);
  if (!Number.isFinite(n)) return MAX_WAIT_MS;
  return Math.min(MAX_WAIT_MS, Math.max(MIN_WAIT_MS, Math.round(n)));
}

/** Na tela: quanto sobra dos 15 s, descontando o envio do arquivo e uma margem para a resposta. */
export function remainingWaitMs(startedAt, now = Date.now(), marginMs = 1_000) {
  return patientWaitMs(PATIENT_TOTAL_MS - (now - startedAt) - marginMs);
}
