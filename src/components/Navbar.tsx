import React, { useState } from 'react';
import { 
  Satellite, 
  Activity, 
  RefreshCw, 
  Settings, 
  Sliders, 
  Info, 
  CheckCircle2, 
  Radio, 
  Layers, 
  Sparkles,
  X,
  FileText,
  Clock,
  MapPin
} from 'lucide-react';
import { LocationSearch } from './LocationSearch';
import { LocationSearchResult, ActiveLocation } from '../types';

interface NavbarProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  onRefreshFeed?: () => void;
  isRefreshing?: boolean;
  currentLocation?: ActiveLocation;
  onSelectLocation?: (loc: LocationSearchResult) => void;
  isLoadingLocation?: boolean;
}

export const Navbar: React.FC<NavbarProps> = ({ 
  activeTab, 
  setActiveTab,
  onRefreshFeed,
  isRefreshing = false,
  currentLocation = { name: 'Delhi', state: 'NCT of Delhi', country: 'India', lat: 28.65195, lng: 77.23149 },
  onSelectLocation = () => {},
  isLoadingLocation = false
}) => {
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [showInfoModal, setShowInfoModal] = useState(false);
  const [autoRefreshInterval, setAutoRefreshInterval] = useState('30s');
  const [satelliteSwath, setSatelliteSwath] = useState(true);
  const [highContrastOverlay, setHighContrastOverlay] = useState(false);

  const navItems = [
    { id: 'landing', label: '3D Earth' },
    { id: 'overview', label: 'Overview' },
    { id: 'air-quality', label: 'Air Quality' },
    { id: 'sources', label: 'Sources' },
    { id: 'forecast', label: 'AI Prediction' },
    { id: 'analytics', label: 'Stations' },
  ];

  return (
    <>
      <header className="bg-slate-950 text-slate-100 border-b border-slate-800 sticky top-0 z-40 shadow-subtle">
        <div className="max-w-[1720px] mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16 gap-4">
            
            {/* Brand / Logo (returns to 3D Earth Landing Page) */}
            <button
              type="button"
              onClick={() => setActiveTab('landing')}
              className="flex items-center space-x-3 cursor-pointer shrink-0 text-left"
              title="Go to AeroTwin 3D Earth Home"
            >
              <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-slate-900 border border-sky-500/40 flex items-center justify-center shadow-inner">
                <Satellite className="w-5 h-5 text-sky-400" />
              </div>
              <div className="hidden sm:block">
                <div className="flex items-center space-x-2">
                  <span className="font-bold text-lg tracking-tight text-white font-sans">AeroTwin</span>
                  <span className="text-[10px] uppercase font-mono tracking-widest px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-300 border border-sky-500/30">
                    AI
                  </span>
                </div>
                <p className="text-xs text-slate-400 tracking-wide font-mono">
                  Earth Observation &amp; AQI
                </p>
              </div>
            </button>

            {/* Spacious Global Real-Time Location Search Bar */}
            <div className="flex-1 max-w-xl mx-1 sm:mx-3">
              <LocationSearch
                currentLocation={currentLocation}
                onSelectLocation={onSelectLocation}
                isLoading={isLoadingLocation}
                compact={false}
              />
            </div>

            {/* Right Action Bar (Clean & Uncrowded) */}
            <div className="flex items-center space-x-2.5 shrink-0">
              
              {/* Real-Time Live Status Pill */}
              <div className="hidden md:flex items-center space-x-2 bg-slate-900 px-3 py-1.5 rounded-full border border-slate-800 text-xs font-mono">
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-sky-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-sky-500"></span>
                </span>
                <span className="text-sky-400 font-semibold tracking-wide">LIVE</span>
                <span className="text-slate-700">|</span>
                <span className="text-slate-200 truncate max-w-[130px]" title={currentLocation.name}>
                  {currentLocation.name}
                </span>
              </div>

              {/* Refresh Live Telemetry */}
              <button
                onClick={onRefreshFeed}
                title="Sync Real-Time Air Quality & Meteorology Feed"
                className={`p-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-200 hover:text-white border border-slate-800 transition-colors ${
                  isRefreshing ? 'animate-spin text-sky-400' : ''
                }`}
              >
                <RefreshCw className="w-4 h-4" />
              </button>

              {/* System Info */}
              <button
                onClick={() => setShowInfoModal(true)}
                title="Platform Architecture & Data Providers"
                className="p-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-200 hover:text-white border border-slate-800 transition-colors hidden sm:flex"
              >
                <Info className="w-4 h-4" />
              </button>

              {/* Settings Toggle */}
              <button
                onClick={() => setShowSettingsModal(true)}
                title="Satellite & UI Settings"
                className="p-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-200 hover:text-white border border-slate-800 transition-colors hidden sm:flex"
              >
                <Settings className="w-4 h-4" />
              </button>

            </div>

          </div>

          {/* Mobile / Tablet Compact Navigation Strip */}
          <nav className="flex lg:hidden items-center space-x-1.5 overflow-x-auto pb-2.5 pt-0.5 no-scrollbar">
            {navItems.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setActiveTab(item.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                    isActive
                      ? 'bg-sky-500/15 text-sky-300 font-semibold border border-sky-500/40'
                      : 'text-slate-300 hover:text-white bg-slate-900 border border-slate-800'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      {/* Settings Modal */}
      {showSettingsModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-[#141d18] border border-[#283b30] rounded-xl max-w-md w-full p-6 text-ivory-100 shadow-elevation">
            <div className="flex items-center justify-between pb-4 border-b border-[#233229]">
              <div className="flex items-center space-x-2">
                <Sliders className="w-5 h-5 text-emerald-400" />
                <h3 className="font-semibold text-base text-ivory-50">Operations & Display Settings</h3>
              </div>
              <button 
                onClick={() => setShowSettingsModal(false)}
                className="text-graphite-400 hover:text-ivory-100 p-1 rounded-md"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="py-4 space-y-4 text-sm font-sans">
              <div>
                <label className="text-xs text-graphite-300 font-mono uppercase block mb-1.5">
                  Real-Time Ingest Cadence
                </label>
                <select 
                  value={autoRefreshInterval}
                  onChange={(e) => setAutoRefreshInterval(e.target.value)}
                  className="w-full bg-[#0d1410] border border-[#26372d] rounded-lg px-3 py-2 text-sm text-ivory-100 focus:outline-none focus:border-emerald-500"
                >
                  <option value="15s">15 Seconds (Rapid Evaluation)</option>
                  <option value="30s">30 Seconds (Standard Live Feed)</option>
                  <option value="60s">1 Minute (Low Bandwidth)</option>
                  <option value="manual">Manual Trigger Only</option>
                </select>
              </div>

              <div className="flex items-center justify-between py-2 border-t border-[#233229]">
                <div>
                  <div className="font-medium text-ivory-100">Sentinel-5P Swath Footprint Overlay</div>
                  <div className="text-xs text-graphite-400">Display 5.5 × 3.5 km pixel resolution bounds</div>
                </div>
                <input 
                  type="checkbox" 
                  checked={satelliteSwath}
                  onChange={(e) => setSatelliteSwath(e.target.checked)}
                  className="w-4 h-4 accent-emerald-500 rounded bg-[#0d1410] border-[#26372d]"
                />
              </div>

              <div className="flex items-center justify-between py-2 border-t border-[#233229]">
                <div>
                  <div className="font-medium text-ivory-100">High-Contrast Thermal Fire Radiance</div>
                  <div className="text-xs text-graphite-400">Emphasize MODIS active fire radiative power</div>
                </div>
                <input 
                  type="checkbox" 
                  checked={highContrastOverlay}
                  onChange={(e) => setHighContrastOverlay(e.target.checked)}
                  className="w-4 h-4 accent-emerald-500 rounded bg-[#0d1410] border-[#26372d]"
                />
              </div>

              <div className="p-3 bg-[#0d1410] rounded-lg border border-[#233229] text-xs text-graphite-300 font-mono">
                <span className="text-emerald-400 font-semibold">NOTE: </span>
                Real-time Air Quality data is retrieved live via Open-Meteo Air Quality & ERA5 ECMWF Reanalysis API.
              </div>
            </div>

            <div className="pt-3 border-t border-[#233229] flex justify-end">
              <button
                onClick={() => setShowSettingsModal(false)}
                className="px-4 py-2 bg-forest-800 hover:bg-forest-700 text-ivory-50 text-xs font-semibold rounded-lg transition-colors border border-forest-600"
              >
                Save & Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Mission Context Info Modal */}
      {showInfoModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-[#141d18] border border-[#283b30] rounded-xl max-w-xl w-full p-6 text-ivory-100 shadow-elevation">
            <div className="flex items-center justify-between pb-4 border-b border-[#233229]">
              <div className="flex items-center space-x-2">
                <FileText className="w-5 h-5 text-emerald-400" />
                <h3 className="font-semibold text-base text-ivory-50">About AeroTwin Platform</h3>
              </div>
              <button 
                onClick={() => setShowInfoModal(false)}
                className="text-graphite-400 hover:text-ivory-100 p-1 rounded-md"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="py-4 space-y-3 text-xs leading-relaxed text-graphite-200">
              <p>
                <strong className="text-ivory-50">AeroTwin</strong> is an advanced satellite-driven environmental intelligence and predictive air quality system designed for real-time monitoring across Indian and global airsheds.
              </p>
              <p>
                The platform bridges spaceborne trace-gas spectrometers (Sentinel-5P/TROPOMI NO₂ & HCHO) and surface ground sensors by integrating:
              </p>
              <ul className="list-disc pl-5 space-y-1 font-mono text-[11px] text-graphite-300">
                <li><strong className="text-ivory-100">Live Air Quality API:</strong> Real-time PM2.5, PM10, NO₂, SO₂, CO, O₃, Dust & US/European AQI.</li>
                <li><strong className="text-ivory-100">Sentinel-5P / TROPOMI:</strong> Tropospheric NO₂ and HCHO column densities.</li>
                <li><strong className="text-ivory-100">ECMWF ERA5:</strong> Boundary layer height, wind transport vectors, temperature, humidity.</li>
                <li><strong className="text-ivory-100">NASA MODIS / VIIRS:</strong> Active fire detections & Fire Radiative Power (FRP).</li>
                <li><strong className="text-ivory-100">AI / ML Ensemble:</strong> Physics-informed Random Forest Regressor for 7-day surface AQI predictions.</li>
              </ul>
            </div>

            <div className="pt-3 border-t border-[#233229] flex justify-end">
              <button
                onClick={() => setShowInfoModal(false)}
                className="px-4 py-2 bg-[#22332a] hover:bg-[#2b4035] text-ivory-50 text-xs font-medium rounded-lg transition-colors border border-[#385042]"
              >
                Dismiss
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
