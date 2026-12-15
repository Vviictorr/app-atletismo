# Athletics Pro — Mejora v2 (rama `mejora-v2`)

> **Estado:** trabajo en curso en la rama local `mejora-v2` (commit base `e207a7c`).
> **NO se ha hecho push a GitHub ni merge a `main`.** Esto es una vista previa
> para que Víctor la revise antes de decidir nada.

## Qué cambió, archivo por archivo

### `app.js` (+~380 líneas netas, sin tocar Firebase)
- **Copia de seguridad JSON:** `exportBackup()` descarga
  `athletics-pro-backup-AAAA-MM-DD.json` con el payload exacto que se guarda
  en Firestore (`{userId, userEmail, ...this.data}`). `importBackupFile()` +
  `validateBackupData()` leen el archivo, validan tipos de cada campo, piden
  confirmación con los conteos y **avisan de que sobrescribe los datos
  actuales en la nube**; solo entonces llama a `saveToCloud()`. Un documento
  antiguo sin campos nuevos se acepta con los mismos valores por defecto que
  `loadUserData()`.
- **Editar entradas:** `editItem(type, id)` carga el registro en el formulario
  que ya existía (específico, gym —incluidas series con kg/reps/tipo W-F y
  series marcadas—, tests de fuerza y de lanzamientos, competiciones con
  viento/intentos/progresión/combinadas) y `save*()` actualiza ese mismo `id`
  en vez de crear uno nuevo. Botón «Guardar cambios» + «Cancelar edición»
  (`markEditing` / `clearEditUI` / `cancelEdit`). Borrar el registro que se
  está editando sale del modo edición.
- **Buscador/filtro:** `setFilter()` + `filterItems()` en los 4 historiales y
  en el resumen de PB del dashboard. Filtra solo la lista afectada (no llama
  a `renderAll()`), así no se recrean los gráficos ni se pierde el foco al
  teclear.
- **Resumen semanal:** `renderWeeklySummary()` calcula solo con los datos
  existentes los últimos 7 días vs. los 7 anteriores: sesiones por tipo,
  volumen de gym, días activos (n/7). Sin campos nuevos en la base de datos.
- **Seguridad al pintar:** `escapeHtml()` en todos los textos de usuario de
  los historiales, PB, Top Global y Ranking (antes se insertaban con
  `innerHTML` sin escapar: notas, nombres de sesión, nombres de otros
  atletas…). Los datos guardados no cambian, solo cómo se muestran.
- **Rendimiento:** `renderCharts()` ya no recrea los gráficos de pestañas
  ocultas (`isChartVisible()`); `renderGymTopGlobal()` cachea 60 s la
  descarga de toda la colección `atletismo_users` y `saveToCloud()` invalida
  esa caché, así que tras guardar siempre se recalcula. `renderAll()` usa el
  nuevo `computePBs()` (misma lógica que antes).
- **Corrección de un bug:** `saveTestGym()` ya no guarda un 1RM `NaN` en
  `rmBase` si el peso o las repeticiones están vacíos (ahora avisa y no guarda).
- **Toasts con tipo:** `showToast(msg, 'success'|'error'|'info')` (el 2.º
  parámetro es opcional; las llamadas antiguas siguen igual).
- **Estado nuevo solo en memoria:** `this.filters`, `this.editing`,
  `this._gymTopCache`. Ninguno se guarda en Firestore.

### `Index.html` (+52 líneas)
- Navegación inferior fija en móvil (`#mobile-bottom-nav`, solo `md:hidden`,
  7 pestañas, sincronizada con la superior en `switchTab()`).
- Tarjeta de resumen semanal (`#dash-weekly-summary`) y tarjeta de copia de
  seguridad (exportar/importar + `<input type="file" id="backup-file-input">`).
- Buscadores en los 4 historiales y en el resumen de PB (`filter-especifico`,
  `filter-gym`, `filter-tests`, `filter-competiciones`, `filter-dashboard`).
- Registro del service worker (`./sw.js`).
- El toast pasa de arriba a abajo para no tapar la cabecera en móvil.
- **No se eliminó ningún `id` usado por `app.js` ni se cambió ningún
  `onclick` existente.**

### `sw.js` (nuevo)
Service worker de caché **solo para los archivos locales**
(`Index.html`, `app.js`, `styles.css`, `manifest.json`). Firebase, los CDN
(Tailwind, Chart.js, Lucide, Google Fonts) y todo lo demás pasan siempre por
red: no se cachea autenticación ni datos. Limpia cachés antiguas al activarse.

### `styles.css` (+14 líneas)
Variantes de toast (`toast-success/error/info`), `:focus-visible` ámbar,
`font-size: 16px` en campos en móvil (evita el zoom de iOS al enfocar),
altura mínima 44 px en las pestañas, `safe-area-inset-bottom` en la
navegación inferior.

### `manifest.json`
Solo se añaden `"id": "./Index.html"` y `"scope": "./"`. Nombre, colores,
icono y `start_url` intactos; el JSON sigue siendo válido.

## Qué se preservó exactamente (base de datos)
- `firebaseConfig` intacto (misma `apiKey`, proyecto
  `athleticstracker-15125`). La clave **no** se ha copiado a ningún sitio
  fuera del repo.
- Colección `atletismo_users`, un documento por `userId`; `loadUserData()`
  (consulta por `userId`) y `saveToCloud()` (payload
  `{userId, userEmail, ...this.data}`, `addDoc`/`setDoc`) **sin cambios**.
- `resetData()` sin cambios: `userName`, `bodyWeight`, `especifico[]`,
  `gym[]`, `tests[]`, `competiciones[]`, `rmBase{}`, `ejerciciosCatalogo[]`,
  `customRoutines[]`, `arcadeRecords{}`. No se renombró, borró ni cambió el
  tipo de ningún campo. No hay campos nuevos obligatorios.
- Flujo de Auth (login/registro/logout, `onAuthStateChanged`) sin cambios.
- IDs de elementos HTML y nombres de funciones llamadas desde `onclick`
  sin cambios (verificado por script: 116 IDs usados, 0 faltantes; todos los
  `onclick="app.*"` resuelven a un método).

## Auditoría rápida (qué fallaba antes)
- No se podía editar nada: solo borrar. Un error de fecha o de marca
  obligaba a borrar y reescribir el registro.
- No había copia de seguridad: si se borraba algo, se perdía.
- No había buscador en historiales de cientos de registros.
- `renderAll()` recreaba los 5 gráficos y descargaba **toda** la colección
  de usuarios (Top Global) en cada guardado.
- Textos de usuario insertados sin escapar (`innerHTML`) en historiales y
  ranking.
- Sin service worker: sin PWA offline aunque el `manifest` existe.
- Toast arriba tapando la cabecera en móvil; sin navegación inferior;
  campos con fuente pequeña (zoom en iOS).

## Cómo probar la app
```bash
cd ~/workspace/github/app-atletismo
git checkout mejora-v2
python3 -m http.server 8471
# abrir http://127.0.0.1:8471/Index.html
```
Probado en esta rama:
- `node --check app.js` y `node --check sw.js`: OK (durante el trabajo se
  detectó y corrigió que una edición había eliminado la línea
  `const firebaseConfig = {`; tras restaurarla, la sintaxis es válida y el
  diff confirma que `firebaseConfig` no tiene cambios).
- Servidor local: `Index.html`, `app.js`, `styles.css`, `manifest.json` y
  `sw.js` devuelven 200; `manifest.json` es JSON válido; los nuevos
  elementos (`dash-weekly-summary`, `backup-file-input`, filtros,
  `mobile-bottom-nav`, registro de `sw.js`) están en el HTML servido.
- Referencias: los 116 IDs usados por `app.js` existen en `Index.html`
  (salvo `btn-cancel-edit`, que se crea por JS al editar) y todos los
  `onclick="app.*"` / `arcade.*` tienen su método.
- Lógica pura extraída de `app.js` y ejecutada en Node: `computePBs()`
  (Jabalina 51,5 m de test supera 50,89 m de competición, como antes),
  `filterItems()` (coincidencia / vacío / sin resultados) y
  `validateBackupData()` (acepta una copia válida, rechaza
  `especifico: "no-es-lista"` y tolera un documento antiguo sin campos).
- **No probado:** inicio de sesión real ni guardado en Firestore (no se
  tienen las credenciales de Víctor y no se inició sesión con ellas), ni
  el flujo completo en un navegador real (sin acceso a navegador en este
  entorno). Tampoco se probó la instalación PWA ni el service worker
  offline en un dispositivo.


## Ronda 2 (2026-12-10, misma rama `mejora-v2`, sin push)

Decisiones de Víctor aplicadas: **editar una sesión de gym SÍ recalcula
PRs y rangos** (se mantiene el comportamiento de la Ronda 1). **La caché
del ranking (60 s) le da igual**: se queda como está (decisión 4, resuelta).

### `app.js` (+~870 líneas en el diff de trabajo, sin tocar Firebase)
- **Selector de ejercicio con buscador y grupos:** cada tarjeta de gym
  tiene ahora un campo «Buscar ejercicio…» + `<select>` con `<optgroup>`
  por parte del cuerpo (`exerciseOptionsHTML` / `filterExercises` /
  `groupExercises`). Al teclear solo se reescribe el `<select>`: el
  buscador no pierde el foco ni se recrean los gráficos. Grupos:
  Piernas, Pecho, Espalda, Hombros, Brazos, Core y Full Body / Otros.
  También agrupados (sin buscador aparte en la calculadora; con
  buscador propio en Tests) el selector de test de gimnasio, la
  calculadora de % 1RM y el Top Global. Catálogo base ampliado de 7 a
  40 ejercicios habituales de atletismo/fuerza (`BASE_EXERCISES`); los
  del usuario se conservan (`mergeCatalogue`). Al crear un ejercicio
  nuevo se pregunta el grupo (opcional); esa asignación vive **solo en
  localStorage** (`athleticsPro_exerciseGroups_v1`), porque en
  Firestore el catálogo sigue siendo un array de strings.
- **Ejercicios de tiempo:** cada tarjeta tiene botones Peso / Tiempo.
  En modo Tiempo cada serie tiene su propio cronómetro (iniciar/pausar,
  mm:ss con `fmtMMSS`, basado en hora de inicio + acumulado, no en
  contador por intervalos) y guarda `tiempoSeg` (segundos, campo
  OPCIONAL en la serie). Plancha, Plancha Lateral y Hollow Hold se
  crean en modo Tiempo por defecto. Cambiar de tipo con series ya
  rellenadas pide confirmación, porque vacía las series. El volumen en
  kg no incluye tiempo; el tiempo total se muestra aparte en las
  estadísticas en vivo, en el resumen post-entreno y en el historial.
  `getBest1RMForExercise()` ya ignoraba las series de tiempo; se
  verificó además el Top Global, el ranking, el gráfico de progresión
  de gym (ahora muestra `mm:ss` en el desglose) y el resumen semanal:
  ninguno produce `NaN` con series de tiempo.
- **Temporizador de descanso por hora de fin:** `startRestTimer` ya no
  resta 1 cada segundo: guarda `restEndTimestamp = Date.now() + seg*1000`
  y en cada tick (250 ms) y al volver a primer plano (`visibilitychange`)
  calcula lo que queda como `horaFin - ahora` (`computeRestRemaining`).
  Así, dejar la app en 2º plano o apagar la pantalla ya no para ni
  descuadra la cuenta atrás: al volver, el tiempo es el correcto (el
  aviso de fin puede llegar al volver, que es un límite del sistema, no
  del temporizador). Pausa guarda lo que quedaba y reanudar crea una
  nueva hora de fin; +/-15 s mueve la hora de fin. Estado persistido en
  localStorage (`athleticsPro_restTimer_v1`: fin, total, ejercicio,
  pausado, restante) y se restaura al recargar con su tiempo correcto.
  Wake Lock con try/catch si el navegador lo ofrece.
- **Borrador del entreno:** autoguardado con debounce (~400 ms) en
  localStorage (`athleticsPro_gymDraft_v1`, SOLO local, nunca Firestore)
  de fecha, nombre, ejercicios+series (kg/reps/tiempoSeg/tipo/marcadas),
  descanso y `sessionStartTimestamp`, al cambiar cualquier campo del
  entreno en curso. Al entrar con un usuario logueado y haber borrador,
  aparece el aviso «Tienes un entreno sin terminar» con **Continuar**
  (restaura formulario, reloj con su hora de inicio original y descanso
  si lo había) y **Descartar**. Se borra al guardar con éxito y al
  cancelar. No se crea borrador mientras se edita un registro guardado,
  así que nunca se restaura encima de una edición.
- **Rango estilo Symmetry (sin cambiar el cálculo):** `RANK_TIERS` y
  `calculateExerciseRank()` intactos. En cada tarjeta, debajo del nombre,
  barra de progreso al siguiente rango con el % y los kg de 1RM que
  faltan (`rankProgressHTML` / `updateCardRank`); se actualiza en vivo
  al teclear una serie. En modo Tiempo la tarjeta muestra «Tiempo ·
  sin rango».

### `Index.html` (+19 líneas en esta ronda)
- Banner de borrador `#gym-draft-banner` (oculto por defecto) antes del
  lanzador de entreno, con botones Continuar / Descartar.
- Estadísticas en vivo: 4 celdas (Duración, Series, Volumen, **Tiempo**
  `#gym-live-time`).
- Buscador `#test-gym-ejercicio-search` encima del selector de test.
- Fila `#summary-time-row` / `#summary-time` en el modal de resumen.

### Qué se preservó (además de lo de la Ronda 1)
- `firebaseConfig` sin cambios (0 líneas en el diff). Colección
  `atletismo_users`, `loadUserData()` y `saveToCloud()` sin cambios de
  estructura: el único cambio en `loadUserData()` es que el catálogo se
  lee con `mergeCatalogue()` (conserva los ejercicios del usuario y
  añade los base que falten, sin duplicar). Campos nuevos en Firestore:
  solo `tiempoSeg` (opcional en series) y `tipo` (opcional en
  `gym[].ejercicios[]`) y `tiempoTotal` (opcional en la sesión); los
  documentos antiguos sin esos campos se leen igual que antes.
- Borradores, temporizadores y grupos personalizados: solo
  localStorage, nunca en la nube.

### Pruebas de la Ronda 2
- `node --check app.js` y `node --check sw.js`: OK.
- Servidor local: `Index.html`, `app.js`, `styles.css`,
  `manifest.json` y `sw.js` devuelven 200.
- IDs: 121 usados por `app.js`, solo falta `btn-cancel-edit` (se crea
  por JS al editar, como en la Ronda 1); todos los `onclick="app.*"`
  resuelven a un método (`deleteItem` y `editarRM` son `async`, por eso
  no aparecían en un primer grep). Nuevos IDs verificados en el HTML:
  `gym-draft-banner`, `gym-draft-text`, `gym-live-time`,
  `test-gym-ejercicio-search`, `summary-time-row`, `summary-time`.
- Lógica pura en Node (helpers extraídos de `app.js`, 34 aserciones,
  34 pasadas): buscador (tildes/mayúsculas, 4 sentadillas, plancha),
  agrupado (Piernas/Pecho/Core/Otros, grupo personalizado),
  `<optgroup>` en el selector, `fmtMMSS`, `isTimeSeries` /
  `timeSeriesTotal` (una plancha de 60 s no suma volumen), descanso
  por hora de fin (90 s al empezar, 60 s tras 30 s reales, 0 tras
  120 s en 2º plano, pausado fijo en 45 s, +15 s = 75 s),
  `mergeCatalogue` (conserva, añade sin duplicar, `null`/`[]` -> base)
  y persistencia del snapshot de descanso en JSON.
- **No probado:** inicio de sesión real ni guardado en Firestore (sin
  credenciales), flujo completo en navegador real, temporizador real en
  2º plano en un móvil ni instalación PWA/offline en dispositivo. Para
  probarlo a mano: añadir una plancha, cronometrar 20 s, marcarla,
  dejar la app en 2º plano 2 minutos con un descanso activo, volver y
  comprobar la cuenta atrás; a mitad de un entreno, recargar la página
  y pulsar «Continuar entreno».

### Limitaciones conocidas de esta ronda
- El aviso de fin de descanso (sonido/vibración) puede llegar al
  volver a la app si el móvil estaba dormido; el tiempo que queda sí
  es siempre el correcto.
- Cambiar una tarjeta de Peso a Tiempo (o al revés) vacía sus series
  (con confirmación previa).

## Ronda 3 — diseño limpio estilo vista previa (2026-12-11, rama `mejora-v3-diseno-limpio`)

Víctor dijo que la vista previa del gimnasio se veía más limpia y le
funcionaba mejor que la app real, y pidió ese estilo en la app real.
Se inspeccionó la vista previa (artefacto
`athletics-pro-vista-previa-mejora-v2`) y se portaron sus tokens:
fondo verde-grisáceo claro `#eef1ec`, tarjetas blancas de radio 18px,
Barlow / Barlow Condensed, un solo acento verde `#5da400` y voltio
`#c6f24e`, mucho aire y controles de 44–48 px.

### Qué cambió (solo presentación)
- `styles.css` (reescrito): variables de diseño claro/oscuro de la
  vista previa; tarjetas, pestañas como píldoras, formularios claros,
  tarjetas de gimnasio y filas de series limpias; buscador con lupa;
  barra de rango con degradado verde → voltio; barra de descanso oscura
  como en la vista previa; modo oscuro con la paleta oscura de la vista
  previa (se activa con `prefers-color-scheme: dark`).
- `Index.html`: fuentes Barlow / Barlow Condensed, `theme-color`
  `#5da400`, estilos en línea del `body`/cabecera/tarjetas/pestañas/
  formularios/toasts pasados a la paleta clara.
- `app.js` (solo colores de gráficas y clases de plantilla): Chart.js
  con rejilla `#d8ded2`, texto `#4c5a50`, acento `#5da400` y fuente
  Barlow; tarjeta de gimnasio y filas de serie usan las clases limpias
  de `styles.css`; buscador de ejercicios más grande y visible.
- `manifest.json`: `theme_color` `#5da400`, fondo `#eef1ec`.

### Qué NO cambió
- Datos: `firebaseConfig`, colección `atletismo_users`,
  `loadUserData()` / `saveToCloud()` / `resetData()` sin cambios
  (diff 0 en esas zonas). Rangos, 1RM, cronómetros por hora de fin,
  borrador local y resto de lógica intactos.
- Funciones verificadas una a una tras el cambio (grep): gráficas
  `dashDoughnut`, `dashRadar`, `gymProgressionChart`, `testChart`,
  `compChart`; círculo de porcentajes; `crearNuevoEjercicio` y botón
  «Nuevo Ejercicio»; `editItem`; copia de seguridad JSON
  (`exportBackup`); buscadores en historiales; resumen semanal;
  service worker; ejercicios de tiempo (`tiempoSeg`, `isTimeSeries`)
  con cronómetro; descanso por hora de fin (`restEndTimestamp`,
  `computeRestRemaining`); borrador (`GYM_DRAFT_KEY`) con aviso al
  recargar; rangos y PRs; Top Global.
- IDs: 121 usados por `app.js`, solo falta `btn-cancel-edit`, que se
  crea por JS al editar (igual que en rondas 1 y 2). Todos los
  `onclick="app.*"` resuelven a un método.

### Pruebas
- `node --check app.js` y `node --check sw.js`: OK.
- Servidor local: `Index.html`, `app.js`, `styles.css`,
  `manifest.json` y `sw.js` devuelven 200; `manifest.json` es JSON
  válido.
- No probado: inicio de sesión real ni guardado en Firestore (sin
  credenciales), ni el aspecto final en un móvil real (sin navegador
  en este entorno). Para probarlo: abrir la rama en el móvil, fijarse
  en gimnasio (tarjetas blancas, buscador grande, rangos) y comprobar
  que siguen las gráficas, el círculo y el botón «Nuevo Ejercicio».

## Decisiones pendientes para Víctor
1. **Merge de `mejora-v2` a `main` — HECHO por Víctor (2026-12-11):**
   fusionó el PR #1 (commit `2f53182`); `main` ya contiene la
   mejora-v2. Esta Ronda 3 trabaja en la rama nueva
   `mejora-v3-diseno-limpio` desde `origin/main`, sin tocar `main`.
2. **Editar una sesión de gym recalcula PRs y rangos — RESUELTO
   (2026-12-10):** a Víctor le parece bien que al editar se recalculen
   como al guardar una nueva, si hizo PR en esa sesión.
3. **La copia de seguridad incluye `arcadeRecords` y `rmBase`** (es el
   documento completo). ¿Quiere además una exportación parcial, por
   ejemplo solo competiciones?
4. **Top Global cacheado 60 s — RESUELTO (2026-12-10):** a Víctor le da
   bastante igual; se mantiene la caché de 60 s con invalidación al
   guardar. No hay razón técnica para cambiarla: sin caché, cada
   `renderAll()` volvería a descargar toda la colección (el problema de
   rendimiento original), y alargarla solo añadiría retraso al ver las
   marcas de otros usuarios.
5. **Navegación inferior móvil:** ¿quiere también que la barra superior de
   pestañas se oculte en móvil para no duplicar navegación, o la dejamos
   como está?

---

# Ronda 4 — la mejor página de atletismo (FINAL — revisada en Fase 3)

> **Estado:** implementada en la rama `mejora-v4` (base `origin/main`
> `f50d4de`), **commiteada en local (876b53f) y sin push**. Especificación:
> `PLAN-V4.md` (Fase 1). Fecha: 2026-12-11. Revisión independiente
> (Fase 3): ver «Pruebas (Fase 3)» al final de esta sección.

## Qué cambió

- **8 pestañas principales:** Inicio (antes Dashboard, mismo id
  `dashboard` por dentro), Específico, Gimnasio, Tests, Competiciones,
  Arcade, Ranking y **Copia de seguridad como pestaña propia**
  (salió del Dashboard; exportar/importar JSON y conteos de registros
  viven ahora en `tab-copia`, con `renderBackupCounts()`).
- **Gimnasio en 4 sub-pestañas** (píldoras sticky): **Entrenar**
  (sesión en vivo + Calculadora % 1RM y discos + 1RM Base),
  **Rangos** (insignia global, peso corporal, rangos por grupo y por
  ejercicio), **Historial** (gráfica de progresión + buscador +
  lista) y **Top** (Top Global de gimnasio). El **aviso de borrador va
  por encima de las sub-pestañas**, siempre visible en Gimnasio.
- **Barra inferior móvil con 5 botones** (Inicio, Específico,
  Gimnasio, Tests, Competic.) en vez de 7; Arcade, Ranking y Copia
  quedan en la fila de píldoras superior.
- **Estilo de la vista previa en toda la app:** fondo `#eef1ec` con
  degradado radial, tarjetas blancas radio 18 px, verde `#5da400`,
  voltio `#c6f24e`, Barlow + Barlow Condensed, píldoras activas en
  verde (principal) y en tinta/voltio (sub-pestañas de Gimnasio),
  `max-width 1060px`, toast arriba centrado en píldora, barra de
  descanso por encima de la barra inferior (`60px + safe-area + 12px`,
  ancho `min(1060px, 100% - 24px)`), foco visible de 3 px,
  `prefers-reduced-motion` y tokens oscuros alineados con el plan
  (`--ink-2 #a9b8a6`, `--ink-3 #71816f`, `--line #2a352b`,
  `--bg-2 #10150f`). El bloque `<style>` duplicado de `Index.html`
  se eliminó: **fuente única de tokens en `styles.css`** (incluida la
  animación cromática del rango Olímpico, que se conserva tal cual).
- **Inicio gana accesos rápidos** (Específico / Gimnasio / Tests /
  Ranking, botones de 64 px). El círculo de objetivo semanal de la
  vista previa **no** se añadió: queda como decisión abierta (ver
  abajo).
- **Gráficas con rama oscura** en `renderCharts()` (`matchMedia`,
  rejilla y ticks oscuros). Los 4 colores de serie del radar se
  mantienen (son colores de datos).
- **Service worker:** caché `athletics-pro-v2` → `athletics-pro-v4`
  (si no, los usuarios instalados seguirían viendo la versión vieja).
- **Accesibilidad/móvil:** botones de % de la calculadora y de tipo
  de test subidos a 44 px. El cian desaparece del formulario de
  competiciones (etiqueta e input de viento), pero se mantienen como
  colores semánticos de datos, tal cual estaban en `main`: azul cielo
  (`sky-400`) para las series de calentamiento [W], el cronómetro en
  vivo y los tiempos, y cian (`cyan-400`) para la insignia de viento
  en el historial de competiciones. El acento principal sigue siendo
  un solo verde; el dorado, solo para podio/PB.

## Riesgos del plan, resueltos

1. `switchTab()` ya no reescribe `className`: solo alterna la clase
   `active` (`classList.toggle`) en píldoras y barra inferior.
2. `editItem('gym', …)` cambia sola a Entrenar
   (`switchGymView('entrenar')`); `cancelEdit` ya volvía al lanzador.
3. `switchGymView()` refresca lo propio de cada vista (calculadora,
   rangos, Top) y llama a `renderCharts()`, como `switchTab()`: las
   gráficas de sub-vistas ocultas se pintan al mostrarse.
4. Banner de borrador por encima de las sub-pestañas; "Continuar
   entreno" (`restoreGymDraft()`) cambia a Gimnasio → Entrenar.
5. Barra de descanso por encima de la barra inferior; toast arriba.
6. Caché del SW subida a v4.
7. **121 IDs y 44 valores distintos de `onclick` (32 métodos
   `app.*`/`arcade.*` en línea) intocables:** verificación repetida,
   0 faltantes (ver Pruebas).

## Qué se conservó (verificado, checklist §7 del plan)

Gráficas (`dashDoughnutChart`, `dashRadarChart`,
`gymProgressionChart`, `testChart`, `compChart`), círculo de
porcentajes —el doughnut `dashDoughnutChart` (PLAN-V4 §4.6), no
confundir con el círculo de objetivo semanal, que no se añadió—,
botón «Nuevo Ejercicio» (`crearNuevoEjercicio()`, ahora
también en Entrenar junto a «Añadir Ejercicio»), editar registros,
copia de seguridad JSON (mismo formato, confirmación antes de
sobrescribir), buscadores en historiales, resumen semanal, service
worker, ejercicios de tiempo con cronómetro, descanso por hora de
fin, borrador con aviso al recargar, rangos y PRs (con animación
olímpica), Top Global (caché 60 s), Arcade (3 juegos, récords),
tests, competiciones, específico, dashboard/Inicio.
**Firebase intacto:** `firebaseConfig`, colección `atletismo_users`,
nombres de campos, `loadUserData()` / `saveToCloud()` /
`resetData()` sin cambios de estructura (el diff no toca ninguna
de esas líneas). Borradores y temporizadores solo en localStorage.

## Archivos tocados

- `Index.html` (+211/−283): reestructuración de Gimnasio y Copia,
  renombrado de etiquetas, barra inferior a 5 botones, `<style>`
  eliminado, `max-width 1060px`.
- `app.js` (+75/−27): `switchGymView()`, `switchTab()` con
  `classList`, `editItem('gym')` y `restoreGymDraft()` a Entrenar,
  `renderBackupCounts()`, rama oscura en `renderCharts()`, botones
  de tipo de test a 44 px.
- `styles.css` (+208/−28): tokens alineados, píldoras, sub-pestañas,
  toast, barra de descanso, barra inferior, accesos rápidos,
  animación olímpica, `prefers-reduced-motion`, foco 3 px.
- `sw.js`: caché `athletics-pro-v4`.

## Pruebas (Fase 2)

- `node --check app.js` y `node --check sw.js`: OK.
- Servidor local: `Index.html`, `app.js`, `styles.css`, `sw.js` y
  `manifest.json` devuelven 200.
- Verificación de IDs: 150 IDs en HTML, 0 duplicados; 121 IDs
  usados en `app.js`, 0 faltantes (el único aparente,
  `btn-cancel-edit`, se crea dinámicamente en `markEditing()`).
  32 `onclick="app.*"` en HTML resuelven a método; 8 `data-target`
  con su sección; 4 sub-vistas de Gimnasio con su botón y su
  contenedor; colocación verificada (1RM y calculadora en Entrenar,
  gráfica e historial en Historial, rangos en Rangos, Top en Top,
  banner antes de las sub-pestañas, `backup-file-input` solo en
  Copia).
- **Smoke test en Node** (`/tmp/v4test/run.mjs`, no forma parte del
  repo): el `app.js` real con Firebase redirigido a un stub y un DOM
  falso construido desde el `Index.html` real — **45 comprobaciones,
  0 fallos**: arranque, `switchTab` a las 8 pestañas, las 4
  sub-vistas de Gimnasio (visibilidad + `.active` + gráfica
  `gymProgressionChart` creada al mostrar Historial),
  `editItem('gym')` desde Historial → Entrenar con el formulario
  visible, `cancelEdit` → lanzador, `restoreGymDraft` → Entrenar,
  `renderAll` con datos (doughnut, radar, estadísticas, conteos de
  Copia), `renderCharts` en claro y en oscuro
  (`Chart.defaults.color #4c5a50` / `#edf3ea`), toast creado.
  Durante la prueba se cazó y corrigió un bug real: el reemplazo de
  colores en `renderCharts()` había reescrito también los literales
  de las nuevas constantes (`const chartTick = … : chartTick`,
  error de TDZ en ejecución).
- **No probado:** inicio de sesión real ni guardado en Firestore
  (sin credenciales; el stub no escribe nada), ni el aspecto final
  en un móvil real (sin navegador en este entorno). Para probarlo:
  abrir la rama en el móvil, recorrer las 8 pestañas y las 4
  sub-vistas de Gimnasio, recargar con un borrador, y comprobar que
  siguen las gráficas, el círculo, el botón «Nuevo Ejercicio» y el
  Top Global.

## Pruebas (Fase 3 — verificación independiente, 2026-12-11)

Revisión hecha desde cero sobre el árbol de trabajo, sin fiarse del
resumen de la Fase 2. **0 bugs de código encontrados; 3 inexactitudes
del borrador corregidas en esta sección** (estado, frase sobre
azul/cian, y recuento de `onclick`; el «círculo de porcentajes» se
aclara como el doughnut del dashboard).

- `node --check app.js` y `node --check sw.js`: OK.
  `manifest.json` es JSON válido. Servidor local: `Index.html`,
  `app.js`, `styles.css`, `manifest.json` y `sw.js` devuelven 200.
- IDs: 150 en `Index.html`, 0 duplicados; 121 usados en `app.js`,
  0 faltantes (el único aparente, `btn-cancel-edit`, se crea
  dinámicamente en `markEditing()`). Los 32 métodos `app.*` /
  `arcade.*` de los 44 `onclick` resuelven; los 8 `data-target`
  tienen su sección `tab-*`; las 4 sub-vistas de Gimnasio tienen su
  botón y su contenedor; `switchGymView()` llama a `renderCharts()`.
- Colocación: 1RM/calculadora en Entrenar, gráfica e historial en
  Historial, rangos en Rangos, Top en Top, banner de borrador por
  encima de las sub-pestañas, `backup-file-input` solo en Copia.
  Barra inferior: 5 botones. Sin `<style>` duplicado en `Index.html`.
- Firebase: el diff `origin/main` no toca ninguna línea de
  `firebaseConfig`, `atletismo_users`, `loadUserData()` /
  `saveToCloud()` / `resetData()` (solo cambia su número de línea);
  ningún campo nuevo obligatorio; borradores y temporizadores solo
  en localStorage. La rama oscura de `renderCharts()` usa ya las
  constantes correctas (`chartTick`/`chartGrid`/`chartInk`), sin el
  error de TDZ que la Fase 2 cazó y corrigió.
- **Smoke test de la Fase 2 re-ejecutado** (`/tmp/v4test/run.mjs`,
  app.js real con Firebase a stub y DOM falso del `Index.html`
  real): **45 comprobaciones, 0 fallos**.
- **Lógica pura en Node** (`/tmp/v4test/pure.cjs`, funciones
  extraídas del `app.js` real): **16 comprobaciones, 0 fallos** —
  `computeRestRemaining` (90 s restantes, 0 al llegar, 0 si pasa,
  pausa, sin hora de fin), `isTimeSeries`/`timeSeriesTotal`,
  `fmtMMSS`, `mergeCatalogue` (conserva customs, añade base) y
  `calculateExerciseRank` (Sin Rango con 1RM 0, tier válido con
  progreso 6–100, último tier al 100 % por encima del máximo,
  grupos de banca y peso muerto).
- **No probado (igual que en Fase 2):** inicio de sesión real ni
  guardado en Firestore (sin credenciales), ni el aspecto final en
  un móvil real (sin navegador en este entorno).

## Pendiente / decisiones abiertas (del plan §9 y §4)

1. **Picker de ejercicios en hoja inferior (§4.5): NO hecho en v4.**
   Se mantiene el `<select>` agrupado con buscador. Es el cambio de
   JS mayor y el resto de v4 ya funciona; queda para **v4.1**.
2. **Círculo de objetivo semanal en Inicio (§4.1):** no añadido;
   el resumen semanal ya existe. ¿Se quiere el donut de 132 px con
   los datos de `renderWeeklySummary()`?
3. **Barra inferior con 5 botones (§3.2):** aplicada. Si Víctor usa
   Arcade o Ranking a diario, puede volver a 7 (coste: etiquetas
   de 9 px).
4. **Partir `app.js` en módulos ES (opción D, §5):** no hecho;
   queda para v4.1 o más adelante. El stack sigue siendo
   HTML/JS vanilla + Tailwind CDN + Chart.js, sin build: el ZIP se
   sigue probando abriendo `Index.html` y GitHub Pages sigue sin
   Actions.

---

## Ronda 4.1 — pulido hasta las 08:00 (2026-12-11, rama `mejora-v4`, sin push)

Aplicadas las dos auditorías de la Ronda 4 (bugs + diseño/UX) y las tres
funciones pendientes de la Ronda 4. Nada eliminado: gráficas, círculo %,
Nuevo Ejercicio, editar, copia JSON, buscadores, resumen semanal, SW,
tiempo, descanso por hora de fin, borrador, rangos/PRs, Top Global y
Arcade siguen intactos. Firebase sin cambios de estructura (misma
colección, mismos campos; lo nuevo es solo localStorage o lógica).

### Bugs corregidos (numeración de la auditoría)

1. **Carga con fallo de red ya no puede borrar el historial.** Nueva
   bandera `this._dataLoaded` (solo `true` tras carga correcta);
   `saveToCloud()` no escribe si no se cargó y avisa con toast; el
   `catch` vacío de `loadUserData()` ahora muestra el banner
   `#load-error-banner` con botón «Reintentar carga»
   (`retryLoadUserData()`). El error de guardado también se muestra.
2. **Borrador y descanso por usuario.** Claves localStorage con sufijo
   `:<uid>` (`gymDraftKeyFor`/`restTimerKeyFor`); el borrador lleva
   `userId` y se valida al restaurar; `logout()` limpia el borrador,
   para el descanso y el reloj de sesión. Se lee la clave global vieja
   como legado (una sola versión).
3. **Importar backup con sesión sin `ejercicios` ya no rompe.**
   `validateBackupData()` normaliza con `normalizeGymSession()`
   (ejercicios/series siempre arrays) y `renderGymList()` usa `?.`.
   Series mezcladas peso/tiempo en un ejercicio se dividen en dos
   entradas/tarjetas (`splitMixedSeries` + `agregarEjercicioGym`),
   nunca se pierden en silencio.
4. **Editar desde Historial conserva la duración.** Se guarda
   `_editingGymDuration` al entrar en edición y `saveGym()` la usa;
   al entrar se paran reloj y descanso previos.
5. **Descanso nuevo ya no se autodestruye.** El `setTimeout` de
   `finishRestTimer()` guarda su id en `_restHideTimer` y
   `startRestTimer()`/`stopRestTimer()` lo cancelan.
6. **Editar desde Historial no descarta el entreno en curso.**
   `editItem('gym')` hace `saveDraftNow()` (síncrono) antes de vaciar
   el formulario y avisa con toast.
7. **`rmBase` ya puede bajar.** `recomputeRmBaseFor(ejercicios)`
   recalcula desde gym + tests; `saveGym()` (al editar) quita la
   sesión vieja antes de calcular y la restaura si se cancela el
   guardado por falta de series; `deleteItem()` (gym/tests) y
   `saveTestGym()` (al editar) también recomputan. Los 1RM puestos a
   mano con `editarRM()` en la sesión actual se conservan como suelo
   (`_manualRmBase`); ver limitación abajo.
8. **Service worker.** Solo `cache.put` si `resp.ok`; las navegaciones
   (`mode === 'navigate'`, incluida `/`) sirven la `Index.html`
   cacheada. Caché subida a `athletics-pro-v4-1`.
9. **`startGymWorkout()` limpia el borrador viejo** (`clearGymDraft()`
   al iniciar un entreno nuevo, no al restaurar).
10. **Descanso expirado con la app cerrada avisa:** toast «Tu
    descanso terminó mientras la app estaba cerrada».
11. **El borrador caduca a las 48 h** (`isDraftExpired`, 48 h).
12. **Calculadora de discos avisa del resto:** «+ 0,5 kg/lado sin
    disco exacto» cuando el resto por lado es ≥ 0,05 kg.
13. **No se guardan registros vacíos:** `saveEspecifico()` exige
    disciplina + contenido; `saveCompeticion()` exige nombre +
    resultado, con toast de error.
14. **Sospecha (carrera del nombre al registrarse): aplicada.** El
    nombre queda en `_pendingUserName` y la carga se marca válida
    antes del primer guardado; `onAuthStateChanged` lo aplica si la
    carga no trajo nombre.
15. **Sospecha (Top Global solapado): aplicada.** `renderGymTopGlobal()`
    memoiza la promesa en curso y el cuerpo lleva un contador de
    generación: una llamada vieja ya no reescribe el tbody.

### Diseño/UX (P0–P2)

- **P0-1:** `body.tiene-descanso main { padding-bottom: 200px }`
  (clase al mostrar la barra, se quita al pararla); en <380 px se
  ocultan −15s/+15s; botones de la barra min. 44 px.
- **P0-2:** `--accent-strong` → `#3f7300` (≈5,9:1 sobre blanco),
  `--ink-3` → `#5c6b60`, `--gold` → `#7a5c00`; títulos de sección en
  tinta (el verde queda en icono/barra); píldora activa con texto
  `#131a15`.
- **P0-3:** barra inferior **5 + «Más»** (decisión: NO a 7 botones,
  que dejarían etiquetas de 9 px). La hoja «Más» lleva Competiciones,
  Arcade, Ranking y Copia; `aria-current` sincronizado en ambas
  navegaciones y en la hoja.
- **P0-4:** rango Olímpico estático: borde dorado, fondo
  `--accent-soft`, texto tinta; eliminados keyframes, gradientes y
  `.olympic-text-chromatic` (también en `RANK_TIERS` y en
  `renderOlympicRanks()`).
- **P0-5:** paleta única de gráficos (verde, voltio, tinta, gris,
  dorado solo 4ª serie); heatmap en verde/voltio. Se conservan como
  semánticos: colores de tier, colores reales de discos y W/F
  unificados (W voltio con texto tinta, F `--danger` con fondo
  `--danger-soft`).
- **P0-6:** `.btn-icono` (44 px) en check de serie, timer, ✕,
  editar/eliminar y pausa de descanso; `.gym-type-btn` a 44 px;
  estadísticas en vivo a 2 columnas en <480 px. (El número de serie
  queda en 36 px: 44 px rompería la rejilla de 12 columnas de la
  serie; documentado como desviación.)
- **P1-7:** `.btn-primary` único (verde, texto tinta, 48 px, radio
  14) aplicado a los envíos principales.
- **P1-8:** Nuevo Ejercicio con modal (formulario con select de grupo
  muscular, botones 48 px). El resto de `prompt()`/`confirm()`
  (editar 1RM, cambiar nombre, nombre de rutina, confirmar
  eliminar/restaurar) sigue nativo: pendiente, ver abajo.
- **P1-9:** `.toast-success` (voltio, texto tinta) y `.toast-info`
  (superficie, borde); icono por tipo, `role="status"`, 4 s.
- **P1-10:** `emptyStateHTML` con icono Lucide 32 px, título + texto
  + CTA siempre (gimnasio vacío: «Empezar entrenamiento» →
  `switchGymView('entrenar')`; sin resultados: «Limpiar búsqueda»);
  gráficos sin datos no crean el chart y muestran estado vacío.
- **P1-11:** `updateRestTimerUI` usa variables CSS (sin
  `text-red-400`/`text-emerald-400`); listener `matchMedia` dark →
  `renderCharts()`; el color de la barra de progreso lo pone JS.
- **P1-12:** eliminados `outline: none !important` y
  `focus:outline-none`; foco único `:focus-visible` (3 px
  `var(--accent)`, offset 2 px).
- **P2 (lo que cupo):** título «Athletics Pro — Atletismo»; banner
  de sincronización duplicado eliminado (queda el de la cabecera);
  glosario 1RM/PB/PR/RPE en Inicio; «Saltar» → «Terminar descanso»;
  sub-pestañas con borde/sombra; envíos de formulario a 48 px;
  «Guardar test» corto; botones táctiles Arcade cortos; email oculto
  en <640 px; calculadora 4 por fila en <480 px; tablas con
  min-width 640 px. El banner de borrador sigue **siempre visible
  en Gimnasio** (decisión: la auditoría de la Ronda 4 lo puso por
  encima de las sub-pestañas justo para no perderlo al recargar en
  Rangos; limitarlo a Entrenar obligaba a confiar en el cambio
  automático de vista). «Cuerpo completo» no aparece en el código
  (no había nada que renombrar).

### Funciones pendientes de la Ronda 4 (hechas ahora)

- **Picker de ejercicios en hoja inferior:** buscador arriba, grupos
  como títulos, filas de 54 px con +, fila «+ Nuevo ejercicio» que
  abre el modal. Sustituye al `<select>` visible en las tarjetas de
  gimnasio (el `<select>` queda oculto con el mismo valor: escribe
  en el mismo estado vía `onGymExerciseChange`, así rangos, series
  previas, PRs y guardado funcionan igual) y también en test-gym
  (botón «Elegir…»). En escritorio es modal centrado.
- **Círculo de objetivo semanal en Inicio:** donut de 132 px con los
  datos de `renderWeeklySummary()`. **Mide % de días activos de la
  semana (X/7):** el máximo es la semana misma; no se inventa ningún
  objetivo (p. ej. no se usa el volumen vs. la semana anterior como
  «objetivo», porque la semana anterior no es una meta).
- **Exportación parcial:** en Copia, exportar solo competiciones /
  gimnasio / tests / específico con el mismo formato de campo
  (`{competiciones: [...]}`). **Importar un parcial fusiona por id**
  (añade nuevos, actualiza existentes, con confirmación y conteos);
  nunca sobrescribe el resto con `[]`. Un archivo completo (con
  `userId` o con las 4 secciones) sigue sobrescribiendo con aviso.
- **NO se partió `app.js` en módulos ES:** demasiado riesgo de romper
  imports del SW y el arranque por el beneficio; se documenta como
  no hecho y por qué (igual que en v4).
- **Barra inferior: decisión 5+Más** (ver P0-3).

### Probado en esta ronda

- `node --check app.js` y `node --check sw.js`: correctos.
- Servido en local (`python3 -m http.server`): 200 en `Index.html`,
  `app.js`, `styles.css`, `sw.js` y `manifest.json`.
- IDs/`onclick`: 158 IDs en `Index.html`, 0 faltantes referenciados
  desde `app.js`, todos los `onclick` `app.*`/`arcade.*` resuelven
  (`/tmp/r41/ids.test.mjs`).
- Lógica pura en Node (`/tmp/r41/pure.test.mjs`, funciones extraídas
  del `app.js` real): `computeRestRemaining`, `fmtMMSS`,
  `filterExercises`/`groupExercises`, `mergeCatalogue`,
  `isDraftExpired` (48 h), `normalizeGymSession`/`splitMixedSeries`
  (mezcla peso/tiempo → dos entradas, sin perder series),
  `calcPlatesRemainder`/`fmtRemainderKg`, `mergeBackupSections`
  (fusión por id sin tocar el resto) y claves por usuario: todo pasa.
- **No probado:** inicio de sesión real ni guardado en Firestore
  (sin credenciales), ni aspecto final en un móvil real (sin
  navegador en este entorno). El picker, el modal, la hoja «Más» y
  el donut no se han podido clicar en un navegador real.

### Pendiente / decisiones abiertas tras la 4.1

1. **Modales para el resto de `prompt()`/`confirm()`:** editar 1RM,
   cambiar nombre, nombre de rutina personalizada y confirmación de
   eliminar/restaurar siguen con diálogos nativos (P1-8 parcial).
   ¿Se hace el modal de confirmación destructiva en la próxima ronda?
2. **1RM manuales de sesiones anteriores y `rmBase`:** el recomputo
   (bug 7) conserva como suelo solo los 1RM puestos a mano *en la
   sesión actual* (`_manualRmBase`, solo memoria). Un 1RM manual de
   una sesión anterior se puede perder al editar/borrar otra sesión
   del mismo ejercicio. Para conservarlo siempre haría falta un
   campo nuevo en Firestore (p. ej. `rmManual{}`); no se añadió en
   esta ronda para no tocar la estructura de datos. ¿Se añade?
3. **Número de serie a 44 px:** quedó en 36 px por la rejilla de la
   serie (ver P0-6). Si Víctor lo nota pequeño, habría que rediseñar
   la fila de la serie.
4. **Barra inferior:** si Víctor echa en falta Competiciones abajo,
   se puede reordenar qué 4 van fijas y qué va en «Más».

### Ronda 4.2 — rangos por ejercicio (2026-12-11, rama `mejora-v4.1-rangos-por-ejercicio`, sin push)

Víctor preguntó cómo se calculan los rangos y señaló lo obvio: 100 kg
en press banca no es lo mismo que en elevaciones laterales. Tenía
razón: `getExerciseProfile()` usaba solo 7 escalas por familia (por
palabras clave), así que las laterales se medían casi con la escala de
banca y salían en Hierro I aunque fueran un buen peso.

- **Nueva tabla `EXERCISE_RANK_PROFILES` en `app.js`:** escala propia
  [minRatio, maxRatio] (1RM / peso corporal) para 35 de los 39
  ejercicios del catálogo. Sin escala: los 3 de tiempo (Plancha,
  Plancha Lateral, Hollow Hold) y Burpees, que no tienen 1RM y siguen
  sin rango, como antes.
- **Criterio de los kilos:** barra/máquina = carga total; mancuerna =
  peso de UNA mancuerna (press, remo, curl martillo, aperturas,
  laterales); dominadas/fondos = lastre añadido. Ejemplos: banca
  0,40–2,15 (igual que antes), sentadilla 0,55–2,75, peso muerto
  0,65–3,10, laterales 0,05–0,40, curl de bíceps 0,15–1,00, prensa
  0,80–4,00, dominadas 0,05–0,60 de lastre.
- **`getExerciseProfile()`** busca primero la escala exacta por nombre
  (sin tildes ni mayúsculas) y, si el ejercicio es creado por el
  usuario, usa la escala por familia de antes, sin cambios.
- **No cambia nada más:** la fórmula del 1RM (Epley), los 25 rangos
  (Hierro I → Olímpico), el rango global (media de los 5 mejores) y
  Firebase siguen igual. Los rangos antiguos pueden subir o bajar al
  recalcularse con la escala afinada; es el efecto buscado.
- **Pruebas:** `node --check` limpio; Index.html y app.js dan 200 en
  local; 7 pruebas de lógica extraídas del `app.js` real (35 escalas
  válidas, 39 del catálogo cubiertos, banca 100 kg @75 kg sigue en
  Rubí I, laterales 10 kg @75 kg pasan de Hierro I a Bronce III,
  fallback por familia para ejercicios personalizados, sin 1RM → Sin
  Rango, nombres con tildes/mayúsculas). No probado: inicio de sesión
  real ni aspecto en un móvil real.

### Ronda 4.3 — tests y específico profesional, todo junto (2026-12-11, rama `mejora-v4.1-rangos-por-ejercicio`, sin push)

Junta todas las mejoras pendientes en una sola entrega, sin quitar nada.

**Tests: el 1RM estimado ya se actualiza solo, así que no hace falta otro tracker**
- Víctor tenía razón en parte: el test de fuerza (Epley) era redundante como tracker separado, porque el 1RM estimado ya se recalcula solo desde las mejores series y se ve en Rangos.
- Pero un 1RM probado de verdad no es lo mismo que uno estimado, así que la función no se borra: se reestructura.
- La pestaña Tests ahora arranca en **Campo / Lanzamientos** (jabalina, balón medicinal, triple de parado…), que no se calculan desde el gimnasio. El test de fuerza pasa a ser un flujo pequeño **"Verificar 1RM real"**: se guarda el kg levantado en 1 repetición, queda marcado con ✓ VERIFICADO en el historial, y actualiza `rmBase` como máximo. Los tests estimados antiguos se conservan (etiqueta "1RM ESTIMADO") y se pueden editar con su fórmula Epley original.
- No hay doble conteo: el mejor 1RM es un máximo (rmBase, series, tests); un test verificado que ya actualizó `rmBase` no suma dos veces. Si se borra un test verificado, `rmBase` se recalcula como antes.
- Entrada rápida: botón "✓ Verificar 1RM real" en la sección 1RM Base de Gimnasio, que abre el formulario de Tests con el ejercicio elegido.
- Se mantienen la gráfica de tests y todo el historial.

**Trabajo específico profesional**
- Formulario con estructura por bloques: **Calentamiento / Parte principal / Vuelta a la calma** (el campo antiguo `contenido` se construye con los 3 bloques, así el historial antiguo y el nuevo se leen igual).
- **Plantillas por disciplina** (Jabalina, Velocidad, Saltos, Lanzamientos, Fondo, Fuerza) que rellenan los 3 bloques; si ya hay texto, pide confirmación antes de sustituirlo. Botón **"Repetir última sesión"** que carga la última sesión de esa disciplina como base (fecha de hoy).
- Disciplina con desplegable (Jabalina, Velocidad, Saltos, Lanzamientos, Fondo, Fuerza, Técnica general, Otra con campo libre).
- Campos nuevos **opcionales**: tipo de sesión (Técnica/Fuerza/Velocidad/Resistencia/Competición/Recuperación), duración en minutos, foco técnico, viento y clima. Los campos antiguos (fecha, disciplina, RPE, contenido, notas) no cambian; los documentos antiguos sin los campos nuevos se leen igual.
- Historial mejorado: filtros por disciplina y por semana (esta, pasada, últimas 4), y estadísticas del filtro actual: sesiones, RPE medio y minutos totales.

**Modales en vez de prompt()/confirm()**
- Modal de confirmación genérico (`showConfirm`, promesa) para eliminar registros, restaurar/fusionar copias de seguridad y cancelar entrenos, y para cambiar de tipo Peso/Tiempo con series escritas.
- Modal para editar el 1RM manual, modal para cambiar el nombre de usuario y modal para guardar una rutina. Ya no queda ningún `prompt()`/`confirm()`/`alert()` nativo en la app (salvo el `prompt()` del sistema para instalar la PWA).

**1RM manuales que ya no se pierden**
- Nuevo campo opcional en Firestore: **`rmManual{}`** (por defecto `{}`). Al editar el 1RM manualmente se guarda ahí y es el suelo de `recomputeRmBaseFor()`: ya no se pierde al borrar o editar sesiones, ni al recargar (antes vivía en un Set solo de la sesión). Los documentos antiguos sin `rmManual` se leen igual y la fusión de copias parciales lo conserva.

**Qué se conservó (verificado con grep)**
- Escalas de rango por ejercicio de la v4.1 (`EXERCISE_RANK_PROFILES`, 35/39), gráficas (las 5), círculo de porcentajes, botón "Nuevo Ejercicio", editar registros, copia de seguridad JSON completa y parcial, buscadores, resumen semanal, service worker, ejercicios de tiempo, descanso por hora de fin, borrador, PRs, Top Global y Arcade.
- Datos: `firebaseConfig` sin cambios en el diff, colección `atletismo_users`, `loadUserData()`/`saveToCloud()`/`resetData()` sin cambios de estructura (solo se añade `rmManual` como campo opcional). API key no copiada fuera del repo.

**Archivos tocados**
- `app.js` (+515/−111 aprox. en la ronda), `Index.html` (formularios de Tests y Específico, 4 modales nuevos, botón Verificar 1RM), `MEJORA-V2.md` (esta sección).

**Pruebas**
- `node --check app.js` y `sw.js`: OK. Servidor local: Index.html, app.js, styles.css, manifest.json y sw.js dan 200.
- IDs: 157 usados, solo falta `btn-cancel-edit` (creado por JS al editar, como en rondas anteriores). 49 `onclick="app.*"` resuelven todos.
- Lógica pura en Node (`/tmp/test43.mjs`, funciones extraídas del `app.js` real): **24 comprobaciones, 24 pasadas** — plantillas (6, 3 bloques cada una), `buildEspContenido`, filtros por semana, `recomputeRmBaseFor` con `rmManual` (máximo entre series/test verificado/manual = 100; al borrar el test verificado baja al suelo manual 90; sin manual baja al estimado de series 81,7), `rmManual` en reset/load/backup, modales, `verificado:true`, Tests arrancando en lanzamientos, escalas v4.1 intactas.
- No probado: inicio de sesión real ni guardado en Firestore (sin credenciales), ni aspecto/clics en un móvil real.

**Pendiente de decisión de Víctor**
- ¿Subo la rama `mejora-v4.1-rangos-por-ejercicio` (ya con la 4.3 dentro) a GitHub como rama de prueba, o prefiere una vista previa aquí primero?
- ¿Le parece bien el donut de días activos como "objetivo semanal", o prefiere otra medida (volumen vs. semana anterior)?
- ¿Modal de confirmación destructiva ya cubierto; queda algo que aún use `prompt()` que haya visto en la app?

## Ronda 4.4 — recarga en pleno entreno (2026-12-11, rama `mejora-v4.4-recarga-entreno`, sin push)

**Qué fallaba exactamente (con la causa)**
1. Si recargaba en pleno entreno con ejercicios añadidos pero sin ninguna serie rellenada, lo perdía todo: `collectGymDraft()` solo guardaba si había alguna serie con kg/reps/tiempo > 0 o un nombre. Añadir ejercicios sin rellenar no contaba como "datos".
2. El guardado era con debounce de 400 ms y no había guardado al recargar/cerrar: una recarga rápida perdía los últimos cambios.
3. Al recargar, la app siempre arrancaba en Inicio: el aviso de borrador vive en Gimnasio y exige pulsar "Continuar" a mano, así que Víctor ni lo veía.
4. Si tras recargar pulsaba "Empezar" pensando en continuar, `startGymWorkout()` borraba el borrador viejo sin avisar (bug 9 de la 4.1).
5. Un borrador guardado como `:anon` (antes de iniciar sesión) quedaba huérfano: el fallback solo miraba la clave global sin sufijo, no `:anon`.
6. `switchTab()` no persistía la pestaña ni la sub-vista de Gimnasio, así que al recargar siempre caía en Inicio.

**Qué se cambió (solo `app.js`, +169/−22)**
- El borrador se guarda aunque el entreno lleve solo ejercicios añadidos sin series rellenadas (`shouldSaveGymDraft`: basta entreno activo + al menos una tarjeta de ejercicio o un nombre). Matiz: la tarjeta por defecto al empezar ya trae un ejercicio elegido, así que pulsar "Empezar" ya es intención de entrenar; ese entreno vacío se restaura con su reloj en marcha y se descarta con un toque ("Cancelar").
- Guardado síncrono en `beforeunload`, `pagehide` y cuando la página pasa a oculta (`visibilitychange`), además del debounce de 400 ms de siempre.
- Restauración AUTOMÁTICA al iniciar sesión (`restoreNavState`): si hay borrador válido y reciente, la app aterriza directamente en Gimnasio > Entrenar con el entreno tal cual (ejercicios, series hechas y pendientes, reloj de sesión desde su hora de inicio, descanso activo o pausado) y un toast "Entreno recuperado donde lo dejaste". Se descarta desde "Cancelar entreno" (modal de confirmación) o desde el banner si no se restaura.
- Navegación persistida en localStorage por usuario (`athleticsPro_navState_v1:<uid>`): pestaña actual y sub-vista de Gimnasio se guardan en `switchTab()`/`switchGymView()` y se restauran al arrancar. Sin borrador, vuelve a la pestaña donde estaba; con borrador, manda a Gimnasio > Entrenar aunque estuviera en otra pestaña.
- `startGymWorkout()` con borrador pendiente ya no borra en silencio: pregunta con modal ("Empezar uno nuevo" lo descarta; "Cancelar" sigue con el entreno anterior).
- Migración de claves de borrador: al buscar se miran en orden la clave del usuario, `:anon` y la global legada, y el borrador encontrado se migra a la clave del usuario; las otras claves se limpian para que un duplicado obsoleto no resucite. `clearGymDraft()` borra las tres claves.
- Dos trampas nuevas que se cazaron al hacerlo: (a) `saveDraftNow()` borraba el borrador pendiente si se recargaba antes de pulsar "Continuar" (al no haber entreno activo, `collectGymDraft()` devolvía null y lo eliminaba) y también lo borraría al editar una sesión guardada; ahora no toca el almacenamiento si no hay entreno en curso o si se está editando. (b) El orden de arranque ya era seguro: `renderAll()` no toca el formulario de gimnasio, y `resetGymFormToDefault()` corre antes de `restoreNavState()`, que reconstruye el formulario desde el borrador.
- Descanso expirado con la app cerrada: al restaurar, ya no desaparece en silencio; avisa con un toast (bug 10 de la 4.1). Una serie de tiempo en marcha al recargar conserva su tiempo acumulado en `tiempoSeg` (el cronómetro queda parado en ese tiempo; se puede reanudar con el botón de la serie).

**Qué se conservó (verificado con grep)**
- Las 5 gráficas, círculo de porcentajes, botón "Nuevo Ejercicio", editar registros, copia de seguridad JSON completa y parcial (`exportBackup`, `mergeBackupSections`), buscadores, resumen semanal, service worker, ejercicios de tiempo, descanso por hora de fin, rangos por ejercicio (v4.2), PRs, Top Global, Arcade, plantillas de específico y "Verificar 1RM" (v4.3).
- Datos: `firebaseConfig` sin cambios en el diff (0 líneas), colección `atletismo_users` sin tocar; borrador y navegación solo en localStorage, nunca en Firestore.

**Archivos tocados**
- `app.js` (+169/−22 en la ronda), `MEJORA-V2.md` (esta sección). `Index.html` no necesitó cambios: el banner de borrador queda como vía manual de reserva ("Continuar entreno" / "Descartar").

**Pruebas**
- `node --check app.js` y `sw.js`: OK. Servidor local: Index.html, app.js, styles.css, manifest.json y sw.js dan 200.
- IDs: 157 usados en JS, solo falta `btn-cancel-edit` (creado por JS al editar, como en rondas anteriores). 37 `onclick="app.*"` resuelven todos.
- Lógica pura en Node (`/tmp/test44.mjs`, funciones extraídas del `app.js` real): **31 comprobaciones, 31 pasadas** — se guarda el borrador con ejercicios sin series (el fallo principal), no se guarda sin entreno activo ni editando, migración `:anon`/global (usuario gana, otro usuario se rechaza, caducado > 48 h se rechaza, exactamente 48 h no caduca, JSON roto se salta), arranque con borrador → Gimnasio/Entrenar, sin borrador → pestaña y sub-vista guardadas (Tests, Rangos, Historial), nada guardado → Inicio, y supervivencia del reloj (30 min transcurridos) y del descanso (45 s restantes, pausado con 37 s, expirado detectado).
- No probado: inicio de sesión real ni guardado en Firestore (sin credenciales), ni recarga real en un móvil (sin navegador en este entorno). La restauración automática, el aviso al pulsar "Empezar" con borrador pendiente y la vuelta a la pestaña anterior están pendientes de prueba manual por Víctor.

**Pendiente de decisión de Víctor**
- ¿Subo la rama `mejora-v4.4-recarga-entreno` a GitHub como rama de prueba, o prefiere una vista previa aquí primero?
- Si al recargar le restaura un entreno vacío (solo pulsó "Empezar" y no hizo nada), ¿le parece bien que vuelva a él con el reloj en marcha, o prefiere que un entreno sin ninguna serie hecha no se restaure?

## Ronda 4.5 — descansos y navegación tras recargar (2026-12-11, rama `mejora-v4.5-descansos-y-navegacion`, sin push)

Víctor probó la 4.4 y dijo: al recargar le salía lo de "continuar entreno" (el banner, no la restauración automática), los descansos no le contaban bien, y le seguía llevando a Inicio en vez de quedarse en Gimnasio.

**Causa raíz 1 — el descanso nunca se restauraba tras iniciar sesión.** `restoreRestTimer()` solo se llamaba en `initApp()`, ANTES de que Firebase devolviera el usuario: `currentUser` aún era null, así que buscaba la clave `:anon`, pero el descanso se había guardado con la clave `:<uid>` al iniciarlo ya logueado. El fallback solo miraba la clave global, no la del uid. Y tras iniciar sesión (`onAuthStateChanged`) `restoreRestTimer()` NO se volvía a llamar nunca. El descanso se perdía o no contaba.

**Causa raíz 2 — la foto del descanso dentro del borrador quedaba desactualizada.** `collectGymDraft()` guarda `rest` solo con el estado del momento del último guardado, pero `startRestTimer()`, pausar/reanudar y +15 s NO disparaban ningún guardado del borrador (solo `persistRestTimer()`). El borrador se guardaba por `input`/`change` del formulario, así que si empezaba un descanso y recargaba sin tocar el formulario, el borrador traía `rest: null` y `restoreGymDraft()` no restauraba nada. Peor: al cancelar un descanso a mano (`stopRestTimer()`), el borrador conservaba la foto vieja con la hora de fin en el futuro, así que al recargar el descanso cancelado RESUCITABA.

**Causa raíz 3 — la navegación no se persistía al recargar.** `beforeunload`/`pagehide` solo llamaban a `saveDraftNow()`, no a `persistNavState()` (solo `visibilitychange` al ocultar la página lo hacía, y en móvil no siempre llega antes de la recarga).

**Sospecha 4 — el banner en vez de la restauración automática.** Lo que describe Víctor (banner "continuar entreno" + caer en Inicio) es exactamente el comportamiento de la versión que sirve el sitio en vivo (`main`), no el de la rama 4.4: la 4.4 restaura sola sin banner. Para probar la 4.4/4.5 hay que descargar el ZIP de la rama y abrir `Index.html`, NO usar la app instalada ni la web en vivo, que sirven `main` hasta que Víctor fusione. Aun así, se encontró y corrigió una vía por la que la rama podía comportarse como la vieja: `checkGymDraft()` enseñaba el banner siempre que había borrador, y si `restoreGymDraft()` fallaba en silencio (antes no devolvía nada), Víctor se quedaba en Inicio con el aviso escondido dentro de Gimnasio. Ahora `restoreGymDraft()` devuelve booleano y, si falla, se enseña el banner como vía manual.

**Qué cambió**
- `restoreRestTimer()` ya NO se llama en `initApp()` (pre-login). Se llama tras iniciar sesión, dentro de `restoreNavState()`: con borrador (como reserva si el borrador no trae foto del descanso) y sin borrador (descanso suelto). Busca en las tres claves (usuario, `:anon`, global legada, con `selectRestCandidate()` nuevo) y migra a la del usuario; un descanso caducado se borra y avisa una sola vez con toast; uno de otro usuario se rechaza.
- Cada cambio de descanso sincroniza el borrador: al iniciar, pausar, reanudar y +15 s se llama a `saveDraftNow()` + `syncDraftRest()` (nuevo: actualiza SOLO la foto `rest` del borrador ya guardado, sin reconstruirlo ni crearlo si no lo hay). Al terminar o cancelar el descanso, `clearDraftRest()` (nuevo) borra la foto del borrador para que no resucite.
- `beforeunload` y `pagehide` guardan TAMBIÉN la navegación (`persistNavState()`), además del borrador.
- `readNavState()` también busca las tres claves y migra (antes solo la del usuario).
- `restoreNavState()` es ahora el único punto de restauración tras iniciar sesión: con borrador restaura el entreno (Gimnasio > Entrenar) y si falla enseña el banner; sin borrador restaura el descanso suelto y la pestaña/sub-vista guardada. La sub-vista se fija ANTES de `switchTab()` para que el `persistNavState()` de este no guarde la vieja a medio cargar.
- `restoreGymDraft()` devuelve true/false (con try/catch) y usa `applyRestSnapshot()` (nuevo, compartido con `restoreRestTimer()`): hora de fin absoluta si está activo (con tick arrancado siempre), segundos guardados si estaba pausado, false si caducó (entonces avisa una vez y limpia foto y claves).
- Durante el trabajo, el test cazó y se corrigió un bug introducido por la propia edición: al añadir los helpers nuevos se había borrado `selectDraftCandidate()` del archivo (el borrador no se habría encontrado nunca). `node --check` no lo caza (es un ReferenceError en tiempo de ejecución); lo cazó `/tmp/test45.mjs`.

**Qué se conservó (verificado)**
- Las 5 gráficas, círculo de porcentajes, botón "Nuevo Ejercicio", editar registros, copia de seguridad JSON completa y parcial, buscadores, resumen semanal, service worker, ejercicios de tiempo, descanso por hora de fin, rangos por ejercicio (v4.2), PRs, Top Global, Arcade, plantillas de específico y "Verificar 1RM" (v4.3).
- Datos: `firebaseConfig` sin cambios en el diff (0 líneas), colección `atletismo_users` sin tocar; borrador, descanso y navegación solo en localStorage, nunca en Firestore.

**Archivos tocados**
- `app.js` (+296/−102 en la ronda), `MEJORA-V2.md` (esta sección). `Index.html` no necesitó cambios.

**Pruebas**
- `node --check app.js` y `sw.js`: OK. Servidor local: Index.html, app.js, styles.css, manifest.json y sw.js dan 200.
- IDs: 157 usados en JS, solo falta `btn-cancel-edit` (creado por JS al editar, como en rondas anteriores). 37 `onclick="app.*"` resuelven todos.
- Lógica pura en Node (`/tmp/test45.mjs`, funciones extraídas del `app.js` real): **37 comprobaciones, 37 pasadas** — secuencia completa de recarga simulada: descanso de 90 s, recarga a los 30 s → quedan 60 s; pausado con 37 s conserva sus segundos aunque pasen 10 min; expirado avisa y no resucita (quedan 0 s); descanso suelto sin borrador se restaura (50 s); migración `:anon` (85 s); otro usuario rechazado; JSON roto y descanso vacío se saltan; sin borrador → Gimnasio/Rangos, con borrador → Gimnasio/Entrenar; Tests se restaura; pestaña inválida se rechaza; nada guardado → Inicio; navegación `:anon` migra; descanso cancelado (rest:null + sin clave) no resucita; borrador con ejercicios sin series se sigue guardando (no regresa la 4.4); borrador de otro usuario o caducado > 48 h se rechaza; y 8 comprobaciones estáticas sobre el `app.js` real (beforeunload/pagehide persisten la navegación, `restoreRestTimer()` ya no se llama pre-login, cada cambio de descanso sincroniza el borrador, al terminar/cancelar se limpia su foto, `restoreGymDraft()` devuelve booleano).
- No probado: inicio de sesión real ni guardado en Firestore (sin credenciales), ni recarga real en un móvil (sin navegador en este entorno). Pendiente de prueba manual por Víctor: recargar en pleno descanso y comprobar que cuenta bien, recargar en Rangos y volver a Rangos, y recargar con un entreno y volver directo a Entrenar sin banner.

**Pendiente de decisión de Víctor**
- ¿Subo la rama `mejora-v4.5-descansos-y-navegacion` a GitHub como rama de prueba, o prefiere una vista previa aquí primero?
- IMPORTANTE para probar: hay que descargar el ZIP de ESTA rama y abrir `Index.html`. La app instalada y la web en vivo sirven `main`, donde sigue el comportamiento viejo (banner + Inicio). Si prueba desde la app instalada, verá el fallo aunque la rama esté bien.
- Si al recargar le restaura un entreno vacío (solo pulsó "Empezar" y no hizo nada), ¿le parece bien que vuelva a él con el reloj en marcha, o prefiere que un entreno sin ninguna serie hecha no se restaure? (Pregunta abierta desde la 4.4.)

## Ronda 4.6 — descanso siempre visible y actualización real en el móvil (2026-12-11, rama `mejora-v4.6-descanso-siempre-visible`, sin push)

**Causa raíz — el service worker no se actualizaba desde la 4.1.** `sw.js` (51 líneas) tenía `CACHE='athletics-pro-v4-1'`, estrategia cache-first para archivos locales y, en navegaciones, servía siempre el `Index.html` cacheado. El SW nuevo se instalaba (skipWaiting + clients.claim ya existían) pero como la caché se llamaba igual y el fetch era cache-first, el móvil seguía sirviendo el `app.js` viejo aunque GitHub ya tuviera la 4.5. `main` en GitHub ya contiene el código 4.5 (Víctor fusionó las ramas él mismo); el problema era que su móvil no lo recibía.

**Causa raíz 2 — la navegación guardada nunca validaba (bug real de la 4.4/4.5, cazado en esta ronda).** `APP_TABS` decía `'inicio'`, pero la pestaña real es `'dashboard'` (`id="tab-dashboard"` en Index.html) y `persistNavState()` guarda el id real que recibe `switchTab()`. `isValidNavState()` rechazaba SIEMPRE el estado guardado, así que al recargar se caía a Inicio aunque hubiera pestaña guardada. Es, con toda probabilidad, parte de lo que Víctor veía como "me lleva a Inicio". Corregido: `APP_TABS` usa los ids reales y `'inicio'` se normaliza a `'dashboard'` por compatibilidad con estados guardados viejos.

**Qué cambió**
1. **Actualización real al móvil.** `sw.js`: caché `athletics-pro-v4-6` y estrategia **network-first con fallback a caché** para navegaciones y archivos locales (se intenta la red primero; solo se cachean respuestas OK, nunca errores; sin red, la última versión cacheada). skipWaiting + clients.claim se conservan. Además `Index.html` pide `reg.update()` al cargar y recarga la página UNA vez cuando un SW nuevo toma el control (solo si ya había un SW controlando: en la primera instalación no recarga). Al volver a primer plano la app también pide `reg.update()`. **Regla para cada ronda futura: subir la versión de `CACHE` en `sw.js` (v4-7, v4-8…) y la marca `APP_VERSION` de `app.js`; si no, el móvil puede seguir sirviendo la versión anterior.**
2. **Marca de versión visible.** `APP_VERSION = 'v4.6 · 11 dic 2026 · a9e0661'` (el hash corto es el del commit que trae el código de esta ronda) se pinta en Copia de seguridad (`#app-version-label`, con texto estático igual en el HTML por si JS fallara) junto a instrucciones de qué hacer si el móvil muestra una versión anterior. Es lo que comprueba Víctor en su móvil.
3. **Restauración ANTES de la autenticación.** `persistNavState()`, `persistRestTimer()` y `saveDraftNow()` escriben, además de la clave `:<uid>`, un **espejo en la clave global sin sufijo** (legible sin usuario). Las limpiezas de `readNavState()` / `restoreRestTimer()` / `checkGymDraft()` ya no borran el espejo global (solo el duplicado `:anon`); al caducar o no haber nada válido sí se borra todo. `restorePreAuthState()` (nuevo, primera línea de `initApp()`, síncrono, sin esperar a Firebase) lee solo las claves globales, pinta la barra de descanso con los segundos que quedaban (o "En pausa") y la pestaña/sub-vista correctas — con borrador válido, Gimnasio > Entrenar — usando `applyNavStateLight()` (solo clases hidden/active, sin renders ni persistencia). Tras iniciar sesión, `restoreNavState()` re-verifica todo con la clave `:<uid>` y corrige si el espejo era de otro usuario o estaba caducado. Un descanso caducado antes de iniciar sesión se limpia en silencio y se avisa con toast tras el login (flag `_restExpiredWhileClosed`); nunca se enseña un toast detrás del modal.
4. **Descanso siempre visible.** Verificado el camino: `renderAll()`, `resetGymFormToDefault()`, el banner de borrador (vive dentro de la pestaña Gimnasio, en flujo normal) y el modal de login no ocultan la barra. Refuerzos: `styles.css` sube la barra a `z-index: 60` (por encima del modal, z-50, y de la hoja "Más") y `ensureRestBarVisible()` (nuevo) se llama tras el login para re-enseñarla si algo la hubiera tapado. Al recargar en pleno descanso la barra aparece con los segundos que quedaban, sin pulsar nada ni esperar a ningún aviso; si la restauración automática fallara de verdad, el banner es la vía manual (sin cambios).
5. **Notificación del descanso en el móvil.** `requestRestNotificationPermission()` (nuevo): al iniciar el primer descanso se ofrece UNA vez con explicación en un modal propio (no a ciegas); también hay botón y estado en Copia de seguridad. `showRestNotification()` usa `registration.showNotification()` con `tag: 'athletics-pro-rest'` (reemplaza la anterior) y, en el ZIP abierto como `file://` (sin SW), la `Notification` directa. Actualización **cada 5 s** (tramos de `restNotifBucket()` / `shouldUpdateRestNotif()`): Android limita la frecuencia de actualización y el SW no puede contar cada segundo de forma fiable; la cuenta exacta vive en la barra de la app, la notificación es la referencia visible y **el aviso de fin es lo fiable** ("¡Descanso terminado!", persistente, con vibración y sonido; usa el mismo tag, así que reemplaza la cuenta — no se cierra antes para no borrarlo por una carrera asíncrona). Pausa ("En pausa: MM:SS"), +15 s/−15 s y restauración tras recarga actualizan la notificación de inmediato (forzado). Al cancelar el descanso o guardar el entreno, `closeRestNotification()` la cierra (vía `getNotifications({tag})` + mensaje `rest-clear` al SW). El SW gestiona `message` (`rest-notify` / `rest-done` / `rest-clear` / `skip-waiting`), `notificationclick` (abre o trae al frente la app) y `notificationclose` (no hace nada: la barra sigue contando).
6. **No se partió `app.js`.** Se valoró dividirlo en `rest.js` / `draft.js` / `nav.js` clásicos, pero no ayuda: `app.js` es un módulo ES con imports de Firebase y una sola clase; descanso y navegación ya son independientes del resto (helpers puros de nivel superior + métodos de la clase), y partirlo añadiría orden de carga y estado compartido sin quitar ninguna dependencia. Sigue un solo archivo, sin build, funcionando en GitHub Pages y abriendo el ZIP como `file://` (sin SW en ese caso: la notificación usa la API directa y la app funciona online).
7. **Que no se pierda el entreno al recargar (repaso completo).** El camino ya era correcto (guardado síncrono en `beforeunload`/`pagehide`/`visibilitychange`, borrador con ejercicios sin series, restauración automática sin banner) y se verificó en las pruebas; esta ronda añade: `visibilitychange` al ocultar también persiste el descanso y fuerza la notificación, y el espejo global del borrador hace que la decisión pre-auth (¿hay entreno?) no dependa del usuario. El aviso "¿quieres seguir el entreno?" sigue siendo solo si la restauración automática falló de verdad.

**Qué se conservó (verificado)**
- Las 5 gráficas, círculo de porcentajes, botón "Nuevo Ejercicio", editar registros, copia de seguridad JSON completa y parcial, buscadores, resumen semanal, service worker, ejercicios de tiempo, descanso por hora de fin, rangos por ejercicio (v4.2), PRs, Top Global, Arcade, plantillas de específico y "Verificar 1RM" (v4.3).
- Datos: `firebaseConfig` sin cambios en el diff (0 líneas), colección `atletismo_users` sin tocar; borrador, descanso y navegación solo en localStorage, nunca en Firestore.

**Archivos tocados**
- `app.js` (+440/−71 aprox. en la ronda), `sw.js` (reescrito: network-first + mensajes de notificación), `Index.html` (tarjeta de versión/avisos en Copia de seguridad + registro del SW con `update()` y recarga al cambiar de controlador), `styles.css` (z-index 60 en la barra de descanso), `MEJORA-V2.md` (esta sección). Commits locales: a9e0661 (código) y 21410de (marca de versión con el hash del commit de código). Sin push, sin tocar `main`.

**Pruebas**
- `node --check app.js` y `sw.js`: OK. Servidor local (`python3 -m http.server`): Index.html, app.js, styles.css, sw.js y manifest.json dan 200.
- Lógica pura en Node (`/tmp/test46.js`, funciones extraídas del `app.js` real): **48 comprobaciones, 48 pasadas** — secuencia completa de recarga: descanso de 90 s, recarga a los 30 s → quedan 60 s, con `currentUser=null` al arrancar (clave global) y logueado después (clave `:<uid>`); restauración de pestaña antes de la autenticación (Rangos guardados, legado `'inicio'` → `'dashboard'`, pestaña inválida rechazada, con borrador → Gimnasio/Entrenar); pausado con 37 s conserva sus segundos aunque pasen 10 min; caducado se marca expirado y no resucita; descanso de otro usuario rechazado; borrador con ejercicios sin series se sigue guardando; borrador caducado > 48 h rechazado; notificación: tramos de 5 s (un descanso de 90 s genera 18 actualizaciones, no 90) y `force` en pausa/ajuste/fin; y comprobaciones estáticas sobre los archivos reales (network-first, solo se cachean OK, skipWaiting/claim, `notificationclick`/`notificationclose`, espejos globales escritos, cierre de notificación al terminar/cancelar, permiso con explicación y una sola vez, marca de versión y `reg.update()` en Index.html, z-index 60).
- No probado: inicio de sesión real ni guardado en Firestore (sin credenciales), ni recarga real en un móvil (sin navegador en este entorno). La notificación en Android real queda pendiente de prueba manual por Víctor (pasos abajo).

**Pendiente de prueba manual por Víctor (notificación en Android real)**
1. Descargar el ZIP de ESTA rama y abrir `Index.html` (la app instalada sirve `main` hasta que se fusione; desde ahí no se verá nada de esto). Mejor: probar en la web en vivo una vez fusionado, o reinstalar la PWA tras fusionar.
2. Iniciar un descanso de 90 s: debe aparecer un aviso explicando los avisos → "Activar avisos" → conceder el permiso de notificaciones cuando Android lo pida. (Si lo deniega, en Copia de seguridad > "Avisos de descanso" pone "bloqueados": hay que activarlos en Ajustes del navegador > notificaciones del sitio.)
3. Con la app en segundo plano: la notificación debe decir "Descanso: MM:SS restantes" y cambiar cada ~5 s; al terminar, "¡Descanso terminado!" (persistente) + vibración.
4. Cancelar un descanso a mitad: la notificación debe desaparecer. Recargar en pleno descanso: la barra aparece con los segundos que quedaban y la notificación retoma.
5. Comprobar la versión: Más > Copia de seguridad > "Versión de la app" debe decir `v4.6 · 11 dic 2026 · a9e0661`. Si dice una versión anterior, cerrar la app del todo y reabrirla con conexión; si sigue igual, borrar los datos del sitio y volver a entrar.

**Pendiente de decisión de Víctor**
- ¿Subo la rama `mejora-v4.6-descanso-siempre-visible` a GitHub como rama de prueba, o prefiere fusionar todo a `main` (4.4 + 4.5 + 4.6) para que le llegue a la app instalada? Sin fusionar (o sin probar el ZIP de esta rama), su móvil seguirá sirviendo `main` y no verá ninguno de estos cambios.
- Sigue abierta desde la 4.4: si al recargar le restaura un entreno vacío (solo pulsó "Empezar" y no hizo nada), ¿le parece bien que vuelva a él con el reloj en marcha, o prefiere que un entreno sin ninguna serie hecha no se restaure?

## Ronda 4.7 — el enlace de GitHub Pages ya no da 404

**Causa:** el archivo se llamaba `Index.html` con I mayúscula. GitHub Pages, al pedir `https://vviictorr.github.io/app-atletismo/`, busca `index.html` en minúscula y, como no lo encuentra, devuelve 404. Solo funcionaba escribiendo `/Index.html` a mano.

**Cambio:** renombrado a `index.html` (minúscula) con `git mv`, y actualizadas todas las referencias funcionales: `manifest.json` (`start_url` e `id`), `sw.js` (`LOCAL_FILES`, fallback de navegación y `openWindow`). Sin tocar nada de la app: ni Firebase, ni datos, ni funciones. Caché del service worker subida a `athletics-pro-v4-7` y marca de versión a `v4.7 · 11 dic 2026`, como manda la regla de cada ronda.

**Archivos tocados:** `index.html` (renombrado desde `Index.html`), `manifest.json`, `sw.js`, `app.js` (solo `APP_VERSION`), `MEJORA-V2.md` (esta sección).

**Pruebas:** `node --check app.js` y `sw.js` OK; servidor local: `/` (raíz) da 200 sirviendo `index.html`, `/index.html` 200, `app.js`/`styles.css`/`sw.js`/`manifest.json` 200. No probado: Pages en vivo hasta fusionar a `main` (Pages sirve `main`).

## Ronda 4.8 — instalación como app independiente (preparada, sin subir)

**Motivo:** Víctor señaló en BingeTracker que al instalarla se le abría dentro de Brave. Al revisar Athletics Pro por la misma trampa, el manifiesto solo declaraba un icono SVG incrustado como data URI, en un único tamaño 512 y con `purpose: "any maskable"` combinado, y el botón de instalar solo aparecía si el navegador ofrecía el instalador; si no, no había explicación dentro de la app.

**Cambio:** icono real `icon.svg` (fondo oscuro, rayo voltio con margen), manifiesto completo (`display_override` standalone, descripción, idioma, orientación y categorías) con iconos 192 y 512 `any` más 512 `maskable` por separado, tarjeta «Instalar como app» siempre visible en Copia de seguridad con estado (ya instalada / instalador disponible / acceso directo viejo que abre en el navegador) y explicación de borrar el acceso viejo y usar «Instalar app», no «Añadir a pantalla de inicio». Caché `athletics-pro-v4-8`, marca `v4.8 · 11 dic 2026`, `icon.svg` en la precarga del service worker. Sin tocar Firebase ni datos.

**Pruebas:** `node --check app.js` y `sw.js` OK, manifiesto JSON válido, servidor local 200 en `/`, `index.html`, `app.js`, `styles.css`, `sw.js`, `manifest.json` e `icon.svg`. No probado: instalación real en Android (pendiente de Víctor tras fusionar y reinstalar).

## Ronda 4.9 — icono igual que el de dentro de la app

- Icono de escritorio (móvil y ordenador) y de pestaña del navegador: cuadrado verde lima redondeado (`#8fd31e`, muestreado de la captura de Víctor) con el rayo negro, el mismo que se ve arriba a la izquierda dentro de la app. Sustituye al cuadrado ámbar de la 4.8.
- `icon.svg` y los favicon/apple-touch-icon en línea actualizados con el mismo diseño.
- Caché `athletics-pro-v4-9` y marca visible v4.9, como manda la regla de cada ronda.
- Para ver el icono nuevo en el escritorio hay que borrar el acceso/instalación vieja y volver a instalar con «Instalar app»; el icono ya instalado no se actualiza solo.

## Ronda 4.10 — icono clavado al de la foto

- Víctor pidió el icono exactamente como el de su captura: cuadrado verde lima con los bordes bien redondeados y el rayo negro grueso de dentro de la app (el `zap` de Lucide), no un rayo genérico.
- `icon.svg`: cuadrado con margen y radio 112 sobre lienzo 512, verde `#8fd31e`, rayo Lucide centrado con trazo redondeado. Favicon y apple-touch-icon con el mismo diseño.
- Caché `athletics-pro-v4-10` y marca visible v4.10.
- Para verlo en el escritorio: borrar el acceso/instalación vieja y volver a instalar con «Instalar app».

## Ronda 4.12 (14 dic 2026) — Márgenes móvil, añadir abajo, selector pantalla completa, aviso de descanso y PR

Captura de Víctor en móvil: filas de series desbordadas (ANTERIOR solapada
con el número y cortada, check sobre reps, X al borde), cabeceras
desalineadas/cortadas y barra de descanso fuera de pantalla por la derecha
(«Terminar descanso» cortado, reproducido a 390px terminando en x=437).
Causas: rejilla de 12 columnas sin poder encoger (`min-width:auto` e inputs
anchos; `.btn-icono` mínimo 44px dentro de columnas de ~59px), Tailwind CDN
inyectando `.grid-cols-12` DESPUÉS de styles.css y ganando a `.serie-row`
(corregido con selectores de dos clases), y barra de descanso en una sola
fila flex sin salto. Ahora columnas que encogen con `minmax(0,...)`, hijos
`min-width:0`, número 30px, check 40x44, X 28x44, insignia PR flotante,
cabeceras alineadas, «Kilos» y anterior «70 × 4», márgenes móviles menores,
buscador/selector a línea completa, cabecera sin solapes y barra de
descanso en dos filas (tiempo arriba; -15s/+15s/pausa/Terminar repartidos;
«DESCANSO ACTIVO» legible en oscuro; a 360px no desaparecen -15s/+15s).

A petición de Víctor en la misma ronda (sin subir todavía):
- Botón grande «+ Añadir ejercicio» al FINAL del entreno, antes de
  «Finalizar y Guardar»; arriba queda «+ Nuevo ejercicio».
- Selector como página nueva estilo Symmetry: pantalla completa con flecha
  atrás, título, buscador, grupos por parte del cuerpo y pie «+ Nuevo
  ejercicio»; en escritorio hoja centrada de 560px. Elegir añade la tarjeta
  al final, cierra y baja hasta ella; entreno y descanso siguen detrás y el
  botón atrás del móvil cierra el selector (history/popstate).
- Notificación de descanso (existía desde 4.6, no le saltaba): el permiso
  se pedía una sola vez en la vida de la app y si lo cerraba no volvía;
  concederlo con el descanso ya en curso no mostraba nada;
  `getRegistration()` podía venir vacío en el primer arranque. Ahora botón
  «Aviso en el móvil» en la propia barra mientras falte permiso (con texto
  para ajustes si está denegado), al concederlo con descanso en curso se
  muestra la cuenta al momento, `serviceWorker.ready` con timeout,
  icono/badge `icon.svg`, aviso final con renotify y vibración. Límite
  honesto: Android/PWA no actualiza cada segundo de forma fiable; cuenta
  cada 5s y aviso final fiable.
- PR en todas las series (Pullover 20x8 repetido): se comparaba el 1RM
  estimado SIN redondear (25,328) contra el historial REDONDEADO (25,3),
  así que repetir marcaba PR siempre. Ahora redondeado contra redondeado y
  contando las series anteriores de la sesión: repetir no es PR, primera
  vez marca una sola vez, calentamiento no marca.

Pruebas en Chromium real, modo oscuro: 32/32 (390/360/escritorio, todas las
pantallas sin desborde), 18/18 (añadir abajo, selector 390/360, descanso,
notificación simulada «Descanso: 01:30 restantes» y aviso final) y 6/6 PR
(20x8 x3 con historial = 0 PR; sin historial = solo la primera; superar =
PR una vez por marca). Marca «Athletics Pro v4.12 · 14 dic 2026», caché
`athletics-pro-v4-12`. **SIN SUBIR: ronda abierta, Víctor añadirá más cosas.**
Datos Firebase intactos.

## Ronda 4.13 local (14 dic 2026) — prototipo técnica + notificación 1 s

Sin subir. Marca «Athletics Pro v4.13 · 14 dic 2026», caché
`athletics-pro-v4-13`, datos Firebase intactos.

- **Técnica animada (prototipo):** botón «Técnica» en la tarjeta del
  ejercicio que despliega un muñeco pictograma SVG animado en bucle
  con 2-3 claves. Sistema por patrones reutilizables
  (`TECHNIQUE_PATTERNS`: fotogramas de articulaciones + claves; el
  render interpola). Solo sentadilla en el prototipo (Profunda,
  Frontal, Goblet y afines; Búlgara no, es patrón zancada).
  Respeta `prefers-reduced-motion` (pose baja estática).
- **Notificación de descanso cada 1 s** (antes 5 s): mismo tag,
  actualizaciones intermedias silenciosas sin renotificar, aviso
  final con vibración. Android puede agrupar/retrasar el repintado
  en segundo plano; la cuenta exacta sigue en la barra de la app.
- Pruebas Chromium real móvil oscuro 390px: 4/4 (botón solo en
  sentadilla, notificación 01:30→01:29→01:28 mismo tag silenciosa y
  final renotificando, panel sin desborde, sin errores de consola).
  Capturas y GIF en `~/workspace/atletismo-pruebas/v413-*`.
