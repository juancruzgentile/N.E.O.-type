import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { AvisoVersion } from "./components/AvisoVersion";
import type { LangId, View } from "./types";
import { useAppState } from "./store";
import { onReducedMotionChange, reducedMotion, setFxEnabled } from "./fx/fx";
import { ACHIEVEMENTS, newAchievements } from "./engine/achievements";
import { sound } from "./sound";
import { Background } from "./components/Background";
import { type MenuDest, Splash } from "./components/Splash";
import { ConfirmDialog } from "./components/ConfirmDialog";
import { ProjectView } from "./components/ProjectView";
import { RecallView } from "./components/RecallView";
import { ShortcutView } from "./components/ShortcutView";
import { findSet } from "./shortcuts/exercises";
import { findRecall } from "./recall/exercises";
import { PROJECTS } from "./projects/projects";
import { AchBadge } from "./components/AchBadge";
import { Footer, Header, MobileNav, Sidebar, ZoneSubNav } from "./components/Chrome";
import { useMusicInit } from "./components/MusicPlayer";
import { TodayView } from "./components/TodayView";
import { Tutorial, zoneTourSteps } from "./components/Tutorial";
import { type Challenge, PracticeView } from "./components/PracticeView";
import { AchievementsView } from "./components/AchievementsView";
import { ChallengesView } from "./components/ChallengesView";
import { LanguagesView } from "./components/LanguagesView";
import { RoutesView } from "./components/RoutesView";
import { SettingsView } from "./components/SettingsView";
import { StatsView } from "./components/StatsView";
import { LibraryView } from "./components/LibraryView";
import { InterviewView } from "./components/InterviewView";
import { frameworksToGrant } from "./library/unlock";
import { consumeHashNavDetail, ensureHistoryIdx, readHash, restoreHistoryTo, viewHash, writeHash } from "./route";
import { Movimiento } from "./anim/Animacion";

export default function App() {
  const { state, update, saved, exportJson, importJson } = useAppState();
  const [view, setView] = useState<View>(() => readHash().view ?? (state.lang ? "practice" : "languages"));
  const [challenge, setChallenge] = useState<Challenge | null>(null);
  const [toasts, setToasts] = useState<{ id: string; key: number }[]>([]);
  const [splash, setSplash] = useState(() => state.settings.showSplash || !state.settings.userName.trim());
  const [askMenu, setAskMenu] = useState(false);
  // true cuando el menú se abre desde la app (no al arrancar)
  const [fromApp, setFromApp] = useState(false);
  // proyecto abierto y si tiene un intento a medias (para preguntar antes de salir)
  const [sessionBusy, setSessionBusy] = useState(false);
  const syncBusy = useCallback(() => {
    setSessionBusy(projectBusy.current || interviewBusy.current || practiceBusy.current);
  }, []);
  const [projectId, setProjectId] = useState<string | null>(null);
  const projectBusy = useRef(false);
  const onProjectBusy = useCallback((b: boolean) => {
    projectBusy.current = b;
    syncBusy();
  }, [syncBusy]);
  // entrevista simulada en curso
  const interviewBusy = useRef(false);
  const onInterviewBusy = useCallback((b: boolean) => {
    interviewBusy.current = b;
    syncBusy();
  }, [syncBusy]);
  // lección o desafío con pulsaciones activas
  const practiceBusy = useRef(false);
  const onPracticeBusy = useCallback((b: boolean) => {
    practiceBusy.current = b;
    syncBusy();
  }, [syncBusy]);
  // pedidos de arranque directo de repaso desde Hoy (M4)
  const [practiceReviewReq, setPracticeReviewReq] = useState(0);
  const [interviewReviewReq, setInterviewReviewReq] = useState(0);
  // ejercicios de memoria abiertos (n cambia para volver a empezar el mismo nivel)
  const [recallSel, setRecallSel] = useState<{ topic: string; level: number; n: number } | null>(null);
  const [shortcutSel, setShortcutSel] = useState<{ set: string; level: number; n: number } | null>(null);
  const [libDest, setLibDest] = useState<{ id: string; clase?: boolean; seccion?: number } | null>(null);
  const [manualTour, setManualTour] = useState<{ view: View; welcome: boolean } | null>(null);
  const [pendingLeave, setPendingLeave] = useState<{ fn: () => void; originIdx: number | null } | null>(null);
  const [sessionReset, setSessionReset] = useState(0);
  /** Corre `fn` enseguida, o después de confirmar si hay una sesión con avance a medias. */
  const guard = (fn: () => void, originIdx: number | null = null) => {
    if (projectBusy.current || interviewBusy.current || practiceBusy.current) {
      setPendingLeave((prev) => ({ fn, originIdx: prev?.originIdx ?? originIdx }));
    } else {
      fn();
    }
  };
  useEffect(() => {
    ensureHistoryIdx();
  }, []);
  useMusicInit(state);

  const { theme } = state.settings;
  // preferencia efectiva de movimiento: ajuste de la app y del sistema, en un solo lugar
  const systemReduced = useSyncExternalStore(onReducedMotionChange, reducedMotion);
  const animations = state.settings.animations && !systemReduced;

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  useEffect(() => {
    setFxEnabled(animations);
  }, [animations]);

  // logros: se evalúan sobre el estado guardado, así que nunca se duplican
  useEffect(() => {
    const ids = newAchievements(state);
    if (!ids.length) return;
    const now = Date.now();
    update((s) => ({ ...s, achievements: { ...s.achievements, ...Object.fromEntries(ids.map((id) => [id, now])) } }));
    // con datos importados o viejos no hace falta festejar todo de golpe
    const show = ids.slice(0, 3).map((id, i) => ({ id, key: now + i }));
    setToasts((t) => [...t, ...show]);
    if (state.settings.sound) sound.unlock();
    for (const t of show) setTimeout(() => setToasts((x) => x.filter((y) => y.key !== t.key)), 4800);
  }, [state, update]);

  // frameworks ganados: quedan guardados, así que no se vuelven a ocultar. La primera vez también se guardan los que la
  // persona ya tenía con la regla anterior (sin avisos: la sección sigue siendo secreta)
  useEffect(() => {
    const ganar = frameworksToGrant(state);
    if (!ganar.length && state.frameworksChecked) return;
    const now = Date.now();
    update((s) => ({
      ...s,
      frameworksChecked: true,
      frameworks: { ...s.frameworks, ...Object.fromEntries(frameworksToGrant(s).map((fw) => [fw.id, now])) },
    }));
  }, [state, update]);

  const lang = state.lang;
  const needsLang = !lang && view !== "today" && view !== "settings" && view !== "achievements" && view !== "library" && view !== "interview";
  const current: View = needsLang ? "languages" : view;

  const pickLang = (l: LangId) => {
    update((s) => ({ ...s, lang: l }));
    setChallenge(null);
    setProjectId(null);
    setRecallSel(null);
    setShortcutSel(null);
    setLibDest(null);
    setView("practice");
  };

  const goto = (v: View, originIdx: number | null = null) => {
    if (originIdx === null && v === current && !challenge && !projectId && !recallSel && !shortcutSel) return;
    guard(() => {
      setProjectId(null);
      setRecallSel(null);
      setShortcutSel(null);
      setLibDest(null);
      setChallenge(null);
      setView(v);
    }, originIdx);
  };

  // la pantalla queda en la URL (la Biblioteca le agrega su tema); Atrás o un hash nuevo vuelven a pasar por goto
  useEffect(() => {
    // si la pantalla pedida necesita un lenguaje y todavía no hay, la URL pasa a la que se ve
    if (readHash().view !== current) {
      writeHash(viewHash(current), view !== current);
    }
  }, [current, view]);
  useEffect(() => {
    const onHash = () => {
      const { prevIdx, curIdx } = consumeHashNavDetail();
      const v = readHash().view;
      if (pendingLeave && pendingLeave.originIdx !== null && curIdx === pendingLeave.originIdx && v === current) {
        setPendingLeave(null);
      } else if (v && (v !== current || (pendingLeave && pendingLeave.originIdx !== null && curIdx !== pendingLeave.originIdx))) {
        goto(v, prevIdx);
      }
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  });

  const activeChallenge = !needsLang && current === "practice" ? challenge : null;
  const project = !needsLang && current === "challenges" && projectId ? PROJECTS.find((p) => p.id === projectId) ?? null : null;
  const recallTopic = !needsLang && current === "challenges" && recallSel ? findRecall(recallSel.topic) : null;
  const shortcutSet = !needsLang && current === "challenges" && shortcutSel ? findSet(shortcutSel.set) : null;
  const challengeLabel = project
    ? `Proyecto ${String(project.num).padStart(2, "0")}`
    : recallTopic
      ? `Memoria · ${recallTopic.name}`
      : shortcutSet
        ? `Atajos · ${shortcutSet.name}`
    : activeChallenge
      ? activeChallenge.kind === "sprint" ? `Sprint ${activeChallenge.seconds}s` : "Precisión perfecta"
      : null;

  useEffect(() => {
    setManualTour(null);
  }, [current, challengeLabel, sessionBusy]);

  const autoTour = current === "practice" && !!lang && !challenge && !state.settings.tutorialDone;
  const showManualTour = !!manualTour && manualTour.view === current && !challengeLabel && !sessionBusy;
  const manualSteps = showManualTour && current !== "practice" ? zoneTourSteps(current) : undefined;

  if (splash) {
    return (
      <>
        <Background enabled={animations} theme={theme} />
        <Splash
          name={state.settings.userName}
          avatar={state.settings.avatar}
          quick={fromApp}
          onEnter={(name, avatar, dest: MenuDest) => {
            update((s) => ({ ...s, settings: { ...s.settings, userName: name || s.settings.userName, avatar } }));
            if (dest !== "continue") goto(dest);
            setSplash(false);
          }}
        />
      </>
    );
  }

  return (
    <Movimiento.Provider value={animations}>
      <Background enabled={animations} theme={theme} />
      <div className="app app-in">
        <Header
          state={state}
          saved={saved}
          challengeLabel={challengeLabel}
          onToggleMode={() => {
            if (project) {
              guard(() => setProjectId(null));
              return;
            }
            if (recallSel || shortcutSel) {
              setRecallSel(null);
              setShortcutSel(null);
              return;
            }
            if (activeChallenge) {
              guard(() => setChallenge(null));
              return;
            }
            guard(() => {
              update((s) => ({ ...s, mode: s.mode === "guided" ? "free" : "guided" }));
              setView(lang ? "practice" : "languages");
            });
          }}
          onPickLang={() => goto("languages")}
          onMenu={() => setAskMenu(true)}
          onHelp={!challengeLabel && !sessionBusy ? () => setManualTour({ view: current, welcome: false }) : undefined}
        />
        <MobileNav view={current} hasLang={!!lang} setView={goto} />
        <div className="body">
          <main className="main">
            {!project && !recallTopic && !shortcutSet && !activeChallenge && <ZoneSubNav view={current} hasLang={!!lang} setView={goto} />}
            {current === "today" && (
              <TodayView
                state={state}
                update={update}
                onStartStep={(paso) => {
                  if (paso.recall) {
                    const top = findRecall(paso.recall.topic);
                    if (!lang || !top) {
                      goto(lang ? "challenges" : "languages");
                      return;
                    }
                    const lvl = Math.max(0, Math.min(top.levels.length - 1, paso.recall.level));
                    setChallenge(null);
                    setProjectId(null);
                    setShortcutSel(null);
                    setLibDest(null);
                    setRecallSel({ topic: paso.recall.topic, level: lvl, n: 0 });
                    setView("challenges");
                  } else if (paso.view === "library" && paso.topicId) {
                    setLibDest({ id: paso.topicId, clase: !!paso.openClase, seccion: paso.seccion });
                    setView("library");
                  } else if (paso.startReview && paso.view === "practice") {
                    setPracticeReviewReq((n) => n + 1);
                    goto("practice");
                  } else if (paso.startReview && paso.view === "interview") {
                    setInterviewReviewReq((n) => n + 1);
                    goto("interview");
                  } else {
                    goto(paso.view);
                  }
                }}
              />
            )}
            {current === "languages" && <LanguagesView state={state} onPick={pickLang} />}
            {current === "practice" && lang && (
              <PracticeView
                key={`${lang}-${sessionReset}-${challenge ? JSON.stringify(challenge) : ""}`}
                state={state}
                update={update}
                lang={lang}
                challenge={challenge}
                onBusy={onPracticeBusy}
                startReview={practiceReviewReq}
                onConsumeStartReview={() => setPracticeReviewReq(0)}
                onExitChallenge={() =>
                  guard(() => {
                    setChallenge(null);
                    setView("challenges");
                  })
                }
              />
            )}
            {current === "routes" && lang && <RoutesView state={state} lang={lang} />}
            {current === "stats" && lang && <StatsView state={state} lang={lang} />}
            {current === "challenges" && lang && project && (
              <ProjectView
                key={project.id}
                project={project}
                state={state}
                update={update}
                onBusy={onProjectBusy}
                onExit={() => setProjectId(null)}
                onOpen={(id) => setProjectId(id)}
              />
            )}
            {current === "challenges" && lang && !project && recallTopic && recallSel && (
              <RecallView
                key={`${recallSel.topic}-${recallSel.level}-${recallSel.n}`}
                topic={recallTopic}
                level={recallSel.level}
                state={state}
                update={update}
                onExit={() => setRecallSel(null)}
                onOpen={(level) => setRecallSel((r) => ({ topic: r!.topic, level, n: (r?.n ?? 0) + 1 }))}
              />
            )}
            {current === "challenges" && lang && !project && !recallTopic && shortcutSet && shortcutSel && (
              <ShortcutView
                key={`${shortcutSel.set}-${shortcutSel.level}-${shortcutSel.n}`}
                set={shortcutSet}
                level={shortcutSel.level}
                state={state}
                update={update}
                onExit={() => setShortcutSel(null)}
                onOpen={(level) => setShortcutSel((r) => ({ set: r!.set, level, n: (r?.n ?? 0) + 1 }))}
              />
            )}
            {current === "challenges" && lang && !project && !recallTopic && !shortcutSet && (
              <ChallengesView
                state={state}
                lang={lang}
                onStart={(c) => {
                  setChallenge(c);
                  setView("practice");
                }}
                onProject={(id) => {
                  setChallenge(null);
                  setProjectId(id);
                }}
                onRecall={(topic, level) => {
                  setChallenge(null);
                  setRecallSel({ topic, level, n: 0 });
                }}
                onShortcut={(id, level) => {
                  setChallenge(null);
                  setShortcutSel({ set: id, level, n: 0 });
                }}
              />
            )}
            {current === "library" && (
              <LibraryView
                lang={lang}
                state={state}
                update={update}
                dest={libDest}
                onConsumeDest={() => setLibDest(null)}
              />
            )}
            {current === "interview" && (
              <InterviewView
                key={sessionReset}
                state={state}
                update={update}
                onBusy={onInterviewBusy}
                startReview={interviewReviewReq}
                onConsumeStartReview={() => setInterviewReviewReq(0)}
              />
            )}
            {current === "achievements" && <AchievementsView state={state} />}
            {current === "settings" && (
              <SettingsView
                state={state}
                update={update}
                exportJson={exportJson}
                importJson={importJson}
                onTutorial={() => {
                  update((s) => ({ ...s, settings: { ...s.settings, tutorialDone: false } }));
                  setChallenge(null);
                  setView("practice");
                }}
              />
            )}
          </main>
          <Sidebar state={state} view={current} setView={goto} update={update} />
        </div>
        <Footer />
      </div>
      {(autoTour || showManualTour) && (
        <Tutorial
          key={`${current}-${autoTour ? "auto" : manualTour?.welcome ? "w" : "z"}`}
          name={state.settings.userName.trim()}
          lang={lang}
          mode={state.mode}
          animations={animations}
          stepsOverride={manualSteps}
          startAt={autoTour || manualTour?.welcome ? -1 : 0}
          onClose={() => {
            if (autoTour) update((s) => ({ ...s, settings: { ...s.settings, tutorialDone: true } }));
            setManualTour(null);
          }}
        />
      )}
      {askMenu && (
        <ConfirmDialog
          kicker="Menú principal"
          title="¿Volver al menú principal?"
          message={
            interviewBusy.current
              ? "Vas a salir de la entrevista en curso y no se guarda su resultado."
              : projectBusy.current
              ? "Vas a salir del proyecto en curso y ese intento no se guarda. Tus récords quedan guardados."
              : challenge
              ? "Vas a salir del desafío en curso y ese intento no se guarda. El resto de tu progreso queda guardado."
              : "Tu progreso queda guardado. Si estabas en medio de una lección, ese intento se descarta."
          }
          confirmLabel="Sí, volver al menú"
          cancelLabel="Seguir acá"
          onConfirm={() => {
            setAskMenu(false);
            projectBusy.current = false;
            interviewBusy.current = false;
            practiceBusy.current = false;
            setSessionBusy(false);
            setChallenge(null);
            setProjectId(null);
            setRecallSel(null);
            setShortcutSel(null);
            setFromApp(true);
            setSplash(true);
          }}
          onCancel={() => setAskMenu(false)}
        />
      )}
      {pendingLeave && (
        <ConfirmDialog
          kicker={
            interviewBusy.current
              ? "Entrevista en curso"
              : projectBusy.current
                ? "Proyecto en curso"
                : challenge
                  ? "Desafío en curso"
                  : "Lección en curso"
          }
          title={
            interviewBusy.current
              ? "¿Salir de la entrevista?"
              : projectBusy.current
                ? "¿Salir del proyecto?"
                : challenge
                  ? "¿Salir del desafío?"
                  : "¿Salir de la lección?"
          }
          message={
            interviewBusy.current
              ? "Vas a perder el avance y no se guarda el resultado."
              : projectBusy.current
                ? "Vas a perder el avance de este intento. Tus récords anteriores quedan guardados."
                : "Vas a perder las pulsaciones de este intento. El resto de tu progreso queda guardado."
          }
          confirmLabel="Sí, salir"
          cancelLabel={
            interviewBusy.current
              ? "Seguir con la entrevista"
              : projectBusy.current
                ? "Seguir escribiendo"
                : "Seguir practicando"
          }
          onConfirm={() => {
            const { fn } = pendingLeave;
            setPendingLeave(null);
            projectBusy.current = false;
            interviewBusy.current = false;
            practiceBusy.current = false;
            setSessionBusy(false);
            setSessionReset((n) => n + 1);
            fn();
          }}
          onCancel={() => {
            const { originIdx } = pendingLeave;
            setPendingLeave(null);
            if (originIdx !== null) restoreHistoryTo(originIdx, viewHash(current));
          }}
        />
      )}
      {import.meta.env.MODE === "web" && <AvisoVersion />}
      <div className="toasts" aria-live="polite">
        {toasts.map((t) => {
          const a = ACHIEVEMENTS.find((x) => x.id === t.id);
          if (!a) return null;
          return (
            <div key={t.key} className={`toast ${a.tier}`}>
              <AchBadge id={a.id} tier={a.tier} unlocked size={56} />
              <div>
                <div className="toast-kicker">Logro desbloqueado</div>
                <div className="toast-name">{a.name}</div>
                <div className="toast-desc">{a.desc}</div>
              </div>
            </div>
          );
        })}
      </div>
    </Movimiento.Provider>
  );
}
