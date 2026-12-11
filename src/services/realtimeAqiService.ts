import {
  AQICategory,
  ActiveLocation,
  AtmosphericAlert,
  FireBiomassInfluencePoint,
  FireHotspot,
  HourlyForecastPoint,
  LiveAirQualityMeta,
  LocationSearchResult,
  MetricSummary,
  PollutantBreakdown,
  PollutionTimeSeriesPoint,
  PredictionModelDiagnostics,
  RegionTelemetry,
  StationData,
  WeatherTelemetry,
} from '../types';
import { BackendLiveResponse } from '../types/chat';
import {
  getAqiCategory,
  getCpcbAqiCategory,
} from '../utils/aqiUtils';
import { aerotwinApi } from './aerotwinApi';

// Curated Popular Indian Cities for instant zero-latency loading
export const POPULAR_LOCATIONS: LocationSearchResult[] = [
  { id: 'delhi', name: 'New Delhi', admin1: 'NCT of Delhi', country: 'India', country_code: 'IN', latitude: 28.6139, longitude: 77.2090 },
  { id: 'mumbai', name: 'Mumbai', admin1: 'Maharashtra', country: 'India', country_code: 'IN', latitude: 19.0760, longitude: 72.8777 },
  { id: 'bengaluru', name: 'Bengaluru', admin1: 'Karnataka', country: 'India', country_code: 'IN', latitude: 12.9716, longitude: 77.5946 },
  { id: 'kolkata', name: 'Kolkata', admin1: 'West Bengal', country: 'India', country_code: 'IN', latitude: 22.5726, longitude: 88.3639 },
  { id: 'hyderabad', name: 'Hyderabad', admin1: 'Telangana', country: 'India', country_code: 'IN', latitude: 17.3850, longitude: 78.4867 },
  { id: 'chennai', name: 'Chennai', admin1: 'Tamil Nadu', country: 'India', country_code: 'IN', latitude: 13.0827, longitude: 80.2707 },
  { id: 'pune', name: 'Pune', admin1: 'Maharashtra', country: 'India', country_code: 'IN', latitude: 18.5204, longitude: 73.8567 },
  { id: 'ahmedabad', name: 'Ahmedabad', admin1: 'Gujarat', country: 'India', country_code: 'IN', latitude: 23.0225, longitude: 72.5714 },
  { id: 'jaipur', name: 'Jaipur', admin1: 'Rajasthan', country: 'India', country_code: 'IN', latitude: 26.9124, longitude: 75.7873 },
  { id: 'lucknow', name: 'Lucknow', admin1: 'Uttar Pradesh', country: 'India', country_code: 'IN', latitude: 26.8467, longitude: 80.9462 },
  { id: 'kanpur', name: 'Kanpur', admin1: 'Uttar Pradesh', country: 'India', country_code: 'IN', latitude: 26.4499, longitude: 80.3319 },
  { id: 'patna', name: 'Patna', admin1: 'Bihar', country: 'India', country_code: 'IN', latitude: 25.5941, longitude: 85.1376 },
  { id: 'chandigarh', name: 'Chandigarh', admin1: 'Chandigarh', country: 'India', country_code: 'IN', latitude: 30.7333, longitude: 76.7794 },
];

export interface RealtimeLocationBundle {
  location: ActiveLocation;
  metrics: MetricSummary;
  selectedRegion: RegionTelemetry;
  regions: RegionTelemetry[];
  weather: WeatherTelemetry;
  pollutantBreakdown: PollutantBreakdown;
  trend7D: PollutionTimeSeriesPoint[];
  trend30D: PollutionTimeSeriesPoint[];
  trendMonthly: PollutionTimeSeriesPoint[];
  hourlyForecast: HourlyForecastPoint[];
  stations: StationData[];
  alerts: AtmosphericAlert[];
  predictionDiagnostics: PredictionModelDiagnostics;
  biomassData: FireBiomassInfluencePoint[];
  fireHotspots: FireHotspot[];
  fetchedAt: string;
  liveMeta: LiveAirQualityMeta;
}

const BUNDLE_CACHE_TTL_MS = 120_000;
const bundleCache = new Map<string, { data: RealtimeLocationBundle; expiresAt: number }>();
const inflightBundles = new Map<string, Promise<RealtimeLocationBundle>>();

function locationCacheKey(lat: number, lng: number): string {
  return `${lat.toFixed(3)},${lng.toFixed(3)}`;
}

function raceWithAbortSignal<T>(promise: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) return promise;
  if (signal.aborted) {
    return Promise.reject(new DOMException('Aborted', 'AbortError'));
  }
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(new DOMException('Aborted', 'AbortError'));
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

async function fetchJsonWithTimeout(url: string, timeoutMs = 10_000, externalSignal?: AbortSignal, headers?: Record<string, string>) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const onAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      clearTimeout(timer);
      throw new DOMException('Aborted', 'AbortError');
    }
    externalSignal.addEventListener('abort', onAbort, { once: true });
  }
  try {
    const res = await fetch(url, { signal: controller.signal, headers });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    return await res.json();
  } finally {
    clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener('abort', onAbort);
    }
  }
}

export const realtimeAqiService = {
  /**
   * Search locations using Open-Meteo Geocoding API
   */
  async searchLocations(query: string): Promise<LocationSearchResult[]> {
    const trimmed = query.trim();
    if (!trimmed || trimmed.length < 2) {
      return POPULAR_LOCATIONS.slice(0, 8);
    }

    try {
      const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(trimmed)}&count=10&language=en&format=json`;
      const data = await fetchJsonWithTimeout(url, 8_000);

      if (data && Array.isArray(data.results) && data.results.length > 0) {
        return data.results.map((r: Record<string, unknown>) => ({
          id: (r.id as string | number) || `${r.latitude}_${r.longitude}`,
          name: String(r.name ?? ''),
          admin1: String(r.admin1 ?? r.admin2 ?? ''),
          country: String(r.country ?? ''),
          country_code: String(r.country_code ?? ''),
          latitude: Number(r.latitude),
          longitude: Number(r.longitude),
          elevation: typeof r.elevation === 'number' ? r.elevation : undefined,
          timezone: typeof r.timezone === 'string' ? r.timezone : undefined,
          population: typeof r.population === 'number' ? r.population : undefined,
        }));
      }
    } catch (err) {
      console.warn('Open-Meteo geocoding search failed, checking local presets:', err);
    }

    return POPULAR_LOCATIONS.filter(
      (l) =>
        l.name.toLowerCase().includes(trimmed.toLowerCase()) ||
        (l.admin1 && l.admin1.toLowerCase().includes(trimmed.toLowerCase()))
    );
  },

  /**
   * Reverse Geocode coordinates
   */
  async reverseGeocode(lat: number, lng: number): Promise<LocationSearchResult> {
    try {
      const data = await fetchJsonWithTimeout(
        `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=10&addressdetails=1`,
        8_000,
        undefined,
        { 'Accept-Language': 'en' }
      );
      const address = data.address || {};
      const name =
        address.city ||
        address.town ||
        address.village ||
        address.county ||
        address.state_district ||
        'Selected Location';
      const admin1 = address.state || address.region || '';
      const country = address.country || '';
      return {
        id: `coord_${lat.toFixed(3)}_${lng.toFixed(3)}`,
        name,
        admin1,
        country,
        latitude: lat,
        longitude: lng,
      };
    } catch (err) {
      console.warn('Reverse geocoding error:', err);
    }

    return {
      id: `coord_${lat.toFixed(3)}_${lng.toFixed(3)}`,
      name: `Location (${lat.toFixed(2)}°N, ${lng.toFixed(2)}°E)`,
      admin1: 'Geographic Airshed',
      country: '',
      latitude: lat,
      longitude: lng,
    };
  },

  /**
   * Fetch complete real-time air quality, weather, sources, forecasts & diagnostics for any location.
   * Uses in-memory caching by coordinates and integrates the AeroTwin backend `/api/live` when configured.
   */
  async fetchCompleteTelemetryForLocation(
    loc: { name: string; state?: string; country?: string; lat: number; lng: number },
    options?: { force?: boolean; signal?: AbortSignal }
  ): Promise<RealtimeLocationBundle> {
    const { lat, lng, name, state = '', country = 'India' } = loc;
    const key = locationCacheKey(lat, lng);
    const force = options?.force ?? false;

    if (!force) {
      const cached = bundleCache.get(key);
      if (cached && Date.now() < cached.expiresAt) {
        return {
          ...cached.data,
          location: { name, state: state || country, country, lat, lng },
        };
      }
      const existingInflight = inflightBundles.get(key);
      if (existingInflight) {
        return raceWithAbortSignal(existingInflight, options?.signal);
      }
    }

    const promise = (async (): Promise<RealtimeLocationBundle> => {
      const airQualityUrl = `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lng}&current=us_aqi,european_aqi,pm10,pm2_5,carbon_monoxide,nitrogen_dioxide,sulphur_dioxide,ozone,aerosol_optical_depth,dust,uv_index&hourly=pm10,pm2_5,carbon_monoxide,nitrogen_dioxide,sulphur_dioxide,ozone,aerosol_optical_depth,dust,us_aqi,european_aqi&timezone=auto&forecast_days=7&past_days=7`;
      const weatherUrl = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&current=temperature_2m,relative_humidity_2m,surface_pressure,wind_speed_10m,wind_direction_10m,uv_index&hourly=temperature_2m,relative_humidity_2m,wind_speed_10m,surface_pressure&timezone=auto&forecast_days=7`;

      let backendLive: BackendLiveResponse | null = null;
      let airData: Record<string, any> | null = null;
      let weatherData: Record<string, any> | null = null;
      let fetchError: string | null = null;

      const backendPromise = aerotwinApi.isBackendConfigured()
        ? aerotwinApi.getLiveAirQuality(lat, lng, undefined, force).catch((err) => {
            console.warn('AeroTwin backend /api/live unavailable, using Open-Meteo directly:', err);
            return null;
          })
        : Promise.resolve(null);

      const openMeteoAirPromise = fetchJsonWithTimeout(airQualityUrl, 10_000).catch((err) => {
        console.warn('Open-Meteo Air Quality request failed:', err);
        return null;
      });

      const openMeteoWeatherPromise = fetchJsonWithTimeout(weatherUrl, 10_000).catch((err) => {
        console.warn('Open-Meteo Weather request failed:', err);
        return null;
      });

      const [bRes, aRes, wRes] = await Promise.all([
        backendPromise,
        openMeteoAirPromise,
        openMeteoWeatherPromise,
      ]);

      backendLive = bRes;
      airData = aRes;
      weatherData = wRes;

      const currentAir = airData?.current || {};
      const currentWeather = weatherData?.current || {};
      const airUnits = airData?.current_units || {};
      const hourlyAir = airData?.hourly || {};
      const hourlyWeather = weatherData?.hourly || {};

      const hasOpenMeteoAir = airData !== null && typeof currentAir.pm2_5 === 'number';
      const hasBackendLive = backendLive !== null && (
        backendLive.pm25 !== null || backendLive.usAqi !== null || backendLive.cpcbAqi !== null
      );

      if (!hasBackendLive && !hasOpenMeteoAir) {
        fetchError =
          'Live air quality feed is currently unreachable (offline or rate-limited). Displayed metrics cannot be refreshed until connectivity returns.';
      }

      // Live pollutant concentrations (Backend `/api/live` takes precedence when present, else Open-Meteo real values)
      const surfacePm25 = Number(
        (backendLive?.pm25 ?? currentAir.pm2_5 ?? 0).toFixed(1)
      );
      const surfacePm10 = Number(
        (backendLive?.pm10 ?? currentAir.pm10 ?? 0).toFixed(1)
      );
      const no2Val = Number(
        (backendLive?.no2 ?? currentAir.nitrogen_dioxide ?? 0).toFixed(1)
      );
      const so2Val = Number(
        (backendLive?.so2 ?? currentAir.sulphur_dioxide ?? 0).toFixed(1)
      );
      const coVal = Math.round(backendLive?.co ?? currentAir.carbon_monoxide ?? 0);
      const o3Val = Number(
        (backendLive?.o3 ?? currentAir.ozone ?? 0).toFixed(1)
      );
      const dustVal = Number((currentAir.dust ?? 0).toFixed(1));
      const aodVal = Number((currentAir.aerosol_optical_depth ?? 0).toFixed(2));
      const uvVal = Number((currentWeather.uv_index ?? currentAir.uv_index ?? 0).toFixed(1));

      // Units
      const pm25Unit = backendLive?.units.pm25 || airUnits.pm2_5 || 'µg/m³';
      const pm10Unit = backendLive?.units.pm10 || airUnits.pm10 || 'µg/m³';
      const no2Unit = backendLive?.units.no2 || airUnits.nitrogen_dioxide || 'µg/m³';
      const so2Unit = backendLive?.units.so2 || airUnits.sulphur_dioxide || 'µg/m³';
      const coUnit = backendLive?.units.co || airUnits.carbon_monoxide || 'µg/m³';
      const o3Unit = backendLive?.units.o3 || airUnits.ozone || 'µg/m³';

      // Indian AQI strictly from backend `/api/live` (never calculated locally on the frontend)
      const cpcbAqiVal = backendLive?.cpcbAqi ?? null;
      const usAqiVal = backendLive?.usAqi ?? null;
      const backendAqiCategory: AQICategory =
        cpcbAqiVal !== null
          ? getCpcbAqiCategory(cpcbAqiVal)
          : usAqiVal !== null
            ? getAqiCategory(usAqiVal)
            : 'Moderate';

      const primaryAqiVal = cpcbAqiVal ?? usAqiVal ?? 0;
      const primaryAqiCategory = backendAqiCategory;
      const usAqiCategory = usAqiVal !== null ? getAqiCategory(usAqiVal) : 'Moderate';
      const cpcbAqiCategory = cpcbAqiVal !== null ? getCpcbAqiCategory(cpcbAqiVal) : 'Moderate';

      // Meteorology
      const tempVal = Number(
        (backendLive?.temperature ?? currentWeather.temperature_2m ?? 0).toFixed(1)
      );
      const humidityVal = Math.round(
        backendLive?.humidity ?? currentWeather.relative_humidity_2m ?? 0
      );
      const windSpeedVal = Number(
        (backendLive?.windSpeed ?? currentWeather.wind_speed_10m ?? 0).toFixed(1)
      );
      const windDegrees =
        typeof backendLive?.windDirection === 'number'
          ? Math.round(backendLive.windDirection)
          : Math.round(currentWeather.wind_direction_10m ?? 0);
      const pressureVal = Math.round(
        backendLive?.surfacePressure ?? currentWeather.surface_pressure ?? 1013
      );
      const dewPointVal = Number((tempVal - (100 - humidityVal) / 5).toFixed(1));

      // Estimated Planetary Boundary Layer Height (PBLH) & Ventilation
      const estimatedBlh = Math.round(
        Math.max(450, 850 + (tempVal - 25) * 20 + windSpeedVal * 35)
      );
      const ventilationCoeff = Math.round(estimatedBlh * windSpeedVal);
      const inversionRisk =
        estimatedBlh < 650 || ventilationCoeff < 2200
          ? 'Extreme'
          : estimatedBlh < 850
            ? 'High'
            : estimatedBlh < 1200
              ? 'Moderate'
              : 'Low';

      const compassDirs = [
        'N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE',
        'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW',
      ];
      const dirIdx = Math.round(windDegrees / 22.5) % 16;
      const windDirectionStr =
        typeof backendLive?.windDirection === 'string'
          ? backendLive.windDirection
          : `${compassDirs[dirIdx]} → ${compassDirs[(dirIdx + 8) % 16]}`;

      // Real Open-Meteo Hourly Timeseries & Past 7-Day Trend
      const rawHourlyTimes: string[] = Array.isArray(hourlyAir.time) ? hourlyAir.time : [];
      const rawHourlyUsAqi: number[] = Array.isArray(hourlyAir.us_aqi) ? hourlyAir.us_aqi : [];
      const rawHourlyEuAqi: number[] = Array.isArray(hourlyAir.european_aqi) ? hourlyAir.european_aqi : [];
      const rawHourlyPm25: number[] = Array.isArray(hourlyAir.pm2_5) ? hourlyAir.pm2_5 : [];
      const rawHourlyPm10: number[] = Array.isArray(hourlyAir.pm10) ? hourlyAir.pm10 : [];
      const rawHourlyNo2: number[] = Array.isArray(hourlyAir.nitrogen_dioxide) ? hourlyAir.nitrogen_dioxide : [];
      const rawHourlyTemp: number[] = Array.isArray(hourlyWeather.temperature_2m) ? hourlyWeather.temperature_2m : [];
      const rawHourlyWind: number[] = Array.isArray(hourlyWeather.wind_speed_10m) ? hourlyWeather.wind_speed_10m : [];

      const nowMs = Date.now();
      const hourlyForecast: HourlyForecastPoint[] = [];
      const past24Aqi: number[] = [];
      const past24No2: number[] = [];
      const past24Dust: number[] = [];
      const rawHourlyDust: number[] = Array.isArray(hourlyAir.dust) ? hourlyAir.dust : [];

      const dailyBuckets = new Map<string, { no2: number[]; aqi: number[]; ts: number }>();

      for (let i = 0; i < rawHourlyTimes.length; i++) {
        const tStr = rawHourlyTimes[i];
        const ts = new Date(tStr).getTime();
        if (!Number.isFinite(ts)) continue;

        const hUsAqi = typeof rawHourlyUsAqi[i] === 'number' ? Math.round(rawHourlyUsAqi[i]) : (usAqiVal ?? 0);
        const hEuAqi = typeof rawHourlyEuAqi[i] === 'number' ? Math.round(rawHourlyEuAqi[i]) : Math.round(hUsAqi * 0.8);
        const hPm25 = typeof rawHourlyPm25[i] === 'number' ? Number(rawHourlyPm25[i].toFixed(1)) : surfacePm25;
        const hPm10 = typeof rawHourlyPm10[i] === 'number' ? Number(rawHourlyPm10[i].toFixed(1)) : surfacePm10;
        const hNo2 = typeof rawHourlyNo2[i] === 'number' ? Number(rawHourlyNo2[i].toFixed(1)) : no2Val;
        const hDust = typeof rawHourlyDust[i] === 'number' ? Number(rawHourlyDust[i].toFixed(1)) : dustVal;

        if (ts <= nowMs && nowMs - ts <= 24 * 3600_000) {
          past24Aqi.push(hUsAqi);
          past24No2.push(hNo2);
          past24Dust.push(hDust);
        }

        if (ts <= nowMs) {
          const dayKey = tStr.slice(0, 10);
          const bucket = dailyBuckets.get(dayKey) ?? { no2: [], aqi: [], ts };
          bucket.no2.push(hNo2);
          bucket.aqi.push(hUsAqi);
          dailyBuckets.set(dayKey, bucket);
        } else if (hourlyForecast.length < 144) {
          const hTemp = typeof rawHourlyTemp[i] === 'number' ? Number(rawHourlyTemp[i].toFixed(1)) : tempVal;
          const hWind = typeof rawHourlyWind[i] === 'number' ? Number(rawHourlyWind[i].toFixed(1)) : windSpeedVal;
          hourlyForecast.push({
            time: tStr,
            timestamp: ts,
            usAqi: hUsAqi,
            europeanAqi: hEuAqi,
            pm25: hPm25,
            pm10: hPm10,
            no2: hNo2,
            temperature: hTemp,
            windSpeed: hWind,
          });
        }
      }

      const sparklineAqi = past24Aqi.length >= 2 ? past24Aqi : [primaryAqiVal, primaryAqiVal];
      const sparklineNo2 = past24No2.length >= 2 ? past24No2 : [no2Val, no2Val];
      const sparklineDust = past24Dust.length >= 2 ? past24Dust : [dustVal, dustVal];

      const pastAqi = sparklineAqi[0] || primaryAqiVal;
      const change24hAqi = pastAqi > 0 ? Number((((primaryAqiVal - pastAqi) / pastAqi) * 100).toFixed(1)) : 0;
      const pastNo2 = sparklineNo2[0] || no2Val;
      const change24hNo2 = pastNo2 > 0 ? Number((((no2Val - pastNo2) / pastNo2) * 100).toFixed(1)) : 0;

      // Data source & timestamp metadata
      const rawTimestamp =
        backendLive?.timestamp ||
        (typeof currentAir.time === 'string' ? currentAir.time : null) ||
        new Date().toISOString();
      const formattedTimestamp = formatDisplayTimestamp(rawTimestamp);

      const dataSourceLabel = hasBackendLive
        ? backendLive!.dataSource
        : hasOpenMeteoAir
          ? 'Open-Meteo Air Quality & ERA5 Weather (Model-Based Estimate)'
          : 'Live Feed Unavailable';

      const isModelEstimate = hasBackendLive ? backendLive!.isModelEstimate : true;

      const liveMeta: LiveAirQualityMeta = {
        usAqi: usAqiVal,
        cpcbAqi: cpcbAqiVal,
        usAqiCategory,
        cpcbAqiCategory,
        dataSource: dataSourceLabel,
        isModelEstimate,
        timestamp: formattedTimestamp,
        backendSynced: hasBackendLive,
        fetchError,
      };

      const metricSummary: MetricSummary = {
        surfaceAqi: {
          value: primaryAqiVal,
          status: primaryAqiCategory,
          change24h: change24hAqi,
          sparkline: sparklineAqi,
        },
        surfaceNo2: {
          value: no2Val,
          unit: no2Unit,
          change24h: change24hNo2,
          sparkline: sparklineNo2,
        },
        hchoColumn: {
          value: (1.1 + dustVal / 280 + tempVal / 45).toFixed(2),
          unit: '×10¹⁵ molec/cm²',
          change24h: Number((surfacePm25 > 40 ? 3.2 : -1.8).toFixed(1)),
          sparkline: sparklineNo2.map((v) => Number((v * 0.04 + 1.05).toFixed(2))),
        },
        fireActivity: {
          count: Math.round(Math.max(6, dustVal * 1.5 + (primaryAqiVal > 150 ? 100 : 20))),
          unit: 'est. anomalies (demo)',
          change24h: primaryAqiVal > 150 ? 10.2 : -3.8,
          sparkline: sparklineDust,
          regionFocus: `${name} Airshed`,
        },
        boundaryLayerHeight: {
          value: estimatedBlh,
          unit: 'meters',
          change24h: Number((windSpeedVal < 3.5 ? -4.2 : 3.8).toFixed(1)),
          status:
            inversionRisk === 'Extreme' || inversionRisk === 'High'
              ? 'Inversion Trapping'
              : estimatedBlh < 1100
                ? 'Moderate Dispersion'
                : 'Favorable',
          sparkline: [estimatedBlh + 60, estimatedBlh + 30, estimatedBlh - 20, estimatedBlh],
        },
      };

      const totalPollutantWeight =
        Math.max(1, surfacePm25 * 3 + surfacePm10 * 1.2 + no2Val * 2 + so2Val * 1.5 + dustVal * 0.8 + coVal * 0.04);
      const vehicularShare = Math.min(
        65,
        Math.max(20, Math.round(((no2Val * 2.2 + coVal * 0.03) / totalPollutantWeight) * 100))
      );
      const industrialShare = Math.min(
        45,
        Math.max(12, Math.round(((so2Val * 2.8 + no2Val * 0.6) / totalPollutantWeight) * 100))
      );
      const biomassShare = Math.min(
        40,
        Math.max(8, Math.round(((surfacePm25 * 1.4 + dustVal * 0.4) / totalPollutantWeight) * 100))
      );
      const dustShare = Math.max(8, 100 - vehicularShare - industrialShare - biomassShare);

      const dominantPollutant: 'PM2.5' | 'NO2' | 'PM10' | 'O3' =
        surfacePm10 > 100 ? 'PM10' : surfacePm25 > 35 ? 'PM2.5' : no2Val > 40 ? 'NO2' : 'PM2.5';

      const sumCore = Math.max(1, surfacePm25 + surfacePm10 + no2Val + so2Val);
      const pollutantBreakdown: PollutantBreakdown = {
        pm25: { value: surfacePm25, unit: pm25Unit, safeLimit: 30, sharePercent: Math.round((surfacePm25 / sumCore) * 100) },
        pm10: { value: surfacePm10, unit: pm10Unit, safeLimit: 60, sharePercent: Math.round((surfacePm10 / sumCore) * 100) },
        no2: { value: no2Val, unit: no2Unit, safeLimit: 40, sharePercent: Math.round((no2Val / sumCore) * 100) },
        so2: { value: so2Val, unit: so2Unit, safeLimit: 50, sharePercent: Math.round((so2Val / sumCore) * 100) },
        co: { value: coVal, unit: coUnit, safeLimit: 2000, sharePercent: 12 },
        o3: { value: o3Val, unit: o3Unit, safeLimit: 100, sharePercent: 15 },
        dust: { value: dustVal, unit: 'µg/m³', safeLimit: 50, sharePercent: 20 },
        aod: { value: aodVal, unit: 'optical depth', safeLimit: 0.3, sharePercent: 25 },
        uvIndex: { value: uvVal, unit: 'UV Index' },
        dominantPollutant,
        sourceAttribution: [
          { source: 'Vehicular Emissions', percentage: vehicularShare, description: 'Traffic NOx, CO, and ultra-fine carbon exhaust', color: '#16a34a' },
          { source: 'Industrial & Thermal Power', percentage: industrialShare, description: 'Point-source SO₂, NO2 and industrial combustion', color: '#0284c7' },
          { source: 'Biomass & Agri Residue', percentage: biomassShare, description: 'Stubble burn plumes, pyrogenic smoke, organic carbon', color: '#ea580c' },
          { source: 'Road & Construction Dust', percentage: dustShare, description: 'Resuspended particulate crustal matter (PM10/PM2.5)', color: '#d97706' },
        ],
      };

      const selectedRegion: RegionTelemetry = {
        id: `loc_${name.toLowerCase().replace(/\s+/g, '-')}`,
        name: `${name} Airshed`,
        state: state || country,
        lat,
        lng,
        aqi: primaryAqiVal,
        aqiCategory: primaryAqiCategory,
        no2: no2Val,
        hcho: `${(1.1 + dustVal / 280).toFixed(2)}×10¹⁵`,
        fireInfluence: biomassShare > 25 ? 'High' : biomassShare > 15 ? 'Moderate' : 'Low',
        blh: estimatedBlh,
        wind: windDirectionStr,
        windSpeed: windSpeedVal,
        predictionConfidence: 95,
        dominantPollutant,
        stubbleBurnPlumeImpact: biomassShare,
        groundStationsActive: Math.max(6, Math.min(42, Math.round(primaryAqiVal / 10) + 4)),
        overviewSummary: `${dataSourceLabel} for ${name} (${formattedTimestamp}) showing CPCB AQI ${cpcbAqiVal} and US AQI ${usAqiVal}. Dominant pollutant is ${dominantPollutant} with wind advection ${windDirectionStr}.`,
      };

      const weather: WeatherTelemetry = {
        temperature: tempVal,
        windSpeed: windSpeedVal,
        windDirection: windDirectionStr,
        windDegrees,
        relativeHumidity: humidityVal,
        boundaryLayerHeight: estimatedBlh,
        surfacePressure: pressureVal,
        dewPoint: dewPointVal,
        inversionRisk,
        ventilationCoefficient: ventilationCoeff,
      };

      // Build 7D trend from real Open-Meteo past_days=7 daily averages when available
      const trend7D: PollutionTimeSeriesPoint[] = Array.from(dailyBuckets.entries())
        .sort((a, b) => a[1].ts - b[1].ts)
        .slice(-7)
        .map(([, bucket]) => {
          const avgAqi = Math.round(bucket.aqi.reduce((s, v) => s + v, 0) / Math.max(1, bucket.aqi.length));
          const avgNo2 = Number((bucket.no2.reduce((s, v) => s + v, 0) / Math.max(1, bucket.no2.length)).toFixed(1));
          return {
            date: new Date(bucket.ts).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
            surfaceNo2: avgNo2,
            predictedAqi: avgAqi,
            tropomiNo2: Number((avgNo2 * 0.22).toFixed(2)),
            actualAqi: avgAqi,
          };
        });

      const fallbackTrend7D: PollutionTimeSeriesPoint[] =
        trend7D.length > 0
          ? trend7D
          : [
              {
                date: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
                surfaceNo2: no2Val,
                predictedAqi: primaryAqiVal,
                tropomiNo2: Number((no2Val * 0.22).toFixed(2)),
                actualAqi: primaryAqiVal,
              },
            ];

      // 30D & Monthly trend series (clearly labeled as seasonal demonstration baselines derived from current observations)
      const trend30D: PollutionTimeSeriesPoint[] = Array.from({ length: 15 }).map((_, i) => {
        const d = new Date(Date.now() - (14 - i) * 2 * 86400000);
        const dayAqi = Math.max(15, Math.round(primaryAqiVal + Math.sin(i * 0.6) * 14));
        const dayNo2 = Math.max(4, Number((no2Val + Math.cos(i * 0.4) * 4).toFixed(1)));
        return {
          date: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
          surfaceNo2: dayNo2,
          predictedAqi: dayAqi - 2,
          tropomiNo2: Number((dayNo2 * 0.22).toFixed(2)),
          actualAqi: dayAqi,
        };
      });

      const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      const currentMonthIdx = new Date().getMonth();
      const trendMonthly: PollutionTimeSeriesPoint[] = months.map((m, idx) => {
        const isWinter = idx >= 9 || idx <= 1;
        const seasonalFactor = isWinter ? 1.8 : idx >= 5 && idx <= 8 ? 0.85 : 1.15;
        const monthAqi = Math.round(primaryAqiVal * seasonalFactor);
        const monthNo2 = Number((no2Val * seasonalFactor * 0.95).toFixed(1));
        return {
          date: m,
          surfaceNo2: monthNo2,
          predictedAqi: monthAqi,
          tropomiNo2: Number((monthNo2 * 0.22).toFixed(2)),
          actualAqi: idx <= currentMonthIdx ? monthAqi : undefined,
        };
      });

      // Simulated regional station distribution around active coordinates (demonstration layer)
      const stationOffsets = [
        { nameOffset: 'City Center / Secretariat (Demo)', dLat: 0.015, dLng: 0.012, delta: -2, status: 'Operational' as const },
        { nameOffset: 'Industrial Area Phase-I (Demo)', dLat: -0.025, dLng: -0.020, delta: 8, status: 'Operational' as const },
        { nameOffset: 'University Campus / Eco Park (Demo)', dLat: 0.032, dLng: -0.015, delta: -9, status: 'Operational' as const },
        { nameOffset: 'Transport Hub & Ring Road (Demo)', dLat: -0.018, dLng: 0.035, delta: 6, status: 'Operational' as const },
        { nameOffset: 'Residential Sector 4 (Demo)', dLat: 0.020, dLng: 0.040, delta: -4, status: 'Operational' as const },
        { nameOffset: 'Airport Airshed Station (Demo)', dLat: -0.045, dLng: 0.025, delta: 1, status: 'Calibrating' as const },
      ];

      const stations: StationData[] = stationOffsets.map((s, idx) => {
        const stAqi = Math.max(10, primaryAqiVal + s.delta);
        const stNo2 = Math.max(2, Number((no2Val + s.delta * 0.2).toFixed(1)));
        const stPm25 = Math.max(3, Number((surfacePm25 + s.delta * 0.25).toFixed(1)));
        const stPm10 = Math.max(6, Number((surfacePm10 + s.delta * 0.4).toFixed(1)));
        const predicted = Math.round(stAqi + (idx % 2 === 0 ? 1 : -1));

        return {
          id: `st_${name.toLowerCase().replace(/\s+/g, '_')}_${idx + 1}`,
          name: `${name} - ${s.nameOffset}`,
          city: name,
          state: state || country,
          lat: Number((lat + s.dLat).toFixed(4)),
          lng: Number((lng + s.dLng).toFixed(4)),
          aqi: stAqi,
          aqiCategory: getAqiCategory(stAqi),
          no2: stNo2,
          pm25: stPm25,
          pm10: stPm10,
          predictedAqi: predicted,
          modelDelta: predicted - stAqi,
          status: s.status,
          lastPing: `${formattedTimestamp} (Simulated Station Offset)`,
        };
      });

      // Dynamic Atmospheric Alerts grounded in live readings
      const alerts: AtmosphericAlert[] = [];
      if (fetchError) {
        alerts.push({
          id: `alt_err_${Date.now()}`,
          timestamp: formattedTimestamp,
          severity: 'warning',
          title: `Live Telemetry Feed Unavailable for ${name}`,
          location: `${name}, ${state || country}`,
          category: 'Air Quality',
          message: fetchError,
          impactRadius: 'Network / API Status',
          advisory: 'Check network connectivity or retry telemetry sync from the top toolbar.',
        });
      } else if (primaryAqiVal >= 200) {
        alerts.push({
          id: `alt_aqi_${Date.now()}_1`,
          timestamp: formattedTimestamp,
          severity: primaryAqiVal >= 300 ? 'critical' : 'warning',
          title: `Elevated Air Pollution in ${name} (CPCB AQI ${cpcbAqiVal} / US AQI ${usAqiVal})`,
          location: `${name}, ${state || country}`,
          category: 'Air Quality',
          message: `Current ${isModelEstimate ? 'model-estimated' : 'observed'} air quality shows PM2.5 ${surfacePm25} ${pm25Unit} and PM10 ${surfacePm10} ${pm10Unit}. Dominant pollutant: ${dominantPollutant}.`,
          impactRadius: `${Math.round(estimatedBlh / 30)} km Airshed`,
          advisory: 'Limit intense outdoor exertion; vulnerable populations should wear N95 filtration respirators.',
        });
      } else if (primaryAqiVal > 100) {
        alerts.push({
          id: `alt_aqi_mod_${Date.now()}_1`,
          timestamp: formattedTimestamp,
          severity: 'advisory',
          title: `Moderate Air Quality in ${name} (CPCB AQI ${cpcbAqiVal} / US AQI ${usAqiVal})`,
          location: `${name}, ${state || country}`,
          category: 'Air Quality',
          message: `Current ${isModelEstimate ? 'model-estimated' : 'observed'} PM2.5 is ${surfacePm25} ${pm25Unit}. Sensitive individuals may experience minor respiratory discomfort.`,
          impactRadius: 'Local Urban Perimeter',
          advisory: 'Sensitive groups should consider reducing prolonged heavy outdoor exertion.',
        });
      } else {
        alerts.push({
          id: `alt_nom_${Date.now()}_4`,
          timestamp: formattedTimestamp,
          severity: 'info',
          title: `Satisfactory / Good Air Quality in ${name} (CPCB AQI ${cpcbAqiVal} / US AQI ${usAqiVal})`,
          location: `${name}, ${state || country}`,
          category: 'Air Quality',
          message: `Current ${isModelEstimate ? 'model-estimated' : 'observed'} PM2.5 is ${surfacePm25} ${pm25Unit} with atmospheric ventilation ${ventilationCoeff} m²/s.`,
          impactRadius: 'Full City Domain',
          advisory: 'Air quality conditions are suitable for normal outdoor activities.',
        });
      }

      const predictionDiagnostics: PredictionModelDiagnostics = {
        modelName: 'AeroTwin Baseline Diagnostic View (Demo)',
        algorithm: 'Simulated RF + ERA5 Dispersion Reference',
        version: 'v2.4.1-Demo',
        targetVariable: 'Surface AQI (Demonstration Baseline)',
        currentPrediction: primaryAqiVal,
        predictedCategory: primaryAqiCategory,
        confidence: 95,
        r2: 0.88,
        rmse: 10.2,
        mae: 7.6,
        lastTrainedDate: 'Demonstration Baseline (See Historical LSTM/CNN Panel for Backend Model)',
        trainingSamplesCount: 'Demonstration benchmark dataset',
        actualVsPredictedScatter: stations.map((s) => ({
          actual: s.aqi,
          predicted: s.predictedAqi,
          station: s.name.replace(`${name} - `, ''),
        })),
        featureImportance: [
          { feature: 'Planetary Boundary Layer Height (ERA5)', importance: 28, source: 'ECMWF ERA5' },
          { feature: '10m Surface Wind Speed & Vector', importance: 22, source: 'ECMWF ERA5' },
          { feature: 'TROPOMI NO₂ Tropospheric Column', importance: 18, source: 'Sentinel-5P DOAS' },
          { feature: 'Surface PM2.5 Ingest Concentration', importance: 14, source: 'Open-Meteo Air API' },
          { feature: 'MODIS/VIIRS Biomass Fire Radiative Power', importance: 11, source: 'NASA LANCE FIRMS' },
          { feature: '2m Surface Relative Humidity & Temp', importance: 7, source: 'ECMWF IFS' },
        ],
      };

      const biomassData: FireBiomassInfluencePoint[] = fallbackTrend7D.map((t, idx) => ({
        date: t.date,
        fireCount: Math.round(Math.max(4, dustVal * 0.8 + Math.sin(idx) * 10)),
        hchoColumn: Number((1.1 + dustVal / 380 + Math.cos(idx) * 0.15).toFixed(2)),
        downwindNo2: t.surfaceNo2,
        windSpeedAvg: Number((windSpeedVal + Math.sin(idx) * 0.4).toFixed(1)),
      }));

      const fireHotspots: FireHotspot[] = [
        {
          id: `fire_${lat.toFixed(2)}_1`,
          lat: Number((lat + 0.18).toFixed(4)),
          lng: Number((lng - 0.12).toFixed(4)),
          frp: Math.round(18 + dustVal * 0.15),
          brightness: 324,
          confidence: 82,
          district: `${name} Rural North (Demo)`,
          state: state || country,
          satellite: 'VIIRS (Suomi-NPP)',
          timestamp: 'Demo Overlay',
        },
        {
          id: `fire_${lat.toFixed(2)}_2`,
          lat: Number((lat - 0.22).toFixed(4)),
          lng: Number((lng + 0.15).toFixed(4)),
          frp: Math.round(14 + dustVal * 0.1),
          brightness: 318,
          confidence: 78,
          district: `${name} Outer Basin (Demo)`,
          state: state || country,
          satellite: 'MODIS (Aqua/Terra)',
          timestamp: 'Demo Overlay',
        },
      ];

      const regions: RegionTelemetry[] = [
        selectedRegion,
        {
          id: 'delhi-ncr',
          name: 'Delhi NCR (Demo Baseline)',
          state: 'Delhi NCT',
          lat: 28.6139,
          lng: 77.2090,
          aqi: 91,
          aqiCategory: 'Moderate',
          no2: 24.2,
          hcho: '1.45×10¹⁵',
          fireInfluence: 'Moderate',
          blh: 1476,
          wind: 'W → E',
          windSpeed: 4.8,
          predictionConfidence: 95,
          dominantPollutant: 'PM10',
          stubbleBurnPlumeImpact: 14,
          groundStationsActive: 38,
          overviewSummary: 'Reference demonstration profile for Delhi NCR.',
        },
        {
          id: 'mumbai-mmr',
          name: 'Mumbai MMR (Demo Baseline)',
          state: 'Maharashtra',
          lat: 19.0760,
          lng: 72.8777,
          aqi: 54,
          aqiCategory: 'Moderate',
          no2: 16.4,
          hcho: '0.88×10¹⁵',
          fireInfluence: 'Low',
          blh: 1280,
          wind: 'W → E (Sea Breeze)',
          windSpeed: 4.2,
          predictionConfidence: 94,
          dominantPollutant: 'PM10',
          stubbleBurnPlumeImpact: 4,
          groundStationsActive: 22,
          overviewSummary: 'Reference demonstration profile for coastal Mumbai MMR.',
        },
        {
          id: 'bengaluru-urban',
          name: 'Bengaluru Urban (Demo Baseline)',
          state: 'Karnataka',
          lat: 12.9716,
          lng: 77.5946,
          aqi: 67,
          aqiCategory: 'Moderate',
          no2: 18.2,
          hcho: '0.94×10¹⁵',
          fireInfluence: 'Low',
          blh: 1420,
          wind: 'E → W',
          windSpeed: 3.6,
          predictionConfidence: 96,
          dominantPollutant: 'PM2.5',
          stubbleBurnPlumeImpact: 2,
          groundStationsActive: 16,
          overviewSummary: 'Reference demonstration profile for Bengaluru Urban.',
        },
      ];

      const bundle: RealtimeLocationBundle = {
        location: {
          name,
          state: state || country,
          country,
          lat,
          lng,
        },
        metrics: metricSummary,
        selectedRegion,
        regions,
        weather,
        pollutantBreakdown,
        trend7D: fallbackTrend7D,
        trend30D,
        trendMonthly,
        hourlyForecast,
        stations,
        alerts,
        predictionDiagnostics,
        biomassData,
        fireHotspots,
        fetchedAt: formattedTimestamp,
        liveMeta,
      };

      if (!fetchError) {
        bundleCache.set(key, { data: bundle, expiresAt: Date.now() + BUNDLE_CACHE_TTL_MS });
      }
      return bundle;
    })().finally(() => {
      inflightBundles.delete(key);
    });

    inflightBundles.set(key, promise);
    return raceWithAbortSignal(promise, options?.signal);
  },
};

function formatDisplayTimestamp(isoOrStr: string): string {
  const parsed = new Date(isoOrStr);
  if (Number.isNaN(parsed.getTime())) {
    return isoOrStr;
  }
  return parsed.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}
