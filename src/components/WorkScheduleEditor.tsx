import React from 'react';
import { CalendarClock, Clock } from 'lucide-react';
import type { WorkSchedulePreset } from '../shared/types';

const WEEK_DAYS = [
  { id: 'mon', label: 'Lun' },
  { id: 'tue', label: 'Mar' },
  { id: 'wed', label: 'Mer' },
  { id: 'thu', label: 'Jeu' },
  { id: 'fri', label: 'Ven' },
  { id: 'sat', label: 'Sam' },
  { id: 'sun', label: 'Dim' },
];

const COUNTRY_DEFAULT_TIMEZONE: Record<string, string> = {
  BJ: 'Africa/Porto-Novo',
  CI: 'Africa/Abidjan',
  SN: 'Africa/Dakar',
  TG: 'Africa/Lome',
  CM: 'Africa/Douala',
  BF: 'Africa/Ouagadougou',
  ML: 'Africa/Bamako',
  NE: 'Africa/Niamey',
  GA: 'Africa/Libreville',
  CD: 'Africa/Kinshasa',
  CG: 'Africa/Brazzaville',
  MA: 'Africa/Casablanca',
  TN: 'Africa/Tunis',
  DZ: 'Africa/Algiers',
  FR: 'Europe/Paris',
  BE: 'Europe/Brussels',
  CH: 'Europe/Zurich',
  CA: 'America/Toronto',
  US: 'America/New_York',
  GB: 'Europe/London',
};

const COMMON_TIMEZONES = [
  'Africa/Porto-Novo',
  'Africa/Abidjan',
  'Africa/Dakar',
  'Africa/Lome',
  'Africa/Douala',
  'Africa/Casablanca',
  'Europe/Paris',
  'Europe/Brussels',
  'Europe/Zurich',
  'Europe/London',
  'America/Toronto',
  'America/New_York',
  'UTC',
];

export function resolveCountryDefaultTimezone(countryCode?: string): string {
  const cc = (countryCode || '').trim().toUpperCase();
  return COUNTRY_DEFAULT_TIMEZONE[cc] || 'Europe/Paris';
}

interface WorkScheduleEditorProps {
  value: WorkSchedulePreset;
  onChange: (next: WorkSchedulePreset) => void;
  countryCode?: string;
  compact?: boolean;
  title?: string;
}

export const WorkScheduleEditor: React.FC<WorkScheduleEditorProps> = ({
  value,
  onChange,
  countryCode,
  compact = false,
  title = 'Horaires de travail & disponibilité de l’agent',
}) => {
  const tzDatalistId = React.useId();
  const suggestedTz = resolveCountryDefaultTimezone(countryCode);

  const toggleDay = (dayId: string) => {
    const exists = value.workDays.includes(dayId);
    const nextDays = exists
      ? value.workDays.filter((d) => d !== dayId)
      : WEEK_DAYS.map((w) => w.id).filter((id) => id === dayId || value.workDays.includes(id));
    onChange({
      ...value,
      workDays: nextDays.length > 0 ? nextDays : [dayId],
    });
  };

  const applyPreset = (
    preset: 'office' | 'tutor_evening' | 'six_days' | 'continuous',
  ) => {
    const tz = suggestedTz || value.timezone || 'Europe/Paris';
    if (preset === 'office') {
      onChange({
        timezone: tz,
        workDays: ['mon', 'tue', 'wed', 'thu', 'fri'],
        startTime: '08:30',
        endTime: '17:30',
        breakStart: '12:30',
        breakEnd: '13:30',
        availabilityMode: 'business_hours',
      });
    } else if (preset === 'tutor_evening') {
      onChange({
        timezone: tz,
        workDays: ['mon', 'tue', 'wed', 'thu', 'fri', 'sat'],
        startTime: '15:00',
        endTime: '20:30',
        breakStart: '18:00',
        breakEnd: '18:15',
        availabilityMode: 'business_hours',
      });
    } else if (preset === 'six_days') {
      onChange({
        timezone: tz,
        workDays: ['mon', 'tue', 'wed', 'thu', 'fri', 'sat'],
        startTime: '08:00',
        endTime: '18:30',
        breakStart: '12:30',
        breakEnd: '13:30',
        availabilityMode: 'business_hours',
      });
    } else {
      onChange({
        timezone: tz,
        workDays: ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'],
        startTime: '00:00',
        endTime: '23:59',
        breakStart: '',
        breakEnd: '',
        availabilityMode: 'continuous',
      });
    }
  };

  return (
    <div
      className={`rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/50 ${
        compact ? 'p-3.5 space-y-3' : 'p-4 space-y-3.5'
      }`}
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <CalendarClock className="w-4 h-4 text-sky-700 dark:text-sky-400 shrink-0" />
          <div>
            <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
              {title}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono-tabular">
              {value.workDays.length}j/sem · {value.startTime}–{value.endTime}
              {value.breakStart && value.breakEnd ? ` (pause ${value.breakStart}–${value.breakEnd})` : ''}
              {' · '}
              {value.timezone}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            onClick={() => applyPreset('office')}
            className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-[10px] font-medium text-slate-700 dark:text-slate-300"
          >
            Lun–Ven 8h30–17h30
          </button>
          <button
            type="button"
            onClick={() => applyPreset('tutor_evening')}
            className="px-2 py-1 rounded border border-sky-300 dark:border-sky-800 bg-sky-50 dark:bg-sky-950/40 hover:bg-sky-100 dark:hover:bg-sky-900/50 text-[10px] font-medium text-sky-800 dark:text-sky-300"
          >
            Soutien scolaire 15h–20h30
          </button>
          <button
            type="button"
            onClick={() => applyPreset('continuous')}
            className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-[10px] font-medium text-slate-700 dark:text-slate-300"
          >
            24h/7j continu
          </button>
        </div>
      </div>

      {/* Days of week */}
      <div>
        <div className="text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1.5">
          Jours de service actifs
        </div>
        <div className="flex flex-wrap gap-1.5">
          {WEEK_DAYS.map((wd) => {
            const active = value.workDays.includes(wd.id);
            return (
              <button
                key={wd.id}
                type="button"
                onClick={() => toggleDay(wd.id)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors ${
                  active
                    ? 'bg-sky-700 border-sky-700 text-white'
                    : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:border-slate-400'
                }`}
              >
                {wd.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Time slots, break, mode, timezone */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
        <div>
          <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
            Début de service
          </label>
          <input
            type="time"
            value={value.startTime}
            onChange={(e) => onChange({ ...value, startTime: e.target.value })}
            className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 font-mono-tabular"
          />
        </div>
        <div>
          <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
            Fin de service
          </label>
          <input
            type="time"
            value={value.endTime}
            onChange={(e) => onChange({ ...value, endTime: e.target.value })}
            className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 font-mono-tabular"
          />
        </div>
        <div>
          <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
            Pause début
          </label>
          <input
            type="time"
            value={value.breakStart || ''}
            onChange={(e) => onChange({ ...value, breakStart: e.target.value })}
            className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 font-mono-tabular"
          />
        </div>
        <div>
          <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
            Pause fin
          </label>
          <input
            type="time"
            value={value.breakEnd || ''}
            onChange={(e) => onChange({ ...value, breakEnd: e.target.value })}
            className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 font-mono-tabular"
          />
        </div>
        <div>
          <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
            Mode de présence
          </label>
          <select
            value={value.availabilityMode}
            onChange={(e) =>
              onChange({
                ...value,
                availabilityMode: e.target.value as WorkSchedulePreset['availabilityMode'],
              })
            }
            className="w-full px-2 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
          >
            <option value="business_hours">Heures configurées</option>
            <option value="continuous">Continu 24/7</option>
            <option value="on_demand">À la demande</option>
            <option value="scheduled_only">Missions planifiées</option>
          </select>
        </div>
        <div>
          <label className="flex items-center justify-between text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
            <span className="inline-flex items-center gap-1">
              <Clock className="w-3 h-3" /> Fuseau
            </span>
            {suggestedTz && value.timezone !== suggestedTz && (
              <button
                type="button"
                onClick={() => onChange({ ...value, timezone: suggestedTz })}
                className="text-[10px] text-sky-700 dark:text-sky-400 hover:underline font-normal"
              >
                {suggestedTz.split('/')[1]?.replace('_', ' ') || suggestedTz}
              </button>
            )}
          </label>
          <input
            type="text"
            list={tzDatalistId}
            value={value.timezone}
            onChange={(e) => onChange({ ...value, timezone: e.target.value })}
            placeholder={suggestedTz}
            className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
          />
          <datalist id={tzDatalistId}>
            {Array.from(new Set([suggestedTz, ...COMMON_TIMEZONES])).map((tz) => (
              <option key={tz} value={tz} />
            ))}
          </datalist>
        </div>
      </div>
    </div>
  );
};
