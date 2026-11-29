<div align="center">

# N.E.O.-type

**Mecanografía para programadores.** Para aprender a teclear código real más rápido: funciones, clases, enums y
algoritmos de 12 lenguajes, con un modo adaptativo que te hace practicar cada símbolo hasta que te sale solo.

![React](https://img.shields.io/badge/React-19-61dafb?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178c6?logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-7-646cff?logo=vite&logoColor=white)
![Offline](https://img.shields.io/badge/funciona-sin%20internet-2bff9a)
[![CI](https://github.com/juancruzgentile/N.E.O.-type/actions/workflows/ci.yml/badge.svg)](https://github.com/juancruzgentile/N.E.O.-type/actions/workflows/ci.yml)
[![CodeQL](https://github.com/juancruzgentile/N.E.O.-type/actions/workflows/codeql.yml/badge.svg)](https://github.com/juancruzgentile/N.E.O.-type/actions/workflows/codeql.yml)
[![Pages](https://github.com/juancruzgentile/N.E.O.-type/actions/workflows/pages.yml/badge.svg)](https://github.com/juancruzgentile/N.E.O.-type/actions/workflows/pages.yml)
![License](https://img.shields.io/badge/licencia-MIT-yellow)

▶ **[Probar N.E.O.-type online en GitHub Pages](https://juancruzgentile.github.io/N.E.O.-type/)** · [Portfolio de Juan Cruz Gentile](https://jcg-torino.vercel.app)

![Práctica](docs/practica.jpg)

</div>

## Por qué la hice

Los tutores de mecanografía entrenan palabras, pero cuando programo lo que me frena no son las palabras: son los
símbolos. `[] {} () => -> :: != &&`. Quería algo que me hiciera tipear **código de verdad**, en los lenguajes que uso,
y que insistiera con los símbolos que peor me salen hasta que dejaran de costarme. Como no encontré algo así, lo armé.

El código que aparece nunca se ejecuta: es solo para entrenar los dedos. Cada fragmento trae un título que dice qué hace,
así de paso se aprende algo.

## Qué tiene

- **12 lenguajes**: Python, JavaScript, TypeScript, Java, C#, Go, Rust, C, C++, Swift, Kotlin y PHP.
- **5 rutas Trainee** para lo que se usa todos los días: bases de datos (SQLite → MySQL → PostgreSQL → MongoDB),
  terminal Linux (Ubuntu/Mint → Debian → Fedora → CachyOS → Arch), HTML, CSS y formatos (`.env`, `requirements.txt`,
  JSON, `package.json`, YAML, Markdown).
- **Modo guiado adaptativo**: arrancás solo con `(` y `)`. Cada símbolo nuevo se practica primero con ejercicios
  dirigidos y después con funciones reales que lo usan. El símbolo que peor te sale pasa a ser el *foco* y aparece en
  todas las lecciones.
- **No regala nada**: la siguiente etapa se abre recién cuando todos tus símbolos tienen suficientes pulsaciones, la
  velocidad objetivo y la precisión mínima. Las tres cosas se pueden ajustar.
- **Código que no se repite**: ~40 conceptos × 22 entidades de dominio × variantes por lenguaje, así que salen cientos
  de funciones distintas.
- **4 teclados físicos**: italiano, inglés (EE. UU.), español (España) y español (Latinoamérica). Te muestra la tecla,
  el dedo y si hace falta Shift o AltGr para el siguiente carácter.
- **Se adapta a tu teclado real**: si escribís un símbolo con otra tecla o modificador del que espera, lo aprende solo
  mientras practicás. También lo podés calibrar de una vez desde Ajustes.
- **Modo libre y desafíos**: sprints de 30, 60 y 120 s y "precisión perfecta", con récords.
- **21 proyectos contra reloj**: programas completos para escribir de punta a punta, sangrías incluidas (Tab o
  espacios; en Go y Makefile, tabulaciones reales). Van desde una calculadora en Python hasta un tablero de tareas full
  stack con Docker, SQL, FastAPI, HTML, CSS y TypeScript. Antes del tablero hay cuatro de transición (C#, una API con
  FastAPI, Bash con Makefile y Docker), para que nada aparezca por primera vez en el último, tres de nivel medio en
  Swift, Kotlin y PHP (un conversor de unidades, una biblioteca de préstamos y un mini router) y cuatro con un framework
  (React, Django, Spring Boot y ASP.NET Core). Se desbloquean en orden y guardan tu mejor tiempo.
- **Biblioteca**: una referencia rápida de 18 temas (los 12 lenguajes, SQL, HTML, CSS, formatos, terminal Linux y Git),
  con métodos de trabajo y más de 250 comandos en nivel básico, intermedio y avanzado. Se busca en todo a la vez con `/`
  o `Ctrl+K`, sin importar los acentos. Más adelante quiero sumar IA: Claude, ChatGPT, Gemini, Codex, Cursor, OpenCode,
  Antigravity y Hermes. Cada ejemplo dice si es un programa completo (se copia a un archivo y corre) o un fragmento,
  y muestra de dónde sale (un link a la documentación oficial), desde qué versión funciona y cuándo lo revisé.
- **Una sección secreta**: hay algo en la Biblioteca que no aparece en ningún lado hasta que te lo ganás. No da
  pistas en el menú ni en la búsqueda. Lo único que te digo es que tiene que ver con terminar rutas y proyectos.
- **Practicar y repasar**: cada ejemplo de la Biblioteca tiene un botón **Practicar este ejemplo** que lo convierte en
  una lección corta. Lo que practicás entra en tu repaso y vuelve cada tanto, mezclado con las lecciones normales: si
  te sale bien tarda más en volver (1, 3, 7, 15 y 30 días) y si fallás vuelve al día siguiente.
- **Entrevistas**: casi 300 preguntas de entrevista técnica y de conducta, de los 12 lenguajes, SQL, HTML, CSS, Git,
  terminal, algoritmos y trabajo en equipo, cada una con su explicación y su fuente. Hay tres partes: un **banco** para
  estudiarlas con buscador y filtros; **práctica**, que corrige al instante y manda lo que fallás a un repaso
  espaciado; y una **entrevista simulada** con reloj, sin pistas y sin volver atrás, que termina en un informe con tu
  nota y lo que te conviene repasar. Las preguntas de «¿qué imprime?» se corren de verdad en los tests, para que la
  respuesta marcada sea la correcta.
- **Ejercicios de memoria** (en Desafíos): leés una consigna, por ejemplo «deshacé el último commit sin perder los
  cambios», y escribís el comando o el código sin verlo. Hay 60, de Git, terminal Linux, SQL, Python y JavaScript, en
  tres niveles que se abren en orden. Se aceptan varias respuestas. Los detalles de estilo pasan con un aviso; un error
  que cambia lo que hace el comando no te deja avanzar, pero te dice qué revisar y te da una pista.
- **Atajos de editor** (en Desafíos): un editor de práctica donde tenés que llegar a un texto objetivo usando los
  atajos de **Vim** (movimientos, `dw`, `ci"`, `3dd`, `.` …) o de **VS Code** (mover, duplicar, comentar y borrar
  líneas, saltar por palabras…). Son 24 ejercicios; cada uno tiene una cantidad de teclas para sacar las tres
  estrellas y se guarda tu mejor marca. Los atajos de VS Code siguen los de Linux/Windows o los de Mac, según lo que
  elijas en Ajustes. Los que el navegador no deja usar (Ctrl+W, Ctrl+T, Ctrl+N…) están en una lista aparte.
- **Estadísticas**: evolución de velocidad y precisión, mapa de calor del teclado y calendario de práctica.
- **Música generativa**: 7 estaciones (lo-fi, lluvia, synthwave, espacio, zen, jazz y foco) que se sintetizan en vivo
  con Web Audio, sin archivos ni licencias de por medio, así que nunca suenan igual. También podés cargar tus propias
  canciones y quedan guardadas en el navegador.
- **Interfaz con vida**: teclado flotante, fondo de partículas que late con la música, chispas de la tecla al código,
  brillo según tu racha y una animación cada vez que desbloqueás un símbolo. Todo se puede apagar desde Ajustes, y si
  tu sistema pide reducir el movimiento, la app lo respeta.
- **Logros y temas**: 27 logros con insignias y 6 temas de color (Cyber, Neón, Synthwave, Matrix, Tokio noche y
  Claro). La estética es cyberpunk, pero sin sacrificar la legibilidad del código.
- **Tu perfil y menú principal**: pantalla de inicio con efecto de cartel de neón, tu nombre y tu foto (o uno de los 12
  avatares que trae), y un menú para ir a cada sección. El botón Menú te devuelve ahí, después de confirmar.
- **Tutorial de bienvenida**: un mensaje inicial y un recorrido corto por la pantalla de práctica. Se maneja con el
  teclado y se puede repetir desde Ajustes.
- **100 % offline**: funciona tanto desde el único `NeonType.html` (se abre con doble clic) como desde su [versión web en GitHub Pages](https://juancruzgentile.github.io/N.E.O.-type/) (`dist-web/`, instalable con Service Worker para usarla sin internet). Tu progreso queda en tu navegador.

<table>
  <tr>
    <td><img src="docs/lenguajes.jpg" alt="Elegir lenguaje" /></td>
    <td><img src="docs/rutas.jpg" alt="Ruta de símbolos" /></td>
  </tr>
  <tr>
    <td align="center">Elegí un lenguaje</td>
    <td align="center">Ruta de símbolos según tu teclado</td>
  </tr>
  <tr>
    <td><img src="docs/estadisticas.jpg" alt="Estadísticas" /></td>
    <td><img src="docs/logros.jpg" alt="Logros" /></td>
  </tr>
  <tr>
    <td align="center">Estadísticas y mapa de calor</td>
    <td align="center">Logros</td>
  </tr>
</table>

![Temas](docs/temas.jpg)

<p align="center"><img src="docs/inicio.jpg" alt="Pantalla de inicio" width="760" /></p>

## Empezar

La forma más rápida es abrir la [versión web en GitHub Pages](https://juancruzgentile.github.io/N.E.O.-type/) directo en el navegador, sin instalar nada (y podés guardar toda la Biblioteca offline desde **Ajustes**).

Si preferís compilarlo en tu máquina, requiere [Node.js](https://nodejs.org). Te recomiendo una versión LTS con soporte, como Node 24 o 26. El mínimo es 22.12, porque lo exige Vite 7. Node 20
todavía lo compila, pero ya no recibe parches de seguridad, así que no lo cuento como soportado.

```bash
git clone https://github.com/juancruzgentile/N.E.O.-type.git
cd N.E.O.-type
npm ci             # instala exactamente lo del lockfile, sin scripts de instalación
npm run build      # genera NeonType.html (autocontenido) y dist-web/ (PWA para la web)
```

Abrí `NeonType.html` con doble clic. Para desarrollar con recarga en caliente: `npm run dev`.

Si no querés usar la terminal, tenés estos scripts:

| | Windows | Linux |
| --- | --- | --- |
| Construir | `construir.bat` | `./construir.sh` |
| Abrir | `iniciar.bat` | `./iniciar.sh` |
| Desarrollo | `desarrollo.bat` | `./desarrollo.sh` |

### Scripts

| Comando | Qué hace |
| --- | --- |
| `npm run dev` | Servidor de desarrollo |
| `npm run build` | Typecheck + build de un solo archivo (`dist/index.html` → `NeonType.html`) + build web en `dist-web/` |
| `npm run check` | Genera miles de fragmentos y verifica que ninguno use símbolos fuera de la ruta de su lenguaje |
| `npm test` | Corre todas las pruebas de abajo |
| `npm run test:logic` | Progreso, desbloqueos, logros, resaltado, canciones guardadas, ejercicios de memoria y atajos de editor |
| `npm run test:regression` | Tests de regresión: motor de sesiones, copias de seguridad, conceptos, música y modo calmo |
| `npm run test:security` | Tests de validación de datos y de la Content Security Policy del build |
| `npm run test:examples` | Revisa la sintaxis de los ejemplos de la Biblioteca con el parser de cada lenguaje |
| `npm run test:fuentes` | Que cada ejemplo de la Biblioteca tenga su fuente oficial (con `FUENTES_RED=1` abre cada link) |
| `npm run test:preguntas` | El banco de preguntas de entrevista: estructura y, en las de «¿qué imprime?», que el código dé la respuesta marcada |
| `npm run test:projects` | Compila los proyectos y corre sus pruebas, para que el código que se escribe funcione de verdad |
| `npm run test:generated` | Compila el código que generan C, C++, Swift, Kotlin y PHP con su compilador real |
| `npm run test:e2e` | La app en un Chromium real (requiere `npm run build` y, una vez, `npx playwright-core install --only-shell chromium`) |
| `npm run audit` | Auditoría de vulnerabilidades y firmas de las dependencias |

## Cómo funciona el modo guiado

1. Cada pulsación registra el tiempo desde la anterior y si fue correcta al primer intento.
2. Por símbolo se guarda una media exponencial del tiempo y la precisión de los últimos 50 intentos.
3. Un símbolo está **dominado** cuando tiene el mínimo de muestras, alcanza la velocidad objetivo y supera la precisión mínima.
4. Con todos los símbolos desbloqueados dominados, se abre la siguiente etapa de la ruta del lenguaje.
5. El generador elige fragmentos que usen **solo** símbolos desbloqueados y que contengan el símbolo foco.

## Rutas Trainee

Además de los lenguajes, hay rutas para las herramientas de todos los días. En vez de símbolos, avanzan por
**escalones** ordenados por dificultad:

| Ruta | Escalones |
| --- | --- |
| Bases de datos | SQLite → MySQL → PostgreSQL → MongoDB |
| Terminal Linux | Ubuntu / Mint → Debian → Fedora → CachyOS → Arch Linux |
| HTML | Estructura → Listas y tablas → Formularios → Semántica → Head y recursos |
| CSS | Selectores y color → Modelo de caja → Flexbox → Grid → Responsive → Variables y animación |
| Formatos | .env → requirements.txt → JSON → package.json → YAML → Markdown |

1. Cada escalón suma temas nuevos. En bases de datos y terminal, lo aprendido antes se practica también en el motor o la
   distribución nueva (un upsert se escribe distinto en SQLite, MySQL, PostgreSQL y MongoDB; instalar un paquete,
   distinto en Ubuntu, Fedora y Arch).
2. Cerca de dos tercios de las lecciones van al escalón más débil y el resto repasa los anteriores.
3. Un escalón está **dominado** cuando tus últimas 3 lecciones en él promedian la velocidad objetivo y la precisión mínima.
4. Con todos los escalones desbloqueados dominados, se abre el siguiente.
5. En el modo libre se elige el motor de base de datos o la distribución con un selector.

<table>
  <tr>
    <td><img src="docs/trainee-ruta.jpg" alt="Ruta de bases de datos por escalones" /></td>
    <td><img src="docs/trainee-practica.jpg" alt="Lección de SQL en PostgreSQL" /></td>
  </tr>
</table>

## Estructura

```
src/
├── data/
│   ├── curriculum.ts    # orden de desbloqueo de símbolos por lenguaje
│   └── layouts.ts       # teclados IT / US / ES / LATAM y ajuste al teclado real del usuario
├── gen/
│   ├── base.ts          # vocabulario de dominio, nombres (snake/camel/Pascal), español
│   ├── concepts.ts      # conceptos y sus títulos
│   ├── lang/            # un generador por lenguaje (jsts.ts sirve para JavaScript y TypeScript)
│   ├── drills.ts        # ejercicios de símbolos
│   └── index.ts         # elige fragmentos según los símbolos permitidos
├── tracks/
│   ├── types.ts         # estructura de una ruta Trainee (escalones, temas, variantes)
│   ├── sql.ts           # bases de datos: SQLite, MySQL, PostgreSQL y MongoDB
│   ├── linux.ts         # terminal por distribución
│   ├── web.ts           # HTML y CSS
│   ├── formats.ts       # .env, requirements.txt, JSON, package.json, YAML y Markdown
│   └── index.ts         # registro de rutas y elección de ejercicios
├── projects/
│   └── projects.ts      # los 21 proyectos (archivos, sangría de cada uno y orden de desbloqueo)
├── library/
│   ├── types.ts         # estructura de un tema: resumen, datos, métodos de trabajo y entradas por nivel
│   ├── <tema>.ts        # contenido de cada lenguaje o herramienta (web.ts: HTML y CSS; tools.ts: formatos, Linux y Git)
│   ├── frameworks.ts    # la sección oculta: React, FastAPI, Django, Spring Boot y ASP.NET Core
│   ├── frameworks-moviles.ts  # SwiftUI, Jetpack Compose y Laravel, cada uno con su proyecto
│   ├── unlock.ts        # cuándo se abre cada framework (ruta del lenguaje + el proyecto de ese framework)
│   ├── search.ts        # búsqueda sin acentos, por relevancia
│   └── index.ts         # orden de los temas y la sección Próximamente
├── interview/
│   ├── bank/            # el banco de preguntas de entrevista, un archivo por área
│   ├── engine.ts        # arma la entrevista, corrige y lleva el repaso de las falladas
│   └── catalogo.ts      # áreas, puestos y niveles
├── recall/
│   ├── exercises.ts     # los ejercicios de memoria, por tema y nivel
│   └── check.ts         # corrige la respuesta: qué es un detalle de estilo y qué es un error
├── review/
│   └── review.ts        # repaso espaciado de lo practicado en la Biblioteca
├── shortcuts/
│   ├── buffer.ts        # el texto y el cursor del editor de práctica
│   ├── vim.ts           # modos, operadores, movimientos y objetos de texto de Vim
│   ├── vscode.ts        # atajos de VS Code (Linux/Windows y Mac)
│   └── exercises.ts     # los ejercicios de atajos y sus estrellas
├── engine/
│   ├── session.ts       # procesa cada pulsación (y las sangrías escritas a mano de los proyectos)
│   ├── stats.ts         # estadísticas, foco, desbloqueo, elección de lección
│   ├── achievements.ts  # los 27 logros
│   └── totals.ts        # totales de todo el historial
├── audio/
│   ├── music.ts         # motor de música generativa (instrumentos, estaciones, secuenciador)
│   └── tracks.ts        # canciones del usuario en IndexedDB
├── fx/fx.ts             # efectos sobre el DOM con Web Animations API (sin re-render de React)
├── sanitize.ts          # validación estricta de datos importados y guardados
└── components/          # interfaz en React
```

### Rendimiento

En una app de mecanografía la latencia importa más que cualquier efecto, así que las animaciones de cada pulsación
se aplican directo sobre el DOM, el fondo se dibuja en un canvas limitado a ~30 fps que se pausa con la pestaña
oculta, y los movimientos continuos usan solo `transform` y `opacity`. Los ciclos de las auroras (31, 43 y 59 s) y del
teclado (13, 17 y 23 s) son números primos para que las capas casi nunca vuelvan a coincidir.

## Cómo la hice

N.E.O.-type la armé con [Claude Code](https://claude.com/claude-code), el asistente de programación de Anthropic.
Las ideas, qué entra y qué no, cómo se tiene que sentir y probarla son cosa mía; buena parte del código y de los
textos la fue escribiendo Claude Code a partir de lo que yo le pedía y le corregía. Después de cada tanda de cambios
le hago auditar el proyecto entero, y lo que aparece queda anotado en `correcciones.txt` y en el
[CHANGELOG](CHANGELOG.md).

## Privacidad y seguridad

- **100 % local**: sin servidor, sin cuentas y sin telemetría. El progreso, el perfil y tus canciones quedan solo en
  tu navegador.
- **Sin red**: la Content Security Policy del build prohíbe cualquier conexión, así que ningún dato puede salir de
  tu equipo.
- **Datos validados**: las copias de seguridad importadas se reconstruyen campo por campo con una lista blanca.
- **Cadena de suministro cuidada**: dependencias mínimas y fijadas, instalación sin scripts, auditoría, CodeQL y
  Dependabot.

Detalles y cómo reportar un problema: [SECURITY.md](SECURITY.md). Historial de cambios: [CHANGELOG.md](CHANGELOG.md).

## Contribuir

Si querés sumar algo (un lenguaje, conceptos, un teclado o mejoras en la interfaz), bienvenido.
Antes mirá [CONTRIBUTING.md](CONTRIBUTING.md).

## Licencia

[MIT](LICENSE) © Juan Cruz Gentile. Las dependencias y fuentes incluidas tienen sus propias licencias: ver
[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

Los nombres de los lenguajes son marcas de sus titulares y se usan solo para identificarlos; los emblemas son diseños
propios. La idea de la práctica adaptativa la saqué de [keybr.com](https://www.keybr.com), pero N.E.O.-type es una
implementación independiente: no usa su código ni su diseño.
