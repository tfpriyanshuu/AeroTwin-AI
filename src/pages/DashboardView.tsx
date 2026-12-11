import React, { useState } from 'react';
import {
  Activity,
  ChevronDown,
  ChevronUp,
  CloudFog,
  Droplets,
  Flame,
  Globe2,
  MapPin,
  Satellite,
  Thermometer,
  Wind,
} from 'lucide-react';
import {
  ActiveLocation,
  AtmosphericAlert,
  DataSourceItem,
  FireBiomassInfluencePoint,
  FireHotspot,
  HourlyForecastPoint,
  LiveAirQualityMeta,
  LocationSearchResult,
  MetricSummary,
  PipelineStageInfo,
  PollutantBreakdown,
  PollutionTimeSeriesPoint,
  PredictionModelDiagnostics,
  RegionTelemetry,
  StationData,
  TimeWindow,
  WeatherTelemetry,
} from '../types';
import { MetricCard } from '../components/MetricCard';
import { PollutionMap } from '../components/PollutionMap';
import { RegionDetailDrawer } from '../components/RegionDetailDrawer';
import { PollutionChart } from '../components/PollutionChart';
import { FireAnalysis } from '../components/FireAnalysis';
import { WeatherPanel } from '../components/WeatherPanel';
import { PredictionCard } from '../components/PredictionCard';
import { Pipeline } from '../components/Pipeline';
import { StationTable } from '../components/StationTable';
import { AlertPanel } from '../components/AlertPanel';
import { DataSources } from '../components/DataSources';
import { HealthInsightsPanel } from '../components/HealthInsightsPanel';
import { POPULAR_LOCATIONS } from '../services/realtimeAqiService';
import { getAqiTheme } from '../utils/aqiUtils';

interface DashboardViewProps {
  metrics: MetricSummary;
  regions: RegionTelemetry[];
  stations: StationData[];
  fireHotspots: FireHotspot[];
  weather: WeatherTelemetry;
  trend7D: PollutionTimeSeriesPoint[];
  trend30D: PollutionTimeSeriesPoint[];
  trendMonthly: PollutionTimeSeriesPoint[];
  hourlyForecast?: HourlyForecastPoint[];
  biomassData: FireBiomassInfluencePoint[];
  predictionDiagnostics: PredictionModelDiagnostics;
  pipelineStages: PipelineStageInfo[];
  alerts: AtmosphericAlert[];
  dataSources: DataSourceItem[];
  timeWindow: TimeWindow;
  setTimeWindow: (w: TimeWindow) => void;
  selectedRegion: RegionTelemetry | null;
  setSelectedRegion: (reg: RegionTelemetry | null) => void;
  currentLocation: ActiveLocation;
  onSelectLocation: (loc: LocationSearchResult) => void;
  onMapClickCoordinates?: (lat: number, lng: number) => void;
  lastUpdatedTime?: string;
  pollutantBreakdown?: PollutantBreakdown;
  liveMeta?: LiveAirQualityMeta;
  onRefreshFeed?: () => void;
  onNavigateToTab?: (tab: string) => void;
}

type PollutantTabKey = 'aqi' | 'pm25' | 'pm10' | 'no2' | 'so2' | 'co' | 'o3' | 'all';

export const DashboardView: React.FC<DashboardViewProps> = ({
  metrics,
  regions,
  stations,
  fireHotspots,
  weather,
  trend7D,
  trend30D,
  trendMonthly,
  hourlyForecast = [],
  biomassData,
  predictionDiagnostics,
  pipelineStages,
  alerts,
  dataSources,
  timeWindow,
  setTimeWindow,
  selectedRegion,
  setSelectedRegion,
  currentLocation,
  onSelectLocation,
  onMapClickCoordinates,
  lastUpdatedTime,
  pollutantBreakdown,
  liveMeta,
  onRefreshFeed,
  onNavigateToTab,
}) => {
  const [selectedStation, setSelectedStation] = useState<StationData | null>(null);
  const [activePollutantTab, setActivePollutantTab] = useState<PollutantTabKey>('aqi');
  const [showTechnicalDetails, setShowTechnicalDetails] = useState<boolean>(false);

  const handleStationClick = (st: StationData) => {
    setSelectedStation(st);
    const matchedRegion = regions.find((r) => r.state === st.state || r.name.includes(st.city));
    if (matchedRegion) {
      setSelectedRegion({
        ...matchedRegion,
        name: st.name,
        aqi: st.aqi,
        aqiCategory: st.aqiCategory,
        no2: st.no2,
      });
    }
  };

  const aqiTheme = getAqiTheme(metrics.surfaceAqi.status);
  const backendAqiValue = liveMeta?.backendSynced ? (liveMeta.cpcbAqi ?? liveMeta.usAqi) : null;

  const pollutantDetails = pollutantBreakdown
    ? [
        { key: 'pm25' as const, label: 'PM2.5', fullName: 'Fine Particulate Matter', item: pollutantBreakdown.pm25 },
        { key: 'pm10' as const, label: 'PM10', fullName: 'Coarse Particulate Matter', item: pollutantBreakdown.pm10 },
        { key: 'no2' as const, label: 'NO₂', fullName: 'Nitrogen Dioxide', item: pollutantBreakdown.no2 },
        { key: 'so2' as const, label: 'SO₂', fullName: 'Sulphur Dioxide', item: pollutantBreakdown.so2 },
        { key: 'co' as const, label: 'CO', fullName: 'Carbon Monoxide', item: pollutantBreakdown.co },
        { key: 'o3' as const, label: 'O₃', fullName: 'Ground-Level Ozone', item: pollutantBreakdown.o3 },
      ]
    : [];

  const activeSinglePollutant = pollutantDetails.find((p) => p.key === activePollutantTab);

  return (
    <div className="space-y-8">
      {/* 1. CLEAN CITY AQI HERO SUMMARY */}
      <section className="bg-white border border-slate-200 rounded-2xl p-6 shadow-subtle space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          {/* Left: City & Clean AQI Readout */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-sky-100 border border-sky-200 flex items-center justify-center text-sky-700">
                <MapPin className="w-5 h-5" />
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight font-sans">
                {currentLocation.name} Air Quality
              </h1>
              {currentLocation.state && (
                <span className="text-xs font-mono bg-slate-100 text-slate-700 border border-slate-200 px-3 py-1 rounded-full">
                  {currentLocation.state}, {currentLocation.country}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-4 pt-1">
              <div className="flex items-baseline space-x-3">
                <span className="text-5xl font-black text-slate-950 font-sans">
                  {backendAqiValue !== null ? backendAqiValue : 'N/A'}
                </span>
                {backendAqiValue !== null ? (
                  <span className={`text-sm font-semibold px-3 py-1 rounded-full border ${aqiTheme.badge}`}>
                    {metrics.surfaceAqi.status}
                  </span>
                ) : (
                  <span className="text-xs font-mono font-semibold px-3 py-1 rounded-full border bg-amber-50 text-amber-900 border-amber-200">
                    Indian AQI requires backend (/api/live)
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2.5 font-mono text-xs">
                <div className="px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200">
                  <span className="text-slate-500">Scale: </span>
                  <strong className="text-slate-900">Indian CPCB AQI (Backend)</strong>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-4 text-xs sm:text-sm text-slate-600 font-mono">
              <span className="inline-flex items-center space-x-1.5">
                <Thermometer className="w-4 h-4 text-amber-600" />
                <span>{weather.temperature}°C</span>
              </span>
              <span className="inline-flex items-center space-x-1.5">
                <Droplets className="w-4 h-4 text-sky-600" />
                <span>{weather.relativeHumidity}% RH</span>
              </span>
              <span className="inline-flex items-center space-x-1.5">
                <Wind className="w-4 h-4 text-teal-600" />
                <span>{weather.windSpeed} m/s</span>
              </span>
              <span className="text-slate-300">|</span>
              <span className="inline-flex items-center space-x-1.5 text-slate-500">
                <Globe2 className="w-4 h-4 text-sky-600" />
                <span>
                  {liveMeta?.dataSource || 'Open-Meteo Model Estimate'} • {liveMeta?.timestamp || lastUpdatedTime}
                </span>
              </span>
            </div>
          </div>

          {/* Right: Quick City Switcher */}
          <div className="flex flex-col items-start lg:items-end space-y-2.5 shrink-0">
            <div className="text-xs font-mono text-slate-500 uppercase tracking-wider">
              Quick City Switcher
            </div>
            <div className="flex flex-wrap gap-2">
              {POPULAR_LOCATIONS.slice(0, 5).map((city) => {
                const isSelected =
                  Math.abs(city.latitude - currentLocation.lat) < 0.05 &&
                  Math.abs(city.longitude - currentLocation.lng) < 0.05;

                return (
                  <button
                    key={city.id}
                    type="button"
                    onClick={() => onSelectLocation(city)}
                    className={`px-3.5 py-1.5 rounded-xl text-sm font-medium transition-all ${
                      isSelected
                        ? 'bg-sky-500 text-white font-semibold shadow-sm'
                        : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                    }`}
                  >
                    {city.name}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Click-to-Inspect Pollutant Selector Strip (keeps default view clean) */}
        <div className="pt-4 border-t border-slate-100 space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setActivePollutantTab('aqi')}
              className={`px-3.5 py-1.5 rounded-full text-xs sm:text-sm font-medium transition-colors border ${
                activePollutantTab === 'aqi'
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
              }`}
            >
              AQI Summary
            </button>
            {pollutantDetails.map((p) => (
              <button
                key={p.key}
                type="button"
                onClick={() => setActivePollutantTab(p.key)}
                className={`px-3.5 py-1.5 rounded-full text-xs sm:text-sm font-medium transition-colors border ${
                  activePollutantTab === p.key
                    ? 'bg-sky-500 text-white border-sky-600'
                    : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
                }`}
              >
                {p.label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setActivePollutantTab(activePollutantTab === 'all' ? 'aqi' : 'all')}
              className={`ml-auto px-3.5 py-1.5 rounded-full text-xs font-mono font-semibold transition-colors border ${
                activePollutantTab === 'all'
                  ? 'bg-sky-100 text-sky-900 border-sky-300'
                  : 'bg-white hover:bg-slate-50 text-slate-600 border-slate-200'
              }`}
            >
              {activePollutantTab === 'all' ? 'Hide All Pollutants' : 'View All Pollutants'}
            </button>
          </div>

          {/* Single Pollutant Detail when clicked */}
          {activeSinglePollutant && (
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="text-xs font-mono text-slate-500 uppercase">
                  {activeSinglePollutant.fullName} ({activeSinglePollutant.label})
                </div>
                <div className="flex items-baseline space-x-2 mt-1">
                  <span className="text-3xl font-extrabold text-slate-900 font-sans">
                    {liveMeta?.fetchError ? 'N/A' : activeSinglePollutant.item.value}
                  </span>
                  <span className="text-sm font-mono text-slate-600">
                    {activeSinglePollutant.item.unit}
                  </span>
                </div>
              </div>
              <div className="text-xs font-mono text-slate-600">
                Reference Limit: <strong>{activeSinglePollutant.item.safeLimit} {activeSinglePollutant.item.unit}</strong>
              </div>
            </div>
          )}

          {/* Expanded All Pollutants Grid (only when "View All Pollutants" clicked) */}
          {activePollutantTab === 'all' && (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 font-mono">
              {pollutantDetails.map((item) => (
                <div key={item.key} className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-xs text-slate-600 font-semibold">{item.label}</div>
                  <div className="mt-1 flex items-baseline space-x-1">
                    <span className="text-2xl font-extrabold text-slate-900 font-sans">
                      {liveMeta?.fetchError ? 'N/A' : item.item.value}
                    </span>
                    <span className="text-xs text-slate-500">{item.item.unit}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Live Feed Error Banner if unreachable */}
      {liveMeta?.fetchError && (
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-950 text-sm font-mono flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <span>{liveMeta.fetchError}</span>
          {onRefreshFeed && (
            <button
              type="button"
              onClick={onRefreshFeed}
              className="px-4 py-1.5 rounded-xl bg-rose-700 hover:bg-rose-800 text-white font-semibold shrink-0 self-start sm:self-auto"
            >
              Retry Live Sync
            </button>
          )}
        </div>
      )}

      {/* 2. HUMAN-FRIENDLY HEALTH ADVICE, CONDITION RISKS & CALENDAR */}
      <HealthInsightsPanel
        cityName={currentLocation.name}
        aqi={metrics.surfaceAqi.value}
        pm25={pollutantBreakdown?.pm25.value ?? 0}
        trend7D={trend7D}
        hourlyForecast={hourlyForecast}
      />

      {/* 3. INTERACTIVE MAP */}
      <section className="relative">
        <PollutionMap
          regions={regions}
          stations={stations}
          fireHotspots={fireHotspots}
          selectedRegion={selectedRegion}
          currentLocation={currentLocation}
          onSelectRegion={(reg) => setSelectedRegion(reg)}
          onSelectStation={handleStationClick}
          onMapClickCoordinates={onMapClickCoordinates}
        />

        <RegionDetailDrawer
          region={selectedRegion}
          onClose={() => setSelectedRegion(null)}
          onViewDetailedAnalysis={() => {
            if (onNavigateToTab) onNavigateToTab('air-quality');
          }}
        />
      </section>

      {/* 4. ON-DEMAND TECHNICAL ANALYTICS & SATELLITE TELEMETRY */}
      <section className="space-y-6">
        <div className="flex items-center justify-between bg-white border border-slate-200 rounded-2xl px-6 py-4 shadow-subtle">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900 font-sans">
              Technical Satellite, Meteorology &amp; Station Analytics
            </h2>
            <p className="text-xs sm:text-sm text-slate-500">
              Expand to inspect Sentinel-5P columns, ERA5 boundary layer metrics, charts, and station tables.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowTechnicalDetails((prev) => !prev)}
            aria-expanded={showTechnicalDetails}
            className="inline-flex items-center space-x-2 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-semibold shrink-0 transition-colors"
          >
            <span>{showTechnicalDetails ? 'Hide Technical View' : 'Show Technical View'}</span>
            {showTechnicalDetails ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
        </div>

        {showTechnicalDetails && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
              <MetricCard
                title="Surface AQI"
                value={metrics.surfaceAqi.value}
                statusBadge={{
                  text: metrics.surfaceAqi.status,
                  variant: metrics.surfaceAqi.value <= 100 ? 'good' : metrics.surfaceAqi.value <= 200 ? 'moderate' : metrics.surfaceAqi.value <= 300 ? 'poor' : 'severe',
                }}
                changePercent={metrics.surfaceAqi.change24h}
                sparklineData={metrics.surfaceAqi.sparkline}
                sparklineColor="#ea580c"
                icon={Activity}
                tooltipText={`Estimated Indian AQI (${liveMeta?.cpcbAqi ?? metrics.surfaceAqi.value}) vs US EPA AQI (${liveMeta?.usAqi ?? '—'}) for ${currentLocation.name}.`}
                scientificContext={`${liveMeta?.dataSource || 'Open-Meteo Model Estimate'}`}
              />
              <MetricCard
                title="Surface NO₂"
                value={metrics.surfaceNo2.value}
                unit={metrics.surfaceNo2.unit}
                statusBadge={{
                  text: metrics.surfaceNo2.value > 40 ? 'Elevated NO₂' : 'Acceptable Level',
                  variant: metrics.surfaceNo2.value > 40 ? 'poor' : 'good',
                }}
                changePercent={metrics.surfaceNo2.change24h}
                sparklineData={metrics.surfaceNo2.sparkline}
                sparklineColor="#0284c7"
                icon={Wind}
                tooltipText="Near-surface nitrogen dioxide concentration estimate."
              />
              <MetricCard
                title="HCHO Column"
                value={metrics.hchoColumn.value}
                unit={metrics.hchoColumn.unit}
                statusBadge={{ text: 'Biomass VOC Tracer', variant: 'moderate' }}
                changePercent={metrics.hchoColumn.change24h}
                sparklineData={metrics.hchoColumn.sparkline}
                sparklineColor="#9333ea"
                icon={Satellite}
                tooltipText="Formaldehyde vertical column proxy."
              />
              <MetricCard
                title="Fire & Particulate"
                value={`${metrics.fireActivity.count.toLocaleString('en-IN')}`}
                unit="est."
                statusBadge={{ text: 'Demo Indicator', variant: 'moderate' }}
                changePercent={metrics.fireActivity.change24h}
                sparklineData={metrics.fireActivity.sparkline}
                sparklineColor="#dc2626"
                icon={Flame}
                tooltipText="Demonstration thermal anomaly indicator."
              />
              <MetricCard
                title="Boundary Layer"
                value={metrics.boundaryLayerHeight.value}
                unit={metrics.boundaryLayerHeight.unit}
                statusBadge={{
                  text: metrics.boundaryLayerHeight.status,
                  variant: metrics.boundaryLayerHeight.value < 800 ? 'inversion' : 'good',
                }}
                changePercent={metrics.boundaryLayerHeight.change24h}
                sparklineData={metrics.boundaryLayerHeight.sparkline}
                sparklineColor="#b45309"
                icon={CloudFog}
                tooltipText="Estimated Planetary Boundary Layer Height."
              />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <PollutionChart
                data7D={trend7D}
                data30D={trend30D}
                dataMonthly={trendMonthly}
                selectedWindow={timeWindow}
                onWindowChange={setTimeWindow}
              />
              <FireAnalysis biomassData={biomassData} />
            </div>

            <WeatherPanel weather={weather} />
            <PredictionCard diagnostics={predictionDiagnostics} />
            <Pipeline stages={pipelineStages} />
            <StationTable
              stations={stations}
              onSelectStation={handleStationClick}
              selectedStationId={selectedStation?.id}
            />
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <AlertPanel alerts={alerts} />
              <DataSources sources={dataSources} />
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
