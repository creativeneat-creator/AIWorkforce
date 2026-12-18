import React from 'react';
import { Coins, Globe, MapPin } from 'lucide-react';
import type { SupportedLanguage } from '../shared/types';
import { CONTINENTAL_LANGUAGES } from '../lib/i18n';
import {
  CURRENCY_CATALOG,
  getCountryLanguagePack,
  type SupportedCurrency,
} from '../lib/localeCurrency';

interface LocaleCurrencySelectorProps {
  language: SupportedLanguage;
  currency: SupportedCurrency;
  detectedCountryLabel?: string;
  countryLanguages?: SupportedLanguage[];
  onChangeLanguage: (lang: SupportedLanguage) => void;
  onChangeCurrency: (curr: SupportedCurrency) => void;
  onResetAuto?: () => void;
  compact?: boolean;
}

export const LocaleCurrencySelector: React.FC<LocaleCurrencySelectorProps> = ({
  language,
  currency,
  detectedCountryLabel,
  countryLanguages,
  onChangeLanguage,
  onChangeCurrency,
  onResetAuto,
}) => {
  const currentCurrency = CURRENCY_CATALOG[currency] || CURRENCY_CATALOG.XOF;
  const localPackCodes =
    countryLanguages && countryLanguages.length >= 4
      ? countryLanguages
      : getCountryLanguagePack(detectedCountryLabel);
  const localSet = new Set<SupportedLanguage>(localPackCodes);
  const localOptions = localPackCodes
    .map((code) => CONTINENTAL_LANGUAGES.find((l) => l.code === code))
    .filter((item): item is (typeof CONTINENTAL_LANGUAGES)[number] => Boolean(item));
  const globalOptions = CONTINENTAL_LANGUAGES.filter((l) => !localSet.has(l.code));

  return (
    <div className="flex items-center gap-1.5 sm:gap-2">
      {/* Icon-Only Language Selector prioritizing 4+ languages for detected country */}
      <div
        title={`Changer la langue (active : ${language.toUpperCase()} · ${localOptions.length} langues locales pour ${detectedCountryLabel || 'votre pays'})`}
        className="relative inline-flex items-center justify-center p-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 hover:border-sky-500/60 hover:bg-slate-100 dark:hover:bg-slate-800 text-sky-600 dark:text-sky-400 transition-colors shadow-xs cursor-pointer group"
      >
        <Globe className="w-4 h-4 shrink-0 group-hover:scale-110 transition-transform" />
        <select
          aria-label="Choisir la langue"
          data-no-translate="true"
          value={language}
          onChange={(e) => onChangeLanguage(e.target.value as SupportedLanguage)}
          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
        >
          <optgroup
            label={`Langues locales — ${detectedCountryLabel || 'Pays actif'} (${localOptions.length})`}
            data-no-translate="true"
          >
            {localOptions.map((opt) => (
              <option
                key={`local-${opt.code}`}
                value={opt.code}
                data-no-translate="true"
                className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 py-1 font-semibold"
              >
                {opt.code.toUpperCase()} · {opt.label}
              </option>
            ))}
          </optgroup>
          <optgroup label="Toutes les langues du monde" data-no-translate="true">
            {globalOptions.map((opt) => (
              <option
                key={`global-${opt.code}`}
                value={opt.code}
                data-no-translate="true"
                className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 py-1"
              >
                {opt.code.toUpperCase()} · {opt.label}
              </option>
            ))}
          </optgroup>
        </select>
      </div>

      {/* Currency Selector with Sign */}
      <div
        title={`Changer la devise (active : ${currentCurrency.symbol} - ${currentCurrency.label})`}
        className="relative inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 hover:border-emerald-500/60 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shadow-xs cursor-pointer group"
      >
        <Coins className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
        <span data-no-translate="true" className="text-xs font-bold text-slate-800 dark:text-slate-100">
          {currentCurrency.symbol}
        </span>
        <select
          aria-label="Choisir la devise"
          data-no-translate="true"
          value={currency}
          onChange={(e) => onChangeCurrency(e.target.value as SupportedCurrency)}
          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
        >
          {(Object.keys(CURRENCY_CATALOG) as SupportedCurrency[]).map((code) => {
            const spec = CURRENCY_CATALOG[code];
            return (
              <option
                key={code}
                value={code}
                data-no-translate="true"
                className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 py-1"
              >
                {spec.symbol} · {spec.label}
              </option>
            );
          })}
        </select>
      </div>

      {/* Icon-Only Detected Country/Zone Button */}
      {onResetAuto && (
        <button
          type="button"
          onClick={onResetAuto}
          title={`Zone géographique détectée : ${detectedCountryLabel || 'Bénin'} (${currentCurrency.symbol}) · Cliquer pour réinitialiser`}
          className="relative inline-flex items-center justify-center p-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 hover:bg-slate-100 dark:hover:bg-slate-800 hover:border-sky-500/60 text-slate-600 dark:text-slate-300 hover:text-sky-600 dark:hover:text-sky-400 transition-colors shadow-xs group"
        >
          <MapPin className="w-4 h-4 text-sky-500 shrink-0 group-hover:scale-110 transition-transform" />
        </button>
      )}
    </div>
  );
};
