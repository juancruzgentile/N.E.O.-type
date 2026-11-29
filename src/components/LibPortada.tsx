import type { CSSProperties } from "react";
import { contarLeidas, seccionDeRetoma } from "../library/lectura";
import { MAPA_TRAMOS, relacionadosDe } from "../library/mapa";
import type { TemaCatalogo } from "../library/types";
import type { Lectura } from "../types";
import { TopicBadge } from "./TopicBadge";

interface Props {
  topics: TemaCatalogo[];
  lectura: Record<string, Lectura>;
  onOpenTopic: (id: string, clase?: boolean, seccion?: number) => void;
}

/** Portada de la Biblioteca: retomar clases empezadas y mapa visual de temas conectados. */
export function LibPortada({ topics, lectura, onOpenTopic }: Props) {
  const byId = new Map(topics.map((t) => [t.id, t] as const));

  const retomables = Object.entries(lectura)
    .map(([id, l]) => ({ tema: byId.get(id), lectura: l }))
    .filter((x): x is { tema: TemaCatalogo; lectura: Lectura } => {
      if (!x.tema || !x.tema.clase) return false;
      const total = Math.max(1, x.tema.secciones ?? 1);
      const validas = contarLeidas(x.lectura, total);
      return validas > 0 && validas < total;
    })
    .sort((a, b) => contarLeidas(b.lectura, Math.max(1, b.tema.secciones ?? 1)) - contarLeidas(a.lectura, Math.max(1, a.tema.secciones ?? 1)))
    .slice(0, 3);

  return (
    <div className="lib-portada">
      <div className="lib-portada-hero">
        <div className="kicker">RUTA DE APRENDIZAJE</div>
        <h3>Portada y mapa de temas</h3>
        <p>
          Elegí cualquier tema para empezar por su <b>Clase</b> guiada o saltar directo a la <b>Referencia rápida</b>.
        </p>
        <div className="lib-pilares">
          <div className="lib-pilar">
            <span className="lib-pilar-num">01</span>
            <div>
              <strong>Clase paso a paso</strong>
              <span>Conceptos, ejemplos y diagramas sin apuro.</span>
            </div>
          </div>
          <div className="lib-pilar">
            <span className="lib-pilar-num">02</span>
            <div>
              <strong>Referencia rápida</strong>
              <span>Buscá con <kbd>/</kbd> y filtrá por nivel o categoría.</span>
            </div>
          </div>
          <div className="lib-pilar">
            <span className="lib-pilar-num">03</span>
            <div>
              <strong>Repaso espaciado</strong>
              <span>Lo que practicás acá vuelve solo a tus lecciones.</span>
            </div>
          </div>
        </div>
      </div>

      {retomables.length > 0 && (
        <section className="lib-retomar" aria-label="Seguir donde quedaste">
          <h4>Seguir donde quedaste</h4>
          <div className="lib-retomar-grid">
            {retomables.map(({ tema, lectura: lect }) => {
              const total = Math.max(1, tema.secciones ?? 1);
              const leidas = contarLeidas(lect, total);
              const ult = seccionDeRetoma(lect, total);
              const pct = Math.round((leidas / total) * 100);
              return (
              <button
                key={tema.id}
                type="button"
                className="lib-retomar-card"
                style={{ "--lc": tema.color } as CSSProperties}
                onClick={() => onOpenTopic(tema.id, true, ult)}
              >
                <div className="lib-retomar-top">
                  <TopicBadge topic={tema} size={28} />
                  <strong>{tema.name}</strong>
                  <span className="lib-count">Sección {ult}</span>
                </div>
                <span className="lib-retomar-bar" aria-hidden="true"><i style={{ width: `${pct}%` }} /></span>
                <span className="lib-retomar-meta">{leidas} de {total} secciones leídas · Seguir leyendo →</span>
              </button>
              );
            })}
          </div>
        </section>
      )}

      <section className="lib-mapa" aria-label="Mapa de aprendizaje">
        <div className="lib-mapa-head">
          <h4>Mapa de temas</h4>
          <span className="lib-mapa-sub">Cada nodo abre su tema. Las etiquetas muestran qué conviene ver antes o después.</span>
        </div>

        <div className="lib-mapa-tramos">
          {MAPA_TRAMOS.map((tramo) => {
            const lista = tramo.ids.map((id) => byId.get(id)).filter((t): t is TemaCatalogo => !!t);
            return (
              <div key={tramo.id} className="lib-mapa-tramo">
                <div className="lib-mapa-tramo-head">
                  <strong>{tramo.titulo}</strong>
                  <span>{tramo.subtitulo}</span>
                </div>
                {lista.length ? (
                  <div className="lib-mapa-nodos">
                    {lista.map((t) => {
                      const lect = lectura[t.id];
                      const total = Math.max(1, t.secciones ?? 1);
                      const validas = contarLeidas(lect, total);
                      const iniciado = validas > 0;
                      const completa = !!t.clase && validas >= total;
                      const ult = seccionDeRetoma(lect, total);
                      const rel = relacionadosDe(t.id, topics);
                      const sig = rel.despues.slice(0, 2).map((x) => x.tema.name).join(" · ");
                      return (
                        <button
                          key={t.id}
                          type="button"
                          className={`lib-mapa-nodo ${iniciado ? "iniciado" : ""} ${completa ? "completa" : ""}`}
                          style={{ "--lc": t.color } as CSSProperties}
                          onClick={() => onOpenTopic(t.id, !!t.clase, t.clase ? ult : undefined)}
                        >
                          <div className="lib-mapa-nodo-top">
                            <TopicBadge topic={t} size={24} />
                            <span className="lib-mapa-nodo-nm">{t.name}</span>
                            {iniciado ? <span className="lib-mapa-check" title={completa ? "Clase completa" : "Clase iniciada"}>{completa ? "★" : "✓"}</span> : null}
                          </div>
                          <span className="lib-mapa-meta">
                            {t.clase ? `Clase (${t.secciones ?? 1} sec) · ` : ""}{t.entradas} ej
                          </span>
                          {sig && <span className="lib-mapa-sig">Sigue → {sig}</span>}
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <p className="lib-mapa-locked">Completá la ruta de un lenguaje y uno de sus proyectos para desbloquear su framework acá.</p>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
