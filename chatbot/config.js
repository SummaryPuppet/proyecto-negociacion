/**
 * Configuración del sitio estático (chatbot).
 * Solo valores que cambian entre entornos; el resto en app.js.
 */
window.CHATBOT_CONFIG = {
  // URL del Worker (cambiar al deployar)
  workerUrl: 'https://repartojusto-chatbot-proxy.adrianm-sv.workers.dev/chat',

  // Modelo por defecto (router gratuito de OpenRouter; el Worker lo ignora y usa el suyo)
  defaultModel: 'openrouter/free',

  // Límites de UI
  maxHistoryMessages: 20,
  maxInputLength: 2000,

  // Textos de la UI
  strings: {
    appTitle: 'RepartoJusto',
    heroTitle: 'Asistente de negociación y reparto de tareas',
    heroSubtitle: '¿Dudas sobre cómo repartir el trabajo? Pregunta al asistente: conoce las reglas de ofertas, votación y equidad.',
    chatTitle: 'Asistente IA',
    chatPlaceholder: 'Escribe tu pregunta…',
    sendAriaLabel: 'Enviar',
    clearChat: 'Limpiar conversación',
    closeChat: 'Cerrar',
    suggestedChips: [
      '¿Cómo funciona la cuota justa?',
      'Tengo 3 tareas de 5, 10 y 15 pts entre 4 alumnos',
      '¿Qué pasa si supero el +20 % de la cuota?',
      'Explica la votación con voto doble del jefe',
    ],
    errors: {
      network: 'Sin conexión. Revisa tu red e inténtalo de nuevo.',
      unauthorized: 'Error de autenticación del servicio IA.',
      quota: 'Límite de uso alcanzado. Intenta más tarde.',
      rateLimited: 'Demasiadas peticiones. Espera un minuto.',
      config: 'El asistente está mal configurado. Avisa al equipo.',
      empty: 'El modelo no devolvió respuesta. Inténtalo otra vez.',
      generic: 'Ha ocurrido un error. Inténtalo de nuevo.',
    },
    contextChip: {
      prefix: 'Contexto:',
      removeAriaLabel: 'Descartar contexto del grupo',
    },
    footerNote: 'Este asistente usa IA y puede cometer errores. No accede a tus datos reales de Firebase.',
  },
};