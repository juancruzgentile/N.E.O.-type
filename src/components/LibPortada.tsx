import type { CSSProperties } from "react";
import { MAPA_TRAMOS, relacionadosDe } from "../library/mapa";
import type { TemaCatalogo } from "../library/types";
import type { Lectura } from "../types";
import { TopicBadge } from "./TopicBadge";

interface Props {
  topics: TemaCatalogo[];
  lectura: Record<string, Lectura>;
  onOpenTopic: (id: string, clase?: boolean) => void;
}

/** Portada de la Biblioteca: retomar clases empezadas y mapa visual de temas conectados. */
export function LibPortada({ topics, lectura, onOpenTopic }: Props) {
  const byId = new Map(topics.map((t) => [t.id, t] as const));

  const retomables = Object.entries(lectura)
    .map(([id, l]) => ({ tema: byId.get(id), lectura: l }))
    .filter((x): x is { tema: TemaCatalogo; lectura: Lectura } => {
      if (!x.tema || !x.tema.clase) return false;
      const total = Math.max(1, x.tema.secciones ?? 1);
      const validas = new Set(x.lectura.leidas.filter((n) => n >= 1 && n <= total));
      return validas.size > 0 && validas.size < total;
    })
    .sort((a, b) => b.lectura.leidas.length - a.lectura.leidas.length)
    .slice(0, 3);

  return (
    <div className="lib-portada">
      <div className="lib-portada-hero">
        <div className="kicker">RUTA DE APRENDIZAJE</div>
        <h3>Portada y mapa de temas</h3>
        <p>
          Elegí un tema para leer su <b>Clase</b> paso a paso o abrir la <b>Referencia rápida</b>. Al practicar un ejemplo vuelve solo a tus lecciones de repaso.
        </p>
      </div>

      {retomables.length > 0 && (
        <section className="lib-retomar" aria-label="Seguir donde quedaste">
          <h4>Seguir donde quedaste</h4>
          <div className="lib-retomar-grid">
            {retomables.map(({ tema, lectura: lect }) => {
              const total = Math.max(1, tema.secciones ?? 1);
              const leidas = new Set(lect.leidas.filter((n) => n >= 1 && n <= total)).size;
              const ult = Math.min(total, Math.max(1, lect.ultima || 1));
              return (
              <button
                key={tema.id}
                type="button"
                className="lib-retomar-card"
                style={{ "--lc": tema.color } as CSSProperties}
                onClick={() => onOpenTopic(tema.id, true)}
              >
                <div className="lib-retomar-top">
                  <TopicBadge topic={tema} size={28} />
                  <strong>{tema.name}</strong>
                  <span className="lib-count">Sección {ult}</span>
                </div>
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
                      const rel = relacionadosDe(t.id, topics);
                      const sig = rel.despues.slice(0, 2).map((x) => x.tema.name).join(" · ");
                      return (
                        <button
                          key={t.id}
                          type="button"
                          className={`lib-mapa-nodo ${lect?.leidas.length ? "iniciado" : ""}`}
                          style={{ "--lc": t.color } as CSSProperties}
                          onClick={() => onOpenTopic(t.id, !!t.clase)}
                        >
                          <div className="lib-mapa-nodo-top">
                            <TopicBadge topic={t} size={24} />
                            <span className="lib-mapa-nodo-nm">{t.name}</span>
                            {lect?.leidas.length ? <span className="lib-mapa-check" title="Clase iniciada">✓</span> : null}
                          </div>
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
