import React from 'react';
import { Activity, Check, Cpu, Lock, ShieldCheck, Sparkles } from 'lucide-react';

export const HeroAnimatedScene: React.FC = () => {
  return (
    <div className="rounded-2xl overflow-hidden border border-slate-200/90 dark:border-slate-800 bg-slate-950 shadow-2xl group">
      {/* Exact 1376x768 panoramic frame so 100% of the illustration shows on desktop & mobile */}
      <div className="relative w-full aspect-[1376/768] overflow-hidden bg-slate-950">
        <img
          src="/images/hero_ai_workforce.webp"
          srcSet="/images/hero_ai_workforce-640.webp 640w, /images/hero_ai_workforce.webp 1280w"
          sizes="(max-width: 1024px) 100vw, 50vw"
          alt="Équipe autonome d'agents et collaborateurs IA remplaçant les fonctions traditionnelles"
          width={1280}
          height={714}
          fetchPriority="high"
          decoding="async"
          referrerPolicy="no-referrer"
          className="w-full h-full object-contain transition-transform duration-700 group-hover:scale-[1.015]"
        />

        {/* 1. Left Holographic Financial Advisor & Curved Analytics Screen */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-[15%] top-[27%] w-[21%] h-[42%] mix-blend-screen"
        >
          {/* Breathing cyan aura around hologram agent */}
          <div className="absolute -left-2 bottom-0 w-2/3 h-5/6 rounded-full bg-cyan-400/20 blur-xl animate-orbit-pulse" />
          {/* Virtual screen scan beam */}
          <div className="absolute right-0 top-[10%] w-[68%] h-[58%] overflow-hidden rounded-lg border border-cyan-400/30 animate-holo-flicker">
            <div className="w-full h-6 bg-gradient-to-b from-transparent via-cyan-300/35 to-transparent animate-holo-scan" />
            <svg viewBox="0 0 120 60" className="w-full h-full opacity-80">
              <path
                d="M6 48 L26 38 L44 42 L68 24 L90 28 L114 10"
                fill="none"
                stroke="#38bdf8"
                strokeWidth="2"
                className="animate-dash-flow"
              />
              <circle cx="68" cy="24" r="2.8" fill="#34d399" className="animate-ping" />
              <circle cx="114" cy="10" r="2.8" fill="#38bdf8" />
            </svg>
          </div>
        </div>

        {/* 2. Center Autonomous Operators & Dual Monitors */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-[36%] top-[43%] w-[26%] h-[30%] mix-blend-screen"
        >
          <div className="absolute left-[18%] top-[12%] w-[36%] h-[55%] rounded border border-sky-400/25 overflow-hidden animate-holo-flicker">
            <div className="w-full h-4 bg-gradient-to-b from-transparent via-sky-300/30 to-transparent animate-holo-scan" />
          </div>
          {/* Live neural pulse linking center desk & hologram */}
          <svg viewBox="0 0 160 70" className="w-full h-full opacity-75">
            <path
              d="M15 45 Q 80 8 148 32"
              fill="none"
              stroke="#60a5fa"
              strokeWidth="1.5"
              className="animate-dash-flow"
            />
            <circle cx="88" cy="24" r="3" fill="#38bdf8" className="animate-pulse" />
          </svg>
        </div>

        {/* 3. Right Automated Workflows Wall + Holographic Doctor & Medical Screen */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-[68%] top-[24%] w-[28%] h-[54%] mix-blend-screen"
        >
          {/* Workflow wall live beam */}
          <div className="absolute left-[4%] top-0 w-[62%] h-[42%] rounded-md overflow-hidden border border-sky-300/25 animate-holo-flicker">
            <div className="w-full h-5 bg-gradient-to-b from-transparent via-indigo-300/30 to-transparent animate-holo-scan" />
          </div>
          {/* Medical hologram aura & ECG wave */}
          <div className="absolute right-0 bottom-[2%] w-[72%] h-[68%] rounded-xl overflow-hidden">
            <div className="absolute inset-0 bg-emerald-400/15 blur-xl rounded-full animate-orbit-pulse" />
            <div className="absolute right-[4%] top-[14%] w-[64%] h-[46%] rounded-md border border-emerald-400/35 overflow-hidden animate-holo-flicker">
              <svg viewBox="0 0 120 50" className="w-full h-full opacity-85">
                <path
                  d="M4 28 L26 28 L34 14 L42 39 L52 10 L62 32 L72 28 L116 28"
                  fill="none"
                  stroke="#34d399"
                  strokeWidth="1.8"
                  className="animate-dash-flow"
                />
              </svg>
            </div>
          </div>
        </div>

        {/* Compact Top-Right Live Telemetry HUD Pill (translucent dark-navy glass) */}
        <div className="absolute top-2.5 right-2.5 sm:top-3 sm:right-3 px-2.5 py-1 rounded-lg bg-slate-950/40 backdrop-blur-md border border-sky-400/35 text-[10px] sm:text-[11px] font-semibold text-sky-200 flex items-center gap-2 shadow-lg">
          <span className="relative flex h-2 w-2">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
            <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-400" />
          </span>
          <span>Agents IA Opérationnels Actifs</span>
        </div>

        {/* Translucent Dark-Navy HUD Caption Overlay over bottom edge so illustration shines through */}
        <div className="absolute inset-x-0 bottom-0 z-10 px-3.5 sm:px-5 py-2.5 sm:py-3 bg-slate-950/35 bg-gradient-to-t from-slate-950/55 via-slate-950/35 to-slate-950/20 backdrop-blur-md border-t border-white/15 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 sm:gap-3 text-white">
          <div className="space-y-0.5 min-w-0">
            <div className="text-[11px] sm:text-xs font-semibold text-sky-300 flex items-center gap-1.5 drop-shadow-sm">
              <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span>Remplacement & Automatisation Intelligente</span>
            </div>
            <p className="text-[10px] sm:text-xs text-slate-100/90 leading-snug line-clamp-2 drop-shadow-sm">
              Organigrammes complets, délégations autonomes et contrôle humain garanti sur chaque validation sensible.
            </p>
          </div>
          <div className="hidden sm:flex items-center gap-1.5 text-[10px] font-mono-tabular text-cyan-200 shrink-0 px-2.5 py-1 rounded-md bg-slate-950/35 backdrop-blur-sm border border-white/15">
            <Activity className="w-3 h-3 text-emerald-400 animate-pulse" />
            <span>FLUX TEMPS RÉEL</span>
          </div>
        </div>
      </div>
    </div>
  );
};

export const WorldProfessionsAnimatedScene: React.FC = () => {
  return (
    <div className="relative rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-950 aspect-[1376/768] shadow-xl group">
      <img
        src="/images/ai_world_professions.webp"
        alt="Centre d’opérations mondial où des agents IA spécialisés remplacent les fonctions traditionnelles en médecine, finance, ingénierie et droit"
        width={1100}
        height={614}
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        className="w-full h-full object-contain transition-transform duration-700 group-hover:scale-[1.02]"
      />
      {/* Animated global network flow & holographic screen scan */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 mix-blend-screen">
        <div className="absolute inset-x-[12%] top-[12%] h-[58%] overflow-hidden">
          <div className="w-full h-7 bg-gradient-to-b from-transparent via-sky-400/25 to-transparent animate-holo-scan" />
        </div>
        <svg viewBox="0 0 400 220" className="w-full h-full opacity-75">
          <path
            d="M48 120 Q 130 45 200 96 T 348 88"
            fill="none"
            stroke="#38bdf8"
            strokeWidth="1.6"
            className="animate-dash-flow"
          />
          <path
            d="M72 150 Q 190 90 318 145"
            fill="none"
            stroke="#34d399"
            strokeWidth="1.4"
            className="animate-dash-flow"
          />
          <circle cx="96" cy="92" r="4" fill="#38bdf8" className="animate-ping" />
          <circle cx="204" cy="94" r="4" fill="#a78bfa" className="animate-pulse" />
          <circle cx="312" cy="108" r="4" fill="#34d399" className="animate-ping" />
        </svg>
      </div>
      <div className="absolute bottom-3 left-3 px-2.5 py-1 rounded-md bg-slate-950/40 backdrop-blur-md border border-sky-400/35 text-[10px] font-mono-tabular text-sky-200 flex items-center gap-1.5">
        <Sparkles className="w-3 h-3 text-cyan-400 animate-pulse" />
        <span>199+ MÉTIERS MONDIAUX SYNCHRONISÉS</span>
      </div>
    </div>
  );
};

export const PedagogyAnimatedScene: React.FC = () => {
  return (
    <div className="relative aspect-[1200/896] bg-slate-950 overflow-hidden group">
      <img
        src="/images/ai_pedagogy_tutor.webp"
        alt="Agent répétiteur IA holographique accompagnant un élève avec modélisation 3D et pédagogie socratique"
        width={960}
        height={717}
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        className="w-full h-full object-contain group-hover:scale-[1.03] transition-transform duration-700"
      />
      {/* Floating hologram aura + interactive geometry wave */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 mix-blend-screen">
        <div className="absolute left-[18%] top-[14%] w-[44%] h-[56%] rounded-full bg-cyan-400/20 blur-2xl animate-orbit-pulse" />
        <div className="absolute right-[10%] top-[20%] w-[36%] h-[42%] rounded-xl border border-sky-400/25 overflow-hidden animate-holo-float">
          <div className="w-full h-5 bg-gradient-to-b from-transparent via-cyan-300/35 to-transparent animate-holo-scan" />
          <svg viewBox="0 0 120 90" className="w-full h-full opacity-80">
            <polygon
              points="60,12 104,72 16,72"
              fill="none"
              stroke="#38bdf8"
              strokeWidth="1.6"
              className="animate-dash-flow"
            />
            <circle cx="60" cy="48" r="14" fill="none" stroke="#34d399" strokeWidth="1.4" className="animate-orbit-pulse" />
          </svg>
        </div>
      </div>
      <div className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-md bg-slate-950/40 border border-emerald-400/35 text-[10px] font-semibold text-emerald-200 flex items-center gap-1.5 backdrop-blur-md">
        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
        <span>Tuteur Socratique Live</span>
      </div>
    </div>
  );
};

export const StudioEngineeringAnimatedScene: React.FC = () => {
  return (
    <div className="relative aspect-[1200/896] bg-slate-950 overflow-hidden group">
      <img
        src="/images/ai_studio_engineering.webp"
        alt="Poste de travail autonome d'ingénierie et création IA générant code, diffs, architectures 3D et médias"
        width={960}
        height={717}
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        className="w-full h-full object-contain group-hover:scale-[1.03] transition-transform duration-700"
      />
      {/* Animated code & 3D render screens */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 mix-blend-screen">
        <div className="absolute left-[14%] top-[18%] w-[34%] h-[40%] rounded-lg border border-indigo-400/30 overflow-hidden animate-holo-flicker">
          <div className="w-full h-5 bg-gradient-to-b from-transparent via-indigo-300/35 to-transparent animate-holo-scan" />
        </div>
        <div className="absolute right-[12%] top-[16%] w-[36%] h-[44%] rounded-lg border border-cyan-400/30 overflow-hidden animate-holo-float">
          <svg viewBox="0 0 120 90" className="w-full h-full opacity-80">
            <rect x="18" y="18" width="84" height="54" rx="6" fill="none" stroke="#818cf8" strokeWidth="1.4" className="animate-dash-flow" />
            <path d="M26 56 L48 38 L68 48 L94 26" fill="none" stroke="#22d3ee" strokeWidth="1.8" className="animate-dash-flow" />
          </svg>
        </div>
        <div className="absolute left-[40%] bottom-[18%] w-[24%] h-[34%] rounded-full bg-indigo-500/20 blur-xl animate-orbit-pulse" />
      </div>
      <div className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-md bg-slate-950/40 border border-indigo-400/35 text-[10px] font-semibold text-indigo-200 flex items-center gap-1.5 backdrop-blur-md">
        <Cpu className="w-3 h-3 text-cyan-400 animate-[spin_8s_linear_infinite]" />
        <span>Studio & Diff Temps Réel</span>
      </div>
    </div>
  );
};

export const SecurityVaultAnimatedScene: React.FC = () => {
  return (
    <div className="rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-950 shadow-xl group">
      <div className="relative aspect-[1200/896] bg-slate-950 overflow-hidden">
        <img
          src="/images/sovereignty_defense_vault.webp"
          alt="Poste de cybersécurité souveraine avec portail de validation humaine biométrique"
          width={960}
          height={717}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          className="w-full h-full object-contain group-hover:scale-[1.02] transition-transform duration-700"
        />
        {/* Biometric scan & encrypted pulse */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 mix-blend-screen">
          <div className="absolute inset-x-[15%] top-[14%] h-[62%] overflow-hidden">
            <div className="w-full h-6 bg-gradient-to-b from-transparent via-emerald-400/30 to-transparent animate-holo-scan" />
          </div>
          <div className="absolute left-1/2 top-[44%] -translate-x-1/2 -translate-y-1/2 w-32 h-32 rounded-full border border-emerald-400/40 animate-orbit-pulse" />
          <div className="absolute left-1/2 top-[44%] -translate-x-1/2 -translate-y-1/2 w-44 h-44 rounded-full border border-sky-400/25 animate-[ping_4s_cubic-bezier(0,0,0.2,1)_infinite]" />
        </div>
        <div className="absolute top-2.5 right-2.5 sm:top-3 sm:right-3 px-2.5 py-1 rounded-md bg-slate-950/40 border border-emerald-400/35 text-[10px] font-mono-tabular text-emerald-200 flex items-center gap-1.5 backdrop-blur-md">
          <Lock className="w-3 h-3 text-emerald-400 animate-pulse" />
          <span>CHIFFREMENT & 2FA ACTIF</span>
        </div>

        {/* Translucent Dark-Navy Caption Overlay over bottom edge so biometric vault shows through */}
        <div className="absolute inset-x-0 bottom-0 z-10 px-3.5 sm:px-4 py-2.5 sm:py-3 bg-slate-950/35 bg-gradient-to-t from-slate-950/55 via-slate-950/35 to-slate-950/20 backdrop-blur-md border-t border-white/15 text-white">
          <div className="text-[11px] sm:text-xs font-semibold text-sky-300 flex items-center gap-1.5 drop-shadow-sm">
            <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>Contrôle humain obligatoire & Souveraineté</span>
          </div>
          <p className="text-[10px] sm:text-[11px] text-slate-100/90 mt-0.5 leading-snug line-clamp-2 drop-shadow-sm">
            Chaque action critique nécessite un accord explicite d’un superviseur avant exécution.
          </p>
        </div>
      </div>
    </div>
  );
};
