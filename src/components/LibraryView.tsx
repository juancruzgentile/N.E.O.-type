import { useContext, useEffect, useMemo, useRef, useState } from "react";
import type { AppState, LangId } from "../types";
import { Movimiento } from "../anim/Animacion";
import { SOON } from "../library/grupos";
import { seccionValida } from "../library/lectura";
import { relacionadosDe } from "../library/mapa";
import { temasVisibles } from "../library/unlock";
import { cargarTema, temaCargado } from "../library/carga";
import { type Hit, entryId, search } from "../library/search";
import type { Entry, Level, Topic } from "../library/types";
import { ClaseView } from "./ClaseView";
import { IconBook, IconChalk, IconLock, IconSearch } from "./icons";
import { EntryPractice } from "./EntryPractice";
import { EntryCard, LibReferencia } from "./LibReferencia";
import { LibCabecera } from "./LibCabecera";
import { LibIndice, type Selection } from "./LibIndice";
import { LibPortada } from "./LibPortada";
import { tabKeys } from "./tabs";
import { findEntry } from "../review/review";
import { readHash, viewHash, writeHash } from "../route";

interface Props {
  lang: LangId | null;
  state: AppState;
  update: (fn: (s: AppState) => AppState) => void;
  dest?: { id: string; clase?: boolean; seccion?: number } | null;
  onConsumeDest?: () => void;
}

export function LibraryView({ state, update, dest, onConsumeDest }: Props) {
  const anim = useContext(Movimiento);
  // los frameworks solo aparecen (también en la búsqueda) una vez ganados
  const TOPICS = useMemo(() => temasVisibles(state), [state]);
  const totalEntries = TOPICS.reduce((n, t) => n + t.entradas, 0);
  // el tema y la pestaña vienen del hash si es un tema visible (#/biblioteca/git/clase)
  // y la sección de la clase, si viene (#/biblioteca/git/clase/3)
  const fromHash = (): { sel: Selection; clase: boolean; seccion?: number } | null => {
    const { view, rest: [id, tab, n] } = readHash();
    if (view !== "library") return null;
    if (!id) return { sel: { kind: "home" }, clase: false };
    if (id === "proximamente") return { sel: { kind: "soon" }, clase: false };
    const t = TOPICS.find((x) => x.id === id);
    const clase = tab === "clase" && !!t?.clase;
    const maxSec = Math.max(1, t?.secciones ?? 200);
    const num = /^\d{1,3}$/.test(n ?? "") ? Number(n) : undefined;
    const seccion = clase ? seccionValida(num, maxSec) : undefined;
    return t ? { sel: { kind: "topic", id: t.id }, clase, seccion } : null;
  };
  const [sel, setSel] = useState<Selection>(() => fromHash()?.sel ?? { kind: "home" });
  const [claseOpen, setClaseOpen] = useState(() => fromHash()?.clase ?? false);
  const [irA, setIrA] = useState(() => fromHash()?.seccion);
  const [query, setQuery] = useState("");
  const [onlyTopic, setOnlyTopic] = useState(false);
  const [level, setLevel] = useState<Level | "all">("all");
  const [cat, setCat] = useState("");
  const [flash, setFlash] = useState<string | null>(null);
  const [practice, setPractice] = useState<string | null>(null);
  const practicing = practice ? findEntry(practice) : null;
  const inputRef = useRef<HTMLInputElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!dest) return;
    const t = TOPICS.find((x) => x.id === dest.id);
    if (t) {
      setQuery("");
      setLevel("all");
      setCat("");
      setSel({ kind: "topic", id: t.id });
      const openClase = !!dest.clase && !!t.clase;
      setClaseOpen(openClase);
      setIrA(openClase ? seccionValida(dest.seccion, t.secciones ?? 1) : undefined);
    }
    onConsumeDest?.();
  }, [dest, TOPICS, onConsumeDest]);

  // el tema abierto se carga recién ahora; la búsqueda necesita todos los visibles
  const q = query.trim();
  const [, setCargas] = useState(0);
  const [fallo, setFallo] = useState(false);
  const [intento, setIntento] = useState(0);
  const pedidos = q ? TOPICS.map((t) => t.id) : sel.kind === "topic" ? [sel.id] : [];
  const faltan = pedidos.filter((id) => !temaCargado(id));
  useEffect(() => {
    if (!faltan.length) return;
    let vivo = true;
    setFallo(false);
    // shortcut: buscar carga todos los temas visibles; si en la web tarda, pasar a un índice generado aparte
    Promise.all(faltan.map(cargarTema)).then(() => vivo && setCargas((n) => n + 1), () => vivo && setFallo(true));
    return () => { vivo = false; };
  }, [faltan.join(), intento]); // eslint-disable-line react-hooks/exhaustive-deps
  const cargando = faltan.length > 0;
  const estado = cargando && (
    <div className="lib-cargando" role="status">
      {fallo ? <>No se pudo cargar. <button className="btn" onClick={() => setIntento((n) => n + 1)}>Reintentar</button></> : "Cargando…"}
    </div>
  );
  const ficha = sel.kind === "topic" ? TOPICS.find((t) => t.id === sel.id)! : null;
  const topic = ficha ? temaCargado(ficha.id) ?? null : null;
  const hits: Hit[] = useMemo(
    () => (q && !cargando ? search(onlyTopic && topic ? [topic] : TOPICS.map((t) => temaCargado(t.id)!), q) : []),
    [q, onlyTopic, topic, TOPICS, cargando],
  );

  useEffect(() => {
    const h = sel.kind === "home"
      ? viewHash("library")
      : sel.kind === "soon"
        ? viewHash("library", "proximamente")
        : viewHash("library", sel.id, ...(claseOpen ? ["clase"] : []));
    // si ya trae una sección válida (/clase/3) se respeta; si la sección quedó fuera de rango se normaliza
    const maxSec = sel.kind === "topic" ? TOPICS.find((t) => t.id === sel.id)?.secciones ?? 1 : 0;
    const m = sel.kind === "topic" && claseOpen ? new RegExp(`^${h}/(\\d+)$`).exec(location.hash) : null;
    const secValida = !!m && seccionValida(Number(m[1]), maxSec) !== undefined;
    if (!secValida) writeHash(h, !!m);
  }, [sel, claseOpen, TOPICS]);
  useEffect(() => {
    const onHash = () => {
      const h = fromHash();
      if (!h) return;
      setPractice(null);
      setQuery("");
      setLevel("all");
      setCat("");
      setSel(h.sel);
      setClaseOpen(h.clase);
      setIrA(h.seccion);
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  });

  // "/" o Ctrl+K enfocan la búsqueda desde cualquier lugar de la biblioteca
  useEffect(() => {
    if (practice) return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      const typing = ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName);
      if ((e.key === "/" && !typing) || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k")) {
        e.preventDefault();
        inputRef.current?.focus();
        inputRef.current?.select();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [practice]);

  // después de abrir un resultado: desplazarse hasta la entrada y resaltarla
  useEffect(() => {
    if (!flash) return;
    const el = document.getElementById(flash);
    el?.scrollIntoView({ block: "center", behavior: anim ? "smooth" : "auto" });
    const t = setTimeout(() => setFlash(null), 1800);
    return () => clearTimeout(t);
  }, [flash, anim]);

  const openTopic = (id: string, openClase = false, seccion?: number) => {
    contentRef.current?.scrollIntoView({ block: "start", behavior: !openClase && anim ? "smooth" : "auto" });
    setSel({ kind: "topic", id });
    setLevel("all");
    setCat("");
    setClaseOpen(openClase);
    setIrA(openClase ? seccion : undefined);
  };

  const openHit = (h: Hit) => {
    setSel({ kind: "topic", id: h.topic.id });
    setQuery("");
    setLevel("all");
    setCat("");
    setClaseOpen(false);
    setIrA(undefined);
    setFlash(entryId(h.topic, h.entry));
  };

  const forget = (id: string) =>
    update((s) => {
      const review = { ...s.review };
      delete review[id];
      return { ...s, review };
    });
  const card = (t: Topic, e: Entry, extra: { showTopic?: boolean; onOpenTopic?: () => void; flash?: boolean; compacta?: boolean } = {}) => {
    const id = entryId(t, e);
    return <EntryCard key={id} topic={t} entry={e} {...extra} rv={state.review[id]} onPractice={() => setPractice(id)} onForget={() => forget(id)} />;
  };
  const inReview = topic ? topic.entries.filter((e) => state.review[entryId(topic, e)]).length : 0;

  return (
    <div className="frame view library">
      <h2>Biblioteca</h2>
      <div className="sub">
        Referencia rápida para programar: qué es cada lenguaje, cómo se trabaja con él y los comandos básicos, intermedios y
        avanzados con ejemplos. {totalEntries} entradas en {TOPICS.length} temas. Con <b>Practicar este ejemplo</b> lo escribís
        y queda en tu repaso: vuelve cada tanto en tus lecciones, más espaciado a medida que lo dominás.
      </div>

      <div className="lib-search" data-tour="lib-search" role="search">
        <IconSearch size={22} />
        <input
          ref={inputRef}
          type="search"
          value={query}
          placeholder="Buscar comando, función o concepto…"
          aria-label="Buscar en la biblioteca"
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape") setQuery("");
            if (e.key === "Enter" && hits[0]) openHit(hits[0]);
          }}
        />
        <kbd title="Atajo para buscar">/</kbd>
        {ficha && (
          <label className="lib-scope">
            <input type="checkbox" checked={onlyTopic} onChange={(e) => setOnlyTopic(e.target.checked)} /> Solo {ficha.name}
          </label>
        )}
      </div>

      <div className="lib-layout">
        <LibIndice
          topics={TOPICS}
          sel={sel}
          searching={!!q}
          cerrados={state.settings.libCerrados}
          onToggle={(g) => update((s) => {
            const c = s.settings.libCerrados;
            return { ...s, settings: { ...s.settings, libCerrados: c.includes(g) ? c.filter((x) => x !== g) : [...c, g] } };
          })}
          onHome={() => {
            setQuery("");
            setSel({ kind: "home" });
            setClaseOpen(false);
            setIrA(undefined);
          }}
          onTopic={(id) => {
            setQuery("");
            openTopic(id);
          }}
          onSoon={() => {
            setQuery("");
            setSel({ kind: "soon" });
          }}
        />

        <div className="lib-content" data-tour="lib-content" ref={contentRef}>
          {q && cargando ? estado : q ? (
            <>
              <div className="section">
                {hits.length ? `${hits.length}${hits.length === 80 ? "+" : ""} resultados para "${q}"` : `Sin resultados para "${q}"`}
              </div>
              {!hits.length && <p className="lib-empty">Probá con otra palabra, un sinónimo o sin el nombre del lenguaje.</p>}
              <div className="lib-entries">
                {hits.map((h) => card(h.topic, h.entry, { showTopic: true, onOpenTopic: () => openHit(h) }))}
              </div>
            </>
          ) : sel.kind === "home" ? (
            <LibPortada topics={TOPICS} lectura={state.lectura} onOpenTopic={(id, cl, sec) => openTopic(id, !!cl, sec)} />
          ) : sel.kind === "soon" ? (
            <>
              <div className="lib-head">
                <span className="lib-badge" aria-hidden="true">IA</span>
                <div>
                  <h3>Inteligencia artificial para programar</h3>
                  <p>Estas secciones están en preparación y se van a sumar en próximas versiones.</p>
                </div>
              </div>
              <div className="lib-soon">
                {SOON.map((s) => (
                  <div key={s.id} className="lib-soon-card" aria-disabled="true">
                    <div className="lib-soon-top">
                      <h4>{s.name}</h4>
                      <span className="soon-tag"><IconLock size={14} /> PRÓXIMAMENTE</span>
                    </div>
                    <p>{s.desc}</p>
                  </div>
                ))}
              </div>
            </>
          ) : ficha && !topic ? estado : topic ? (
            <>
              <LibCabecera topic={topic} />

              {topic.clase && (
                <div className="seg lib-clase-toggle" role="tablist" aria-label="Vista" onKeyDown={tabKeys}>
                  <button role="tab" id="lib-tab-ref" aria-controls="lib-vista" aria-selected={!claseOpen} tabIndex={claseOpen ? -1 : 0} className={!claseOpen ? "on" : ""} onClick={() => { setClaseOpen(false); setIrA(undefined); }}>
                    <IconBook size={16} /> Referencia
                  </button>
                  <button role="tab" id="lib-tab-clase" aria-controls="lib-vista" aria-selected={claseOpen} tabIndex={claseOpen ? 0 : -1} className={claseOpen ? "on" : ""} onClick={() => { setClaseOpen(true); setIrA(undefined); }}>
                    <IconChalk size={16} /> {topic.clase.tab ?? "Clase"}
                  </button>
                </div>
              )}

              <div {...(topic.clase && { id: "lib-vista", role: "tabpanel", "aria-labelledby": claseOpen ? "lib-tab-clase" : "lib-tab-ref" })}>
              {topic.clase && claseOpen ? (
                <ClaseView
                  key={topic.id}
                  clase={topic.clase}
                  hl={topic.hl}
                  color={topic.color}
                  base={viewHash("library", topic.id, "clase")}
                  irA={irA}
                  lectura={state.lectura[topic.id]}
                  onLectura={(cambio) => update((s) => {
                    const antes = s.lectura[topic.id] ?? { leidas: [], ultima: 1 };
                    const l = cambio(antes);
                    return JSON.stringify(l) === JSON.stringify(antes) ? s : { ...s, lectura: { ...s.lectura, [topic.id]: l } };
                  })}
                  relacionados={relacionadosDe(topic.id, TOPICS)}
                  onOpenTopic={(id, cl) => openTopic(id, cl)}
                />
              ) : (
                <LibReferencia topic={topic} level={level} onLevel={setLevel} cat={cat} onCat={setCat} inReview={inReview} card={(e) => card(topic, e, { flash: flash === entryId(topic, e), compacta: true })} />
              )}
              </div>
            </>
          ) : null}
        </div>
      </div>
      {practicing && (
        <EntryPractice
          key={practice}
          topic={practicing.topic}
          entry={practicing.entry}
          state={state}
          update={update}
          onClose={() => setPractice(null)}
        />
      )}
    </div>
  );
}
