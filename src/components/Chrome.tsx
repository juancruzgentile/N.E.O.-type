import { type ReactNode, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { AppState, LangId, View } from "../types";
import { LANGS, isTrack, stageCount } from "../data/curriculum";
import { progressToNext } from "../engine/stats";
import { getProfile, today } from "../store";
import { PORTFOLIO_URL } from "../engine/resumen";
import {
  IconBook, IconChart, IconChevron, IconClock, IconCross, IconExpand, IconGear, IconHelp, IconHome, IconKeyboard, IconPulse, IconTrophy,
} from "./icons";
import { MusicMini, MusicPlayer } from "./MusicPlayer";
import { Avatar, AvatarPicker } from "./Avatar";
import { LangEmblem } from "./LangEmblem";
import { useModalFocus } from "./useModalFocus";

export function LangBadge({ lang, size = 32 }: { lang: LangId; size?: number }) {
  return <LangEmblem lang={lang} size={size} />;
}

/** Editar nombre e imagen de perfil. */
export function ProfileModal({ state, update, onClose }: { state: AppState; update: SidebarProps["update"]; onClose: () => void }) {
  const [name, setName] = useState(state.settings.userName);
  const [avatar, setAvatar] = useState(state.settings.avatar);
  const boxRef = useRef<HTMLFormElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  useModalFocus(boxRef, nameRef);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose]);
  const save = () => {
    update((s) => ({ ...s, settings: { ...s.settings, userName: name.trim() || s.settings.userName, avatar } }));
    onClose();
  };
  // portal: la barra lateral recorta sus esquinas (clip-path) y cortaría el modal
  return createPortal(
    <div className="modal-back" onClick={onClose}>
      <form
        ref={boxRef}
        className="frame glow modal profile-modal"
        role="dialog"
        aria-modal="true"
        aria-label="Editar perfil"
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => { e.preventDefault(); save(); }}
      >
        <div className="kicker">Tu perfil</div>
        <Avatar value={avatar} name={name} size={110} />
        <label className="pm-label" htmlFor="pm-name">Nombre</label>
        <input ref={nameRef} id="pm-name" className="pm-input" value={name} maxLength={24} onChange={(e) => setName(e.target.value)} />
        <AvatarPicker value={avatar} name={name} onChange={setAvatar} />
        <div className="actions">
          <button className="btn primary" type="submit">Guardar</button>
          <button className="btn" type="button" onClick={onClose}>Cancelar</button>
        </div>
      </form>
    </div>,
    document.body,
  );
}

interface HeaderProps {
  state: AppState;
  saved: boolean;
  onToggleMode: () => void;
  onPickLang: () => void;
  onMenu: () => void;
  onHelp?: () => void;
  challengeLabel: string | null;
}

export function Header({ state, saved, onToggleMode, onPickLang, onMenu, onHelp, challengeLabel }: HeaderProps) {
  const lang = state.lang;
  const stage = lang ? getProfile(state, lang).stage : 0;
  const fullscreen = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void document.documentElement.requestFullscreen?.();
  };
  return (
    <header className="frame header">
      <button className="pill menu-btn" onClick={onMenu} title="Volver al menú principal">
        <IconHome size={22} />
        <span className="menu-label">Menú</span>
      </button>
      <div className="brand">
        <span className="prompt">&gt;_</span>
        <span>
          N.E.O.-<span className="type">TYPE</span>
        </span>
      </div>
      <button className="pill" onClick={onToggleMode} title="Cambiar entre modo guiado y libre" data-tour="mode">
        <IconCross size={22} />
        {challengeLabel ?? (state.mode === "guided" ? "Modo guiado" : "Modo libre")}
      </button>
      <span style={{ color: "var(--dim)" }}><IconChevron /></span>
      <button className="pill" onClick={onPickLang} title="Elegir lenguaje" data-tour="level">
        {lang ? (
          <>
            <LangBadge lang={lang} />
            {LANGS[lang].name} <span style={{ color: "var(--dim)" }}>•</span>{" "}
            <span className="accent">{isTrack(lang) ? "Escalón" : "Nivel"} {String(stage + 1).padStart(2, "0")}</span>
          </>
        ) : (
          "Elegí un lenguaje"
        )}
      </button>
      <span className="spacer" />
      <div className="status" role="status" aria-live="polite" title={saved ? "El progreso se guarda en este navegador" : "No se pudo guardar"}>
        <span className={saved ? "dot" : "dot off"} />
        {saved ? "Progreso guardado" : "Sin guardar"}
      </div>
      <MusicMini />
      {onHelp && (
        <button className="icon-btn" onClick={onHelp} title="Guía de esta pantalla" aria-label="Guía de esta pantalla">
          <IconHelp />
        </button>
      )}
      <button className="icon-btn" onClick={fullscreen} title="Pantalla completa">
        <IconExpand />
      </button>
    </header>
  );
}

interface SidebarProps {
  state: AppState;
  view: View;
  setView: (v: View) => void;
  update: (fn: (s: AppState) => AppState) => void;
}

const NAV: { id: View; guestId?: View; label: string; icon: ReactNode; match: View[] }[] = [
  { id: "today", label: "Hoy", icon: <IconClock size={26} />, match: ["today"] },
  { id: "practice", guestId: "languages", label: "Entrenar", icon: <IconKeyboard size={26} />, match: ["practice", "routes", "languages"] },
  { id: "library", label: "Aprender", icon: <IconBook size={26} />, match: ["library"] },
  { id: "challenges", guestId: "interview", label: "Resolver", icon: <IconTrophy size={26} />, match: ["challenges", "interview"] },
  { id: "stats", guestId: "achievements", label: "Progreso", icon: <IconChart size={26} />, match: ["stats", "achievements"] },
  { id: "settings", label: "Ajustes", icon: <IconGear size={26} />, match: ["settings"] },
];

const SUB_NAVS: { views: View[]; tabs: { id: View; label: string; needsLang?: boolean }[] }[] = [
  {
    views: ["practice", "routes", "languages"],
    tabs: [
      { id: "practice", label: "Práctica", needsLang: true },
      { id: "routes", label: "Rutas", needsLang: true },
      { id: "languages", label: "Lenguajes" },
    ],
  },
  {
    views: ["challenges", "interview"],
    tabs: [
      { id: "challenges", label: "Desafíos y proyectos", needsLang: true },
      { id: "interview", label: "Entrevistas" },
    ],
  },
  {
    views: ["stats", "achievements"],
    tabs: [
      { id: "stats", label: "Estadísticas", needsLang: true },
      { id: "achievements", label: "Logros" },
    ],
  },
];

/** Subnavegación de zona dentro del área principal para acceder a vistas agrupadas sin recargar la barra lateral. */
export function ZoneSubNav({ view, setView, hasLang = true }: { view: View; setView: (v: View) => void; hasLang?: boolean }) {
  const grp = SUB_NAVS.find((s) => s.views.includes(view));
  if (!grp) return null;
  return (
    <nav className="zone-subnav" data-tour="subnav" aria-label="Subsecciones">
      {grp.tabs.map((t) => {
        const disabled = !hasLang && !!t.needsLang;
        return (
          <button
            key={t.id}
            type="button"
            disabled={disabled}
            title={disabled ? "Elegí un lenguaje primero" : undefined}
            className={`zone-subtab ${view === t.id ? "active" : ""}`}
            aria-current={view === t.id ? "page" : undefined}
            onClick={() => setView(t.id)}
          >
            {t.label}
          </button>
        );
      })}
    </nav>
  );
}

/** Navegación compacta para ventanas donde la barra lateral no entra. */
export function MobileNav({ view, setView, hasLang = true }: { view: View; setView: (v: View) => void; hasLang?: boolean }) {
  return (
    <nav className="frame mobile-nav" data-tour="nav" aria-label="Secciones">
      {NAV.map((n) => {
        const active = n.match.includes(view);
        const target = hasLang ? n.id : (n.guestId ?? n.id);
        return (
          <button
            key={n.id}
            className={active ? "active" : ""}
            aria-current={active ? "page" : undefined}
            onClick={() => setView(target)}
          >
            {n.icon}
            <span className="mn-label">{n.label}</span>
          </button>
        );
      })}
    </nav>
  );
}

export function Sidebar({ state, view, setView, update }: SidebarProps) {
  const lang = state.lang;
  const profile = lang ? getProfile(state, lang) : null;
  const prog = lang && profile ? progressToNext(lang, profile, state.settings) : { mastered: 0, total: 0 };
  const maxStage = lang ? stageCount(lang) : 1;
  const pct = prog.total ? (prog.mastered / prog.total) * 100 : 0;
  const mins = Math.floor((state.days[today()] ?? 0) / 60);
  const goal = state.settings.dailyGoalMin;
  const goalPct = Math.min(1, mins / goal);
  const R = 46;
  const C = 2 * Math.PI * R;
  const [editing, setEditing] = useState(false);

  return (
    <aside className="frame sidebar">
      <div className="profile">
        <button className="avatar-btn" onClick={() => setEditing(true)} title="Cambiar nombre o imagen">
          <Avatar value={state.settings.avatar} name={state.settings.userName} online />
          <span className="avatar-edit">EDITAR</span>
        </button>
        <div className="uname">{state.settings.userName || "Programador"}</div>
      </div>
      <div className="lvl">
        <div className="lvl-head">
          {lang && isTrack(lang) ? "Escalón" : "Nivel"} <b>{profile ? String(profile.stage + 1).padStart(2, "0") : "--"}</b>
          <span style={{ color: "var(--muted)", fontSize: 13 }}> / {String(maxStage).padStart(2, "0")}</span>
        </div>
        <div className="progress"><span style={{ width: `${pct}%` }} /></div>
        <div className="lvl-sub">
          {lang ? `${prog.mastered} / ${prog.total} ${isTrack(lang) ? "escalones" : "símbolos"} dominados` : "Elegí un lenguaje para empezar"}
        </div>
      </div>
      <nav className="nav" data-tour="nav" aria-label="Secciones">
        {NAV.map((n) => {
          const active = n.match.includes(view);
          const target = lang ? n.id : (n.guestId ?? n.id);
          return (
            <button key={n.id} className={active ? "active" : ""} aria-current={active ? "page" : undefined} onClick={() => setView(target)}>
              {n.icon}
              {n.label}
              <span className="chev"><IconChevron /></span>
            </button>
          );
        })}
      </nav>
      <div className="goal">
        <h4>Objetivo diario</h4>
        <div className="goal-row">
          <svg width="110" height="110" viewBox="0 0 110 110" aria-hidden="true">
            <circle cx="55" cy="55" r={R} stroke="#0a2133" strokeWidth="8" fill="none" />
            <circle
              cx="55" cy="55" r={R} stroke="var(--green)" strokeWidth="8" fill="none" strokeLinecap="round"
              strokeDasharray={`${C * goalPct} ${C}`} transform="rotate(-90 55 55)"
              style={{ filter: "drop-shadow(0 0 6px var(--green))" }}
            />
            <foreignObject x="35" y="35" width="40" height="40">
              <div style={{ color: "var(--cyan)", display: "grid", placeItems: "center", height: "100%" }}><IconClock size={30} /></div>
            </foreignObject>
          </svg>
          <div>
            <div className="goal-num">{mins} <small>/ {goal} MIN</small></div>
            <div className="goal-txt">{goalPct >= 1 ? "¡Objetivo cumplido!" : mins > 0 ? "Seguí así." : "¡A teclear!"}</div>
          </div>
        </div>
      </div>
      <MusicPlayer update={update} />
      {editing && <ProfileModal state={state} update={update} onClose={() => setEditing(false)} />}
      <div className="version">v{__APP_VERSION__}</div>
    </aside>
  );
}

export function Footer() {
  return (
    <footer className="footer">
      <span className="b">N.E.O.-TYPE</span>
      <span>// MEJOR ESCRITURA. MEJOR CÓDIGO.</span>
      <a className="footer-link" href={PORTFOLIO_URL} target="_blank" rel="noopener noreferrer" title="Portfolio de Juan Cruz Gentile">
        Por Juan Cruz Gentile ↗
      </a>
      <span className="grow" />
      <span className="steps">
        <IconPulse size={20} /> ENFOQUE • PRÁCTICA • PROGRESO • RESULTADOS
      </span>
    </footer>
  );
}
