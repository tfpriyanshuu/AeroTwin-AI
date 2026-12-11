import React from 'react';
import { 
  Wind, 
  ArrowRight, 
} from 'lucide-react';
import {
  ActiveLocation,
  LiveAirQualityMeta,
  MetricSummary,
  PollutantBreakdown,
  RegionTelemetry,
  StationData,
} from '../types';
import { getAqiTheme } from '../utils/aqiUtils';

interface AirQualityViewProps {
  metrics: MetricSummary;
  regions: RegionTelemetry[];
  stations: StationData[];
  onSelectRegion: (r: RegionTelemetry) => void;
  currentLocation?: ActiveLocation;
  pollutantBreakdown?: PollutantBreakdown;
  liveMeta?: LiveAirQualityMeta;
}

export const AirQualityView: React.FC<AirQualityViewProps> = ({
  regions,
  onSelectRegion,
  currentLocation = { name: 'Delhi', state: 'Delhi NCT', country: 'India', lat: 28.65, lng: 77.23 },
  pollutantBreakdown,
  liveMeta,
}) => {
  return (
    <div className="space-y-6">
      
      {/* Header */}
      <div className="bg-white border border-[#dce3d8] rounded-xl p-5 shadow-subtle flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2">
            <div className="w-8 h-8 rounded-lg bg-emerald-100 border border-emerald-300 flex items-center justify-center text-emerald-800">
              <Wind className="w-4 h-4" />
            </div>
            <h1 className="text-xl font-bold text-graphite-950 font-sans">
              Air Quality & Trace Gas Chemistry ({currentLocation.name})
            </h1>
          </div>
          <p className="text-xs sm:text-sm text-graphite-600 mt-1 max-w-3xl">
            Detailed tropospheric column versus ground-level concentration modeling across Indian airsheds and real-time retrieval for <strong className="text-graphite-900">{currentLocation.name}</strong>.
          </p>
        </div>
        <div className="flex flex-col items-start md:items-end gap-1 font-mono text-xs text-graphite-600 bg-[#f4f7f2] p-2.5 rounded-lg border border-[#d4decb]">
          <div className="flex items-center space-x-2">
            <span>{liveMeta?.dataSource || 'Open-Meteo Model-Based Estimate'}</span>
          </div>
          {liveMeta?.timestamp && (
            <span className="text-[10px] text-graphite-500">
              Timestamp: {liveMeta.timestamp} {liveMeta.isModelEstimate ? '• Model Estimate (Not Ground Station)' : ''}
            </span>
          )}
        </div>
      </div>

      {/* US AQI vs Indian CPCB AQI Comparison & Live Pollutant Summary */}
      {liveMeta && (
        <div className="bg-white border border-[#dce3d8] rounded-xl p-5 shadow-subtle space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[#edf1e8]">
            <div>
              <h2 className="text-base font-bold text-graphite-900 font-sans">
                AQI Scale Comparison &amp; Live Pollutants ({currentLocation.name})
              </h2>
              <p className="text-xs text-graphite-500">
                {liveMeta.isModelEstimate
                  ? 'Derived from Open-Meteo atmospheric model estimates (not official ground-station measurements).'
                  : 'Retrieved from AeroTwin live telemetry endpoint.'}
              </p>
            </div>
            <span className="text-[10px] font-mono text-graphite-500">
              Updated: {liveMeta.timestamp}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-4 font-mono">
            <div className="p-4 rounded-xl bg-[#f4f7f2] border border-[#d6e0d0] flex items-center justify-between">
              <div>
                <div className="text-[11px] text-graphite-600 uppercase">
                  Indian CPCB AQI (Backend Only)
                </div>
                <div className="text-3xl font-black text-graphite-950 font-sans mt-1">
                  {liveMeta.backendSynced ? (liveMeta.cpcbAqi ?? liveMeta.usAqi ?? 'N/A') : 'N/A'}
                </div>
                <div className="text-[10px] text-graphite-500 mt-0.5">
                  {liveMeta.backendSynced
                    ? '0–500 National Air Quality Index (India) from /api/live'
                    : 'Backend /api/live not connected yet (no local AQI calculation performed)'}
                </div>
              </div>
              <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-white border border-[#d4decb] text-forest-800">
                {liveMeta.backendSynced ? liveMeta.cpcbAqiCategory : 'Awaiting Backend'}
              </span>
            </div>
          </div>

          {pollutantBreakdown && (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 font-mono">
              {[
                { label: 'PM2.5', item: pollutantBreakdown.pm25 },
                { label: 'PM10', item: pollutantBreakdown.pm10 },
                { label: 'NO₂', item: pollutantBreakdown.no2 },
                { label: 'SO₂', item: pollutantBreakdown.so2 },
                { label: 'CO', item: pollutantBreakdown.co },
                { label: 'O₃', item: pollutantBreakdown.o3 },
              ].map((p) => (
                <div key={p.label} className="p-2.5 rounded-lg bg-[#f8faf7] border border-[#e2e8dc]">
                  <span className="text-[10px] text-graphite-500 block">{p.label}</span>
                  <span className="text-base font-bold text-graphite-900 font-sans">{p.item.value}</span>
                  <span className="text-[10px] text-graphite-500 ml-1">{p.item.unit}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Regional Air Quality Comparison Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {regions.map((reg) => {
          const theme = getAqiTheme(reg.aqiCategory);
          const isActive = reg.name.toLowerCase().includes(currentLocation.name.toLowerCase());

          return (
            <div
              key={reg.id}
              onClick={() => onSelectRegion(reg)}
              className={`bg-white border rounded-xl p-4.5 shadow-subtle hover:shadow-panel hover:border-forest-600 cursor-pointer transition-all flex flex-col justify-between ${
                isActive ? 'border-2 border-emerald-600 shadow-panel ring-2 ring-emerald-500/20' : 'border-[#dce3d8]'
              }`}
            >
              <div>
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-mono text-graphite-500">{reg.state}</span>
                  <div className="flex items-center space-x-1">
                    {isActive && (
                      <span className="text-[9px] font-mono bg-emerald-950 text-emerald-300 px-1.5 py-0.5 rounded font-bold">
                        ACTIVE
                      </span>
                    )}
                    <span className={`text-[10px] font-mono px-2 py-0.5 rounded-full border ${theme.badge}`}>
                      {reg.aqiCategory}
                    </span>
                  </div>
                </div>
                
                <h3 className="font-bold text-base text-graphite-950 mt-1">{reg.name}</h3>

                <div className="my-3 p-2.5 bg-[#f7f9f6] rounded-lg border border-[#e2e8dc] flex items-baseline justify-between">
                  <div>
                    <span className="text-[10px] font-mono text-graphite-500 uppercase block">Surface AQI</span>
                    <span className="text-2xl font-extrabold text-graphite-900">{reg.aqi}</span>
                  </div>
                  <div className="text-right">
                    <span className="text-[10px] font-mono text-graphite-500 uppercase block">Surface NO₂</span>
                    <span className="text-sm font-bold text-emerald-800">{reg.no2} µg/m³</span>
                  </div>
                </div>

                <div className="space-y-1 text-xs font-mono text-graphite-600">
                  <div className="flex justify-between">
                    <span>HCHO Column:</span>
                    <span className="font-semibold text-purple-800">{reg.hcho}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Fire Influence:</span>
                    <span className="font-semibold text-rust-700">{reg.fireInfluence}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Dominant Pollutant:</span>
                    <span className="font-semibold text-graphite-900">{reg.dominantPollutant}</span>
                  </div>
                </div>
              </div>

              <div className="mt-3 pt-2 border-t border-[#edf1e8] flex items-center justify-between text-[11px] text-forest-800 font-semibold">
                <span>Inspect Airshed Profile</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </div>
            </div>
          );
        })}
      </div>

      {/* Physics Deep Dive: Column-to-Surface Regressor */}
      <div className="bg-white border border-[#dce3d8] rounded-xl p-5 shadow-subtle space-y-4">
        <h3 className="font-bold text-base text-graphite-900">
          Column-to-Surface Vertical Profile Estimation
        </h3>
        <p className="text-xs text-graphite-600 leading-relaxed">
          Spaceborne spectrometers measure vertical column densities (mol/m²) representing the total molecules in a column of air from surface to space. To estimate the breathable ground-level concentration (µg/m³), AeroTwin couples Sentinel-5P DOAS retrievals with planetary boundary layer height (PBLH), 10m wind speed, and relative humidity via non-linear machine learning:
        </p>

        <div className="bg-[#141d18] text-ivory-100 p-4 rounded-lg font-mono text-xs space-y-2 border border-[#273a2e]">
          <div className="text-emerald-400 font-bold text-sm tracking-wide">
            {"Surface_NO2 ≈ f(VCD_TROPOMI, BLH_ERA5, Wind_10m, Temp_2m, FRP_MODIS)"}
          </div>
          <div className="text-graphite-400 text-[11px]">
            Where f(·) is the physics-regularized Random Forest ensemble trained over collocated CPCB CAAQMS reference stations.
          </div>
        </div>
      </div>

    </div>
  );
};
