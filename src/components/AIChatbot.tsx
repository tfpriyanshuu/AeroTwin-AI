import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import {
  Bot,
  Loader2,
  MapPin,
  Maximize2,
  Minimize2,
  Minus,
  RefreshCw,
  Send,
  Sparkles,
  Square,
  Trash2,
  WifiOff,
  X,
} from 'lucide-react';
import { ActiveLocation } from '../types';
import {
  BackendConnectionStatus,
  BackendHealthResponse,
  ChatMessage as ChatMessageType,
} from '../types/chat';
import {
  AeroTwinApiError,
  DEFAULT_CHAT_LOCATION,
  aerotwinApi,
} from '../services/aerotwinApi';
import { ChatMessage } from './ChatMessage';

interface AIChatbotProps {
  currentLocation?: ActiveLocation | null;
}

const SESSION_STORAGE_KEY = 'aerotwin_assistant_session_v1';

const SUGGESTED_QUESTIONS: string[] = [
  'What is the current AQI in my city?',
  'Why is air pollution high today?',
  'What are the health effects of PM2.5?',
  'Explain the CNN and LSTM predictions.',
  'How does weather affect air pollution?',
  'What precautions should I take today?',
];

let msgSeq = 0;
function nextMessageId(prefix: string): string {
  msgSeq += 1;
  return `${prefix}_${msgSeq}_${Date.now()}`;
}

function formatTimeNow(): string {
  return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function loadSessionMessages(): ChatMessageType[] {
  try {
    const raw = sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export const AIChatbot: React.FC<AIChatbotProps> = ({ currentLocation }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [isMinimized, setIsMinimized] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [showTooltip, setShowTooltip] = useState(false);
  const [showSuggestionsBar, setShowSuggestionsBar] = useState(false);

  const [messages, setMessages] = useState<ChatMessageType[]>(() => loadSessionMessages());
  const [inputValue, setInputValue] = useState('');
  const [isSending, setIsSending] = useState(false);

  const [backendStatus, setBackendStatus] = useState<BackendConnectionStatus>(() =>
    aerotwinApi.isBackendConfigured() ? 'checking' : 'unconfigured'
  );
  const [healthInfo, setHealthInfo] = useState<BackendHealthResponse | null>(null);

  const titleId = useId();
  const inputId = useId();
  const tooltipId = useId();

  const launcherRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const activeAbortRef = useRef<AbortController | null>(null);
  const lastSubmittedRef = useRef<{ text: string; at: number } | null>(null);

  // Target location for chatbot: active dashboard location or New Delhi fallback
  const targetLocation = currentLocation
    ? {
        name: currentLocation.name,
        latitude: currentLocation.lat,
        longitude: currentLocation.lng,
        isDefault: false,
      }
    : {
        name: DEFAULT_CHAT_LOCATION.name,
        latitude: DEFAULT_CHAT_LOCATION.latitude,
        longitude: DEFAULT_CHAT_LOCATION.longitude,
        isDefault: true,
      };

  // Persist session chat history
  useEffect(() => {
    try {
      sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(messages));
    } catch {
      // Ignore storage quota errors
    }
  }, [messages]);

  // Auto-scroll when messages or loading indicator update
  useEffect(() => {
    if (isOpen && !isMinimized) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isSending, isOpen, isMinimized]);

  // Health check helper
  const refreshBackendHealth = useCallback(async (force = false) => {
    if (!aerotwinApi.isBackendConfigured()) {
      setBackendStatus('unconfigured');
      setHealthInfo(null);
      return;
    }

    setBackendStatus('checking');
    try {
      const health = await aerotwinApi.checkHealth(undefined, force);
      setHealthInfo(health);
      const ok = /ok|healthy|online|up|ready/i.test(health.status);
      setBackendStatus(ok ? 'online' : 'degraded');
    } catch {
      setHealthInfo(null);
      setBackendStatus('offline');
    }
  }, []);

  // Check backend health when panel opens (deferred via async microtask/callback)
  useEffect(() => {
    if (!isOpen || !aerotwinApi.isBackendConfigured()) return;
    const controller = new AbortController();
    aerotwinApi
      .checkHealth(controller.signal, false)
      .then((health) => {
        if (controller.signal.aborted) return;
        setHealthInfo(health);
        const ok = /ok|healthy|online|up|ready/i.test(health.status);
        setBackendStatus(ok ? 'online' : 'degraded');
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        setHealthInfo(null);
        setBackendStatus('offline');
      });
    return () => controller.abort();
  }, [isOpen]);

  // Focus composer when opening / restoring
  useEffect(() => {
    if (isOpen && !isMinimized) {
      const timer = setTimeout(() => {
        inputRef.current?.focus();
      }, 60);
      return () => clearTimeout(timer);
    }
  }, [isOpen, isMinimized]);

  // Abort any active request on unmount
  useEffect(() => {
    return () => {
      activeAbortRef.current?.abort();
    };
  }, []);

  const handleClose = useCallback(() => {
    setIsOpen(false);
    setIsMinimized(false);
    setShowTooltip(false);
    setTimeout(() => {
      launcherRef.current?.focus();
    }, 30);
  }, []);

  const handleMinimize = useCallback(() => {
    setIsMinimized(true);
  }, []);

  const handleRestore = useCallback(() => {
    setIsOpen(true);
    setIsMinimized(false);
  }, []);

  // Keyboard Escape handler for open panel and launcher tooltip
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (showTooltip && !isOpen) {
          setShowTooltip(false);
        } else if (isOpen && !isMinimized) {
          e.preventDefault();
          handleClose();
        }
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [isOpen, isMinimized, showTooltip, handleClose]);

  const handleClearChat = () => {
    if (isSending) {
      activeAbortRef.current?.abort();
      setIsSending(false);
    }
    setMessages([]);
    try {
      sessionStorage.removeItem(SESSION_STORAGE_KEY);
    } catch {
      // ignore
    }
    inputRef.current?.focus();
  };

  const handleCancelRequest = () => {
    activeAbortRef.current?.abort();
    activeAbortRef.current = null;
    setIsSending(false);
  };

  const submitQuestion = async (rawQuestion: string, isRetry = false) => {
    const question = rawQuestion.trim();
    if (!question || isSending) return;

    // Prevent accidental rapid duplicate submissions
    const now = Date.now();
    if (
      !isRetry &&
      lastSubmittedRef.current &&
      lastSubmittedRef.current.text === question &&
      now - lastSubmittedRef.current.at < 1500
    ) {
      return;
    }
    lastSubmittedRef.current = { text: question, at: now };

    setShowSuggestionsBar(false);

    if (!isRetry) {
      const userMsg: ChatMessageType = {
        id: nextMessageId('user'),
        role: 'user',
        content: question,
        timestamp: formatTimeNow(),
      };
      setMessages((prev) => [...prev, userMsg]);
      setInputValue('');
    }

    // If backend URL is not configured, show honest disconnected state without faking an AI response
    if (!aerotwinApi.isBackendConfigured()) {
      setBackendStatus('unconfigured');
      const errMsg: ChatMessageType = {
        id: nextMessageId('err'),
        role: 'assistant',
        content:
          'AeroTwin AI backend is not connected yet (`VITE_API_BASE_URL` is not configured). Configure the backend API URL in your environment variables to query the RAG knowledge base, Gemini reasoning, and live station telemetry.',
        timestamp: formatTimeNow(),
        isError: true,
        errorType: 'unconfigured',
        failedQuestion: question,
      };
      setMessages((prev) => [...prev, errMsg]);
      return;
    }

    setIsSending(true);
    const controller = new AbortController();
    activeAbortRef.current = controller;

    try {
      const res = await aerotwinApi.sendChatMessage(
        {
          question,
          latitude: targetLocation.latitude,
          longitude: targetLocation.longitude,
          include_live: true,
        },
        controller.signal
      );

      setBackendStatus('online');
      const assistantMsg: ChatMessageType = {
        id: nextMessageId('asst'),
        role: 'assistant',
        content: res.answer || 'No explanation was returned by the backend.',
        timestamp: formatTimeNow(),
        sources: res.sources,
        currentData: res.current_data,
        responseTime: res.response_time,
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err) {
      if (err instanceof AeroTwinApiError && err.code === 'ABORTED') {
        const cancelMsg: ChatMessageType = {
          id: nextMessageId('cancel'),
          role: 'assistant',
          content: 'Request cancelled.',
          timestamp: formatTimeNow(),
          isError: true,
          errorType: 'aborted',
          failedQuestion: question,
        };
        setMessages((prev) => [...prev, cancelMsg]);
        return;
      }

      const apiErr =
        err instanceof AeroTwinApiError
          ? err
          : new AeroTwinApiError(
              'An unexpected error occurred while contacting AeroTwin Assistant.',
              'HTTP_ERROR'
            );

      if (apiErr.code === 'NETWORK' || apiErr.code === 'SERVICE_UNAVAILABLE') {
        setBackendStatus('offline');
      }

      const errMsg: ChatMessageType = {
        id: nextMessageId('err'),
        role: 'assistant',
        content: apiErr.message,
        timestamp: formatTimeNow(),
        isError: true,
        errorType: apiErr.toChatErrorType(),
        failedQuestion: question,
      };
      setMessages((prev) => [...prev, errMsg]);
    } finally {
      activeAbortRef.current = null;
      setIsSending(false);
    }
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    submitQuestion(inputValue);
  };

  const handleTextareaKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      submitQuestion(inputValue);
    }
  };

  const statusIndicator = (() => {
    switch (backendStatus) {
      case 'online':
        return { dot: 'bg-emerald-400', label: 'Backend Online', textClass: 'text-emerald-300' };
      case 'checking':
        return { dot: 'bg-amber-400 animate-pulse', label: 'Checking API...', textClass: 'text-amber-300' };
      case 'degraded':
        return { dot: 'bg-amber-400', label: 'Degraded', textClass: 'text-amber-300' };
      case 'unconfigured':
        return { dot: 'bg-amber-400', label: 'API Not Configured', textClass: 'text-amber-300' };
      case 'offline':
      default:
        return { dot: 'bg-rose-500', label: 'Backend Offline', textClass: 'text-rose-300' };
    }
  })();

  return (
    <>
      {/* Floating Launcher Button (shown when panel is closed) */}
      {!isOpen && (
        <div className="fixed bottom-5 right-5 z-50 flex flex-col items-end">
          {/* Tooltip */}
          {showTooltip && (
            <div
              id={tooltipId}
              role="tooltip"
              className="mb-2.5 px-3 py-1.5 rounded-lg bg-[#141d18] text-ivory-50 border border-[#2b3f33] shadow-elevation text-xs font-mono whitespace-nowrap flex items-center space-x-1.5 pointer-events-none"
            >
              <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
              <span>Ask AeroTwin AI</span>
            </div>
          )}

          <button
            ref={launcherRef}
            type="button"
            onClick={() => {
              setIsOpen(true);
              setIsMinimized(false);
              setShowTooltip(false);
            }}
            onMouseEnter={() => setShowTooltip(true)}
            onMouseLeave={() => setShowTooltip(false)}
            onFocus={() => setShowTooltip(true)}
            onBlur={() => setShowTooltip(false)}
            aria-label="Ask AeroTwin AI"
            className="group relative w-14 h-14 rounded-2xl bg-slate-950 hover:bg-slate-900 text-white border border-sky-500/50 shadow-elevation flex items-center justify-center transition-all duration-200 hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500 motion-reduce:transition-none motion-reduce:hover:translate-y-0"
          >
            {/* Subtle ambient ring */}
            <span
              className="absolute inset-0 rounded-2xl border border-sky-400/35 animate-ping motion-reduce:animate-none pointer-events-none"
              style={{ animationDuration: '3.2s' }}
              aria-hidden="true"
            />
            <Bot className="w-6 h-6 text-sky-400 group-hover:scale-110 transition-transform motion-reduce:transition-none" />
            {/* Backend Status Dot */}
            <span
              className={`absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full border-2 border-[#f4f6f1] ${statusIndicator.dot}`}
              aria-hidden="true"
            />
            {messages.length > 0 && (
              <span className="absolute -bottom-1 -left-1 min-w-[18px] h-[18px] px-1 rounded-full bg-forest-700 text-white text-[10px] font-mono font-bold flex items-center justify-center border border-[#141d18]">
                {messages.length}
              </span>
            )}
          </button>
        </div>
      )}

      {/* Minimized Floating Dock Pill */}
      {isOpen && isMinimized && (
        <div
          role="region"
          aria-label="AeroTwin Assistant minimized"
          className="fixed bottom-5 right-5 z-50 flex items-center gap-2 bg-[#141d18] text-ivory-50 border border-[#2b3f33] rounded-xl px-3 py-2 shadow-elevation"
        >
          <button
            type="button"
            onClick={handleRestore}
            className="flex items-center space-x-2 text-left hover:text-emerald-300 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-500 rounded-md px-1"
            aria-label="Restore AeroTwin Assistant"
          >
            <div className="w-7 h-7 rounded-lg bg-forest-900 border border-forest-700 flex items-center justify-center text-emerald-400">
              <Bot className="w-4 h-4" />
            </div>
            <div>
              <div className="text-xs font-bold leading-tight">AeroTwin Assistant</div>
              <div className="text-[10px] font-mono text-graphite-300">
                {messages.length} message{messages.length === 1 ? '' : 's'} • Click to restore
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={handleClose}
            aria-label="Close AeroTwin Assistant"
            className="p-1.5 rounded-lg text-graphite-400 hover:text-ivory-50 hover:bg-[#1e2e24] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Expanded / Standard Chat Panel */}
      {isOpen && !isMinimized && (
        <div
          role="dialog"
          aria-labelledby={titleId}
          aria-modal="false"
          className={`fixed z-50 flex flex-col bg-[#f8faf7] border border-[#273a2e] rounded-2xl shadow-elevation overflow-hidden transition-all duration-200 motion-reduce:transition-none ${
            isExpanded
              ? 'inset-2 sm:inset-auto sm:bottom-5 sm:right-5 sm:w-[min(760px,calc(100vw-2.5rem))] sm:h-[min(86vh,760px)]'
              : 'inset-x-3 bottom-3 h-[min(82dvh,600px)] sm:inset-x-auto sm:bottom-5 sm:right-5 sm:w-[410px] sm:h-[min(78vh,600px)]'
          }`}
        >
          {/* Header */}
          <div className="bg-slate-950 text-white px-4 py-3 border-b border-slate-800 flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center space-x-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-slate-900 border border-sky-500/40 flex items-center justify-center text-sky-400 shrink-0">
                <Bot className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center space-x-2">
                  <h2 id={titleId} className="text-sm font-bold text-white truncate font-sans">
                    AeroTwin Assistant
                  </h2>
                  <span className="inline-flex items-center space-x-1 text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-900 border border-slate-800">
                    <span className={`w-1.5 h-1.5 rounded-full ${statusIndicator.dot}`} aria-hidden="true" />
                    <span className={statusIndicator.textClass}>{statusIndicator.label}</span>
                  </span>
                </div>
                <div className="flex items-center space-x-1 text-[10px] font-mono text-slate-300 truncate mt-0.5">
                  <MapPin className="w-3 h-3 text-sky-400 shrink-0" />
                  <span className="truncate">
                    {targetLocation.name}
                    {targetLocation.isDefault ? ' (Default)' : ''} • {targetLocation.latitude.toFixed(2)}°N, {targetLocation.longitude.toFixed(2)}°E
                  </span>
                </div>
              </div>
            </div>

            {/* Panel Controls: Clear, Expand, Minimize, Close */}
            <div className="flex items-center space-x-1 shrink-0">
              <button
                type="button"
                onClick={handleClearChat}
                disabled={messages.length === 0 && !isSending}
                aria-label="Clear chat history"
                title="Clear chat"
                className="p-1.5 rounded-lg text-graphite-300 hover:text-ivory-50 hover:bg-[#1f2f26] disabled:opacity-40 disabled:pointer-events-none transition-colors"
              >
                <Trash2 className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => setIsExpanded((prev) => !prev)}
                aria-label={isExpanded ? 'Restore default chat size' : 'Expand chat panel'}
                title={isExpanded ? 'Restore size' : 'Expand'}
                className="p-1.5 rounded-lg text-graphite-300 hover:text-ivory-50 hover:bg-[#1f2f26] transition-colors"
              >
                {isExpanded ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
              </button>

              <button
                type="button"
                onClick={handleMinimize}
                aria-label="Minimize chat panel"
                title="Minimize"
                className="p-1.5 rounded-lg text-graphite-300 hover:text-ivory-50 hover:bg-[#1f2f26] transition-colors"
              >
                <Minus className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={handleClose}
                aria-label="Close chat panel"
                title="Close (Esc)"
                className="p-1.5 rounded-lg text-graphite-300 hover:text-ivory-50 hover:bg-[#1f2f26] transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Disconnected / Backend Status Banner */}
          {(backendStatus === 'unconfigured' || backendStatus === 'offline' || backendStatus === 'degraded') && (
            <div className="px-3.5 py-2 bg-amber-50 border-b border-amber-200 text-amber-950 text-[11px] font-mono flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center space-x-2 min-w-0">
                <WifiOff className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                <span className="truncate">
                  {backendStatus === 'unconfigured'
                    ? 'Backend URL not configured (VITE_API_BASE_URL).'
                    : backendStatus === 'offline'
                      ? 'AI backend is offline or unreachable.'
                      : `AI backend status: ${healthInfo?.status ?? 'degraded'}.`}
                </span>
              </div>
              {backendStatus !== 'unconfigured' && (
                <button
                  type="button"
                  onClick={() => refreshBackendHealth(true)}
                  className="inline-flex items-center space-x-1 px-2 py-0.5 rounded bg-amber-100 hover:bg-amber-200 border border-amber-300 text-amber-950 font-semibold shrink-0 transition-colors"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>Retry</span>
                </button>
              )}
            </div>
          )}

          {/* Message Feed */}
          <div
            role="log"
            aria-live="polite"
            aria-label="Conversation with AeroTwin Assistant"
            className="flex-1 overflow-y-auto p-3.5 space-y-3.5 bg-[#f4f6f1]"
          >
            {messages.length === 0 ? (
              <div className="space-y-4 py-2">
                {/* Welcome Card */}
                <div className="bg-white border border-[#dce3d8] rounded-xl p-4 shadow-subtle">
                  <div className="flex items-center space-x-2 text-forest-800 font-bold text-xs uppercase font-mono mb-1.5">
                    <Sparkles className="w-4 h-4 text-emerald-600" />
                    <span>Environmental AI & RAG Science Engine</span>
                  </div>
                  <p className="text-xs text-graphite-700 leading-relaxed">
                    Ask <strong className="text-graphite-950">AeroTwin Assistant</strong> about live air quality in{' '}
                    <strong className="text-graphite-950">{targetLocation.name}</strong>, PM2.5 health impacts, meteorology, or the TensorFlow CNN &amp; LSTM model forecasts. Responses include scientific document citations when available.
                  </p>
                </div>

                {/* Suggested Questions */}
                <div>
                  <div className="text-[10px] font-mono uppercase tracking-wider text-graphite-500 mb-2 px-0.5">
                    Suggested Questions
                  </div>
                  <div className="grid grid-cols-1 gap-1.5">
                    {SUGGESTED_QUESTIONS.map((q) => (
                      <button
                        key={q}
                        type="button"
                        onClick={() => submitQuestion(q)}
                        disabled={isSending}
                        className="text-left px-3 py-2 rounded-xl bg-white hover:bg-[#edf4eb] border border-[#dce3d8] hover:border-forest-600 text-xs text-graphite-800 font-medium transition-all shadow-subtle disabled:opacity-50"
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <>
                {messages.map((msg) => (
                  <ChatMessage
                    key={msg.id}
                    message={msg}
                    onRetry={(q) => submitQuestion(q, true)}
                    isRetrying={isSending}
                  />
                ))}
              </>
            )}

            {/* Animated Loading Indicator */}
            {isSending && (
              <div className="flex items-start gap-2" role="status" aria-label="AeroTwin Assistant is generating a response">
                <div className="w-7 h-7 rounded-lg bg-emerald-100 border border-emerald-300 flex items-center justify-center text-emerald-800 shrink-0 mt-0.5">
                  <Bot className="w-3.5 h-3.5" />
                </div>
                <div className="bg-white border border-[#dce3d8] rounded-2xl rounded-tl-sm px-3.5 py-2.5 shadow-subtle flex items-center space-x-3">
                  <div className="flex items-center space-x-1">
                    <span className="w-2 h-2 rounded-full bg-emerald-600 animate-bounce" style={{ animationDelay: '0ms' }} />
                    <span className="w-2 h-2 rounded-full bg-emerald-600 animate-bounce" style={{ animationDelay: '150ms' }} />
                    <span className="w-2 h-2 rounded-full bg-emerald-600 animate-bounce" style={{ animationDelay: '300ms' }} />
                  </div>
                  <span className="text-[11px] font-mono text-graphite-600">
                    Analyzing telemetry &amp; citations...
                  </span>
                  <button
                    type="button"
                    onClick={handleCancelRequest}
                    aria-label="Cancel current request"
                    className="inline-flex items-center space-x-1 px-2 py-0.5 rounded bg-[#f4f6f1] hover:bg-rose-50 border border-[#dce3d8] hover:border-rose-300 text-[10px] font-mono text-graphite-700 hover:text-rose-800 transition-colors"
                  >
                    <Square className="w-2.5 h-2.5 fill-current" />
                    <span>Stop</span>
                  </button>
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Toggleable Quick Prompts Bar (when conversation has started) */}
          {messages.length > 0 && showSuggestionsBar && (
            <div className="px-3 py-2 bg-[#edf2ee] border-t border-[#d4decb] flex flex-wrap gap-1.5 max-h-32 overflow-y-auto shrink-0">
              {SUGGESTED_QUESTIONS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => submitQuestion(q)}
                  disabled={isSending}
                  className="text-left px-2.5 py-1 rounded-lg bg-white hover:bg-forest-50 border border-[#d4decb] text-[11px] text-graphite-800 transition-colors disabled:opacity-50"
                >
                  {q}
                </button>
              ))}
            </div>
          )}

          {/* Composer Form */}
          <form
            onSubmit={handleFormSubmit}
            className="p-3 bg-white border-t border-[#dce3d8] shrink-0 space-y-2"
          >
            <div className="flex items-center justify-between text-[10px] font-mono text-graphite-500 px-0.5">
              <span>Live context: {targetLocation.name}</span>
              {messages.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowSuggestionsBar((prev) => !prev)}
                  className="text-forest-700 hover:text-forest-900 font-semibold"
                >
                  {showSuggestionsBar ? 'Hide prompts' : 'Suggested prompts'}
                </button>
              )}
            </div>

            <div className="flex items-end gap-2">
              <label htmlFor={inputId} className="sr-only">
                Ask AeroTwin Assistant a question
              </label>
              <textarea
                ref={inputRef}
                id={inputId}
                rows={1}
                maxLength={1000}
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                onKeyDown={handleTextareaKeyDown}
                placeholder="Ask about AQI, PM2.5 health effects, or forecasts..."
                className="flex-1 resize-none rounded-xl bg-[#f4f6f1] border border-[#d4decb] focus:border-forest-700 focus:bg-white px-3 py-2 text-xs text-graphite-900 placeholder:text-graphite-400 focus:outline-none max-h-24 leading-relaxed"
              />
              <button
                type="submit"
                disabled={!inputValue.trim() || isSending}
                aria-label="Send message"
                className="h-9 px-3 rounded-xl bg-[#141d18] hover:bg-forest-900 disabled:bg-graphite-300 text-ivory-50 flex items-center justify-center transition-colors shrink-0 disabled:cursor-not-allowed"
              >
                {isSending ? (
                  <Loader2 className="w-4 h-4 animate-spin text-emerald-400" />
                ) : (
                  <Send className="w-4 h-4 text-emerald-400" />
                )}
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
};
