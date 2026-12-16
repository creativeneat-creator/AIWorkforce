import React, { useMemo, useState } from 'react';
import { Globe2, TrendingUp } from 'lucide-react';
import type { SiteFunnelStep, SiteTimeBucket } from '../shared/types';

// Real geographic centroids (lon, lat) projected via equirectangular projection into a 900x430 SVG viewBox
const COUNTRY_COORDS: Record<string, { lon: number; lat: number; name: string }> = {
  BJ: { lon: 2.31, lat: 9.31, name: 'Bénin' },
  CI: { lon: -5.55, lat: 7.54, name: 'Côte d’Ivoire' },
  FR: { lon: 2.21, lat: 46.23, name: 'France' },
  SN: { lon: -14.45, lat: 14.5, name: 'Sénégal' },
  TG: { lon: 0.82, lat: 8.62, name: 'Togo' },
  CM: { lon: 12.35, lat: 7.37, name: 'Cameroun' },
  MA: { lon: -7.09, lat: 31.79, name: 'Maroc' },
  CA: { lon: -106.35, lat: 56.13, name: 'Canada' },
  BE: { lon: 4.47, lat: 50.5, name: 'Belgique' },
  CH: { lon: 8.23, lat: 46.82, name: 'Suisse' },
  US: { lon: -95.71, lat: 37.09, name: 'États-Unis' },
  GB: { lon: -3.44, lat: 55.38, name: 'Royaume-Uni' },
  DE: { lon: 10.45, lat: 51.16, name: 'Allemagne' },
  ES: { lon: -3.75, lat: 40.46, name: 'Espagne' },
  IT: { lon: 12.57, lat: 41.87, name: 'Italie' },
  PT: { lon: -8.22, lat: 39.4, name: 'Portugal' },
  BR: { lon: -51.93, lat: -14.24, name: 'Brésil' },
  NG: { lon: 8.68, lat: 9.08, name: 'Nigeria' },
  GH: { lon: -1.02, lat: 7.95, name: 'Ghana' },
  BF: { lon: -1.56, lat: 12.24, name: 'Burkina Faso' },
  ML: { lon: -3.99, lat: 17.57, name: 'Mali' },
  NE: { lon: 8.08, lat: 17.61, name: 'Niger' },
  GA: { lon: 11.61, lat: -0.8, name: 'Gabon' },
  CG: { lon: 15.83, lat: -0.23, name: 'Congo' },
  CD: { lon: 21.76, lat: -4.04, name: 'RD Congo' },
  TN: { lon: 9.54, lat: 33.89, name: 'Tunisie' },
  DZ: { lon: 1.66, lat: 28.03, name: 'Algérie' },
  ZA: { lon: 22.94, lat: -30.56, name: 'Afrique du Sud' },
  AE: { lon: 53.85, lat: 23.42, name: 'Émirats arabes unis' },
  IN: { lon: 78.96, lat: 20.59, name: 'Inde' },
  CN: { lon: 104.19, lat: 35.86, name: 'Chine' },
  JP: { lon: 138.25, lat: 36.2, name: 'Japon' },
  AU: { lon: 133.78, lat: -25.27, name: 'Australie' },
};

function projectPoint(lon: number, lat: number): { x: number; y: number } {
  const x = ((lon + 180) / 360) * 900;
  const y = ((90 - lat) / 180) * 430;
  return { x, y };
}

// Simplified accurate continental polygons in lon/lat projected onto the same 900x430 equirectangular grid
const CONTINENT_POLYGONS: [number, number][][] = [
  // North America
  [
    [-168, 66], [-140, 70], [-95, 72], [-58, 60], [-53, 47], [-70, 42], [-80, 26],
    [-97, 26], [-88, 16], [-78, 8], [-84, 9], [-92, 14], [-105, 20], [-117, 32],
    [-125, 48], [-150, 60], [-168, 66],
  ],
  // Greenland
  [[-55, 60], [-42, 82], [-18, 81], [-22, 70], [-44, 60], [-55, 60]],
  // South America
  [
    [-78, 10], [-62, 10], [-50, 1], [-35, -6], [-39, -15], [-48, -28], [-58, -38],
    [-68, -54], [-74, -52], [-73, -38], [-71, -18], [-81, -5], [-78, 10],
  ],
  // Europe
  [
    [-9, 36], [-9, 43], [-2, 43], [-4, 48], [2, 51], [8, 55], [6, 61], [16, 69],
    [30, 70], [45, 68], [55, 58], [48, 45], [32, 46], [26, 40], [18, 40], [12, 42],
    [8, 44], [3, 42], [-5, 36], [-9, 36],
  ],
  // UK & Ireland
  [[-10, 51], [-6, 55], [-2, 58], [2, 53], [-5, 50], [-10, 51]],
  // Africa
  [
    [-6, 36], [10, 37], [25, 32], [33, 31], [43, 12], [51, 12], [41, -2], [40, -14],
    [33, -26], [20, -35], [15, -26], [12, -12], [9, 4], [2, 6], [-8, 4], [-17, 15],
    [-16, 24], [-6, 36],
  ],
  // Madagascar
  [[44, -25], [50, -12], [50, -18], [47, -25], [44, -25]],
  // Asia
  [
    [34, 36], [42, 42], [55, 58], [75, 72], [110, 75], [170, 66], [160, 54],
    [142, 52], [132, 42], [122, 38], [122, 30], [109, 20], [104, 2], [98, 8],
    [90, 22], [78, 8], [68, 23], [56, 25], [44, 14], [35, 30], [34, 36],
  ],
  // Japan
  [[130, 32], [136, 35], [141, 41], [145, 44], [139, 37], [130, 32]],
  // Indonesia / SE Islands
  [[96, 5], [106, -6], [116, -8], [126, -6], [118, 0], [104, 1], [96, 5]],
  // Australia
  [
    [114, -22], [130, -12], [142, -11], [153, -26], [149, -37], [138, -36],
    [126, -33], [115, -34], [114, -22],
  ],
  // New Zealand
  [[167, -46], [178, -37], [175, -41], [169, -46], [167, -46]],
];

const CONTINENT_PATHS = CONTINENT_POLYGONS.map((poly) =>
  poly
    .map(([lon, lat], i) => {
      const { x, y } = projectPoint(lon, lat);
      return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ') + ' Z',
);

export interface CountryMapPoint {
  countryCode: string;
  countryName: string;
  visits: number;
  uniqueVisitors: number;
  avgDurationSec: number;
  conversions: number;
  sharePercent: number;
}

interface WorldMapProps {
  countries: CountryMapPoint[];
  selectedCountry: string;
  onSelectCountry: (countryCode: string) => void;
}

export const GenuisWorldMap: React.FC<WorldMapProps> = ({
  countries,
  selectedCountry,
  onSelectCountry,
}) => {
  const [hovered, setHovered] = useState<CountryMapPoint | null>(null);

  const mappable = useMemo(() => {
    const maxVisits = Math.max(1, ...countries.map((c) => c.visits));
    return countries
      .filter((c) => COUNTRY_COORDS[c.countryCode])
      .map((c) => {
        const coords = COUNTRY_COORDS[c.countryCode];
        const pt = projectPoint(coords.lon, coords.lat);
        const radius = 5 + Math.sqrt(c.visits / maxVisits) * 14;
        return { ...c, x: pt.x, y: pt.y, radius };
      });
  }, [countries]);

  const unmappedCount = countries.filter((c) => !COUNTRY_COORDS[c.countryCode]).reduce((a, b) => a + b.visits, 0);

  return (
    <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Globe2 className="w-4 h-4 text-sky-600 dark:text-sky-400" />
          <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
            Carte Mondiale du Trafic Réel
          </h3>
        </div>
        <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
          {selectedCountry !== 'ALL' && (
            <button
              type="button"
              onClick={() => onSelectCountry('ALL')}
              className="font-semibold text-sky-600 dark:text-sky-400 hover:underline"
            >
              Réinitialiser filtre ({selectedCountry})
            </button>
          )}
          <span className="font-mono-tabular">
            {countries.length} pays détecté(s)
          </span>
        </div>
      </div>

      <div className="relative rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 overflow-hidden">
        <svg viewBox="0 0 900 430" className="w-full h-auto block select-none" role="img" aria-label="Carte mondiale des visites">
          {/* Latitude & Longitude Grid */}
          {[-60, -30, 0, 30, 60].map((lat) => {
            const { y } = projectPoint(0, lat);
            return (
              <line
                key={`lat-${lat}`}
                x1={0}
                y1={y}
                x2={900}
                y2={y}
                className="stroke-slate-200/70 dark:stroke-slate-800/70"
                strokeWidth={lat === 0 ? 1 : 0.6}
                strokeDasharray={lat === 0 ? undefined : '3 3'}
              />
            );
          })}
          {[-120, -60, 0, 60, 120].map((lon) => {
            const { x } = projectPoint(lon, 0);
            return (
              <line
                key={`lon-${lon}`}
                x1={x}
                y1={0}
                x2={x}
                y2={430}
                className="stroke-slate-200/70 dark:stroke-slate-800/70"
                strokeWidth={0.6}
                strokeDasharray="3 3"
              />
            );
          })}

          {/* Continents */}
          {CONTINENT_PATHS.map((d, idx) => (
            <path
              key={idx}
              d={d}
              className="fill-slate-200/85 dark:fill-slate-800 stroke-slate-300 dark:stroke-slate-700"
              strokeWidth={0.9}
              strokeLinejoin="round"
            />
          ))}

          {/* Live Country Traffic Markers */}
          {mappable.map((pt) => {
            const isSelected = selectedCountry === pt.countryCode;
            return (
              <g
                key={pt.countryCode}
                className="cursor-pointer"
                onMouseEnter={() => setHovered(pt)}
                onMouseLeave={() => setHovered(null)}
                onClick={() => onSelectCountry(isSelected ? 'ALL' : pt.countryCode)}
              >
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r={pt.radius * 1.45}
                  className={isSelected ? 'fill-emerald-500/25' : 'fill-sky-500/20'}
                />
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r={pt.radius}
                  className={
                    isSelected
                      ? 'fill-emerald-600 stroke-white dark:stroke-slate-950'
                      : 'fill-sky-600 hover:fill-emerald-500 stroke-white dark:stroke-slate-950'
                  }
                  strokeWidth={1.5}
                />
                <text
                  x={pt.x}
                  y={pt.y + 3}
                  textAnchor="middle"
                  className="fill-white text-[8px] font-bold font-mono pointer-events-none"
                >
                  {pt.countryCode}
                </text>
              </g>
            );
          })}
        </svg>

        {hovered && (
          <div className="absolute top-3 right-3 px-3 py-2 rounded-lg bg-slate-900/95 text-white text-xs shadow-lg border border-slate-700 pointer-events-none space-y-0.5">
            <div className="font-bold">
              {hovered.countryName} ({hovered.countryCode})
            </div>
            <div className="font-mono-tabular text-[11px] text-slate-300">
              {hovered.visits} visite(s) · {hovered.uniqueVisitors} visiteur(s) · {hovered.avgDurationSec}s moy.
            </div>
            <div className="font-mono-tabular text-[11px] text-emerald-400">
              {hovered.conversions} conversion(s) · {hovered.sharePercent}% du trafic
            </div>
          </div>
        )}

        {countries.length === 0 && (
          <div className="absolute inset-0 flex items-center justify-center bg-white/75 dark:bg-slate-950/75 text-xs text-slate-500 dark:text-slate-400 p-4 text-center">
            Aucune visite géolocalisée enregistrée sur cette fenêtre. Les points apparaîtront dès le premier visiteur réel.
          </div>
        )}
      </div>

      {countries.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs">
          {countries.slice(0, 8).map((c) => {
            const active = selectedCountry === c.countryCode;
            return (
              <button
                key={c.countryCode}
                type="button"
                onClick={() => onSelectCountry(active ? 'ALL' : c.countryCode)}
                className={`font-mono-tabular transition-colors ${
                  active
                    ? 'font-bold text-emerald-700 dark:text-emerald-400 underline'
                    : 'text-slate-600 dark:text-slate-300 hover:text-sky-600 dark:hover:text-sky-400'
                }`}
              >
                {c.countryName} ({c.countryCode}) : {c.visits} ({c.sharePercent}%)
              </button>
            );
          })}
          {unmappedCount > 0 && (
            <span className="text-slate-400 font-mono-tabular">Autres : {unmappedCount}</span>
          )}
        </div>
      )}
    </div>
  );
};

export const GenuisTimeSeriesChart: React.FC<{ buckets: SiteTimeBucket[] }> = ({ buckets }) => {
  const maxVal = Math.max(1, ...buckets.map((b) => Math.max(b.pageviews, b.actions)));

  return (
    <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <TrendingUp className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
            Courbe Temporelle : Pages Vues, Actions & Conversions
          </h3>
        </div>
        <div className="flex items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400">
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-xs bg-sky-600" /> Pages vues
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-xs bg-emerald-500" /> Actions
          </span>
        </div>
      </div>

      {buckets.length === 0 ? (
        <div className="py-12 text-center text-xs text-slate-500 dark:text-slate-400 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
          En attente d’événements temporels réels sur la période sélectionnée.
        </div>
      ) : (
        <div className="space-y-2">
          <div className="h-44 flex items-end gap-2 pt-4 px-2 border-b border-slate-200 dark:border-slate-800 overflow-x-auto">
            {buckets.slice(-16).map((b) => {
              const pvH = Math.max(4, Math.round((b.pageviews / maxVal) * 135));
              const actH = b.actions > 0 ? Math.max(4, Math.round((b.actions / maxVal) * 135)) : 0;
              return (
                <div
                  key={b.label}
                  className="flex-1 min-w-[28px] flex flex-col items-center justify-end gap-1 group"
                  title={`${b.label} : ${b.pageviews} vues · ${b.actions} actions · ${b.conversions} conv.`}
                >
                  <div className="w-full flex items-end justify-center gap-1 h-[140px]">
                    <div
                      style={{ height: `${pvH}px` }}
                      className="w-2.5 sm:w-3 rounded-t bg-sky-600 dark:bg-sky-500 transition-all group-hover:bg-sky-500"
                    />
                    {actH > 0 && (
                      <div
                        style={{ height: `${actH}px` }}
                        className="w-2 sm:w-2.5 rounded-t bg-emerald-500 transition-all"
                      />
                    )}
                  </div>
                  <span className="text-[10px] font-mono-tabular text-slate-500 dark:text-slate-400 pb-1">
                    {b.label}
                  </span>
                </div>
              );
            })}
          </div>
          <div className="flex flex-wrap gap-4 text-[11px] font-mono-tabular text-slate-500 dark:text-slate-400">
            <span>Total vues : {buckets.reduce((s, b) => s + b.pageviews, 0)}</span>
            <span>Actions trackées : {buckets.reduce((s, b) => s + b.actions, 0)}</span>
            <span>Conversions : {buckets.reduce((s, b) => s + b.conversions, 0)}</span>
          </div>
        </div>
      )}
    </div>
  );
};

export const GenuisFunnelCard: React.FC<{ funnel: SiteFunnelStep[] }> = ({ funnel }) => {
  return (
    <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
          Entonnoir de Conversion & Objectifs Réels
        </h3>
        <span className="text-[11px] text-slate-500 dark:text-slate-400">
          Mesuré session par session
        </span>
      </div>
      <div className="space-y-3">
        {funnel.map((step, idx) => (
          <div key={step.id} className="space-y-1">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-medium text-slate-800 dark:text-slate-200 truncate">{step.label}</span>
              <span className="font-mono-tabular font-semibold text-slate-900 dark:text-slate-100 shrink-0">
                {step.count} · {step.conversionRatePct}%
              </span>
            </div>
            <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div
                style={{ width: `${Math.max(step.count > 0 ? 3 : 0, step.conversionRatePct)}%` }}
                className={`h-full rounded-full transition-all duration-300 ${
                  idx === funnel.length - 1 ? 'bg-emerald-600' : 'bg-sky-600'
                }`}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export interface ComparatorBarItem {
  label: string;
  genuisValue: number;
  googleValue: number | null;
  unit?: string;
}

export const GenuisComparatorBarChart: React.FC<{
  title: string;
  googleLabel: string;
  items: ComparatorBarItem[];
}> = ({ title, googleLabel, items }) => {
  return (
    <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="font-semibold text-slate-800 dark:text-slate-200">{title}</span>
        <div className="flex items-center gap-3 text-[11px] text-slate-500">
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-xs bg-emerald-600" /> Genuis
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-xs bg-sky-500" /> {googleLabel}
          </span>
        </div>
      </div>

      <div className="space-y-2.5">
        {items.map((item) => {
          const gVal = item.genuisValue || 0;
          const oVal = item.googleValue ?? 0;
          const maxV = Math.max(1, gVal, oVal);
          const gPct = gVal > 0 ? Math.max(4, Math.round((gVal / maxV) * 100)) : 0;
          const oPct = item.googleValue !== null && oVal > 0 ? Math.max(4, Math.round((oVal / maxV) * 100)) : 0;
          return (
            <div key={item.label} className="space-y-1 text-[11px]">
              <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                <span>{item.label}</span>
                <span className="font-mono-tabular">
                  {gVal}
                  {item.unit || ''} vs {item.googleValue !== null ? `${oVal}${item.unit || ''}` : '—'}
                </span>
              </div>
              <div className="space-y-1">
                <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                  <div className="h-full rounded-full bg-emerald-600 transition-all duration-300" style={{ width: `${gPct}%` }} />
                </div>
                <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                  <div className="h-full rounded-full bg-sky-500 transition-all duration-300" style={{ width: `${oPct}%` }} />
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

