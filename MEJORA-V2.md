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
