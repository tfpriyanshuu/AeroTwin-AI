import React, { useMemo, useState } from 'react';
import {
  Calendar,
  Car,
  Check,
  Cigarette,
  HeartPulse,
  Home,
  Info,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react';
import { HourlyForecastPoint, PollutionTimeSeriesPoint } from '../types';

interface HealthInsightsPanelProps {
  cityName: string;
  aqi: number;
  pm25: number;
  trend7D: PollutionTimeSeriesPoint[];
  hourlyForecast: HourlyForecastPoint[];
}

type ConditionId = 'asthma' | 'heart' | 'allergies' | 'sinus' | 'cold' | 'copd';

interface ConditionGuide {
  id: ConditionId;
  label: string;
  dos: string[];
  donts: string[];
  symptomNote: string;
}

const CONDITION_GUIDES: ConditionGuide[] = [
  {
    id: 'asthma',
    label: 'Asthma',
    symptomNote: 'Wheezing, shortness of breath, chest tightness, and coughing flare-ups.',
    dos: [
      'Keep prescribed rescue inhalers and medications accessible.',
      'Keep windows closed during peak pollution hours and run an indoor air purifier if available.',
      'Wear a well-fitted N95 mask when stepping outdoors in elevated AQI.',
    ],
    donts: [
      'Avoid vigorous outdoor exercise near high-traffic roads.',
      'Avoid exposure to tobacco smoke, incense, or indoor combustion.',
    ],
  },
  {
    id: 'heart',
    label: 'Heart Issues',
    symptomNote: 'Fine PM2.5 particles can increase cardiovascular strain and blood pressure.',
    dos: [
      'Monitor blood pressure and follow prescribed cardiovascular medication schedules.',
      'Choose light indoor movement over strenuous outdoor workouts when AQI is elevated.',
      'Stay well hydrated and rest in filtered indoor spaces.',
    ],
    donts: [
      'Do not ignore chest discomfort, unusual fatigue, or palpitations.',
      'Avoid prolonged exposure to roadside exhaust or industrial plumes.',
    ],
  },
  {
    id: 'allergies',
    label: 'Allergies',
    symptomNote: 'Particulate matter and dust amplify nasal irritation, itchy eyes, and sneezing.',
    dos: [
      'Rinse face and eyes with clean water after returning indoors.',
      'Use saline nasal sprays or prescribed antihistamines as advised by a clinician.',
      'Change outdoor clothes before resting in bedroom areas.',
    ],
    donts: [
      'Avoid dry-sweeping dust indoors; use a damp cloth or HEPA vacuum.',
      'Do not leave bedding or laundry exposed to dusty outdoor air on high-AQI days.',
    ],
  },
  {
    id: 'sinus',
    label: 'Sinus',
    symptomNote: 'NO₂, SO₂, and coarse PM10 dust can trigger sinus congestion and headaches.',
    dos: [
      'Use steam inhalation or warm saline rinses to keep nasal passages clear.',
      'Stay hydrated and maintain comfortable indoor humidity.',
      'Wear a particulate mask in dusty or congested traffic corridors.',
    ],
    donts: [
      'Avoid sudden exposure to cold, dry, polluted night air.',
      'Avoid burning candles or strong aerosol sprays indoors.',
    ],
  },
  {
    id: 'cold',
    label: 'Cold / Flu',
    symptomNote: 'Polluted air irritates airways and can slow recovery from viral respiratory infections.',
    dos: [
      'Rest indoors in clean, ventilated, or air-purified rooms.',
      'Drink warm fluids and monitor fever or breathing comfort.',
      'Wear a mask outdoors to avoid compounding airway irritation.',
    ],
    donts: [
      'Avoid outdoor morning/evening cold-smog hours.',
      'Do not exert yourself physically until respiratory symptoms settle.',
    ],
  },
  {
    id: 'copd',
    label: 'Chronic (COPD)',
    symptomNote: 'Elevated PM2.5 and NO₂ significantly raise the risk of acute COPD exacerbations.',
    dos: [
      'Follow your pulmonologist action plan and keep oxygen/inhaler supplies ready.',
      'Stay indoors with doors and windows sealed during Poor or Severe AQI episodes.',
      'Use indoor HEPA filtration in primary living and sleeping rooms.',
    ],
    donts: [
      'Never skip maintenance inhalers when air quality worsens.',
      'Avoid outdoor exposure completely when AQI exceeds 200.',
    ],
  },
];

function getRiskProfile(aqi: number) {
  if (aqi <= 50) {
    return {
      level: 'Low',
      badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-200',
      cardBg: 'bg-emerald-50/70 border-emerald-200',
      range: '0–50 (Good)',
    };
  }
  if (aqi <= 100) {
    return {
      level: 'Moderate',
      badgeClass: 'bg-amber-100 text-amber-800 border-amber-200',
      cardBg: 'bg-amber-50/70 border-amber-200',
      range: '51–100 (Moderate)',
    };
  }
  if (aqi <= 200) {
    return {
      level: 'Elevated',
      badgeClass: 'bg-orange-100 text-orange-900 border-orange-200',
      cardBg: 'bg-orange-50/70 border-orange-200',
      range: '101–200 (Poor / Unhealthy for Sensitive)',
    };
  }
  if (aqi <= 300) {
    return {
      level: 'High',
      badgeClass: 'bg-rose-100 text-rose-900 border-rose-200',
      cardBg: 'bg-rose-50/80 border-rose-200',
      range: '201–300 (Very Poor)',
    };
  }
  return {
    level: 'Severe',
    badgeClass: 'bg-red-200 text-red-950 border-red-300',
    cardBg: 'bg-rose-100/80 border-rose-300',
    range: '301+ (Severe / Hazardous)',
  };
}

function getCalendarColor(aqi: number): string {
  if (aqi <= 50) return 'bg-emerald-500 text-white';
  if (aqi <= 100) return 'bg-amber-400 text-slate-950';
  if (aqi <= 150) return 'bg-orange-500 text-white';
  if (aqi <= 200) return 'bg-rose-500 text-white';
  if (aqi <= 300) return 'bg-purple-700 text-white';
  return 'bg-rose-900 text-white';
}

export const HealthInsightsPanel: React.FC<HealthInsightsPanelProps> = ({
  cityName,
  aqi,
  pm25,
  trend7D,
  hourlyForecast,
}) => {
  const [activeCondition, setActiveCondition] = useState<ConditionId>('asthma');

  // Berkeley Earth approximation: ~22 µg/m³ PM2.5 ≈ 1 cigarette per day
  const dailyCigarettes = Number((Math.max(0, pm25) / 22).toFixed(1));
  const weeklyCigarettes = Number((dailyCigarettes * 7).toFixed(1));
  const monthlyCigarettes = Math.round(dailyCigarettes * 30);

  const risk = getRiskProfile(aqi);
  const selectedGuide =
    CONDITION_GUIDES.find((c) => c.id === activeCondition) ?? CONDITION_GUIDES[0];

  const precautions = [
    {
      label: 'Air Purifier',
      status: aqi > 150 ? 'Turn On' : aqi > 80 ? 'Recommended' : 'Optional',
      urgent: aqi > 150,
      icon: Sparkles,
    },
    {
      label: 'Car Filter',
      status: aqi > 150 ? 'Recirculate' : 'Standard',
      urgent: aqi > 150,
      icon: Car,
    },
    {
      label: 'N95 Mask',
      status: aqi > 150 ? 'Must Wear' : aqi > 100 ? 'Sensitive Groups' : 'Not Needed',
      urgent: aqi > 150,
      icon: ShieldAlert,
    },
    {
      label: 'Outdoor Activity',
      status: aqi > 200 ? 'Stay Indoor' : aqi > 100 ? 'Limit Intense' : 'Safe',
      urgent: aqi > 200,
      icon: Home,
    },
  ];

  // Build real 14-day calendar strip from Open-Meteo past 7D + upcoming forecast days
  const calendarDays = useMemo(() => {
    const days: Array<{ label: string; aqi: number; tag: string }> = [];

    trend7D.forEach((p, idx) => {
      days.push({
        label: p.date,
        aqi: Math.round(p.actualAqi ?? p.predictedAqi),
        tag: idx === trend7D.length - 1 ? 'Today' : 'Past',
      });
    });

    if (hourlyForecast.length > 0) {
      const seenDates = new Set(days.map((d) => d.label));
      for (let i = 0; i < hourlyForecast.length; i += 24) {
        const pt = hourlyForecast[i];
        const label = new Date(pt.time).toLocaleDateString('en-US', {
          month: 'short',
          day: 'numeric',
        });
        if (!seenDates.has(label) && days.length < 14) {
          seenDates.add(label);
          days.push({
            label,
            aqi: Math.round(pt.usAqi),
            tag: 'Est.',
          });
        }
      }
    }

    return days;
  }, [trend7D, hourlyForecast]);

  return (
    <div className="space-y-6">
      {/* 1. Cigarette Equivalent + Daily Solutions */}
      <section className="bg-white border border-slate-200 rounded-2xl p-6 shadow-subtle space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
          <h2 className="text-lg font-bold text-slate-900 font-sans">
            Health Advice for {cityName}
          </h2>
          <span className="text-xs font-mono text-slate-500">
            PM2.5 Equivalence (Berkeley Earth Rule)
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-5 flex items-center space-x-4 p-4 rounded-2xl bg-slate-50 border border-slate-200">
            <div className="w-12 h-12 rounded-xl bg-rose-100 border border-rose-200 flex items-center justify-center text-rose-700 shrink-0">
              <Cigarette className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-baseline space-x-2">
                <span className="text-3xl font-extrabold text-rose-600 font-sans">
                  {dailyCigarettes}
                </span>
                <span className="text-sm font-semibold text-slate-700">
                  Cigarettes / day
                </span>
              </div>
              <p className="text-xs text-slate-600 mt-1">
                Weekly: <strong>{weeklyCigarettes}</strong> • Monthly: <strong>{monthlyCigarettes}</strong>
              </p>
            </div>
          </div>

          <div className="lg:col-span-7 grid grid-cols-2 sm:grid-cols-4 gap-3">
            {precautions.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.label}
                  className={`p-3.5 rounded-xl border text-center space-y-1.5 ${
                    item.urgent
                      ? 'bg-sky-50 border-sky-200 text-slate-900'
                      : 'bg-slate-50 border-slate-200 text-slate-800'
                  }`}
                >
                  <Icon className={`w-5 h-5 mx-auto ${item.urgent ? 'text-sky-600' : 'text-slate-600'}`} />
                  <div className="text-xs font-semibold">{item.label}</div>
                  <div className={`text-xs font-mono font-bold ${item.urgent ? 'text-sky-700' : 'text-slate-500'}`}>
                    {item.status}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <p className="text-[11px] text-slate-500 flex items-center space-x-1.5">
          <Info className="w-3.5 h-3.5 shrink-0" />
          <span>
            Educational estimate based on current PM2.5 ({pm25} µg/m³ ÷ 22 µg/m³ per cigarette/day). Not medical advice.
          </span>
        </p>
      </section>

      {/* 2. Prevent Health Problems: Condition Tabs */}
      <section className="bg-white border border-slate-200 rounded-2xl p-6 shadow-subtle space-y-5">
        <div>
          <h2 className="text-lg font-bold text-slate-900 font-sans">
            Prevent Health Problems: Understand Your Risks
          </h2>
          <p className="text-sm text-slate-500 mt-0.5">
            Select a health condition to view tailored precautions for {cityName}.
          </p>
        </div>

        {/* Condition Filter Pills */}
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Health conditions">
          {CONDITION_GUIDES.map((cond) => {
            const isSelected = activeCondition === cond.id;
            return (
              <button
                key={cond.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => setActiveCondition(cond.id)}
                className={`px-4 py-2 rounded-xl text-sm font-medium transition-all border ${
                  isSelected
                    ? 'bg-sky-500 text-white border-sky-600 font-semibold shadow-sm'
                    : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
                }`}
              >
                {cond.label}
              </button>
            );
          })}
        </div>

        {/* Selected Condition Card */}
        <div className={`rounded-2xl border p-5 grid grid-cols-1 md:grid-cols-12 gap-5 ${risk.cardBg}`}>
          <div className="md:col-span-4 flex flex-col justify-between space-y-3 bg-white/80 rounded-xl p-4 border border-slate-200/80">
            <div className="flex items-center space-x-2.5">
              <HeartPulse className="w-5 h-5 text-rose-600" />
              <span className="text-base font-bold text-slate-900">{selectedGuide.label}</span>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              {selectedGuide.symptomNote}
            </p>
            <div className={`inline-flex items-center justify-center px-3 py-1.5 rounded-lg border text-xs font-bold ${risk.badgeClass}`}>
              {risk.level} Risk ({risk.range})
            </div>
          </div>

          <div className="md:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-4 bg-white/90 rounded-xl p-4 border border-slate-200/80">
            <div>
              <div className="text-sm font-bold text-emerald-800 mb-2">Do&apos;s</div>
              <ul className="space-y-2">
                {selectedGuide.dos.map((item, idx) => (
                  <li key={idx} className="flex items-start space-x-2 text-xs text-slate-700 leading-relaxed">
                    <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <div className="text-sm font-bold text-rose-800 mb-2">Don&apos;ts</div>
              <ul className="space-y-2">
                {selectedGuide.donts.map((item, idx) => (
                  <li key={idx} className="flex items-start space-x-2 text-xs text-slate-700 leading-relaxed">
                    <X className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* 3. Air Quality Calendar Strip (Real Open-Meteo 14-Day Window) */}
      {calendarDays.length > 0 && (
        <section className="bg-white border border-slate-200 rounded-2xl p-6 shadow-subtle space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
            <div className="flex items-center space-x-2">
              <Calendar className="w-5 h-5 text-sky-600" />
              <h2 className="text-lg font-bold text-slate-900 font-sans">
                Air Quality Calendar ({cityName})
              </h2>
            </div>
            <span className="text-xs font-mono text-slate-500">
              Open-Meteo Past 7D &amp; 7D Model Estimate (US AQI)
            </span>
          </div>

          <div className="grid grid-cols-3 sm:grid-cols-7 gap-2.5">
            {calendarDays.map((day, idx) => (
              <div
                key={`${day.label}-${idx}`}
                className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-center space-y-1.5"
              >
                <div className="text-[11px] font-mono text-slate-600">{day.label}</div>
                <div className={`py-1.5 rounded-lg font-mono text-sm font-bold ${getCalendarColor(day.aqi)}`}>
                  {day.aqi}
                </div>
                <div className="text-[10px] font-mono text-slate-500">{day.tag}</div>
              </div>
            ))}
          </div>

          {/* Color Scale Legend */}
          <div className="flex flex-wrap items-center gap-3 pt-2 text-xs font-mono text-slate-600">
            <span className="inline-flex items-center space-x-1.5">
              <span className="w-3 h-3 rounded bg-emerald-500" /> <span>Good (0–50)</span>
            </span>
            <span className="inline-flex items-center space-x-1.5">
              <span className="w-3 h-3 rounded bg-amber-400" /> <span>Moderate (51–100)</span>
            </span>
            <span className="inline-flex items-center space-x-1.5">
              <span className="w-3 h-3 rounded bg-orange-500" /> <span>Poor (101–150)</span>
            </span>
            <span className="inline-flex items-center space-x-1.5">
              <span className="w-3 h-3 rounded bg-rose-500" /> <span>Unhealthy (151–200)</span>
            </span>
            <span className="inline-flex items-center space-x-1.5">
              <span className="w-3 h-3 rounded bg-purple-700" /> <span>Very Poor (201–300)</span>
            </span>
            <span className="inline-flex items-center space-x-1.5">
              <span className="w-3 h-3 rounded bg-rose-900" /> <span>Severe (301+)</span>
            </span>
          </div>
        </section>
      )}
    </div>
  );
};
