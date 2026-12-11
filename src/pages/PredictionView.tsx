import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  Clock,
  Cpu,
  History,
  Info,
  Layers,
  Loader2,
  MapPin,
  RefreshCw,
  Sliders,
  WifiOff,
} from 'lucide-react';
import {
  ActiveLocation,
  HourlyForecastPoint,
  PipelineStageInfo,
  PredictionModelDiagnostics,
} from '../types';
import { HistoricalForecastResponse } from '../types/chat';
import { AeroTwinApiError, aerotwinApi } from '../services/aerotwinApi';
import { predictionService } from '../services/predictionService';
import { PredictionCard } from '../components/PredictionCard';
import { Pipeline } from '../components/Pipeline';
import { getAqiCategory, getAqiTheme } from '../utils/aqiUtils';

interface PredictionViewProps {
  diagnostics: PredictionModelDiagnostics;
  pipelineStages: PipelineStageInfo[];
  hourlyForecast?: HourlyForecastPoint[];
  currentLocation?: ActiveLocation;
  liveAqi?: number;
}

type ForecastLoadState = 'unconfigured' | 'loading' | 'ready' | 'error';

export const PredictionView: React.FC<PredictionViewProps> = ({
  diagnostics,
  pipelineStages,
  hourlyForecast = [],
  currentLocation = { name: 'Delhi', state: 'Delhi NCT', country: 'India', lat: 28.6139, lng: 77.209 },
  liveAqi = 0,
}) => {
  const [historicalForecast, setHistoricalForecast] = useState<HistoricalForecastResponse | null>(null);
  const [forecastState, setForecastState] = useState<ForecastLoadState>(() =>
    aerotwinApi.isBackendConfigured() ? 'loading' : 'unconfigured'
  );
  const [forecastError, setForecastError] = useState<string | null>(null);

  // Interactive What-If Scenario Simulation (mathematical sensitivity demonstration)
  const [simFireReduction, setSimFireReduction] = useState<number>(30);
  const [simWindSpeed, setSimWindSpeed] = useState<number>(4.2);
  const [simBLH, setSimBLH] = useState<number>(850);

  const loadHistoricalForecast = useCallback(
    async (lat: number, lon: number, signal?: AbortSignal, force = false) => {
      if (!aerotwinApi.isBackendConfigured()) {
        setForecastState('unconfigured');
        setHistoricalForecast(null);
        setForecastError(null);
        return;
      }

      setForecastState('loading');
      setForecastError(null);
      try {
        const data = await predictionService.getHistoricalForecast(lat, lon, signal, force);
        setHistoricalForecast(data);
        setForecastState('ready');
      } catch (err) {
        if (err instanceof AeroTwinApiError && err.code === 'ABORTED') {
          return;
        }
        const message =
          err instanceof Error
            ? err.message
            : 'Unable to fetch historical LSTM/CNN forecast from backend.';
        setForecastError(message);
        setHistoricalForecast(null);
        setForecastState('error');
      }
    },
    []
  );

  useEffect(() => {
    const controller = new AbortController();
    loadHistoricalForecast(currentLocation.lat, currentLocation.lng, controller.signal, false);
    return () => controller.abort();
  }, [currentLocation.lat, currentLocation.lng, loadHistoricalForecast]);

  // Dynamic baseline AQI from active location telemetry for mathematical sensitivity demo
  const baselineAQI = liveAqi || diagnostics.currentPrediction || 100;
  const fireBonus = (simFireReduction / 100) * (baselineAQI * 0.2);
  const windBonus = ((simWindSpeed - 3.4) / 3.4) * 25;
  const blhBonus = ((simBLH - 800) / 800) * 30;
  const simulatedAQI = Math.max(20, Math.round(baselineAQI - fireBonus - windBonus - blhBonus));

  // Extract Open-Meteo model-based hourly points at 24h intervals (not AeroTwin ML predictions)
  const dailyOpenMeteoEstimates = [];
  if (hourlyForecast.length > 0) {
    const step = 24;
    for (let i = 0; i < Math.min(6, Math.floor(hourlyForecast.length / step)); i++) {
      const point = hourlyForecast[i * step];
      const d = new Date(point.time);
      dailyOpenMeteoEstimates.push({
        day: d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }),
        usAqi: point.usAqi,
        pm25: point.pm25,
        no2: point.no2,
        temp: point.temperature,
        wind: point.windSpeed,
      });
    }
  }

  const formatPm25 = (val: number | null | undefined, unit: string) => {
    if (val === null || val === undefined || !Number.isFinite(val)) {
      return 'Not reported';
    }
    return `${val.toFixed(1)} ${unit}`;
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white border border-[#dce3d8] rounded-xl p-5 shadow-subtle flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2">
            <div className="w-8 h-8 rounded-lg bg-emerald-100 border border-emerald-300 flex items-center justify-center text-emerald-800">
              <Cpu className="w-4 h-4" />
            </div>
            <h1 className="text-xl font-bold text-graphite-950 font-sans">
              AI Prediction Studio ({currentLocation.name})
            </h1>
          </div>
          <p className="text-xs sm:text-sm text-graphite-600 mt-1 max-w-3xl">
            Historical LSTM &amp; CNN PM2.5 demonstration outputs from the AeroTwin TensorFlow backend for{' '}
            <strong className="text-graphite-900">{currentLocation.name}</strong> ({currentLocation.lat.toFixed(4)}°N,{' '}
            {currentLocation.lng.toFixed(4)}°E), paired with Open-Meteo atmospheric estimates and pipeline diagnostics.
          </p>
        </div>

        <div className="flex items-center space-x-2 font-mono text-xs bg-[#f4f7f2] p-2.5 rounded-lg border border-[#d4decb] shrink-0">
          <MapPin className="w-3.5 h-3.5 text-forest-700" />
          <span className="text-graphite-700">{currentLocation.name}</span>
          <span className="text-graphite-300">|</span>
          <span
            className={`font-semibold ${
              forecastState === 'ready'
                ? 'text-emerald-700'
                : forecastState === 'loading'
                  ? 'text-amber-700'
                  : 'text-rose-700'
            }`}
          >
            {forecastState === 'ready'
              ? 'Backend Connected'
              : forecastState === 'loading'
                ? 'Connecting...'
                : forecastState === 'unconfigured'
                  ? 'Backend Not Configured'
                  : 'Backend Unavailable'}
          </span>
        </div>
      </div>

      {/* HISTORICAL MODEL FORECAST DEMONSTRATION (LSTM & CNN Backend Endpoint) */}
      <section className="bg-white border border-[#dce3d8] rounded-xl p-5 shadow-subtle space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#edf1e8]">
          <div className="flex items-center space-x-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#141d18] text-emerald-400 border border-[#273a2e] flex items-center justify-center shrink-0">
              <History className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-bold text-base text-graphite-950 font-sans">
                TensorFlow LSTM &amp; CNN Historical Forecast Demonstration
              </h2>
              <p className="text-xs text-graphite-500">
                Connected to <code className="font-mono text-[11px] bg-[#f4f6f1] px-1 rounded">GET /api/forecast/historical</code>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 self-start sm:self-auto">
            <span className="text-[11px] font-mono bg-amber-100 text-amber-950 border border-amber-300 px-2.5 py-0.5 rounded-full font-bold">
              Historical Demonstration Only
            </span>
            <button
              type="button"
              onClick={() => loadHistoricalForecast(currentLocation.lat, currentLocation.lng, undefined, true)}
              disabled={forecastState === 'loading'}
              className="inline-flex items-center space-x-1.5 px-2.5 py-1 rounded-lg bg-[#f4f7f2] hover:bg-[#e8efe4] border border-[#d4decb] text-xs font-mono text-graphite-800 transition-colors disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${forecastState === 'loading' ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {/* Explicit Historical Forecast Scope Disclaimer */}
        <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 flex items-start space-x-2.5 text-xs text-amber-950">
          <Info className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            <strong>Scope Notice:</strong> This endpoint provides <strong>historical forecast demonstrations</strong> (model evaluation on historical input windows), <strong>not current or tomorrow&apos;s live forecasts</strong>. Confidence percentages, accuracy metrics, and spatial heatmaps are intentionally omitted unless directly returned by the backend.
          </p>
        </div>

        {/* Unconfigured State */}
        {forecastState === 'unconfigured' && (
          <div className="p-5 rounded-xl bg-[#f8faf7] border border-dashed border-[#c7d4be] text-center space-y-2">
            <div className="w-10 h-10 rounded-xl bg-amber-100 border border-amber-300 text-amber-800 flex items-center justify-center mx-auto">
              <WifiOff className="w-5 h-5" />
            </div>
            <h3 className="text-sm font-bold text-graphite-900">
              AI Backend Not Connected (`VITE_API_BASE_URL` unset)
            </h3>
            <p className="text-xs text-graphite-600 max-w-xl mx-auto leading-relaxed">
              Configure <code className="font-mono bg-white px-1.5 py-0.5 rounded border border-[#dce3d8]">VITE_API_BASE_URL</code> in your environment variables to load real TensorFlow LSTM temporal and CNN spatial PM2.5 predictions for{' '}
              <strong>{currentLocation.name}</strong>. No fabricated model outputs are displayed while disconnected.
            </p>
          </div>
        )}

        {/* Loading State */}
        {forecastState === 'loading' && (
          <div className="p-6 rounded-xl bg-[#f8faf7] border border-[#e2e8dc] flex items-center justify-center space-x-3 text-xs font-mono text-graphite-600">
            <Loader2 className="w-4 h-4 animate-spin text-forest-700" />
            <span>
              Running historical LSTM &amp; CNN inference for {currentLocation.name} ({currentLocation.lat.toFixed(2)}°N, {currentLocation.lng.toFixed(2)}°E)...
            </span>
          </div>
        )}

        {/* Error / Offline State */}
        {forecastState === 'error' && (
          <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start space-x-2.5 text-xs text-rose-950">
              <AlertTriangle className="w-4 h-4 text-rose-700 shrink-0 mt-0.5" />
              <div>
                <div className="font-bold">Historical Forecast Unavailable</div>
                <p className="text-rose-800 mt-0.5">{forecastError}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => loadHistoricalForecast(currentLocation.lat, currentLocation.lng, undefined, true)}
              className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-lg bg-rose-700 hover:bg-rose-800 text-white text-xs font-mono font-semibold shrink-0 transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Retry</span>
            </button>
          </div>
        )}

        {/* Ready State: Exact Backend Model Outputs */}
        {forecastState === 'ready' && historicalForecast && (
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 font-mono">
              {/* 1. LSTM Temporal Prediction */}
              <div className="bg-[#f4f7f2] p-4 rounded-xl border border-[#d6e0d0]">
                <div className="flex items-center justify-between text-[11px] text-graphite-600 uppercase">
                  <span>LSTM Temporal Prediction</span>
                  <Cpu className="w-3.5 h-3.5 text-forest-700" />
                </div>
                <div className="mt-2 flex items-baseline space-x-1.5">
                  <span className="text-2xl sm:text-3xl font-black text-graphite-950 font-sans">
                    {historicalForecast.lstmPrediction !== null
                      ? historicalForecast.lstmPrediction.toFixed(1)
                      : 'N/A'}
                  </span>
                  <span className="text-xs text-graphite-600">{historicalForecast.unit}</span>
                </div>
                <div className="mt-1.5 text-[10px] text-graphite-500">
                  Target pollutant: PM2.5 • Sequence Model
                </div>
              </div>

              {/* 2. CNN Spatial Prediction */}
              <div className="bg-[#f4f7f2] p-4 rounded-xl border border-[#d6e0d0]">
                <div className="flex items-center justify-between text-[11px] text-graphite-600 uppercase">
                  <span>CNN Spatial Prediction</span>
                  <Layers className="w-3.5 h-3.5 text-emerald-700" />
                </div>
                <div className="mt-2 flex items-baseline space-x-1.5">
                  <span className="text-2xl sm:text-3xl font-black text-graphite-950 font-sans">
                    {historicalForecast.cnnPrediction !== null
                      ? historicalForecast.cnnPrediction.toFixed(1)
                      : 'N/A'}
                  </span>
                  <span className="text-xs text-graphite-600">{historicalForecast.unit}</span>
                </div>
                <div className="mt-1.5 text-[10px] text-graphite-500">
                  Location: {historicalForecast.locationName || currentLocation.name}
                </div>
              </div>

              {/* 3. Previous-Day PM2.5 Concentration */}
              <div className="bg-[#f8faf7] p-4 rounded-xl border border-[#e2e8dc]">
                <div className="flex items-center justify-between text-[11px] text-graphite-600 uppercase">
                  <span>Previous-Day PM2.5</span>
                  <History className="w-3.5 h-3.5 text-amber-700" />
                </div>
                <div className="mt-2 flex items-baseline space-x-1.5">
                  <span className="text-2xl sm:text-3xl font-black text-graphite-950 font-sans">
                    {historicalForecast.previousDayPm25 !== null
                      ? historicalForecast.previousDayPm25.toFixed(1)
                      : 'N/A'}
                  </span>
                  <span className="text-xs text-graphite-600">{historicalForecast.unit}</span>
                </div>
                <div className="mt-1.5 text-[10px] text-graphite-500">
                  Baseline Concentration ({formatPm25(historicalForecast.previousDayPm25, historicalForecast.unit)})
                </div>
              </div>

              {/* 4. Forecast Date */}
              <div className="bg-[#f8faf7] p-3.5 rounded-xl border border-[#e2e8dc]">
                <div className="flex items-center justify-between text-[11px] text-graphite-600 uppercase">
                  <span>Historical Forecast Date</span>
                  <Calendar className="w-3.5 h-3.5 text-forest-700" />
                </div>
                <div className="mt-1.5 text-base font-bold text-graphite-900 font-sans">
                  {historicalForecast.forecastDate || 'Not reported'}
                </div>
                <div className="text-[10px] text-graphite-500 mt-0.5">
                  Demonstration evaluation date
                </div>
              </div>

              {/* 5. Model Inference Time */}
              <div className="bg-[#f8faf7] p-3.5 rounded-xl border border-[#e2e8dc]">
                <div className="flex items-center justify-between text-[11px] text-graphite-600 uppercase">
                  <span>Model Inference Time</span>
                  <Clock className="w-3.5 h-3.5 text-teal-700" />
                </div>
                <div className="mt-1.5 text-base font-bold text-graphite-900 font-sans">
                  {historicalForecast.inferenceTimeLabel || 'Not reported'}
                </div>
                <div className="text-[10px] text-graphite-500 mt-0.5">
                  Server-side model execution latency
                </div>
              </div>

              {/* 6. Pollutant Units */}
              <div className="bg-[#f8faf7] p-3.5 rounded-xl border border-[#e2e8dc]">
                <div className="flex items-center justify-between text-[11px] text-graphite-600 uppercase">
                  <span>Pollutant Units</span>
                  <Info className="w-3.5 h-3.5 text-graphite-500" />
                </div>
                <div className="mt-1.5 text-base font-bold text-graphite-900 font-sans">
                  {historicalForecast.unit} (PM2.5 Mass Concentration)
                </div>
                <div className="text-[10px] text-graphite-500 mt-0.5">
                  Coordinates: {(historicalForecast.latitude ?? currentLocation.lat).toFixed(4)}°,{' '}
                  {(historicalForecast.longitude ?? currentLocation.lng).toFixed(4)}°
                </div>
              </div>
            </div>

            {historicalForecast.note && (
              <div className="p-2.5 rounded-lg bg-[#f4f7f2] border border-[#dce3d8] text-xs font-mono text-graphite-700">
                <strong>Backend Note:</strong> {historicalForecast.note}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Open-Meteo Model-Based Hourly Estimates (Preserved when available, clearly labeled) */}
      {dailyOpenMeteoEstimates.length > 0 && (
        <div className="bg-white border border-[#dce3d8] rounded-xl p-5 shadow-subtle space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[#edf1e8]">
            <div className="flex items-center space-x-2">
              <Calendar className="w-4 h-4 text-forest-800" />
              <h3 className="font-bold text-base text-graphite-900 font-sans">
                Open-Meteo Model-Based Atmospheric Estimates ({currentLocation.name})
              </h3>
            </div>
            <span className="text-[10px] font-mono bg-[#f4f7f2] text-graphite-700 border border-[#d4decb] px-2.5 py-0.5 rounded-full font-semibold self-start sm:self-auto">
              Open-Meteo CAMS Model Estimate (Not Ground Station)
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 font-mono">
            {dailyOpenMeteoEstimates.map((pred, idx) => {
              const cat = getAqiCategory(pred.usAqi);
              const theme = getAqiTheme(cat);
              return (
                <div
                  key={idx}
                  className="bg-[#f8faf7] p-3.5 rounded-xl border border-[#e2e8dc] flex flex-col justify-between"
                >
                  <div className="text-[11px] font-bold text-graphite-700 font-sans">{pred.day}</div>
                  <div className="my-2">
                    <span className="text-2xl font-black text-graphite-900 font-sans">{pred.usAqi}</span>
                    <span className="text-[10px] block font-mono text-graphite-500">US AQI (Model Est.)</span>
                  </div>
                  <div className="space-y-1 text-[10px] text-graphite-600 border-t border-[#e2e8dc] pt-2">
                    <div className="flex justify-between">
                      <span>PM2.5:</span>
                      <strong>{pred.pm25} µg/m³</strong>
                    </div>
                    <div className="flex justify-between">
                      <span>Temp / Wind:</span>
                      <strong>
                        {pred.temp}°C, {pred.wind}m/s
                      </strong>
                    </div>
                    <div className="mt-1">
                      <span
                        className={`inline-block w-full text-center py-0.5 rounded text-[9px] font-bold border ${theme.badge}`}
                      >
                        {cat}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Demonstration Diagnostics Card (clearly labeled as simulated baseline) */}
      <PredictionCard diagnostics={diagnostics} />

      {/* Interactive Scenario Simulator ("What-If" Analysis) */}
      <div className="bg-white border border-[#dce3d8] rounded-xl p-5 shadow-subtle space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[#edf1e8]">
          <div className="flex items-center space-x-2">
            <Sliders className="w-4 h-4 text-forest-800" />
            <h3 className="font-bold text-base text-graphite-900 font-sans">
              Interactive Policy Sensitivity Simulator (Demo for {currentLocation.name})
            </h3>
          </div>
          <span className="text-[10px] font-mono bg-[#edf4ee] text-forest-800 px-2 py-0.5 rounded border border-[#d0ddca] self-start sm:self-auto">
            Formula Sensitivity Demo • Baseline: {baselineAQI}
          </span>
        </div>

        <p className="text-xs text-graphite-600">
          Explore illustrative sensitivity to biomass curtailment, wind dispersion, and boundary layer mixing for{' '}
          <strong className="text-graphite-900">{currentLocation.name}</strong> (client-side educational simulation, not a neural model forecast):
        </p>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 p-4 bg-[#f8faf7] rounded-xl border border-[#dce4d6] font-mono text-xs">
          <div>
            <div className="flex justify-between mb-1 text-graphite-800">
              <span>Biomass Fire Curtailment:</span>
              <strong className="text-rust-700">-{simFireReduction}%</strong>
            </div>
            <input
              type="range"
              min="0"
              max="100"
              value={simFireReduction}
              onChange={(e) => setSimFireReduction(parseInt(e.target.value, 10))}
              aria-label="Biomass Fire Curtailment percentage"
              className="w-full h-1.5 bg-[#d4decb] rounded-lg appearance-none cursor-pointer accent-forest-700"
            />
            <span className="text-[10px] text-graphite-500 mt-1 block">Simulates stubble burning control policy</span>
          </div>

          <div>
            <div className="flex justify-between mb-1 text-graphite-800">
              <span>10m Surface Wind Speed:</span>
              <strong className="text-teal-700">{simWindSpeed} m/s</strong>
            </div>
            <input
              type="range"
              min="1.0"
              max="10.0"
              step="0.2"
              value={simWindSpeed}
              onChange={(e) => setSimWindSpeed(parseFloat(e.target.value))}
              aria-label="10m Surface Wind Speed in meters per second"
              className="w-full h-1.5 bg-[#d4decb] rounded-lg appearance-none cursor-pointer accent-forest-700"
            />
            <span className="text-[10px] text-graphite-500 mt-1 block">Higher ventilation clears stagnant air</span>
          </div>

          <div>
            <div className="flex justify-between mb-1 text-graphite-800">
              <span>Boundary Layer Height (BLH):</span>
              <strong className="text-amber-700">{simBLH} m</strong>
            </div>
            <input
              type="range"
              min="400"
              max="1800"
              step="25"
              value={simBLH}
              onChange={(e) => setSimBLH(parseInt(e.target.value, 10))}
              aria-label="Boundary Layer Height in meters"
              className="w-full h-1.5 bg-[#d4decb] rounded-lg appearance-none cursor-pointer accent-forest-700"
            />
            <span className="text-[10px] text-graphite-500 mt-1 block">Daytime thermal convection elevation</span>
          </div>
        </div>

        <div className="p-4 bg-[#141d18] text-ivory-100 rounded-xl border border-[#273a2e] flex flex-col sm:flex-row sm:items-center justify-between gap-4 font-mono">
          <div>
            <span className="text-[10px] text-graphite-400 uppercase tracking-wider block">
              Simulated Sensitivity Outcome ({currentLocation.name})
            </span>
            <div className="flex items-baseline space-x-2 mt-1">
              <span className="text-3xl font-extrabold text-emerald-400 font-sans">{simulatedAQI}</span>
              <span className="text-xs text-graphite-300">
                (Baseline: <span className="line-through text-graphite-400">{baselineAQI}</span>, Net Δ:{' '}
                <strong className="text-emerald-400">-{baselineAQI - simulatedAQI} pts</strong>)
              </span>
            </div>
          </div>

          <div className="text-right">
            <span className="text-[10px] text-graphite-400 block">Simulated Category</span>
            <span
              className={`inline-block mt-1 px-2 py-0.5 rounded text-xs font-bold ${
                simulatedAQI <= 50
                  ? 'bg-emerald-950 text-emerald-300 border border-emerald-800'
                  : simulatedAQI <= 100
                    ? 'bg-lime-950 text-lime-300 border border-lime-800'
                    : simulatedAQI <= 200
                      ? 'bg-amber-950 text-amber-300 border border-amber-800'
                      : 'bg-orange-950 text-orange-300 border border-orange-800'
              }`}
            >
              {getAqiCategory(simulatedAQI)}
            </span>
          </div>
        </div>
      </div>

      {/* Model Pipeline Flowchart */}
      <Pipeline stages={pipelineStages} />
    </div>
  );
};
