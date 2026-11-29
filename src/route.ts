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

let lastKnownIdx = 0;

export function currentHistoryIdx(): number | null {
  const st = typeof history !== "undefined" ? (history.state as { neoIdx?: unknown } | null) : null;
  return typeof st?.neoIdx === "number" ? st.neoIdx : null;
}

/** Asegura que la entrada actual del historial tenga índice para detectar Atrás/Adelante después. */
export function ensureHistoryIdx(): number {
  if (typeof history === "undefined") return 0;
  const cur = currentHistoryIdx();
  if (cur === null) {
    const curState = (history.state && typeof history.state === "object" ? history.state : {}) as Record<string, unknown>;
    history.replaceState({ ...curState, neoIdx: lastKnownIdx }, "", location.hash);
    return lastKnownIdx;
  }
  lastKnownIdx = cur;
  return cur;
}

/** Cambia el hash sin disparar hashchange. `replace` actualiza la entrada actual; si no, apila una nueva para Atrás. */
export function writeHash(h: string, replace = false) {
  const cur = location.hash;
  if (h === cur) {
    ensureHistoryIdx();
    return;
  }
  const curState = (history.state && typeof history.state === "object" ? history.state : {}) as Record<string, unknown>;
  if (replace || cur.length <= 2) {
    const idx = currentHistoryIdx() ?? lastKnownIdx;
    history.replaceState({ ...curState, neoIdx: idx }, "", h);
    lastKnownIdx = idx;
  } else {
    const nextIdx = (currentHistoryIdx() ?? lastKnownIdx) + 1;
    history.pushState({ ...curState, neoIdx: nextIdx }, "", h);
    lastKnownIdx = nextIdx;
  }
}

export type HashNavDir = "back" | "forward" | "manual" | "same";

/** Clasifica un hashchange devolviendo dirección, índice previo e índice actual en la pila del historial. */
export function consumeHashNavDetail(): { dir: HashNavDir; prevIdx: number; curIdx: number } {
  if (typeof history === "undefined") return { dir: "same", prevIdx: 0, curIdx: 0 };
  const prevIdx = lastKnownIdx;
  const raw = currentHistoryIdx();
  if (raw === null) {
    const curState = (history.state && typeof history.state === "object" ? history.state : {}) as Record<string, unknown>;
    const curIdx = prevIdx + 1;
    history.replaceState({ ...curState, neoIdx: curIdx }, "", location.hash);
    lastKnownIdx = curIdx;
    return { dir: "manual", prevIdx, curIdx };
  }
  lastKnownIdx = raw;
  const dir: HashNavDir = raw < prevIdx ? "back" : raw > prevIdx ? "forward" : "same";
  return { dir, prevIdx, curIdx: raw };
}

/** Clasifica un hashchange comparando índices del historial o etiquetando una edición manual del hash. */
export const consumeHashNav = (): HashNavDir => consumeHashNavDetail().dir;

/** Vuelve a la posición exacta `targetIdx` de la pila tras cancelar una navegación (incluso tras varios pasos). */
export function restoreHistoryTo(targetIdx: number, fallbackHash: string) {
  if (typeof history === "undefined") return;
  const cur = currentHistoryIdx() ?? lastKnownIdx;
  const delta = targetIdx - cur;
  if (delta !== 0) {
    lastKnownIdx = targetIdx;
    if (typeof history.go === "function") {
      history.go(delta);
    } else {
      for (let step = 0; step < Math.abs(delta); step++) {
        if (delta > 0) history.forward();
        else history.back();
      }
    }
  } else if (location.hash !== fallbackHash) {
    writeHash(fallbackHash, true);
  }
}
