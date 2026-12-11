# Athletics Pro — PLAN V4 (Fase 1: auditoría y plan de diseño)

> **Estado:** plan escrito, sin código modificado. Rama `mejora-v4` (base `origin/main`
> `f50d4de`, incluye mejora-v2 y mejora-v3 diseño limpio). **No se ha hecho commit,
> no se ha tocado GitHub, no se ha modificado ningún archivo de la app.**
> Fecha del plan: 2026-12-11.
>
> **Alcance de v4:** reestructurar la navegación (sobre todo Gimnasio: Rangos separado
> de Entrenar e Historial) y aplicar el estilo de la vista previa a TODA la app,
> sin quitar ni una función y sin tocar Firebase.

---

## 1. Auditoría del estado actual

### 1.1 Archivos

| Archivo | Líneas | Estado |
|---|---|---|
| `Index.html` | 1.155 | 7 secciones, Tailwind CDN + Chart.js + Lucide + Google Fonts (Barlow, Barlow Condensed, Inter). Bloque `<style>` propio (~140 líneas) que **duplica** tokens de `styles.css` + animación cromática olímpica |
| `app.js` | 3.728 | 1 clase `AthleticsApp` + `ArcadeEngine` + `SoundManager` + helpers. Módulo ES (`type="module"`), Firebase por CDN |
| `styles.css` | 264 | Tokens ya copiados de la vista previa (ronda 3); re-tematiza utilidades oscuras a claras con `!important` |
| `manifest.json` | 18 | `background_color #eef1ec`, `theme_color #5da400`, icono SVG rayo ámbar; `id` + `scope` añadidos en v2 |
| `sw.js` | 33 | Caché `athletics-pro-v2`, solo 4 archivos locales; Firebase/CDN siempre por red |
| `MEJORA-V2.md` | 327 | Documenta v2 (edición, backup, buscadores, resumen semanal, SW, toasts). Verificado: 116 IDs usados, 0 faltantes en v2 |

### 1.2 Estructura actual de pestañas (7)

Navegación superior: píldoras con scroll horizontal (`overflow-x-auto`). Navegación
inferior móvil fija (`#mobile-bottom-nav`, `md:hidden`, `grid-cols-7`, etiquetas de 9 px,
muy apretada). Ambas sincronizadas en `switchTab()`.

| Pestaña | ID sección | Contenido |
|---|---|---|
| **Dashboard** | `tab-dashboard` | 4 tarjetas de estadísticas (`stat-esp`, `stat-lanz-count`, `stat-comp`, `stat-pb-count`); mapa de consistencia 12 semanas (`dash-consistency-heatmap`, `dash-active-days`); resumen semanal (`dash-weekly-summary`); **copia de seguridad** (`exportBackup`, `importBackupFile`, `backup-file-input`); gráfica doughnut `dashDoughnutChart` (carga mensual); radar `dashRadarChart` (distribución 4 áreas); lista de PB (`pb-summary-list`, `filter-dashboard`) |
| **Trabajo Específico** | `tab-especifico` | Formulario `form-especifico` (`esp-fecha`, `esp-disciplina`, `esp-rpe`, `esp-contenido`, `esp-notas`); buscador `filter-especifico`; historial `lista-especifico` |
| **Gimnasio & Rangos** | `tab-gimnasio` | **6 bloques mezclados** (ver 1.3) |
| **Test Mensual** | `tab-tests` | Gráfica `testChart` + filtro `test-chart-filter-name`; selector de tipo (`btn-tipo-gym` / `btn-tipo-lanz`, `setTestType`); `form-test-gym` (`test-gym-ejercicio-search`, `test-gym-ejercicio`, `test-gym-peso`, `test-gym-reps`); `form-test-lanz` (10 intentos en `intentos-lanz-container`); buscador `filter-tests`; `lista-tests` |
| **Competiciones & PBs** | `tab-competiciones` | Lista de PB (`comp-pb-list`); gráfica `compChart` + filtro `comp-chart-filter-disc`; `form-competicion` (`comp-fecha`, `comp-nombre`, `comp-disciplina`, `comp-resultado`, `comp-notas`, `container-viento`, `container-intentos`, `container-progresion`, `container-combinadas`); buscador `filter-competiciones`; `lista-competiciones` |
| **Arcade Athletics** | `tab-arcade` | `gameCanvas` (800×320); 3 juegos (`btn-mode-sprint` / `javelin` / `longjump`, `arcade.selectGame`); instrucciones (`arcade-instructions`); botones táctiles `btn-touch-left` / `btn-touch-action` / `btn-touch-right`; reinicio (`arcade.resetGame`) |
| **Ranking Global** | `tab-ranking` | Selectores `ranking-tipo` / `ranking-subtipo` / `ranking-temporada`; tabla `ranking-table-body` |

Globales (fuera de pestañas): modal de login (`auth-modal`, `auth-form`, `tab-login`,
`tab-register`), modal de resumen de entreno (`workout-summary-modal`), barra de descanso
(`rest-timer-bar`, `rest-timer-display`, `rest-timer-exercise`, `rest-timer-progress`,
`btn-rest-pause`), toasts (`toast-container`), botón instalar PWA (`btn-install-pwa`),
cabecera con usuario (`user-email-display`, `app.logout()`, `app.cambiarUsername()`).

### 1.3 Gimnasio hoy: 6 bloques en una sola pantalla (el problema)

Dentro de `#tab-gimnasio`, en este orden:

1. **Panel de Rangos** — insignia global (`gym-global-rank-badge`, `gym-global-rank-title`,
   `gym-global-rank-sub`), peso corporal (`gym-bodyweight-input`, `updateBodyweight()`),
   botón **Nuevo Ejercicio** (`app.crearNuevoEjercicio()`), rangos por grupo muscular
   (`gym-muscle-ranks-grid`) y por ejercicio (`gym-exercise-ranks-grid`).
2. **Entrenamiento en vivo** — aviso de borrador (`gym-draft-banner`, `gym-draft-text`,
   `restoreGymDraft` / `discardGymDraft`), lanzador pre-entreno (`gym-preworkout-launcher`,
   `gym-pre-routine-select`, `startGymWorkout()`), espacio activo (`gym-active-workspace`:
   `gym-session-timer`, `gym-live-sets-count`, `gym-live-volume`, `gym-live-time`,
   `gym-routine-select`, `form-gym` con `gym-fecha` / `gym-nombre` / `gym-default-rest`,
   `gym-ejercicios-container`).
3. **Top Global de Gimnasio** — `gym-top-exercise-select`, `gym-top-sort-select`,
   tabla `gym-top-table-body` (`renderGymTopGlobal()`, caché 60 s de toda la colección).
4. **Calculadora % 1RM + discos** — `calc-bar-weight`, `calc-ejercicio-select`,
   `calc-1rm-info`, `calc-pct-slider` / `calc-pct-display` / `setCalcPct()`,
   `calc-kilos-result`, `calc-plates-text`, `calc-barbell-visual`
   (`actualizarCalculadoraSlider()`, `renderBarbellPlates()`).
5. **1RM Base + gráfica** — `rm-config-list` (`renderRMConfig()`); `gym-chart-filter` +
   `gymProgressionChart`.
6. **Historial** — `filter-gym`, `lista-gym`.

Consecuencia: para entrenar hay que bajar pasando por rangos, Top Global y calculadora;
para ver un rango hay que bajar pasando por el entreno. Todo está, pero nada está a mano.

### 1.4 Datos y lógica que NO se tocan

- `firebaseConfig` intacta (proyecto `athleticstracker-15125`); colección
  `atletismo_users`, un documento por `userId`; `loadUserData()` / `saveToCloud()`
  con payload `{userId, userEmail, ...this.data}`.
- Campos: `userName`, `bodyWeight`, `especifico[]`, `gym[]`, `tests[]`,
  `competiciones[]`, `rmBase{}`, `ejerciciosCatalogo[]`, `customRoutines[]`,
  `arcadeRecords{}`. Sin campos nuevos obligatorios.
- Estado solo en memoria: `this.filters`, `this.editing`, `this._gymTopCache`,
  `_customGroups` (localStorage, clave `EXERCISE_GROUPS_KEY`).
- `app.js` expone `window.app` y `window.arcade`; ~46 `onclick` en `Index.html`
  (`app.*`, `arcade.*`, `document.getElementById('backup-file-input').click()`).
- 121 IDs distintos referenciados con `getElementById` en `app.js` (inventario
  completo en §6.1). `renderAll()` vuelve a pintar todo y llama a
  `safeCreateIcons()` al final (los iconos Lucide de contenido dinámico dependen
  de esa llamada, que también se hace en `updateRestTimerUI`,
  `agregarEjercicioGym`, `buildSerieRowHTML`, etc.).

---

## 2. Estilo extraído de la vista previa

Artefacto **"Athletics Pro - Vista previa mejora-v2"**, slug
`athletics-pro-vista-previa-mejora-v2`.

> Nota de método: la herramienta `artifact.inspect` no está disponible en este
> subagente (el espacio de nombres `artifact` solo expone `restore` / `share` /
> `unshare`), así que la vista previa se inspeccionó leyendo su fuente directamente
> en disco (`~/workspace/ts-spaces/athletics-pro-vista-previa-mejora-v2/index.html`,
> 2.288 líneas, versión viva v3). El estilo que sigue es literal de ese archivo.

### 2.1 Tokens (claro / oscuro con `prefers-color-scheme`)

| Token | Claro | Oscuro |
|---|---|---|
| `--bg` | `#eef1ec` | `#0b0f0c` |
| `--bg-2` | `#e3e9e1` | `#10150f` |
| `--surface` | `#ffffff` | `#161c17` |
| `--surface-2` | `#f4f7f2` | `#1c241d` |
| `--ink` | `#131a15` | `#edf3ea` |
| `--ink-2` | `#4c5a50` | `#a9b8a6` |
| `--ink-3` | `#84917f` | `#71816f` |
| `--line` | `#d8ded2` | `#2a352b` |
| `--accent` | `#5da400` | `#8fd41e` |
| `--accent-strong` | `#4c8a00` | `#a8e635` |
| `--accent-soft` | `#e6f3cf` | `#243512` |
| `--volt` | `#c6f24e` | `#c6f24e` |
| `--danger` / `--danger-soft` | `#c93a2e` / `#fbe9e6` | `#ff7a6b` / `#3a1d19` |
| `--gold` | `#b98a12` | `#e8bc45` |
| `--shadow` | `0 10px 30px rgba(19,26,21,.10)` | `0 10px 30px rgba(0,0,0,.45)` |
| `--radius` | `18px` | — |
| `--tabbar-h` | `60px` (altura barra inferior) | — |

Diferencias pequeñas con el `styles.css` actual (ronda 3): el oscuro de la app usa
`--ink-2 #aab5a2`, `--ink-3 #7d8a7c`, `--line #2c3a2e`, `--accent-soft #243512`
(igual) y `--bg-2 #10160f`; alinear con los valores exactos de la tabla en v4.
El fondo claro lleva además un degradado radial suave (`radial-gradient(1100px 480px
at 85% -120px, var(--bg-2), transparent 70%)` sobre `var(--bg)`).

### 2.2 Tipografía

- **Cuerpo:** Barlow 400/500/600/700 (la vista previa NO carga Inter; la app real sí
  la carga — ver §5, decisión: mantenerla solo como fallback).
- **Títulos, cifras y etiquetas:** Barlow Condensed 500/600/700, mayúsculas,
  `letter-spacing .03–.05em`. Títulos de sección `1.45rem`; nombre de ejercicio
  `1.35rem`; cifras grandes (reloj, donut) `2–2.3rem`; números tabulares
  (`font-variant-numeric: tabular-nums`) en cronómetros y resultados.
- Jerarquía: título de sección → subtítulo en `--ink-2` (`.95rem`) → tarjeta.

### 2.3 Componentes (medidas literales de la vista previa)

- **Contenedor:** `max-width 1060px`, padding lateral `16px` (hoy la app usa
  `1400px`; v4 lo baja a 1060 para igualar la vista previa y mejorar lectura).
- **Tarjeta (`.card`):** superficie blanca, borde 1 px `--line`, radio `18px`,
  padding `16px`, `margin-top 12px`; sombra solo en bloques de ejercicio.
- **Pestañas (sub-navegación):** `position: sticky; top: 0`, píldoras `999px`,
  `min-height 48px`, `font-weight 700`, `font-size .95rem`, fondo superficie /
  texto `--ink-2`; **activa: fondo `--ink`, texto `--bg`** (en oscuro: fondo
  `--volt`, texto `#131a15`).
- **Navegación principal (píldoras escritorio):** `min-height 46px`, radio `999px`;
  **activa: fondo `--accent`, texto blanco** (en oscuro: texto `#131a15`).
- **Barra inferior móvil:** fija, fondo superficie, borde superior `--line`,
  altura `60px` + `safe-area-inset-bottom`; botones `flex: 1`, icono `1.15rem` +
  etiqueta `.78rem` negrita; **activa: color `--accent-strong`** (hoy la app usa
  ámbar `text-amber-400` — cambiar).
- **Botones:** base `min-height 50px`, radio `14px`, padding `12px 20px`, negrita
  `1rem`. Primario: fondo `--accent`, texto blanco (oscuro: texto `#131a15`).
  Fantasma: superficie + borde `--line`. Peligro: fondo `--danger-soft`, texto
  `--danger`. Pequeño: `44px` / radio `12px`. Grande (`btn-big`): ancho 100%,
  padding `20px`, `1.15rem`, Condensed mayúsculas.
- **Formularios:** etiqueta `.8rem` negrita mayúsculas `--ink-2`, `letter-spacing
  .05em`; campo: fondo `--surface-2`, borde `--line`, radio `12px`, padding
  `11–13px`, `1rem`, `min-height 48px`. Buscador: `min-height 52px`, radio `14px`,
  icono lupa a la izquierda (padding-left `44px`).
- **Tarjeta de ejercicio:** superficie, radio `18px`, padding `16px`, sombra.
  Nombre en Condensed `1.35rem` mayúsculas. Chips: `.74rem` mayúsculas, píldora
  `999px`, fondo `--surface-2`; chip de tiempo: fondo `--accent-soft`, texto
  `--accent-strong`. Botón icono `44×44px`, radio `12px`.
- **Filas de series:** rejilla `34px 1fr 1fr 52px` (tiempo: `34px 1fr 1.35fr 52px`);
  inputs `48px`, radio `12px`, centrados, negrita; check `52×48px`; serie
  completada: fondo `--accent-soft` y check con fondo `--accent` (texto blanco;
  oscuro: `#131a15`). Botón añadir serie: borde discontinuo; añadir ejercicio:
  borde discontinuo `--accent`, fondo `--accent-soft`, `min-height 56px`.
- **Rangos:** rejilla 1 col → 2 col a partir de 720 px. Nombre Condensed `1.3rem`
  mayúsculas; 1RM en `--ink-2` con cifra fuerte. Insignia (pill `10px`):
  Hierro `#6d6d6d`, Bronce `#a06a35`, Plata `#7d93a8`, Oro `#c1930d`, Platino
  `#2f9e8f`, Diamante `#3d8bfd`, sin rango: superficie punteada. Barra de progreso:
  pista `10px`, radio `999px`, fondo `--surface-2` + borde `--line`; relleno
  **degradado `90deg, var(--accent) → var(--volt)`**. Animación PR (`pr-flash`,
  halo verde) con `prefers-reduced-motion` que la desactiva.
- **Círculo de porcentajes (donut):** caja `132px`, cifra central Condensed `2rem`,
  leyenda `.72rem` mayúsculas `--ink-2`; anillo con arco en `--accent`/`--volt`.
- **Barra de descanso:** fija, centrada, `width min(1060px, 100% - 24px)`,
  `bottom` por encima de la barra inferior (`tabbar-h + safe-area + 12px`),
  fondo `--ink` / texto `--bg` (oscuro: fondo `--volt` / texto `#131a15`),
  radio `20px`, padding `14px 16px`; al terminar: fondo `--accent`, texto blanco.
  Tiempo Condensed `2.3rem`; botones píldora `999px` con borde `currentColor`;
  pista de progreso `6px`; presets en fila.
- **Toast:** fijo arriba centrado, píldora `999px`, fondo `--ink` / texto `--bg`
  (oscuro: `--volt` / `#131a15`), padding `12px 20px`, negrita. (Hoy la app lo
  tiene abajo a la derecha como tarjeta — cambiar a este modelo: arriba no tapa
  la barra inferior ni la barra de descanso.)
- **Modal de resumen:** tarjeta radio `24px`, padding `24px 20px`, máx `480px`;
  estadísticas en rejilla 2 col, celdas `--surface-2` radio `14px`, cifra
  Condensed `1.6rem`; lista de PR con fondo `--accent-soft`, radio `12px`.
- **Selector de ejercicio (picker):** hoja inferior (`bottom-sheet`) radio
  `24px` arriba, `max-height 88dvh`; en escritorio, modal centrado radio `24px`.
  Buscador arriba; grupos como títulos Condensed mayúsculas con línea; cada
  ejercicio es una fila `min-height 54px`, radio `14px`, con `+` en
  `--accent-strong`. (Hoy la app usa un `<select>` con `optgroup` — ver §4.5.)
- **Gráficas:** barras con degradado vertical `--volt → --accent`; leyenda con
  puntos de color; texto Barlow `12px` en `--ink-2`. Donut y barras son SVG
  propios en la vista previa; en la app real son Chart.js (ver §4.6).
- **Accesos rápidos (Inicio):** rejilla 2 col → 4 col a partir de 720 px; botones
  `min-height 64px`, radio `18px`, título negrita + subtítulo `.8rem` en
  `--ink-2`.
- **Foco visible:** `outline 3px solid var(--accent); outline-offset 2px;
  border-radius 8px` (hoy la app usa 2 px — subir a 3 px).
- **Tira semanal (Inicio):** 3 celdas, superficie, radio `18px`, padding
  `12px 14px`; cifra Condensed `1.7rem`; delta positivo en `--accent-strong`.

---

## 3. Estructura nueva propuesta

### 3.1 Principio

La vista previa ya modela la estructura: **8 vistas principales** (Inicio,
Específico, Gimnasio, Tests, Competiciones, Arcade, Ranking, Copia de seguridad)
y **3 sub-vistas en Gimnasio** (Entreno / Rangos / Historial). v4 adopta ese modelo
y lo completa con lo que la vista previa no tenía: **Top Global** (4.ª sub-vista
de Gimnasio) y la **Calculadora / 1RM** (dentro de Entreno). No se borra ninguna
sección; solo se mueve y se agrupa.

### 3.2 Navegación principal (8 pestañas)

| # | Pestaña | Etiqueta | Sub-vistas | Justificación (1 línea) |
|---|---|---|---|---|
| 1 | `dashboard` | **Inicio** | — | Nombre que usa la vista previa; "Inicio" se entiende mejor que "Dashboard" en el móvil. |
| 2 | `especifico` | **Específico** | — | Se mantiene tal cual: es una de las secciones de uso diario. |
| 3 | `gimnasio` | **Gimnasio** | Entrenar / Rangos / Historial / Top | Es la sección que pedía el cambio; ver 3.3. |
| 4 | `tests` | **Tests** | — | Se mantiene: gráfica + formulario + historial ya están bien agrupados. |
| 5 | `competiciones` | **Competiciones** | — | Se mantiene; la etiqueta pierde "& PBs" porque los PB ya viven también en Inicio. |
| 6 | `arcade` | **Arcade** | — | Se mantiene: es ocio, separado del entrenamiento para no mezclarlo. |
| 7 | `ranking` | **Ranking** | — | Se mantiene: es el ranking de atletismo (marcas), distinto del Top de gimnasio. |
| 8 | `copia` *(nueva)* | **Copia de seguridad** | — | Sale del Dashboard a su propia pestaña, como en la vista previa: es una utilidad global, no contenido del resumen, y así se encuentra sin buscar. |

- **Barra superior (escritorio y móvil):** las 8 píldoras con scroll horizontal,
  como hoy; la activa en verde `--accent` (modelo de la vista previa), no en tinta.
- **Barra inferior móvil (5 botones):** Inicio, Específico, Gimnasio, Tests,
  Competic. — los 5 de uso diario, con etiqueta legible (`.78rem`, modelo de la
  vista previa) en vez de 7 botones de 9 px. Arcade, Ranking y Copia de seguridad
  quedan a un toque en la fila de píldoras superior, que sigue visible en móvil
  con scroll horizontal (como hoy). Justificación: una mano, pulgar, 5 destinos
  frecuentes; los otros 3 son de uso ocasional y no desaparecen.
- **Decisión abierta para Víctor:** si usa Arcade o Ranking a diario, la barra
  inferior puede volver a 7 botones; el coste es volver a etiquetas de 9 px.

### 3.3 Gimnasio: 4 sub-pestañas (el cambio que pidió Víctor)

Píldoras `sticky` bajo la cabecera de la sección (modelo exacto de la vista previa:
`.tab`, activa en tinta/voltio). Una sola visible a la vez; las demás siguen en el
DOM (ocultas con `hidden`), así `renderAll()` y `renderCharts()` no se rompen.

| Sub-pestaña | Contenido que recibe | Justificación (1 línea) |
|---|---|---|
| **Entrenar** | Aviso de borrador (`gym-draft-banner`) —ver nota—; lanzador + espacio activo (`form-gym`, `gym-ejercicios-container`, estadísticas en vivo); **Calculadora % 1RM + discos** (`calc-*`); **1RM Base** (`rm-config-list`); botón secundario "+ Nuevo ejercicio" junto a "Añadir Ejercicio" (mismo `crearNuevoEjercicio()`). | Todo lo que se usa *mientras* se entrena queda junto: sesión, cuánto cargar y tus 1RM de referencia. |
| **Rangos** | Insignia global + peso corporal (`gym-bodyweight-input`); botón **Nuevo Ejercicio** (se queda aquí, donde está hoy); rangos por grupo muscular (`gym-muscle-ranks-grid`); rangos por ejercicio (`gym-exercise-ranks-grid`). | Es lo que pidió Víctor: los rangos, separados de entrenar y del historial, con su propio sitio y su propio botón de crear ejercicio. |
| **Historial** | Gráfica de progresión (`gym-chart-filter` + `gymProgressionChart`); buscador `filter-gym`; `lista-gym`. | La gráfica es historia (evolución por ejercicio), así que vive con el historial y no estorba al entrenar. |
| **Top** | Top Global de Gimnasio (`gym-top-exercise-select`, `gym-top-sort-select`, `gym-top-table-body`). | Es un ranking de gimnasio (por ejercicio y 1RM), no de atletismo: pertenece al gimnasio y no debe mezclarse con el Ranking de marcas. |

**Notas de colocación:**

- El **aviso de borrador** (`gym-draft-banner`) se coloca **por encima de las
  sub-pestañas**, siempre visible dentro de Gimnasio: si Víctor recarga la app
  estando en Rangos, el aviso no puede quedar escondido en Entrenar. Al pulsar
  "Continuar entreno", la app cambia sola a la sub-vista Entrenar.
- **Editar un entreno desde Historial** debe cambiar sola a Entrenar
  (`editItem('gym', …)` → `switchGymView('entrenar')` + mostrar
  `gym-active-workspace`): hoy formulario e historial comparten sección y no hace
  falta; con la división, sin este cambio el formulario quedaría oculto.
  Lo mismo para "Cancelar edición" de gym (`cancelEdit` ya vuelve al lanzador).
- **1RM Base** va en Entrenar y no en Rangos porque es un dato de trabajo
  (se consulta y se edita al preparar la sesión), mientras que Rangos es
  visualización de progreso.
- **Calculadora** va en Entrenar por la misma razón: se usa antes/durante la
  sesión, no para consultar el progreso.

### 3.4 Qué pasa con cada sección (resumen)

| Sección | Cambio en v4 |
|---|---|
| Inicio (Dashboard) | Pierde la tarjeta de Copia de seguridad (se va a su pestaña). Gana, si se decide, el círculo de objetivo semanal de la vista previa (ver §4.1). El resto igual: estadísticas, consistencia, resumen semanal, doughnut, radar, PB. |
| Específico | Sin cambios de estructura; solo re-estilo (§4.2). |
| Gimnasio | Se divide en 4 sub-pestañas (§3.3). |
| Tests | Sin cambios de estructura; solo re-estilo (§4.3). |
| Competiciones | Sin cambios de estructura; solo re-estilo (§4.3). |
| Arcade | Sin cambios de estructura; solo re-estilo (§4.4). |
| Ranking | Sin cambios de estructura; solo re-estilo (§4.4). |
| Copia de seguridad | **Nueva pestaña**: exportar/importar JSON + conteos de registros (modelo de la vista previa: `summary-stats` con nº de sesiones, tests, competiciones, ejercicios). |

---

## 4. Plan de diseño por sección

Reglas que ya cumple la ronda 3 y se mantienen: tokens en `:root`, tarjetas blancas
radio 18 px, pestañas píldora, inputs 44–48 px, `font-size: 16px` en móvil (sin zoom
de iOS), `safe-area-inset-bottom`, modo oscuro con `prefers-color-scheme`. Lo que
cambia en v4 es completar y unificar, no reinventar.

### 4.1 Inicio

- **Cambia:** sale la tarjeta de Copia de seguridad. La cabecera de la app y la
  tarjeta "Sincronizado" pasan al modelo de la vista previa (marca en Condensed
  mayúsculas con "Pro" en `--accent-strong`; sin fondos oscuros heredados).
- **Se mantiene:** 4 tarjetas de estadísticas (cifras en Condensed), mapa de
  consistencia (escala de verdes → usar `--accent-soft` → `--accent`, en vez de
  los `emerald-*` actuales), resumen semanal, doughnut + radar, lista de PB con
  buscador.
- **Nuevo (opcional, recomendado):** círculo de objetivo semanal de la vista
  previa (donut 132 px + texto) reutilizando los datos que ya calcula
  `renderWeeklySummary()` (volumen de la semana); y tira de 3 celdas semanales
  con deltas. Es presentación nueva sobre datos existentes, sin campos nuevos.
- **Accesos rápidos:** añadir la rejilla 2→4 col de la vista previa (Específico /
  Gimnasio / Tests / Ranking) con botones de 64 px, para que Inicio sea también
  lanzadera a un toque.

### 4.2 Específico, Tests, Competiciones (formulario + gráfica + historial)

- **Cambia:** formularios al modelo de la vista previa (`.form-card`: etiqueta
  mayúscula `.8rem`, campo `--surface-2` radio 12 px, 48 px; acciones en fila con
  botones flex). Botón primario verde `--accent` (hoy ámbar `bg-amber-500`, ya
  re-mapeado en `styles.css`, pero se unifica la clase de origen).
- **Se mantiene:** todos los campos y contenedores condicionales (viento, intentos,
  progresión, combinadas en competiciones; 10 intentos en tests de lanzamientos;
  selector de tipo de test), buscadores con icono, listas con `emptyStateHTML`.
- **Gráficas:** `testChart` y `compChart` con los colores de `renderCharts()`
  (§4.6); filtros (`select`) con el mismo estilo que el resto de campos.

### 4.3 Gimnasio (por sub-vista)

- **Entrenar:** lanzador con botón grande (`btn-big`: ancho 100%, Condensed
  mayúsculas, verde); espacio activo con cabecera de 4 estadísticas en vivo
  (Duración / Series / Volumen / Tiempo) en una tarjeta clara; tarjetas de
  ejercicio con el modelo de la vista previa (nombre Condensed `1.35rem`,
  chips de tipo, `icon-btn` 44 px, filas de series con la rejilla de §2.3);
  serie completada en `--accent-soft` con check verde; cronómetro por serie
  (`set-timer-display` Condensed `1.5rem`); botón "Añadir Ejercicio" discontinuo
  verde; calculadora con slider verde (ya existe en `styles.css`), resultado en
  Condensed `1.9rem`, visualizador de discos con fondo `--surface-2`.
- **Rangos:** insignia global en tarjeta clara (hoy es un degradado oscuro con
  borde ámbar — pasa a superficie + borde `--line`, insignia con fondo
  `--accent-soft`); tarjetas de rango con insignia de color por división (§2.3),
  barra de progreso con degradado verde→voltio (ya existe en `styles.css`);
  **se conserva la animación cromática del rango Olímpico** (`rank-olympic-*` del
  `<style>` de `Index.html`: es un detalle que Víctor ya tiene y le gusta; en
  oscuro se mantiene igual).
- **Historial:** gráfica de progresión a ancho completo + buscador con icono +
  tarjetas de historial (`hist-card`: fecha Condensed `1.15rem`, meta en
  `--ink-2`, líneas con `PR` en `--accent-strong`).
- **Top:** tabla con `overflow-x-auto` (ya existe); cabecera en tinta; puestos
  1–3 con etiqueta dorada (`--gold`, modelo `.pb-tag` de la vista previa);
  quitar el azul (`blue-400` / `border-blue-500/30`) y usar `--accent-strong`
  para el título: un solo acento en toda la app, el dorado solo para podio/PB.

### 4.4 Arcade y Ranking

- **Arcade:** se mantiene el canvas oscuro (`bg-slate-900` es el tablero de
  juego, no UI: se deja oscuro en ambos modos) y los botones táctiles grandes
  (`py-5`); el botón de acción pasa a verde `--accent` con texto oscuro en
  `active`; los selectores de juego (100 m / Jabalina / Longitud) pasan a
  píldoras como las sub-pestañas de Gimnasio. `touch-action: none` ya está en
  `styles.css`.
- **Ranking:** tabla con `overflow-x-auto`; quitar el azul del título y de los
  selectores; filtros con estilo de campo normal; puesto con etiqueta dorada
  para el top 3.
- **Copia de seguridad (nueva pestaña):** dos tarjetas modelo vista previa:
  "Lo que tienes guardado ahora" (conteos en rejilla `summary-stats`) +
  exportar; "Importar una copia" (selector de archivo con estilo `file-label` +
  previsualización de conteos + confirmación antes de sobrescribir, misma
  lógica actual de `validateBackupData()`).

### 4.5 Selector de ejercicio: del `<select>` al picker de la vista previa

Hoy `agregarEjercicioGym()` crea una tarjeta con un `<select>` agrupado por parte
del cuerpo (`groupExercises` / `exerciseOptionsHTML`, grupos: piernas, pecho,
espalda, hombros, brazos, core, otros) y `onGymExerciseSearch()` filtra. La vista
previa usa una hoja inferior con buscador + grupos + filas de 54 px.

- **Recomendado en v4:** sustituir el `<select>` por el picker modal de la vista
  previa, reutilizando `groupExercises()` y `filterExercises()` (ya existen) y
  añadiendo una fila "+ Nuevo ejercicio" que llame a `crearNuevoEjercicio()`.
  Es el cambio de JS más grande de v4 (nuevo modal + foco + cierre), pero es
  exactamente la interacción que Víctor elogió de la vista previa.
- **Alternativa segura:** si el picker se complica, mantener el `<select>` con el
  estilo actual (ya agrupado y con buscador) y dejar el picker para v4.1. El plan
  no se cae: el resto de v4 no depende de él.

### 4.6 Gráficas (Chart.js) y círculo de porcentajes

- `renderCharts()` ya usa la paleta verde (`Chart.defaults.color #4c5a50`,
  fuente Barlow, borde `#5da400`, rejilla `#d8ded2`, radar con 4 colores de
  serie). **Se mantiene** y se completa:
  - Rama de modo oscuro: leer `matchMedia('(prefers-color-scheme: dark)')` y
    cambiar `Chart.defaults.color`, rejilla y ticks a los tokens oscuros
    (`--ink-2 #a9b8a6`, `--line #2a352b`); hoy los colores son fijos claros y en
    oscuro la rejilla se pierde.
  - Los 4 colores de serie del radar se mantienen (son colores de *datos*, no de
    UI): verde `#5da400`, azul `#3b82f6`, esmeralda `#10b981`, violeta `#a855f7`.
  - El doughnut (`dashDoughnutChart`) es el "círculo de porcentajes" de la app
    real: se mantiene, con su gradiente verde→voltio; el donut de objetivo
    semanal de Inicio (§4.1) es un segundo círculo, nuevo, con datos existentes.
- Las barras de progreso de rango ya usan el degradado verde→voltio (§2.3).

### 4.7 Accesibilidad y móvil (toda la app)

- **Tamaños táctiles:** todo botón/input/select ≥ 44 px; pestañas 48 px; barra
  inferior 60 px; botones primarios de acción 50 px; `icon-btn` 44×44 px.
  Revisar: los botones de porcentaje de la calculadora (`setCalcPct`, hoy
  `py-1 text-[10px]`) y los de tipo de test (`py-1.5`) están por debajo: subir
  a 44 px.
- **Contraste:** texto normal en `--ink-2 #4c5a50` sobre blanco (≈7:1, correcto);
  texto en verde solo con `--accent-strong #4c8a00` (≈4.6:1), nunca con
  `--accent #5da400` sobre blanco (≈3.3:1, solo para cifras grandes, iconos y
  gráficos). En oscuro, `--accent-strong #a8e635` sobre superficie.
- **Sin desbordamiento horizontal:** `max-width 1060px` + `overflow-x: hidden`
  implícito por el diseño; las dos tablas (Top Global, Ranking) y el
  visualizador de discos ya usan `overflow-x-auto` — verificar que no haya
  ningún `w-[95%]` o `max-w-xl` que se salga en 360 px (la barra de descanso
  usa `w-[95%] max-w-xl`: pasar a `min(1060px, 100% - 24px)`).
- **Foco visible:** subir a `3px solid var(--accent)` con `offset 2px` (hoy 2 px).
- **Movimiento reducido:** añadir `@media (prefers-reduced-motion: reduce)` que
  desactive transiciones y la animación cromática olímpica (la vista previa ya
  lo hace; la app real no).
- **Modo oscuro:** alinear los tokens con §2.1 y añadir la rama oscura de
  Chart.js (§4.6). La barra de descanso y el toast siguen el modelo de la vista
  previa (voltio sobre tinta en oscuro).
- **iOS:** mantener `font-size: 16px` en campos en móvil y `viewport-fit=cover`
  + `safe-area-inset-bottom` (ya existen).

### 4.8 Limpieza de CSS (sin cambio visual, pero parte de v4)

- **Fuente única de tokens:** el `<style>` de `Index.html` (~140 líneas) duplica
  los tokens de `styles.css`. Mover todo a `styles.css` y dejar en `Index.html`
  solo la animación cromática olímpica (o moverla también y dejar el `<style>`
  vacío/eliminado). Un solo sitio donde cambiar un color.
- **Un solo acento:** eliminar los restos de ámbar/azul en clases de origen
  (`text-amber-*`, `bg-amber-*`, `text-blue-*`, `border-blue-*` en `Index.html` y
  en las plantillas de `app.js`): o se cambian por clases verdes/neutras, o se
  dejan y se sigue confiando en el re-mapeo con `!important` de `styles.css`.
  Recomendado: cambiar el origen y reducir el re-mapeo, que es frágil (cada
  clase Tailwind nueva que se añada hay que re-mapearla a mano).
- **Barra de descanso y toast:** reescribir con las clases de la vista previa
  (`.rest-bar`, `.toast` centrado arriba) en vez de parches por ID.

---

## 5. Stack: ¿merece la pena cambiarlo?

Víctor da libertad total para cambiar de stack si mejora de verdad el resultado.
Condiciones que siguen vigentes: app estática en GitHub Pages (sin servidor propio),
todas las funciones actuales, datos de Firebase intactos (colección
`atletismo_users`, mismos campos, `firebaseConfig` intacta).

### 5.1 Stack actual

HTML + JS vanilla (1 archivo `app.js` de 3.728 líneas, módulo ES) + Tailwind por CDN
+ Chart.js por CDN + Lucide por CDN + Google Fonts + Firebase por CDN + PWA
(`manifest.json` + `sw.js` con caché manual de 4 archivos).

### 5.2 Opciones evaluadas

| Opción | Qué cambiaría | Veredicto |
|---|---|---|
| **A. Quedarse con el stack actual (recomendado)** | Nada en la cadena de build; solo HTML/CSS/JS. | ✅ **Recomendado** |
| B. TypeScript + Vite (build) | `app.js` → módulos TS, `npm run build` → `dist/`, desplegar `dist/` en Pages. | ❌ No merece la pena aquí |
| C. Framework (React/Vue/Svelte) + Vite | Reescribir la UI en componentes. | ❌ No merece la pena aquí |
| D. Vanilla con módulos ES separados (sin build) | Partir `app.js` en varios archivos `js/*.js` con `import` (sigue siendo estático, sin toolchain). | ✅ Opcional, bajo riesgo, hacerlo en v4.1 o al final de v4 si sobra tiempo |
| E. Tailwind compilado (en vez de CDN) | Sustituir el CDN por Tailwind CLI + CSS generado. | ⚠️ Solo si se quiere quitar el CDN; no urgente |

### 5.3 Recomendación: opción A (quedarse), con D como mejora opcional

**Por qué quedarse con vanilla + CDN:**

1. **Cómo prueba Víctor la app:** descarga el ZIP de la rama y abre `Index.html`
   en local, o `python3 -m http.server`. Con Vite/TS eso deja de funcionar:
   haría falta `npm install` + `npm run build` y servir `dist/`; el ZIP ya no
   sería "abrir y probar". Es el flujo real de Víctor y no se puede romper.
2. **GitHub Pages sin servidor y sin Actions:** hoy Pages sirve la rama tal cual.
   Con build habría que añadir GitHub Actions (o commitear `dist/`), un paso más
   que puede fallar y que Víctor no puede depurar desde el móvil.
3. **La app es pequeña y sin problemas de rendimiento reales:** 3.728 líneas en
   un archivo, 5 gráficos Chart.js, datos en Firebase. No hay problema de
   bundle, ni de tipado que esté causando bugs (los bugs de v2 fueron de lógica,
   no de tipos), ni necesidad de componentes reutilizables a gran escala.
4. **El service worker es manual y simple:** cachea 4 archivos por nombre. Con
   build y nombres con hash (`app.abc123.js`) habría que reescribir el SW
   (Workbox o similar) y el riesgo de servir una versión vieja cacheada crece.
   Hoy basta con subir la versión de caché (`athletics-pro-v2` → `v4`).
5. **Firebase ya funciona por CDN:** `firebaseConfig` intacta, `initializeApp`
   por import de CDN. Un build no aporta nada ahí y añade riesgo de romper la
   configuración al re-empaquetar.
6. **Coste de migración:** reescribir o migrar 3.728 líneas (con ~46 `onclick`,
   121 IDs, lógica de draft/rest-timer/WakeLock, Arcade con canvas y audio) a
   TS o a un framework es un proyecto entero, con riesgo alto de perder alguna
   función justo cuando la prioridad es *no perder ninguna*. El beneficio
   (tipos, componentes) no se nota en una app de un solo autor y un solo usuario.

**Pros y contras concretos:**

| | Pros | Contras |
|---|---|---|
| **A. Vanilla actual** | Cero toolchain; probar = abrir el archivo; despliegue = push a la rama; SW simple; Firebase intacta; cambios pequeños y reversibles. | Un archivo grande (3.728 líneas); sin tipos (los errores se cazan en runtime); Tailwind CDN pesa en primera carga y necesita internet (sin CDN no hay estilos offline, aunque el SW cachea el CSS propio). |
| **B. TS + Vite** | Tipos (menos errores tontos), autocompletado, bundle optimizado, CSS/JS minificado, tree-shaking. | Build obligatorio para probar y desplegar; `dist/` en Pages (Actions o commit); SW con hashes; migración de 3.7k líneas; Víctor ya no puede probar con el ZIP; más piezas que se pueden romper (versiones de Node, dependencias). |
| **C. Framework** | Todo lo de B + componentes reutilizables y estado ordenado. | Todo lo de B + reescritura completa de la UI; el mayor riesgo de perder funciones; innecesario para 7 pestañas. |
| **D. Módulos ES separados** | Archivo principal más corto y legible; sin toolchain (sigue siendo estático puro, funciona en Pages y con `http.server`); cada módulo se puede revisar por separado. | Hay que cuidar las rutas de `import` relativo y que el SW siga cacheando los archivos nuevos (añadirlos a `LOCAL_FILES`); cambio mecánico, no visual. Hacerlo solo si v4 va sobrada de tiempo. |
| **E. Tailwind compilado** | CSS propio pequeño y offline de verdad (sin depender del CDN); quita el aviso de "Tailwind CDN en producción". | Requiere build (aunque sea solo Tailwind CLI) y rompe el flujo "abrir el ZIP"; el CDN actual funciona y el SW ya cachea el CSS propio. No urgente. |

**Conclusión de stack:** v4 se hace sobre el stack actual (opción A). Si en el
futuro la app crece mucho (más juegos, más secciones, más colaboradores), la
migración sensata sería B (TS + Vite) *después* de tener v4 estable y con el flujo
de despliegue en Pages con Actions probado en una rama aparte — nunca mezclada
con un rediseño. La opción D (partir `app.js` en módulos ES sin build) queda
como mejora opcional de v4.1: mismo resultado, cero toolchain.

---

## 6. Riesgos: qué es fácil romper

### 6.1 Regla de oro

**No renombrar ni borrar ningún `id` usado por `app.js`, ningún `onclick` y
ningún `data-target`.** Mover bloques entre secciones es seguro *solo* si los
IDs siguen existiendo una sola vez en el DOM al cargar. Inventario: **121 IDs**
distintos en `getElementById` + **~46 `onclick`** en `Index.html` + IDs
referenciados desde plantillas generadas en `app.js` (tarjetas de ejercicio,
series, listas). Antes de dar v4 por buena, repetir la verificación de v2
(script: 0 IDs faltantes, todos los `onclick="app.*"` resuelven a un método).

IDs críticos por bloque (no exhaustivo; el inventario completo está en la
auditoría de Fase 1): `gym-draft-banner`, `gym-draft-text`,
`gym-preworkout-launcher`, `gym-active-workspace`, `gym-session-timer`,
`gym-live-sets-count`, `gym-live-volume`, `gym-live-time`, `form-gym`,
`gym-ejercicios-container`, `gym-global-rank-badge/title/sub`,
`gym-muscle-ranks-grid`, `gym-exercise-ranks-grid`, `gym-bodyweight-input`,
`gym-top-exercise-select`, `gym-top-sort-select`, `gym-top-table-body`,
`calc-*` (9 IDs), `rm-config-list`, `gym-chart-filter`,
`gymProgressionChart`, `filter-gym`, `lista-gym`, `dashDoughnutChart`,
`dashRadarChart`, `dash-weekly-summary`, `dash-consistency-heatmap`,
`pb-summary-list`, `testChart`, `compChart`, `gameCanvas`,
`ranking-table-body`, `rest-timer-bar/display/exercise/progress`,
`workout-summary-modal`, `toast-container`, `backup-file-input`.

### 6.2 Riesgos concretos, por orden de peligro

1. **`switchTab()` reescribe `className` por completo** (`app.js` ~2370):
   pone `className = "tab-btn …"` fijo y borra cualquier clase extra (hoy ya
   borra el ámbar de Arcade y el azul de Ranking). Si v4 cambia las clases de
   los botones de pestaña, hay que actualizar esa función a la vez, y su gemela
   de la barra inferior (que alterna `text-amber-400` / `text-zinc-400`,
   hardcoded). **Mitigación:** hacer que `switchTab()` solo añada/quite la
   clase `active` (`classList.toggle`) en vez de reescribir `className`.
2. **Editar un entreno desde Historial con el formulario oculto** (§3.3):
   `editItem('gym', …)` carga el formulario que ahora vive en otra sub-vista.
   Sin `switchGymView('entrenar')` dentro de `editItem`, el usuario vería el
   historial sin más. **Mitigación:** añadir el cambio de sub-vista en
   `editItem` y en `cancelEdit` (que ya vuelve al lanzador).
3. **Gráficas en sub-vistas ocultas:** `renderCharts()` solo crea un gráfico si
   `isChartVisible()` (usa `offsetParent !== null`). Un canvas en una sub-vista
   oculta no se pinta hasta que se muestra. `switchTab()` ya llama a
   `renderCharts()` a los 50 ms; **la nueva `switchGymView()` debe hacer lo
   mismo**, y además `actualizarCalculadoraSlider()` /
   `renderOlympicRanks()` / `renderGymTopGlobal()` cuando su vista se muestra
   (hoy `switchTab('gimnasio')` las llama a las tres siempre).
4. **Borrador invisible tras recargar:** si el banner queda dentro de Entrenar
   y el usuario recarga en Rangos, no ve el aviso. **Mitigación:** banner por
   encima de las sub-pestañas (§3.3) y que "Continuar" cambie a Entrenar.
5. **Barra de descanso tapada por la barra inferior:** ambas son `fixed bottom`.
   La de descanso debe quedar por encima de la inferior (`bottom: 60px +
   safe-area + 12px`, modelo vista previa) y con `z-index` mayor que la
   navegación (`z-50` hoy frente a `z-40` de la barra: correcto, mantener).
6. **Toast que tapa acciones:** el toast actual está abajo a la derecha, justo
   donde están la barra inferior y la barra de descanso en móvil. **Mitigación:**
   toast arriba centrado, modelo vista previa (§2.3).
7. **Caché del service worker:** `CACHE = 'athletics-pro-v2'` en `sw.js`.
   Al cambiar `Index.html`/`app.js`/`styles.css`, **hay que subir la versión
   de caché** (p. ej. `athletics-pro-v4`); si no, los usuarios con la app
   instalada seguirán viendo la versión vieja aunque se haya hecho merge.
   `LOCAL_FILES` no cambia salvo que se parta `app.js` en módulos (opción D:
   habría que añadir cada archivo nuevo a la lista).
8. **Re-mapeo CSS con `!important`:** `styles.css` re-mapea decenas de clases
   Tailwind oscuras/ámbar a claras/verdes. Cada clase nueva que se añada en
   `Index.html` o en plantillas de `app.js` hay que re-mapearla o se verá oscura
   o ámbar. **Mitigación:** cambiar las clases en origen (§4.8) y reducir el
   re-mapeo.
9. **Chart.js en modo oscuro:** los colores de `renderCharts()` son fijos claros
   (rejilla `#d8ded2`, ticks `#84917f`). En oscuro se ven mal. **Mitigación:**
   rama oscura con `matchMedia` (§4.6).
10. **Lucide en contenido dinámico:** los iconos de listas, rangos y tarjetas se
    pintan con `innerHTML` y necesitan `safeCreateIcons()` después de cada
    render (ya se hace en `renderAll()` y en varios métodos). Al mover bloques,
    verificar que ningún render nuevo se quede sin su llamada.
11. **Firebase y backup:** no se toca nada de datos, pero `exportBackup()` /
    `importBackupFile()` / `validateBackupData()` se mueven de sección (a la
    pestaña Copia): verificar que `backup-file-input` sigue en el DOM y que el
    flujo de confirmación antes de sobrescribir sigue intacto.
12. **Duplicidad de tokens:** el `<style>` de `Index.html` y `styles.css`
    definen los mismos tokens; si se cambia un color en un sitio y no en el
    otro, la app se ve distinta según la regla que gane. **Mitigación:** fuente
    única en `styles.css` (§4.8).
13. **Picker de ejercicios (si se hace en v4):** es el cambio de JS mayor;
    el `<select>` actual alimenta `onGymExerciseChange`, `updateCardRank` y el
    guardado de series. El picker debe escribir en el mismo estado que el
    select o se rompen rangos y PRs. **Mitigación:** hacerlo el último, con el
    resto de v4 ya probado, o dejarlo para v4.1 (§4.5).

---

## 7. Lista de verificación: funciones que NO se pueden perder

Marcar una a una al probar v4 (probar en local con `python3 -m http.server`,
rama `mejora-v4`, antes de cualquier push).

### 7.1 Datos y cuenta
- [ ] Login / registro / logout; `onAuthStateChanged`; nombre de usuario editable.
- [ ] Datos cargan desde Firebase (`atletismo_users`, mismo documento y campos).
- [ ] Guardado en nube tras cada cambio; sincronización visible ("Sincronizado").
- [ ] Instalar PWA (`btn-install-pwa`); service worker activo; offline abre la app.

### 7.2 Dashboard / Inicio
- [ ] 4 estadísticas correctas; mapa de consistencia 12 semanas; días activos.
- [ ] Resumen semanal (7 días vs 7 anteriores).
- [ ] Gráficas `dashDoughnutChart` (doughnut/círculo) y `dashRadarChart`.
- [ ] Lista de PB con buscador (`filter-dashboard`).

### 7.3 Específico
- [ ] Crear sesión (fecha, disciplina, RPE, contenido, notas).
- [ ] **Editar** sesión (botón Guardar cambios + Cancelar edición).
- [ ] Borrar sesión; buscador (`filter-especifico`); historial completo.

### 7.4 Gimnasio — Entrenar
- [ ] Empezar entrenamiento (cronómetro de sesión en 00:00 hasta empezar).
- [ ] Añadir ejercicio (buscador por parte del cuerpo, grupos: piernas, pecho,
      espalda, hombros, brazos, core, otros); **Nuevo Ejercicio**
      (`crearNuevoEjercicio()`, con grupo; se guarda en el catálogo).
- [ ] Series: kg/reps, tipo Efectiva / W / F (tocar el número), marcar ✓
      (inicia descanso), aplicar serie anterior, añadir/quitar serie.
- [ ] **Ejercicios de tiempo:** cronómetro por serie (plancha, etc.), tiempo
      total en vivo y en el resumen.
- [ ] **Descanso por hora de fin:** sobrevive al pasar a segundo plano;
      pausar/reanudar (`toggleRestTimer`), +15/−15 s, terminar; barra fija
      visible siempre; WakeLock.
- [ ] **Borrador con aviso:** al recargar con un entreno sin terminar aparece el
      aviso (Continuar / Descartar); autoguardado mientras se entrena.
- [ ] Plantillas (Explosiva / Torso / Full Body): cargar y guardar como
      plantilla personalizada (`customRoutines`).
- [ ] Finalizar y guardar; modal de resumen (duración, volumen, series, tiempo,
      PRs destacados, copiar resumen); PRs recalculados al editar.
- [ ] **Calculadora % 1RM:** selector de ejercicio, slider 30–100 % con presets
      60–95 %, kilos objetivo, discos por lado + visual de barra, tipo de barra
      (20/15/0 kg).
- [ ] **1RM Base:** lista editable, se actualiza sola al superar la marca.

### 7.5 Gimnasio — Rangos
- [ ] Rango global (insignia, título, subtítulo) y peso corporal
      (`updateBodyweight()` re-ajusta rangos).
- [ ] Rangos por grupo muscular y por ejercicio (Hierro → Olímpico), con barra
      de progreso al siguiente rango y kilos de 1RM que faltan.
- [ ] Animación cromática del rango Olímpico.
- [ ] Botón Nuevo Ejercicio presente y funcional aquí.

### 7.6 Gimnasio — Historial y Top
- [ ] Gráfica de progresión por ejercicio (`gymProgressionChart` + filtro).
- [ ] Historial con buscador, editar y borrar entrenos.
- [ ] **Top Global:** por ejercicio, 3 ordenaciones (fuerza total / peso máximo /
      fuerza relativa), caché 60 s, se recalcula tras guardar.

### 7.7 Tests
- [ ] Gráfica `testChart` + filtro por ejercicio.
- [ ] Test de fuerza (1RM): buscador de ejercicio, peso, reps; sin guardar 1RM
      `NaN` si faltan datos.
- [ ] Test de lanzamientos/campo: 10 intentos.
- [ ] Editar y borrar tests; buscador; historial.

### 7.8 Competiciones
- [ ] Gráfica `compChart` + filtro por disciplina; lista de PB.
- [ ] Registrar competición: viento (solo velocidad/saltos), intentos, progresión
      (altura), combinadas (varias pruebas).
- [ ] Editar y borrar; buscador; historial.

### 7.9 Arcade y Ranking
- [ ] Arcade: 3 juegos (100 m, jabalina, longitud), sonidos, instrucciones,
      botones táctiles, récords guardados (`arcadeRecords`).
- [ ] Ranking global: tipo / subtipo / temporada, tabla con puestos.

### 7.10 Copia de seguridad
- [ ] Exportar JSON (`athletics-pro-backup-AAAA-MM-DD.json`, mismo formato que
      Firestore); importar con validación, conteos y **confirmación antes de
      sobrescribir**; un documento antiguo sin campos nuevos se acepta con
      valores por defecto.

---

## 8. Orden de trabajo propuesto para la Fase 2 (implementación)

1. **CSS base:** alinear tokens con §2.1 en `styles.css`; fuente única (sacar el
   `<style>` duplicado de `Index.html`); foco 3 px; `prefers-reduced-motion`;
   toast arriba centrado; barra de descanso modelo vista previa.
2. **Estructura HTML:** mover los 6 bloques de Gimnasio a 4 sub-vistas + banner
   de borrador arriba; crear la pestaña Copia (mover la tarjeta del Dashboard);
   renombrar Dashboard → Inicio; barra inferior a 5 botones; `max-width 1060px`.
   **Sin tocar ningún ID ni `onclick`.**
3. **JS mínimo:** `switchGymView(view)` (modelo `aria-selected` de la vista
   previa) + llamadas a `renderCharts()` / calculadora / rangos / Top al mostrar
   cada vista; `switchTab()` con `classList` en vez de reescribir `className`;
   `editItem('gym')` → cambia a Entrenar; subir versión de caché del SW.
4. **Re-estilo por sección** (§4): Inicio, formularios, Rangos, Top/Ranking
   (quitar azul/ámbar), Arcade, Copia.
5. **Gráficas:** rama oscura en `renderCharts()`.
6. **Picker de ejercicios** (§4.5): el último; si se atasca, se deja el
   `<select>` y pasa a v4.1.
7. **Verificación:** checklist §7 completa en local + verificación de IDs /
   `onclick` (0 faltantes) + `node --check app.js` + probar en móvil real
   (barra inferior, safe-area, descanso en segundo plano, borrador tras recarga).
8. **Entrega:** commit en `mejora-v4`, push a GitHub, PR a `main` solo cuando
    Víctor lo diga (como en v2/v3: primero rama de prueba, luego decide él).

---

## 9. Decisiones que debe confirmar Víctor

1. Barra inferior con 5 botones (Inicio, Específico, Gimnasio, Tests, Competic.)
   o mantener 7 con etiquetas de 9 px.
2. Círculo de objetivo semanal en Inicio (nuevo, con datos existentes) — sí/no.
3. Picker de ejercicios estilo vista previa en v4, o mantener el `<select>` y
   dejar el picker para v4.1.
4. Partir `app.js` en módulos ES (opción D) ahora o más adelante.
