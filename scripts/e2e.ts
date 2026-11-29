// Pruebas en un navegador real (Chromium headless) sobre el build NeonType.html, o sobre la web en varios archivos
// (dist-web/) con el argumento "web".
// Uso: npm run build && npm run test:e2e (o npm run test:e2e:web)
// El navegador se instala una vez con: npx playwright-core install --only-shell chromium
import { mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { extname, join, normalize, resolve } from "node:path";
import { tmpdir } from "node:os";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { once } from "node:events";
import { type Browser, type Page, chromium } from "playwright-core";
import { PROJECTS } from "../src/projects/projects";
import { LANGS } from "../src/data/curriculum";
import { TOPICS } from "../src/library/index";
import { PORTFOLIO_URL } from "../src/engine/resumen";
import { entryId } from "../src/library/search";
import { BANCO } from "../src/interview/bank/index";

// Se sirve por http local y no se abre como file://: con file:// Chromium no garantiza que todas las páginas
// del contexto lean el mismo localStorage, y en el CI la recarga o una segunda ventana arrancaban vacías a veces.
const WEB = process.argv.includes("web");
const html = readFileSync(resolve(WEB ? "dist-web/index.html" : "NeonType.html"));
const TIPOS: Record<string, string> = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".woff": "font/woff",
  ".json": "application/json", ".webmanifest": "application/manifest+json", ".svg": "image/svg+xml", ".png": "image/png",
};
// para probar una actualización: el servidor le agrega esto al service worker, como si hubiera un build nuevo
let swNuevo = "";
const server = createServer((req, res) => {
  if (!WEB) return void res.writeHead(200, { "content-type": TIPOS[".html"] }).end(html);
  const ruta = normalize(decodeURIComponent(new URL(req.url ?? "/", "http://x").pathname)).replace(/^(\.\.[/\\])+/, "");
  const f = join(resolve("dist-web"), ruta === "/" ? "index.html" : ruta);
  let cuerpo: Buffer;
  try {
    if (!f.startsWith(resolve("dist-web"))) throw new Error("fuera de dist-web");
    cuerpo = readFileSync(f); // una carpeta o un archivo que no está tiran error
  } catch {
    return void res.writeHead(404).end();
  }
  res.writeHead(200, { "content-type": TIPOS[extname(f)] ?? "application/octet-stream" }).end(ruta === "/sw.js" ? cuerpo + swNuevo : cuerpo);
}).listen(0, "127.0.0.1");
await once(server, "listening");
const APP = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;
const KEY = "neontype:v1";

let failed = 0;
const ok = (cond: boolean, msg: string) => {
  if (!cond) failed++;
  console.log(`${cond ? "✓" : "✗"} ${msg}`);
};

type Seed = { settings?: Record<string, unknown>; [k: string]: unknown };
const seedState = (extra: Seed = {}) => ({
  version: 1,
  lang: "python",
  mode: "guided",
  profiles: {},
  days: {},
  challenges: {},
  achievements: {},
  ...extra,
  settings: { userName: "Test", showSplash: false, tutorialDone: true, animations: false, errorMode: "block", ...extra.settings },
});

/** Abre la app con un estado inicial. Devuelve la página y los errores de consola/página. */
async function open(
  browser: Browser,
  seed = seedState(),
  opts: { reducedMotion?: "reduce" | "no-preference"; viewport?: { width: number; height: number }; clock?: boolean; sw?: boolean } = {},
) {
  const ctx = await browser.newContext({
    // el service worker solo se prende en su prueba: con él, page.route no ve los pedidos que contesta desde la caché
    serviceWorkers: opts.sw ? "allow" : "block",
    reducedMotion: opts.reducedMotion ?? "no-preference",
    acceptDownloads: true,
    ...(opts.viewport ? { viewport: opts.viewport } : {}),
  });
  if (opts.clock) await ctx.clock.install();
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("dialog", (d) => void d.accept());
  await page.addInitScript(([k, v]) => {
    // solo en la primera carga: después la app maneja su propio estado
    if (!sessionStorage.getItem("seeded")) {
      localStorage.setItem(k, v);
      sessionStorage.setItem("seeded", "1");
    }
  }, [KEY, JSON.stringify(seed)] as const);
  await page.goto(APP);
  await page.locator(".code-box").waitFor();
  return { page, errors, ctx };
}

const state = (page: Page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? "{}"), KEY);
const lessonText = (page: Page) => page.locator(".code-box").getAttribute("data-text").then((t) => t ?? "");
const typedCount = (page: Page) => page.locator(".code-box .ch.typed").count();
const focusPractice = async (page: Page) => {
  await page.locator(".code-box").click();
  await page.waitForFunction(() => document.activeElement?.classList.contains("ta-hidden"));
};

/** Teclea el texto como lo haría una persona (las sangrías se saltan solas). `lastWrong` falla la última tecla. */
async function typeLesson(page: Page, text: string, lastWrong = false) {
  let lineStart = true;
  let last = text.length - 1;
  while (last > 0 && text[last] === " ") last--;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === "\n") {
      await page.keyboard.press("Enter");
      lineStart = true;
      continue;
    }
    if (lineStart && ch === " ") continue;
    lineStart = false;
    const out = lastWrong && i === last ? (ch === "#" ? "@" : "#") : ch;
    await page.keyboard.insertText(out);
  }
}

// CHROMIUM_PATH permite usar un Chromium ya instalado si no coincide con la versión de Playwright
const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
try {
  // 0. presupuesto: que la app no crezca ni se ponga lenta sin que nos demos cuenta
  {
    const MAX_MB = 3;
    const mb = html.length / 2 ** 20;
    if (!WEB) ok(mb <= MAX_MB, `NeonType.html pesa ${mb.toFixed(2)} MB (límite ${MAX_MB} MB)`);
    // arranque con la CPU frenada 4×, como un celular modesto; el mejor de tres para no depender de un pico del CI
    const MAX_MS = 2500;
    const tiempos: number[] = [];
    for (let i = 0; i < 3; i++) {
      const ctx = await browser.newContext();
      const page = await ctx.newPage();
      await (await ctx.newCDPSession(page)).send("Emulation.setCPUThrottlingRate", { rate: 4 });
      await page.addInitScript(([k, v]) => localStorage.setItem(k, v), [KEY, JSON.stringify(seedState())] as const);
      const t0 = Date.now();
      await page.goto(APP);
      await page.locator(".code-box").waitFor();
      tiempos.push(Date.now() - t0);
      await ctx.close();
    }
    const ms = Math.min(...tiempos);
    ok(ms <= MAX_MS, `${WEB ? "la web" : "la app"} arranca en ${ms} ms con la CPU frenada 4× (límite ${MAX_MS} ms; medidas: ${tiempos.join(", ")})`);
    if (WEB) {
      // lo que baja la web para mostrar la primera lección: HTML, JS, CSS y las fuentes que usa
      const MAX_INICIAL_KB = 1400;
      const ctx = await browser.newContext({ serviceWorkers: "block" });
      const page = await ctx.newPage();
      await page.addInitScript(([k, v]) => localStorage.setItem(k, v), [KEY, JSON.stringify(seedState())] as const);
      await page.goto(APP);
      await page.locator(".code-box").waitFor();
      await page.evaluate(() => document.fonts.ready);
      const kb = await page.evaluate(() =>
        [performance.getEntriesByType("navigation")[0], ...performance.getEntriesByType("resource")]
          .reduce((n, e) => n + (e as PerformanceResourceTiming).encodedBodySize, 0) / 1024);
      ok(kb <= MAX_INICIAL_KB, `la web baja ${kb.toFixed(0)} KB para arrancar (límite ${MAX_INICIAL_KB} KB)`);
      await ctx.close();
      // cada tema de la Biblioteca es un pedazo aparte: ninguno puede crecer sin que se note
      const MAX_TEMA_KB = 100;
      const pedazos = readdirSync("dist-web/assets").filter((f) => f.endsWith(".js") && !/^index-/.test(f))
        .map((f) => ({ f, kb: statSync(join("dist-web/assets", f)).size / 1024 })).sort((x, y) => y.kb - x.kb);
      ok(pedazos.length > 30 && pedazos[0].kb <= MAX_TEMA_KB, `el tema más pesado de la web es ${pedazos[0]?.f} con ${pedazos[0]?.kb.toFixed(0)} KB (límite ${MAX_TEMA_KB} KB)`);
    }
  }

  // 1. carga y lección completa
  {
    const { page, errors, ctx } = await open(browser);
    ok(errors.length === 0, `la app carga sin errores de consola ni de CSP${errors.length ? ": " + errors[0] : ""}`);
    await focusPractice(page);
    const text = await lessonText(page);
    await typeLesson(page, text);
    await page.locator(".panel-foot .last").waitFor({ timeout: 5000 });
    const st = await state(page);
    ok(st.profiles["python:it"]?.lessons?.length === 1, "completar una lección la guarda en el progreso");
    ok((await lessonText(page)) !== "" && (await typedCount(page)) === 0, "después se carga una lección nueva");
    await ctx.close();
  }

  // 1b. un progreso guardado de la versión 1 sobrevive a abrir la app y a guardar encima
  {
    const fijo = JSON.parse(readFileSync(resolve("scripts/fixtures/progreso-v1.json"), "utf8")) as Record<string, unknown> & ReturnType<typeof seedState>;
    const { page, errors, ctx } = await open(browser, fijo);
    await focusPractice(page);
    await typeLesson(page, await lessonText(page));
    await page.locator(".panel-foot .last").waitFor({ timeout: 5000 });
    const st = await state(page);
    ok(st.profiles["python:it"]?.lessons?.length === 3, "progreso v1: la lección nueva se suma a las guardadas");
    for (const k of ["challenges", "projects", "review", "recall", "shortcuts", "interviewReview", "interviews", "lectura"])
      ok(JSON.stringify(st[k]) === JSON.stringify(fijo[k]), `progreso v1: "${k}" sigue igual después de guardar`);
    ok(errors.length === 0, `progreso v1: abre sin errores${errors.length ? ": " + errors[0] : ""}`);
    await ctx.close();
  }

  // 2. pegar no cuenta como tecleo; Tab libera el foco
  {
    const { page, ctx } = await open(browser);
    await ctx.grantPermissions(["clipboard-read", "clipboard-write"]).catch(() => {});
    await focusPractice(page);
    const text = await lessonText(page);
    const firstLine = text.split("\n")[0].trimStart();
    // registra el texto de cada pegado que llega al área de escritura, para no confundir
    // "bloqueado" con "nunca llegó" ni con "llegó otra cosa"
    await page.evaluate(() => {
      const w = window as unknown as { pasted: string[] };
      w.pasted = [];
      const ta = document.querySelector<HTMLTextAreaElement>(".ta-hidden")!;
      ta.addEventListener("paste", (e) => w.pasted.push(e.clipboardData?.getData("text/plain") ?? ""), true);
      ta.addEventListener("input", (e) => {
        if ((e as InputEvent).inputType === "insertFromPaste") w.pasted.push((e as InputEvent).data ?? "");
      }, true);
    });
    const pastedTexts = () => page.evaluate(() => (window as unknown as { pasted: string[] }).pasted);
    // caso real: solo cuenta si el portapapeles quedó con el texto del ejercicio
    const wrote = await page.evaluate((t) => navigator.clipboard.writeText(t).then(() => true, () => false), firstLine);
    let real = false;
    if (wrote) {
      await page.keyboard.press("Control+V");
      await page.waitForTimeout(50);
      real = (await pastedTexts()).includes(firstLine);
    }
    // respaldo, informado aparte: el evento que genera el navegador al pegar, con el texto exacto
    if (!real) {
      await page.evaluate((t) => {
        const ta = document.querySelector<HTMLTextAreaElement>(".ta-hidden")!;
        ta.value = t;
        ta.dispatchEvent(new InputEvent("input", { inputType: "insertFromPaste", data: t, bubbles: true }));
      }, firstLine);
    }
    await page.waitForTimeout(150);
    const how = real ? "Ctrl+V real" : `evento simulado; ${wrote ? "Ctrl+V no entregó el texto" : "no se pudo preparar el portapapeles"}`;
    ok((await pastedTexts()).includes(firstLine), `el texto del ejercicio llega al área de escritura (${how})`);
    ok((await typedCount(page)) === 0, "y aun así no avanza la lección");
    await page.keyboard.insertText(firstLine[0]);
    ok((await typedCount(page)) === 1, "teclear sí avanza");
    await page.keyboard.press("Tab");
    const forward = await page.evaluate(() => !document.activeElement?.classList.contains("ta-hidden") && document.activeElement !== document.body);
    ok(forward, "Tab saca el foco del área de práctica hacia otro control");
    await focusPractice(page);
    await page.keyboard.press("Shift+Tab");
    const back = await page.evaluate(() => !document.activeElement?.classList.contains("ta-hidden"));
    ok(back, "Shift+Tab también saca el foco");
    await ctx.close();
  }

  // 3. desafío de precisión perfecta: un error en el último carácter no da récord
  {
    const { page, ctx } = await open(browser, seedState({ settings: { errorMode: "advance" } }));
    await page.locator(".nav").getByRole("button", { name: "Resolver" }).click();
    await page.locator(".challenge", { hasText: "Precisión perfecta" }).getByRole("button", { name: "Empezar" }).click();
    await focusPractice(page);
    const text = await lessonText(page);
    await typeLesson(page, text, true);
    await page.waitForTimeout(200);
    let st = await state(page);
    ok(!st.challenges["python:perfect"] && (await page.locator(".modal", { hasText: "DESAFÍO" }).count()) === 0 &&
      (await page.locator(".modal", { hasText: "RÉCORD" }).count()) === 0, "error en el último carácter: sin récord y vuelve a empezar");
    ok((await page.locator(".timer", { hasText: "Fallos: 1" }).count()) === 1, "el fallo queda contado");
    await typeLesson(page, text);
    await page.locator(".modal", { hasText: "RÉCORD" }).waitFor({ timeout: 5000 });
    st = await state(page);
    ok(st.challenges["python:perfect"]?.acc === 1, "sin errores: se guarda el récord");
    await ctx.close();
  }

  // 4. movimiento reducido del sistema: modo calmo, sin fondo y logros visibles
  {
    const { page, ctx } = await open(browser, seedState({ settings: { animations: true } }), { reducedMotion: "reduce" });
    ok(await page.evaluate(() => document.documentElement.classList.contains("calm")), "la preferencia del sistema activa el modo calmo");
    ok(await page.locator(".bg-canvas").evaluate((c) => getComputedStyle(c).display === "none"), "el fondo animado no se muestra");
    await focusPractice(page);
    await typeLesson(page, await lessonText(page));
    const toast = page.locator(".toast").first();
    await toast.waitFor({ timeout: 5000 });
    await page.waitForTimeout(1000);
    const vis = await toast.evaluate((el) => {
      const r = el.getBoundingClientRect();
      return { op: Number(getComputedStyle(el).opacity), inside: r.right <= innerWidth + 1 && r.left >= 0 && r.width > 0 };
    });
    ok(vis.op === 1 && vis.inside, "el aviso de logro se ve completo y quieto");
    await page.waitForTimeout(4500);
    ok((await page.locator(".toast").count()) === 0, "el aviso se retira solo a los ~4,8 s");
    await ctx.close();
  }

  // 5. exportar, importar y sincronizar la música
  {
    const { page, ctx } = await open(browser);
    await page.getByRole("button", { name: "Ajustes" }).click();
    const dl = page.waitForEvent("download");
    await page.getByRole("button", { name: "Exportar progreso" }).click();
    const file = await (await dl).path();
    const json = readFileSync(file!, "utf8");
    ok(!json.includes("\n") && JSON.parse(json).version === 1, "exportar descarga JSON compacto y válido");
    const backup = JSON.parse(json);
    backup.settings.musicVolume = 0.25;
    backup.settings.musicStation = 2;
    backup.settings.userName = "Importado";
    const dir = mkdtempSync(join(tmpdir(), "neontype-e2e-"));
    const path = join(dir, "neontype-e2e.json");
    try {
      writeFileSync(path, JSON.stringify(backup));
      await page.locator('input[type="file"][accept="application/json"]').setInputFiles(path);
      await page.getByText("Progreso importado.").waitFor({ timeout: 5000 });
      ok((await state(page)).settings.userName === "Importado", "importar reemplaza el progreso");
      const vol = Number(await page.getByLabel("Volumen").inputValue());
      ok(Math.abs(vol - 0.25) < 1e-9, "el volumen importado llega al reproductor");
      const title = await page.locator(".player-title").textContent();
      await page.getByRole("button", { name: "Siguiente" }).click();
      await page.waitForTimeout(100);
      ok((await state(page)).settings.musicStation === 3, `la estación importada es el punto de partida (${title})`);
    } finally {
      rmSync(dir, { recursive: true, force: true });
      await ctx.close();
    }
  }

  // 5b. pasar el progreso de NeonType.html a la web: guía en la web, copia antes de importar y nada se pierde
  {
    const { page, errors, ctx } = await open(browser, seedState({ settings: { userName: "Antes" } }));
    await page.getByRole("button", { name: "Ajustes" }).click();
    ok((await page.locator(".pasar-progreso").count()) === (WEB ? 1 : 0), WEB ? "la web explica cómo traer el progreso de NeonType.html" : "NeonType.html no muestra la guía de la web");
    const input = page.locator('input[type="file"][accept="application/json"]');
    const roto = join(mkdtempSync(join(tmpdir(), "neontype-e2e-")), "roto.json");
    writeFileSync(roto, '{"version":2}');
    let bajadas = 0;
    page.on("download", () => bajadas++);
    await input.setInputFiles(roto);
    await page.getByText("No se pudo importar").waitFor({ timeout: 5000 });
    ok(bajadas === 0 && (await state(page)).settings.userName === "Antes", "un archivo que no es una copia no toca nada ni baja copias");
    await input.setInputFiles([]);
    const dl = page.waitForEvent("download");
    await input.setInputFiles(resolve("scripts/fixtures/progreso-v1.json"));
    const copia = await dl;
    const previo = JSON.parse(readFileSync((await copia.path())!, "utf8"));
    await page.getByText("Progreso importado").waitFor({ timeout: 5000 });
    ok(/antes-de-importar/.test(copia.suggestedFilename()) && previo.settings.userName === "Antes", "antes de importar se baja una copia del progreso que había");
    const fijo = JSON.parse(readFileSync("scripts/fixtures/progreso-v1.json", "utf8"));
    const st = await state(page);
    ok(st.settings.userName === fijo.settings.userName && JSON.stringify(st.profiles["python:it"].lessons) === JSON.stringify(fijo.profiles["python:it"].lessons)
      && Object.keys(fijo.review).every((k) => k in st.review), "el progreso de la versión 1 llega entero");
    await page.reload();
    await page.getByRole("button", { name: "Exportar progreso" }).waitFor();
    ok((await state(page)).settings.userName === fijo.settings.userName, "y sigue ahí después de recargar");
    ok(errors.length === 0, `pasar el progreso sin errores de consola${errors.length ? ": " + errors[0] : ""}`);
    await ctx.close();
  }

  // 6. tutorial de bienvenida: aparece una vez, bloquea el teclado y se puede repetir desde Ajustes
  {
    let { page, ctx } = await open(browser, seedState({ settings: { tutorialDone: false } }));
    await page.getByText("Te damos la bienvenida a").waitFor({ timeout: 5000 });
    ok(await page.getByText("no reemplaza el estudio").isVisible(), "la bienvenida muestra el aviso");
    {
      // primera bienvenida: Esc la cierra y el foco va a la práctica
      const first = await open(browser, seedState({ settings: { tutorialDone: false } }));
      await first.page.getByText("Te damos la bienvenida a").waitFor({ timeout: 5000 });
      await first.page.keyboard.press("Escape");
      ok(await first.page.evaluate(() => document.activeElement?.classList.contains("ta-hidden") ?? false),
        "cerrar la primera bienvenida con Esc deja el foco en el área de escritura");
      await first.ctx.close();
    }
    ok((await page.locator(".app[inert]").count()) === 1, "la app queda inerte detrás del diálogo");
    await page.keyboard.press("Enter");
    await page.locator(".tour-spot").waitFor();
    ok((await page.locator(".tour-count").textContent()) === "1/6", "Enter abre el recorrido en el paso 1");
    await page.keyboard.insertText("x");
    ok((await typedCount(page)) === 0, "durante el recorrido no se escribe en la lección");
    // el foco no sale del diálogo con Tab ni Shift+Tab
    let inside = true;
    for (const key of ["Tab", "Tab", "Tab", "Tab", "Shift+Tab", "Shift+Tab", "Shift+Tab", "Shift+Tab"]) {
      await page.keyboard.press(key);
      inside &&= await page.evaluate(() => !!document.activeElement?.closest(".tour"));
    }
    ok(inside, "Tab y Shift+Tab mantienen el foco dentro del recorrido");
    await page.getByRole("button", { name: "Siguiente (Enter)" }).focus();
    await page.keyboard.press("Enter");
    ok((await page.locator(".tour-count").textContent()) === "2/6", "Enter sobre Siguiente avanza");
    await page.getByRole("button", { name: "Atrás" }).focus();
    await page.keyboard.press("Enter");
    ok((await page.locator(".tour-count").textContent()) === "1/6", "Enter sobre Atrás retrocede");
    await page.getByRole("button", { name: "Atrás" }).focus();
    await page.keyboard.press("Space");
    ok((await page.locator(".tour-back").count()) === 1, "Espacio sobre Atrás vuelve a la bienvenida");
    await page.keyboard.press("Enter");
    await page.locator(".tour-spot").waitFor();
    for (let i = 0; i < 6; i++) await page.keyboard.press("Enter");
    await page.locator(".tour").waitFor({ state: "detached" });
    ok((await state(page)).settings.tutorialDone === true, "terminar el recorrido lo marca como visto");
    ok(await page.evaluate(() => document.activeElement !== document.body && !document.activeElement?.closest(".tour")),
      "al terminar, el foco no queda perdido en el documento");
    ok((await page.locator(".app[inert]").count()) === 0, "al cerrar, la app vuelve a ser interactiva");
    // se abre de nuevo con lo guardado. No se usa reload(): el Chromium de Playwright 1.64 a veces
    // recarga antes de terminar de escribir localStorage y la prueba fallaba sin que la app tuviera nada mal.
    const saved = await state(page);
    await ctx.close();
    ({ page, ctx } = await open(browser, saved));
    ok((await page.locator(".tour, .tour-back").count()) === 0, "no vuelve a aparecer al abrir de nuevo");
    await page.getByRole("button", { name: "Ajustes" }).click();
    await page.getByRole("button", { name: "Ver tutorial de bienvenida" }).click();
    await page.getByText("Te damos la bienvenida a").waitFor({ timeout: 5000 });
    await page.keyboard.press("Escape");
    ok((await page.locator(".tour-back").count()) === 0, "se repite desde Ajustes y Esc lo cierra");
    ok(await page.evaluate(() => document.activeElement?.classList.contains("ta-hidden") ?? false),
      "al cerrar, el foco queda en el área de escritura");
    await page.getByRole("button", { name: "Ajustes" }).click();
    await page.getByRole("button", { name: "Ver tutorial de bienvenida" }).click();
    await page.getByRole("button", { name: "Saltar (Esc)" }).focus();
    await page.keyboard.press("Space");
    await page.waitForTimeout(100);
    ok((await page.locator(".tour-back").count()) === 0, "Espacio sobre Saltar cierra el tutorial");
    await ctx.close();
  }

  // 7. el tutorial explica lo que corresponde a cada ruta y modo
  {
    const { page, ctx } = await open(browser, seedState({ lang: "sql", settings: { tutorialDone: false } }));
    await page.keyboard.press("Enter");
    await page.locator(".tour-spot").waitFor();
    const texts: string[] = [];
    for (let i = 0; i < 6; i++) {
      texts.push((await page.locator(".tour-card").textContent()) ?? "");
      await page.keyboard.press("ArrowRight");
    }
    const all = texts.join(" ");
    ok(/escalones/i.test(all) && !all.includes("( y )"), "ruta SQL: habla de escalones, no de símbolos");
    ok(!/en vivo/i.test(all) && /última lección terminada/.test(all), "las métricas se describen como resultados de lecciones terminadas");
    await ctx.close();
  }
  {
    const { page, ctx } = await open(browser, seedState({ mode: "free", settings: { tutorialDone: false } }));
    await page.keyboard.press("Enter");
    await page.locator(".tour-spot").waitFor();
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    ok(/MODO LIBRE/.test((await page.locator(".tour-card").textContent()) ?? ""), "modo libre: explica el modo libre");
    await ctx.close();
  }

  // 8. ventanas estrechas: navegación compacta y recorrido sobre elementos visibles
  for (const viewport of [{ width: 1000, height: 800 }, { width: 390, height: 844 }]) {
    const label = `${viewport.width}×${viewport.height}`;
    const { page, ctx } = await open(browser, seedState({ settings: { tutorialDone: false } }), { viewport });
    await page.keyboard.press("Enter");
    await page.locator(".tour-spot").waitFor();
    const total = Number(((await page.locator(".tour-count").textContent()) ?? "0/0").split("/")[1]);
    let spotsOk = true;
    for (let i = 0; i < total; i++) {
      await page.waitForTimeout(600);
      const box = await page.locator(".tour-spot").boundingBox();
      const card = await page.locator(".tour-card").boundingBox();
      const fits = (b: typeof box) => !!b && b.x >= -1 && b.x + b.width <= viewport.width + 1;
      spotsOk &&= !!box && box.width >= 40 && box.height >= 40 && fits(card);
      await page.keyboard.press("ArrowRight");
    }
    ok(spotsOk, `${label}: cada paso resalta un elemento visible y la tarjeta entra en pantalla (${total} pasos)`);
    await page.locator(".tour").waitFor({ state: "detached" });
    const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    // cada vista por separado: la práctica puede entrar y otra vista desbordar
    const wide: string[] = [];
    if ((await overflow()) > 0) wide.push(`Práctica (${await overflow()} px)`);
    let navOk = true;
    for (const name of ["Hoy", "Entrenar", "Aprender", "Resolver", "Progreso", "Ajustes"]) {
      await page.locator(".mobile-nav").getByRole("button", { name }).click();
      await page.waitForTimeout(200);
      navOk &&= (await page.locator('.mobile-nav button[aria-current="page"]').textContent())?.includes(name) ?? false;
      const px = await overflow();
      if (px > 0) wide.push(`${name} (${px} px)`);
    }
    // sub-pestañas dentro de Entrenar, Resolver y Progreso tampoco desbordan
    await page.locator(".mobile-nav").getByRole("button", { name: "Entrenar" }).click();
    for (const tab of ["Rutas", "Lenguajes", "Práctica"]) {
      await page.locator(".zone-subnav").getByRole("button", { name: tab }).click();
      await page.waitForTimeout(150);
      if ((await overflow()) > 0) wide.push(`${tab} (${await overflow()} px)`);
    }
    await page.locator(".mobile-nav").getByRole("button", { name: "Resolver" }).click();
    await page.locator(".zone-subnav").getByRole("button", { name: "Entrevistas" }).click();
    await page.waitForTimeout(150);
    if ((await overflow()) > 0) wide.push(`Entrevistas (${await overflow()} px)`);
    await page.locator(".mobile-nav").getByRole("button", { name: "Progreso" }).click();
    await page.locator(".zone-subnav").getByRole("button", { name: "Logros" }).click();
    await page.waitForTimeout(150);
    if ((await overflow()) > 0) wide.push(`Logros (${await overflow()} px)`);
    await page.getByTitle("Elegir lenguaje").click();
    await page.waitForTimeout(200);
    if ((await overflow()) > 0) wide.push(`Lenguajes header (${await overflow()} px)`);
    ok(navOk, `${label}: la navegación compacta lleva a cada sección`);
    ok(wide.length === 0, `${label}: ninguna vista se desplaza de costado${wide.length ? " — desbordan: " + wide.join(", ") : ""}`);
    await ctx.close();
  }

  // 9. menú principal: pregunta antes de salir y lleva a cada sección
  {
    const { page, errors, ctx } = await open(browser);
    await focusPractice(page);
    const text = await lessonText(page);
    await page.keyboard.type(text.trimStart()[0]);
    await page.getByTitle("Volver al menú principal").click();
    const dialog = page.getByRole("alertdialog");
    await dialog.waitFor();
    ok(await page.getByRole("button", { name: "Sí, volver al menú" }).evaluate((b) => b === document.activeElement), "el diálogo pone el foco en confirmar");
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "detached" });
    ok((await typedCount(page)) === 1 && !(await page.locator(".splash").count()), "Esc cancela y la lección sigue donde estaba");
    await page.getByTitle("Volver al menú principal").click();
    await page.getByRole("button", { name: "Seguir acá" }).click();
    ok(!(await page.locator(".splash").count()), "Seguir acá cierra el diálogo sin salir");
    await page.getByTitle("Volver al menú principal").click();
    await page.keyboard.press("Enter");
    await page.locator(".splash-menu").waitFor();
    ok(true, "Enter confirma y muestra el menú principal");
    await page.locator(".splash-menu").getByRole("button", { name: /Desafíos y proyectos/ }).click();
    await page.locator(".splash").waitFor({ state: "detached" });
    ok(/desafíos/i.test((await page.locator(".view h2").first().textContent()) ?? ""), "el menú lleva a la sección elegida");
    await page.getByTitle("Volver al menú principal").click();
    await page.keyboard.press("Enter");
    await page.locator(".splash-menu").waitFor();
    ok(await page.locator(".splash-menu button").first().evaluate((b) => b === document.activeElement), "al volver, el menú aparece con el foco en Continuar");
    await page.keyboard.press("Enter");
    await page.locator(".splash").waitFor({ state: "detached" });
    ok(errors.length === 0, `ida y vuelta al menú sin errores${errors.length ? ": " + errors[0] : ""}`);
    await ctx.close();
  }

  // 10. proyectos: sangrías con Tab, cronómetro, récord y desbloqueo en orden
  {
    const { page, errors, ctx } = await open(browser, seedState({ lang: "python" }));
    await page.locator(".nav").getByRole("button", { name: "Resolver" }).click();
    const cards = page.locator(".project-card");
    ok((await cards.count()) === 21, "hay 21 proyectos");
    ok((await cards.nth(1).locator(".btn").count()) === 0 && /Terminá el proyecto 1/.test((await cards.nth(1).textContent()) ?? ""), "el proyecto 2 empieza bloqueado");
    await cards.nth(0).getByRole("button", { name: "Empezar" }).click();
    await page.waitForFunction(() => document.activeElement?.classList.contains("ta-hidden"));
    // Tab escribe la sangría y no saca el foco
    const first = PROJECTS[0].files[0].text;
    const typeProject = async (text: string, useTab: boolean) => {
      for (const line of text.split("\n").map((l, i, all) => ({ l, last: i === all.length - 1 }))) {
        const indent = /^ */.exec(line.l)![0].length;
        if (useTab) for (let k = 0; k < indent / 4; k++) await page.keyboard.press("Tab");
        else if (indent) await page.keyboard.type(" ".repeat(indent));
        if (line.l.trim()) await page.keyboard.type(line.l.trimStart());
        if (!line.last) await page.keyboard.press("Enter");
      }
    };
    const firstTwo = first.split("\n").slice(0, 2).join("\n");
    await typeProject(firstTwo, true);
    ok(await page.evaluate(() => document.activeElement?.classList.contains("ta-hidden")), "en un proyecto Tab escribe la sangría sin perder el foco");
    ok((await page.locator(".code-line.current .ch.ind.pending").count()) === 0 && (await page.locator(".code-line.current .ch.ind.typed").count()) === 4, "la sangría escrita con Tab cuenta como escrita");
    const before = await page.locator(".project-box .ch.typed").count();
    await page.keyboard.press("Tab");
    ok((await page.locator(".project-box .ch.typed").count()) === before, "Tab fuera de la sangría es un error y no avanza");
    // salir a mitad pide confirmación
    await page.locator(".nav").getByRole("button", { name: "Progreso" }).click();
    await page.getByRole("alertdialog").waitFor();
    ok(true, "salir con un proyecto a medias pide confirmación");
    await page.getByRole("button", { name: "Seguir escribiendo" }).click();
    ok((await page.locator(".project-panel").count()) === 1, "cancelar deja el proyecto donde estaba");
    await page.goBack();
    await page.getByRole("alertdialog").waitFor();
    await page.getByRole("button", { name: "Seguir escribiendo" }).click();
    ok((await page.locator(".project-panel").count()) === 1 && page.url().endsWith("#/desafios"), "Atrás también pregunta, y al cancelar la URL vuelve a Desafíos");
    await page.locator(".project-box").click();
    // resto del archivo, con espacios en vez de Tab
    await page.keyboard.press("Enter");
    await typeProject(first.split("\n").slice(2).join("\n"), false);
    await page.locator(".modal .big").waitFor({ timeout: 10000 });
    const st = await state(page);
    ok(st.projects?.p01?.ms > 0 && st.projects.p01.acc > 0.9, "terminar el proyecto guarda el tiempo y la precisión");
    ok(/Desbloqueaste el proyecto 2/.test((await page.locator(".modal").textContent()) ?? ""), "terminar el primero desbloquea el segundo");
    await page.getByRole("button", { name: "Volver a desafíos" }).click();
    ok((await page.locator(".project-card").nth(1).getByRole("button", { name: "Empezar" }).count()) === 1, "el proyecto 2 ya se puede empezar");
    ok(errors.length === 0, `proyectos sin errores de consola${errors.length ? ": " + errors[0] : ""}`);
    await ctx.close();
  }

  // 11. biblioteca: portada con mapa, temas, búsqueda rápida y próximamente
  {
    const { page, errors, ctx } = await open(browser, seedState({ lang: "go" }));
    await page.locator(".nav").getByRole("button", { name: "Aprender" }).click();
    await page.locator(".lib-portada").waitFor();
    ok((await page.locator(".lib-mapa-nodo").count()) >= 30, "la Biblioteca abre en la Portada con el mapa de temas");
    await page.locator(".lib-mapa").getByRole("button", { name: /^Go\b/ }).click();
    await page.locator(".lib-head h3", { hasText: "Go" }).waitFor();
    ok((await page.locator(".lib-head h3").textContent()) === "Go", "tocar un nodo del mapa abre ese tema");
    await page.locator(".lib-nav").getByRole("button", { name: /Python/ }).click();
    ok((await page.locator(".lib-head h3").textContent()) === "Python", "cambia de tema desde el índice");
    const indice = await page.evaluate(() => {
      window.scrollTo(0, 600);
      const nav = document.querySelector(".lib-nav")!;
      const ultimo = nav.lastElementChild!;
      nav.scrollTop = nav.scrollHeight;
      const b = ultimo.getBoundingClientRect();
      return { abajo: b.bottom <= innerHeight + 1, pagina: window.scrollY };
    });
    ok(indice.abajo && indice.pagina === 600, "el índice de temas baja solo, sin tener que llegar al final del texto");
    // grupos plegables: se cierran, se recuerdan al recargar, y el del tema abierto no se puede cerrar
    const grupo = page.locator(".lib-nav").getByRole("button", { name: /Herramientas/ });
    await grupo.click();
    const cerrado = (await grupo.getAttribute("aria-expanded")) === "false" && !(await page.locator(".lib-nav").getByRole("button", { name: /^Git/ }).isVisible());
    await page.reload();
    await page.locator(".library").waitFor();
    const recordado = (await state(page)).settings.libCerrados.includes("Herramientas") && !(await page.locator(".lib-nav").getByRole("button", { name: /^Git/ }).isVisible());
    const fijo = (await page.locator(".lib-nav").getByRole("button", { name: /^Lenguajes/ }).count()) === 0;
    await grupo.click();
    ok(cerrado && recordado && fijo && (await page.locator(".lib-nav").getByRole("button", { name: /^Git/ }).isVisible()),
      "los grupos del índice se pliegan, se recuerdan al recargar y el del tema abierto queda siempre abierto");
    await page.setViewportSize({ width: 390, height: 844 });
    ok(!(await grupo.isVisible()) && (await page.locator(".lib-nav .lib-tema").first().isVisible()), "en el celular el índice es una fila de temas, sin nombres de grupo");
    await page.setViewportSize({ width: 1280, height: 720 });
    const src = page.locator(".lib-entry").first().locator(".lib-source a");
    ok(
      /^https:\/\//.test((await src.getAttribute("href")) ?? "") && (await src.getAttribute("target")) === "_blank" && /noopener/.test((await src.getAttribute("rel")) ?? ""),
      "cada ejemplo enlaza su fuente oficial en una pestaña nueva y sin pasar datos",
    );
    ok(/Versión: .+Revisado: .*2026/.test((await page.locator(".lib-entry").first().locator(".lib-source").textContent()) ?? ""), "cada ejemplo dice desde qué versión funciona y cuándo se revisó");
    const all = await page.locator(".lib-entry").count();
    await page.locator(".lib-levels").getByRole("tab", { name: /Avanzado/ }).click();
    const adv = await page.locator(".lib-entry").count();
    ok(adv > 0 && adv < all && (await page.locator(".lib-level-title").count()) === 1, "el filtro de nivel muestra solo ese nivel");
    // referencia compacta: filas cerradas que se abren con clic, y filtro por categoría
    const fila = page.locator(".lib-fila").first();
    const cerradaAntes = !(await fila.locator(".lib-code").isVisible());
    await fila.locator("summary").click();
    ok(cerradaAntes && (await fila.locator(".lib-code").isVisible()), "cada ejemplo es una fila cerrada que muestra el código al abrirla");
    const cat = (await fila.locator(".lib-cat").textContent()) ?? "";
    await page.locator(".lib-levels").getByRole("tab", { name: /Todo/ }).click();
    await page.locator(".lib-cat-filtro select").selectOption(cat);
    const enCat = await page.locator(".lib-entry .lib-cat").allTextContents();
    ok(enCat.length > 0 && enCat.length < all && enCat.every((c) => c === cat), "el filtro de categoría deja solo los ejemplos de esa categoría");
    await page.locator(".lib-cat-filtro select").selectOption("");
    await page.locator(".lib-head").click();
    await page.keyboard.press("/");
    ok(await page.locator(".lib-search input[type=search]").evaluate((el) => el === document.activeElement), "/ enfoca la búsqueda");
    await page.keyboard.type("rebase");
    await page.locator(".lib-entry").first().waitFor();
    ok((await page.locator(".lib-entry h4").first().textContent()) === "git rebase", "la búsqueda encuentra en todos los temas");
    await page.keyboard.press("Enter");
    await page.locator(".lib-entry.flash").waitFor();
    ok((await page.locator(".lib-head h3").textContent()) === "Git" && (await page.locator(".lib-entry.flash h4").textContent()) === "git rebase" && (await page.locator(".lib-entry.flash .lib-code").isVisible()), "Enter abre el primer resultado en su tema, con la fila abierta y resaltada");
    await page.locator(".lib-search input[type=search]").fill("funcion flecha");
    await page.waitForTimeout(100);
    ok(/flecha/i.test((await page.locator(".lib-entry").first().textContent()) ?? ""), "busca sin acentos y con varias palabras");
    await page.locator(".lib-search input[type=search]").fill("xyzxyz");
    ok(/sin resultados/i.test((await page.locator(".lib-content .section").first().textContent()) ?? ""), "avisa cuando no hay resultados");
    await page.locator(".lib-search input[type=search]").press("Escape");
    await page.locator(".lib-nav").getByRole("button", { name: /IA y herramientas/ }).click();
    const soon = await page.locator(".lib-soon-card").allTextContents();
    ok(soon.length === 1 && soon.every((t) => /PRÓXIMAMENTE/.test(t)), "Próximamente muestra las 1 secciones de IA marcadas como próximamente");
    await page.locator(".lib-nav").getByRole("button", { name: /^Claude/ }).click();
    ok(/seguridad/i.test((await page.locator(".lib-alert").first().textContent()) ?? "") && (await page.locator(".claude-mark").count()) > 0, "Claude abre con el aviso rojo de seguridad y su logo");
    // pestañas con el patrón ARIA: flechas, Inicio/Fin, una sola pestaña en el orden de Tab y el panel que controlan
    const vista = page.locator(".lib-clase-toggle");
    const pestana = async () => vista.evaluate((el) => {
      const t = document.activeElement as HTMLElement;
      return el.contains(t) && t.getAttribute("aria-selected") === "true" && t.tabIndex === 0 ? t.id : "";
    });
    await vista.getByRole("tab", { name: /Referencia/ }).focus();
    await page.keyboard.press("ArrowRight");
    const trasFlecha = await pestana();
    await page.keyboard.press("ArrowRight");
    const daLaVuelta = await pestana();
    await page.keyboard.press("End");
    const conFin = await pestana();
    ok(trasFlecha === "lib-tab-clase" && daLaVuelta === "lib-tab-ref" && conFin === "lib-tab-clase" &&
      (await vista.locator('[tabindex="0"]').count()) === 1 && (await page.locator("#lib-vista[role=tabpanel]").getAttribute("aria-labelledby")) === "lib-tab-clase",
      "las pestañas Referencia/Clase se manejan con flechas y Fin, y el panel dice qué pestaña lo muestra");
    ok((await page.locator(".clase-seccion").count()) >= 11 && (await page.locator(".captura").count()) >= 2, "la clase de Claude muestra cómo se ven la terminal y la app");
    const cap = page.locator(".captura").first();
    // cada línea es un bloque propio: el lector la lee sola; antes role="img" escondía todo detrás del pie
    const lineas = (await cap.locator(".cap-linea").allTextContents()).map((t) => t.replace(/\s+/g, " ").trim()).filter(Boolean);
    const arbol = await cap.ariaSnapshot();
    ok(lineas.length > 1 && lineas.every((l) => arbol.includes(l)) && !/^- img/m.test(arbol), "el lector de pantalla llega al texto de la captura, no a una imagen");
    await page.locator(".lib-clase-toggle").getByRole("tab", { name: /Referencia/ }).click();
    await page.locator(".lib-nav").getByRole("button", { name: /^Codex/ }).click();
    ok(/seguridad/i.test((await page.locator(".lib-alert").first().textContent()) ?? "") && (await page.locator(".codex-mark").count()) > 0, "Codex abre con el aviso rojo de seguridad y su logo");
    await page.locator(".lib-clase-toggle").getByRole("tab", { name: /Día de trabajo/ }).click();
    ok((await page.locator(".clase-seccion").count()) >= 6 && (await page.locator(".clase-diagrama svg").count()) >= 1 && (await page.locator(".captura .cap-linea").count()) >= 4, "la clase de Codex tiene varias secciones, un diagrama y cómo se ve la CLI");
    ok((await page.locator(".clase-clave").count()) >= 10, "la clase de Codex resalta los conceptos clave");
    const anim = page.locator(".anim").first();
    const antes = await anim.locator(".anim-texto").textContent();
    await anim.getByRole("button", { name: "Paso siguiente" }).click();
    ok((await anim.locator(".anim-texto").textContent()) !== antes && (await anim.getByRole("button", { name: "Reproducir" }).count()) === 1, "la animación de la neurona avanza a mano y queda en pausa");
    await page.locator(".lib-nav").getByRole("button", { name: /^Python/ }).click();
    await page.locator(".lib-clase-toggle").getByRole("tab", { name: /^Clase$/ }).click();
    ok((await page.locator(".clase-seccion").count()) >= 9 && (await page.locator(".clase .lib-code").count()) >= 3 && (await page.locator(".clase-tabla table").count()) >= 2, "la clase de Python muestra secciones, código resaltado y tablas");
    ok((await page.locator(".clase-fuentes a").count()) >= 1, "la clase de Python lista sus fuentes oficiales");
    ok(errors.length === 0, `biblioteca sin errores de consola${errors.length ? ": " + errors[0] : ""}`);
    await ctx.close();
  }

  // 11a. web en varios archivos: abrir un tema baja solo ese tema, un tema que no baja se puede reintentar y la búsqueda
  // sigue completa
  if (WEB) {
    const { page, errors, ctx } = await open(browser, seedState({ lang: "go" }));
    const pedazo = (n: string) => new RegExp(`/assets/${n}-[\\w-]{8}\\.js$`);
    const bajados = () => page.evaluate(() => performance.getEntriesByType("resource").map((e) => e.name));
    const bajo = async (n: string) => (await bajados()).some((u) => pedazo(n).test(u));
    ok(!(await bajo("go")) && !(await bajo("python")), "la web arranca sin bajar ningún tema");
    await page.locator(".nav").getByRole("button", { name: "Aprender" }).click();
    await page.locator(".lib-portada").waitFor();
    ok(!(await bajo("go")) && !(await bajo("python")), "abrir la portada tampoco descarga temas todavía");
    await page.locator(".lib-nav").getByRole("button", { name: /^Go/ }).click();
    await page.locator(".lib-head h3", { hasText: "Go" }).waitFor();
    ok((await bajo("go")) && !(await bajo("python")) && !(await bajo("rust")), "abrir un tema baja solo ese tema");
    await page.route(pedazo("rust"), (r) => r.abort());
    await page.locator(".lib-nav").getByRole("button", { name: /Rust/ }).click();
    await page.locator(".lib-cargando", { hasText: "No se pudo cargar" }).waitFor();
    await page.unroute(pedazo("rust"));
    await page.locator(".lib-cargando").getByRole("button", { name: "Reintentar" }).click();
    await page.locator(".lib-head h3", { hasText: "Rust" }).waitFor();
    ok(true, "si un tema no baja, avisa y se puede reintentar");
    await page.getByRole("searchbox", { name: "Buscar en la biblioteca" }).fill("rebase");
    await page.locator(".lib-entry", { hasText: "git rebase" }).first().waitFor();
    ok(await bajo("tools"), "la búsqueda baja lo que le falta y encuentra en todos los temas");
    ok(errors.filter((e) => !/Failed to (load resource|fetch dynamically imported module)/.test(e)).length === 0, `biblioteca web sin errores de consola${errors.length ? ": " + errors[0] : ""}`);
    await ctx.close();
  }

  // 11a'. web instalable: núcleo liviano sin internet, temas bajo demanda (o bajados juntos desde Ajustes) y actualización segura
  if (WEB) {
    const { page, errors, ctx } = await open(browser, seedState({ lang: "go" }), { sw: true });
    const manifest = await (await ctx.request.get(new URL((await page.locator('link[rel="manifest"]').getAttribute("href"))!, APP).href)).json().catch(() => null);
    ok(manifest?.display === "standalone" && manifest?.icons?.length > 0 && manifest?.start_url === "./", "la web tiene manifest para instalarla");
    await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 15000 });
    await page.evaluate(() => navigator.serviceWorker.ready);
    const cacheInicial = await page.evaluate(async () => {
      const ks = await caches.keys();
      const urls = await Promise.all(ks.map(async (k) => (await (await caches.open(k)).keys()).map((r) => r.url)));
      return urls.flat();
    });
    ok(!cacheInicial.some((u) => /\/assets\/rust-/.test(u)), "M10: la instalación inicial no precachea chunks de temas en CacheStorage");
    await typeLesson(page, await lessonText(page));
    await page.waitForFunction((k) => Object.values(JSON.parse(localStorage.getItem(k) ?? "{}").profiles ?? {}).some((p) => (p as { lessons?: unknown[] }).lessons?.length), KEY);
    await page.locator(".nav").getByRole("button", { name: "Ajustes" }).click();
    await page.getByRole("button", { name: "Guardar toda la Biblioteca sin internet" }).click();
    await page.getByText(/Toda la Biblioteca quedó guardada/).waitFor({ timeout: 15000 });
    await ctx.setOffline(true);
    await page.reload();
    await page.locator(".library, .today, .view").first().waitFor();
    await page.locator(".nav").getByRole("button", { name: "Aprender" }).click();
    await page.locator(".lib-nav").getByRole("button", { name: /Rust/ }).click();
    await page.locator(".lib-head h3", { hasText: "Rust" }).waitFor();
    ok(true, "sin internet la web abre y carga toda la Biblioteca una vez descargada");
    await ctx.setOffline(false);
    swNuevo = "\n// versión nueva\n";
    await page.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => r?.update()));
    const aviso = page.locator(".aviso-version");
    await page.evaluate(() => ((window as unknown as { sinRecargar: boolean }).sinRecargar = true));
    await aviso.waitFor({ timeout: 15000 });
    await page.waitForTimeout(1000);
    ok(await page.evaluate(() => (window as unknown as { sinRecargar?: boolean }).sinRecargar === true), "la versión nueva avisa y espera, sin recargar sola");
    // el guardado va con retraso: la foto se saca cuando el progreso dejó de cambiar
    let antes = "";
    for (let ahora = JSON.stringify((await state(page)).profiles); ahora !== antes; ahora = JSON.stringify((await state(page)).profiles)) {
      antes = ahora;
      await page.waitForTimeout(800);
    }
    await Promise.all([page.waitForEvent("load"), aviso.getByRole("button", { name: "Actualizar" }).click()]);
    await page.locator(".lib-head h3", { hasText: "Rust" }).waitFor();
    ok(antes.includes("lessons") && (await aviso.count()) === 0 && JSON.stringify((await state(page)).profiles) === antes, "al actualizar, la app recarga y el progreso queda igual");
    swNuevo = "";
    ok(errors.length === 0, `web instalable sin errores de consola${errors.length ? ": " + errors[0] : ""}`);
    await ctx.close();
  }

  // 11b. frameworks: ocultos hasta ganarlos (ruta de Python dominada + el proyecto del framework)
  {
    const hidden = await open(browser, seedState({ lang: "python" }));
    await hidden.page.locator(".nav").getByRole("button", { name: "Aprender" }).click();
    await hidden.page.locator(".library").waitFor();
    const groups = await hidden.page.locator(".lib-group-name").allTextContents();
    await hidden.page.locator(".lib-search input[type=search]").fill("fastapi dev");
    await hidden.page.waitForTimeout(100);
    const found = await hidden.page.locator(".lib-entry .lib-topic-tag, .lib-entry").allTextContents();
    ok(!groups.includes("Frameworks") && !found.some((t) => /FastAPI/.test(t)), "sin ganarlos, los frameworks no aparecen ni en el menú ni en la búsqueda");
    await hidden.ctx.close();

    const keys = Object.fromEntries(LANGS.python.stages.flat().map((ch) => [ch, { n: 200, ema: 50, hits: 200, misses: 0, recent: "1".repeat(50) }]));
    const won = await open(browser, seedState({
      lang: "python",
      profiles: { "python:it": { stage: LANGS.python.stages.length - 1, steps: {}, keys, lessons: [], totals: { n: 0, ms: 0, chars: 0, best: 0 }, score: 0 } },
      projects: { p12: { ms: 60000, wpm: 30, acc: 1, ts: 1 } },
      frameworksChecked: true, // alguien que ya pasó por la revisión de la regla anterior
    }));
    await won.page.locator(".nav").getByRole("button", { name: "Aprender" }).click();
    await won.page.locator(".library").waitFor();
    ok((await won.page.locator(".lib-group-name").allTextContents()).includes("Frameworks"), "con la ruta de Python y la API de recetas, aparece la sección Frameworks");
    await won.page.locator(".lib-nav").getByRole("button", { name: /FastAPI/ }).click();
    ok((await won.page.locator(".lib-head h3").textContent()) === "FastAPI", "se puede abrir FastAPI");
    ok(!(await won.page.locator(".lib-nav").getByRole("button", { name: /React/ }).count()), "React sigue oculto (no terminaste TypeScript ni JavaScript)");
    ok(!(await won.page.locator(".lib-nav").getByRole("button", { name: /Django/ }).count()), "Django sigue oculto: hace falta su propio proyecto, no cualquiera en Python");
    ok(won.errors.length === 0, `frameworks sin errores de consola${won.errors.length ? ": " + won.errors[0] : ""}`);
    await won.ctx.close();

    // quien ya tenía frameworks con la regla anterior (ruta + cualquier proyecto en Python) no los pierde, una sola vez
    const rec = { ms: 60000, wpm: 30, acc: 1, ts: 1 };
    const profile = { stage: LANGS.python.stages.length - 1, steps: {}, keys, lessons: [], totals: { n: 0, ms: 0, chars: 0, best: 0 }, score: 0 };
    const viejo = await open(browser, seedState({ lang: "python", profiles: { "python:it": profile }, projects: { p01: rec } }));
    await viejo.page.locator(".nav").getByRole("button", { name: "Aprender" }).click();
    await viejo.page.locator(".library").waitFor();
    ok(
      (await viejo.page.locator(".lib-nav").getByRole("button", { name: /Django/ }).count()) === 1 && (await viejo.page.locator(".lib-nav").getByRole("button", { name: /FastAPI/ }).count()) === 1,
      "quien ya tenía Django y FastAPI con la regla anterior los conserva",
    );
    ok(Object.keys((await state(viejo.page)).frameworks).sort().join() === "django,fastapi" && (await state(viejo.page)).frameworksChecked === true, "y quedan guardados para no volver a ocultarse");
    await viejo.ctx.close();
    const nuevo = await open(browser, seedState({ lang: "python", profiles: { "python:it": profile }, projects: { p01: rec }, frameworksChecked: true }));
    await nuevo.page.locator(".nav").getByRole("button", { name: "Aprender" }).click();
    await nuevo.page.locator(".library").waitFor();
    ok(!(await nuevo.page.locator(".lib-group-name").allTextContents()).includes("Frameworks"), "con la revisión ya hecha, un proyecto cualquiera en Python no abre nada");
    await nuevo.ctx.close();
  }

  // 11b. la URL sigue a la pantalla y al tema: Atrás vuelve y al recargar no se pierde el lugar
  {
    const { page, errors, ctx } = await open(browser, seedState({ lang: "python" }));
    ok(page.url().endsWith("#/practica"), "la URL dice en qué pantalla estás");
    await page.locator(".nav").getByRole("button", { name: "Aprender" }).click();
    ok(page.url().endsWith("#/biblioteca"), "Aprender abre en la Portada (#/biblioteca)");
    await page.locator(".lib-nav").getByRole("button", { name: /^Python/ }).click();
    ok(page.url().endsWith("#/biblioteca/python"), "elegir un tema suma el tema a la URL");
    await page.locator(".lib-nav").getByRole("button", { name: /^Git/ }).click();
    await page.locator(".lib-clase-toggle").getByRole("tab", { name: /^Clase$/ }).click();
    ok(page.url().endsWith("#/biblioteca/git/clase"), "y la pestaña Clase");
    await page.goBack();
    ok((await page.locator(".lib-head h3").textContent()) === "Git" && (await page.locator(".lib-entry").count()) > 0, "Atrás vuelve de la clase a la referencia");
    await page.goBack();
    ok((await page.locator(".lib-head h3").textContent()) === "Python", "Atrás vuelve al tema anterior");
    await page.goBack();
    await page.locator(".lib-portada").waitFor();
    ok(page.url().endsWith("#/biblioteca"), "M7: Atrás desde el primer tema vuelve a Portada y mapa");
    await page.goBack();
    await page.locator(".code-box").waitFor();
    ok(page.url().endsWith("#/practica"), "y a la pantalla anterior");
    await page.goForward();
    await page.goForward();
    await page.goForward();
    await page.reload();
    await page.locator(".lib-head h3").waitFor();
    ok((await page.locator(".lib-head h3").textContent()) === "Git", "al recargar vuelve al mismo tema");
    await page.evaluate(() => (location.hash = "#/biblioteca/no-existe"));
    ok((await page.locator(".lib-head h3").textContent()) === "Git", "un tema que no existe en la URL no rompe nada");
    // la URL lleva a una sección de la clase; "En esta clase" marca dónde estás y la URL la sigue
    await page.evaluate(() => (location.hash = "#/biblioteca/python/clase/3"));
    await page.locator("#clase-3").waitFor();
    await page.waitForTimeout(300);
    const marcada = page.locator(".clase-indice a[aria-current]");
    const arriba = (id: string) => page.locator(id).evaluate((el) => Math.round(el.getBoundingClientRect().top));
    ok(((await page.locator("#clase-3 h4").textContent()) ?? "").includes((await marcada.textContent()) ?? "-") && (await arriba("#clase-3")) < 120 && page.url().endsWith("/clase/3"),
      "un enlace a la sección 3 de la clase la abre arriba de todo y la marca en el índice");
    await page.locator(".clase-indice-boton").click();
    await page.locator(".clase-indice a").nth(5).click();
    await page.waitForTimeout(300);
    ok(page.url().endsWith("/clase/6") && (await arriba("#clase-6")) < 120 && ((await page.locator("#clase-6 h4").textContent()) ?? "").includes((await marcada.textContent()) ?? "-"),
      "elegir una sección en el índice baja hasta ella y la URL la sigue");
    await page.locator(".clase-pie").getByRole("button", { name: /Sección siguiente/ }).click();
    await page.waitForTimeout(300);
    ok((await page.locator(".lib-head h3").textContent()) === "Python" && page.url().endsWith("/clase/7") && (await arriba("#clase-7")) < 120,
      "en la clase, Sección siguiente avanza a la próxima sección del tema");
    // progreso de lectura: la portada ofrece retomar y la clase arranca en la última sección
    const lect = await open(browser, seedState({ lang: "python", lectura: { python: { leidas: [1], ultima: 5 } } }));
    await lect.page.locator(".nav").getByRole("button", { name: "Aprender" }).click();
    await lect.page.locator(".lib-retomar-card", { hasText: "Python" }).click();
    const retoma = await lect.page.waitForFunction(() => location.hash.endsWith("/clase/5"), null, { timeout: 3000 }).then(() => true, () => false) && (await lect.page.locator("#clase-5").evaluate((el) => el.getBoundingClientRect().top)) < 120;
    const n = await lect.page.locator(".clase-seccion").count();
    await lect.page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await lect.page.waitForFunction(([k, ult]) => JSON.parse(localStorage.getItem(k) ?? "{}").lectura?.python?.leidas?.includes(ult), [KEY, n] as const, { timeout: 3000 }).catch(() => {});
    const leidas: number[] = (await state(lect.page)).lectura.python.leidas;
    ok(retoma && leidas.includes(1) && leidas.includes(n) && /\d+ de \d+ leídas/.test((await lect.page.locator(".clase-progreso").textContent()) ?? ""),
      "la clase retoma en la última sección leída, y llegar al final marca la última como leída");
    await lect.ctx.close();
    await page.evaluate(() => (location.hash = "#/biblioteca/git"));
    // la práctica de un ejemplo se cierra si la URL cambia de tema (auditoría del 16)
    await page.locator(".lib-entry summary").first().click();
    await page.locator(".lib-entry").first().getByRole("button", { name: "Practicar este ejemplo" }).click();
    await page.locator(".entry-practice").waitFor();
    await page.evaluate(() => (location.hash = "#/biblioteca/python"));
    await page.waitForTimeout(300);
    ok((await page.locator(".entry-practice").count()) === 0 && (await page.locator(".lib-head h3").textContent()) === "Python", "si la URL cambia de tema, se cierra la práctica del ejemplo anterior");
    // sin lenguaje elegido, una pantalla que lo necesita deja la URL en la que se ve
    await page.evaluate(() => { const st = JSON.parse(localStorage.getItem("neontype:v1")!); st.lang = null; localStorage.setItem("neontype:v1", JSON.stringify(st)); location.hash = "#/lenguajes"; });
    await page.reload();
    await page.evaluate(() => (location.hash = "#/estadisticas"));
    await page.waitForTimeout(300);
    ok((await page.evaluate(() => location.hash)) === "#/lenguajes", "sin lenguaje, ir a Estadísticas por URL deja la URL en Lenguajes, que es lo que se ve");
    ok(errors.length === 0, `navegación sin errores de consola${errors.length ? ": " + errors[0] : ""}`);
    await ctx.close();
  }

  // 11c. todas las animaciones y diagramas de las clases: cada paso se dibuja, se anuncia y no tiene textos encimados
  {
    const { page, errors, ctx } = await open(browser, seedState(), { reducedMotion: "reduce" });
    const conDibujo = TOPICS.filter((t) => t.clase?.secciones.some((x) => x.diagrama));
    const problemas: string[] = [];
    let pasos = 0;
    for (const t of conDibujo) {
      await page.evaluate((h) => (location.hash = h), `#/biblioteca/${t.id}/clase`);
      await page.locator(".clase-seccion").first().waitFor();
      const dibujos = page.locator(".clase-diagrama");
      for (let d = 0; d < (await dibujos.count()); d++) {
        const dib = dibujos.nth(d);
        const n = Number(/de (\d+)/.exec((await dib.locator("[role=img]").first().getAttribute("aria-label")) ?? "")?.[1] ?? 1);
        for (let k = 0; k < n; k++) {
          if (k) await dib.getByRole("button", { name: "Paso siguiente" }).click();
          pasos++;
          const label = (await dib.locator("[role=img]").first().getAttribute("aria-label")) ?? "";
          if (n > 1 && !label.includes(`Paso ${k + 1} de ${n}`)) problemas.push(`${t.id} dibujo ${d + 1}: el paso ${k + 1} no se anuncia`);
          // textos visibles que se pisan entre sí (se ignora lo que está en una escena apagada)
          const encimados = await dib.evaluate((el) => {
            const visible = (x: Element) => { for (let e: Element | null = x; e && e !== el; e = e.parentElement) if (getComputedStyle(e).opacity === "0") return false; return true; };
            const cajas = [...el.querySelectorAll("svg text")].filter(visible).map((x) => ({ t: x.textContent, r: x.getBoundingClientRect() })).filter((c) => c.r.width > 0);
            const out: string[] = [];
            for (let i = 0; i < cajas.length; i++)
              for (let j = i + 1; j < cajas.length; j++) {
                const [a, b] = [cajas[i].r, cajas[j].r];
                if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) out.push(`"${cajas[i].t}" y "${cajas[j].t}"`);
              }
            return out;
          });
          for (const e of encimados) problemas.push(`${t.id} dibujo ${d + 1}, paso ${k + 1}: ${e}`);
        }
      }
    }
    ok(conDibujo.length > 0 && problemas.length === 0, `las animaciones de ${conDibujo.length} clases (${pasos} pasos) se dibujan bien${problemas.length ? ": " + problemas.slice(0, 3).join("; ") : ""}`);
    ok(errors.length === 0, `animaciones sin errores de consola${errors.length ? ": " + errors[0] : ""}`);
    await ctx.close();
  }

  // 11d. abrir una clase directo por URL respeta la preferencia de movimiento (auditoría del 16, A1)
  for (const caso of [
    { nombre: "con las animaciones apagadas", animations: false, reduced: "no-preference" as const, sola: false },
    { nombre: "con movimiento reducido en el sistema", animations: true, reduced: "reduce" as const, sola: false },
    { nombre: "con las animaciones prendidas", animations: true, reduced: "no-preference" as const, sola: true },
  ]) {
    const { page, errors, ctx } = await open(browser, seedState({ settings: { animations: caso.animations } }), { reducedMotion: caso.reduced });
    await page.evaluate(() => (location.hash = "#/biblioteca/codex/clase"));
    await page.reload();
    const anim = page.locator(".anim").first();
    await anim.waitFor();
    const antes = await anim.locator(".anim-texto").textContent();
    await page.waitForTimeout(3000);
    const quieta = (await anim.locator(".anim-texto").textContent()) === antes;
    ok(caso.sola ? !quieta : quieta && (await anim.getByRole("button", { name: "Reproducir" }).count()) === 1, `clase abierta por URL ${caso.nombre}: ${caso.sola ? "arranca sola" : "queda quieta"}`);
    if (!caso.sola) {
      await anim.getByRole("button", { name: "Paso siguiente" }).click();
      ok((await anim.locator(".anim-texto").textContent()) !== antes, `${caso.nombre}, el paso a paso a mano sigue andando`);
    }
    ok(errors.length === 0, `sin errores de consola${errors.length ? ": " + errors[0] : ""}`);
    await ctx.close();
  }

  // 12. practicar un ejemplo de la Biblioteca y repasarlo intercalado en las lecciones
  {
    const { page, errors, ctx } = await open(browser, seedState({ lang: "python" }));
    await page.locator(".nav").getByRole("button", { name: "Aprender" }).click();
    await page.locator(".lib-nav").getByRole("button", { name: /Python/ }).click();
    const entry = page.locator(".lib-entry").first();
    const id = (await entry.getAttribute("id")) ?? "";
    await entry.locator("summary").click();
    await entry.getByRole("button", { name: "Practicar este ejemplo" }).click();
    await page.locator(".entry-practice").waitFor();
    await page.waitForFunction(() => document.activeElement?.classList.contains("ta-hidden"));
    await page.keyboard.press("Escape");
    ok((await page.locator(".entry-practice").count()) === 0, "Esc cierra la práctica del ejemplo");
    await entry.getByRole("button", { name: "Practicar este ejemplo" }).click();
    await page.waitForFunction(() => document.activeElement?.classList.contains("ta-hidden"));
    const text = (await page.locator(".ep-box").getAttribute("data-text")) ?? "";
    await typeLesson(page, text);
    await page.locator(".ep-result").waitFor({ timeout: 5000 });
    let st = await state(page);
    ok(st.review?.[id]?.box === 0 && st.review[id].n === 1, "terminar el ejemplo lo suma al repaso");
    ok(/Quedó en tu repaso: vuelve mañana/.test((await page.locator(".ep-review").textContent()) ?? ""), "avisa cuándo vuelve");
    await page.getByRole("button", { name: "Volver a la Biblioteca" }).click();
    ok(/En repaso · vuelve mañana/.test((await entry.locator(".lib-review").textContent()) ?? ""), "la entrada muestra que está en repaso");
    ok(/1 en tu repaso/.test((await page.locator(".lib-in-review").textContent()) ?? ""), "el tema cuenta cuántas tiene en repaso");
    await entry.getByRole("button", { name: /Quitar .* del repaso/ }).click();
    st = await state(page);
    ok(!st.review?.[id] && (await entry.locator(".lib-review").count()) === 0, "se puede quitar una entrada del repaso");
    ok(st.profiles?.["python:it"] === undefined, "practicar desde la Biblioteca no toca el progreso del lenguaje");
    ok(errors.length === 0, `practicar ejemplos sin errores de consola${errors.length ? ": " + errors[0] : ""}`);
    await ctx.close();
  }
  {
    const { page, errors, ctx } = await open(browser, seedState({ lang: "python" }));
    await page.locator(".nav").getByRole("button", { name: "Aprender" }).click();
    await page.locator(".lib-search input[type=search]").fill("Retomar y bifurcar sesiones");
    await page.locator(".lib-search input[type=search]").press("Enter");
    const entry = page.locator(".lib-entry", { hasText: "Retomar y bifurcar sesiones" }).first();
    await entry.getByRole("button", { name: "Practicar este ejemplo" }).click();
    await page.locator(".entry-practice").waitFor();
    await page.waitForFunction(() => document.activeElement?.classList.contains("ta-hidden"));
    const comCount = await page.locator(".ep-box .ch.auto.tk-com").count();
    const epContent = (await page.locator(".ep-box").textContent()) ?? "";
    const text = (await page.locator(".ep-box").getAttribute("data-text")) ?? "";
    ok(comCount > 0 && epContent.includes("# elegis la conversacion"), "los comentarios se siguen viendo para leer mientras practicás");
    ok(!text.includes("#") && text.startsWith("codex resume\n"), "data-text incluye solo los comandos sin obligar a escribir comentarios");
    await typeLesson(page, text);
    await page.locator(".ep-result").waitFor({ timeout: 5000 });
    ok(errors.length === 0, `practicar ejemplo salteando comentarios sin errores${errors.length ? ": " + errors[0] : ""}`);
    await ctx.close();
  }
  {
    const git = TOPICS.find((t) => t.id === "git")!;
    const gid = entryId(git, git.entries[0]);
    const due = { box: 0, due: "2020-01-01", n: 1, lapses: 0, ts: 0 };
    const { page, errors, ctx } = await open(browser, seedState({ lang: "python", review: { [gid]: due } }));
    let found = false;
    let lessons = 0;
    for (let i = 0; i < 7 && !found; i++) {
      found = (await page.locator(".snippet-title.is-review").count()) > 0;
      if (found) break;
      // terminar lecciones puede desbloquear un símbolo: se cierra el aviso
      if (await page.locator(".modal-back").count()) await page.keyboard.press("Enter");
      await focusPractice(page);
      await typeLesson(page, await lessonText(page));
      lessons++;
      await page.waitForFunction((n) => {
        const st = JSON.parse(localStorage.getItem("neontype:v1") ?? "{}");
        return st.profiles?.["python:it"]?.lessons?.length === n;
      }, lessons);
    }
    ok(found && lessons >= 3 && lessons <= 5, `el repaso aparece intercalado entre las lecciones (después de ${lessons})`);
    ok(/REPASO/.test((await page.locator(".snippet-title").textContent()) ?? "") && /Git/.test((await page.locator(".code-head .tags").textContent()) ?? ""), "la lección de repaso se marca y dice de qué tema es");
    if (await page.locator(".modal-back").count()) await page.keyboard.press("Enter");
    await focusPractice(page);
    await typeLesson(page, await lessonText(page));
    await page.waitForFunction(() => /Repaso de/.test(document.querySelector(".panel-foot .last")?.textContent ?? ""));
    const st = await state(page);
    ok(st.review[gid]?.box === 1 && st.review[gid].due > "2020-01-01", "un repaso bien hecho sube de caja y se aleja la fecha");
    ok(st.profiles["python:it"].lessons.length === lessons, "el repaso no cuenta como lección del lenguaje");
    ok(/bien hecho · vuelve en 3 días/.test((await page.locator(".panel-foot .last").textContent()) ?? ""), "avisa cuándo vuelve el repaso");
    ok((await page.locator(".snippet-title.is-review").count()) === 0, "después sigue una lección normal");
    ok(errors.length === 0, `repaso intercalado sin errores de consola${errors.length ? ": " + errors[0] : ""}`);
    await ctx.close();
  }

  // 13. el diálogo de práctica atrapa el foco y respeta el teclado italiano
  {
    const { page, errors, ctx } = await open(browser, seedState({ lang: "javascript" }));
    await page.locator(".nav").getByRole("button", { name: "Aprender" }).click();
    await page.locator(".lib-search input[type=search]").fill("template literals");
    await page.locator(".lib-search input[type=search]").press("Enter");
    const entry = page.locator(".lib-entry", { hasText: "Template literals" }).first();
    await entry.getByRole("button", { name: "Practicar este ejemplo" }).click();
    await page.waitForFunction(() => document.activeElement?.classList.contains("ta-hidden"));
    const text = (await page.locator(".ep-box").getAttribute("data-text")) ?? "";
    ok(!text.includes("`") && /Salteé \d+ l[ií]neas? con `/.test((await page.locator(".ep-note").textContent()) ?? ""), "con teclado italiano salta las líneas con ` y lo avisa");
    const inside = () => page.evaluate(() => !!document.activeElement?.closest(".entry-practice"));
    let trapped = true;
    for (let i = 0; i < 6; i++) {
      await page.keyboard.press("Tab");
      trapped &&= await inside();
    }
    for (let i = 0; i < 3; i++) {
      await page.keyboard.press("Shift+Tab");
      trapped &&= await inside();
    }
    ok(trapped, "Tab y Shift+Tab no sacan el foco del diálogo");
    ok(await page.evaluate(() => (document.getElementById("root") as HTMLElement & { inert: boolean }).inert), "el resto de la app queda inerte mientras está abierto");
    await page.keyboard.press("Escape");
    ok(!(await page.evaluate(() => (document.getElementById("root") as HTMLElement & { inert: boolean }).inert)) && /Practicar este ejemplo/.test((await page.evaluate(() => document.activeElement?.textContent)) ?? ""), "al cerrar, la app vuelve a responder y el foco vuelve al botón");
    ok(errors.length === 0, `diálogo de práctica sin errores de consola${errors.length ? ": " + errors[0] : ""}`);
    await ctx.close();
  }

  // 14. dos ventanas abiertas no se pisan los cambios
  {
    const { page: a, errors, ctx } = await open(browser);
    const b = await ctx.newPage();
    b.on("pageerror", (e) => errors.push(e.message));
    await b.goto(APP);
    await b.locator(".code-box").waitFor();
    for (const p of [a, b]) await p.getByRole("button", { name: "Ajustes" }).click();
    await a.locator("input[placeholder='Tu nombre']").fill("Ventana A");
    await b.waitForFunction(() => (document.querySelector("input[placeholder='Tu nombre']") as HTMLInputElement)?.value === "Ventana A");
    ok(true, "la otra ventana ve el cambio al instante");
    await b.locator("input[type=range]").first().fill("45");
    await a.waitForFunction(() => /45 WPM/.test(document.querySelector("output")?.textContent ?? ""));
    const st = await state(a);
    ok(st.settings.userName === "Ventana A" && st.settings.targetWpm === 45, "el cambio de una ventana no borra el de la otra");
    ok(errors.length === 0, `dos ventanas sin errores${errors.length ? ": " + errors[0] : ""}`);
    await ctx.close();
  }

  // 15. ejercicios de memoria: corrección, pista, aviso leve y desbloqueo del nivel siguiente
  {
    const { page, errors, ctx } = await open(browser);
    await page.locator(".nav").getByRole("button", { name: "Resolver" }).click();
    const inter = page.getByRole("button", { name: /^Git Intermedio/ });
    ok(await inter.isDisabled(), "el nivel Intermedio arranca bloqueado");
    await page.getByRole("button", { name: /^Git Básico/ }).click();
    const input = page.locator(".recall-input");
    await input.waitFor();
    ok(await input.evaluate((el) => el === document.activeElement), "el foco va directo a la respuesta");
    await input.fill("git log");
    await input.press("Enter");
    ok(/Todavía no\. Ese comando hace otra cosa/.test((await page.locator(".rf.wrong").textContent()) ?? ""), "un comando equivocado no avanza y dice por qué");
    ok((await page.locator(".recall").getByRole("button", { name: "Siguiente", exact: true }).count()) === 0, "con un error grave no se puede seguir");
    await page.getByRole("button", { name: "Ver una pista" }).click();
    ok(/Pista:/.test((await page.locator(".rf-hint").textContent()) ?? ""), "se puede pedir una pista");
    const answers = ["git   status", "git add -A", "git commit -m 'primer commit'", "git log --oneline"];
    for (const [i, a] of answers.entries()) {
      await input.fill(a);
      await input.press("Enter");
      await page.locator(".rf.ok, .rf.minor").waitFor();
      if (i === 0) ok(/espacios/.test((await page.locator(".rf.minor").textContent()) ?? ""), "espacios de más: vale con un aviso");
      if (i === 2) ok(/comillas/.test((await page.locator(".rf.minor").textContent()) ?? ""), "otras comillas: vale con un aviso");
      if (i === 3) ok((await page.locator(".rf.ok").count()) === 1, "respuesta exacta: correcta");
      await page.keyboard.press("Enter");
    }
    ok(/Nivel completo/.test((await page.locator(".recall h2").textContent()) ?? ""), "terminar los 4 ejercicios completa el nivel");
    const st = await state(page);
    ok(["git-1-1", "git-1-2", "git-1-3", "git-1-4"].every((id) => st.recall?.[id] > 0), "se guardan los ejercicios resueltos");
    await page.getByRole("button", { name: "Nivel Intermedio" }).click();
    ok(/intermedio/i.test((await page.locator(".recall .kicker").textContent()) ?? ""), "se abre el nivel siguiente");
    await page.getByRole("button", { name: "Volver a desafíos" }).click();
    ok(!(await inter.isDisabled()) && /0\/4/.test((await inter.textContent()) ?? ""), "en Desafíos el nivel Intermedio queda abierto");
    ok(errors.length === 0, `ejercicios de memoria sin errores de consola${errors.length ? ": " + errors[0] : ""}`);
    await ctx.close();
  }

  // 16. atajos de editor: Vim y VS Code con estrellas, desbloqueo y juego de Mac
  {
    const { page, errors, ctx } = await open(browser, seedState({ settings: { vscodeKeys: "pc" } }));
    await page.locator(".nav").getByRole("button", { name: "Resolver" }).click();
    ok(await page.getByRole("button", { name: /^Vim Intermedio/ }).isDisabled(), "el nivel Intermedio de Vim arranca bloqueado");
    await page.getByRole("button", { name: /^Vim Básico/ }).click();
    const editor = page.locator(".sc-editor[tabindex]");
    await page.waitForFunction(() => document.activeElement?.classList.contains("sc-editor"));
    ok(true, "el foco va directo al editor");
    await page.keyboard.press("j");
    ok((await page.locator(".sc-status b").textContent()) === "1", "cada tecla cuenta");
    await page.locator(".panel-foot").getByRole("button", { name: /Reiniciar/ }).click();
    await editor.focus();
    for (const k of ["f", "l", "x"]) await page.keyboard.press(k);
    await page.locator(".sc-result").waitFor();
    ok((await page.locator(".sc-stars .on").count()) === 3, "resolverlo con el par da tres estrellas");
    let st = await state(page);
    ok(st.shortcuts?.["vim-1-1"]?.keys === 3 && st.shortcuts["vim-1-1"].stars === 3, "se guarda la marca");
    await page.getByRole("button", { name: "Siguiente ejercicio" }).click();
    await page.waitForFunction(() => document.activeElement?.classList.contains("sc-editor"));
    // en el modo inserción las letras se escriben; Esc vuelve al modo normal
    await page.keyboard.press("j");
    await page.keyboard.press("d");
    await page.keyboard.press("d");
    await page.locator(".sc-result").waitFor();
    await page.getByRole("button", { name: "Siguiente ejercicio" }).click();
    await page.keyboard.press("A");
    ok(/INSERTAR/.test((await page.locator(".sc-mode").textContent()) ?? ""), "A entra en modo inserción");
    await page.keyboard.press(";");
    await page.keyboard.press("Escape");
    await page.locator(".sc-result").waitFor();
    ok(/NORMAL/.test((await page.locator(".sc-mode").textContent()) ?? ""), "Esc vuelve al modo normal sin salir del ejercicio");
    await page.locator(".panel-foot").getByRole("button", { name: "Volver a desafíos" }).click();

    await page.getByRole("button", { name: /^VS Code Básico/ }).click();
    await page.waitForFunction(() => document.activeElement?.classList.contains("sc-editor"));
    ok(/Ctrl\+Shift\+K/.test((await page.locator(".sc-use").textContent()) ?? ""), "muestra el atajo de Linux/Windows");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Control+Shift+K");
    await page.locator(".sc-result").waitFor();
    st = await state(page);
    ok(st.shortcuts?.["vscode-1-1"]?.stars === 3, "Ctrl+Shift+K borra la línea y completa el ejercicio");
    await page.getByRole("button", { name: "Siguiente ejercicio" }).click();
    await page.keyboard.press("Tab");
    ok(await page.evaluate(() => !document.activeElement?.classList.contains("sc-editor")), "Tab saca el foco del editor (no queda atrapado)");
    await page.locator(".panel-foot").getByRole("button", { name: "Volver a desafíos" }).click();
    await page.locator(".sc-taught summary").click();
    ok(/Ctrl\+W/.test((await page.locator(".sc-taught").textContent()) ?? ""), "lista los atajos que solo se enseñan");

    await page.getByRole("button", { name: "Ajustes" }).click();
    await page.getByRole("button", { name: "Mac", exact: true }).click();
    await page.locator(".nav").getByRole("button", { name: "Resolver" }).click();
    await page.getByRole("button", { name: /^VS Code Básico/ }).click();
    ok(/mac/i.test((await page.locator(".shortcut .kicker").textContent()) ?? "") && /Alt\+↑/.test((await page.locator(".sc-use").textContent()) ?? ""), "con Mac elegido, el ejercicio usa ese juego de atajos");
    ok(errors.length === 0, `atajos sin errores de consola${errors.length ? ": " + errors[0] : ""}`);
    await ctx.close();
  }

  // 17. entrevistas: banco, práctica con repaso y entrevista simulada con informe
  {
    const { page, errors, ctx } = await open(browser, seedState({ lang: "python" }));
    const preguntaActual = async () => {
      const texto = ((await page.locator(".iv-q .iv-q-text").textContent()) ?? "").trim();
      const codigo = (await page.locator(".iv-q .lib-code").count()) ? ((await page.locator(".iv-q .lib-code").textContent()) ?? "").trim() : "";
      const q = BANCO.find((x) => x.texto === texto && (x.codigo ?? "").trim() === codigo);
      if (!q) throw new Error(`pregunta que no está en el banco: ${texto}`);
      return q;
    };
    /** Contesta bien o mal la pregunta que está en pantalla. En el examen hay que confirmar con Responder. */
    const responder = async (bien: boolean, examen: boolean) => {
      const q = await preguntaActual();
      if (q.formato === "codigo") {
        await page.locator(".iv-input").fill(bien ? q.respuestas![0] : "zzz");
        if (examen) await page.getByRole("button", { name: "Responder", exact: true }).click();
        else await page.locator(".iv-input").press("Enter");
        return;
      }
      const textos = await page.locator(".iv-opt-text").allTextContents();
      await page.locator(".iv-opt").nth(textos.findIndex((x) => (x === q.opciones![0]) === bien)).click();
      if (examen) await page.getByRole("button", { name: "Responder", exact: true }).click();
    };

    await page.locator(".nav").getByRole("button", { name: "Resolver" }).click();
    await page.locator(".zone-subnav").getByRole("button", { name: "Entrevistas" }).click();
    await page.locator(".iv").waitFor();

    // banco
    await page.getByRole("tab", { name: "Banco de preguntas" }).click();
    ok((await page.locator(".iv-count").textContent())?.startsWith(`${BANCO.length} preguntas`) === true, "el banco muestra todas las preguntas");
    await page.getByRole("searchbox", { name: "Buscar preguntas" }).fill("decorador");
    const halladas = await page.locator(".iv-card").count();
    ok(halladas >= 1 && halladas < 10, "el buscador del banco filtra por texto");
    await page.locator(".iv-card").first().getByRole("button", { name: "Ver respuesta" }).click();
    const fuente = page.locator(".iv-card .iv-answer a").first();
    ok(
      /^https:\/\//.test((await fuente.getAttribute("href")) ?? "") && (await fuente.getAttribute("target")) === "_blank" && /noopener/.test((await fuente.getAttribute("rel")) ?? ""),
      "la respuesta del banco enlaza su fuente en una pestaña nueva y sin pasar datos",
    );

    // práctica: lo que se falla entra al repaso
    await page.getByRole("tab", { name: "Practicar" }).click();
    await page.getByRole("group", { name: "Cantidad" }).getByRole("button", { name: "5", exact: true }).click();
    await page.getByRole("button", { name: "Empezar a practicar" }).click();
    for (let n = 0; n < 5; n++) {
      await responder(n !== 0, false);
      await page.locator(".iv-feedback").waitFor();
      if (n === 0) ok(/No era esa/.test((await page.locator(".iv-feedback").textContent()) ?? ""), "al fallar, la práctica corrige al instante y explica");
      await page.locator(".iv-feedback .btn").click();
    }
    ok(/4 de 5 bien/.test((await page.locator(".iv-done .iv-big").textContent()) ?? ""), "la práctica termina con el resultado");
    const st1 = await state(page);
    ok(Object.keys(st1.interviewReview).length === 1, "la pregunta fallada entra al repaso y las acertadas, no");
    await page.getByRole("button", { name: "Volver a practicar" }).click();
    ok(await page.getByRole("button", { name: "Repasar las de hoy" }).isDisabled(), "lo fallado hoy vuelve mañana: hoy no hay nada para repasar");

    // terminar sin pulsar Siguiente no pierde la respuesta fallada
    await page.getByRole("button", { name: "Empezar a practicar" }).click();
    const antes = Object.keys((await state(page)).interviewReview);
    const qFallada = await preguntaActual();
    await responder(false, false);
    await page.locator(".iv-feedback").waitFor();
    await page.locator(".iv-progress").getByRole("button", { name: "Terminar" }).click();
    ok(Object.keys((await state(page)).interviewReview).includes(qFallada.id) && antes.length <= Object.keys((await state(page)).interviewReview).length, "una respuesta fallada se guarda en el repaso aunque se termine sin pulsar Siguiente");

    // entrevista simulada: reloj, sin corrección en el medio, aviso al salir e informe
    await page.getByRole("tab", { name: "Entrevista simulada" }).click();
    await page.getByRole("button", { name: "Empezar la entrevista" }).click();
    await page.locator(".iv-live").waitFor();
    ok(/Pregunta 1 de 8/.test((await page.locator(".iv-live-head").textContent()) ?? ""), "la entrevista de 15 minutos tiene 8 preguntas");
    ok(/^1[45]:\d\d$/.test(((await page.locator(".iv-timer").textContent()) ?? "").trim()), "el reloj arranca en 15 minutos");
    ok((await page.locator(".iv-q .iv-tag").first().textContent()) === "Conducta y trabajo en equipo", "la entrevista abre con una pregunta de conducta");
    ok((await page.getByRole("tab").count()) === 0, "durante la entrevista no hay pestañas para distraerse");
    await page.locator(".nav").getByRole("button", { name: "Aprender" }).click();
    ok(await page.getByText("¿Salir de la entrevista?").isVisible(), "salir a mitad de la entrevista pide confirmar");
    await page.getByRole("button", { name: "Seguir con la entrevista" }).click();
    ok(await page.locator(".iv-live").isVisible(), "seguir con la entrevista no la pierde");
    await page.locator("[data-tour=mode]").click();
    ok(await page.getByText("¿Salir de la entrevista?").isVisible(), "cambiar de modo a mitad de la entrevista también pide confirmar");
    await page.getByRole("button", { name: "Seguir con la entrevista" }).click();
    ok(await page.locator(".iv-live").isVisible(), "cancelar el cambio de modo no pierde la entrevista");
    for (let n = 0; n < 8; n++) {
      await responder(true, true);
      if (n === 0) ok((await page.locator(".iv-feedback").count()) === 0, "en la entrevista no hay corrección hasta el informe");
      if (n < 7) await page.locator(".iv-live-head").getByText(new RegExp(`Pregunta ${n + 2} de`)).waitFor();
    }
    await page.locator(".iv-report").waitFor();
    ok(/Nota 10\.0 sobre 10/.test((await page.locator(".iv-report .iv-big").textContent()) ?? "") && /Aprobado/.test((await page.locator(".iv-verdict").textContent()) ?? ""), "todo bien da nota 10 y aprobado");
    const st2 = await state(page);
    const recs = Object.values(st2.interviews) as { ok: number; total: number }[];
    ok(recs.length === 1 && recs[0].ok === 8 && recs[0].total === 8, "la entrevista terminada se guarda");

    // segunda entrevista, toda mal: el informe lista lo fallado y se repasa directo
    await page.getByRole("button", { name: "Otra entrevista" }).click();
    ok((await page.locator(".iv-history li").count()) === 1 && /10\.0/.test((await page.locator(".iv-history li").first().textContent()) ?? ""), "el historial muestra la entrevista anterior");
    await page.getByRole("button", { name: "Empezar la entrevista" }).click();
    for (let n = 0; n < 8; n++) {
      await responder(false, true);
      if (n < 7) await page.locator(".iv-live-head").getByText(new RegExp(`Pregunta ${n + 2} de`)).waitFor();
    }
    await page.locator(".iv-report").waitFor();
    ok(/Nota 0\.0/.test((await page.locator(".iv-report .iv-big").textContent()) ?? "") && /Para repasar \(8\)/.test((await page.locator(".iv-report").textContent()) ?? ""), "todo mal da nota 0 y lista las 8 para repasar");
    await page.getByRole("button", { name: "Repasar las falladas" }).click();
    await page.locator(".iv-run").waitFor();
    ok(/Repaso · pregunta 1 de 8/.test((await page.locator(".iv-progress").textContent()) ?? ""), "las falladas del informe se repasan directo");

    // persistencia (el guardado va con retraso: se espera a que estén las dos antes de recargar)
    for (let i = 0; i < 50 && Object.keys((await state(page)).interviews).length < 2; i++) await page.waitForTimeout(100);
    await page.reload();
    await page.locator(".nav").getByRole("button", { name: "Resolver" }).click();
    await page.locator(".zone-subnav").getByRole("button", { name: "Entrevistas" }).click();
    await page.getByRole("tab", { name: "Entrevista simulada" }).click();
    await page.locator(".iv-history li").first().waitFor();
    ok((await page.locator(".iv-history li").count()) === 2, "las entrevistas guardadas siguen después de recargar");
    ok(errors.length === 0, `entrevistas sin errores de consola${errors.length ? ": " + errors[0] : ""}`);
    await ctx.close();
  }

  // 17b. el reloj termina la entrevista solo y lo no respondido cuenta como no respondido
  {
    const { page, errors, ctx } = await open(browser, seedState({ lang: "python" }), { clock: true });
    await page.locator(".nav").getByRole("button", { name: "Resolver" }).click();
    await page.locator(".zone-subnav").getByRole("button", { name: "Entrevistas" }).click();
    await page.getByRole("button", { name: "Empezar la entrevista" }).click();
    await page.locator(".iv-live").waitFor();
    await page.clock.fastForward("16:00");
    await page.locator(".iv-report").waitFor();
    ok(/0 de 8 bien/.test((await page.locator(".iv-report").textContent()) ?? ""), "al acabarse el tiempo, la entrevista termina sola");
    const recs = Object.values((await state(page)).interviews) as { ok: number; total: number; ms: number }[];
    ok(recs.length === 1 && recs[0].total === 8 && recs[0].ms <= 15 * 60_000, "la entrevista cortada por el reloj se guarda con el tiempo límite");
    ok(errors.length === 0, `reloj de la entrevista sin errores de consola${errors.length ? ": " + errors[0] : ""}`);
    await ctx.close();
  }

  // 18. Hoy (sesión guiada) y enlaces entre clases de la Biblioteca
  {
    const { page, errors, ctx } = await open(browser, seedState({ lang: "python" }));
    await page.locator(".nav").getByRole("button", { name: "Hoy" }).click();
    await page.locator(".today").waitFor();
    ok(page.url().endsWith("#/hoy") && (await page.locator(".hoy-card").count()) === 4, "Hoy abre con los 4 pasos encadenados");
    await page.getByRole("group", { name: "Duración de la sesión" }).getByRole("button", { name: "10 min" }).click();
    await page.locator(".hoy-card").first().getByRole("button", { name: "Marcar hecho" }).click();
    ok((await page.locator(".hoy-resumen").textContent())?.includes("1 / 4") === true && (await page.locator(".hoy-card").first().getByRole("button", { name: /Hecho/ }).count()) === 1,
      "cambiar duración y marcar un paso como hecho actualiza el resumen");
    await page.locator(".hoy-card").nth(2).getByRole("button", { name: /Abrir clase|Seguir leyendo/ }).click();
    await page.locator(".clase").waitFor();
    ok((await page.locator(".lib-head h3").textContent()) === "Python", "desde Hoy el paso de Entender abre directo la clase");

    await page.locator(".lib-nav").getByRole("button", { name: /^Git/ }).click();
    await page.locator(".lib-clase-toggle").getByRole("tab", { name: /^Clase$/ }).click();
    await page.locator(".clase-relacionados").waitFor();
    ok((await page.locator(".clase-relacionados").getByRole("button", { name: /Linux/ }).count()) === 1, "la clase de Git sugiere Linux en 'Antes conviene ver'");
    await page.locator(".clase-relacionados").getByRole("button", { name: /Linux/ }).click();
    await page.locator(".lib-head h3", { hasText: "Linux" }).waitFor();
    ok(page.url().includes("#/biblioteca/linux"), "tocar un chip relacionado abre ese tema");

    // H1: el paso de Memoria desde Hoy abre nivel 0 (Hola mundo), no nivel 1
    await page.locator(".nav").getByRole("button", { name: "Hoy" }).click();
    await page.locator(".hoy-card").nth(3).getByRole("button", { name: "Resolver ahora" }).click();
    await page.locator(".recall-prompt").waitFor();
    ok(
      /Básico/i.test((await page.locator(".recall .kicker").textContent()) ?? "") &&
        /Hola mundo/i.test((await page.locator(".recall-prompt").textContent()) ?? ""),
      "H1: Hoy abre el nivel anunciado de Memoria (Python Básico · Hola mundo)",
    );

    // M6: práctica a medias pide confirmación al navegar y cancelar Atrás conserva la entrada previa del historial
    await page.locator(".nav").getByRole("button", { name: "Ajustes" }).click();
    await page.locator(".nav").getByRole("button", { name: "Entrenar" }).click();
    await focusPractice(page);
    await page.keyboard.insertText((await lessonText(page)).trimStart()[0]);
    await page.locator(".nav").getByRole("button", { name: "Progreso" }).click();
    ok(await page.getByText("¿Salir de la lección?").isVisible(), "M6: cambiar de sección con una lección a medias pide confirmación");
    await page.getByRole("button", { name: "Seguir practicando" }).click();
    await page.goBack();
    ok(await page.getByText("¿Salir de la lección?").isVisible(), "M6: Atrás con una lección a medias pide confirmación");
    await page.getByRole("button", { name: "Seguir practicando" }).click();
    await page.waitForTimeout(150);
    await page.locator(".nav").getByRole("button", { name: "Progreso" }).click();
    await page.getByRole("button", { name: "Sí, salir" }).click();
    await page.goBack();
    await page.goBack();
    ok(page.url().endsWith("#/ajustes"), "M6: cancelar Atrás preserva el historial anterior (#/ajustes)");

    ok(errors.length === 0, `Hoy y enlaces de clase sin errores de consola${errors.length ? ": " + errors[0] : ""}`);
    await ctx.close();
  }

  // 19. Perfil (L2) y sin lenguaje en Hoy (M1) + repaso directo desde Hoy (M4)
  {
    const ctx = await browser.newContext({ serviceWorkers: "block" });
    const page = await ctx.newPage();
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    await page.addInitScript(([k, v]) => localStorage.setItem(k, v), [KEY, JSON.stringify(seedState({ lang: null }))] as const);
    await page.goto(APP);
    await page.locator(".nav").waitFor();
    await page.locator(".nav").getByRole("button", { name: "Resolver" }).click();
    ok(page.url().endsWith("#/entrevista"), "M1: sin lenguaje elegido, Resolver abre Entrevistas (vista accesible)");
    await page.locator(".nav").getByRole("button", { name: "Hoy" }).click();
    await page.locator(".hoy-card").nth(3).getByRole("button", { name: "Abrir Entrevistas" }).click();
    ok(page.url().endsWith("#/entrevista"), "M1: sin lenguaje elegido, Hoy ofrece Entrevistas en lugar de dejar recallSel huérfano");
    await page.locator(".avatar-btn").click();
    await page.getByRole("dialog", { name: "Editar perfil" }).waitFor();
    await page.keyboard.press("Escape");
    await page.getByRole("dialog", { name: "Editar perfil" }).waitFor({ state: "detached" });
    ok(true, "L2: Editar perfil atrapa el diálogo y cierra con Esc");
    await ctx.close();

    const py = TOPICS.find((t) => t.id === "python")!;
    const pyEntryId = entryId(py, py.entries[0]);
    const rev = await open(browser, seedState({ lang: "python", review: { [pyEntryId]: { box: 0, due: "2020-01-01", n: 1, lapses: 0, ts: 0 } } }));
    await rev.page.locator(".nav").getByRole("button", { name: "Hoy" }).click();
    await rev.page.locator(".hoy-card").nth(1).getByRole("button", { name: "Practicar repaso" }).click();
    await rev.page.locator(".snippet-title.is-review").waitFor({ timeout: 5000 });
    ok(true, "M4: pulsar Practicar repaso desde Hoy abre directo un ejemplo de repaso");
    ok(errors.length === 0 && rev.errors.length === 0, "M1/M4/L2 sin errores de consola");
    await rev.ctx.close();
  }

  // 20. Variantes de auditoría real en Chromium: guard en desafío y hash manual (M6),
  //     resumen consistente de sección (M5), foco en Perfil y teclado en Calibración (L2),
  //     y rechazo seguro al fallar localStorage en importación (M9).
  {
    const { page, errors, ctx } = await open(browser, seedState({
      lang: "python",
      settings: { userName: "Juan", tutorialDone: true },
      lectura: { python: { leidas: [1], ultima: 200 } },
    }));

    // M6: Salir del desafío, error en Precisión perfecta (keystrokes=0 pero Fallos>0),
    // edición manual del hash y doble Atrás con desafío activo
    await page.locator(".nav").getByRole("button", { name: "Hoy" }).click();
    await page.locator(".nav").getByRole("button", { name: "Resolver" }).click();
    await page.locator(".challenge", { hasText: "Precisión perfecta" }).getByRole("button", { name: "Empezar" }).click();
    await page.locator(".code-panel").waitFor();
    await focusPractice(page);
    const chFirst = (await lessonText(page)).trimStart()[0];
    await page.keyboard.insertText(chFirst === "x" ? "y" : "x"); // fuerza Fallos: 1 con sesión reiniciada a 0 pulsaciones
    await page.getByText("Fallos: 1").waitFor();
    await page.getByRole("button", { name: "Salir del desafío" }).click();
    ok(await page.getByText("¿Salir del desafío?").isVisible(), "M6: Salir del desafío tras fallo en Precisión perfecta pide confirmación");
    await page.getByRole("button", { name: "Seguir practicando" }).click();
    await page.evaluate(() => { location.hash = "#/ajustes"; });
    ok(await page.getByText("¿Salir del desafío?").isVisible(), "M6: editar el hash a mano con desafío activo pide confirmación");
    await page.getByRole("button", { name: "Seguir practicando" }).click();
    await page.waitForTimeout(100);
    ok(page.url().endsWith("#/practica") && (await page.getByRole("button", { name: "Salir del desafío" }).isVisible()), "M6: cancelar edición manual del hash devuelve al desafío");
    await page.goBack();
    await page.getByText("¿Salir del desafío?").waitFor();
    await page.goBack();
    await page.waitForTimeout(100);
    await page.getByRole("button", { name: "Seguir practicando" }).click();
    await page.waitForTimeout(100);
    ok(page.url().endsWith("#/practica") && (await page.getByRole("button", { name: "Salir del desafío" }).isVisible()), "M6: cancelar tras dos Atrás restaura la entrada exacta del desafío");
    await page.getByRole("button", { name: "Salir del desafío" }).click();
    await page.getByText("¿Salir del desafío?").waitFor();
    await page.goBack();
    await page.goBack();
    await page.waitForTimeout(100);
    await page.getByRole("button", { name: "Seguir practicando" }).click();
    await page.waitForTimeout(100);
    ok(page.url().endsWith("#/practica") && (await page.getByRole("button", { name: "Salir del desafío" }).isVisible()), "M6: abrir confirmación desde la interfaz y cancelar tras dos Atrás también restaura el desafío");
    await page.getByRole("button", { name: "Salir del desafío" }).click();
    await page.getByRole("button", { name: "Sí, salir" }).click();
    await page.locator(".challenge").first().waitFor();

    // M6: doble Atrás con historial Práctica -> Desafíos -> Práctica mantiene la confirmación al caer en la primera entrada
    await page.locator(".nav").getByRole("button", { name: "Entrenar" }).click();
    await page.locator(".nav").getByRole("button", { name: "Resolver" }).click();
    await page.locator(".challenge", { hasText: "Precisión perfecta" }).getByRole("button", { name: "Empezar" }).click();
    await page.locator(".code-panel").waitFor();
    await focusPractice(page);
    const chFirst2 = (await lessonText(page)).trimStart()[0];
    await page.keyboard.insertText(chFirst2 === "x" ? "y" : "x");
    await page.getByText("Fallos: 1").waitFor();
    await page.getByRole("button", { name: "Salir del desafío" }).click();
    await page.getByText("¿Salir del desafío?").waitFor();
    await page.goBack();
    await page.waitForTimeout(100);
    await page.goBack();
    await page.waitForTimeout(100);
    ok(await page.getByText("¿Salir del desafío?").isVisible(), "M6: segundo Atrás al mismo hash (#/practica) mantiene abierta la confirmación");
    await page.getByRole("button", { name: "Seguir practicando" }).click();
    await page.waitForTimeout(100);
    ok(page.url().endsWith("#/practica") && (await page.getByRole("button", { name: "Salir del desafío" }).isVisible()), "M6: cancelar tras doble Atrás al mismo hash restaura la entrada exacta del desafío");

    // Segundo ciclo de doble Atrás + Cancelar: debe volver a restaurar la entrada 2 (#/practica del desafío), no la 0
    await page.goBack();
    await page.waitForTimeout(100);
    await page.goBack();
    await page.waitForTimeout(100);
    ok(await page.getByText("¿Salir del desafío?").isVisible(), "M6: segundo ciclo de doble Atrás también mantiene abierta la confirmación");
    await page.getByRole("button", { name: "Seguir practicando" }).click();
    await page.waitForTimeout(100);
    await page.goBack();
    await page.waitForTimeout(100);
    ok(page.url().endsWith("#/desafios") && (await page.getByText("¿Salir del desafío?").isVisible()), "M6: tras el segundo Cancelar la pila seguía en la entrada 2 (#/desafios al retroceder)");

    // Doble Atrás aterrizando en #/practica (entrada 0) y confirmar "Sí, salir": sale del desafío y remonta práctica limpia con protección activa
    await page.goBack();
    await page.waitForTimeout(100);
    ok(await page.getByText("¿Salir del desafío?").isVisible(), "M6: segundo Atrás tras restaurar sigue pidiendo confirmación");
    await page.getByRole("button", { name: "Sí, salir" }).click();
    await page.getByRole("button", { name: "Salir del desafío" }).waitFor({ state: "detached" });
    await page.getByRole("button", { name: "Guía de esta pantalla" }).waitFor();
    await focusPractice(page);
    await page.keyboard.insertText((await lessonText(page)).trimStart()[0]);
    await page.getByRole("button", { name: "Guía de esta pantalla" }).waitFor({ state: "detached" });
    await page.locator(".nav").getByRole("button", { name: "Ajustes" }).click();
    await page.getByText("¿Salir de la lección?").waitFor();
    await page.getByRole("button", { name: "Sí, salir" }).click();
    await page.getByRole("heading", { name: "Ajustes" }).waitFor();
    ok(true, "M6: confirmar 'Sí, salir' tras doble Atrás en #/practica sale del desafío y conserva la protección");

    // M5: ultima=200 consistente entre Hoy, Portada, Clase, /clase/1 explícito y URL normalizada
    await page.locator(".nav").getByRole("button", { name: "Hoy" }).click();
    await page.locator(".hoy-card").nth(2).waitFor();
    const hoyDetalle = (await page.locator(".hoy-card").nth(2).textContent()) ?? "";
    ok(/sección 2\)/.test(hoyDetalle), "M5: Hoy anuncia sección 2 cuando ultima=200");
    await page.locator(".nav").getByRole("button", { name: "Aprender" }).click();
    await page.locator(".lib-retomar-card").first().waitFor();
    ok(/Sección 2/.test((await page.locator(".lib-retomar-card").first().textContent()) ?? ""), "M5: Portada anuncia Sección 2 con ultima=200");
    await page.locator(".lib-retomar-card").first().click();
    await page.locator(".clase").waitFor();
    await page.waitForFunction(() => location.hash.endsWith("/clase/2"));
    ok(page.url().endsWith("#/biblioteca/python/clase/2"), "M5: abrir desde Portada lleva directo a sección 2");
    await page.evaluate(() => { location.hash = "#/biblioteca/python/clase/1"; });
    await page.waitForFunction(() => (document.querySelector("#clase-1")?.getBoundingClientRect().top ?? 999) < 120);
    ok(page.url().endsWith("#/biblioteca/python/clase/1"), "M5: el enlace explícito /clase/1 desplaza a #clase-1 y actualiza la URL");
    await page.evaluate(() => { location.hash = "#/biblioteca/python/clase/200"; });
    await page.waitForTimeout(100);
    ok(!page.url().endsWith("/clase/200"), "M5: hash manual con sección /clase/200 fuera de rango se normaliza");

    // L2: retorno estricto de foco en Perfil y Enter/Espacio + limpieza de tecla muerta en Calibración
    await page.locator(".avatar-btn").focus();
    await page.locator(".avatar-btn").click();
    await page.getByRole("dialog", { name: "Editar perfil" }).waitFor();
    await page.keyboard.press("Escape");
    await page.getByRole("dialog", { name: "Editar perfil" }).waitFor({ state: "detached" });
    ok(await page.evaluate(() => document.activeElement?.classList.contains("avatar-btn") === true), "L2: Editar perfil devuelve el foco exacto a .avatar-btn al cerrar con Esc");

    await page.locator(".nav").getByRole("button", { name: "Ajustes" }).click();
    await page.getByRole("button", { name: "Calibrar teclado" }).click();
    await page.getByRole("dialog", { name: "Calibrar teclado" }).waitFor();
    await page.evaluate(() => document.querySelector(".calib")?.dispatchEvent(new KeyboardEvent("keydown", { key: "Dead", code: "Quote", bubbles: true, cancelable: true })));
    await page.getByText("tecla muerta").waitFor();
    await page.getByRole("button", { name: "No lo tengo" }).focus();
    await page.keyboard.press("Space");
    ok(
      /2 de \d+/.test((await page.locator(".calib").textContent()) ?? "") &&
        Object.keys((await state(page)).settings.keymap.it ?? {}).length === 0,
      "L2: Espacio sobre 'No lo tengo' con tecla muerta pendiente omite sin calibrar",
    );
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    await page.keyboard.press("Space");
    ok(/2 de \d+/.test((await page.locator(".calib").textContent()) ?? ""), "L2: omitir limpia la tecla muerta pendiente y no salta el símbolo siguiente con Espacio");
    await page.getByRole("button", { name: "Terminar" }).focus();
    await page.keyboard.press("Space");
    await page.getByRole("dialog", { name: "Calibrar teclado" }).waitFor({ state: "detached" });
    ok(true, "L2: Espacio sobre 'Terminar' en Calibración cierra el modal");

    // M9: un evento storage atrasado con un estado viejo (incluso si readRaw falla o falta la clave) no pisa el estado actual
    await page.evaluate(() => {
      const viejo = JSON.stringify({ version: 1, lang: "rust", mode: "guided", settings: { userName: "ViejaTab", tutorialDone: true, showSplash: false } });
      window.dispatchEvent(new StorageEvent("storage", { key: "neontype:v1", newValue: viejo }));
      const origGet = Storage.prototype.getItem;
      Storage.prototype.getItem = function (k: string) {
        if (k === "neontype:v1") throw new DOMException("SecurityError");
        return origGet.call(this, k);
      };
      try {
        window.dispatchEvent(new StorageEvent("storage", { key: "neontype:v1", newValue: viejo }));
      } finally {
        Storage.prototype.getItem = origGet;
      }
    });
    await page.waitForTimeout(80);
    ok((await page.locator(".uname").textContent()) === "Juan", "M9: evento storage atrasado con lectura válida o fallida no desincroniza el estado");

    // M9: si localStorage falla al guardar el import, conserva el estado anterior y avisa error
    await page.evaluate(() => {
      const orig = Storage.prototype.setItem;
      Storage.prototype.setItem = function (k: string, v: string) {
        if (k === "neontype:v1") throw new DOMException("QuotaExceededError");
        return orig.call(this, k, v);
      };
    });
    const validBackup = JSON.stringify({ ...seedState({ lang: "python", settings: { userName: "OtroUsuario", tutorialDone: true } }) });
    await page.locator('input[type="file"][accept="application/json"]').setInputFiles({
      name: "backup.json",
      mimeType: "application/json",
      buffer: Buffer.from(validBackup, "utf8"),
    });
    await page.locator(".settings [role='status']").waitFor();
    const errText = (await page.locator(".settings [role='status']").textContent()) ?? "";
    ok(
      /No se pudo importar/i.test(errText) && (await page.locator(".uname").textContent()) === "Juan",
      "M9: si falla la escritura en localStorage al importar, conserva el estado previo e informa el error",
    );

    ok(errors.length === 0, `sección 20 (M5/M6/M9/L2) sin errores de consola${errors.length ? ": " + errors[0] : ""}`);
    await ctx.close();
  }

  // 21. Etapa 3: bienvenida resume las 5 zonas y botón "?" abre la guía contextual en cada pantalla
  {
    const { page, errors, ctx } = await open(browser, seedState({ lang: "python", settings: { tutorialDone: false } }));
    await page.locator(".tour-zones").waitFor();
    const welcomeText = (await page.locator(".tour-welcome").textContent()) ?? "";
    ok(
      ["Hoy", "Entrenar", "Aprender", "Resolver", "Progreso"].every((z) => welcomeText.includes(z)),
      "Etapa 3: la bienvenida resume las 5 zonas de la app",
    );
    await page.keyboard.press("Escape");
    await page.locator(".tour-back").waitFor({ state: "detached" });

    for (const [navLabel, hashPart, expectedKicker] of [
      ["Hoy", "#/hoy", /TIEMPO DISPONIBLE/],
      ["Aprender", "#/biblioteca", /BÚSQUEDA GLOBAL/],
      ["Resolver", "#/desafios", /ZONA RESOLVER/],
      ["Ajustes", "#/ajustes", /AJUSTES Y COPIAS/],
    ] as const) {
      await page.locator(".nav").getByRole("button", { name: navLabel }).click();
      await page.waitForFunction((part) => location.hash.startsWith(part), hashPart);
      const helpBtn = page.getByRole("button", { name: "Guía de esta pantalla" });
      await helpBtn.focus();
      await helpBtn.click();
      await page.locator(".tour-spot").waitFor();
      const cardTxt = (await page.locator(".tour-card").textContent()) ?? "";
      ok(expectedKicker.test(cardTxt), `Etapa 3: guía contextual '?' en ${navLabel} abre el foco correcto`);
      await page.keyboard.press("Escape");
      await page.locator(".tour").waitFor({ state: "detached" });
      ok(
        await page.evaluate(() => document.activeElement?.getAttribute("aria-label") === "Guía de esta pantalla"),
        `Etapa 3: cerrar la guía en ${navLabel} con Esc devuelve el foco al botón '?'`,
      );
    }

    // Etapa 3: botón "?" desaparece durante sesión de práctica activa o entrevista simulada en vivo
    await page.locator(".nav").getByRole("button", { name: "Entrenar" }).click();
    await page.locator(".code-box").waitFor();
    ok((await page.getByRole("button", { name: "Guía de esta pantalla" }).count()) === 1, "Etapa 3: '?' visible en Práctica sin pulsaciones");
    await focusPractice(page);
    await page.keyboard.insertText((await lessonText(page)).trimStart()[0]);
    await page.getByRole("button", { name: "Guía de esta pantalla" }).waitFor({ state: "detached" });
    ok(true, "Etapa 3: '?' se oculta mientras hay una lección en curso");
    await page.locator(".zone-subnav").getByRole("button", { name: "Práctica" }).click();
    await page.locator(".nav").getByRole("button", { name: "Entrenar" }).click();
    await page.waitForTimeout(100);
    ok(
      (await page.getByText("¿Salir de la lección?").count()) === 0 &&
        (await page.getByRole("button", { name: "Guía de esta pantalla" }).count()) === 0,
      "Etapa 3: pulsar la vista activa durante una lección no abre confirmación ni muestra '?'",
    );
    await page.locator(".nav").getByRole("button", { name: "Ajustes" }).click();
    await page.getByText("¿Salir de la lección?").waitFor();
    await page.getByRole("button", { name: "Seguir practicando" }).click();
    ok((await page.getByRole("button", { name: "Guía de esta pantalla" }).count()) === 0, "Etapa 3: cancelar salida a Ajustes mantiene la sesión activa sin '?'");
    await focusPractice(page);
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Guía de esta pantalla" }).waitFor();
    ok(true, "Etapa 3: '?' reaparece al reiniciar la lección");
    await page.locator(".nav").getByRole("button", { name: "Resolver" }).click();
    await page.locator(".zone-subnav").getByRole("button", { name: "Entrevistas" }).click();
    await page.getByRole("button", { name: "Empezar la entrevista" }).click();
    await page.locator(".iv-live").waitFor();
    await page.getByRole("button", { name: "Guía de esta pantalla" }).waitFor({ state: "detached" });
    await page.locator(".zone-subnav").getByRole("button", { name: "Entrevistas" }).click();
    await page.waitForTimeout(100);
    ok(
      (await page.getByText("¿Salir de la entrevista?").count()) === 0 &&
        (await page.getByRole("button", { name: "Guía de esta pantalla" }).count()) === 0,
      "Etapa 3: pulsar Entrevistas en entrevista activa no desactiva la confirmación ni muestra '?'",
    );
    await page.locator(".nav").getByRole("button", { name: "Hoy" }).click();
    await page.getByText("¿Salir de la entrevista?").waitFor();
    await page.getByRole("button", { name: "Seguir con la entrevista" }).click();
    ok(true, "Etapa 3: '?' se oculta también durante una entrevista simulada");

    ok(errors.length === 0, `Etapa 3 sin errores de consola${errors.length ? ": " + errors[0] : ""}`);
    await ctx.close();
  }

  // 22. Etapa 4: puente discreto al portfolio y copiar resumen offline en Hoy y Práctica
  {
    const { page, errors, ctx } = await open(browser, seedState({
      lang: "python",
      settings: { userName: "SecretoPrivado", tutorialDone: true },
      hoy: { "2026-11-29": { minutos: 20, hechos: ["calentamiento"] } },
    }));

    // Pie y Acerca de enlazan al portfolio con noopener noreferrer
    const footerLink = page.locator(".footer a.footer-link");
    ok(
      (await footerLink.getAttribute("href")) === "https://jcg-torino.vercel.app" &&
        (await footerLink.getAttribute("target")) === "_blank" &&
        ((await footerLink.getAttribute("rel")) ?? "").includes("noopener") &&
        ((await footerLink.getAttribute("rel")) ?? "").includes("noreferrer"),
      "Etapa 4: el enlace al portfolio en Footer abre en pestaña nueva con noopener noreferrer",
    );
    await page.locator(".nav").getByRole("button", { name: "Ajustes" }).click();
    const aboutPortfolio = page.locator(".about-links a").first();
    const aboutRepo = page.locator(".about-links a").nth(1);
    ok(
      (await aboutPortfolio.getAttribute("href")) === "https://jcg-torino.vercel.app" &&
        (await aboutRepo.getAttribute("href")) === "https://github.com/juancruzgentile/N.E.O.-type" &&
        ((await aboutPortfolio.getAttribute("rel")) ?? "").includes("noreferrer") &&
        ((await aboutRepo.getAttribute("rel")) ?? "").includes("noreferrer"),
      "Etapa 4: Acerca de enlaza portfolio y repositorio con rel seguro",
    );

    // Captura de portapapeles sin usar red
    await page.evaluate(() => {
      (window as unknown as { __copiedTexts: string[] }).__copiedTexts = [];
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: {
          writeText: async (text: string) => {
            (window as unknown as { __copiedTexts: string[] }).__copiedTexts.push(text);
          },
        },
      });
    });

    await page.locator(".nav").getByRole("button", { name: "Hoy" }).click();
    await page.locator(".hoy-share").getByRole("button", { name: "Copiar resumen" }).click();
    await page.locator(".hoy-share [role='status']").waitFor();
    const copiedHoy = await page.evaluate(() => (window as unknown as { __copiedTexts: string[] }).__copiedTexts.at(-1) ?? "");
    ok(
      copiedHoy.includes("N.E.O.-type") &&
        copiedHoy.includes("Bloques listos:") &&
        copiedHoy.split("\n").at(-1) === PORTFOLIO_URL &&
        !copiedHoy.includes("SecretoPrivado"),
      "Etapa 4: Copiar resumen en Hoy genera texto con avance y enlace al portfolio sin PII",
    );

    await page.locator(".nav").getByRole("button", { name: "Entrenar" }).click();
    await page.locator(".code-box").waitFor();
    await focusPractice(page);
    await typeLesson(page, await lessonText(page));
    await page.locator(".panel-foot").getByRole("button", { name: "Copiar resumen" }).waitFor();
    await page.locator(".panel-foot").getByRole("button", { name: "Copiar resumen" }).click();
    await page.locator(".panel-foot .hoy-copy-msg").waitFor();
    const copiedPractice = await page.evaluate(() => (window as unknown as { __copiedTexts: string[] }).__copiedTexts.at(-1) ?? "");
    ok(
      copiedPractice.includes("WPM") &&
        copiedPractice.includes("%") &&
        copiedPractice.split("\n").at(-1) === PORTFOLIO_URL &&
        !copiedPractice.includes("SecretoPrivado"),
      "Etapa 4: Copiar resumen tras completar lección incluye métricas y enlace al portfolio sin PII",
    );

    ok(errors.length === 0, `Etapa 4 sin errores de consola${errors.length ? ": " + errors[0] : ""}`);
    await ctx.close();
  }
} finally {
  await browser.close();
  server.close();
}

console.log(failed ? `\n${failed} prueba(s) fallaron` : "\nTodas las pruebas en navegador pasaron");
process.exit(failed ? 1 : 0);
