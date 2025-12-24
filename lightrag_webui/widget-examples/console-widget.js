/**
 * LightRAG Console Widget - Phase 1
 * A self-contained, console-pasteable chatbot widget
 * 
 * Usage:
 * 1. Paste this entire script into browser console
 * 2. Configure: window.LightRAGWidget.init({ apiUrl: 'http://localhost:9621', apiKey: 'your-key' })
 * 3. Click the floating button to open chat
 */

(function() {
  'use strict';

  const WIDGET_VERSION = '1.0.0';
  const CHATBOT_HISTORY_KEY = 'lightrag_chatbot_history';

  // Helper function to get API key from localStorage (Zustand store)
  function getApiKeyFromStorage() {
    try {
      const settingsStorage = localStorage.getItem('settings-storage');
      if (settingsStorage) {
        const settings = JSON.parse(settingsStorage);
        if (settings.state && settings.state.apiKey) {
          return settings.state.apiKey;
        }
      }
    } catch (error) {
      console.warn('Could not read API key from localStorage:', error);
    }
    return null;
  }

  // Helper function to get token from localStorage
  function getTokenFromStorage() {
    try {
      return localStorage.getItem('LIGHTRAG-API-TOKEN');
    } catch (error) {
      console.warn('Could not read token from localStorage:', error);
    }
    return null;
  }

  // Default configuration - matching main LightRAG chatbot
  const defaultConfig = {
    apiUrl: 'http://localhost:9621',
    apiKey: getApiKeyFromStorage() || 'your-secure-api-key-here-123',
    token: getTokenFromStorage() || '',
    title: 'D121 Toastmasters Assistant',
    description: 'Your friendly knowledge assistant for all things Toastmasters',
    welcomeMessage: "Welcome! I'm the D121 Toastmasters Chatbot.",
    placeholder: 'Ask me anything about Toastmasters...',
    logoPath: '/webui/chatbot-logo.png', // Try LightRAG webui path first
    position: 'bottom-right',
    primaryColor: '#004165', // Toastmasters Loyal Blue
    mode: 'mix',
    historyTurns: 3,
    responseType: 'Multiple Paragraphs'
  };

  // Generate unique ID
  function generateUniqueId() {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }
    return `id-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
  }

  // Simple markdown parser (basic support)
  function parseMarkdown(text, references) {
    if (!text) return '';
    
    // First, process citations in the text (e.g., [1], [2])
    // These should be converted to clickable links using the references array
    let processedText = text;
    if (references && references.length > 0) {
      // Match citation patterns like [1], [2], etc. (but not markdown links)
      // Process in reverse to avoid interfering with markdown link processing
      // Match standalone [number] patterns that aren't part of markdown links
      processedText = processedText.replace(/\[(\d+)\]/g, (match, refId, offset) => {
        // Check if this is part of a markdown link by looking ahead/behind
        const before = processedText.substring(Math.max(0, offset - 2), offset);
        const after = processedText.substring(offset + match.length, offset + match.length + 2);
        // If it's part of a markdown link [text](url), skip it
        if (after.startsWith('(') || before.endsWith('](')) {
          return match;
        }
        const reference = references.find(ref => ref.reference_id === refId);
        if (reference && reference.hyperlink) {
          // Build full hyperlink
          let hyperlink = reference.hyperlink;
          if (hyperlink.startsWith('/')) {
            // Convert relative URL to absolute using API URL
            try {
              const widget = window.LightRAGWidget;
              const apiUrl = widget && widget.config ? widget.config.apiUrl : 'http://localhost:9621';
              const url = new URL(apiUrl);
              hyperlink = `${url.origin}${hyperlink}`;
            } catch (e) {
              // Fallback
              hyperlink = `http://localhost:9621${hyperlink}`;
            }
          }
          
          // Add token if available (required for document view authentication)
          // Use the same token that the widget uses for API calls
          const widget = window.LightRAGWidget;
          const token = (widget && widget.config && widget.config.token) || localStorage.getItem('LIGHTRAG-API-TOKEN');
          if (hyperlink.includes('/documents/') && hyperlink.includes('/view')) {
            if (token) {
              const separator = hyperlink.includes('?') ? '&' : '?';
              hyperlink = `${hyperlink}${separator}token=${encodeURIComponent(token)}`;
            }
          }
          
          // Build page info for title
          const pageInfo = reference.page_numbers && reference.page_numbers.length > 0
            ? ` (p. ${reference.page_numbers.join(', ')})`
            : '';
          const title = `${reference.file_path}${pageInfo}`;
          
          // Return citation link (we'll escape HTML later, so use a placeholder)
          return `__CITATION_${refId}__${hyperlink}__${title}__`;
        }
        return match; // Return original if no reference found
      });
    }
    
    // Escape HTML first
    let html = processedText
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');

    // Restore citation links (convert placeholders to actual links)
    html = html.replace(/__CITATION_(\d+)__([^_]+)__([^_]+)__/g, '<a href="$2" target="_blank" rel="noopener noreferrer" class="lightrag-widget-citation-link" title="$3" style="color: ' + (window.LightRAGWidget?.config?.primaryColor || '#004165') + '; text-decoration: underline; cursor: pointer; font-weight: 500;">[$1]</a>');

    // Headers
    html = html.replace(/^### (.*$)/gim, '<h3>$1</h3>');
    html = html.replace(/^## (.*$)/gim, '<h2>$1</h2>');
    html = html.replace(/^# (.*$)/gim, '<h1>$1</h1>');

    // Code blocks (must be before inline code)
    html = html.replace(/```([\s\S]*?)```/g, '<pre><code>$1</code></pre>');

    // Inline code
    html = html.replace(/`([^`]+)`/g, '<code>$1</code>');

    // Bold
    html = html.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
    html = html.replace(/__(.+?)__/g, '<strong>$1</strong>');

    // Italic
    html = html.replace(/\*(.+?)\*/g, '<em>$1</em>');
    html = html.replace(/_(.+?)_/g, '<em>$1</em>');

    // Links (but not citations we just processed)
    const primaryColor = window.LightRAGWidget?.config?.primaryColor || '#004165';
    html = html.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer" style="color: ' + primaryColor + '; text-decoration: underline;">$1</a>');

    // Line breaks
    html = html.replace(/\n/g, '<br>');

    return html;
  }

  // Sanitize input
  function sanitizeInput(input) {
    return input.replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '');
  }

  // API Client - Streaming query
  async function queryStream(config, query, conversationHistory, onChunk, onReferences, onError) {
    const headers = {
      'Content-Type': 'application/json',
      'Accept': 'application/x-ndjson',
    };
    
    if (config.token) {
      headers['Authorization'] = `Bearer ${config.token}`;
    }
    if (config.apiKey) {
      headers['X-API-Key'] = config.apiKey;
    }

    try {
      const requestBody = {
        query: query,
        stream: true,
        include_references: true,
        response_type: config.responseType || 'Multiple Paragraphs',
        mode: config.mode || 'mix',
        conversation_history: conversationHistory || [],
        history_turns: config.historyTurns || 3
      };

      const response = await fetch(`${config.apiUrl}/query/stream`, {
        method: 'POST',
        headers: headers,
        body: JSON.stringify(requestBody),
      });

      if (!response.ok) {
        if (response.status === 401) {
          const error = new Error('Authentication required. Please provide an API key or token.');
          if (onError) onError(error.message);
          throw error;
        }

        let errorBody = 'Unknown error';
        try {
          errorBody = await response.text();
        } catch { /* ignore */ }

        const error = new Error(
          `${response.status} ${response.statusText}: ${errorBody}`
        );
        if (onError) onError(error.message);
        throw error;
      }

      if (!response.body) {
        const error = new Error('Response body is null');
        if (onError) onError(error.message);
        throw error;
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      try {
        while (true) {
          let readResult;
          try {
            readResult = await reader.read();
          } catch (readError) {
            if (onError) {
              onError(`Stream read error: ${readError instanceof Error ? readError.message : String(readError)}`);
            }
            break;
          }

          const { done, value } = readResult;
          if (done) break;

          try {
            buffer += decoder.decode(value, { stream: true });
          } catch (decodeError) {
            console.error('Error decoding chunk:', decodeError);
            continue;
          }

          const lines = buffer.split('\n');
          buffer = lines.pop() || '';

          for (const line of lines) {
            if (line.trim()) {
              try {
                const parsed = JSON.parse(line);
                
                if (parsed.response) {
                  onChunk(parsed.response);
                }
                if (parsed.references && onReferences) {
                  onReferences(parsed.references);
                }
                if (parsed.error && onError) {
                  onError(parsed.error);
                }
              } catch (parseError) {
                console.warn('Skipping malformed line:', line.substring(0, 100));
              }
            }
          }
        }
      } catch (streamError) {
        if (onError) {
          onError(`Stream processing error: ${streamError instanceof Error ? streamError.message : String(streamError)}`);
        }
      } finally {
        try {
          reader.releaseLock();
        } catch (releaseError) {
          console.warn('Error releasing reader:', releaseError);
        }
      }

      // Process remaining buffer
      if (buffer.trim()) {
        try {
          const parsed = JSON.parse(buffer);
          if (parsed.response) {
            onChunk(parsed.response);
          } else if (parsed.references && onReferences) {
            onReferences(parsed.references);
          } else if (parsed.error && onError) {
            onError(parsed.error);
          }
        } catch (error) {
          console.error('Error parsing final chunk:', error);
        }
      }

    } catch (error) {
      let errorMessage = 'Unknown error';
      
      if (error.message) {
        errorMessage = error.message;
      } else if (error instanceof TypeError && error.message.includes('fetch')) {
        errorMessage = 'Network connection error. Please check your internet connection and ensure the API server is running.';
      } else if (error.message && error.message.includes('CORS')) {
        errorMessage = 'CORS error: The API server must allow requests from this origin. Set CORS_ORIGINS=* in your .env file for development.';
      } else {
        errorMessage = String(error);
      }

      if (onError) {
        onError(errorMessage);
      } else {
        console.error('Stream error:', errorMessage);
      }
      throw error;
    }
  }

  // Widget class
  function LightRAGWidget() {
    this.config = { ...defaultConfig };
    this.messages = [];
    this.isOpen = false;
    this.isLoading = false;
    this.button = null;
    this.dialog = null;
    this.messagesContainer = null;
    this.inputField = null;
    this.sendButton = null;
    this.streamReader = null;
  }

  // Load history from localStorage
  LightRAGWidget.prototype.loadHistory = function() {
    try {
      const stored = localStorage.getItem(CHATBOT_HISTORY_KEY);
      if (stored) {
        const history = JSON.parse(stored);
        this.messages = history.map((msg, index) => ({
          ...msg,
          id: msg.id || `hist-${Date.now()}-${index}`
        }));
      }
    } catch (error) {
      console.error('Error loading chatbot history:', error);
      this.messages = [];
    }
  };

  // Save history to localStorage
  LightRAGWidget.prototype.saveHistory = function() {
    try {
      if (this.messages.length > 0) {
        localStorage.setItem(CHATBOT_HISTORY_KEY, JSON.stringify(this.messages));
      }
    } catch (error) {
      console.error('Error saving chatbot history:', error);
    }
  };

  // Create styles
  LightRAGWidget.prototype.createStyles = function() {
    if (document.getElementById('lightrag-widget-styles')) return;

    const style = document.createElement('style');
    style.id = 'lightrag-widget-styles';
    style.textContent = `
      .lightrag-widget-button {
        position: fixed;
        bottom: 24px;
        right: 24px;
        width: 64px;
        height: 64px;
        border-radius: 50%;
        background: white;
        color: white;
        border: 2px solid ${this.config.primaryColor};
        cursor: pointer;
        box-shadow: 0 10px 15px -3px rgba(0, 0, 0, 0.1), 0 4px 6px -2px rgba(0, 0, 0, 0.05);
        z-index: 9999;
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 24px;
        transition: transform 0.2s, box-shadow 0.2s;
        overflow: hidden;
        padding: 0;
      }
      .lightrag-widget-button:hover {
        transform: scale(1.1);
        box-shadow: 0 6px 16px rgba(0, 0, 0, 0.2);
        background: #f3f4f6;
      }
      .lightrag-widget-button:active {
        transform: scale(0.95);
      }
      .lightrag-widget-button img {
        width: 100%;
        height: 100%;
        object-fit: contain;
        border-radius: 50%;
        padding: 4px;
      }
      .lightrag-widget-button-fallback {
        background: ${this.config.primaryColor} !important;
        color: white !important;
      }
      .lightrag-widget-button-fallback:hover {
        background: #005a7a !important;
      }
      .lightrag-widget-overlay {
        position: fixed;
        top: 0;
        left: 0;
        right: 0;
        bottom: 0;
        background: rgba(0, 0, 0, 0.5);
        z-index: 10000;
        display: flex;
        align-items: center;
        justify-content: center;
        animation: fadeIn 0.2s;
        padding: 20px;
      }
      @keyframes fadeIn {
        from { opacity: 0; }
        to { opacity: 1; }
      }
      .lightrag-widget-dialog {
        background: white;
        color: #111827;
        border-radius: 8px;
        width: 100%;
        max-width: 896px;
        height: 85vh;
        max-height: 85vh;
        display: flex;
        flex-direction: column;
        box-shadow: 0 20px 60px rgba(0, 0, 0, 0.3);
        animation: slideUp 0.3s;
        padding: 0;
        margin: 0;
        position: relative;
      }
      @keyframes slideUp {
        from { transform: translateY(20px); opacity: 0; }
        to { transform: translateY(0); opacity: 1; }
      }
      .lightrag-widget-header {
        padding: 24px 24px 16px 24px;
        border-bottom: 1px solid #e5e7eb;
        display: flex;
        justify-content: space-between;
        align-items: center;
        flex-shrink: 0;
        background: white;
      }
      .lightrag-widget-description {
        color: #6b7280;
      }
      .lightrag-widget-title {
        font-size: 1.25rem;
        font-weight: 600;
        margin: 0;
        line-height: 1.2;
        color: #111827;
      }
      .lightrag-widget-close {
        background: none;
        border: none;
        font-size: 24px;
        cursor: pointer;
        color: #6b7280;
        padding: 0;
        width: 32px;
        height: 32px;
        display: flex;
        align-items: center;
        justify-content: center;
        border-radius: 4px;
        transition: background 0.2s, color 0.2s;
      }
      .lightrag-widget-close:hover {
        background: #f3f4f6;
        color: #111827;
      }
      .lightrag-widget-messages-wrapper {
        flex: 1;
        display: flex;
        flex-direction: column;
        gap: 16px;
        padding: 24px;
        padding-bottom: 24px;
        overflow: hidden;
        min-height: 0;
      }
      .lightrag-widget-messages-container {
        position: relative;
        flex: 1;
        min-height: 0;
      }
      .lightrag-widget-messages-inner {
        position: absolute;
        inset: 0;
        display: flex;
        flex-direction: column;
        overflow: auto;
        border-radius: 8px;
        border: 1px solid #e5e7eb;
        padding: 8px;
        background: rgba(0, 0, 0, 0.02);
      }
      .lightrag-widget-messages {
        display: flex;
        flex-direction: column;
        gap: 8px;
        min-height: 0;
      }
      .lightrag-widget-message {
        display: flex;
        margin-bottom: 8px;
      }
      .lightrag-widget-message.user {
        justify-content: flex-end;
      }
      .lightrag-widget-message.assistant {
        justify-content: flex-start;
      }
      .lightrag-widget-copy-btn {
        width: 24px;
        height: 24px;
        border: none;
        background: transparent;
        cursor: pointer;
        opacity: 0.6;
        transition: opacity 0.2s;
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 16px;
        margin-bottom: 8px;
        flex-shrink: 0;
        padding: 0;
        border-radius: 6px;
      }
      .lightrag-widget-copy-btn:hover {
        opacity: 1;
      }
      .lightrag-widget-citation-link {
        color: ${this.config.primaryColor};
        text-decoration: underline;
        cursor: pointer;
        font-weight: 500;
      }
      .lightrag-widget-citation-link:hover {
        color: #005a7a;
      }
      .lightrag-widget-message-content {
        max-width: 70%;
        padding: 12px 16px;
        border-radius: 12px;
        word-wrap: break-word;
      }
      .lightrag-widget-message.user .lightrag-widget-message-content {
        background: ${this.config.primaryColor};
        color: white;
      }
      .lightrag-widget-message.assistant .lightrag-widget-message-content {
        background: #f3f4f6;
        color: #111827;
      }
      .lightrag-widget-message-content h1,
      .lightrag-widget-message-content h2,
      .lightrag-widget-message-content h3 {
        margin: 8px 0 4px 0;
      }
      .lightrag-widget-message-content h1 { font-size: 1.5em; }
      .lightrag-widget-message-content h2 { font-size: 1.3em; }
      .lightrag-widget-message-content h3 { font-size: 1.1em; }
      .lightrag-widget-message-content code {
        background: rgba(0, 0, 0, 0.1);
        padding: 2px 6px;
        border-radius: 4px;
        font-family: 'Courier New', monospace;
        font-size: 0.9em;
      }
      .lightrag-widget-message-content pre {
        background: rgba(0, 0, 0, 0.05);
        padding: 12px;
        border-radius: 6px;
        overflow-x: auto;
        margin: 8px 0;
      }
      .lightrag-widget-message-content pre code {
        background: none;
        padding: 0;
      }
      .lightrag-widget-message-content a {
        color: ${this.config.primaryColor};
        text-decoration: underline;
      }
      .lightrag-widget-message-content strong {
        font-weight: 600;
      }
      .lightrag-widget-message-content em {
        font-style: italic;
      }
      .lightrag-widget-references {
        margin-top: 8px;
        padding-top: 8px;
        border-top: 1px solid rgba(0, 0, 0, 0.1);
        font-size: 0.85em;
        color: #6b7280;
      }
      .lightrag-widget-reference-link {
        color: ${this.config.primaryColor};
        text-decoration: none;
        margin-right: 8px;
      }
      .lightrag-widget-reference-link:hover {
        text-decoration: underline;
      }
      .lightrag-widget-input-area {
        padding: 16px 24px 24px 24px;
        border-top: 1px solid #e5e7eb;
        display: flex;
        gap: 8px;
        flex-shrink: 0;
        background: white;
      }
      .lightrag-widget-input {
        padding: 10px 14px;
        border: 1px solid #d1d5db;
        border-radius: 6px;
        font-size: 14px;
        font-family: inherit;
        resize: none;
        min-height: 40px;
        max-height: 120px;
        line-height: 1.5;
        background: white;
        color: #111827;
      }
      .lightrag-widget-input:focus {
        outline: none;
        border-color: ${this.config.primaryColor};
      }
      .lightrag-widget-clear {
        padding: 8px 12px;
        border: 1px solid #d1d5db;
        border-radius: 6px;
        background: white;
        cursor: pointer;
        font-size: 16px;
        transition: background 0.2s;
        color: #111827;
      }
      .lightrag-widget-clear:hover:not(:disabled) {
        background: #f3f4f6;
      }
      .lightrag-widget-send {
        padding: 8px 16px;
        background: #000000;
        color: white;
        border: none;
        border-radius: 24px;
        cursor: pointer;
        font-weight: 500;
        font-size: 14px;
        transition: background 0.2s, opacity 0.2s;
        display: flex;
        align-items: center;
        justify-content: center;
      }
      .lightrag-widget-send:hover:not(:disabled) {
        background: #1a1a1a;
        opacity: 0.9;
      }
      .lightrag-widget-send:disabled {
        opacity: 0.5;
        cursor: not-allowed;
      }
      .lightrag-widget-send svg {
        flex-shrink: 0;
      }
      .lightrag-widget-loading {
        display: inline-block;
        width: 16px;
        height: 16px;
        border: 2px solid rgba(255, 255, 255, 0.3);
        border-top-color: white;
        border-radius: 50%;
        animation: spin 0.8s linear infinite;
        flex-shrink: 0;
      }
      @keyframes spin {
        to { transform: rotate(360deg); }
      }
      .lightrag-widget-loading-container {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 8px;
      }
      .lightrag-widget-empty {
        text-align: center;
        padding: 40px 20px;
        color: #6b7280;
      }
      .lightrag-widget-empty p:first-child {
        color: #111827;
        font-weight: 600;
      }
      @media (prefers-color-scheme: dark) {
        .lightrag-widget-empty {
          color: #9ca3af;
        }
      }
    `;
    document.head.appendChild(style);
  };

  // Helper to get logo URL
  LightRAGWidget.prototype.getLogoUrl = function() {
    // Try configured path first (if it's a full URL)
    if (this.config.logoPath) {
      if (this.config.logoPath.startsWith('http://') || this.config.logoPath.startsWith('https://')) {
        return this.config.logoPath;
      }
      // If it's a relative path, make it absolute using API URL
      if (this.config.apiUrl) {
        try {
          const apiUrl = new URL(this.config.apiUrl);
          return this.config.logoPath.startsWith('/') 
            ? `${apiUrl.origin}${this.config.logoPath}`
            : `${apiUrl.origin}/${this.config.logoPath}`;
        } catch (e) {
          // Fall through to default
        }
      }
    }
    
    // Default: Use API URL + webui path (for cross-origin usage)
    if (this.config.apiUrl) {
      try {
        const apiUrl = new URL(this.config.apiUrl);
        return `${apiUrl.origin}/webui/chatbot-logo.png`;
      } catch (e) {
        // If apiUrl is not a valid URL, try relative path (only works on LightRAG page)
        return '/webui/chatbot-logo.png';
      }
    }
    
    // Fallback to relative path (only works if on LightRAG page)
    return '/webui/chatbot-logo.png';
  };

  // Create floating button
  LightRAGWidget.prototype.createButton = function() {
    if (this.button) return;

    this.button = document.createElement('button');
    this.button.className = 'lightrag-widget-button';
    this.button.setAttribute('aria-label', 'Open chatbot');
    
    // Try to load the chatbot logo image
    const logoImg = document.createElement('img');
    // Store reference for potential updates
    this.buttonLogoImg = logoImg;
    logoImg.src = this.getLogoUrl();
    logoImg.alt = 'Toastmasters Chatbot';
    logoImg.onerror = function() {
      // Fallback to emerald background with emoji if image not found
      const target = this;
      target.style.display = 'none';
      const parent = target.parentElement;
      if (parent) {
        parent.classList.add('lightrag-widget-button-fallback');
        parent.textContent = '💬';
      }
    };
    
    this.button.appendChild(logoImg);
    
    // Position based on config
    if (this.config.position === 'bottom-left') {
      this.button.style.left = '24px';
      this.button.style.right = 'auto';
    } else if (this.config.position === 'top-right') {
      this.button.style.top = '24px';
      this.button.style.bottom = 'auto';
    } else if (this.config.position === 'top-left') {
      this.button.style.top = '24px';
      this.button.style.bottom = 'auto';
      this.button.style.left = '24px';
      this.button.style.right = 'auto';
    }

    this.button.addEventListener('click', () => this.open());
    document.body.appendChild(this.button);
  };

  // Copy message to clipboard
  LightRAGWidget.prototype.copyMessage = function(message, buttonElement) {
    const textToCopy = message.content || '';
    const showFeedback = (btn) => {
      if (btn) {
        const originalHTML = btn.innerHTML;
        btn.innerHTML = '✓';
        btn.style.opacity = '1';
        setTimeout(() => {
          btn.innerHTML = originalHTML;
          btn.style.opacity = '0.6';
        }, 2000);
      }
    };
    
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(textToCopy).then(() => {
        showFeedback(buttonElement);
      }).catch(err => {
        console.error('Failed to copy:', err);
      });
    } else {
      // Fallback for older browsers
      const textArea = document.createElement('textarea');
      textArea.value = textToCopy;
      textArea.style.position = 'fixed';
      textArea.style.opacity = '0';
      document.body.appendChild(textArea);
      textArea.select();
      try {
        document.execCommand('copy');
        showFeedback(buttonElement);
      } catch (err) {
        console.error('Fallback copy failed:', err);
      }
      document.body.removeChild(textArea);
    }
  };

  // Render message
  LightRAGWidget.prototype.renderMessage = function(message) {
    const messageWrapper = document.createElement('div');
    messageWrapper.style.cssText = `display: flex; ${message.role === 'user' ? 'justify-content: flex-end' : 'justify-content: flex-start'}; align-items: flex-end; gap: 8px;`;
    
    // Copy button (before message for user, after for assistant)
    if (message.role === 'user') {
      const copyBtn = document.createElement('button');
      copyBtn.className = 'lightrag-widget-copy-btn';
      copyBtn.setAttribute('aria-label', 'Copy to clipboard');
      copyBtn.title = 'Copy to clipboard';
      copyBtn.innerHTML = '📋';
      copyBtn.style.cssText = 'width: 24px; height: 24px; border: none; background: transparent; cursor: pointer; opacity: 0.6; transition: opacity 0.2s; display: flex; align-items: center; justify-content: center; font-size: 16px; margin-bottom: 8px; flex-shrink: 0; border-radius: 6px;';
      copyBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.copyMessage(message, copyBtn);
      });
      copyBtn.addEventListener('mouseenter', () => {
        copyBtn.style.opacity = '1';
      });
      copyBtn.addEventListener('mouseleave', () => {
        copyBtn.style.opacity = '0.6';
      });
      messageWrapper.appendChild(copyBtn);
    }

    const messageDiv = document.createElement('div');
    messageDiv.className = `lightrag-widget-message ${message.role}`;
    messageDiv.setAttribute('data-message-id', message.id);

    const contentDiv = document.createElement('div');
    contentDiv.className = 'lightrag-widget-message-content';
    
    if (message.role === 'assistant') {
      // Parse markdown with references for citation support
      contentDiv.innerHTML = parseMarkdown(message.content || '', message.references || []);
    } else {
      contentDiv.textContent = message.content || '';
    }

    messageDiv.appendChild(contentDiv);
    messageWrapper.appendChild(messageDiv);
    
    // Copy button (after message for assistant)
    if (message.role === 'assistant') {
      const copyBtn = document.createElement('button');
      copyBtn.className = 'lightrag-widget-copy-btn';
      copyBtn.setAttribute('aria-label', 'Copy to clipboard');
      copyBtn.title = 'Copy to clipboard';
      copyBtn.innerHTML = '📋';
      copyBtn.style.cssText = 'width: 24px; height: 24px; border: none; background: transparent; cursor: pointer; opacity: 0.6; transition: opacity 0.2s; display: flex; align-items: center; justify-content: center; font-size: 16px; margin-bottom: 8px; flex-shrink: 0; border-radius: 6px;';
      copyBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.copyMessage(message, copyBtn);
      });
      copyBtn.addEventListener('mouseenter', () => {
        copyBtn.style.opacity = '1';
      });
      copyBtn.addEventListener('mouseleave', () => {
        copyBtn.style.opacity = '0.6';
      });
      messageWrapper.appendChild(copyBtn);
    }
    
    return messageWrapper;
  };

  // Update messages display
  LightRAGWidget.prototype.updateMessages = function() {
    if (!this.messagesContainer) return;

    this.messagesContainer.innerHTML = '';

    if (this.messages.length === 0) {
      const emptyDiv = document.createElement('div');
      emptyDiv.className = 'lightrag-widget-empty';
      const welcomeText = this.config.welcomeMessage || "Welcome! I'm the D121 Toastmasters Chatbot.";
      emptyDiv.innerHTML = `<p style="font-size: 18px; font-weight: 600; margin-bottom: 8px;">${welcomeText}</p><p>How can I help you today?</p>`;
      this.messagesContainer.appendChild(emptyDiv);
      return;
    }

    this.messages.forEach(message => {
      const messageEl = this.renderMessage(message);
      this.messagesContainer.appendChild(messageEl);
    });

    // Show loading indicator if currently streaming
    if (this.isLoading) {
      const loadingDiv = document.createElement('div');
      loadingDiv.className = 'lightrag-widget-message-loading';
      loadingDiv.style.cssText = 'display: flex; justify-content: flex-start; align-items: center; gap: 8px; padding: 8px 0;';
      loadingDiv.innerHTML = '<span class="lightrag-widget-loading" style="width: 20px; height: 20px; border: 2px solid rgba(0, 0, 0, 0.2); border-top-color: #004165;"></span>';
      this.messagesContainer.appendChild(loadingDiv);
    }

    // Scroll to bottom - use the scrollable inner container
    requestAnimationFrame(() => {
      const scrollContainer = this.messagesContainer.closest('.lightrag-widget-messages-inner');
      if (scrollContainer) {
        scrollContainer.scrollTop = scrollContainer.scrollHeight;
      }
    });
  };

  // Create dialog
  LightRAGWidget.prototype.createDialog = function() {
    if (this.dialog) return;

    // Overlay
    const overlay = document.createElement('div');
    overlay.className = 'lightrag-widget-overlay';
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) this.close();
    });

    // Dialog
    this.dialog = document.createElement('div');
    this.dialog.className = 'lightrag-widget-dialog';

    // Header
    const header = document.createElement('div');
    header.className = 'lightrag-widget-header';
    
    // Logo and title container
    const logoTitleContainer = document.createElement('div');
    logoTitleContainer.style.cssText = 'display: flex; align-items: center; gap: 16px; flex: 1;';
    
    // Logo image
    const logoImg = document.createElement('img');
    // Store reference for potential updates
    this.dialogLogoImg = logoImg;
    logoImg.src = this.getLogoUrl();
    logoImg.alt = 'Toastmasters Chatbot';
    logoImg.style.cssText = 'width: 64px; height: 64px; object-fit: contain; border-radius: 50%; flex-shrink: 0;';
    logoImg.onerror = function() {
      this.style.display = 'none';
    };
    
    // Title and description container
    const titleContainer = document.createElement('div');
    titleContainer.style.cssText = 'flex: 1;';
    
    const title = document.createElement('h2');
    title.className = 'lightrag-widget-title';
    title.textContent = this.config.title || 'D121 Toastmasters Assistant';
    
    // Add description if available
    if (this.config.description) {
      const description = document.createElement('p');
      description.className = 'lightrag-widget-description';
      description.textContent = this.config.description;
      description.style.cssText = 'font-size: 0.875rem; color: #6b7280; margin: 4px 0 0 0;';
      titleContainer.appendChild(title);
      titleContainer.appendChild(description);
    } else {
      titleContainer.appendChild(title);
    }
    
    logoTitleContainer.appendChild(logoImg);
    logoTitleContainer.appendChild(titleContainer);
    
    const closeBtn = document.createElement('button');
    closeBtn.className = 'lightrag-widget-close';
    closeBtn.setAttribute('aria-label', 'Close');
    closeBtn.innerHTML = '&times;';
    closeBtn.addEventListener('click', () => this.close());
    
    header.appendChild(logoTitleContainer);
    header.appendChild(closeBtn);

    // Messages wrapper (outer container with padding)
    const messagesWrapper = document.createElement('div');
    messagesWrapper.className = 'lightrag-widget-messages-wrapper';
    
    // Messages container (relative positioning)
    const messagesContainer = document.createElement('div');
    messagesContainer.className = 'lightrag-widget-messages-container';
    
    // Messages inner (scrollable area with border)
    const messagesInner = document.createElement('div');
    messagesInner.className = 'lightrag-widget-messages-inner';
    
    // Messages list (actual messages)
    this.messagesContainer = document.createElement('div');
    this.messagesContainer.className = 'lightrag-widget-messages';
    
    messagesInner.appendChild(this.messagesContainer);
    messagesContainer.appendChild(messagesInner);
    messagesWrapper.appendChild(messagesContainer);

    // Input area
    const inputArea = document.createElement('div');
    inputArea.className = 'lightrag-widget-input-area';
    
    // Form wrapper (matching main UI structure)
    const inputForm = document.createElement('form');
    inputForm.style.cssText = 'display: flex; align-items: flex-end; gap: 8px; width: 100%;';
    inputForm.addEventListener('submit', (e) => {
      e.preventDefault();
      this.sendMessage();
    });
    
    // Clear button (using eraser icon - SVG to match EraserIcon from lucide-react)
    const clearButton = document.createElement('button');
    clearButton.type = 'button';
    clearButton.className = 'lightrag-widget-clear';
    clearButton.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m7 21-4.3-4.3c-1-1-1-2.5 0-3.4l9.6-9.6c1-1 2.5-1 3.4 0l5.6 5.6c1 1 1 2.5 0 3.4L13 21"/><path d="M22 21H7"/><path d="m5 11 9 9"/></svg>';
    clearButton.setAttribute('aria-label', 'Clear messages');
    clearButton.title = 'Clear messages';
    clearButton.style.cssText = 'padding: 8px 12px; border: 1px solid #d1d5db; border-radius: 6px; background: white; cursor: pointer; font-size: 14px; flex-shrink: 0; display: flex; align-items: center; justify-content: center; color: #111827;';
    clearButton.addEventListener('click', () => {
      if (confirm('Clear all messages?')) {
        this.messages = [];
        this.updateMessages();
        this.saveHistory();
      }
    });
    
    // Input wrapper
    const inputWrapper = document.createElement('div');
    inputWrapper.style.cssText = 'flex: 1; position: relative;';
    
    this.inputField = document.createElement('textarea');
    this.inputField.className = 'lightrag-widget-input';
    this.inputField.id = 'chatbot-input';
    this.inputField.setAttribute('placeholder', this.config.placeholder || 'Ask me anything about Toastmasters...');
    this.inputField.setAttribute('rows', '1');
    this.inputField.setAttribute('autocomplete', 'on');
    this.inputField.style.cssText = 'width: 100%; min-height: 40px; max-height: 120px; overflow-y: auto; resize: none; height: auto;';
    this.inputField.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        this.sendMessage();
      }
    });
    this.inputField.addEventListener('input', () => {
      this.inputField.style.height = 'auto';
      this.inputField.style.height = Math.min(this.inputField.scrollHeight, 120) + 'px';
    });

    inputWrapper.appendChild(this.inputField);

    this.sendButton = document.createElement('button');
    this.sendButton.type = 'submit';
    this.sendButton.className = 'lightrag-widget-send';
    // Add paper airplane icon and Send text
    this.sendButton.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="margin-right: 6px;"><line x1="22" y1="2" x2="11" y2="13"></line><polygon points="22 2 15 22 11 13 2 9 22 2"></polygon></svg>Send';
    this.sendButton.setAttribute('aria-label', 'Send message');

    inputForm.appendChild(clearButton);
    inputForm.appendChild(inputWrapper);
    inputForm.appendChild(this.sendButton);
    inputArea.appendChild(inputForm);

    this.dialog.appendChild(header);
    this.dialog.appendChild(messagesWrapper);
    this.dialog.appendChild(inputArea);

    overlay.appendChild(this.dialog);
    document.body.appendChild(overlay);

    this.dialog = overlay; // Store overlay as dialog for easier removal
  };

  // Open dialog
  LightRAGWidget.prototype.open = function() {
    if (this.isOpen) return;
    
    if (!this.dialog) {
      this.createDialog();
    }
    
    this.isOpen = true;
    this.dialog.style.display = 'flex';
    this.updateMessages();
    
    // Focus input
    requestAnimationFrame(() => {
      if (this.inputField) {
        this.inputField.focus();
      }
    });
  };

  // Close dialog
  LightRAGWidget.prototype.close = function() {
    if (!this.isOpen) return;
    
    this.isOpen = false;
    if (this.dialog) {
      this.dialog.style.display = 'none';
    }
  };

  // Send message
  LightRAGWidget.prototype.sendMessage = async function() {
    if (this.isLoading || this.sendButton?.disabled) return;
    
    const query = this.inputField.value.trim();
    if (!query) return;

    // Validate config
    if (!this.config.apiUrl) {
      alert('Please configure the API URL: window.LightRAGWidget.config.apiUrl = "http://localhost:9621"');
      return;
    }

    // Create user message
    const userMessage = {
      id: generateUniqueId(),
      role: 'user',
      content: query
    };

    // Create assistant message
    const assistantMessage = {
      id: generateUniqueId(),
      role: 'assistant',
      content: '',
      references: [],
      isStreaming: true  // Track streaming state
    };

    this.messages.push(userMessage, assistantMessage);
    this.updateMessages();
    this.inputField.value = '';
    this.inputField.style.height = 'auto';
    
    this.isLoading = true;
    this.sendButton.disabled = true;
    this.inputField.disabled = true;
    this.sendButton.innerHTML = '<div class="lightrag-widget-loading-container"><span class="lightrag-widget-loading"></span></div>';

    // Get conversation history
    const conversationHistory = this.messages
      .filter(m => m.role !== 'assistant' || m.content)
      .slice(0, -2) // Exclude current messages
      .slice(-(this.config.historyTurns * 2))
      .map(m => ({ role: m.role, content: m.content }));

    try {
      await queryStream(
        this.config,
        query,
        conversationHistory,
        (chunk) => {
          assistantMessage.content += chunk;
          assistantMessage.isStreaming = true;  // Still streaming
          // Keep button disabled while streaming
          if (this.sendButton) {
            this.sendButton.disabled = true;
          }
          if (this.inputField) {
            this.inputField.disabled = true;
          }
          this.updateMessages();
        },
        (references) => {
          // Store references but don't show until streaming completes
          assistantMessage.references = references;
          // Don't update messages here - wait for streaming to complete
        },
        (error) => {
          assistantMessage.content = (assistantMessage.content || '') + '\n\nError: ' + error;
          assistantMessage.isError = true;
          assistantMessage.isStreaming = false;
          this.updateMessages();
        }
      );
      // Streaming completed - now show references
      assistantMessage.isStreaming = false;
      this.updateMessages();
    } catch (error) {
      assistantMessage.content = (assistantMessage.content || '') + '\n\nError: ' + (error.message || String(error));
      assistantMessage.isError = true;
      assistantMessage.isStreaming = false;
      this.updateMessages();
    } finally {
      this.isLoading = false;
      assistantMessage.isStreaming = false;
      if (this.sendButton) {
        this.sendButton.disabled = false;
        this.sendButton.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="margin-right: 6px;"><line x1="22" y1="2" x2="11" y2="13"></line><polygon points="22 2 15 22 11 13 2 9 22 2"></polygon></svg>Send';
      }
      if (this.inputField) {
        this.inputField.disabled = false;
      }
      this.updateMessages();
      this.saveHistory();
    }
  };

  // Fetch guest token if authentication is disabled
  LightRAGWidget.prototype.fetchGuestToken = async function() {
    try {
      const response = await fetch(`${this.config.apiUrl}/auth-status`, {
        method: 'GET',
        headers: {
          'Accept': 'application/json'
        }
      });
      
      if (response.ok) {
        const status = await response.json();
        // If auth is not configured, we get a guest token
        if (!status.auth_configured && status.access_token) {
          localStorage.setItem('LIGHTRAG-API-TOKEN', status.access_token);
          this.config.token = status.access_token;
          console.log('Auto-fetched guest token (authentication disabled)');
          return status.access_token;
        }
      }
    } catch (error) {
      console.warn('Could not fetch auth status:', error);
    }
    return null;
  };

  // Initialize widget
  LightRAGWidget.prototype.init = async function(config) {
    // Merge config
    if (config) {
      this.config = { ...this.config, ...config };
    }

    // Auto-load credentials from localStorage if not explicitly provided
    if (!this.config.apiKey) {
      const storedApiKey = getApiKeyFromStorage();
      if (storedApiKey) {
        this.config.apiKey = storedApiKey;
        console.log('Auto-loaded API key from localStorage');
      }
    }
    if (!this.config.token) {
      const storedToken = getTokenFromStorage();
      if (storedToken) {
        this.config.token = storedToken;
        console.log('Auto-loaded token from localStorage');
      } else {
        // No token found - try to fetch guest token if auth is disabled
        await this.fetchGuestToken();
      }
    }

    // Validate required config
    if (!this.config.apiUrl) {
      console.warn('LightRAG Widget: apiUrl not configured. Using default:', defaultConfig.apiUrl);
    }

    // Load history
    this.loadHistory();

    // Create styles
    this.createStyles();

    // Create button
    this.createButton();
    
    // Update logo URLs if button/dialog already exist (in case init is called after creation)
    if (this.buttonLogoImg) {
      this.buttonLogoImg.src = this.getLogoUrl();
    }
    if (this.dialogLogoImg) {
      this.dialogLogoImg.src = this.getLogoUrl();
    }

    console.log('LightRAG Widget initialized. Version:', WIDGET_VERSION);
    if (this.config.apiKey || this.config.token) {
      console.log('  - Authentication: Configured');
    }
    if (this.config.apiUrl) {
      console.log('  - API URL:', this.config.apiUrl);
      console.log('  - Logo URL:', this.getLogoUrl());
    }
  };

  // Destroy widget
  LightRAGWidget.prototype.destroy = function() {
    if (this.streamReader) {
      try {
        this.streamReader.cancel();
      } catch (e) {
        console.warn('Error canceling stream:', e);
      }
    }

    if (this.button) {
      this.button.remove();
      this.button = null;
    }

    if (this.dialog) {
      this.dialog.remove();
      this.dialog = null;
    }

    const styles = document.getElementById('lightrag-widget-styles');
    if (styles) {
      styles.remove();
    }

    this.messages = [];
    this.isOpen = false;
  };

  // Create widget instance
  const widget = new LightRAGWidget();

  // Helper function to set credentials from environment variables (for testing)
  // Usage: window.LightRAGWidget.setCredentialsFromEnv({ apiKey: 'your-key', token: 'your-token' })
  function setCredentialsFromEnv(credentials) {
    if (credentials.apiKey) {
      // Store in Zustand format for compatibility with main UI
      try {
        const settingsStorage = localStorage.getItem('settings-storage');
        let settings = settingsStorage ? JSON.parse(settingsStorage) : { state: {} };
        if (!settings.state) settings.state = {};
        settings.state.apiKey = credentials.apiKey;
        localStorage.setItem('settings-storage', JSON.stringify(settings));
        widget.config.apiKey = credentials.apiKey;
        console.log('API key set from environment');
      } catch (error) {
        console.error('Error setting API key:', error);
        // Fallback: store directly in widget config
        widget.config.apiKey = credentials.apiKey;
      }
    }
    if (credentials.token) {
      localStorage.setItem('LIGHTRAG-API-TOKEN', credentials.token);
      widget.config.token = credentials.token;
      console.log('Token set from environment');
    }
  }

  // Expose to window
  if (typeof window !== 'undefined') {
    window.LightRAGWidget = {
      version: WIDGET_VERSION,
      config: widget.config,
      init: function(config) { widget.init(config); },
      open: function() { widget.open(); },
      close: function() { widget.close(); },
      sendMessage: function(message) {
        if (message) {
          widget.inputField.value = message;
          widget.sendMessage();
        } else {
          widget.sendMessage();
        }
      },
      destroy: function() { widget.destroy(); },
      getConfig: function() { return { ...widget.config }; },
      updateConfig: function(newConfig) {
        widget.config = { ...widget.config, ...newConfig };
        // Recreate styles if color changed
        if (newConfig.primaryColor) {
          const styles = document.getElementById('lightrag-widget-styles');
          if (styles) styles.remove();
          widget.createStyles();
        }
      },
      setCredentialsFromEnv: function(credentials) {
        setCredentialsFromEnv(credentials);
      },
      // Convenience method to set from .env file values (for testing)
      // Example: window.LightRAGWidget.setFromEnvFile({ LIGHTRAG_API_KEY: 'your-key' })
      setFromEnvFile: function(envVars) {
        const credentials = {};
        if (envVars.LIGHTRAG_API_KEY) {
          credentials.apiKey = envVars.LIGHTRAG_API_KEY;
        }
        if (envVars.LIGHTRAG_API_TOKEN || envVars.TOKEN) {
          credentials.token = envVars.LIGHTRAG_API_TOKEN || envVars.TOKEN;
        }
        if (Object.keys(credentials).length > 0) {
          setCredentialsFromEnv(credentials);
        } else {
          console.warn('No valid credentials found in envVars. Expected LIGHTRAG_API_KEY or LIGHTRAG_API_TOKEN/TOKEN');
        }
      }
    };

    // Auto-load credentials from localStorage if available
    const storedApiKey = getApiKeyFromStorage();
    const storedToken = getTokenFromStorage();
    if (storedApiKey || storedToken) {
      widget.config.apiKey = storedApiKey || widget.config.apiKey;
      widget.config.token = storedToken || widget.config.token;
      console.log('LightRAG Widget loaded with credentials from localStorage.');
      if (storedApiKey) console.log('  - API Key: loaded from settings');
      if (storedToken) console.log('  - Token: loaded from localStorage');
    } else {
      console.log('LightRAG Widget loaded. Call window.LightRAGWidget.init({ apiUrl: "http://localhost:9621" }) to start.');
      console.log('To set credentials for testing:');
      console.log('  window.LightRAGWidget.setCredentialsFromEnv({ apiKey: "your-key", token: "your-token" })');
      console.log('  or');
      console.log('  window.LightRAGWidget.setFromEnvFile({ LIGHTRAG_API_KEY: "your-key" })');
    }
  }

})();

