# 📓 BITACORA.md — Bitácora Maestra y Guía de Relevo para IA (STOPIX)

> **Última actualización:** 1 de enero de 2027  
> **Versión en producción:** `stopix-v72` (+ fix backend: limpieza de chat entre partidas y aislamiento multi-dispositivo con mismo nombre)  
> **URL en vivo:** https://stopix.fly.dev/  
> **Panel de estadísticas:** https://stopix.fly.dev/stats (JSON: `/api/analytics`)  
> **Repositorio GitHub:** https://github.com/ElPapacho/stopix  
> **Propósito:** Este archivo existe para que **cualquier IA o desarrollador** que retome el proyecto (si se acaban los tokens o se cambia de herramienta) entienda exactamente la visión del dueño, las reglas inquebrantables, la arquitectura modular, todo lo que ya está hecho, dónde quedamos y qué falta por hacer, trabajando siempre con el mismo criterio.

---

## 1. Visión del Proyecto y Estrategia

**STOPIX** es un juego multijugador en tiempo real de **Stop / Basta / Tutti Frutti** con estética **Arcade 16-bit Pixel Art**, inspirado en la estructura ágil de StopotS pero con identidad visual propia, avatares pixel art coleccionables, personalización total de temas/reglas y despliegue tanto en **Web/PWA** como próximamente en **Google Play Store**.

### Estrategia de 3 Modos de Juego (Definida por el dueño)
1. **Salas Públicas (Online — Nuestros servidores):** Alojadas en Fly.io. Siempre hay **5 salas oficiales activas** con bots encubiertos para que el juego nunca se sienta vacío.
2. **Salas Privadas (Online — Con código y PIN opcional de 4 dígitos):** Para jugar con amigos (hasta **20 jugadores**), cero bots, 100% personalizables en temas/reglas/letras.
3. **Modo Offline / Local sin Internet (Futuro — Solo App nativa Play Store):** Un celular actúa como servidor local (en el mismo Wi-Fi o zona Wi-Fi/hotspot compartido) y los demás se conectan sin internet. En la versión Web actual el botón muestra un aviso traducido indicando que llegará pronto en la app de Play Store (sin explicar detalles técnicos de host/hotspot).

---

## 2. Reglas de Oro Inquebrantables (OBLIGATORIO PARA TODA IA)

1. **ARQUITECTURA MODULAR OBLIGATORIA (Cero monolitos):**
   - **Nunca** volver a meter todo el código en un solo archivo gigante.
   - Cada **modal nuevo** va en su propio archivo en `public/js/modals/<nombre>.js`.
   - Cada **vista o pantalla nueva** va en su propio archivo en `public/js/views/<nombre>.js`.
   - Cada **función o motor de backend nuevo** va en `server/<nombre>.js`.
   - Los archivos **MAIN** (`server.js` en backend y `public/js/main.js` en frontend) SOLO importan, conectan e inicializan módulos.
   - Los estilos nuevos van en la hoja CSS correspondiente dentro de `public/css/` (`base.css`, `home.css`, `rooms.css`, `lobby.css`, `game.css`, `modals.css`) y sus reglas de modo claro en `public/css/light-theme.css`.
2. **Soporte obligatorio de 20 idiomas en TODO lo nuevo:** Cualquier botón, modal, texto, alerta o vista nueva DEBE agregarse a los 20 idiomas en `public/i18n.js` (`es, en, pt, fr, de, it, ru, zh, ja, ko, ar, hi, tr, nl, pl, id, vi, th, sv, uk`) usando `data-i18n` o `t()`.
3. **Soporte obligatorio de Modo Oscuro y Modo Claro en TODO lo nuevo:** Todo componente nuevo debe verse bien tanto en Dark Mode (predeterminado) como en Light Mode (`public/css/light-theme.css`).
4. **Diseño UI/UX y Responsive Dinámico (`ui-ux-vercel-pro`):**
   - Modales SIEMPRE centrados vertical y horizontalmente en móvil y PC (`.modal-backdrop { align-items: center; }`).
   - Botones táctiles `>= 44px`, inputs móviles `>= 16px` para evitar auto-zoom en iOS/Android, cero scroll horizontal (`overflow-x: clip`), márgenes `safe-area`.
5. **Versionado obligatorio de caché (Cache Busting):** Cada vez que se modifique CSS o JS, SIEMPRE incrementar `?v=NN` en `public/index.html` y actualizar `CACHE_NAME = 'stopix-vNN'` + `STATIC_ASSETS` en `public/sw.js` (incluyendo cualquier módulo nuevo agregado).
6. **Política de Bots:**
   - Salas **privadas**: **NUNCA** tienen bots ni botón de agregar bots.
   - Salas **públicas oficiales**: Escala exacta acordada con el dueño:
     - `0 humanos → 1 bot` (sala en espera, sin cuenta regresiva).
     - `1 humano → 2 bots` (el 2do bot entra sutilmente entre 2 y 5 segundos antes de iniciar).
     - `2 humanos → 2 bots`.
     - `3 a 9 humanos → 1 bot`.
     - `10 humanos → 0 bots` (el humano #10 reemplaza al bot).
   - **Nunca** mostrar etiquetas `BOT` en salas públicas (`isBot: false` en `sanitizeRoomState`).
   - Los bots solo responden palabras válidas de `data/bot_dictionary.js` que coincidan con la **letra Y categoría exacta** (tasa de respuesta humana 52%–72%; dejan el resto en blanco para no ganar siempre ni escribir incoherencias).
   - Si todos los humanos salen de una sala oficial en juego, la sala se reinicia automáticamente al lobby después de **10 segundos**.
7. **Marca de agua obligatoria:** Conservar al pie de página `Creado por DECJ GROUP · Desarrollado por TECH GROUP`.
8. **Seguridad:** NUNCA escribir, imprimir ni hacer commit de `FLY_API_TOKEN` ni credenciales en el repositorio.
9. **Regla de Avatares:** Mantener variantes de color solo sobre la **ropa** (nunca alterar el color de piel). Todos los colores (salvo el base) se desbloquean por personaje jugando `5 / 15 / 30 / 50 / 100` partidas con ese personaje.
10. **Cumplimiento de Play Store:** Revisar y actualizar `POLITICAS.md` ante cualquier cambio que afecte UGC/chat, privacidad, precios/ofertas, permisos o assets.

---

## 3. Arquitectura Modular y Mapa de Archivos Clave (`v40`)

### Backend (Node.js CommonJS)
- `server.js` (**MAIN Backend**, ~48 líneas): conecta rutas HTTP, WebSocket, motor de juego y las 5 salas oficiales.
- `server/state.js`: `rooms` Map compartido, puertos, constantes de tiempos y MIME types.
- `server/helpers.js`: normalización de texto, generación de código de sala, reglas por defecto, selección criptográfica de letras sin repetir, umbrales de reporte, sanitización y `broadcastRoom`.
- `server/officialRooms.js`: las 5 salas públicas oficiales (`PUB01`–`PUB05`), bots encubiertos, fórmula exacta de escalado, cuenta regresiva de 30s y reinicio tras 10s sin humanos.
- `server/gameEngine.js`: respuestas de bots, cálculo de puntajes, votación por categoría, temporizadores de ronda/votación/resultados y podio.
- `server/routes.js`: servidor de estáticos (con `Cache-Control`), `/health`, `/stats`, `/api/analytics`, `/api/presets`, `/api/rooms`.
- `server/wsHandlers.js`: enrutador completo de mensajes WebSocket y manejo de desconexiones/reconexión.
- `data/presets.js`, `data/bot_dictionary.js`, `data/analytics.js`: datos de categorías, avatares, diccionario de bots y estadísticas persistentes.

### Frontend JS (ES Modules nativos sin bundler)
- `public/js/main.js` (**MAIN Frontend**): importa e inicializa todos los módulos, modales y vistas; maneja boot, SW, invite `?room=` y reconexión móvil.
- `public/js/store.js`: estado global compartido (`state`), constantes de rangos/desbloqueos, `$` y helpers puros (`escapeHtml`, `normalizeText`, `startsWithLetter`, `isHost`, `createDefaultRules`).
- `public/js/audio.js`: sintetizador WebAudio 8-bit/16-bit + **Modal de Volumen (`modal-sound`)**.
- `public/js/avatarSprites.js`: renderizado resiliente de sprites + motor de recolor en canvas (solo ropa, cola máx. 3, 144px).
- `public/js/ui.js`: cambio de vistas, splash con fade suave, banners de fase, modales genéricos, toasts, emotes flotantes, compartir y tema Oscuro/Claro.
- `public/js/i18nClient.js`: motor cliente de 20 idiomas (`t`, `tCat`, `tAvatarName`, `tPackName`, `tVariantName`) + **Modal de Idiomas (`modal-language`)**.
- `public/js/profile.js`: persistencia local sin cuentas, niveles/rangos, desbloqueos por personaje + **Modal Desbloqueo de Color (`modal-unlock`)**.
- `public/js/network.js`: WebSocket, persistencia de sesión, reconexión automática, enrutador de mensajes + **Modal Confirmar Salida (`modal-confirm-leave`)** y emotes.
- `public/js/modals/avatarModal.js`: **Modal Selector de Personajes y Colores (`modal-avatar`)**.
- `public/js/modals/pinModal.js`: **Modales de PIN de 4 dígitos (`modal-private-pin`, `modal-enter-pin`)**.
- `public/js/modals/pwaOffline.js`: **Modal Jugar Offline (`modal-offline`)**, **Modal Instalar App (`modal-install`)** y captura de `beforeinstallprompt`.
- `public/js/modals/playDrawer.js`: **Modal Drawer en Partida (`modal-play-drawer`)** (Info/Letras, Jugadores, Chat).
- `public/js/views/rooms.js`: vista **Jugar · Salas** (Pública/Privada, acordeón, refrescar, Partida Rápida, entrar por código).
- `public/js/views/lobby.js`: vista **Lobby** (3 pestañas, tarjetas de jugadores, temas, reglas, letras, chat).
- `public/js/views/play.js`: vista **Tablero de Juego** + **Ruleta de Hexágono**.
- `public/js/views/voting.js`: vista **Validación / Votación** anónima por tema + reportes.
- `public/js/views/results.js`: vistas **Ranking de Ronda** y **Podio Final** (con empates y compartir).
- `public/i18n.js`: diccionario puro de datos para los 20 idiomas.

### Frontend CSS (Hojas modulares en `public/css/`)
- `public/css/base.css`: variables, reset, shell, fondo animado arcade `.arcade-bg`, splash `#loading-overlay`, botones, inputs, toasts, emotes.
- `public/css/home.css`: pantalla de inicio, logo, avatar showcase, rango, código rápido, marca de agua.
- `public/css/rooms.css`: navegador de salas, selector Pública/Privada, tarjetas acordeón y estados de sala.
- `public/css/lobby.css`: lobby, pestañas, tarjetas de jugadores, reglas, temas, caja de tema personalizado, chat.
- `public/css/game.css`: tablero 2 columnas, ruleta hexágono, banners de fase, votación, ranking de ronda y podio 1-2-3.
- `public/css/modals.css`: estilos de todos los modales centrados y drawers.
- `public/css/light-theme.css`: **todas** las reglas de Modo Claro (`html[data-theme="light"]`), cargada siempre al final.

### Otros Archivos Clave
- `public/index.html`, `public/sw.js`, `public/manifest.json`, `public/stats.html`, `public/icons/`, `public/avatars/`.
- `fly.toml`, `Dockerfile`, `POLITICAS.md`, `BITACORA.md`.

---

## 4. Historial de Todo lo Realizado (Hasta `stopix-v40`)

- **Base multijugador y diseño arcade (`v1`–`v18`):**
  - Renombrado completo a **STOPIX** con logo oficial pixel art.
  - 6 clases de avatares 16-bit con guiños reconocibles y recolor inteligente que cambia solo la ropa sin tocar la piel.
  - Perfil guardado en `localStorage` sin cuentas, flujo completo estilo StopotS (ruleta hexágono, STOP animado, votación anónima por categoría, reportes desde 4+ humanos, empates en podio, reconexión móvil).
- **Modo Claro/Oscuro, Audio, PIN y 20 Idiomas (`v19`–`v26`):**
  - Modo Claro y Oscuro completos, sonidos arcade sintetizados + volumen graduable, confirmación de salida, PIN de 4 dígitos, 20 idiomas completos, categoría `Ciudad o País` + creador de temas personalizados.
- **5 Salas Públicas Oficiales, Bots Encubiertos y Navegador de Salas (`v27`–`v31`):**
  - 5 salas públicas oficiales con fórmula exacta de bots, tarjetas acordeón expandibles, `⚡ PARTIDA RÁPIDA` y captura temprana PWA.
- **Progresión Local, Emotes, Analíticas y Estabilidad Móvil (`v32`–`v38`):**
  - Niveles/rangos en Home y Lobby, desbloqueo de colores (`5/15/30/50/100`), compartir resultados/logros, emotes flotantes, dashboard `/stats`, diffing DOM para 20 jugadores, diccionario real de bots por categoría, reinicio en 10s y modales centrados.
- **Splash sin borde blanco, Fondo Animado y Documentación (`v39`):**
  - Íconos sin borde blanco (`v4`), fondo animado arcade GPU (`.arcade-bg`) + splash orbital neón, creación de `POLITICAS.md` y `BITACORA.md`.
- **Reestructuración Modular Completa (`v40`):**
  - Backend dividido en `server/` (`state.js`, `helpers.js`, `officialRooms.js`, `gameEngine.js`, `routes.js`, `wsHandlers.js`) con `server.js` como MAIN de 48 líneas.
  - Frontend JS dividido en 17 ES Modules nativos bajo `public/js/` (core + `modals/` + `views/`) con `public/js/main.js` como MAIN.
  - Frontend CSS dividido sin pérdida en 7 hojas modulares bajo `public/css/` (`base`, `home`, `rooms`, `lobby`, `game`, `modals`, `light-theme`).
  - Creada regla de workspace `AGENTS.md` + skill global `modular-architecture`.
- **Nuevo Modo de Juego `🎨 ADIVINA` — Dibuja y Adivina (`v41`):**
  - Selector de modo principal en Home (`📝 CLÁSICO` vs `🎨 ADIVINA`) filtrando salas públicas/privadas y Partida Rápida.
  - 2 salas públicas oficiales adicionales (`DRAW01`, `DRAW02`) junto a las 5 Clásicas (`PUB01`–`PUB05`).
  - Módulos nuevos independientes: `server/drawEngine.js`, `public/js/views/draw.js` y `public/css/draw.css` + reglas en `light-theme.css` + 15 claves nuevas en los **20 idiomas** (`public/i18n.js`).
  - Flujo completo: misma ruleta hexágono para la letra + categoría aleatoria + dibujante rotativo → elección de palabra (3 sugerencias del diccionario o palabra propia) → Canvas táctil en vivo con 10 colores, 3 grosores, borrador, deshacer y limpiar → adivinanzas en tiempo real con puntaje progresivo (`15 / 12 / 10 / 8` pts al adivinar + `+5` pts al dibujante por acierto) + pista privada *"¡Muy cerca!"* → Ranking de ronda y Podio Final.
- **Play Store Readiness, Moderación UGC y Rediseño de Modos (`v42` — Último cambio):**
  - **Páginas legales públicas versionadas:** creadas `public/privacy.html` (`/privacy`) y `public/terms.html` (`/terms`), bilingües ES/EN con soporte Dark/Light, enlazadas desde el pie de página (junto a la marca de agua) y el modal `ℹ️ Cómo jugar`.
  - **Moderación UGC completa:** nuevo módulo `server/moderation.js` con filtro automático de groserías en apodos, nombres de sala, chat, temas personalizados, palabras de dibujo e intentos; botones **🔇 Silenciar** (con barra para restaurar) y **🚩 Reportar** en cada mensaje del chat de Lobby, Drawer en partida y chat de Adivina.
  - **Preparación Android / Play Store:** pantalla dedicada sin conexión `public/offline.html` integrada en `public/sw.js` (`stopix-v42`), nuevo módulo `public/js/androidBack.js` para interceptar el botón Atrás sin cerrar partidas abruptamente, y endpoint `/.well-known/assetlinks.json` configurable vía variables de entorno (`ANDROID_PACKAGE_NAME`, `ANDROID_SHA256_FINGERPRINT`).
  - **Mejoras en `🎨 ADIVINA`:** categorías predeterminadas y sugeridas 100% dibujables (`Animal`, `Personaje`, `Famoso`, `País`, `Objeto / Cosa`, `Comida`, `Deporte`, etc. — eliminados `Nombre` y `Apellido` de Adivina), diccionario A–Z completo para `Famoso` en `data/bot_dictionary.js` y traducción en los 20 idiomas.
  - **Selector de modo en Home rediseñado y animado:** identidad visual diferenciada (Ámbar/Rojo arcade para `📝 CLÁSICO` vs Violeta/Cian creativo para `🎨 ADIVINA`), subtítulos cortos, animaciones al cambiar de opción y banner descriptivo animado explicando la diferencia entre ambos modos en los **20 idiomas** + Modo Claro/Oscuro.
- **Pulido de Reglas, Categorías de `🎨 ADIVINA` y Footer en Tablet (`v43`):**
  - En salas `🎨 ADIVINA`, ocultadas en Lobby y tarjetas de salas las reglas exclusivas de Clásico (*Mínimo para gritar STOP*, *Puntuación 10/5*, *Validación de palabras*, *∞ Libre*) y reemplazada por la tarjeta de **Reglas de Puntuación de Adivina** (`+15/+12/+10/+8` + `+5` al dibujante) traducida en los **20 idiomas** + Modo Claro/Oscuro.
  - Eliminadas `Comida` y `Ciudad` de las categorías predeterminadas y sugeridas de `🎨 ADIVINA` (`Animal`, `Personaje`, `Famoso`, `País`, `Objeto / Cosa`, `Deporte` por defecto).
  - Corregido el margen inferior del footer (`Privacidad · Términos y Normas` + marca de agua) para que nunca quede tapado por la barra fija `¡INICIAR PARTIDA!` en móvil ni tablet.
- **Bots Encubiertos Dibujantes + Aprendizaje Anónimo + Rondas Justas + CTA Dinámicos (`v44` — Último cambio):**
  - **Rondas garantizadas en `🎨 ADIVINA`:** agregadas las opciones **`Todos 1×`**, **`Todos 2×`** y **`Todos 3×`** (en los 20 idiomas) junto a las rondas fijas (`3 / 5 / 7 / 10`), usando bolsa aleatoria justa (`drawTurnBag`) que garantiza que todos dibujen antes de repetir.
  - **Bots encubiertos en `🎨 ADIVINA`:** nuevos módulos `data/bot_drawings.js` (26 dibujos vectoriales reconocibles), `data/learned_drawings.js` (aprendizaje estrictamente anónimo de dibujos humanos adivinados, sin apodos ni IDs) y `server/drawBots.js` (reproducción trazo a trazo con pausas y micro-temblor humano + adivinanzas realistas solo cuando hay trazos en el lienzo).
  - **Botones Home dinámicos:** animaciones GPU (shimmer sweep, respiración sutil y micro-movimiento en íconos `⚡` y `🎮`) en `⚡ PARTIDA RÁPIDA` y `🎮 JUGAR · SALAS`, respetando `prefers-reduced-motion`.
  - **Privacidad actualizada (`v1.1`):** `public/privacy.html` y `POLITICAS.md` actualizados transparentando el aprendizaje anónimo de trazos adivinados.
- **Pulido Familiar + Retención de Anfitrión 90s + Adivina Monocromo (`v45`–`v48` — Último cambio):**
  - **Orden de Lobby (`v45`):** botón `¡INICIAR PARTIDA!` posicionado arriba del pie legal y marca de agua.
  - **Feed de adivinanzas y ganador real (`v46`):** el banner final celebra al ganador real que adivinó (`winnerName`) y los intentos de adivinanza se sincronizan y ven en vivo para todos (sin colapsar en móvil/tablet).
  - **Balance de `🎨 ADIVINA` (`v47`):** lienzo monocromo en tinta negra (sin paleta de colores, humanos y bots igual), categoría oculta para adivinadores por defecto con regla configurable (`showDrawCategory`, 20 idiomas), tiempo de dibujo predeterminado en `1m 30s` (editable hasta `3m`) y tiempo de selección de palabra en `60s`.
  - **Retención de Anfitrión 90s al compartir (`v48`):** si el anfitrión cambia a WhatsApp para compartir el enlace/código, el servidor conserva su rol de anfitrión por **90 segundos** (y 20s para el dibujante en turno) y reconecta automáticamente al volver (`focus` / `visibilitychange` / `pageshow`, hasta 15 reintentos); solo se transfiere de inmediato si pulsa explícitamente *"Sí, salir"* (`leave_room`). Confirmado límite de **20 jugadores** en salas privadas tanto en Clásico como en Adivina.
- **Teclado Móvil, Modo Horizontal Limpio y Reconexión Resiliente en `🎨 ADIVINA` (`v49`–`v51` — Último cambio):**
  - **Teclado y vista horizontal (`v49`–`v50`):** viewport con `interactive-widget=resizes-content` + detección `visualViewport` (`body.kbd-open`) para que al escribir en móvil no tape el tablero; layout horizontal a 2 columnas ocultando el pie de página durante partida activa para maximizar el lienzo; `manifest.json?v=5` con `"orientation": "any"`.
  - **Reconexión resiliente en `🎨 ADIVINA` (`v51`):** corregido el orden de renderizado (`showView('draw')` antes de `renderDrawScreen` y `requestAnimationFrame(() => syncAllStrokes(...))` para evitar lienzo `0×0` en reconexión), reseteo de `explicitLeave = false` al reconectar, protección en `ws.on('close')` para que un socket zombi antiguo nunca desconecte una sesión nueva (`player.ws !== ws`), confirmación de salida incluyendo fases `draw_pick`/`drawing`, y evento `ping_sync` con watchdog de 4s para detectar sockets colgados al volver desde segundo plano y resincronizar trazos automáticamente.
  - **Fondo ambiental dinámico por modo (`v52`):** al seleccionar `🎨 ADIVINA`, `html[data-game-mode="draw"]` cambia el resplandor superior y la trama de puntos de tonos cálidos (rojo/ámbar de Clásico) a tonos **morado/violeta y cian**, tanto en Modo Oscuro como en Modo Claro (`base.css`, `light-theme.css`, `main.js`).
- **Pista de Categoría a los 30s, Semáforo Animado + Sonido 10s y Balance Justo de Bots (`v68` — Último cambio):**
  - **Pista automática a los 30s en `🎨 ADIVINA`:** cuando faltan 30 segundos (si la categoría estaba oculta por regla), `server/drawEngine.js` revela automáticamente la categoría a los adivinadores (`draw_category_hint`), aparece animada en el HUD (`💡 Categoría`), se registra en el feed de adivinanzas y suena una campanilla (`'hint'`) en los **20 idiomas** + Modo Claro/Oscuro.
  - **Semáforo animado y sonido desde los 10s (Clásico y Adivina):** barra de tiempo y reloj con transiciones 🟢 Verde (`>40%`) → 🟡 Amarillo pulsante (`≤40%` o `≤30s`) → 🔴 Rojo con latido animado (`≤10s`) y sonido de cuenta regresiva en cada segundo desde `10s` hasta `1s` (acelerando tono en los últimos `3s`).
  - **Balance adaptativo de bots en `🎨 ADIVINA` (`server/drawBots.js`):** probabilidad reducida si un bot ya supera al humano líder (`34%` vs `58%`), límite de bots que aciertan por ronda (`≤65%`), orden aleatorio y ventana de acierto desplazada (`24s–74s`) para que los humanos tengan ventaja real de llevarse el 1.er lugar (`+15 pts`).
- **Tablero Clásico Renovado + Reloj Superior Fijo (`v69` — Último cambio):**
  - **Reloj semáforo fijo arriba:** movido `.play-top-timer-track` encima de las casillas de respuesta (`position: sticky`) con efecto cristal y resplandor 🟢/🟡/🔴 para que el tiempo siempre sea visible incluso con el teclado abierto en móvil.
  - **Casillas táctiles 3D (`public/js/views/play.js`, `game.css`, `light-theme.css`):** diseño elevado con franja superior de acento, badge de letra dentro del campo, punto de estado en vivo (`✓` verde / `!` rojo), sin doble borde al enfocar, y ajuste automático de ancho completo si hay un número impar de categorías en móvil (Modo Oscuro y Modo Claro).
- **Intro Animada de 3 Segundos con Logo STOPIX (`v70` — Último cambio):**
  - Al iniciar cualquier partida (Ronda 1, tanto en Clásico como en Adivina), antes de que salga la ruleta de la letra aparece una pantalla completa con el **logo STOPIX con aura pulsante**, aviso `¡PREPÁRENSE!` y contador animado **`3 → 2 → 1`** con sonido de cuenta regresiva en los **20 idiomas** + Modo Claro/Oscuro (`public/index.html`, `public/js/views/play.js`, `game.css`, `light-theme.css`, `i18n.js`).
  - Temporizadores del servidor (`server/gameEngine.js`, `server/drawEngine.js`, `server/drawBots.js`) sincronizados con +3s exactos en Ronda 1 para no descontar ni un segundo del tiempo real de juego.
- **Optimización de Servidor y Velocidad de Carga Global (`v71` — Último cambio):**
  - Nuevo módulo backend `server/staticCache.js` conectado en `server/routes.js`: caché en RAM sin lectura repetida de disco, pre-compresión automática **Brotli (`br`)** y **Gzip (`gzip`)** para HTML/CSS/JS/JSON (incluyendo `/api/presets` precompilado al arranque y `/api/rooms`), validación **`ETag` / `304 Not Modified`** y **`Cache-Control: immutable` (1 año)** para assets versionados `?v=NN` e imágenes (reduciendo el peso inicial de texto en ~75–80%).
  - Carga no bloqueante en `public/index.html`: Google Fonts cargadas con `rel="preload" as="style"` (cero bloqueo del primer pintado en 3G/4G) y `defer` en `i18n.js`.
- **Modo Wi-Fi Lento / Arranque Instantáneo (`v72` — Último cambio):**
  - `public/sw.js`: migrado CSS/JS/assets a **Cache-First** (0 ms en aperturas repetidas), precaché ligero eliminando íconos 512px no usados en pantalla (**-473 KB** en instalación inicial), y timeout rápido de **2.5s** en navegación HTML para no quedar colgado en Wi-Fi débil.
  - `public/js/main.js`: caché local instantánea de `/api/presets` en `localStorage` con refresco silencioso en segundo plano y reducción de espera artificial del loader (`620ms → 180ms`).
  - `public/js/avatarSprites.js`: agregado `loading="lazy"` a los sprites de avatar para evitar descargar 1.1 MB de 46 avatares ocultos al arrancar.
  - **Fix backend (`server/officialRooms.js`, `server/wsHandlers.js`):**
    - Limpieza automática de `room.chat`, `room.reports` y estado de conducta al reiniciar salas oficiales (`resetOfficialRoomToLobby`) y privadas (`play_again`) para que los mensajes nunca se arrastren a la siguiente partida.
    - Aislamiento multi-dispositivo con el mismo nombre: en Lobby cada dispositivo nuevo recibe su propio `playerId` y sufijo automático (`Nombre (2)`, `Nombre (3)`) sin secuestrar la sesión de otro dispositivo; la reconexión por nombre solo aplica durante partida activa a jugadores desconectados sin salida explícita.

---

## 5. Estado Actual de Infraestructura y Bloqueos Conocidos

- **Fly.io (Producción):** Activo y saludable en `https://stopix.fly.dev/`.
  - Comando estándar de despliegue:
    ```bash
    /home/antigravity/.fly/bin/flyctl deploy --app stopix --ha=false --remote-only --depot=false
    ```
  - **Nota sobre `data/analytics.json`:** Actualmente vive en el disco efímero de la máquina de Fly.io (se mantiene mientras suspende/despierta, pero se reinicia en cada `flyctl deploy`). Para persistencia permanente entre despliegues, crear un volumen gratuito de 1 GB en Fly.io (`fly volumes create stopix_data --size 1 --region iad`) y montarlo en `/app/data`.
- **GitHub (`https://github.com/ElPapacho/stopix`):**
  - Sincronizado en rama `main` (pendiente de subir los nuevos cambios `v42` si el entorno local no tiene credenciales de push configuradas).
  - **Nota para el dueño sobre el ícono PWA instalado:** En Android, si ya tenía instalada la app anterior, el sistema cachea el ícono del WebAPK; para ver el nuevo ícono sin borde blanco de inmediato basta desinstalar y reinstalar desde Chrome.

---

## 6. Qué Falta por Hacer (Roadmap Priorizado)

### Prioridad 1 — Preparación para Google Play Store (ver detalles en `POLITICAS.md`)
1. ✅ **Páginas legales públicas (`/privacy` y `/terms`):** Implementadas en `v42` (ir actualizándolas con cada mejora futura).
2. ✅ **Moderación UGC en el chat de sala:** Implementados Reportar / Silenciar + filtro de groserías en servidor (`v42`).
3. **Conectar dominio propio del usuario** a Fly.io (`fly certs add <dominio>`) y configurar `ANDROID_SHA256_FINGERPRINT` en Fly.io para activar `/.well-known/assetlinks.json`.
4. **Empaquetar App Android (`.aab`)** con `targetSdkVersion = 36` (Android 16) y compatibilidad 16 KB (Fase 1: TWA/Bubblewrap o Capacitor — botón Atrás y pantalla offline ya listos en web/PWA desde `v42`).
5. **Prueba Cerrada de Play Store:** 12+ testers reales durante 14 días consecutivos (si es cuenta personal).

### Prioridad 2 — Modo Offline / Local sin Internet + Monetización STOPIX PRO (Exclusivo App Play Store)
6. **Servidor local en el celular (Capacitor / plugin nativo):** Permitir que un teléfono cree una sala local en el mismo Wi-Fi o hotspot sin internet y los demás se unan por código o descubrimiento local (mDNS/UDP broadcast).
7. **Monetización aprobada (Freemium + STOPIX PRO con precios regionales definitivos):**
   - **App y Web gratis** con anuncios discretos Online (AdMob en App + `app-ads.txt` / AdSense en Web, solo al terminar partidas o recompensados opcionales).
   - **STOPIX PRO (pago único vía Google Play Billing — SIN precios tachados):**
     - **Precio definitivo:** **\$0.99 USD** en LatAm y mercados emergentes (Colombia, México, Brasil, Indonesia, Malasia, etc.) y **\$1.99 USD** en EE. UU., Europa y países de mayor capital (Tier-1).
     - **Presentación comercial:** Resaltar que es un **precio súper oferta / especial**, sin precios tachados falsos, con copy aprobado: *"Pago único para siempre · Paga 1 sola persona → Juegan Offline hasta 20 amigos GRATIS (sin que cada uno tenga que pagar) · Sin anuncios."*
   - **Regla clave:** si el anfitrión (host) que crea la sala offline es PRO, **todos los demás amigos pueden unirse y jugar offline gratis** en esa sala.

### Prioridad 3 — Infraestructura y Mejoras Continuas
8. **Sincronizar repositorio en GitHub** (resolver token 403 y hacer `git push origin main`).
9. **Montar volumen persistente en Fly.io** (1 GB gratis) para que `data/analytics.json` no se borre al desplegar nuevas versiones.
10. **Expandir catálogo de personajes** (según solicitud del dueño cuando decida agregar más).

---

## 7. Protocolo de Relevo para la Siguiente IA

Si eres una IA retomando este proyecto:
1. **Lee primero `BITACORA.md` y `POLITICAS.md`** antes de tocar código.
2. Verifica el estado local con `git status` y `git log -n 5`.
3. Respeta SIEMPRE las **Reglas de Oro** de la Sección 2 (arquitectura modular estricta, 20 idiomas, Dark/Light mode, responsive móvil, cache busting `vNN` en `index.html` y `sw.js`, reglas de bots).
4. Valida sintaxis de todos los módulos antes de desplegar:
   - Backend: `for f in server.js server/*.js data/*.js; do node --check "$f" || exit 1; done`
   - Frontend: `node --check public/i18n.js` y verificar todos los ES Modules en `public/js/` con `node --input-type=module --check`.
5. **Actualiza esta `BITACORA.md`** (y `POLITICAS.md` si corresponde) cada vez que completes un bloque importante de trabajo, registrando versión desplegada, cambios hechos y próximos pasos.
