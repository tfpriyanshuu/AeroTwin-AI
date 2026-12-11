import {
  BackendHealthResponse,
  BackendLiveResponse,
  ChatApiRequest,
  ChatApiResponse,
  ChatErrorType,
  ChatSource,
  HistoricalForecastResponse,
} from '../types/chat';

export const DEFAULT_CHAT_LOCATION = {
  name: 'New Delhi',
  latitude: 28.6139,
  longitude: 77.209,
} as const;

// Frontend always calls same-origin Vercel proxy routes (/health, /api/live, /api/forecast/historical, /api/chat)
// Never call Cloud Run directly or expose Google/Gemini credentials in the browser.
const API_BASE_URL = '';

const HEALTH_CACHE_TTL_MS = 30_000;
const LIVE_CACHE_TTL_MS = 120_000;
const FORECAST_CACHE_TTL_MS = 300_000;

export type ApiErrorCode =
  | 'UNCONFIGURED'
  | 'RATE_LIMIT'
  | 'SERVICE_UNAVAILABLE'
  | 'TIMEOUT'
  | 'ABORTED'
  | 'NETWORK'
  | 'HTTP_ERROR';

export class AeroTwinApiError extends Error {
  readonly code: ApiErrorCode;
  readonly status?: number;
  readonly retryable: boolean;
  readonly retryAfterSeconds?: number;

  constructor(
    message: string,
    code: ApiErrorCode,
    options?: {
      status?: number;
      retryable?: boolean;
      retryAfterSeconds?: number;
    }
  ) {
    super(message);
    this.name = 'AeroTwinApiError';
    this.code = code;
    this.status = options?.status;
    this.retryable = options?.retryable ?? (code !== 'UNCONFIGURED' && code !== 'ABORTED');
    this.retryAfterSeconds = options?.retryAfterSeconds;
  }

  toChatErrorType(): ChatErrorType {
    switch (this.code) {
      case 'UNCONFIGURED':
        return 'unconfigured';
      case 'RATE_LIMIT':
        return 'rate_limit';
      case 'SERVICE_UNAVAILABLE':
        return 'unavailable';
      case 'TIMEOUT':
        return 'timeout';
      case 'ABORTED':
        return 'aborted';
      case 'NETWORK':
        return 'offline';
      default:
        return 'unknown';
    }
  }
}

interface CacheEntry<T> {
  data: T;
  expiresAt: number;
}

const healthCache: { entry: CacheEntry<BackendHealthResponse> | null } = { entry: null };
const liveCache = new Map<string, CacheEntry<BackendLiveResponse>>();
const forecastCache = new Map<string, CacheEntry<HistoricalForecastResponse>>();
const inflightRequests = new Map<string, Promise<unknown>>();
let activeChatPromise: Promise<ChatApiResponse> | null = null;

function coordKey(lat: number, lon: number): string {
  return `${lat.toFixed(3)},${lon.toFixed(3)}`;
}

function raceWithSignal<T>(promise: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) return promise;
  if (signal.aborted) {
    return Promise.reject(new AeroTwinApiError('Request was cancelled.', 'ABORTED', { retryable: false }));
  }
  return new Promise<T>((resolve, reject) => {
    const onAbort = () =>
      reject(new AeroTwinApiError('Request was cancelled.', 'ABORTED', { retryable: false }));
    signal.addEventListener('abort', onAbort, { once: true });
    promise.then(
      (val) => {
        signal.removeEventListener('abort', onAbort);
        resolve(val);
      },
      (err) => {
        signal.removeEventListener('abort', onAbort);
        reject(err);
      }
    );
  });
}

function asRecord(val: unknown): Record<string, unknown> {
  return val && typeof val === 'object' && !Array.isArray(val)
    ? (val as Record<string, unknown>)
    : {};
}

function pickNumber(obj: Record<string, unknown>, keys: string[]): number | null {
  for (const key of keys) {
    const val = obj[key];
    if (typeof val === 'number' && Number.isFinite(val)) {
      return val;
    }
    if (typeof val === 'string' && val.trim() !== '') {
      const parsed = Number(val);
      if (Number.isFinite(parsed)) return parsed;
    }
  }
  return null;
}

function pickString(obj: Record<string, unknown>, keys: string[]): string | null {
  for (const key of keys) {
    const val = obj[key];
    if (typeof val === 'string' && val.trim() !== '') {
      return val.trim();
    }
  }
  return null;
}

function pickBoolean(obj: Record<string, unknown>, keys: string[]): boolean | undefined {
  for (const key of keys) {
    const val = obj[key];
    if (typeof val === 'boolean') return val;
  }
  return undefined;
}

async function fetchWithTimeout<T>(
  path: string,
  init: RequestInit & { timeoutMs?: number } = {}
): Promise<T> {
  const { timeoutMs = 15_000, signal: externalSignal, ...fetchInit } = init;
  const controller = new AbortController();

  let timedOut = false;
  const timeoutId = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      clearTimeout(timeoutId);
      throw new AeroTwinApiError('Request was cancelled.', 'ABORTED', { retryable: false });
    }
    externalSignal.addEventListener('abort', onExternalAbort, { once: true });
  }

  try {
    const response = await fetch(`${API_BASE_URL}${path}`, {
      ...fetchInit,
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        ...(fetchInit.body ? { 'Content-Type': 'application/json' } : {}),
        ...(fetchInit.headers ?? {}),
      },
    });

    const contentType = response.headers.get('content-type') ?? '';
    if (!contentType.includes('application/json')) {
      throw new AeroTwinApiError(
        'Same-origin API proxy is unavailable in this environment (expected JSON response).',
        'SERVICE_UNAVAILABLE',
        { status: response.status, retryable: true }
      );
    }

    if (!response.ok) {
      let detail = '';
      try {
        const errBody = await response.json();
        detail = pickString(asRecord(errBody), ['detail', 'message', 'error']) ?? '';
      } catch {
        // Ignore JSON parse failure on non-JSON error responses
      }

      if (response.status === 401 || response.status === 403) {
        throw new AeroTwinApiError(
          detail || 'Verified user authentication is required to access AeroTwin Assistant.',
          'HTTP_ERROR',
          { status: response.status, retryable: false }
        );
      }

      if (response.status === 429) {
        const retryAfterHeader = response.headers.get('Retry-After');
        const retryAfterSeconds = retryAfterHeader ? Number(retryAfterHeader) : undefined;
        throw new AeroTwinApiError(
          detail || 'Rate limit reached (HTTP 429). Please wait briefly before retrying.',
          'RATE_LIMIT',
          {
            status: 429,
            retryable: true,
            retryAfterSeconds: Number.isFinite(retryAfterSeconds) ? retryAfterSeconds : undefined,
          }
        );
      }

      if (response.status === 503) {
        throw new AeroTwinApiError(
          detail || 'AeroTwin AI service is temporarily unavailable (HTTP 503).',
          'SERVICE_UNAVAILABLE',
          { status: 503, retryable: true }
        );
      }

      throw new AeroTwinApiError(
        detail || `Backend returned HTTP ${response.status}.`,
        'HTTP_ERROR',
        { status: response.status, retryable: response.status >= 500 }
      );
    }

    return (await response.json()) as T;
  } catch (err) {
    if (err instanceof AeroTwinApiError) {
      throw err;
    }

    if (err instanceof DOMException && err.name === 'AbortError') {
      if (timedOut) {
        throw new AeroTwinApiError(
          'Request timed out while waiting for the AeroTwin backend.',
          'TIMEOUT',
          { retryable: true }
        );
      }
      throw new AeroTwinApiError('Request was cancelled.', 'ABORTED', { retryable: false });
    }

    throw new AeroTwinApiError(
      'Unable to reach the AeroTwin AI backend. The server may be offline or unreachable.',
      'NETWORK',
      { retryable: true }
    );
  } finally {
    clearTimeout(timeoutId);
    if (externalSignal) {
      externalSignal.removeEventListener('abort', onExternalAbort);
    }
  }
}

function normalizeHealth(raw: unknown): BackendHealthResponse {
  const obj = asRecord(raw);
  const modelsObj = asRecord(obj.models);
  const status = pickString(obj, ['status', 'state']) ?? 'unknown';

  const normalizedModels: Record<string, boolean | string> = {};
  for (const [k, v] of Object.entries(modelsObj)) {
    if (typeof v === 'boolean' || typeof v === 'string') {
      normalizedModels[k] = v;
    }
  }

  return {
    status,
    models: Object.keys(normalizedModels).length > 0 ? normalizedModels : undefined,
    lstmAvailable:
      pickBoolean(obj, ['lstm_available', 'lstmAvailable']) ??
      pickBoolean(modelsObj, ['lstm', 'lstm_model', 'temporal_lstm']),
    cnnAvailable:
      pickBoolean(obj, ['cnn_available', 'cnnAvailable']) ??
      pickBoolean(modelsObj, ['cnn', 'cnn_model', 'spatial_cnn']),
    ragAvailable:
      pickBoolean(obj, ['rag_available', 'ragAvailable']) ??
      pickBoolean(modelsObj, ['rag', 'faiss', 'vector_store']),
    geminiAvailable:
      pickBoolean(obj, ['gemini_available', 'geminiAvailable']) ??
      pickBoolean(modelsObj, ['gemini', 'llm']),
    message: pickString(obj, ['message', 'detail']) ?? undefined,
    checkedAt: new Date().toISOString(),
    raw: obj,
  };
}

function normalizeLive(raw: unknown): BackendLiveResponse {
  const obj = asRecord(raw);
  const air = asRecord(obj.air_quality ?? obj.pollutants ?? obj.current ?? obj);
  const weather = asRecord(obj.weather ?? obj.meteorology ?? obj);
  const unitsObj = asRecord(obj.units);

  const dataSource =
    pickString(obj, ['data_source', 'source', 'provider']) ??
    pickString(air, ['data_source', 'source']) ??
    'AeroTwin Live Backend (Open-Meteo Model Estimate)';

  const isModelEstimate =
    pickBoolean(obj, ['is_model_estimate', 'model_based']) ??
    /open-meteo|cams|model/i.test(dataSource);

  return {
    usAqi: pickNumber(obj, ['us_aqi', 'usAqi', 'aqi']) ?? pickNumber(air, ['us_aqi', 'usAqi', 'aqi']),
    cpcbAqi:
      pickNumber(obj, ['cpcb_aqi', 'indian_aqi', 'cpcbAqi', 'indianAqi']) ??
      pickNumber(air, ['cpcb_aqi', 'indian_aqi', 'cpcbAqi']),
    aqiCategory: pickString(obj, ['aqi_category', 'category']) ?? pickString(air, ['aqi_category', 'category']),
    pm25: pickNumber(air, ['pm25', 'pm2_5', 'PM2.5']) ?? pickNumber(obj, ['pm25', 'pm2_5']),
    pm10: pickNumber(air, ['pm10', 'PM10']) ?? pickNumber(obj, ['pm10']),
    no2: pickNumber(air, ['no2', 'nitrogen_dioxide', 'NO2']) ?? pickNumber(obj, ['no2', 'nitrogen_dioxide']),
    so2: pickNumber(air, ['so2', 'sulphur_dioxide', 'sulfur_dioxide', 'SO2']) ?? pickNumber(obj, ['so2', 'sulphur_dioxide']),
    co: pickNumber(air, ['co', 'carbon_monoxide', 'CO']) ?? pickNumber(obj, ['co', 'carbon_monoxide']),
    o3: pickNumber(air, ['o3', 'ozone', 'O3']) ?? pickNumber(obj, ['o3', 'ozone']),
    temperature:
      pickNumber(weather, ['temperature', 'temperature_2m', 'temp']) ??
      pickNumber(obj, ['temperature', 'temperature_2m']),
    humidity:
      pickNumber(weather, ['humidity', 'relative_humidity', 'relative_humidity_2m']) ??
      pickNumber(obj, ['humidity', 'relative_humidity']),
    windSpeed:
      pickNumber(weather, ['wind_speed', 'windSpeed', 'wind_speed_10m']) ??
      pickNumber(obj, ['wind_speed', 'windSpeed']),
    windDirection:
      pickNumber(weather, ['wind_direction', 'wind_direction_10m']) ??
      pickString(weather, ['wind_direction', 'windDirection']) ??
      pickString(obj, ['wind_direction']),
    surfacePressure:
      pickNumber(weather, ['surface_pressure', 'pressure']) ??
      pickNumber(obj, ['surface_pressure']),
    units: {
      pm25: pickString(unitsObj, ['pm25', 'pm2_5', 'pollutants']) ?? 'µg/m³',
      pm10: pickString(unitsObj, ['pm10', 'pollutants']) ?? 'µg/m³',
      no2: pickString(unitsObj, ['no2', 'nitrogen_dioxide', 'pollutants']) ?? 'µg/m³',
      so2: pickString(unitsObj, ['so2', 'sulphur_dioxide', 'pollutants']) ?? 'µg/m³',
      co: pickString(unitsObj, ['co', 'carbon_monoxide', 'pollutants']) ?? 'µg/m³',
      o3: pickString(unitsObj, ['o3', 'ozone', 'pollutants']) ?? 'µg/m³',
      temperature: pickString(unitsObj, ['temperature']) ?? '°C',
      windSpeed: pickString(unitsObj, ['wind_speed', 'windSpeed']) ?? 'm/s',
    },
    dataSource,
    isModelEstimate,
    timestamp: pickString(obj, ['timestamp', 'updated_at', 'time', 'fetched_at']),
    raw: obj,
  };
}

function normalizeHistoricalForecast(raw: unknown): HistoricalForecastResponse {
  const obj = asRecord(raw);
  const predictionsObj = asRecord(obj.predictions ?? obj.forecast ?? obj);
  const unitsObj = asRecord(obj.units);

  const rawInferenceMs = pickNumber(obj, ['inference_time_ms', 'inferenceTimeMs']);
  const rawInferenceSec = pickNumber(obj, ['inference_time', 'inferenceTime', 'inference_time_s', 'inference_seconds']);

  let inferenceTimeValue: number | null = null;
  let inferenceTimeUnit: string | null = null;
  let inferenceTimeLabel: string | null = null;

  if (rawInferenceMs !== null) {
    inferenceTimeValue = rawInferenceMs;
    inferenceTimeUnit = 'ms';
    inferenceTimeLabel = `${rawInferenceMs.toFixed(1)} ms`;
  } else if (rawInferenceSec !== null) {
    inferenceTimeValue = rawInferenceSec;
    inferenceTimeUnit = 's';
    inferenceTimeLabel = rawInferenceSec < 1
      ? `${(rawInferenceSec * 1000).toFixed(0)} ms (${rawInferenceSec.toFixed(3)} s)`
      : `${rawInferenceSec.toFixed(2)} s`;
  }

  return {
    lstmPrediction:
      pickNumber(predictionsObj, ['lstm_prediction', 'lstm_pm25', 'lstm', 'lstmPrediction']) ??
      pickNumber(obj, ['lstm_prediction', 'lstm_pm25', 'lstm']),
    cnnPrediction:
      pickNumber(predictionsObj, ['cnn_prediction', 'cnn_pm25', 'cnn', 'cnnPrediction']) ??
      pickNumber(obj, ['cnn_prediction', 'cnn_pm25', 'cnn']),
    previousDayPm25:
      pickNumber(obj, [
        'previous_day_pm25',
        'previous_day_concentration',
        'prev_day_pm25',
        'previous_pm25',
        'previousDayPm25',
      ]) ?? pickNumber(predictionsObj, ['previous_day_pm25', 'previous_day_concentration']),
    forecastDate:
      pickString(obj, ['forecast_date', 'date', 'target_date', 'forecastDate']) ??
      pickString(predictionsObj, ['forecast_date', 'date']),
    inferenceTimeValue,
    inferenceTimeUnit,
    inferenceTimeLabel,
    unit:
      pickString(obj, ['unit', 'pollutant_unit']) ??
      pickString(unitsObj, ['pm25', 'pm2_5', 'pollutant']) ??
      'µg/m³',
    latitude: pickNumber(obj, ['latitude', 'lat']),
    longitude: pickNumber(obj, ['longitude', 'lon', 'lng']),
    locationName: pickString(obj, ['location', 'location_name', 'city']),
    note: pickString(obj, ['note', 'disclaimer', 'description']),
    isHistoricalDemo: true,
    raw: obj,
  };
}

function normalizeChatResponse(raw: unknown): ChatApiResponse {
  const obj = asRecord(raw);
  const rawSources = Array.isArray(obj.sources) ? obj.sources : [];

  const sources: ChatSource[] = rawSources.map((item) => {
    const s = asRecord(item);
    return {
      source: pickString(s, ['source', 'document', 'filename', 'title']) ?? 'Scientific Reference',
      page: pickNumber(s, ['page', 'page_number', 'pageNumber']),
      text: pickString(s, ['text', 'excerpt', 'content', 'chunk']) ?? '',
      score: pickNumber(s, ['score', 'similarity', 'relevance']),
    };
  });

  return {
    answer: pickString(obj, ['answer', 'response', 'message']) ?? '',
    sources,
    current_data: asRecord(obj.current_data),
    response_time: pickNumber(obj, ['response_time', 'responseTime', 'latency']),
  };
}

export const aerotwinApi = {
  isBackendConfigured(): boolean {
    return true;
  },

  getApiBaseUrl(): string {
    return API_BASE_URL;
  },

  clearCache(): void {
    healthCache.entry = null;
    liveCache.clear();
    forecastCache.clear();
  },

  async checkHealth(signal?: AbortSignal, force = false): Promise<BackendHealthResponse> {
    if (!force && healthCache.entry && Date.now() < healthCache.entry.expiresAt) {
      return healthCache.entry.data;
    }

    const dedupeKey = 'health';
    const existing = inflightRequests.get(dedupeKey);
    if (existing && !force) {
      return raceWithSignal(existing as Promise<BackendHealthResponse>, signal);
    }

    const promise = fetchWithTimeout<unknown>('/health', { method: 'GET', timeoutMs: 8_000 })
      .then((raw) => {
        const normalized = normalizeHealth(raw);
        healthCache.entry = { data: normalized, expiresAt: Date.now() + HEALTH_CACHE_TTL_MS };
        return normalized;
      })
      .finally(() => {
        inflightRequests.delete(dedupeKey);
      });

    inflightRequests.set(dedupeKey, promise);
    return raceWithSignal(promise, signal);
  },

  async getLiveAirQuality(
    lat: number,
    lon: number,
    signal?: AbortSignal,
    force = false
  ): Promise<BackendLiveResponse> {
    const key = coordKey(lat, lon);
    const cached = liveCache.get(key);
    if (!force && cached && Date.now() < cached.expiresAt) {
      return cached.data;
    }

    const dedupeKey = `live:${key}`;
    const existing = inflightRequests.get(dedupeKey);
    if (existing && !force) {
      return raceWithSignal(existing as Promise<BackendLiveResponse>, signal);
    }

    const params = new URLSearchParams({
      lat: lat.toFixed(4),
      lon: lon.toFixed(4),
    });

    const promise = fetchWithTimeout<unknown>(`/api/live?${params.toString()}`, {
      method: 'GET',
      timeoutMs: 12_000,
    })
      .then((raw) => {
        const normalized = normalizeLive(raw);
        liveCache.set(key, { data: normalized, expiresAt: Date.now() + LIVE_CACHE_TTL_MS });
        return normalized;
      })
      .finally(() => {
        inflightRequests.delete(dedupeKey);
      });

    inflightRequests.set(dedupeKey, promise);
    return raceWithSignal(promise, signal);
  },

  async getHistoricalForecast(
    lat: number,
    lon: number,
    signal?: AbortSignal,
    force = false
  ): Promise<HistoricalForecastResponse> {
    const key = coordKey(lat, lon);
    const cached = forecastCache.get(key);
    if (!force && cached && Date.now() < cached.expiresAt) {
      return cached.data;
    }

    const dedupeKey = `forecast:${key}`;
    const existing = inflightRequests.get(dedupeKey);
    if (existing && !force) {
      return raceWithSignal(existing as Promise<HistoricalForecastResponse>, signal);
    }

    const params = new URLSearchParams({
      lat: lat.toFixed(4),
      lon: lon.toFixed(4),
    });

    const promise = fetchWithTimeout<unknown>(`/api/forecast/historical?${params.toString()}`, {
      method: 'GET',
      timeoutMs: 15_000,
    })
      .then((raw) => {
        const normalized = normalizeHistoricalForecast(raw);
        forecastCache.set(key, { data: normalized, expiresAt: Date.now() + FORECAST_CACHE_TTL_MS });
        return normalized;
      })
      .finally(() => {
        inflightRequests.delete(dedupeKey);
      });

    inflightRequests.set(dedupeKey, promise);
    return raceWithSignal(promise, signal);
  },

  async sendChatMessage(
    payload: ChatApiRequest,
    signal?: AbortSignal
  ): Promise<ChatApiResponse> {
    if (activeChatPromise) {
      throw new AeroTwinApiError(
        'A question is already being processed. Please wait or cancel the current request.',
        'RATE_LIMIT',
        { retryable: false }
      );
    }

    const promise = fetchWithTimeout<unknown>('/api/chat', {
      method: 'POST',
      body: JSON.stringify({
        question: payload.question,
        latitude: payload.latitude,
        longitude: payload.longitude,
        include_live: payload.include_live,
      }),
      timeoutMs: 35_000,
      signal,
    })
      .then((raw) => normalizeChatResponse(raw))
      .finally(() => {
        activeChatPromise = null;
      });

    activeChatPromise = promise;
    return promise;
  },
};
