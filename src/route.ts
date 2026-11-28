// Navegación con el hash de la URL (#/biblioteca/git/clase): el botón Atrás vuelve, recargar no pierde el lugar y
// se puede enlazar a un tema. El hash viene de afuera: solo se compara contra pantallas y temas conocidos.
import type { View } from "./types";

const SLUG: Record<View, string> = {
  today: "hoy", languages: "lenguajes", practice: "practica", routes: "rutas", stats: "estadisticas", challenges: "desafios",
  library: "biblioteca", interview: "entrevista", achievements: "logros", settings: "ajustes",
};

export const viewHash = (v: View, ...rest: string[]) => "#/" + [SLUG[v], ...rest].join("/");

export function readHash(): { view: View | null; rest: string[] } {
  const [slug, ...rest] = location.hash.replace(/^#\/?/, "").split("/");
  return { view: (Object.keys(SLUG) as View[]).find((v) => SLUG[v] === slug) ?? null, rest };
}

let seq = 0;

export function currentHistoryIdx(): number {
  const st = typeof history !== "undefined" ? (history.state as { neoIdx?: unknown } | null) : null;
  return typeof st?.neoIdx === "number" ? st.neoIdx : 0;
}

/** Cambia el hash sin disparar hashchange. `replace` actualiza la entrada actual; si no, apila una nueva para Atrás. */
export function writeHash(h: string, replace = false) {
  const cur = location.hash;
  if (h === cur) return;
  const curState = (history.state && typeof history.state === "object" ? history.state : {}) as Record<string, unknown>;
  if (replace || cur.length <= 2) {
    const idx = typeof curState.neoIdx === "number" ? curState.neoIdx : seq;
    history.replaceState({ ...curState, neoIdx: idx }, "", h);
  } else {
    seq = Math.max(seq, currentHistoryIdx()) + 1;
    history.pushState({ ...curState, neoIdx: seq }, "", h);
  }
}
