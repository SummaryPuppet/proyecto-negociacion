# RepartoJusto Chatbot — Sitio estático en GitHub Pages

Sitio estático (HTML/CSS/JS vanilla) que sirve como asistente IA para la app RepartoJusto. Se publica automáticamente en **GitHub Pages** al hacer push a `main` con cambios en `chatbot/**`.

**URL de producción:** https://summarypuppet.github.io/proyecto-negociacion/

---

## Estructura de archivos

```
chatbot/
├── index.html      # HTML principal (hero + dialog del chat + FAB)
├── styles.css      # Estilos (design system con @layer, tokens, responsive)
├── config.js       # Configuración runtime (workerUrl, strings, límites)
├── context.js      # Parsing/validación del parámetro ?ctx= (base64url)
├── prompt.js       # System prompt que se envía al Worker
├── app.js          # Lógica principal (IIFE, vanilla ES, sin deps)
└── worker/         # Cloudflare Worker (se publica aparte)
    ├── wrangler.toml
    └── src/index.js
```

---

## Cómo previsualizar en local

```bash
# Opción 1: npx serve (recomendado, maneja módulos ES y CORS)
npx --yes serve chatbot

# Opción 2: Python (simple, pero puede fallar con módulos ES)
python -m http.server -d chatbot 8000
```

Luego abre http://localhost:3000 (serve) o http://localhost:8000 (Python).

> **Nota:** El Worker remoto (`config.workerUrl`) se usa tal cual en local. Si necesitas probar contra un Worker local, cambia `workerUrl` en `config.js` a `http://localhost:8787/chat` y levanta `wrangler dev` en `chatbot/worker/`.

---

## Despliegue (GitHub Pages)

El workflow `.github/workflows/pages.yml` se dispara automáticamente en cada push a `main` que toque archivos en `chatbot/**`.

1. Haz commit de los cambios en `chatbot/`.
2. Push a `main`.
3. El workflow **Deploy Chatbot to GitHub Pages** se ejecuta (build + deploy).
4. En ~1–2 min la URL de producción sirve la nueva versión.

**Caché:** GitHub Pages sirve con `max-age=600` (10 min). Para ver cambios inmediatamente en el móvil, recarga forzando (`?v=2` o *pull-to-refresh*).

---

## Esquema del parámetro `?ctx=`

La app Flutter abre el chatbot pasando un contexto codificado en `?ctx=<base64url>`.

- **Codificación:** base64url (URL-safe, sin padding: `-` en vez de `+`, `_` en vez de `/`).
- **Versión:** `v: 1` (campo obligatorio).
- **Campos:**

| Campo | Tipo | Descripción |
|-------|------|-------------|
| `grupo` | string | Nombre del grupo (máx 50 chars) |
| `proyecto` | string | Nombre del proyecto (máx 80 chars) |
| `puntosTotales` | number | Puntos totales del proyecto (≥ 0) |
| `miembros` | number | Número de alumnos (≥ 1) |
| `tareas` | array | Lista de tareas (máx 15, se trunca si hay más) |
| `tareas[].t` | string | Título de la tarea (máx 80 chars) |
| `tareas[].p` | number | Puntos de la tarea (≥ 0) |
| `tareas[].h` | number | Horas estimadas (≥ 0) |
| `tareas[].e` | string | Estado: `open`, `negotiating`, `assigned`, `done` |
| `tareas[].a` | string? | UID del alumno asignado (máx 20 chars) |
| `truncado` | boolean | `true` si la lista original tenía >15 tareas |

**Ejemplo (JSON antes de codificar):**

```json
{
  "v": 1,
  "grupo": "Grupo A",
  "proyecto": "Trabajo final",
  "puntosTotales": 100,
  "miembros": 4,
  "tareas": [
    { "t": "Investigación", "p": 30, "h": 5, "e": "open" },
    { "t": "Redacción", "p": 40, "h": 8, "e": "assigned", "a": "uid123" },
    { "t": "Presentación", "p": 30, "h": 3, "e": "done" }
  ]
}
```

El contexto se inyecta en el **system prompt** que recibe el Worker (ver `context.js → formatForPrompt()`). El chip de contexto en la UI muestra: `Grupo A · 4 alumnos · 3 tareas`.

---

## Layout móvil — `dvh`, `visualViewport`, `body.chat-open`

### El problema original

En Chrome Android (y siempre en una *Custom Tab*, donde la barra no se oculta) `100vh` es el viewport "grande" (~50–60 px más alto que el área visible). El diálogo medía exactamente `100vh` → el formulario (`#chatForm`) quedaba con su borde inferior en `y = 100vh`; la franja que se come la barra del navegador tapaba justo la última fila (**el input**). `overflow: hidden` en `.chat-dialog-inner` impedía hacer scroll para "rescatar" el campo.

### La solución (implementada en Fases 1–2)

1. **Unidad de alto real:** `height: 100dvh` con fallback `100vh` en `.chat-dialog`. `100dvh` = alto visible real (incluye barra del navegador).
2. **Scroll solo en `.chat-messages`:** `flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior: contain; -webkit-overflow-scrolling: touch;`. El `dialog` **nunca** tiene scroll propio.
3. **`visualViewport` API:** En móviles (≤499px) se suscribe a `visualViewport.resize/scroll` y a `orientationchange` para ajustar `height`, `top` y `bottom` del `#chatDialog` al teclado virtual. Al cerrar el diálogo se limpian listeners y estilos inline.
4. **`interactive-widget=resizes-content`** en el `<meta name="viewport">`: en Chrome Android hace que el teclado virtual encogue el viewport visual.
5. **Bloqueo de scroll de fondo:** `body.chat-open { overflow: hidden; }` se añade/quita al abrir/cerrar (también en evento `close` del `dialog` por ESC/backdrop).
6. **Autofoco solo en puntero fino:** `if (!isTouchDevice) els.chatInput.focus();` — en táctil no se fuerza el teclado al abrir; el usuario toca el input cuando quiere.
7. **`[hidden] { display: none !important; }`** en `@layer reset`: gana a `display: flex` de `.typing-indicator` y `.fab-badge` (antes estaban siempre pintados).
8. **Chips en móvil:** `flex-wrap: nowrap; overflow-x: auto` con scrollbar oculto.
9. **Escritorio centrado:** `@media (min-width: 500px)` → panel 420px máx, 720px alto máx, centrado con `margin: auto` y `border-radius`.

### Por qué NO volver a `100vh` en el panel

- `100vh` **no** es el alto visible en móvil con barra de navegación fija (Custom Tab, Chrome Android).
- `100dvh` + `visualViewport` es la forma estándar y robusta (compatibilidad: Chrome 108+, Safari 15.4+, Firefox 110+; fallback `100vh` cubre lo antiguo).
- El autofoco condicional evita el parpadeo de teclado al abrir en táctil.
- `body.chat-open` previene el scroll del hero mientras el chat está abierto.

---

## Comandos útiles

```bash
# Verificar layout automatizado (requiere Edge instalado)
node scripts/chatbot-layout-check.js

# Previsualizar en local
npx --yes serve chatbot
```