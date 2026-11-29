// Validación estricta de todo dato que entra a la app (localStorage o archivo importado).
// Se reconstruye el estado desde cero copiando solo claves conocidas y valores del tipo
// esperado: un archivo manipulado no puede inyectar propiedades, contaminar prototipos
// (__proto__, constructor), meter URLs externas ni valores que rompan la interfaz.

import type {
  AppState, ChallengeRecord, DbEngineId, DistroId, DuracionHoy, ErrorMode, InterviewRecord, KeyStat, LangId, LayoutId, LearnedKey, LessonResult, Mode,
  Profile, ProjectRecord, ReviewItem, Settings, ShortcutRecord, StepStat, ThemeId, Totals,
} from "./types";
import { totalsOf } from "./engine/totals";
import { CHAR_KEY_CODES } from "./data/layouts";
import { NIVELES, PUESTOS } from "./interview/catalogo";
import { GROUPS } from "./library/grupos";

export const MAX_IMPORT_BYTES = 5 * 1024 * 1024;
/** Tamaño real en bytes (UTF-8), igual que File.size. `string.length` cuenta caracteres, no bytes. */
export const byteLength = (s: string) => new TextEncoder().encode(s).length;
export const MAX_AVATAR_CHARS = 400_000;

const LANG_IDS: LangId[] = ["python", "javascript", "typescript", "java", "csharp", "go", "rust", "c", "cpp", "swift", "kotlin", "php", "sql", "linux", "html", "css", "formats"];
const DISTRO_IDS: DistroId[] = ["ubuntu", "debian", "mint", "cachyos", "arch", "fedora"];
const DB_IDS: DbEngineId[] = ["sqlite", "mysql", "postgresql", "mongodb"];
const LAYOUT_IDS: LayoutId[] = ["it", "us", "es", "latam"];
const THEME_IDS: ThemeId[] = ["cyber", "neon", "synthwave", "matrix", "tokyo", "light"];
const ERROR_MODES: ErrorMode[] = ["block", "advance", "strict"];
const MODES: Mode[] = ["guided", "free"];
const KINDS: LessonResult["kind"][] = ["drill", "code", "sprint", "perfect"];

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const has = (o: Record<string, unknown>, k: string) => Object.prototype.hasOwnProperty.call(o, k);
const HOY_PASOS_VALIDOS = new Set(["calentamiento", "repaso", "nuevo", "memoria"]);

/** Valida formato YYYY-MM-DD y existencia real en el calendario gregoriano. */
export function isValidDate(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}
const num = (v: unknown, min: number, max: number, def: number) =>
  typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : def;
const int = (v: unknown, min: number, max: number, def: number) => Math.round(num(v, min, max, def));
const bool = (v: unknown, def: boolean) => (typeof v === "boolean" ? v : def);
const oneOf = <T extends string>(v: unknown, list: readonly T[], def: T): T => (list.includes(v as T) ? (v as T) : def);

/** Texto visible: sin caracteres de control ni direccionales (evita suplantaciones visuales). */
function text(v: unknown, max: number, def: string): string {
  if (typeof v !== "string") return def;
  return v.replace(/[\u0000-\u001f\u007f-\u009f​-‏‪-‮⁦-⁩﻿]/g, "").slice(0, max);
}

/** Avatar: iniciales, un prediseñado o una imagen embebida (nunca una URL externa). */
export function safeAvatar(v: unknown): string {
  if (typeof v !== "string" || v === "") return "";
  if (/^preset:[a-z]{1,20}$/.test(v)) return v;
  if (
    v.length <= MAX_AVATAR_CHARS &&
    /^img:data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(v)
  ) {
    return v;
  }
  return "";
}

/** Recorre solo claves propias que cumplan el patrón; ignora __proto__ y similares. */
function entries(v: unknown, keyRe: RegExp, limit: number): [string, unknown][] {
  if (!isObj(v)) return [];
  const out: [string, unknown][] = [];
  for (const k of Object.keys(v)) {
    if (out.length >= limit) break;
    if (k === "__proto__" || k === "constructor" || k === "prototype") continue;
    if (keyRe.test(k)) out.push([k, v[k]]);
  }
  return out;
}

/** Símbolos aprendidos del teclado real: solo distribuciones, símbolos y teclas físicas conocidas. */
function sanitizeKeymap(v: unknown): Settings["keymap"] {
  const out: Settings["keymap"] = {};
  if (!isObj(v)) return out;
  for (const layout of LAYOUT_IDS) {
    if (!has(v, layout) || !isObj(v[layout])) continue;
    const map: Record<string, LearnedKey> = {};
    for (const [ch, raw] of entries(v[layout], /^[!-@[-`{-~]$/, 100)) {
      if (!isObj(raw) || typeof raw.code !== "string" || !CHAR_KEY_CODES.has(raw.code)) continue;
      map[ch] = { code: raw.code, shift: bool(raw.shift, false), altgr: bool(raw.altgr, false), ...(raw.dead === true ? { dead: true } : {}) };
    }
    if (Object.keys(map).length) out[layout] = map;
  }
  return out;
}

function sanitizeSettings(v: unknown, defaults: Settings): Settings {
  const s = isObj(v) ? v : {};
  return {
    layout: oneOf(s.layout, LAYOUT_IDS, defaults.layout),
    targetWpm: int(s.targetWpm, 15, 90, defaults.targetWpm),
    minSamples: int(s.minSamples, 5, 60, defaults.minSamples),
    minAccuracy: int(s.minAccuracy, 80, 100, defaults.minAccuracy),
    errorMode: oneOf(s.errorMode, ERROR_MODES, defaults.errorMode),
    sound: bool(s.sound, defaults.sound),
    showKeyboard: bool(s.showKeyboard, defaults.showKeyboard),
    excludeMissing: bool(s.excludeMissing, defaults.excludeMissing),
    dailyGoalMin: int(s.dailyGoalMin, 5, 120, defaults.dailyGoalMin),
    userName: text(s.userName, 24, defaults.userName),
    theme: oneOf(s.theme, THEME_IDS, defaults.theme),
    animations: bool(s.animations, defaults.animations),
    musicVolume: num(s.musicVolume, 0, 1, defaults.musicVolume),
    musicStation: int(s.musicStation, 0, 6, defaults.musicStation),
    avatar: has(s, "avatar") ? safeAvatar(s.avatar) : defaults.avatar,
    showSplash: bool(s.showSplash, defaults.showSplash),
    tutorialDone: bool(s.tutorialDone, defaults.tutorialDone),
    keymap: sanitizeKeymap(s.keymap),
    distro: oneOf(s.distro, DISTRO_IDS, defaults.distro),
    dbEngine: oneOf(s.dbEngine, DB_IDS, defaults.dbEngine),
    vscodeKeys: oneOf(s.vscodeKeys, ["pc", "mac"] as const, defaults.vscodeKeys),
    libCerrados: Array.isArray(s.libCerrados) ? [...new Set(s.libCerrados.filter((g): g is string => (GROUPS as readonly unknown[]).includes(g)))] : [],
  };
}

function sanitizeKeyStat(v: unknown): KeyStat | null {
  if (!isObj(v)) return null;
  if (typeof v.n !== "number" || typeof v.ema !== "number") return null;
  const recent = typeof v.recent === "string" && /^[01]{0,50}$/.test(v.recent) ? v.recent : "";
  return {
    n: int(v.n, 0, 1e9, 0),
    ema: num(v.ema, 0, 60_000, 0),
    hits: int(v.hits, 0, 1e9, 0),
    misses: int(v.misses, 0, 1e9, 0),
    recent,
  };
}

/** Lista corta de números finitos dentro de un rango (descarta el resto). */
const nums = (v: unknown, min: number, max: number, keep: number) =>
  Array.isArray(v)
    ? v.filter((x): x is number => typeof x === "number" && Number.isFinite(x)).slice(-keep).map((x) => Math.min(max, Math.max(min, x)))
    : [];

function sanitizeStepStat(v: unknown): StepStat | null {
  if (!isObj(v) || typeof v.n !== "number") return null;
  const w = nums(v.w, 0, 1000, 5);
  const a = nums(v.a, 0, 1, 5);
  const len = Math.min(w.length, a.length);
  return { n: int(v.n, 0, 1e9, 0), w: w.slice(w.length - len), a: a.slice(a.length - len) };
}

function sanitizeLesson(v: unknown): LessonResult | null {
  if (!isObj(v)) return null;
  // una lección sin fecha o velocidad válidas se descarta entera (no se "rellena")
  if (typeof v.ts !== "number" || !Number.isFinite(v.ts) || v.ts <= 0) return null;
  if (typeof v.wpm !== "number" || !Number.isFinite(v.wpm)) return null;
  return {
    ts: num(v.ts, 0, 8.64e15, 0),
    wpm: num(v.wpm, 0, 1000, 0),
    acc: num(v.acc, 0, 1, 0),
    chars: int(v.chars, 0, 1e6, 0),
    ms: num(v.ms, 0, 8.64e7, 0),
    score: int(v.score, 0, 1e9, 0),
    kind: oneOf(v.kind, KINDS, "code"),
  };
}

function sanitizeProfile(v: unknown, maxStage: number): Profile {
  const p = isObj(v) ? v : {};
  const keys: Record<string, KeyStat> = {};
  // claves de estadística: un único carácter imprimible (o salto de línea)
  for (const [k, raw] of entries(p.keys, /^(?:[\x20-\x7e]|\n)$/, 200)) {
    const ks = sanitizeKeyStat(raw);
    if (ks) keys[k] = ks;
  }
  const lessons = Array.isArray(p.lessons)
    ? p.lessons.slice(-500).map(sanitizeLesson).filter((l): l is LessonResult => l !== null)
    : [];
  const steps: Record<string, StepStat> = {};
  for (const [k, raw] of entries(p.steps, /^[a-z0-9-]{1,24}$/, 50)) {
    const st = sanitizeStepStat(raw);
    if (st) steps[k] = st;
  }
  // acumulados: nunca menos que lo que muestra el historial (copias viejas no los tienen)
  const t = isObj(p.totals) ? p.totals : {};
  const fromLessons = totalsOf(lessons);
  const totals: Totals = {
    n: Math.max(int(t.n, 0, 1e9, 0), fromLessons.n),
    ms: Math.max(num(t.ms, 0, 1e13, 0), fromLessons.ms),
    chars: Math.max(int(t.chars, 0, 1e12, 0), fromLessons.chars),
    best: Math.max(num(t.best, 0, 1000, 0), fromLessons.best),
  };
  return {
    stage: int(p.stage, 0, maxStage, 0),
    steps,
    keys,
    lessons,
    totals,
    score: int(p.score, 0, 1e12, 0),
  };
}

/**
 * Reconstruye un AppState válido a partir de cualquier valor.
 * `stagesOf` da la cantidad de etapas de cada lenguaje (para acotar el nivel).
 */
export function sanitizeState(raw: unknown, defaults: AppState, stagesOf: (l: LangId) => number): AppState {
  const r = isObj(raw) ? raw : {};
  const profiles: Record<string, Profile> = {};
  const profileRe = new RegExp(`^(${LANG_IDS.join("|")}):(${LAYOUT_IDS.join("|")})$`);
  for (const [k, v] of entries(r.profiles, profileRe, LANG_IDS.length * LAYOUT_IDS.length)) {
    const lang = k.split(":")[0] as LangId;
    profiles[k] = sanitizeProfile(v, stagesOf(lang) - 1);
  }
  const days: Record<string, number> = {};
  if (isObj(r.days)) {
    const validDays = Object.keys(r.days).filter((k) => k !== "__proto__" && k !== "constructor" && k !== "prototype" && isValidDate(k)).sort().slice(-4000);
    for (const k of validDays) days[k] = num(r.days[k], 0, 86_400, 0);
  }

  const challenges: Record<string, ChallengeRecord> = {};
  const chRe = new RegExp(`^(${LANG_IDS.join("|")}):(sprint30|sprint60|sprint120|perfect)$`);
  for (const [k, v] of entries(r.challenges, chRe, 50)) {
    if (!isObj(v)) continue;
    challenges[k] = { wpm: num(v.wpm, 0, 1000, 0), acc: num(v.acc, 0, 1, 0), ts: num(v.ts, 0, 8.64e15, 0) };
  }
  // proyectos: p01…p99, con un tiempo positivo (un récord de 0 ms sería trampa)
  const projects: Record<string, ProjectRecord> = {};
  for (const [k, v] of entries(r.projects, /^p\d{2}$/, 100)) {
    if (!isObj(v) || typeof v.ms !== "number" || !Number.isFinite(v.ms) || v.ms < 1000) continue;
    projects[k] = { ms: num(v.ms, 1000, 8.64e7, 1000), wpm: num(v.wpm, 0, 1000, 0), acc: num(v.acc, 0, 1, 0), ts: num(v.ts, 0, 8.64e15, 0) };
  }
  // repaso: ids de entradas de la Biblioteca (que ya no existan se ignoran al usarse)
  const review: Record<string, ReviewItem> = {};
  for (const [k, v] of entries(r.review, /^lib-[a-z0-9]+(-[a-z0-9]+){0,30}$/, 3000)) {
    if (!isObj(v) || k.length > 160 || typeof v.due !== "string" || !isValidDate(v.due)) continue;
    review[k] = {
      box: int(v.box, 0, 4, 0),
      due: v.due,
      n: int(v.n, 0, 1_000_000, 0),
      lapses: int(v.lapses, 0, 1_000_000, 0),
      ts: num(v.ts, 0, 8.64e15, 0),
    };
  }
  // ejercicios de memoria: tema-nivel-número (los que ya no existan se ignoran)
  const recall: Record<string, number> = {};
  for (const [k, v] of entries(r.recall, /^[a-z]{1,16}-[1-9]-[1-9]\d?$/, 2000)) recall[k] = num(v, 0, 8.64e15, 0);
  // atajos: vim-1-1, vscode-2-3…; las teclas y el tiempo tienen que ser positivos
  const shortcuts: Record<string, ShortcutRecord> = {};
  for (const [k, v] of entries(r.shortcuts, /^(vim|vscode)-[1-9]-[1-9]\d?$/, 500)) {
    if (!isObj(v) || typeof v.keys !== "number" || !Number.isFinite(v.keys) || v.keys < 1) continue;
    shortcuts[k] = { stars: int(v.stars, 1, 3, 1), keys: int(v.keys, 1, 100_000, 1), ms: num(v.ms, 1, 8.64e7, 1) };
  }
  // repaso de entrevistas: area-número (las preguntas que ya no existan se ignoran al usarse)
  const interviewReview: Record<string, ReviewItem> = {};
  for (const [k, v] of entries(r.interviewReview, /^[a-z]{1,12}-\d{2,3}$/, 1000)) {
    if (!isObj(v) || typeof v.due !== "string" || !isValidDate(v.due)) continue;
    interviewReview[k] = {
      box: int(v.box, 0, 4, 0),
      due: v.due,
      n: int(v.n, 0, 1_000_000, 0),
      lapses: int(v.lapses, 0, 1_000_000, 0),
      ts: num(v.ts, 0, 8.64e15, 0),
    };
  }
  // entrevistas terminadas: puesto, nivel y duración conocidos, y bien <= total (conserva las 60 válidas más recientes)
  const interviews: Record<string, InterviewRecord> = {};
  if (isObj(r.interviews)) {
    const rawIv = r.interviews;
    const validIvKeys = Object.keys(rawIv)
      .filter((k) => {
        if (!/^i\d{10,14}$/.test(k)) return false;
        const v = rawIv[k];
        return isObj(v) && typeof v.total === "number" && Number.isFinite(v.total) && v.total >= 1;
      })
      .sort()
      .slice(-60);
    for (const k of validIvKeys) {
      const v = rawIv[k];
      if (!isObj(v)) continue;
      const total = int(v.total, 1, 100, 1);
      const areas: Record<string, [number, number]> = {};
      for (const [a, x] of entries(v.areas, /^[a-z]{1,12}$/, 30)) {
        if (!Array.isArray(x) || x.length !== 2) continue;
        const t = int(x[1], 1, 100, 1);
        areas[a] = [Math.min(t, int(x[0], 0, 100, 0)), t];
      }
      interviews[k] = {
        ts: num(v.ts, 0, 8.64e15, 0),
        puesto: oneOf(v.puesto, PUESTOS.map((p) => p.id), "general"),
        lang: typeof v.lang === "string" && /^[a-z]{1,12}$/.test(v.lang) ? v.lang : "python",
        nivel: oneOf(v.nivel, NIVELES.map((n) => n.id), "junior"),
        minutos: int(v.minutos, 1, 180, 15),
        ms: num(v.ms, 0, 8.64e7, 0),
        ok: Math.min(total, int(v.ok, 0, 100, 0)),
        total,
        areas,
      };
    }
  }
  // frameworks ganados: solo ids con forma de id (los que ya no existan se ignoran al usarse)
  const frameworks: Record<string, number> = {};
  for (const [k, v] of entries(r.frameworks, /^[a-z0-9]{2,12}$/, 30)) frameworks[k] = num(v, 0, 8.64e15, 0);
  // lectura de las clases: secciones de 1 a 200; si la clase tiene menos, las que sobran no marcan nada
  const lectura: AppState["lectura"] = {};
  for (const [k, v] of entries(r.lectura, /^[a-z0-9]{2,16}$/, 100)) {
    if (!isObj(v)) continue;
    const leidas = Array.isArray(v.leidas) ? [...new Set(v.leidas.filter((x): x is number => Number.isInteger(x) && x >= 1 && x <= 200))].sort((a, b) => a - b) : [];
    lectura[k] = { leidas, ultima: int(v.ultima, 1, 200, 1) };
  }
  const duracionesHoy: readonly DuracionHoy[] = [10, 20, 30];
  const hoy: AppState["hoy"] = {};
  if (isObj(r.hoy)) {
    const rawHoy = r.hoy;
    const validHoyKeys = Object.keys(rawHoy)
      .filter((k) => k !== "__proto__" && k !== "constructor" && k !== "prototype" && isValidDate(k) && isObj(rawHoy[k]))
      .sort()
      .slice(-400);
    for (const k of validHoyKeys) {
      const v = rawHoy[k];
      if (!isObj(v)) continue;
      const minutos = duracionesHoy.includes(v.minutos as DuracionHoy) ? (v.minutos as DuracionHoy) : 20;
      const hechos = Array.isArray(v.hechos)
        ? [...new Set(v.hechos.filter((h): h is string => typeof h === "string" && HOY_PASOS_VALIDOS.has(h)))]
        : [];
      hoy[k] = { minutos, hechos };
    }
  }
  const achievements: Record<string, number> = {};
  for (const [k, v] of entries(r.achievements, /^[a-z0-9]{1,24}$/, 100)) achievements[k] = num(v, 0, 8.64e15, 0);

  return {
    version: 1,
    settings: sanitizeSettings(r.settings, defaults.settings),
    lang: LANG_IDS.includes(r.lang as LangId) ? (r.lang as LangId) : null,
    mode: oneOf(r.mode, MODES, defaults.mode),
    profiles,
    days,
    challenges,
    projects,
    review,
    recall,
    shortcuts,
    achievements,
    interviewReview,
    interviews,
    frameworks,
    frameworksChecked: bool(r.frameworksChecked, false),
    lectura,
    hoy,
  };
}
