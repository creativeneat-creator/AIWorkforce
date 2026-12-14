import React, { useMemo, useState } from 'react';
import {
  WORLD_CONTINENTS,
  WORLD_COUNTRIES,
  WORLD_COUNTRIES_BY_CONTINENT,
  findCountrySpec,
  type WorldContinent,
} from '../shared/worldCountries';

interface CountrySelectProps {
  value: string;
  onChange: (code: string) => void;
  className?: string;
  showCurrency?: boolean;
  showContinentFilter?: boolean;
  continentSelectClassName?: string;
}

export const CountrySelect: React.FC<CountrySelectProps> = ({
  value,
  onChange,
  className = 'w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100',
  showCurrency = true,
  showContinentFilter = false,
  continentSelectClassName = 'px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 text-xs font-medium',
}) => {
  const matchedSpec = useMemo(() => findCountrySpec(value), [value]);
  const [continentFilter, setContinentFilter] = useState<'ALL' | WorldContinent>('ALL');

  const countryInList = Boolean(matchedSpec);
  const effectiveValue = matchedSpec?.code || value;

  const visibleContinents = useMemo(
    () =>
      continentFilter === 'ALL'
        ? WORLD_CONTINENTS
        : WORLD_CONTINENTS.filter((c) => c === continentFilter),
    [continentFilter],
  );

  // If user chose a continent filter that excludes the currently selected country, still keep it selectable
  const selectedExcludedByFilter =
    Boolean(matchedSpec) &&
    continentFilter !== 'ALL' &&
    matchedSpec!.continent !== continentFilter;

  return (
    <div className={showContinentFilter ? 'flex flex-col sm:flex-row gap-2' : 'w-full'}>
      {showContinentFilter && (
        <select
          aria-label="Filtrer par continent"
          value={continentFilter}
          onChange={(e) => setContinentFilter(e.target.value as 'ALL' | WorldContinent)}
          className={continentSelectClassName}
        >
          <option value="ALL">Tous continents ({WORLD_COUNTRIES.length} pays)</option>
          {WORLD_CONTINENTS.map((cont) => (
            <option key={cont} value={cont}>
              {cont} ({WORLD_COUNTRIES_BY_CONTINENT[cont].length})
            </option>
          ))}
        </select>
      )}
      <select
        value={effectiveValue}
        onChange={(e) => onChange(e.target.value)}
        className={className}
      >
        {!countryInList && value && <option value={value}>{value}</option>}
        {selectedExcludedByFilter && matchedSpec && (
          <option value={matchedSpec.code}>
            {matchedSpec.name} ({matchedSpec.code}
            {showCurrency ? ` · ${matchedSpec.currency}` : ''})
          </option>
        )}
        {visibleContinents.map((cont) => (
          <optgroup
            key={cont}
            label={`${cont} (${WORLD_COUNTRIES_BY_CONTINENT[cont].length} pays)`}
          >
            {WORLD_COUNTRIES_BY_CONTINENT[cont].map((c) => (
              <option key={c.code} value={c.code}>
                {c.name} ({c.code}
                {showCurrency ? ` · ${c.currency}` : ''})
              </option>
            ))}
          </optgroup>
        ))}
      </select>
    </div>
  );
};
