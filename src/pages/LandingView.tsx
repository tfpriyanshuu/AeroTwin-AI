import React from 'react';
import {
  Activity,
  ArrowRight,
  Bot,
  Cpu,
  Globe2,
  Layers,
  MapPin,
  Satellite,
  ShieldCheck,
  Wind,
} from 'lucide-react';
import {
  ActiveLocation,
  LiveAirQualityMeta,
  LocationSearchResult,
  PollutantBreakdown,
} from '../types';
import { EarthGlobe, GlobePin } from '../components/EarthGlobe';
import { POPULAR_LOCATIONS } from '../services/realtimeAqiService';

interface LandingViewProps {
  currentLocation: ActiveLocation;
  liveMeta?: LiveAirQualityMeta;
  pollutantBreakdown?: PollutantBreakdown;
  onSelectLocation: (loc: LocationSearchResult) => void;
  onNavigateToTab: (tab: string) => void;
}

const GLOBE_PINS: GlobePin[] = [
  { id: 'mumbai', name: 'Mumbai', lat: 19.076, lng: 72.8777 },
  { id: 'bengaluru', name: 'Bengaluru', lat: 12.9716, lng: 77.5946 },
  { id: 'delhi', name: 'New Delhi', lat: 28.6139, lng: 77.209 },
  { id: 'kolkata', name: 'Kolkata', lat: 22.5726, lng: 88.3639 },
  { id: 'hyderabad', name: 'Hyderabad', lat: 17.385, lng: 78.4867 },
  { id: 'chennai', name: 'Chennai', lat: 13.0827, lng: 80.2707 },
  { id: 'jaipur', name: 'Jaipur', lat: 26.9124, lng: 75.7873 },
  { id: 'ahmedabad', name: 'Ahmedabad', lat: 23.0225, lng: 72.5714 },
];

export const LandingView: React.FC<LandingViewProps> = ({
  currentLocation,
  liveMeta,
  pollutantBreakdown,
  onSelectLocation,
  onNavigateToTab,
}) => {
  const handleGlobePinSelect = (pin: GlobePin) => {
    const preset = POPULAR_LOCATIONS.find((l) => l.id === pin.id);
    if (preset) {
      onSelectLocation(preset);
    } else {
      onSelectLocation({
        id: pin.id,
        name: pin.name,
        country: '',
        latitude: pin.lat,
        longitude: pin.lng,
      });
    }
    onNavigateToTab('overview');
  };

  return (
    <div className="min-h-screen bg-[#070b14] text-slate-50 flex flex-col">
      {/* Minimal Landing Header */}
      <header className="w-full max-w-[1440px] mx-auto px-6 sm:px-10 py-5 flex items-center justify-between gap-4">
        <div className="flex items-center space-x-3">
          <div className="w-10 h-10 rounded-xl bg-slate-900 border border-sky-500/40 flex items-center justify-center shadow-inner">
            <Satellite className="w-5 h-5 text-sky-400" />
          </div>
          <div>
            <div className="flex items-center space-x-2">
              <span className="font-bold text-xl tracking-tight text-white font-sans">AeroTwin</span>
              <span className="text-[10px] uppercase font-mono tracking-widest px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-300 border border-sky-500/30">
                AI
              </span>
            </div>
            <p className="text-xs text-slate-400 font-mono">Air Quality Intelligence</p>
          </div>
        </div>

        <nav className="flex items-center gap-2 sm:gap-3">
          <button
            type="button"
            onClick={() => onNavigateToTab('air-quality')}
            className="hidden sm:inline-flex px-3.5 py-2 rounded-xl text-sm font-medium text-slate-300 hover:text-white hover:bg-slate-800/70 transition-colors"
          >
            Air Quality
          </button>
          <button
            type="button"
            onClick={() => onNavigateToTab('forecast')}
            className="hidden sm:inline-flex px-3.5 py-2 rounded-xl text-sm font-medium text-slate-300 hover:text-white hover:bg-slate-800/70 transition-colors"
          >
            AI Prediction
          </button>
          <button
            type="button"
            onClick={() => onNavigateToTab('overview')}
            className="inline-flex items-center space-x-2 px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-sm font-semibold transition-colors shadow-subtle"
          >
            <span>Open Dashboard</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </nav>
      </header>

      <div className="flex-1 w-full max-w-[1440px] mx-auto px-6 sm:px-10 pb-14 space-y-12">
        {/* Hero Section with 3D Revolving Earth */}
        <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#0b1222] via-[#0f172a] to-[#080d1a] text-slate-50 border border-slate-800/90 shadow-elevation">
          <div
            className="pointer-events-none absolute -top-32 -right-32 w-[520px] h-[520px] rounded-full bg-sky-500/10 blur-3xl"
            aria-hidden="true"
          />

          <div className="grid grid-cols-1 lg:grid-cols-12 items-center gap-8 px-6 py-10 sm:px-10 sm:py-12 lg:px-14 lg:py-14">
            {/* Left Editorial Content */}
            <div className="lg:col-span-6 space-y-6 z-10">
              <div className="inline-flex items-center space-x-2 px-3.5 py-1.5 rounded-full bg-sky-500/10 border border-sky-400/30 text-sky-300 text-xs font-mono tracking-wider uppercase">
                <Satellite className="w-4 h-4 text-sky-400" />
                <span>SATELLITE INTELLIGENCE × DEEP LEARNING</span>
              </div>

              <h1 className="text-4xl sm:text-5xl lg:text-[3.5rem] font-extrabold tracking-tight text-white leading-[1.08] font-sans">
                See the Air.
                <span className="block text-sky-400 mt-1">Understand the Invisible.</span>
              </h1>

              <p className="text-base sm:text-lg text-slate-300 leading-relaxed max-w-xl">
                An AI-powered air quality intelligence platform combining Earth observation, deep learning and scientific insights.
              </p>

              {/* Live Active City Readout (Scientifically Accurate Labels) */}
              <div className="p-4 rounded-2xl bg-slate-950/75 border border-slate-800 flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center space-x-3">
                  <div className="w-10 h-10 rounded-xl bg-sky-500/15 border border-sky-400/30 flex items-center justify-center text-sky-400">
                    <MapPin className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-xs font-mono text-slate-400 uppercase">
                      Active City
                    </div>
                    <div className="text-lg font-bold text-white">
                      {currentLocation.name}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-5 font-mono">
                  <div>
                    <div className="text-[11px] text-slate-400">Indian AQI (Backend)</div>
                    <div className="text-2xl font-extrabold text-sky-400 font-sans">
                      {liveMeta?.backendSynced ? (liveMeta.cpcbAqi ?? liveMeta.usAqi ?? 'N/A') : 'N/A'}
                    </div>
                  </div>
                  <div className="h-8 w-px bg-slate-800 hidden sm:block" />
                  <div className="hidden sm:block">
                    <div className="text-[11px] text-slate-400">PM2.5</div>
                    <div className="text-xl font-bold text-slate-100 font-sans">
                      {pollutantBreakdown ? `${pollutantBreakdown.pm25.value} ${pollutantBreakdown.pm25.unit}` : '—'}
                    </div>
                  </div>
                </div>
              </div>

              {/* Primary CTAs */}
              <div className="flex flex-wrap items-center gap-3.5 pt-1">
                <button
                  type="button"
                  onClick={() => onNavigateToTab('overview')}
                  className="inline-flex items-center space-x-2.5 px-6 py-3.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-base transition-all shadow-elevation"
                >
                  <span>Open Live Dashboard</span>
                  <ArrowRight className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={() => onNavigateToTab('forecast')}
                  className="inline-flex items-center space-x-2 px-5 py-3.5 rounded-xl bg-slate-800/90 hover:bg-slate-700 text-slate-100 border border-slate-700 font-semibold text-base transition-colors"
                >
                  <Cpu className="w-4 h-4 text-sky-400" />
                  <span>AI Prediction Studio</span>
                </button>
              </div>

              {/* Quick City Launchers (Indian Cities) */}
              <div className="pt-2 space-y-2">
                <div className="text-xs font-mono text-slate-400 uppercase tracking-wider">
                  Explore Indian Cities:
                </div>
                <div className="flex flex-wrap gap-2">
                  {POPULAR_LOCATIONS.slice(0, 6).map((city) => (
                    <button
                      key={city.id}
                      type="button"
                      onClick={() => {
                        onSelectLocation(city);
                        onNavigateToTab('overview');
                      }}
                      className="px-3.5 py-1.5 rounded-lg bg-slate-900/90 hover:bg-slate-800 border border-slate-700/80 text-sm font-medium text-slate-200 hover:text-sky-300 transition-colors"
                    >
                      {city.name}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Right 3D Revolving Earth */}
            <div className="lg:col-span-6">
              <EarthGlobe
                pins={GLOBE_PINS}
                activeLocation={currentLocation}
                onSelectPin={handleGlobePinSelect}
              />
            </div>
          </div>
        </section>

        {/* Benefit-Focused Highlights */}
        <section className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <button
            type="button"
            onClick={() => onNavigateToTab('air-quality')}
            className="text-left bg-slate-900/80 hover:bg-slate-900 hover:border-sky-500/50 border border-slate-800 rounded-2xl p-6 shadow-subtle transition-all space-y-3"
          >
            <div className="w-11 h-11 rounded-xl bg-sky-500/15 border border-sky-400/30 flex items-center justify-center text-sky-400">
              <Wind className="w-5 h-5" />
            </div>
            <h2 className="text-lg font-bold text-white font-sans">
              Clear Air Quality Visibility
            </h2>
            <p className="text-sm text-slate-300 leading-relaxed">
              Check real-time pollutant levels and weather conditions across cities so you can plan outdoor activity with confidence.
            </p>
          </button>

          <button
            type="button"
            onClick={() => onNavigateToTab('forecast')}
            className="text-left bg-slate-900/80 hover:bg-slate-900 hover:border-sky-500/50 border border-slate-800 rounded-2xl p-6 shadow-subtle transition-all space-y-3"
          >
            <div className="w-11 h-11 rounded-xl bg-amber-500/15 border border-amber-400/30 flex items-center justify-center text-amber-300">
              <Activity className="w-5 h-5" />
            </div>
            <h2 className="text-lg font-bold text-white font-sans">
              Understand Pollution Drivers
            </h2>
            <p className="text-sm text-slate-300 leading-relaxed">
              See how wind, boundary layer trapping, and emission sources shape local air quality trends and historical AI model behavior.
            </p>
          </button>

          <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-6 shadow-subtle space-y-3">
            <div className="w-11 h-11 rounded-xl bg-indigo-500/15 border border-indigo-400/30 flex items-center justify-center text-indigo-300">
              <Bot className="w-5 h-5" />
            </div>
            <h2 className="text-lg font-bold text-white font-sans">
              Instant Health &amp; Science Answers
            </h2>
            <p className="text-sm text-slate-300 leading-relaxed">
              Ask AeroTwin Assistant for practical health precautions, pollutant explanations, and cited scientific evidence on any page.
            </p>
          </div>
        </section>

        {/* Separate Technical Architecture Section */}
        <section className="bg-slate-900/60 border border-slate-800 rounded-3xl p-6 sm:p-8 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-800">
            <div>
              <span className="text-xs font-mono uppercase tracking-wider text-sky-400">
                Technical Architecture
              </span>
              <h2 className="text-xl sm:text-2xl font-bold text-white mt-1 font-sans">
                Global Monitoring &amp; India-Specific AI Forecasting
              </h2>
            </div>
            <span className="text-xs font-mono text-slate-400">
              Transparent Data Provenance
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <div className="p-5 rounded-2xl bg-slate-950/70 border border-slate-800 space-y-2">
              <div className="flex items-center space-x-2 text-sky-400 text-sm font-semibold">
                <Globe2 className="w-4 h-4" />
                <span>Global Air Quality Monitoring</span>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                Uses Open-Meteo Air Quality &amp; ERA5 weather APIs for worldwide city search, PM2.5/PM10/NO₂/SO₂/CO/O₃ estimates, and US EPA AQI. Any Indian AQI shown is labeled as an <strong>Estimated Indian AQI</strong> (not an official CPCB station measurement).
              </p>
            </div>

            <div className="p-5 rounded-2xl bg-slate-950/70 border border-slate-800 space-y-2">
              <div className="flex items-center space-x-2 text-amber-300 text-sm font-semibold">
                <Layers className="w-4 h-4" />
                <span>India-Specific AI Forecasting</span>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                FastAPI + TensorFlow backend serving historical <strong>LSTM</strong> (temporal sequence) and <strong>CNN</strong> (spatial feature) PM2.5 forecast demonstrations with inference latency and previous-day baselines.
              </p>
            </div>

            <div className="p-5 rounded-2xl bg-slate-950/70 border border-slate-800 space-y-2">
              <div className="flex items-center space-x-2 text-indigo-300 text-sm font-semibold">
                <ShieldCheck className="w-4 h-4" />
                <span>FAISS RAG + Gemini Assistant</span>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                Sentence Transformers + FAISS vector retrieval grounded in scientific PDFs, combined with Gemini reasoning and live city context via <code className="font-mono text-sky-300">POST /api/chat</code>.
              </p>
            </div>
          </div>
        </section>

        {/* Subtle Footer Attribution */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-2 text-xs sm:text-sm font-mono text-slate-400">
          <div className="flex items-center space-x-2">
            <Globe2 className="w-4 h-4 text-sky-400" />
            <span>Data Source: {liveMeta?.dataSource ?? 'Open-Meteo Air Quality & Weather (Model-Based Estimate)'}</span>
          </div>
          {liveMeta?.timestamp && <span>Last Updated: {liveMeta.timestamp}</span>}
        </div>
      </div>
    </div>
  );
};
