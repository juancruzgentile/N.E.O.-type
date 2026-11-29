import type { ConceptId } from "./gen/concepts";
/** Lenguajes de programación (ruta por símbolos). */
export type CodeLangId = "python" | "javascript" | "typescript" | "java" | "csharp" | "go" | "rust" | "c" | "cpp" | "swift" | "kotlin" | "php";
/** Rutas Trainee (progreso por escalones de temas). */
export type TrackId = "sql" | "linux" | "html" | "css" | "formats";
export type LangId = CodeLangId | TrackId;
export type DistroId = "ubuntu" | "debian" | "mint" | "cachyos" | "arch" | "fedora";
export type DbEngineId = "sqlite" | "mysql" | "postgresql" | "mongodb";
export type LayoutId = "it" | "us" | "es" | "latam";
export type ErrorMode = "block" | "advance" | "strict";
export type Mode = "guided" | "free";
export type View = "today" | "languages" | "practice" | "routes" | "stats" | "challenges" | "library" | "interview" | "achievements" | "settings";
export type ThemeId = "cyber" | "neon" | "synthwave" | "matrix" | "tokyo" | "light";
export type DuracionHoy = 10 | 20 | 30;

export interface RegistroHoy {
  minutos: DuracionHoy;
  hechos: string[];
}

/** Cómo escribe el usuario un símbolo en su teclado real (aprendido o calibrado). */
export interface LearnedKey {
  /** tecla física (KeyboardEvent.code) */
  code: string;
  shift: boolean;
  altgr: boolean;
  /** tecla muerta: el símbolo aparece después de apretar Espacio */
  dead?: boolean;
}

export interface Settings {
  layout: LayoutId;
  targetWpm: number;
  minSamples: number;
  minAccuracy: number;
  errorMode: ErrorMode;
  sound: boolean;
  showKeyboard: boolean;
  excludeMissing: boolean;
  dailyGoalMin: number;
  userName: string;
  theme: ThemeId;
  animations: boolean;
  musicVolume: number;
  musicStation: number;
  /** "" iniciales · "preset:<id>" · "img:<dataURL>" */
  avatar: string;
  showSplash: boolean;
  /** ya vio la bienvenida y el recorrido inicial */
  tutorialDone: boolean;
  /** símbolos aprendidos de tu teclado real, por distribución */
  keymap: Partial<Record<LayoutId, Record<string, LearnedKey>>>;
  /** distribución para la práctica libre de la terminal */
  distro: DistroId;
  /** motor para la práctica libre de bases de datos */
  dbEngine: DbEngineId;
  /** atajos de VS Code que se practican: Linux/Windows o Mac */
  vscodeKeys: "pc" | "mac";
  /** grupos del índice de la Biblioteca que cerraste */
  libCerrados: string[];
}

/** Estadística de una tecla (un carácter). */
export interface KeyStat {
  /** muestras de tiempo válidas */
  n: number;
  /** media exponencial del tiempo en ms */
  ema: number;
  hits: number;
  misses: number;
  /** últimos intentos: "1" acierto a la primera, "0" error */
  recent: string;
}

export interface LessonResult {
  ts: number;
  wpm: number;
  acc: number;
  chars: number;
  ms: number;
  score: number;
  kind: "drill" | "code" | "sprint" | "perfect";
}

/** Rendimiento de un escalón de una ruta Trainee (últimas lecciones). */
export interface StepStat {
  /** lecciones completadas en el escalón */
  n: number;
  /** WPM de las últimas lecciones (máx. 5) */
  w: number[];
  /** precisión 0..1 de las últimas lecciones (máx. 5) */
  a: number[];
}

/** Acumulados de todas las lecciones, aunque el historial se recorte. */
export interface Totals {
  n: number;
  ms: number;
  chars: number;
  /** mejor velocidad de una lección */
  best: number;
}

export interface Profile {
  stage: number;
  /** solo rutas Trainee: id de escalón → rendimiento */
  steps: Record<string, StepStat>;
  keys: Record<string, KeyStat>;
  /** últimas lecciones (máx. 500) */
  lessons: LessonResult[];
  totals: Totals;
  score: number;
}

export interface ChallengeRecord {
  wpm: number;
  acc: number;
  ts: number;
}

/** Mejor marca en un proyecto: el menor tiempo. */
export interface ProjectRecord {
  /** tiempo activo en ms (sin pausas) */
  ms: number;
  wpm: number;
  acc: number;
  ts: number;
}

/** Mejor resultado en un ejercicio de atajos. */
export interface ShortcutRecord {
  /** 1 a 3 según las teclas frente al par */
  stars: number;
  /** menor cantidad de teclas */
  keys: number;
  /** mejor tiempo en ms */
  ms: number;
}

/** Entrada de la Biblioteca en repaso espaciado (sistema de cajas). */
export interface ReviewItem {
  /** caja 0..4: cuanto más alta, más tarda en volver */
  box: number;
  /** día desde el que toca repasarla (YYYY-MM-DD) */
  due: string;
  /** veces que se practicó */
  n: number;
  /** veces que volvió a la primera caja por un mal intento */
  lapses: number;
  /** último intento */
  ts: number;
}

/** Una entrevista simulada terminada. */
export interface InterviewRecord {
  ts: number;
  puesto: string;
  lang: string;
  nivel: string;
  minutos: number;
  /** milisegundos que duró */
  ms: number;
  ok: number;
  total: number;
  /** por área: [bien, total] */
  areas: Record<string, [number, number]>;
}

export interface AppState {
  version: 1;
  settings: Settings;
  lang: LangId | null;
  mode: Mode;
  profiles: Record<string, Profile>;
  /** segundos practicados por día (YYYY-MM-DD) */
  days: Record<string, number>;
  challenges: Record<string, ChallengeRecord>;
  /** proyectos terminados: id → mejor marca */
  projects: Record<string, ProjectRecord>;
  /** repaso espaciado: id de entrada de la Biblioteca → estado */
  review: Record<string, ReviewItem>;
  /** ejercicios de memoria resueltos: id → fecha de la primera vez */
  recall: Record<string, number>;
  /** ejercicios de atajos: id → mejor resultado */
  shortcuts: Record<string, ShortcutRecord>;
  /** logros desbloqueados: id → fecha */
  achievements: Record<string, number>;
  /** repaso de las preguntas de entrevista falladas: id de pregunta → estado */
  interviewReview: Record<string, ReviewItem>;
  /** entrevistas simuladas terminadas: i + marca de tiempo → resultado */
  interviews: Record<string, InterviewRecord>;
  /** frameworks ganados: id → fecha. Una vez ganado, no se vuelve a ocultar */
  frameworks: Record<string, number>;
  /** ya se revisó qué frameworks tenía ganados la persona con la regla anterior (se hace una sola vez) */
  frameworksChecked: boolean;
  /** lectura de las clases: id del tema → secciones leídas (1, 2…) y la última en la que estuviste */
  lectura: Record<string, Lectura>;
  /** avance de la sesión diaria "Hoy": YYYY-MM-DD → duración y pasos marcados como hechos */
  hoy: Record<string, RegistroHoy>;
}

export interface Lectura {
  leidas: number[];
  ultima: number;
}

export interface Lesson {
  kind: "drill" | "code";
  title: string;
  tags: string[];
  text: string;
  focus: string | null;
  /** rutas Trainee: escalón al que suma la lección */
  step?: string;
  /** rótulo del tipo de fragmento (FUNCIÓN, CONSULTA, COMANDO…) */
  label?: string;
  /** lenguajes: concepto del fragmento, para no repetirlo en la lección siguiente */
  concept?: ConceptId;
  /** repaso: id de la entrada de la Biblioteca que se practica */
  review?: string;
  /** resaltado del texto cuando no es el del lenguaje actual (repasos) */
  hl?: LangId;
}

/** Una muestra registrada al teclear un carácter. */
export interface Sample {
  char: string;
  ms: number | null;
  error: boolean;
}
