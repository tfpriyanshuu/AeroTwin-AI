export interface ChatSource {
  source: string;
  page: number | null;
  text: string;
  score?: number | null;
}

export type ChatErrorType =
  | 'unconfigured'
  | 'offline'
  | 'rate_limit'
  | 'unavailable'
  | 'timeout'
  | 'aborted'
  | 'unknown';

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  sources?: ChatSource[];
  currentData?: Record<string, unknown> | null;
  responseTime?: number | null;
  isError?: boolean;
  errorType?: ChatErrorType;
  failedQuestion?: string;
}

export interface ChatApiRequest {
  question: string;
  latitude: number;
  longitude: number;
  include_live: boolean;
}

export interface ChatApiResponse {
  answer: string;
  sources: ChatSource[];
  current_data: Record<string, unknown>;
  response_time: number | null;
}

export type BackendConnectionStatus =
  | 'unconfigured'
  | 'checking'
  | 'online'
  | 'degraded'
  | 'offline';

export interface BackendHealthResponse {
  status: string;
  models?: Record<string, boolean | string>;
  lstmAvailable?: boolean;
  cnnAvailable?: boolean;
  ragAvailable?: boolean;
  geminiAvailable?: boolean;
  message?: string;
  checkedAt: string;
  raw?: Record<string, unknown>;
}

export interface BackendLiveResponse {
  usAqi: number | null;
  cpcbAqi: number | null;
  aqiCategory: string | null;
  pm25: number | null;
  pm10: number | null;
  no2: number | null;
  so2: number | null;
  co: number | null;
  o3: number | null;
  temperature: number | null;
  humidity: number | null;
  windSpeed: number | null;
  windDirection: number | string | null;
  surfacePressure: number | null;
  units: {
    pm25: string;
    pm10: string;
    no2: string;
    so2: string;
    co: string;
    o3: string;
    temperature: string;
    windSpeed: string;
  };
  dataSource: string;
  isModelEstimate: boolean;
  timestamp: string | null;
  raw?: Record<string, unknown>;
}

export interface HistoricalForecastResponse {
  lstmPrediction: number | null;
  cnnPrediction: number | null;
  previousDayPm25: number | null;
  forecastDate: string | null;
  inferenceTimeValue: number | null;
  inferenceTimeUnit: string | null;
  inferenceTimeLabel: string | null;
  unit: string;
  latitude: number | null;
  longitude: number | null;
  locationName?: string | null;
  note?: string | null;
  isHistoricalDemo: boolean;
  raw?: Record<string, unknown>;
}
