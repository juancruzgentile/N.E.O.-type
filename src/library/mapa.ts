// Mapa de aprendizaje entre temas de la Biblioteca (dependencias claras y próximos pasos).
// Usado en la portada ("Mapa de temas") y al final de cada clase ("Antes conviene ver" / "Para seguir").
import type { TemaCatalogo } from "./types";

export interface ConexionTema {
  de: string;
  a: string;
  porQue: string;
  opcional?: boolean;
}

export const MAPA_CONEXIONES: readonly ConexionTema[] = [
  { de: "linux", a: "git", porQue: "Git se usa desde la terminal" },
  { de: "linux", a: "docker", porQue: "contenedores, comandos y archivos de configuración" },
  { de: "git", a: "claude", porQue: "los agentes trabajan sobre un repositorio y proponen commits" },
  { de: "git", a: "codex", porQue: "los agentes trabajan sobre un repositorio y proponen commits" },
  { de: "git", a: "opencode", porQue: "los agentes trabajan sobre un repositorio y proponen commits" },
  { de: "git", a: "antigravity", porQue: "los agentes trabajan sobre un repositorio y proponen commits" },
  { de: "git", a: "hermes", porQue: "los agentes trabajan sobre un repositorio y proponen commits" },
  { de: "git", a: "cursor", porQue: "los agentes trabajan sobre un repositorio y proponen commits" },
  { de: "python", a: "fastapi", porQue: "framework web de Python" },
  { de: "python", a: "django", porQue: "framework completo de Python" },
  { de: "javascript", a: "typescript", porQue: "TypeScript es JavaScript con tipos" },
  { de: "javascript", a: "react", porQue: "React arma interfaces con JavaScript" },
  { de: "html", a: "css", porQue: "CSS le da estilo a un HTML" },
  { de: "html", a: "react", porQue: "JSX parte de la estructura HTML" },
  { de: "css", a: "react", porQue: "estilado de componentes" },
  { de: "java", a: "spring", porQue: "framework de Java" },
  { de: "csharp", a: "aspnet", porQue: "framework de C#" },
  { de: "swift", a: "swiftui", porQue: "interfaz declarativa de Swift" },
  { de: "kotlin", a: "compose", porQue: "interfaz declarativa de Kotlin" },
  { de: "php", a: "laravel", porQue: "framework de PHP" },
  { de: "c", a: "cpp", porQue: "C++ nace de C (punteros y memoria)" },
  { de: "web-http", a: "apis", porQue: "las APIs web (REST/JSON) viajan sobre HTTP" },
  { de: "formats", a: "apis", porQue: "JSON y YAML viajan en las APIs web" },
  { de: "apis", a: "fastapi", porQue: "sirve APIs REST en Python" },
  { de: "apis", a: "django", porQue: "sirve vistas y APIs en Python" },
  { de: "apis", a: "spring", porQue: "sirve APIs REST en Java" },
  { de: "apis", a: "aspnet", porQue: "sirve APIs en C#" },
  { de: "apis", a: "laravel", porQue: "sirve rutas y APIs en PHP" },
  { de: "sql", a: "elegir-bd", porQue: "primero el modelo relacional" },
  { de: "sql", a: "postgresql", porQue: "PostgreSQL es SQL con extras" },
  { de: "elegir-bd", a: "postgresql", porQue: "cada base resuelve un caso" },
  { de: "elegir-bd", a: "mongodb", porQue: "cada base resuelve un caso" },
  { de: "elegir-bd", a: "redis", porQue: "cada base resuelve un caso" },
  { de: "elegir-bd", a: "vectoriales", porQue: "cada base resuelve un caso" },
  { de: "asincronia", a: "redis", porQue: "Redis se usa como cola" },
  { de: "seguridad-datos", a: "storage", porQue: "qué proteger antes de cómo guardarlo" },
  { de: "testing", a: "docker", porQue: "se prueba antes de desplegar" },
  { de: "vectoriales", a: "claude", porQue: "útil si armás búsqueda semántica o RAG con IA", opcional: true },
  { de: "vectoriales", a: "codex", porQue: "útil si armás búsqueda semántica o RAG con IA", opcional: true },
  { de: "vectoriales", a: "chatgpt", porQue: "útil si armás búsqueda semántica o RAG con IA", opcional: true },
  { de: "vectoriales", a: "gemini", porQue: "útil si armás búsqueda semántica o RAG con IA", opcional: true },
];

export interface TramoMapa {
  id: string;
  titulo: string;
  subtitulo: string;
  ids: string[];
}

export const MAPA_TRAMOS: readonly TramoMapa[] = [
  {
    id: "base",
    titulo: "1 · Base y terminal",
    subtitulo: "Moverte sin miedo en consola y guardar historial.",
    ids: ["linux", "git", "testing", "docker"],
  },
  {
    id: "lenguajes",
    titulo: "2 · Lenguajes",
    subtitulo: "Elegí tu lenguaje principal o compará ecosistemas.",
    ids: ["python", "javascript", "typescript", "java", "csharp", "go", "rust", "c", "cpp", "swift", "kotlin", "php"],
  },
  {
    id: "web-datos",
    titulo: "3 · Web, APIs y datos",
    subtitulo: "Cómo viaja la información entre navegador, formatos y servidor.",
    ids: ["html", "css", "formats", "web-http", "apis", "sql", "elegir-bd", "postgresql", "mongodb", "redis", "vectoriales", "asincronia", "seguridad-datos", "storage"],
  },
  {
    id: "ia",
    titulo: "4 · IA para programar",
    subtitulo: "Cómo trabajar con agentes, contexto y seguridad.",
    ids: ["claude", "codex", "opencode", "antigravity", "hermes", "gemini", "chatgpt", "cursor"],
  },
  {
    id: "frameworks",
    titulo: "5 · Frameworks desbloqueados",
    subtitulo: "Se habilitan al completar la ruta y proyecto de su lenguaje.",
    ids: ["react", "fastapi", "django", "spring", "aspnet", "swiftui", "compose", "laravel"],
  },
];

export interface EnlaceTema {
  tema: TemaCatalogo;
  porQue: string;
}

/** Devuelve requisitos previos (`antes`), afinidades opcionales (`opcionales`) y siguientes pasos (`despues`) filtrados a los temas visibles. */
export function relacionadosDe(
  topicId: string,
  visibles: readonly TemaCatalogo[],
): { antes: EnlaceTema[]; opcionales: EnlaceTema[]; despues: EnlaceTema[] } {
  const byId = new Map(visibles.map((t) => [t.id, t] as const));
  const antes: EnlaceTema[] = [];
  const opcionales: EnlaceTema[] = [];
  const despues: EnlaceTema[] = [];
  for (const c of MAPA_CONEXIONES) {
    if (c.a === topicId) {
      const tema = byId.get(c.de);
      if (tema) (c.opcional ? opcionales : antes).push({ tema, porQue: c.porQue });
    } else if (c.de === topicId) {
      const tema = byId.get(c.a);
      if (tema) despues.push({ tema, porQue: c.porQue });
    }
  }
  return { antes, opcionales, despues };
}
