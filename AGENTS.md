# Reglas del Proyecto STOPIX (Para toda IA)

Antes de modificar código, lee siempre `BITACORA.md` y `POLITICAS.md`.

## Arquitectura Modular Obligatoria
- **Prohibido crear monolitos:** nunca volver a concentrar el código en un solo archivo.
- **Backend:** `server.js` es únicamente el `MAIN` orquestador. Toda lógica vive en `server/` (`state.js`, `helpers.js`, `officialRooms.js`, `gameEngine.js`, `routes.js`, `wsHandlers.js`) o nuevos módulos `server/<modulo>.js`.
- **Frontend JS:** `public/js/main.js` es únicamente el `MAIN` orquestador. Cada modal nuevo va en `public/js/modals/<modal>.js`, cada vista nueva en `public/js/views/<vista>.js` y utilidades core en `public/js/`.
- **Frontend CSS:** colocar estilos en su hoja correspondiente dentro de `public/css/` y las reglas de modo claro siempre en `public/css/light-theme.css`.
- **Decisión obligatoria:** ante cualquier tarea, identifica si corresponde editar un módulo existente o crear uno nuevo y conectarlo desde `MAIN`.

## Invariantes de Calidad en STOPIX
1. Todo texto o interfaz nueva debe incluir **20 idiomas** (`public/i18n.js`), **Modo Oscuro y Claro** (`public/css/light-theme.css`) y diseño responsive fluido (`>=44px` táctil, inputs `>=16px`, modales centrados).
2. Al cambiar CSS/JS o agregar módulos, incrementar `?v=NN` en `public/index.html` y actualizar `CACHE_NAME` + `STATIC_ASSETS` en `public/sw.js`.
3. Mantener intacta la fórmula de bots oficiales, privacidad de salas privadas (0 bots) y marca de agua `Creado por DECJ GROUP · Desarrollado por TECH GROUP`.
4. Actualizar `BITACORA.md` (y `POLITICAS.md` si aplica) al terminar cada bloque importante.
