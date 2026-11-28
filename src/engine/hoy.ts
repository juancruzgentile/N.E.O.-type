// Plan diario guiado ("Hoy"): combina calentamiento, repaso, clase siguiente y ejercicio de memoria.
import { BANCO } from "../interview/bank/index";
import { repasoPendiente } from "../interview/engine";
import { temaDeEntrada } from "../library/carga";
import { CATALOGO } from "../library/catalogo.gen";
import { temasVisibles } from "../library/unlock";
import { RECALL } from "../recall/exercises";
import { isDue } from "../review/review";
import type { AppState, DuracionHoy, View } from "../types";

export interface PasoHoy {
  id: "calentamiento" | "repaso" | "nuevo" | "memoria";
  orden: number;
  categoria: string;
  titulo: string;
  detalle: string;
  minutos: number;
  accionLabel: string;
  view: View;
  topicId?: string;
  openClase?: boolean;
  startReview?: boolean;
  recall?: { topic: string; level: number };
  hecho: boolean;
}

export interface PlanHoy {
  minutos: DuracionHoy;
  pasos: PasoHoy[];
  hechos: number;
  total: number;
}

const MINUTOS_POR_DURACION: Record<DuracionHoy, [number, number, number, number]> = {
  10: [3, 2, 3, 2],
  20: [5, 5, 6, 4],
  30: [7, 7, 10, 6],
};

function temaSugeridoPara(state: AppState): { id: string; seccion: number; repasoClase?: boolean } {
  const visibles = temasVisibles(state);
  const conClase = visibles.filter((t) => !!t.clase);
  const pendienteDe = (t: (typeof conClase)[number]) => {
    const total = Math.max(1, t.secciones ?? 1);
    const lect = state.lectura[t.id];
    const leidas = new Set((lect?.leidas ?? []).filter((n) => n >= 1 && n <= total));
    if (leidas.size >= total) return null;
    const u = lect?.ultima ?? 1;
    const primeraLibre = Array.from({ length: total }, (_, i) => i + 1).find((n) => !leidas.has(n)) ?? 1;
    const seccion = u >= 1 && u <= total ? u : primeraLibre;
    return { id: t.id, seccion, leidasCount: leidas.size };
  };

  const iniciadas = conClase
    .map(pendienteDe)
    .filter((x): x is NonNullable<typeof x> => !!x && x.leidasCount > 0)
    .sort((a, b) => b.leidasCount - a.leidasCount);
  if (iniciadas.length > 0) return { id: iniciadas[0].id, seccion: iniciadas[0].seccion };

  const porPreferencia = [
    ...(state.lang ? [state.lang] : []),
    "git",
    ...conClase.map((t) => t.id),
  ];
  for (const id of porPreferencia) {
    const t = conClase.find((x) => x.id === id);
    if (!t) continue;
    const p = pendienteDe(t);
    if (p) return { id: p.id, seccion: p.seccion };
  }

  const fallback = conClase.find((t) => t.id === state.lang) ?? conClase.find((t) => t.id === "git") ?? conClase[0] ?? CATALOGO[0];
  return { id: fallback.id, seccion: 1, repasoClase: true };
}

function proximoRecall(state: AppState): { topic: string; name: string; level: number; exPrompt: string } {
  const prefOrder = state.lang ? [state.lang, "git", "linux", "sql"] : ["git", "linux", "sql"];
  const sorted = [...RECALL].sort((a, b) => {
    const ia = prefOrder.indexOf(a.id);
    const ib = prefOrder.indexOf(b.id);
    return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
  });
  for (const t of sorted) {
    for (let li = 0; li < t.levels.length; li++) {
      const pendiente = t.levels[li].exercises.find((e) => !state.recall[e.id]);
      if (pendiente) {
        return { topic: t.id, name: `${t.name} · ${t.levels[li].name}`, level: li, exPrompt: pendiente.prompt };
      }
    }
  }
  const fallback = sorted[0] ?? RECALL[0];
  return { topic: fallback.id, name: `${fallback.name} · ${fallback.levels[0].name}`, level: 0, exPrompt: fallback.levels[0].exercises[0].prompt };
}

/** Calcula de forma pura y determinista los 4 pasos de la sesión diaria para `dia` (`YYYY-MM-DD`). */
export function planDeHoy(state: AppState, dia: string, minutos?: DuracionHoy): PlanHoy {
  const reg = state.hoy[dia];
  const duracion: DuracionHoy = minutos ?? reg?.minutos ?? 20;
  const hechosSet = new Set(reg?.hechos ?? []);
  const mins = MINUTOS_POR_DURACION[duracion];

  const visibles = temasVisibles(state);
  const visibleIds = new Set(visibles.map((t) => t.id));
  const dueLibTopics = Object.entries(state.review)
    .filter(([id, r]) => {
      if (!isDue(r, dia)) return false;
      const tId = temaDeEntrada(id);
      return !!tId && visibleIds.has(tId);
    })
    .map(([id]) => temaDeEntrada(id)!);
  const dueLib = dueLibTopics.length;
  const dueInt = repasoPendiente(state.interviewReview, BANCO, dia).length;
  const lectura = temaSugeridoPara(state);
  const temaLectura = visibles.find((t) => t.id === lectura.id) ?? visibles[0];
  const rec = proximoRecall(state);

  const pasos: PasoHoy[] = [
    state.lang
      ? {
          id: "calentamiento",
          orden: 1,
          categoria: "Tipear",
          titulo: "Calentamiento de teclado y símbolos",
          detalle: `Lección corta en ${state.lang.toUpperCase()} enfocada en tus símbolos más flojos.`,
          minutos: mins[0],
          accionLabel: "Ir a Práctica",
          view: "practice",
          hecho: hechosSet.has("calentamiento"),
        }
      : {
          id: "calentamiento",
          orden: 1,
          categoria: "Tipear",
          titulo: "Elegí tu lenguaje de partida",
          detalle: "Seleccioná el lenguaje o ruta con el que querés entrenar tus dedos.",
          minutos: mins[0],
          accionLabel: "Elegir lenguaje",
          view: "languages",
          hecho: hechosSet.has("calentamiento"),
        },
    dueInt > 0 && dueLib === 0
      ? {
          id: "repaso",
          orden: 2,
          categoria: "Repasar",
          titulo: `Repaso de entrevistas (${dueInt} pendientes)`,
          detalle: "Volvé sobre las preguntas falladas antes de que se enfríen.",
          minutos: mins[1],
          accionLabel: "Repasar entrevistas",
          view: "interview",
          startReview: true,
          hecho: hechosSet.has("repaso"),
        }
      : {
          id: "repaso",
          orden: 2,
          categoria: "Repasar",
          titulo: dueLib > 0 ? `Repaso espaciado (${dueLib} ${dueLib === 1 ? "entrada" : "entradas"} hoy)` : "Explorá un ejemplo para tu repaso",
          detalle: dueLib > 0
            ? state.lang
              ? "Abrís directo un ejemplo pendiente para practicarlo antes de volver al ritmo normal."
              : "Abrí la referencia de tu tema con repaso pendiente y practicá ese comando ahora."
            : "Abrí la referencia rápida de la Biblioteca y practicá un comando para sumarlo al repaso.",
          minutos: mins[1],
          accionLabel: dueLib > 0 ? "Practicar repaso" : "Ir a Biblioteca",
          view: dueLib > 0 && state.lang ? "practice" : "library",
          topicId: dueLib > 0 ? (state.lang ? undefined : dueLibTopics[0]) : (state.lang ?? "git"),
          openClase: false,
          startReview: dueLib > 0 && !!state.lang,
          hecho: hechosSet.has("repaso"),
        },
    {
      id: "nuevo",
      orden: 3,
      categoria: "Entender",
      titulo: `Clase: ${temaLectura.name}`,
      detalle: lectura.repasoClase
        ? "Ya leíste las clases visibles: repasá los conceptos clave o probá sus ejemplos."
        : lectura.seccion > 1
          ? `Retomá donde quedaste (sección ${lectura.seccion}) y probá sus ejemplos.`
          : "Leé los conceptos clave paso a paso y conectalos con ejemplos reales.",
      minutos: mins[2],
      accionLabel: lectura.repasoClase ? "Repasar clase" : lectura.seccion > 1 ? "Seguir leyendo" : "Abrir clase",
      view: "library",
      topicId: temaLectura.id,
      openClase: true,
      hecho: hechosSet.has("nuevo"),
    },
    state.lang
      ? {
          id: "memoria",
          orden: 4,
          categoria: "Resolver",
          titulo: `Memoria activa · ${rec.name}`,
          detalle: rec.exPrompt,
          minutos: mins[3],
          accionLabel: "Resolver ahora",
          view: "challenges",
          recall: { topic: rec.topic, level: rec.level },
          hecho: hechosSet.has("memoria"),
        }
      : {
          id: "memoria",
          orden: 4,
          categoria: "Resolver",
          titulo: "Banco y práctica de entrevistas",
          detalle: "Mientras elegís lenguaje, entrená preguntas conceptuales y de código reales en Entrevistas.",
          minutos: mins[3],
          accionLabel: "Abrir Entrevistas",
          view: "interview",
          hecho: hechosSet.has("memoria"),
        },
  ];

  const hechos = pasos.filter((p) => p.hecho).length;
  return { minutos: duracion, pasos, hechos, total: pasos.length };
}
