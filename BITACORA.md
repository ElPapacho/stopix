# 📓 BITACORA.md — Bitácora Maestra y Guía de Relevo para IA (STOPIX)

> **Última actualización:** 30 de diciembre de 2026  
> **Versión en producción:** `stopix-v39`  
> **URL en vivo:** https://stopix.fly.dev/  
> **Panel de estadísticas:** https://stopix.fly.dev/stats (JSON: `/api/analytics`)  
> **Repositorio GitHub:** https://github.com/ElPapacho/stopix  
> **Propósito:** Este archivo existe para que **cualquier IA o desarrollador** que retome el proyecto (si se acaban los tokens o se cambia de herramienta) entienda exactamente la visión del dueño, las reglas inquebrantables, todo lo que ya está hecho, dónde quedamos y qué falta por hacer, trabajando siempre con el mismo criterio.

---

## 1. Visión del Proyecto y Estrategia

**STOPIX** es un juego multijugador en tiempo real de **Stop / Basta / Tutti Frutti** con estética **Arcade 16-bit Pixel Art**, inspirado en la estructura ágil de StopotS pero con identidad visual propia, avatares pixel art coleccionables, personalización total de temas/reglas y despliegue tanto en **Web/PWA** como próximamente en **Google Play Store**.

### Estrategia de 3 Modos de Juego (Definida por el dueño)
1. **Salas Públicas (Online — Nuestros servidores):** Alojadas en Fly.io. Siempre hay **5 salas oficiales activas** con bots encubiertos para que el juego nunca se sienta vacío.
2. **Salas Privadas (Online — Con código y PIN opcional de 4 dígitos):** Para jugar con amigos (hasta **20 jugadores**), cero bots, 100% personalizables en temas/reglas/letras.
3. **Modo Offline / Local sin Internet (Futuro — Solo App nativa Play Store):** Un celular actúa como servidor local (en el mismo Wi-Fi o zona Wi-Fi/hotspot compartido) y los demás se conectan sin internet. En la versión Web actual el botón muestra un aviso traducido indicando que llegará pronto en la app de Play Store (sin explicar detalles técnicos de host/hotspot).

---

## 2. Reglas de Oro Inquebrantables (OBLIGATORIO PARA TODA IA)

1. **Soporte obligatorio de 20 idiomas en TODO lo nuevo:** Cualquier botón, modal, texto, alerta o vista nueva DEBE agregarse a los 20 idiomas en `public/i18n.js` (`es, en, pt, fr, de, it, ru, zh, ja, ko, ar, hi, tr, nl, pl, id, vi, th, sv, uk`) usando `data-i18n` o `t()`.
2. **Soporte obligatorio de Modo Oscuro y Modo Claro en TODO lo nuevo:** Todo componente nuevo debe verse bien tanto en Dark Mode (predeterminado) como en Light Mode (`html[data-theme="light"]` en `public/styles.css`).
3. **Diseño UI/UX y Responsive Dinámico (`ui-ux-vercel-pro`):**
   - Modales SIEMPRE centrados vertical y horizontalmente en móvil y PC (`.modal-backdrop { align-items: center; }`).
   - Botones táctiles `>= 44px`, inputs móviles `>= 16px` para evitar auto-zoom en iOS/Android, cero scroll horizontal (`overflow-x: clip`), márgenes `safe-area`.
4. **Versionado obligatorio de caché (Cache Busting):** Cada vez que se modifique `styles.css`, `i18n.js` o `app.js`, SIEMPRE incrementar `?v=NN` en `public/index.html` y actualizar `CACHE_NAME = 'stopix-vNN'` + `STATIC_ASSETS` en `public/sw.js`.
5. **Política de Bots:**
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
6. **Marca de agua obligatoria:** Conservar al pie de página `Creado por DECJ GROUP · Desarrollado por TECH GROUP`.
7. **Seguridad:** NUNCA escribir, imprimir ni hacer commit de `FLY_API_TOKEN` ni credenciales en el repositorio.
8. **Regla de Avatares:** Mantener variantes de color solo sobre la **ropa** (nunca alterar el color de piel). Todos los colores (salvo el base) se desbloquean por personaje jugando `5 / 15 / 30 / 50 / 100` partidas con ese personaje.
9. **Cumplimiento de Play Store:** Revisar y actualizar `POLITICAS.md` ante cualquier cambio que afecte UGC/chat, privacidad, permisos o assets.

---

## 3. Arquitectura y Mapa de Archivos Clave

- `server.js`: Servidor HTTP + WebSocket (`ws`), gestión de salas públicas/privadas (máx. 20 jugadores), 5 salas oficiales (`PUB01`–`PUB05`), motor de bots, ruleta de letras sin repetir, validación categoría por categoría con temporizador y reportes, empates en podio, reconexión por sesión, emotes en vivo y endpoints `/health`, `/api/presets`, `/api/rooms`, `/api/analytics`, `/stats`.
- `data/presets.js`: Categorías predeterminadas (`Nombre`, `Apellido`, `Animal`, `Ciudad o País`, `Color`, `Fruta o Verdura`, `Objeto / Cosa`), 21 categorías sugeridas, 6 packs de avatares pixel art, variantes de color y abecedario.
- `data/bot_dictionary.js`: Diccionario en español por categoría y letra para respuestas coherentes de bots.
- `data/analytics.js`: Persistencia de estadísticas agregadas (`data/analytics.json`) — personajes más usados, colores, temas, configuraciones, letras, palabras más escritas y más repetidas.
- `public/index.html`: Estructura SPA de vistas (`view-home`, `view-rooms`, `view-lobby`, `view-play`, `view-vote`, `view-round`, `view-gameover`), fondo animado arcade `.arcade-bg`, splash `#loading-overlay` y modales.
- `public/styles.css`: Sistema completo de diseño Dark & Light Mode, animaciones arcade, fondo animado GPU, modales centrados, tarjetas expandibles de salas y responsive fluido.
- `public/i18n.js`: Motor de traducción para 20 idiomas (incluye RTL para árabe), traducción de categorías, packs, variantes y los 18 nombres descriptivos de personajes.
- `public/app.js`: Cliente WebSocket con reconexión automática, persistencia local sin cuentas (`stopix_profile_v1`, `stopix_stats_v1`), niveles/rangos (`Nv. 1`..), desbloqueo de colores + modal celebratorio + compartir resultados, sintetizador de sonidos arcade WebAudio con control de volumen graduable, recolor de ropa en canvas con cola de baja RAM y caché, y emotes flotantes.
- `public/sw.js` y `public/manifest.json`: PWA instalable, caché de assets (`stopix-v39`) y caché-first de avatares (`stopix-avatars-v1`).
- `public/icons/`: Íconos oficiales de STOPIX (`icon-512.png` y `icon-192.png` con bordes transparentes circulares; `icon-maskable-512.png` full-bleed `#0B0F17` sin borde blanco).
- `public/avatars/`: Sprites 16-bit de las 6 clases (Guerreros Saiyajin, Shinobis, Criaturas, Guerreras Estelares, Caballeros, Héroes).
- `public/stats.html`: Dashboard visual de analíticas (`/stats`).
- `fly.toml` y `Dockerfile`: Configuración de despliegue en Fly.io (`stopix`, región `iad`, 256MB RAM, `auto_stop_machines = 'suspend'`).
- `POLITICAS.md`: Guía y checklist de cumplimiento para Google Play Store (2026).

---

## 4. Historial de Todo lo Realizado (Hasta `stopix-v39`)

- **Base multijugador y diseño arcade (`v1`–`v18`):**
  - Renombrado completo a **STOPIX** con logo oficial pixel art.
  - 6 clases de avatares 16-bit con guiños reconocibles (incluyendo Gohan definitivo, Spider-Man, Hawkeye, Dr. Strange, Minato, Itachi, Madara, Hashirama) y recolor inteligente que cambia solo la ropa sin tocar la piel.
  - Perfil guardado en `localStorage` sin necesidad de cuentas (apodo respetando mayúsculas/minúsculas, personaje, color, idioma, tema, volumen).
  - Flujo de partida estilo StopotS: ruleta de hexágono con suspenso real (sin letras señuelo), barra de tiempo, animación de `¡STOP!` indicando quién lo gritó, validación individual por categoría (sin mostrar autor para evitar sesgos, badge de conteo en palabras repetidas, reporte/expulsión desde 4+ jugadores), chat lateral, tabla en vivo, podio con soporte para empates de 2, 3 o más jugadores.
  - Reconexión automática al volver de segundo plano en móvil sin perder puntos ni partida.
- **Modo Claro/Oscuro, Audio, PIN y 20 Idiomas (`v19`–`v26`):**
  - Modo Claro y Oscuro completos sin saltos de layout, botón rápido dentro de partida.
  - Sonidos arcade 8-bit/16-bit sintetizados (clics, alertas, STOP, fanfarria de podio) + deslizador de volumen graduable.
  - Confirmación al presionar `✕` para no salir por error.
  - Salas privadas con PIN numérico opcional de 4 dígitos (editable dentro de la sala).
  - 20 idiomas completos con selector centrado y traducción dinámica de temas y personajes descriptivos.
  - Categoría predeterminada `Ciudad o País` + caja destacada para escribir temas personalizados.
- **5 Salas Públicas Oficiales, Bots Encubiertos y Navegador de Salas (`v27`–`v31`):**
  - 5 salas públicas fijas con reglas clásicas y rotación de temas, cuenta regresiva de 30s al entrar el primer humano y llegada sutil del bot extra (2–5s antes de iniciar).
  - Selector `🌐 Pública` / `🔒 Privada` filtrando correctamente cada lista, tarjetas compactas expandibles al tocar el texto y colores distintos por estado (`Entrar →` verde, `🎮 En juego` azul, `🔑 Entrar` ámbar, `Llena` gris).
  - Botón `⚡ PARTIDA RÁPIDA` y captura temprana de `beforeinstallprompt` para instalación PWA directa en Android.
- **Progresión Local, Emotes, Analíticas y Estabilidad Móvil (`v32`–`v38`):**
  - Sistema de niveles (`Nv. 1`, `Nv. 2`…) y rangos (`🌱 Novato` → `💎 Leyenda`) visibles en Home y en todas las tarjetas del lobby.
  - Desbloqueo progresivo de colores por personaje (`5 / 15 / 30 / 50 / 100` partidas) con modal celebratorio y botón `📤 COMPARTIR LOGRO` + `📤 COMPARTIR RESULTADOS` en podio.
  - Emotes flotantes en vivo (`🔥 😂 😱 👏 😤 🏆`) con avatar + nombre visibles para todos en Lobby, Votación, Ronda y Podio.
  - Base de datos de estadísticas agregadas (`/stats` y `/api/analytics`).
  - Carga fiable de avatares hasta 20 jugadores (diffing DOM `playersSig`, caché-first en SW, reintento `onerror`, cola de recolor 144px).
  - Corrección de bug de rebote en primer input móvil y sincronización exacta de letra entre ruleta y tablero.
  - Diccionario real por categoría para bots (`data/bot_dictionary.js`) + reinicio en 10s si todos los humanos salen de sala oficial.
  - Popups centrados en móvil y PC + confirmación visual (`● Actualizado` + giro) en botón de refrescar `↻`.
- **Splash sin borde blanco y Fondo Animado Arcade (`v39` — Último cambio):**
  - Regenerados `icon-512.png` y `icon-192.png` con bordes circulares transparentes y `icon-maskable-512.png` full-bleed `#0B0F17` para eliminar el recuadro blanco en el splash de Android.
  - Agregado fondo animado arcade GPU (`.arcade-bg`: cuadrícula pixel sutil, aura suave y 14 fichas de letras/rayos flotando) adaptable a Modo Oscuro, Modo Claro y `prefers-reduced-motion`.
  - Mejorada la pantalla de carga `#loading-overlay` con logo circular sin bordes, anillo orbital neón, barra de carga animada, transición suave al entrar y soporte en los 20 idiomas (`loading_connecting`).
  - Creados `POLITICAS.md` y `BITACORA.md` en la raíz del proyecto.

---

## 5. Estado Actual de Infraestructura y Bloqueos Conocidos

- **Fly.io (Producción):** Activo y saludable en `https://stopix.fly.dev/`.
  - Comando estándar de despliegue:
    ```bash
    /home/antigravity/.fly/bin/flyctl deploy --app stopix --ha=false --remote-only --depot=false
    ```
  - **Nota sobre `data/analytics.json`:** Actualmente vive en el disco efímero de la máquina de Fly.io (se mantiene mientras suspende/despierta, pero se reinicia en cada `flyctl deploy`). Para persistencia permanente entre despliegues, crear un volumen gratuito de 1 GB en Fly.io (`fly volumes create stopix_data --size 1 --region iad`) y montarlo en `/app/data`.
- **GitHub (`https://github.com/ElPapacho/stopix`):**
  - ⚠️ **Pendiente de push:** Todos los commits están guardados localmente en la rama `main` de `/home/antigravity/basta-arcade`, pero `git push` devolvió HTTP 403 en sesiones anteriores por permisos/expiración del token de GitHub. El dueño necesita reconectar GitHub o actualizar el token para subir los commits locales al remoto.
  - **Nota para el dueño sobre el ícono PWA instalado:** En Android, si ya tenía instalada la app anterior, el sistema cachea el ícono del WebAPK; para ver el nuevo ícono sin borde blanco de inmediato basta desinstalar y reinstalar desde Chrome.

---

## 6. Qué Falta por Hacer (Roadmap Priorizado)

### Prioridad 1 — Preparación para Google Play Store (ver detalles en `POLITICAS.md`)
1. **Crear páginas legales públicas:** `/privacy` (Política de Privacidad) y `/terms` (Términos / Normas de Comunidad), accesibles desde el modal `ℹ️` y pie de página (traducidas o al menos ES/EN).
2. **Moderación UGC en el chat de sala:** Agregar botón de **Reportar / Silenciar** en mensajes del chat + filtro básico de groserías en servidor para apodos, chat y temas personalizados.
3. **Conectar dominio propio del usuario** a Fly.io (`fly certs add <dominio>`) y configurar `/.well-known/assetlinks.json`.
4. **Empaquetar App Android (`.aab`)** con `targetSdkVersion = 36` (Android 16) y compatibilidad 16 KB (Fase 1: TWA/Bubblewrap o Capacitor) + manejo nativo del botón Atrás y pantalla offline dedicada.
5. **Prueba Cerrada de Play Store:** 12+ testers reales durante 14 días consecutivos (si es cuenta personal).

### Prioridad 2 — Modo Offline / Local sin Internet + Monetización STOPIX PRO (Exclusivo App Play Store)
6. **Servidor local en el celular (Capacitor / plugin nativo):** Permitir que un teléfono cree una sala local en el mismo Wi-Fi o hotspot sin internet y los demás se unan por código o descubrimiento local (mDNS/UDP broadcast).
7. **Monetización aprobada (Freemium + STOPIX PRO con precios regionales):**
   - **App y Web gratis** con anuncios discretos Online (AdMob en App + `app-ads.txt` / AdSense en Web, solo al terminar partidas o recompensados opcionales).
   - **STOPIX PRO (pago único vía Google Play Billing):** **\$0.99 USD** en LatAm y mercados emergentes (Colombia, México, Brasil, Indonesia, Malasia, etc.) y **\$1.99 USD** en EE. UU., Europa y mercados Tier-1. Quita todos los anuncios de la app + desbloquea **crear salas Offline sin internet**. **Regla clave:** si el anfitrión (host) que crea la sala offline es PRO, **todos los demás amigos pueden unirse y jugar offline gratis** en esa sala. *(Importante: NO usar precios tachados falsos tipo \$9.99 para evitar sanciones por políticas de Google Play; usar copy honesto como "Pago único · Sin suscripciones").*

### Prioridad 3 — Infraestructura y Mejoras Continuas
8. **Sincronizar repositorio en GitHub** (resolver token 403 y hacer `git push origin main`).
9. **Montar volumen persistente en Fly.io** (1 GB gratis) para que `data/analytics.json` no se borre al desplegar nuevas versiones.
10. **Expandir catálogo de personajes** (según solicitud del dueño cuando decida agregar más).

---

## 7. Protocolo de Relevo para la Siguiente IA

Si eres una IA retomando este proyecto:
1. **Lee primero `BITACORA.md` y `POLITICAS.md`** antes de tocar código.
2. Verifica el estado local con `git status` y `git log -n 5`.
3. Respeta SIEMPRE las **Reglas de Oro** de la Sección 2 (20 idiomas, Dark/Light mode, responsive móvil, cache busting `vNN` en `index.html` y `sw.js`, reglas de bots).
4. Valida sintaxis con `node --check server.js && node --check public/i18n.js && node --check public/app.js` antes de desplegar.
5. **Actualiza esta `BITACORA.md`** (y `POLITICAS.md` si corresponde) cada vez que completes un bloque importante de trabajo, registrando versión desplegada, cambios hechos y próximos pasos.
