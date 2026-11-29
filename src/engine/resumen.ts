// Resúmenes de práctica y sesión diaria listos para copiar 100 % offline, más URLs públicas del proyecto.

export const PORTFOLIO_URL = "https://jcg-torino.vercel.app";
export const REPO_URL = "https://github.com/juancruzgentile/N.E.O.-type";

/** Arma un resumen de texto plano de una lección o desafío (sin datos personales sensibles). */
export function resumenPractica(opts: {
  langName: string;
  layoutShort: string;
  wpm: number;
  acc: number;
  score?: number;
  streak?: number;
  challengeTitle?: string;
  record?: boolean;
}): string {
  const pct = (opts.acc * 100).toFixed(1);
  const wpm = Math.round(opts.wpm);
  if (opts.challengeTitle) {
    const rec = opts.record ? " · ¡Nuevo récord!" : "";
    return `N.E.O.-type · ${opts.challengeTitle} (${opts.langName}): ${wpm} WPM · ${pct}% precisión${rec}\n${PORTFOLIO_URL}`;
  }
  const extra = [
    opts.score !== undefined ? `+${opts.score} pts` : null,
    opts.streak && opts.streak > 0 ? `racha ${opts.streak} ${opts.streak === 1 ? "día" : "días"}` : null,
  ].filter(Boolean).join(" · ");
  return `N.E.O.-type · ${opts.langName} (${opts.layoutShort}): ${wpm} WPM · ${pct}% precisión${extra ? ` · ${extra}` : ""}\n${PORTFOLIO_URL}`;
}

/** Arma un resumen de texto plano de la sesión diaria Hoy (sin datos personales sensibles). */
export function resumenHoy(opts: {
  dia: string;
  hechos: number;
  total: number;
  minsHoy: number;
  dailyGoalMin: number;
  racha: number;
  langName?: string | null;
}): string {
  const foco = opts.langName ? ` (${opts.langName})` : "";
  return [
    `N.E.O.-type · Sesión de hoy${foco} (${opts.dia})`,
    `Bloques listos: ${opts.hechos}/${opts.total} · Práctica: ${opts.minsHoy}/${opts.dailyGoalMin} min · Racha: ${opts.racha} ${opts.racha === 1 ? "día" : "días"}`,
    PORTFOLIO_URL,
  ].join("\n");
}

/** Copia texto al portapapeles sin usar red, con respaldo por textarea si no hay Clipboard API (ej. file://). */
export async function copiarTexto(texto: string): Promise<boolean> {
  try {
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(texto);
      return true;
    }
  } catch {
    // sigue al respaldo con execCommand
  }
  if (typeof document === "undefined") return false;
  let ta: HTMLTextAreaElement | null = null;
  try {
    ta = document.createElement("textarea");
    ta.value = texto;
    ta.readOnly = true;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    ta.style.left = "-9999px";
    document.body.appendChild(ta);
    ta.select();
    return document.execCommand("copy");
  } catch {
    return false;
  } finally {
    ta?.remove();
  }
}
