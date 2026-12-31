# 📜 POLITICAS.md — Guía y Checklist de Políticas de Google Play Store para STOPIX

> **Última actualización:** 30 de diciembre de 2026  
> **App:** STOPIX — Stop / Basta / Tutti Frutti Pixel Arcade  
> **Desarrollador / Marca:** DECJ GROUP · TECH GROUP  
> **Propósito:** Documento vivo para verificar, cumplir y actualizar todos los requisitos de Google Play Store antes y después de publicar **STOPIX**. Cualquier IA o desarrollador que trabaje en el proyecto debe revisar y actualizar este checklist antes de compilar un `.aab` para Play Console.

---

## 1. Requisitos Técnicos Obligatorios (Vigentes 2026–2027)

| Requisito | Política Oficial de Google Play (2026) | Estado en STOPIX |
|---|---|---|
| **Formato de entrega** | Obligatorio **Android App Bundle (`.aab`)**, ya no se aceptan `.apk` para apps nuevas. | ⏳ Pendiente al empaquetar (TWA / Capacitor) |
| **Target API Level** | Desde el **31 de agosto de 2026**, toda app nueva o actualización debe apuntar a **Android 16 (API 36)** o superior (`targetSdkVersion >= 36`). | ⏳ Configurar `targetSdk 36` al generar proyecto Android |
| **Soporte de páginas de memoria de 16 KB** | Obligatorio para apps dirigidas a Android 15+ con librerías nativas (`.so`) en 64-bit; bloqueo definitivo de actualizaciones desde el **1 de febrero de 2027**. (Apps puras Kotlin/Java o TWA sin `.so` propios cumplen automáticamente). | ⏳ Verificar al compilar Capacitor/TWA |
| **Verificación de desarrollador y registro de paquete** | Toda cuenta de Play Console debe completar verificación de identidad, declarar estatus comercial (*trader status*, obligatorio desde nov 2026) y registrar el `applicationId` (ej. `com.decjgroup.stopix`). | ⏳ Hacer en Google Play Console |
| **Estabilidad y rendimiento** | Sin cierres inesperados (*crashes*), pantallas congeladas (*ANR*), botones rotos ni enlaces muertos. A partir de feb 2027 se aplican umbrales más estrictos de memoria y optimización. | ✅ Web/PWA estable y optimizada |

---

## 2. Requisito de Pruebas Cerradas (Cuentas Personales)

Si la cuenta de Google Play Console es **Personal** y fue creada después del **13 de noviembre de 2023**:
- **Regla obligatoria:** Ejecutar una **Prueba Cerrada (*Closed Testing*)** con al menos **12 testers reales** inscritos de forma continua durante **14 días consecutivos** antes de poder solicitar acceso a **Producción**.
- **Detalles críticos que suelen causar rechazo:**
  1. Los 12 testers deben permanecer inscritos los 14 días **sin salirse** (se recomienda reclutar **18 a 20 testers** de respaldo por si alguno desinstala o sale).
  2. Debe haber **uso real e interacción** (jugar partidas, probar salas, enviar feedback), no solo descargar y no abrirla.
  3. Al finalizar los 14 días se llena un formulario en Play Console explicando qué probaron los usuarios y qué mejoras se hicieron con su feedback.
- *(Nota: Las cuentas de Organización/Empresa con número D-U-N-S están exentas de la regla de 12 testers × 14 días).*

---

## 3. Propiedad Intelectual, Copyright y Suplantación (⚠️ ALERTA CRÍTICA)

**Política de Google Play:** Prohíbe terminantemente infringir derechos de autor (*copyright*), marcas registradas (*trademarks*) o suplantar franquicias de terceros en el código, recursos gráficos, ícono, título, descripción o capturas de la tienda.

### Estado y riesgos específicos en STOPIX:
- ✅ **Nombres propios cambiados:** Todos los avatares usan nombres originales/descriptivos propios (Kairo, Vex, Ren, Kunoichi, etc.), sin usar marcas registradas (no dice "Dragon Ball", "Naruto", "Pokémon", "Marvel", "Avengers", "Sailor Moon", etc.).
- ✅ **Variantes de color y accesorios:** Los personajes tienen paletas alternas y accesorios distintivos.
- ⚠️ **Riesgo residual a vigilar:**
  - En la **ficha de Google Play** (título, descripción corta/larga, etiquetas, capturas y gráfico destacado) **NUNCA** mencionar nombres de animes, películas ni franquicias de terceros.
  - Si un titular de derechos envía un reclamo DMCA por parecido visual de algún sprite, Google Play puede suspender el lanzamiento o exigir retirar ese avatar específico. Conviene tener un lote de avatares 100% originales listos o sustituir rápidamente cualquier sprite observado.
  - El nombre **STOPIX** debe evitar cualquier referencia o confusión visual con *StopotS* (logo propio ya creado: octágono rojo/dorado pixel art con rayos).

---

## 4. Contenido Generado por Usuarios — UGC y Chat (⚠️ ALERTA CRÍTICA)

**Política de Google Play (UGC):** Toda app donde los usuarios puedan escribir texto visible para otros (chat en sala, apodos, palabras de juego, temas personalizados) **DEBE** implementar moderación razonable:
1. **Sistema de reporte dentro de la app** accesible para reportar usuarios o contenido ofensivo.
2. **Sistema de bloqueo/expulsión** de usuarios abusivos.
3. **Filtro o política de moderación** contra contenido ilegal, acoso, discurso de odio o explotación infantil (CSAE).
4. **Términos de Uso / Normas de la Comunidad** aceptables o visibles dentro de la app.

### Estado actual en STOPIX:
- ✅ Existe sistema de **reporte y expulsión por votación** durante la fase de validación (en salas de 4+ jugadores).
- ✅ Botón de **Reportar (🚩) y Silenciar (🔇)** directamente en el **chat de sala** (Lobby, Drawer en partida y chat de Adivina) desde `v42`.
- ✅ **Filtro de palabras prohibidas / groserías** en servidor (`server/moderation.js`) para apodos, nombres de sala, chat, temas personalizados y modo Adivina desde `v42`.
- ✅ Enlaces visibles dentro de la app (modal `ℹ️ Cómo jugar` y pie de página) a **`/terms`** (Términos de Uso / Normas de Comunidad) y **`/privacy`** (Política de Privacidad) desde `v42` (actualizar en cada mejora futura).

---

## 5. Clasificación de Edad (IARC), Menores y Política de Familias (Actualización Julio 2026)

- **Cuestionario IARC obligatorio:** Toda app debe completarlo en Play Console para recibir clasificación por edades (ESRB, PEGI, etc.). Se debe declarar honestamente que existe **interacción entre usuarios** (chat y palabras en línea).
- **Actualización julio 2026 (Chats anónimos y Menores):** Google Play endureció las reglas de **Seguridad Infantil (*Child Safety Standards*)** y **Política de Familias**: las apps con **chat anónimo o aleatorio** tienen prohibido dirigirse a menores de 13 años.
- **Recomendación para STOPIX:**
  - En *Público objetivo y contenido*, marcar **13+ (Adolescentes y adultos)** — **NO** marcar menores de 13 años mientras exista chat público abierto.
  - No usar gráficos ni textos en la ficha que aparenten ser exclusivamente para niños pequeños si el público objetivo es 13+.
  - Declarar cumplimiento de estándares contra abuso infantil (CSAE) en Play Console si aplica a apps sociales/chat.

---

## 6. Privacidad, Política de Privacidad y Seguridad de Datos (*Data Safety*)

Toda app en Google Play exige:
1. **URL pública de Política de Privacidad** (en HTTPS, sin requerir login, por ejemplo `https://stopix.fly.dev/privacy` o en el dominio propio del usuario) tanto en Play Console como **dentro de la propia app**.
2. **Formulario de Seguridad de Datos (*Data Safety*)** en Play Console 100% coherente con lo que hace el código real:
   - **Datos que STOPIX NO recolecta actualmente:** No pide correo, contraseña, teléfono, ubicación GPS, fotos, contactos ni datos financieros.
   - **Datos que STOPIX SÍ maneja:**
     - **Almacenamiento local (`localStorage`):** Apodo elegido, avatar/color, idioma, tema claro/oscuro, estadísticas y desbloqueos locales (nunca salen del dispositivo como cuenta personal).
     - **Datos en tránsito (WebSocket):** Apodo temporal, mensajes de chat efímeros en sala, respuestas de juego y emotes.
     - **Analíticas agregadas anónimas (`data/analytics.json`):** Conteo agregado de personajes, colores, categorías, letras y palabras más usadas (sin vincular a identidad personal).
   - **Cifrado en tránsito:** ✅ Todo el tráfico usa `HTTPS` y `WSS` (Fly.io con TLS).
   - **Eliminación de cuenta:** Al no existir cuentas de usuario, en *Data Safety* se declara que la app no crea cuentas (si en el futuro se agregan cuentas, será obligatorio ofrecer botón de eliminación de cuenta dentro de la app y vía web).

---

## 7. Apps Web en Play Store: TWA (Bubblewrap) vs Capacitor / WebView

**Política de Funcionalidad Mínima y Spam:** Google Play **SÍ permite** apps basadas en web (TWA o Capacitor/WebView), pero **rechaza** apps que sean un simple contenedor sin valor añadido o de un sitio sin permiso.

### Requisitos para aprobación segura de STOPIX:
1. **Propiedad verificada del dominio:** Publicar `/.well-known/assetlinks.json` en el servidor (obligatorio para TWA para ocultar la barra de Chrome).
2. **Valor nativo real:**
   - Modo **Offline / Wi-Fi Local** (cuando el celular actúa como servidor local sin internet — imposible en navegador web, gran diferenciador para Play Store).
   - Pantalla dedicada cuando no hay conexión (nunca mostrar error genérico `ERR_INTERNET_DISCONNECTED` de Chrome).
   - Íconos adaptativos sin bordes blancos (ya corregido en `v39`) y pantalla de carga nativa limpia.
   - Soporte del botón físico/gesto "Atrás" de Android (confirmación de salida sin cerrar abruptamente en medio de una partida).
3. **Empaquetado recomendado:**
   - **Opción A (Rápida — Fase 1):** **TWA con Bubblewrap / PWABuilder** para lanzar rápido la versión online en Play Store (cumple 16 KB y API 36 fácilmente).
   - **Opción B (Completa — Fase 2):** **Capacitor + plugin de red local / WebSocket server nativo** para habilitar el **Modo Offline sin Wi-Fi/Internet** donde un celular funciona como servidor local.

---

## 8. Monetización, Anuncios y Compras (Estrategia Definida para STOPIX)

**Modelo aprobado por el dueño (Freemium + STOPIX PRO con precios regionales):**
- **Web y App Play Store:** Descarga y juego **Online GRATIS**, financiado con anuncios discretos (AdSense en Web / AdMob en App, solo al finalizar partidas o recompensados opcionales para desbloquear colores — nunca en medio de una ronda).
- **STOPIX PRO (Pago único in-app vía Google Play Billing):**
  - **Precio regional definitivo:** **\$0.99 USD** en Latinoamérica y mercados emergentes (Colombia, México, Perú, Brasil, Indonesia, Malasia, India, etc.) y **\$1.99 USD** en mercados de mayor capital / Tier-1 (EE. UU., Canadá, Europa, Reino Unido, Australia, Japón, etc.).
  - **Presentación comercial aprobada (SIN precios tachados):** Destacar el precio como **súper oferta / precio especial de lanzamiento** acompañado del copy honesto: *"Pago único para siempre · Sin suscripciones · Paga 1 sola persona → Juegan Offline hasta 20 amigos GRATIS (sin que cada uno tenga que pagar) · Sin anuncios."*
  1. Elimina todos los anuncios de la app de forma permanente.
  2. Habilita **crear salas en Modo Offline (sin internet)** — y **solo el creador/anfitrión (host) necesita ser PRO** para que todos los amigos en la misma red local puedan unirse gratis a su sala offline.
  3. La licencia PRO se valida y guarda localmente vía Google Play Billing para funcionar sin internet tras la compra.

### Requisitos obligatorios de Google Play para este modelo:
- **Google Play Billing obligatorio:** Toda compra digital dentro de la app (`STOPIX PRO`) DEBE procesarse por Google Play Billing.
- **Comisión del 15%:** Inscribirse gratis en el **nivel de tarifa del 15%** en Play Console (aplica a los primeros \$1.000.000 USD anuales).
- **⚠️ PROHIBIDO precios tachados / descuentos falsos (*Misleading Pricing / Fake Sales*):** No mostrar precios tachados inventados (ej. \$9.99) ni cifras hipotéticas (ej. *"costaría \$19.99"*). Usar únicamente el precio real de Google Play Billing con copy honesto de súper oferta/valor.
- **Política de Anuncios (AdMob):**
  - Declarar **"Contiene anuncios"** en Play Console y publicar `app-ads.txt` en la raíz del dominio.
  - Prohibidos intersticiales inesperados al abrir la app o que interrumpan acciones de juego; usar solo anuncios al terminar partidas o recompensados voluntarios.
  - Si el usuario compra `STOPIX PRO`, los anuncios deben desaparecer de inmediato.

---

## 9. Requisitos de la Ficha de Google Play Store (Assets)

Antes de subir a Play Console preparar:
- [ ] **Ícono de alta resolución:** `512 × 512 px` PNG 32-bit (ya tenemos `/icons/icon-maskable-512.png` y `/icons/icon-512.png`).
- [ ] **Gráfico de funciones (*Feature Graphic*):** `1024 × 500 px` PNG/JPG (sin texto cortado en bordes).
- [ ] **Capturas de pantalla de teléfono:** Mínimo 2 (recomendado 4–8), relación 16:9 o 9:16, mostrando Home, Selección de Avatar, Tablero con Letra, Votación y Podio.
- [ ] **Descripción corta** (máx. 80 caracteres) y **Descripción completa** (máx. 4000 caracteres) sin menciones a franquicias protegidas.
- [ ] **Correo electrónico de soporte público** y **URL de Política de Privacidad**.

---

## 10. Checklist Maestro Pre-Lanzamiento de STOPIX

- [x] Dominio / HTTPS + WSS funcionando (`https://stopix.fly.dev/` — listo para conectar dominio propio del usuario).
- [x] PWA instalable con `manifest.json`, Service Worker e íconos adaptativos sin borde blanco (`v39`).
- [x] Multi-idioma (20 idiomas) y Modo Claro/Oscuro completo.
- [x] Reporte y expulsión de jugadores en fase de votación.
- [x] Crear página pública `/privacy` (Política de Privacidad) y `/terms` (Normas de Comunidad) y enlazarlas dentro de la app (`v42`, ir actualizando con futuras mejoras).
- [x] Agregar botón de **Reportar / Silenciar** en el chat de sala + filtro básico de groserías en servidor (`v42`).
- [x] Endpoint `/.well-known/assetlinks.json` listo en servidor (`v42`, solo falta cargar `ANDROID_SHA256_FINGERPRINT` al generar la firma de Play Console).
- [ ] Empaquetar `.aab` con `targetSdkVersion = 36` (Android 16), compatibilidad 16 KB y `android:screenOrientation="user"` (respeta giro automático/bloqueo del dispositivo en 3 modos: vertical normal y ambos horizontales, nunca vertical de cabeza).
- [x] Pantalla dedicada sin conexión (`public/offline.html` + `sw.js`) y manejo de botón Atrás (`public/js/androidBack.js`) implementados en web/PWA (`v42`).
- [ ] Completar prueba cerrada de **12+ testers por 14 días consecutivos** (si es cuenta personal nueva).
- [ ] Llenar cuestionario **IARC (13+)** y formulario **Data Safety** en Play Console.
- [ ] Preparar Feature Graphic `1024×500` y capturas limpias sin texto de marcas de terceros.

---

### Historial de Actualizaciones de `POLITICAS.md`
- **2026-12-30 (`v44`):** Actualizada `public/privacy.html` a v1.1 transparentando el guardado estrictamente anónimo de trazos vectoriales adivinados (`data/learned_drawings.js`, sin apodos ni identificadores personales).
- **2026-12-30 (`v42`):** Implementadas páginas legales `/privacy` y `/terms`, filtro de groserías en servidor (`server/moderation.js`), Reportar/Silenciar en chat, pantalla `/offline.html`, manejador de botón Atrás (`androidBack.js`) y endpoint `/.well-known/assetlinks.json`.
- **2026-12-30:** Creación inicial con políticas vigentes de Google Play Store 2026 (API 36, 16 KB, 12 testers × 14 días, UGC, Seguridad Infantil julio 2026, Copyright/IP, TWA/WebView y Data Safety).
