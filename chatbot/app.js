/**
 * RepartoJusto Chatbot — Lógica principal
 * Vanilla ES modules (IIFE), sin dependencias externas.
 */
(function () {
  'use strict';

  // ============================================================
  // Estado
  // ============================================================
  const state = {
    messages: [],           // { role: 'user'|'assistant', content: string }
    isStreaming: false,
    abortController: null,
    unreadCount: 0,
  };

  // --- Viewport móvil: alto visible real y teclado virtual ---
  let viewportCleanup = null;
  const isTouchDevice = window.matchMedia('(hover: none), (pointer: coarse)').matches;

  function syncViewportHeight() {
    const dialog = els.chatDialog;
    const vv = window.visualViewport;
    if (!dialog || !dialog.open || !vv) return;
    if (!window.matchMedia('(max-width: 499px)').matches) {
      dialog.style.height = ''; dialog.style.top = ''; dialog.style.bottom = '';
      return;
    }
    dialog.style.top = vv.offsetTop + 'px';
    dialog.style.bottom = 'auto';
    dialog.style.height = vv.height + 'px';
  }

  function startViewportSync() {
    const vv = window.visualViewport;
    if (!vv || viewportCleanup) return;
    vv.addEventListener('resize', syncViewportHeight);
    vv.addEventListener('scroll', syncViewportHeight);
    window.addEventListener('orientationchange', syncViewportHeight);
    viewportCleanup = () => {
      vv.removeEventListener('resize', syncViewportHeight);
      vv.removeEventListener('scroll', syncViewportHeight);
      window.removeEventListener('orientationchange', syncViewportHeight);
      if (els.chatDialog) {
        els.chatDialog.style.height = ''; els.chatDialog.style.top = ''; els.chatDialog.style.bottom = '';
      }
      viewportCleanup = null;
    };
    syncViewportHeight();
  }

  function stopViewportSync() { viewportCleanup?.(); }

  // ============================================================
  // DOM refs
  // ============================================================
  const els = {};

  function cacheElements() {
    els.openChatBtn = document.getElementById('openChatBtn');
    els.chatDialog = document.getElementById('chatDialog');
    els.chatFab = document.getElementById('chatFab');
    els.closeChatBtn = document.getElementById('closeChatBtn');
    els.clearChatBtn = document.getElementById('clearChatBtn');
    els.chatMessages = document.getElementById('chatMessages');
    els.typingIndicator = document.getElementById('typingIndicator');
    els.chatForm = document.getElementById('chatForm');
    els.chatInput = document.getElementById('chatInput');
    els.sendBtn = document.getElementById('sendBtn');
    els.suggestedChips = document.getElementById('suggestedChips');
    els.contextChip = document.getElementById('contextChip');
  }

  // ============================================================
  // Utilidades
  // ============================================================
  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&')
      .replace(/</g, '<')
      .replace(/>/g, '>')
      .replace(/"/g, '"')
      .replace(/'/g, '&#039;');
  }

  /** Render mínimo: negritas, código inline, saltos de línea, listas simples */
  function renderMarkdownLite(text) {
    // Protegemos bloques de código primero
    const codeBlocks = [];
    let processed = text.replace(/```([\s\S]*?)```/g, (_, code) => {
      const idx = codeBlocks.push(code.trim()) - 1;
      return `{{CODE_BLOCK_${idx}}}`;
    });

    // Inline code
    processed = processed.replace(/`([^`\n]+)`/g, '<code>$1</code>');

    // Negrita
    processed = processed.replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>');

    // Listas (líneas que empiezan por - o •)
    processed = processed.replace(/^[\s]*[•\-]\s+(.+)$/gm, '<li>$1</li>');
    processed = processed.replace(/(<li>.*<\/li>)/s, '<ul>$1</ul>');

    // Saltos de línea
    processed = processed.replace(/\n/g, '<br>');

    // Restaurar code blocks
    codeBlocks.forEach((code, i) => {
      processed = processed.replace(`{{CODE_BLOCK_${i}}}`, `<pre><code>${escapeHtml(code)}</code></pre>`);
    });

    return processed;
  }

  function scrollToBottom(instant = false) {
    if (els.chatMessages) {
      els.chatMessages.scrollTop = instant ? els.chatMessages.scrollHeight : els.chatMessages.scrollTop + 10000;
      // Suave si no instant
      if (!instant) {
        els.chatMessages.scrollTo({ top: els.chatMessages.scrollHeight, behavior: 'smooth' });
      }
    }
  }

  function saveHistory() {
    try {
      const cfg = window.CHATBOT_CONFIG || {};
      const max = cfg.maxHistoryMessages || 20;
      const toSave = state.messages.slice(-max);
      localStorage.setItem('rj_chat_history', JSON.stringify(toSave));
    } catch { /* ignore quota */ }
  }

  function loadHistory() {
    try {
      const raw = localStorage.getItem('rj_chat_history');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          state.messages = parsed;
        }
      }
    } catch { /* ignore */ }
  }

  function clearHistory() {
    state.messages = [];
    localStorage.removeItem('rj_chat_history');
    renderMessages();
    updateSuggestedChips(true);
  }

  // ============================================================
  // Contexto (chip)
  // ============================================================
  function renderContextChip() {
    const ctx = window.CHATBOT_CONTEXT?.current;
    if (!ctx || !els.contextChip) return;

    const text = window.CHATBOT_CONTEXT.formatForChip(ctx);
    const cfg = window.CHATBOT_CONFIG?.strings?.contextChip || {};
    els.contextChip.innerHTML = `
      <span>${escapeHtml(cfg.prefix || 'Contexto:')}</span>
      <span>${escapeHtml(text)}</span>
      <button type="button" class="context-chip-remove" aria-label="${escapeHtml(cfg.removeAriaLabel || 'Descartar contexto')}" data-action="remove-context">
        <svg viewBox="0 0 24 24" width="12" height="12" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><line x1="6" y1="6" x2="18" y2="18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
      </button>
    `;
    els.contextChip.hidden = false;

    // Evento para quitar contexto (recarga sin parámetro)
    const removeBtn = els.contextChip.querySelector('[data-action="remove-context"]');
    if (removeBtn) {
      removeBtn.onclick = () => {
        const url = new URL(window.location.href);
        url.searchParams.delete('ctx');
        window.history.replaceState({}, '', url);
        els.contextChip.hidden = true;
        els.contextChip.innerHTML = '';
        // Re-render suggested chips (vuelven a los genéricos)
        updateSuggestedChips(true);
      };
    }
  }

  // ============================================================
  // Render mensajes
  // ============================================================
  function renderMessages() {
    if (!els.chatMessages) return;
    els.chatMessages.innerHTML = '';

    for (const msg of state.messages) {
      appendMessageNode(msg.role, msg.content, false);
    }
    scrollToBottom(true);
  }

  function appendMessageNode(role, content, animate = true) {
    const wrapper = document.createElement('div');
    wrapper.className = `message message--${role === 'user' ? 'user' : 'assistant'}`;
    if (animate) wrapper.style.animation = 'fadeInUp 0.2s ease';

    const avatar = document.createElement('div');
    avatar.className = 'message-avatar';
    avatar.textContent = role === 'user' ? 'Tú' : 'IA';
    avatar.setAttribute('aria-hidden', 'true');

    const bubble = document.createElement('div');
    bubble.className = 'message-bubble';
    bubble.innerHTML = renderMarkdownLite(content);

    if (role === 'user') {
      wrapper.appendChild(bubble);
      wrapper.appendChild(avatar);
    } else {
      wrapper.appendChild(avatar);
      wrapper.appendChild(bubble);
    }

    els.chatMessages.appendChild(wrapper);
    scrollToBottom();
  }

  // ============================================================
  // Chips sugeridos
  // ============================================================
  function updateSuggestedChips(forceGeneric = false) {
    if (!els.suggestedChips) return;
    const cfg = window.CHATBOT_CONFIG?.strings || {};
    const ctx = window.CHATBOT_CONTEXT?.current;

    let chips = [];
    if (!forceGeneric && ctx) {
      // Chips contextuales basados en los datos
      const cuota = (ctx.puntosTotales / ctx.miembros).toFixed(1);
      const umbral = (ctx.puntosTotales / ctx.miembros * 1.2).toFixed(1);
      chips = [
        `¿Cómo reparto ${ctx.puntosTotales} pts entre ${ctx.miembros}?`,
        `Cuota justa: ${cuota} pts, aviso en ${umbral} pts`,
        `Tengo ${ctx.tareas.length} tareas: ${ctx.tareas.map(t => `${t.t}(${t.p}pts)`).join(', ')}`,
      ];
    } else {
      chips = cfg.suggestedChips || [];
    }

    els.suggestedChips.innerHTML = '';
    for (const label of chips.slice(0, 4)) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'suggested-chip';
      btn.textContent = label;
      btn.setAttribute('role', 'listitem');
      btn.addEventListener('click', () => {
        els.chatInput.value = label;
        els.chatInput.focus();
        handleSend(new Event('submit'));
      });
      els.suggestedChips.appendChild(btn);
    }
  }

  // ============================================================
  // Streaming con Worker
  // ============================================================
  async function sendMessage(userText) {
    if (state.isStreaming) return;

    const cfg = window.CHATBOT_CONFIG || {};
    const workerUrl = cfg.workerUrl;
    if (!workerUrl || workerUrl.includes('<tu-subdominio>')) {
      appendAssistantError(cfg.strings?.errors?.generic || 'Worker no configurado');
      return;
    }

    // Añadir mensaje de usuario
    state.messages.push({ role: 'user', content: userText });
    appendMessageNode('user', userText);
    saveHistory();

    // Preparar streaming
    state.isStreaming = true;
    setStreamingUI(true);

    // Mensaje asistente vacío que iremos rellenando
    let assistantContent = '';
    const assistantIndex = state.messages.length;
    state.messages.push({ role: 'assistant', content: '' });
    const bubbleEl = appendStreamingBubble();

    // Contexto para el Worker
    const contextText = window.CHATBOT_CONTEXT?.formatForPrompt(window.CHATBOT_CONTEXT.current) || '';

    try {
      state.abortController = new AbortController();
      const response = await fetch(workerUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: state.messages.slice(0, -1).map(m => ({ role: m.role, content: m.content })), // sin el vacío final
          context: contextText,
          model: cfg.defaultModel,
        }),
        signal: state.abortController.signal,
      });

      if (!response.ok) {
        const err = await response.json().catch(() => ({}));
        // Incluir detail del Worker para diagnóstico preciso
        const msg = [err.error, err.detail].filter(Boolean).join(' — ');
        throw new Error(msg || `HTTP ${response.status}`);
      }

      // Leer SSE
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          if (line.startsWith('data: ')) {
            const data = line.slice(6).trim();
            if (data === '[DONE]') continue;
            try {
              const parsed = JSON.parse(data);
              const delta = parsed.choices?.[0]?.delta?.content || '';
              if (delta) {
                assistantContent += delta;
                state.messages[assistantIndex].content = assistantContent;
                updateStreamingBubble(bubbleEl, assistantContent);
              }
            } catch { /* ignore parse errors */ }
          }
        }
      }

      // Final flush
      if (buffer.startsWith('data: ')) {
        const data = buffer.slice(6).trim();
        if (data !== '[DONE]') {
          try {
            const parsed = JSON.parse(data);
            const delta = parsed.choices?.[0]?.delta?.content || '';
            if (delta) {
              assistantContent += delta;
              state.messages[assistantIndex].content = assistantContent;
              updateStreamingBubble(bubbleEl, assistantContent);
            }
          } catch { /* ignore */ }
        }
      }

      // Si el stream terminó pero no hay contenido (solo reasoning tokens), avisar
      if (!assistantContent.trim()) {
        const cfg = window.CHATBOT_CONFIG?.strings?.errors || {};
        appendAssistantError(cfg.empty || 'El modelo no devolvió respuesta. Inténtalo otra vez.');
        if (state.messages[assistantIndex]?.content === '') {
          state.messages.pop();
        }
        if (bubbleEl?.parentElement) bubbleEl.parentElement.remove();
      } else {
        saveHistory();
        updateSuggestedChips(false);
      }

    } catch (err) {
      console.error('Chat error:', err);
      const msg = err.name === 'AbortError' ? '' : mapError(err.message);
      if (msg) appendAssistantError(msg);
      // Eliminar mensaje asistente vacío si hubo error
      if (state.messages[assistantIndex]?.content === '') {
        state.messages.pop();
        if (bubbleEl?.parentElement) bubbleEl.parentElement.remove();
      }
    } finally {
      state.isStreaming = false;
      state.abortController = null;
      setStreamingUI(false);
      scrollToBottom();
    }
  }

  function mapError(errMsg) {
    const cfg = window.CHATBOT_CONFIG?.strings?.errors || {};
    const lower = String(errMsg).toLowerCase();
    if (lower.includes('401') || lower.includes('unauthorized') || lower.includes('clave')) return cfg.unauthorized;
    if (lower.includes('402') || lower.includes('quota') || lower.includes('crédito')) return cfg.quota;
    if (lower.includes('429') || lower.includes('rate') || lower.includes('demasiad')) return cfg.rateLimited;
    if (lower.includes('network') || lower.includes('fetch') || lower.includes('conexi')) return cfg.network;
    if (lower.includes('modelo no permitido') || lower.includes('mal configurad')) return cfg.config;
    return cfg.generic;
  }

  function appendStreamingBubble() {
    const wrapper = document.createElement('div');
    wrapper.className = 'message message--assistant';
    wrapper.style.animation = 'fadeInUp 0.2s ease';

    const avatar = document.createElement('div');
    avatar.className = 'message-avatar';
    avatar.textContent = 'IA';
    avatar.setAttribute('aria-hidden', 'true');

    const bubble = document.createElement('div');
    bubble.className = 'message-bubble';
    bubble.textContent = '';

    wrapper.appendChild(avatar);
    wrapper.appendChild(bubble);
    els.chatMessages.appendChild(wrapper);
    scrollToBottom();
    return bubble;
  }

  function updateStreamingBubble(bubbleEl, content) {
    if (!bubbleEl) return;
    bubbleEl.innerHTML = renderMarkdownLite(content) + '<span class="streaming-cursor" aria-hidden="true">▌</span>';
    scrollToBottom();
  }

  function appendAssistantError(text) {
    state.messages.push({ role: 'assistant', content: text });
    appendMessageNode('assistant', text);
    saveHistory();
  }

  function setStreamingUI(streaming) {
    state.isStreaming = streaming;
    els.sendBtn.disabled = streaming || !els.chatInput.value.trim();
    els.chatInput.disabled = streaming;
    if (els.clearChatBtn) els.clearChatBtn.disabled = streaming;

    if (streaming) {
      els.typingIndicator.hidden = false;
      els.sendBtn.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><rect x="6" y="4" width="4" height="16" fill="currentColor"/><rect x="14" y="4" width="4" height="16" fill="currentColor"/></svg>';
      els.sendBtn.setAttribute('aria-label', 'Detener');
    } else {
      els.typingIndicator.hidden = true;
      els.sendBtn.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><line x1="22" y1="2" x2="11" y2="13" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="M22 2l-7 20-4-9-9-4 20-7z" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>';
      els.sendBtn.setAttribute('aria-label', 'Enviar');
    }
  }

  // ============================================================
  // Handlers
  // ============================================================
  function handleSend(e) {
    e.preventDefault();
    const text = els.chatInput.value.trim();
    if (!text) return;

    if (state.isStreaming) {
      // Cancelar streaming actual
      state.abortController?.abort();
      return;
    }

    els.chatInput.value = '';
    els.chatInput.style.height = 'auto';
    sendMessage(text);
  }

  function handleInput() {
    const hasText = els.chatInput.value.trim().length > 0;
    els.sendBtn.disabled = state.isStreaming || !hasText;

    // Auto-resize textarea
    els.chatInput.style.height = 'auto';
    const maxH = 140;
    const newH = Math.min(els.chatInput.scrollHeight, maxH);
    els.chatInput.style.height = newH + 'px';
  }

  function handleKeydown(e) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (!state.isStreaming && els.chatInput.value.trim()) {
        handleSend(e);
      }
    }
    if (e.key === 'Escape') {
      closeChat();
    }
  }

  function openChat() {
    els.chatDialog.showModal();
    els.chatFab.hidden = true;
    document.body.classList.add('chat-open');
    state.unreadCount = 0;
    updateFabBadge();
    startViewportSync();
    if (!isTouchDevice) els.chatInput.focus();   // en táctil no forzamos el teclado
    // OJO: no llamar a focusable[0].focus() — pisaba el foco del textarea
  }

  function closeChat() {
    els.chatDialog.close();
    els.chatFab.hidden = false;
    document.body.classList.remove('chat-open');
    stopViewportSync();
  }

  function updateFabBadge() {
    const badge = els.chatFab?.querySelector('.fab-badge');
    if (!badge) return;
    if (state.unreadCount > 0) {
      badge.textContent = state.unreadCount > 9 ? '9+' : state.unreadCount;
      badge.hidden = false;
    } else {
      badge.hidden = true;
    }
  }

  // ============================================================
  // Inicialización
  // ============================================================
  function init() {
    cacheElements();
    loadHistory();
    renderMessages();
    renderContextChip();
    updateSuggestedChips();

    // Event listeners
    els.openChatBtn?.addEventListener('click', openChat);
    els.chatFab?.addEventListener('click', openChat);
    els.closeChatBtn?.addEventListener('click', closeChat);
    els.clearChatBtn?.addEventListener('click', () => {
      if (confirm('¿Limpiar toda la conversación?')) clearHistory();
    });
    els.chatForm?.addEventListener('submit', handleSend);
    els.chatInput?.addEventListener('input', handleInput);
    els.chatInput?.addEventListener('keydown', handleKeydown);
    els.chatInput?.addEventListener('focus', () => {
      setTimeout(() => els.chatInput.scrollIntoView({ block: 'nearest' }), 250);
    });

    // Dialog events
    els.chatDialog?.addEventListener('close', () => {
      document.body.classList.remove('chat-open');
      stopViewportSync();
      if (!els.chatDialog.open) els.chatFab.hidden = false;
    });

    // Focus trap simple en dialog
    els.chatDialog?.addEventListener('keydown', (e) => {
      if (e.key === 'Tab') {
        const focusable = els.chatDialog.querySelectorAll('button:not(:disabled), textarea, [href]');
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault(); last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault(); first.focus();
        }
      }
    });

    // Mobile: close on backdrop click
    els.chatDialog?.addEventListener('click', (e) => {
      if (e.target === els.chatDialog) closeChat();
    });

    // Init FAB badge
    updateFabBadge();

    console.log('[RepartoJusto Chatbot] Inicializado');
  }

  // Arranque
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();