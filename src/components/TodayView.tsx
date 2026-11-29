import { useEffect, useRef, useState } from "react";
import { LANGS } from "../data/curriculum";
import { planDeHoy, type PasoHoy } from "../engine/hoy";
import { copiarTexto, resumenHoy } from "../engine/resumen";
import { streakDays, today, trimHoy } from "../store";
import type { AppState, DuracionHoy } from "../types";

interface Props {
  state: AppState;
  update: (fn: (s: AppState) => AppState) => void;
  onStartStep: (paso: PasoHoy) => void;
}

const DURACIONES: DuracionHoy[] = [10, 20, 30];

/** Sesión guiada del día: organiza calentamiento, repaso, clase y memoria con lo que ya existe. */
export function TodayView({ state, update, onStartStep }: Props) {
  const dia = today();
  const plan = planDeHoy(state, dia);
  const minsHoy = Math.floor((state.days[dia] ?? 0) / 60);
  const racha = streakDays(state.days);
  const nombre = state.settings.userName.trim();
  const [copyMsg, setCopyMsg] = useState("");
  const copyTimer = useRef<number | null>(null);
  useEffect(() => () => { if (copyTimer.current) clearTimeout(copyTimer.current); }, []);

  const onCopySummary = async () => {
    const texto = resumenHoy({
      dia,
      hechos: plan.hechos,
      total: plan.total,
      minsHoy,
      dailyGoalMin: state.settings.dailyGoalMin,
      racha,
      langName: state.lang ? LANGS[state.lang].name : null,
    });
    const ok = await copiarTexto(texto);
    setCopyMsg(ok ? "✓ Resumen copiado" : "No se pudo copiar");
    if (copyTimer.current) clearTimeout(copyTimer.current);
    copyTimer.current = window.setTimeout(() => setCopyMsg(""), 3000);
  };

  const setDuracion = (min: DuracionHoy) =>
    update((s) => {
      const cur = s.hoy[dia] ?? { minutos: 20, hechos: [] };
      return { ...s, hoy: trimHoy({ ...s.hoy, [dia]: { ...cur, minutos: min } }) };
    });

  const togglePaso = (id: string) =>
    update((s) => {
      const cur = s.hoy[dia] ?? { minutos: plan.minutos, hechos: [] };
      const tiene = cur.hechos.includes(id);
      const hechos = tiene ? cur.hechos.filter((x) => x !== id) : [...cur.hechos, id];
      return { ...s, hoy: trimHoy({ ...s.hoy, [dia]: { ...cur, hechos } }) };
    });

  return (
    <div className="frame view today">
      <div className="hoy-head">
        <div>
          <div className="kicker">SESIÓN DIARIA · {dia}</div>
          <h2>{nombre ? `Hoy, ${nombre}` : "Sesión de hoy"}</h2>
          <p className="sub">
            Cuatro pasos encadenados para avanzar sin perder tiempo decidiendo qué hacer: <b>Tipear → Repasar → Entender → Resolver</b>.
          </p>
        </div>
        <div className="hoy-duracion" data-tour="hoy-duracion" role="group" aria-label="Duración de la sesión">
          <span className="hoy-dur-label">Tiempo disponible</span>
          <div className="seg">
            {DURACIONES.map((d) => (
              <button key={d} type="button" className={plan.minutos === d ? "on" : ""} aria-pressed={plan.minutos === d} onClick={() => setDuracion(d)}>
                {d} min
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="hoy-resumen" data-tour="hoy-resumen">
        <div className="hoy-kpi">
          <span>Pasos listos</span>
          <strong>{plan.hechos} / {plan.total}</strong>
        </div>
        <div className="hoy-kpi">
          <span>Práctica de hoy</span>
          <strong>{minsHoy} / {state.settings.dailyGoalMin} min</strong>
        </div>
        <div className="hoy-kpi">
          <span>Racha</span>
          <strong>{racha} {racha === 1 ? "día" : "días"}</strong>
        </div>
      </div>

      <div className="hoy-share">
        <button type="button" className="btn small" onClick={() => void onCopySummary()} title="Copia tu avance de hoy en texto plano sin usar red">
          Copiar resumen
        </button>
        {copyMsg && <span className="hoy-copy-msg" role="status" aria-live="polite">{copyMsg}</span>}
      </div>

      {plan.hechos === plan.total && (
        <div className="hoy-completo" role="status">
          <strong>¡Sesión diaria completa!</strong> Ya cubriste los 4 bloques de hoy. Podés repetir cualquier paso o explorar un proyecto nuevo.
        </div>
      )}

      <ol className="hoy-lista" data-tour="hoy-lista">
        {plan.pasos.map((paso) => (
          <li key={paso.id} className={`hoy-card ${paso.hecho ? "hecho" : ""}`}>
            <div className="hoy-card-top">
              <span className="hoy-num">{String(paso.orden).padStart(2, "0")}</span>
              <span className="hoy-cat">{paso.categoria}</span>
              <span className="hoy-min">~{paso.minutos} min</span>
            </div>
            <h3>{paso.titulo}</h3>
            <p>{paso.detalle}</p>
            <div className="hoy-card-actions">
              <button type="button" className="btn small primary" onClick={() => onStartStep(paso)}>
                {paso.accionLabel}
              </button>
              <button
                type="button"
                className={`btn small ${paso.hecho ? "on" : ""}`}
                aria-pressed={paso.hecho}
                onClick={() => togglePaso(paso.id)}
              >
                {paso.hecho ? "✓ Hecho" : "Marcar hecho"}
              </button>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
