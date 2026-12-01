/**
 * Parsing y validación del parámetro ?ctx= (base64url JSON versionado).
 * El contexto viene de la app Flutter y se inyecta en el system prompt vía Worker.
 */
window.CHATBOT_CONTEXT = (function () {
  'use strict';

  const CTX_PARAM = 'ctx';
  const VERSION = 1;

  /** Decodifica base64url (sin padding) a string UTF-8 */
  function decodeBase64Url(str) {
    // Reponer padding si falta
    let padded = str.replace(/-/g, '+').replace(/_/g, '/');
    while (padded.length % 4) padded += '=';
    try {
      const binary = atob(padded);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
      return new TextDecoder().decode(bytes);
    } catch {
      return null;
    }
  }

  /** Extrae y valida el contexto de la URL actual */
  function extractFromUrl() {
    const params = new URLSearchParams(window.location.search);
    const encoded = params.get(CTX_PARAM);
    if (!encoded) return null;

    const jsonStr = decodeBase64Url(encoded);
    if (!jsonStr) return null;

    let data;
    try {
      data = JSON.parse(jsonStr);
    } catch {
      return null;
    }

    // Validar versión y estructura mínima
    if (data.v !== VERSION) return null;
    if (!data.grupo || !data.proyecto || typeof data.puntosTotales !== 'number' || typeof data.miembros !== 'number') {
      return null;
    }
    if (!Array.isArray(data.tareas)) return null;

    // Normalizar tareas: solo campos permitidos, escapar texto
    const tareas = data.tareas.slice(0, 15).map(t => ({
      t: String(t.t || '').slice(0, 80),
      p: Math.max(0, Number(t.p) || 0),
      h: Math.max(0, Number(t.h) || 0),
      e: ['open', 'negotiating', 'assigned', 'done'].includes(t.e) ? t.e : 'open',
      a: t.a ? String(t.a).slice(0, 20) : null,
    }));

    return {
      grupo: String(data.grupo).slice(0, 50),
      proyecto: String(data.proyecto).slice(0, 80),
      puntosTotales: Math.max(0, Math.floor(data.puntosTotales)),
      miembros: Math.max(1, Math.floor(data.miembros)),
      tareas,
      truncado: data.truncado === true || data.tareas.length > 15,
    };
  }

  /** Genera el texto legible para el chip de contexto */
  function formatForChip(ctx) {
    if (!ctx) return '';
    const partes = [
      ctx.grupo,
      `${ctx.miembros} alumno${ctx.miembros !== 1 ? 's' : ''}`,
      `${ctx.tareas.length} tarea${ctx.tareas.length !== 1 ? 's' : ''}`,
    ];
    if (ctx.truncado) partes.push('(recortado)');
    return partes.join(' · ');
  }

  /** Genera el bloque de datos para el system prompt (Worker lo usa tal cual) */
  function formatForPrompt(ctx) {
    if (!ctx) return '';
    const lines = [
      `Grupo: ${ctx.grupo}`,
      `Proyecto: ${ctx.proyecto}`,
      `Puntos totales: ${ctx.puntosTotales}`,
      `Miembros: ${ctx.miembros}`,
      `Cuota justa: ${(ctx.puntosTotales / ctx.miembros).toFixed(1)} pts/alumno`,
      `Umbral aviso (+20 %): ${(ctx.puntosTotales / ctx.miembros * 1.2).toFixed(1)} pts`,
      'Tareas:',
    ];
    for (const t of ctx.tareas) {
      const asignado = t.a ? ` → ${t.a}` : '';
      lines.push(`  - ${t.t} (${t.p} pts, ${t.h} h, ${t.e})${asignado}`);
    }
    if (ctx.truncado) lines.push('  … (lista recortada)');
    return lines.join('\n');
  }

  // Inicializar al cargar
  const current = extractFromUrl();

  return {
    get current() { return current; },
    hasContext: () => !!current,
    formatForChip,
    formatForPrompt,
    // Para tests / depuración
    _decodeBase64Url: decodeBase64Url,
    _extractFromUrl: extractFromUrl,
  };
})();