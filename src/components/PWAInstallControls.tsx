import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  ChevronRight,
  Download,
  ExternalLink,
  Laptop,
  Monitor,
  Share,
  Smartphone,
  Terminal,
  WifiOff,
  X,
} from 'lucide-react';
import type { AppInstallerEntry, AppInstallerPlatform } from '../shared/types';
import { usePWAInstall, type DetectedClientPlatform } from '../hooks/usePWAInstall';
import { useBodyScrollLock } from '../lib/scrollLock';

function formatBytes(bytes?: number): string | null {
  if (!bytes || !Number.isFinite(bytes) || bytes <= 0) return null;
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} Mo`;
}

function getConfiguredInstaller(
  appInstallers: Partial<Record<AppInstallerPlatform, AppInstallerEntry>> | undefined,
  platform: AppInstallerPlatform,
): AppInstallerEntry | null {
  const entry = appInstallers?.[platform];
  if (!entry) return null;
  if (entry.mode === 'uploaded_file' && (entry.fileUrl || entry.fileName)) return entry;
  if (entry.mode === 'external_url' && entry.externalUrl?.trim()) return entry;
  return null;
}

export const OfflineIndicator: React.FC = () => {
  const { isOnline } = usePWAInstall();
  if (isOnline) return null;
  return (
    <div
      role="status"
      className="fixed bottom-20 lg:bottom-5 left-4 z-[90] inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-amber-500/40 bg-amber-950/90 text-amber-100 text-xs font-medium shadow-lg backdrop-blur-md"
    >
      <WifiOff className="w-3.5 h-3.5 text-amber-400 shrink-0" />
      <span>Mode hors ligne · Données consultables localement</span>
    </div>
  );
};

export const PWAInstallButton: React.FC<{
  compact?: boolean;
  appInstallers?: Partial<Record<AppInstallerPlatform, AppInstallerEntry>>;
  onOpenAppsHub?: () => void;
}> = ({ compact = false, appInstallers, onOpenAppsHub }) => {
  const { platform, canInstallNatively, isInstalled, isIOS, promptInstall } = usePWAInstall();
  const [showIosGuide, setShowIosGuide] = useState(false);
  const [justInstalled, setJustInstalled] = useState(false);

  const customForDetected = getConfiguredInstaller(appInstallers, platform);

  if ((isInstalled || justInstalled) && !customForDetected) {
    if (compact) return null;
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
        <Check className="w-3.5 h-3.5" />
        Application installée
      </span>
    );
  }

  const handleClick = async () => {
    if (customForDetected) {
      if (onOpenAppsHub) {
        onOpenAppsHub();
        return;
      }
      const dlUrl =
        customForDetected.mode === 'external_url' && customForDetected.externalUrl
          ? customForDetected.externalUrl
          : `/api/site/installers/${platform}/download`;
      const a = document.createElement('a');
      a.href = dlUrl;
      a.download = customForDetected.fileName || '';
      document.body.appendChild(a);
      a.click();
      a.remove();
      return;
    }
    if (canInstallNatively) {
      const ok = await promptInstall();
      if (ok) setJustInstalled(true);
      return;
    }
    if (isIOS) {
      setShowIosGuide(true);
      return;
    }
    onOpenAppsHub?.();
  };

  const platformBadge =
    platform === 'windows'
      ? 'Windows'
      : platform === 'macos'
        ? 'macOS'
        : platform === 'android'
          ? 'Android'
          : platform === 'ios'
            ? 'iOS'
            : 'Linux';

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={
          compact
            ? 'inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-sky-200 dark:border-sky-800 bg-sky-50 dark:bg-sky-950/50 hover:bg-sky-100 dark:hover:bg-sky-900/60 text-sky-800 dark:text-sky-200 text-xs font-semibold transition-colors whitespace-nowrap'
            : 'inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-sky-500 text-slate-800 dark:text-slate-100 text-xs font-semibold transition-colors whitespace-nowrap'
        }
      >
        <Download className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
        <span>
          {customForDetected
            ? compact
              ? `App ${platformBadge}`
              : `Télécharger pour ${platformBadge}`
            : canInstallNatively
              ? 'Installer l’App'
              : compact
                ? 'Apps PC & Mobile'
                : 'Télécharger PC & Mobile'}
        </span>
      </button>

      {showIosGuide &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[130] bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Installer sur iPhone ou iPad"
            onClick={() => setShowIosGuide(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4 shadow-2xl"
            >
              <div className="flex items-center justify-between">
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                  Installer sur iPhone / iPad
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIosGuide(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <ol className="space-y-2.5 text-sm text-slate-700 dark:text-slate-300">
                <li className="flex items-center gap-2">
                  <span className="font-mono-tabular font-bold text-sky-600">1.</span>
                  <span>
                    Appuyez sur <Share className="inline w-4 h-4 text-sky-600 mx-0.5" />{' '}
                    <strong>Partager</strong> dans Safari.
                  </span>
                </li>
                <li className="flex items-center gap-2">
                  <span className="font-mono-tabular font-bold text-sky-600">2.</span>
                  <span>
                    Sélectionnez <strong>Sur l’écran d’accueil</strong>.
                  </span>
                </li>
                <li className="flex items-center gap-2">
                  <span className="font-mono-tabular font-bold text-sky-600">3.</span>
                  <span>Validez pour obtenir un accès instantané plein écran.</span>
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIosGuide(false)}
                className="w-full py-2.5 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold"
              >
                Compris
              </button>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
};

export const AppsDownloadHubContent: React.FC<{
  detectedPlatform: DetectedClientPlatform;
  organizationId?: string;
  canInstallNatively: boolean;
  onPromptPwaInstall: () => Promise<boolean>;
  appInstallers?: Partial<Record<AppInstallerPlatform, AppInstallerEntry>>;
}> = ({ detectedPlatform, organizationId, canInstallNatively, onPromptPwaInstall, appInstallers }) => {
  const [selectedOs, setSelectedOs] = useState<DetectedClientPlatform>(detectedPlatform);
  const [downloadNotice, setDownloadNotice] = useState<string | null>(null);
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  useBodyScrollLock(mobileSheetOpen);

  const buildFallbackInstallerUrl = (os: 'windows' | 'macos' | 'linux' | 'tauri-config' | 'capacitor-config') => {
    const q = new URLSearchParams({ os });
    if (organizationId) q.set('organizationId', organizationId);
    return `/api/devices/autopilot/desktop-installer?${q.toString()}`;
  };

  const triggerPlatformDownload = (platform: AppInstallerPlatform, fallbackMsg: string) => {
    const custom = getConfiguredInstaller(appInstallers, platform);
    if (custom) {
      const targetUrl =
        custom.mode === 'external_url' && custom.externalUrl
          ? custom.externalUrl
          : `/api/site/installers/${platform}/download${organizationId ? `?organizationId=${encodeURIComponent(organizationId)}` : ''}`;
      const a = document.createElement('a');
      a.href = targetUrl;
      if (custom.mode === 'uploaded_file') {
        a.download = custom.fileName || '';
      }
      document.body.appendChild(a);
      a.click();
      a.remove();
      const label = custom.fileName || `Installateur ${platform}`;
      setDownloadNotice(
        `Téléchargement lancé : « ${label} »${custom.version ? ` (v${custom.version})` : ''}.`,
      );
      return;
    }

    const fallbackOs = platform === 'android' || platform === 'ios' ? 'capacitor-config' : platform;
    const url = buildFallbackInstallerUrl(fallbackOs);
    const a = document.createElement('a');
    a.href = url;
    a.download = '';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setDownloadNotice(fallbackMsg);
  };

  const triggerConfigDownload = (os: 'tauri-config' | 'capacitor-config', msg: string) => {
    const url = buildFallbackInstallerUrl(os);
    const a = document.createElement('a');
    a.href = url;
    a.download = '';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setDownloadNotice(msg);
  };

  const winCustom = getConfiguredInstaller(appInstallers, 'windows');
  const macCustom = getConfiguredInstaller(appInstallers, 'macos');
  const androidCustom = getConfiguredInstaller(appInstallers, 'android');
  const iosCustom = getConfiguredInstaller(appInstallers, 'ios');
  const linuxCustom = getConfiguredInstaller(appInstallers, 'linux');

  const osTabs: {
    id: DetectedClientPlatform;
    label: string;
    shortLabel: string;
    sub: string;
    shortSub: string;
    icon: React.ComponentType<{ className?: string }>;
    gradient: string;
    activeRing: string;
    badgeBg: string;
    glowShadow: string;
    hasCustomBinary: boolean;
  }[] = [
    {
      id: 'windows',
      label: 'Windows 10 / 11',
      shortLabel: 'Windows',
      sub: winCustom
        ? `${winCustom.fileName || 'Installateur .exe / .msi'}${winCustom.version ? ` · v${winCustom.version}` : ''}`
        : 'Lanceur Bureau (.cmd) + Mode App',
      shortSub: winCustom ? (winCustom.version ? `v${winCustom.version}` : '.exe / .msi') : '.cmd · Bureau',
      icon: Monitor,
      gradient: 'from-sky-500 via-blue-500 to-cyan-500',
      activeRing:
        'border-sky-500 bg-gradient-to-br from-sky-50 via-white to-cyan-50/70 dark:from-sky-950/70 dark:via-slate-900 dark:to-cyan-950/40',
      badgeBg: 'bg-sky-500/15 text-sky-600 dark:text-sky-300',
      glowShadow: 'shadow-[0_8px_28px_-6px_rgba(14,165,233,0.4)]',
      hasCustomBinary: Boolean(winCustom),
    },
    {
      id: 'macos',
      label: 'macOS Apple Silicon & Intel',
      shortLabel: 'macOS',
      sub: macCustom
        ? `${macCustom.fileName || 'Package .dmg / .pkg'}${macCustom.version ? ` · v${macCustom.version}` : ''}`
        : 'Bundle .app + Lanceur .command',
      shortSub: macCustom ? (macCustom.version ? `v${macCustom.version}` : '.dmg / .pkg') : 'M1–M4 · Intel',
      icon: Laptop,
      gradient: 'from-indigo-500 via-violet-500 to-purple-500',
      activeRing:
        'border-indigo-500 bg-gradient-to-br from-indigo-50 via-white to-violet-50/70 dark:from-indigo-950/70 dark:via-slate-900 dark:to-violet-950/40',
      badgeBg: 'bg-indigo-500/15 text-indigo-600 dark:text-indigo-300',
      glowShadow: 'shadow-[0_8px_28px_-6px_rgba(99,102,241,0.4)]',
      hasCustomBinary: Boolean(macCustom),
    },
    {
      id: 'android',
      label: 'Android & Play Store',
      shortLabel: 'Android',
      sub: androidCustom
        ? `${androidCustom.fileName || 'Package .apk / Play Store'}${androidCustom.version ? ` · v${androidCustom.version}` : ''}`
        : 'PWA native + Manifest Capacitor',
      shortSub: androidCustom ? (androidCustom.version ? `v${androidCustom.version}` : '.apk / Play') : 'PWA · Play Store',
      icon: Smartphone,
      gradient: 'from-emerald-500 via-teal-500 to-lime-500',
      activeRing:
        'border-emerald-500 bg-gradient-to-br from-emerald-50 via-white to-teal-50/70 dark:from-emerald-950/70 dark:via-slate-900 dark:to-teal-950/40',
      badgeBg: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300',
      glowShadow: 'shadow-[0_8px_28px_-6px_rgba(16,185,129,0.4)]',
      hasCustomBinary: Boolean(androidCustom),
    },
    {
      id: 'ios',
      label: 'iPhone & App Store',
      shortLabel: 'iPhone / iPad',
      sub: iosCustom
        ? `${iosCustom.fileName || 'Lien App Store / .ipa'}${iosCustom.version ? ` · v${iosCustom.version}` : ''}`
        : 'App écran d’accueil + Manifest iOS',
      shortSub: iosCustom ? (iosCustom.version ? `v${iosCustom.version}` : 'App Store') : 'Safari · iOS',
      icon: Smartphone,
      gradient: 'from-rose-500 via-fuchsia-500 to-indigo-500',
      activeRing:
        'border-fuchsia-500 bg-gradient-to-br from-rose-50 via-white to-fuchsia-50/70 dark:from-rose-950/60 dark:via-slate-900 dark:to-fuchsia-950/40',
      badgeBg: 'bg-fuchsia-500/15 text-fuchsia-600 dark:text-fuchsia-300',
      glowShadow: 'shadow-[0_8px_28px_-6px_rgba(217,70,239,0.4)]',
      hasCustomBinary: Boolean(iosCustom),
    },
    {
      id: 'linux',
      label: 'Linux Desktop',
      shortLabel: 'Linux',
      sub: linuxCustom
        ? `${linuxCustom.fileName || 'Package .AppImage / .deb'}${linuxCustom.version ? ` · v${linuxCustom.version}` : ''}`
        : 'Lanceur .desktop + Compagnon .sh',
      shortSub: linuxCustom ? (linuxCustom.version ? `v${linuxCustom.version}` : '.AppImage / .deb') : '.desktop · Script .sh',
      icon: Terminal,
      gradient: 'from-amber-500 via-orange-500 to-rose-500',
      activeRing:
        'border-amber-500 bg-gradient-to-br from-amber-50 via-white to-orange-50/70 dark:from-amber-950/60 dark:via-slate-900 dark:to-orange-950/40',
      badgeBg: 'bg-amber-500/15 text-amber-600 dark:text-amber-300',
      glowShadow: 'shadow-[0_8px_28px_-6px_rgba(245,158,11,0.4)]',
      hasCustomBinary: Boolean(linuxCustom),
    },
  ];

  const activeOsMeta = osTabs.find((t) => t.id === selectedOs) || osTabs[0];

  const renderCustomInstallerDetails = (entry: AppInstallerEntry | null) => {
    if (!entry) return null;
    const sizeLabel = formatBytes(entry.fileSizeBytes);
    return (
      <div className="p-3 rounded-xl border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/60 dark:bg-emerald-950/30 text-xs space-y-1">
        <div className="flex flex-wrap items-center gap-2 font-semibold text-emerald-800 dark:text-emerald-200">
          <span>
            {entry.mode === 'uploaded_file'
              ? 'Paquet d’installation officiel hébergé sur la plateforme'
              : 'Lien officiel configuré par l’administrateur'}
          </span>
          {entry.version && (
            <span className="px-2 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-bold">
              v{entry.version}
            </span>
          )}
          {sizeLabel && (
            <span className="px-2 py-0.5 rounded bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800 text-[10px] font-mono-tabular">
              {sizeLabel}
            </span>
          )}
        </div>
        {entry.fileName && (
          <div className="font-mono text-[11px] text-slate-700 dark:text-slate-300 truncate">
            Fichier : {entry.fileName}
          </div>
        )}
        {entry.releaseNotes && (
          <div className="text-[11px] text-slate-600 dark:text-slate-400">{entry.releaseNotes}</div>
        )}
      </div>
    );
  };

  const activeCustomEntry =
    selectedOs === 'windows'
      ? winCustom
      : selectedOs === 'macos'
        ? macCustom
        : selectedOs === 'android'
          ? androidCustom
          : selectedOs === 'ios'
            ? iosCustom
            : linuxCustom;

  const activeMobileMeta = (() => {
    if (selectedOs === 'windows') {
      return {
        heading: winCustom ? `Windows (${winCustom.fileName || '.exe'})` : 'Geniis pour Windows',
        desc: winCustom
          ? 'Programme d’installation Windows officiel avec icône Bureau et connexion locale.'
          : 'Créez un raccourci applicatif dédié sur votre Bureau Windows en fenêtre native.',
        cta: winCustom ? 'Télécharger (.exe)' : 'Télécharger lanceur (.cmd)',
        primaryAction: () =>
          triggerPlatformDownload(
            'windows',
            'Lanceur Windows téléchargé : double-cliquez sur « Geniis-Windows-Installer.cmd » pour créer votre application Bureau.',
          ),
        secondaryLabel: 'Packager Tauri (.exe / .msi)',
        secondaryAction: () =>
          triggerConfigDownload(
            'tauri-config',
            'Configuration Tauri desktop téléchargée pour compiler votre binaire signé .exe / .msi.',
          ),
        steps: [
          `Téléchargez ${winCustom?.fileName || 'Geniis-Windows-Installer.cmd'}.`,
          'Double-cliquez pour installer et ouvrir Geniis sur votre Bureau.',
          'Épinglez l’icône à la barre des tâches pour un accès en 1 clic.',
        ],
        perks: ['Démarrage instantané', 'Excel, Word & dossiers', 'Session persistante'],
      };
    }
    if (selectedOs === 'macos') {
      return {
        heading: macCustom ? `macOS (${macCustom.fileName || '.dmg'})` : 'Geniis pour macOS',
        desc: macCustom
          ? 'Installateur macOS officiel compatible Apple Silicon M1–M4 et Intel.'
          : 'Installe Geniis.app dans votre dossier Applications avec accès rapide dans le Dock.',
        cta: macCustom ? 'Télécharger (.dmg)' : 'Télécharger lanceur (.command)',
        primaryAction: () =>
          triggerPlatformDownload(
            'macos',
            'Installateur macOS téléchargé : lancez « Geniis-macOS-Installer.command » pour installer dans ~/Applications.',
          ),
        secondaryLabel: 'Manifest Tauri (.dmg)',
        secondaryAction: () =>
          triggerConfigDownload(
            'tauri-config',
            'Manifest Tauri téléchargé pour générer le bundle macOS .dmg signé.',
          ),
        steps: [
          `Ouvrez ${macCustom?.fileName || 'Geniis-macOS-Installer.command'}.`,
          'L’application apparaît dans votre dossier Applications.',
          'Glissez-la dans le Dock pour ouvrir vos agents en 1 clic.',
        ],
        perks: ['Apple Silicon M1–M4', 'Compatible Intel', 'Spotlight & Dock'],
      };
    }
    if (selectedOs === 'android') {
      return {
        heading: androidCustom ? `Android (${androidCustom.fileName || '.apk'})` : 'Geniis pour Android',
        desc: androidCustom
          ? 'Téléchargez le paquet Android officiel ou ouvrez la fiche Google Play.'
          : 'Installez l’app mobile Android avec icône dédiée, cache hors-ligne et alertes.',
        cta: androidCustom
          ? 'Télécharger (.apk)'
          : canInstallNatively
            ? 'Installer l’App Android'
            : 'Manifest Capacitor (.json)',
        primaryAction: () => {
          if (androidCustom) {
            triggerPlatformDownload('android', 'Téléchargement Android lancé.');
          } else if (canInstallNatively) {
            void onPromptPwaInstall();
          } else {
            triggerConfigDownload(
              'capacitor-config',
              'Configuration Capacitor Play Store téléchargée (capacitor.config.json).',
            );
          }
        },
        secondaryLabel: 'Manifest Capacitor (.json)',
        secondaryAction: () =>
          triggerConfigDownload(
            'capacitor-config',
            'Configuration Capacitor Play Store téléchargée (capacitor.config.json).',
          ),
        steps: [
          'Ouvrez ce site dans Chrome sur Android ou téléchargez l’.apk.',
          'Appuyez sur « Installer l’application » dans le menu navigateur.',
          'Lancez Geniis comme une app native avec mode hors-ligne.',
        ],
        perks: ['PWA native', 'Cache hors-ligne', 'Notifications push'],
      };
    }
    if (selectedOs === 'ios') {
      return {
        heading: iosCustom ? `iPhone / iPad (${iosCustom.fileName || 'iOS'})` : 'Geniis pour iPhone / iPad',
        desc: iosCustom
          ? 'Accédez à l’application iOS officielle ou ajoutez la version plein écran Safari.'
          : 'Ajoutez Geniis en plein écran sur votre écran d’accueil depuis Safari.',
        cta: iosCustom ? 'Ouvrir App Store' : 'Manifest iOS (.json)',
        primaryAction: () => {
          if (iosCustom) {
            triggerPlatformDownload('ios', 'Téléchargement iOS lancé.');
          } else {
            triggerConfigDownload(
              'capacitor-config',
              'Configuration Capacitor App Store téléchargée (capacitor.config.json).',
            );
          }
        },
        secondaryLabel: 'Manifest Capacitor (.json)',
        secondaryAction: () =>
          triggerConfigDownload(
            'capacitor-config',
            'Configuration Capacitor App Store téléchargée (capacitor.config.json).',
          ),
        steps: [
          'Ouvrez ce site dans Safari sur votre iPhone ou iPad.',
          'Appuyez sur le bouton Partager puis « Sur l’écran d’accueil ».',
          'Lancez Geniis en plein écran comme une app native.',
        ],
        perks: ['Plein écran Safari', 'Zéro store requis', 'Prêt App Store'],
      };
    }
    return {
      heading: linuxCustom ? `Linux (${linuxCustom.fileName || '.AppImage'})` : 'Geniis pour Linux',
      desc: linuxCustom
        ? 'Téléchargez le paquet Linux officiel (.AppImage / .deb / .rpm).'
        : 'Installe le raccourci ~/.local/share/applications et prépare la liaison Compagnon.',
      cta: linuxCustom ? 'Télécharger (.AppImage)' : 'Télécharger script (.sh)',
      primaryAction: () =>
        triggerPlatformDownload(
          'linux',
          'Script Linux téléchargé : exécutez « chmod +x geniis-linux-installer.sh && ./geniis-linux-installer.sh ».',
        ),
      secondaryLabel: null as string | null,
      secondaryAction: null as (() => void) | null,
      steps: [
        `Téléchargez ${linuxCustom?.fileName || 'geniis-linux-installer.sh'}.`,
        'Rendez le script exécutable (chmod +x) puis lancez-le.',
        'Retrouvez Geniis dans votre lanceur d’applications système.',
      ],
      perks: ['Ubuntu / Debian / Fedora', 'Raccourci .desktop', 'Liaison Compagnon'],
    };
  })();

  const ActiveIcon = activeOsMeta.icon;

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Modern 2-per-row App Store Bento Grid on mobile, 5 columns on desktop */}
      <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-5">
        {osTabs.map((tab) => {
          const active = selectedOs === tab.id;
          const Icon = tab.icon;
          const isLastOdd = tab.id === 'linux';
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setSelectedOs(tab.id);
                if (typeof window !== 'undefined' && window.innerWidth < 640) {
                  setMobileSheetOpen(true);
                }
              }}
              className={`group relative overflow-hidden p-3 sm:p-3.5 rounded-2xl border text-left transition-all duration-300 sm:hover:-translate-y-1 active:scale-[0.98] ${
                isLastOdd ? 'col-span-2 lg:col-span-1' : ''
              } ${
                active
                  ? `${tab.activeRing} ${tab.glowShadow}`
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-700 hover:shadow-md'
              }`}
            >
              <div
                className={`absolute inset-x-0 top-0 h-1 bg-gradient-to-r ${tab.gradient} animate-gradient-shift transition-opacity ${
                  active ? 'opacity-100' : 'opacity-45 group-hover:opacity-100'
                }`}
              />
              <div className="pointer-events-none absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity overflow-hidden">
                <div className="w-1/2 h-full bg-gradient-to-r from-transparent via-white/30 dark:via-white/10 to-transparent skew-x-[-20deg] animate-shimmer-sweep" />
              </div>

              {/* Mobile sleek app-tile layout */}
              <div className={`sm:hidden relative z-10 ${isLastOdd ? 'flex items-center justify-between gap-3 pt-0.5' : 'flex flex-col gap-2 pt-0.5'}`}>
                <div className={`flex items-center ${isLastOdd ? 'gap-2.5 min-w-0' : 'justify-between gap-2'}`}>
                  <div
                    className={`w-9 h-9 rounded-xl shrink-0 flex items-center justify-center shadow-sm ${
                      active ? `bg-gradient-to-br ${tab.gradient} text-white` : tab.badgeBg
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </div>
                  {isLastOdd ? (
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[13px] font-bold text-slate-900 dark:text-slate-100 truncate">
                          {tab.shortLabel}
                        </span>
                        {detectedPlatform === tab.id && (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[9px] font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 shrink-0">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                            Auto
                          </span>
                        )}
                      </div>
                      <div className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate">
                        {tab.shortSub}
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1">
                      {detectedPlatform === tab.id && (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[9px] font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                          Auto
                        </span>
                      )}
                      {tab.hasCustomBinary && detectedPlatform !== tab.id && (
                        <span className="px-1.5 py-0.5 rounded-full text-[9px] font-bold bg-sky-500/15 text-sky-700 dark:text-sky-300">
                          Pro
                        </span>
                      )}
                      <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    </div>
                  )}
                </div>
                {isLastOdd ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-[10.5px] font-semibold text-slate-700 dark:text-slate-200 shrink-0">
                    Voir
                    <ChevronRight className="w-3 h-3" />
                  </span>
                ) : (
                  <div className="min-w-0">
                    <div className="text-[13px] font-bold text-slate-900 dark:text-slate-100 truncate">
                      {tab.shortLabel}
                    </div>
                    <div className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                      {tab.shortSub}
                    </div>
                  </div>
                )}
              </div>

              {/* Desktop / tablet layout preserved */}
              <div className="hidden sm:flex relative z-10 items-start gap-2.5 pt-0.5">
                <div
                  className={`p-2 rounded-xl shrink-0 transition-transform duration-300 group-hover:scale-110 group-hover:rotate-3 ${
                    active ? `bg-gradient-to-br ${tab.gradient} text-white shadow-sm` : tab.badgeBg
                  }`}
                >
                  <Icon className="w-4 h-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-bold flex flex-wrap items-center gap-1.5 text-slate-900 dark:text-slate-100">
                    <span className="truncate">{tab.label}</span>
                    {detectedPlatform === tab.id && (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[9px] font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-ping" />
                        Détecté
                      </span>
                    )}
                    {tab.hasCustomBinary && (
                      <span className="inline-flex items-center px-1.5 py-0.5 rounded-md text-[9px] font-bold bg-sky-500/15 text-sky-700 dark:text-sky-300">
                        Officiel
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-2">
                    {tab.sub}
                  </div>
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Compact inline quick-action bar on mobile for the active OS */}
      <div className="sm:hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 shadow-sm flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className={`w-9 h-9 rounded-xl bg-gradient-to-br ${activeOsMeta.gradient} text-white flex items-center justify-center shrink-0 shadow-sm`}>
            <ActiveIcon className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
              {activeMobileMeta.heading}
            </div>
            <button
              type="button"
              onClick={() => setMobileSheetOpen(true)}
              className="text-[11px] font-semibold text-sky-700 dark:text-sky-400 inline-flex items-center gap-0.5"
            >
              Guide &amp; options
              <ChevronRight className="w-3 h-3" />
            </button>
          </div>
        </div>
        <button
          type="button"
          onClick={activeMobileMeta.primaryAction}
          className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-gradient-to-r ${activeOsMeta.gradient} text-white text-[11px] font-bold shadow-sm whitespace-nowrap shrink-0`}
        >
          <Download className="w-3.5 h-3.5" />
          Obtenir
        </button>
      </div>

      {/* Native Mobile Bottom Sheet with full app details & install guide */}
      {mobileSheetOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="sm:hidden fixed inset-0 z-[140] bg-slate-950/60 backdrop-blur-sm flex items-end"
            role="dialog"
            aria-modal="true"
            aria-label={activeMobileMeta.heading}
            onClick={() => setMobileSheetOpen(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="animate-sheet-up w-full rounded-t-3xl bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 shadow-2xl max-h-[84vh] flex flex-col overflow-hidden safe-pb"
            >
              {/* Drag handle */}
              <div className="pt-2.5 pb-1 flex justify-center">
                <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700" />
              </div>

              {/* Gradient OS Header */}
              <div className="px-5 pt-2 pb-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className={`w-12 h-12 rounded-2xl bg-gradient-to-br ${activeOsMeta.gradient} text-white flex items-center justify-center shadow-md shrink-0`}>
                    <ActiveIcon className="w-6 h-6" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100 truncate">
                        {activeMobileMeta.heading}
                      </h3>
                      {detectedPlatform === selectedOs && (
                        <span className="px-1.5 py-0.5 rounded-full text-[9px] font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 shrink-0">
                          Détecté
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                      {activeOsMeta.sub}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileSheetOpen(false)}
                  aria-label="Fermer"
                  className="p-2 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Scrollable content */}
              <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
                {renderCustomInstallerDetails(activeCustomEntry)}
                <p className="text-[13px] text-slate-600 dark:text-slate-300 leading-relaxed">
                  {activeMobileMeta.desc}
                </p>

                {/* Feature highlights row */}
                <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
                  {activeMobileMeta.perks.map((perk) => (
                    <span
                      key={perk}
                      className="shrink-0 whitespace-nowrap inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-[11px] font-semibold text-slate-700 dark:text-slate-200"
                    >
                      <Check className="w-3 h-3 text-emerald-500 shrink-0" />
                      {perk}
                    </span>
                  ))}
                </div>

                {/* 3-Step Visual Timeline */}
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950 p-4 space-y-2.5">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Installation en 3 étapes
                  </div>
                  <ol className="space-y-2.5">
                    {activeMobileMeta.steps.map((step, i) => (
                      <li key={step} className="flex items-start gap-2.5 text-xs text-slate-700 dark:text-slate-300 leading-snug">
                        <span className={`w-5 h-5 rounded-full bg-gradient-to-br ${activeOsMeta.gradient} text-white text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5`}>
                          {i + 1}
                        </span>
                        <span>{step}</span>
                      </li>
                    ))}
                  </ol>
                </div>

                {downloadNotice && (
                  <div className="p-3 rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-xs text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
                    <Check className="w-4 h-4 shrink-0" />
                    <span>{downloadNotice}</span>
                  </div>
                )}
              </div>

              {/* Sticky CTA Footer */}
              <div className="px-5 py-3.5 border-t border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2">
                <button
                  type="button"
                  onClick={activeMobileMeta.primaryAction}
                  className={`w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-gradient-to-r ${activeOsMeta.gradient} text-white text-xs font-bold shadow-md`}
                >
                  <Download className="w-4 h-4" />
                  <span>{activeMobileMeta.cta}</span>
                </button>
                {activeMobileMeta.secondaryLabel && activeMobileMeta.secondaryAction && (
                  <button
                    type="button"
                    onClick={activeMobileMeta.secondaryAction}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    <Terminal className="w-3.5 h-3.5" />
                    <span>{activeMobileMeta.secondaryLabel}</span>
                  </button>
                )}
              </div>
            </div>
          </div>,
          document.body,
        )}

      {downloadNotice && (
        <div className="hidden sm:flex p-3.5 rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-xs text-emerald-800 dark:text-emerald-200 items-center gap-2">
          <Check className="w-4 h-4 shrink-0" />
          <span>{downloadNotice}</span>
        </div>
      )}

      {/* Desktop / Tablet inline rich panels preserved */}
      <div className="hidden sm:block">
      {selectedOs === 'windows' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch studio-enter">
          <div className="lg:col-span-7 relative overflow-hidden p-6 rounded-2xl border border-sky-200/80 dark:border-sky-800/70 bg-white dark:bg-slate-900 space-y-4 shadow-md">
            <div className={`absolute inset-x-0 top-0 h-1 bg-gradient-to-r ${activeOsMeta.gradient} animate-gradient-shift`} />
            <div className="flex items-center gap-2.5">
              <div className={`p-2 rounded-xl bg-gradient-to-br ${activeOsMeta.gradient} text-white shadow-sm`}>
                <Monitor className="w-5 h-5" />
              </div>
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
                {winCustom
                  ? `Application Windows (${winCustom.fileName || '.exe / .msi'})`
                  : 'Application Bureau Windows (Lanceur .cmd + Mode App)'}
              </h3>
            </div>
            {renderCustomInstallerDetails(winCustom)}
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {winCustom
                ? 'Téléchargez directement le programme d’installation Windows officiel pour déployer Geniis sur votre poste avec icône Bureau et connexion locale.'
                : 'En l’absence d’un binaire .exe/.msi personnalisé, ce lanceur crée automatiquement le raccourci applicatif sur votre Bureau Windows pour ouvrir Geniis en fenêtre dédiée.'}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-slate-600 dark:text-slate-400">
              <div className="p-3 rounded-xl border border-sky-200/70 dark:border-sky-900/60 bg-sky-50/40 dark:bg-slate-950">
                <div className="font-semibold text-slate-900 dark:text-slate-100 mb-1">
                  Démarrage instantané
                </div>
                Ouverture directe depuis le Bureau Windows avec session persistante.
              </div>
              <div className="p-3 rounded-xl border border-cyan-200/70 dark:border-cyan-900/60 bg-cyan-50/40 dark:bg-slate-950">
                <div className="font-semibold text-slate-900 dark:text-slate-100 mb-1">
                  Pilotage logiciels locaux
                </div>
                Connexion prête avec Excel, Word, navigateurs et dossiers autorisés.
              </div>
            </div>
            <div className="flex flex-wrap gap-3 pt-1">
              <button
                type="button"
                onClick={() =>
                  triggerPlatformDownload(
                    'windows',
                    'Lanceur Windows téléchargé : double-cliquez sur « Geniis-Windows-Installer.cmd » pour créer votre application Bureau.',
                  )
                }
                className={`relative group overflow-hidden inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r ${activeOsMeta.gradient} text-white text-xs font-bold shadow-md hover:shadow-lg hover:-translate-y-0.5 transition-all`}
              >
                <span className="absolute inset-0 w-1/2 h-full bg-white/25 skew-x-[-20deg] -translate-x-full group-hover:animate-shimmer-sweep" />
                <Download className="w-4 h-4 relative z-10" />
                <span className="relative z-10">
                  {winCustom
                    ? `Télécharger pour Windows (${winCustom.fileName || '.exe'})`
                    : 'Télécharger le lanceur Windows (.cmd)'}
                </span>
              </button>
              {canInstallNatively && (
                <button
                  type="button"
                  onClick={() => void onPromptPwaInstall()}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-sky-300 dark:border-sky-700 text-xs font-semibold text-sky-800 dark:text-sky-200 hover:bg-sky-50 dark:hover:bg-sky-950/60 transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Installer via Edge / Chrome maintenant
                </button>
              )}
              <button
                type="button"
                onClick={() =>
                  triggerConfigDownload(
                    'tauri-config',
                    'Configuration Tauri desktop téléchargée pour compiler votre binaire signé .exe / .msi.',
                  )
                }
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <Terminal className="w-3.5 h-3.5" />
                Packager Tauri (.exe / .msi)
              </button>
            </div>
          </div>
          <div className="lg:col-span-5 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 space-y-3 text-xs">
            <div className="font-semibold text-slate-900 dark:text-slate-100">
              Procédure d’installation Windows (30 secondes)
            </div>
            <ol className="space-y-2 text-slate-600 dark:text-slate-400">
              <li>
                1. Téléchargez{' '}
                <strong>{winCustom?.fileName || 'Geniis-Windows-Installer.cmd'}</strong>.
              </li>
              <li>2. Double-cliquez pour installer et lancer l’application sur votre Bureau.</li>
              <li>3. Épinglez l’icône à la barre des tâches pour un accès instantané au quotidien.</li>
            </ol>
          </div>
        </div>
      )}

      {selectedOs === 'macos' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch studio-enter">
          <div className="lg:col-span-7 relative overflow-hidden p-6 rounded-2xl border border-indigo-200/80 dark:border-indigo-800/70 bg-white dark:bg-slate-900 space-y-4 shadow-md">
            <div className={`absolute inset-x-0 top-0 h-1 bg-gradient-to-r ${activeOsMeta.gradient} animate-gradient-shift`} />
            <div className="flex items-center gap-2.5">
              <div className={`p-2 rounded-xl bg-gradient-to-br ${activeOsMeta.gradient} text-white shadow-sm`}>
                <Laptop className="w-5 h-5" />
              </div>
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
                {macCustom
                  ? `Application macOS (${macCustom.fileName || '.dmg / .pkg'})`
                  : 'Application macOS (.app / Lanceur .command)'}
              </h3>
            </div>
            {renderCustomInstallerDetails(macCustom)}
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {macCustom
                ? 'Téléchargez l’installateur macOS officiel (compatible Apple Silicon M1–M4 et Intel) et glissez Geniis dans votre dossier Applications.'
                : 'Installe le raccourci Geniis.app directement dans votre dossier Applications macOS (compatible puces Apple M1/M2/M3/M4 et Intel) avec lancement rapide dans le Dock.'}
            </p>
            <div className="flex flex-wrap gap-3 pt-1">
              <button
                type="button"
                onClick={() =>
                  triggerPlatformDownload(
                    'macos',
                    'Installateur macOS téléchargé : lancez « Geniis-macOS-Installer.command » pour installer dans ~/Applications.',
                  )
                }
                className={`relative group overflow-hidden inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r ${activeOsMeta.gradient} text-white text-xs font-bold shadow-md hover:shadow-lg hover:-translate-y-0.5 transition-all`}
              >
                <span className="absolute inset-0 w-1/2 h-full bg-white/25 skew-x-[-20deg] -translate-x-full group-hover:animate-shimmer-sweep" />
                <Download className="w-4 h-4 relative z-10" />
                <span className="relative z-10">
                  {macCustom
                    ? `Télécharger pour macOS (${macCustom.fileName || '.dmg'})`
                    : 'Télécharger le lanceur macOS (.command)'}
                </span>
              </button>
              <button
                type="button"
                onClick={() =>
                  triggerConfigDownload(
                    'tauri-config',
                    'Manifest Tauri téléchargé pour générer le bundle macOS .dmg signé.',
                  )
                }
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-indigo-300 dark:border-indigo-800 text-xs font-medium text-indigo-800 dark:text-indigo-200 hover:bg-indigo-50 dark:hover:bg-indigo-950/60 transition-colors"
              >
                <Terminal className="w-3.5 h-3.5" />
                Manifest Tauri (.dmg)
              </button>
            </div>
          </div>
          <div className="lg:col-span-5 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 space-y-3 text-xs">
            <div className="font-semibold text-slate-900 dark:text-slate-100">
              Procédure macOS (Dock & Spotlight)
            </div>
            <ol className="space-y-2 text-slate-600 dark:text-slate-400">
              <li>
                1. Ouvrez <strong>{macCustom?.fileName || 'Geniis-macOS-Installer.command'}</strong>.
              </li>
              <li>2. L’application apparaît dans votre dossier <strong>Applications</strong>.</li>
              <li>3. Glissez-la dans votre Dock pour ouvrir vos agents en 1 clic.</li>
            </ol>
          </div>
        </div>
      )}

      {(selectedOs === 'android' || selectedOs === 'ios') && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch studio-enter">
          <div
            className={`lg:col-span-7 relative overflow-hidden p-6 rounded-2xl border bg-white dark:bg-slate-900 space-y-4 shadow-md ${
              selectedOs === 'android'
                ? 'border-emerald-200/80 dark:border-emerald-800/70'
                : 'border-fuchsia-200/80 dark:border-fuchsia-800/70'
            }`}
          >
            <div className={`absolute inset-x-0 top-0 h-1 bg-gradient-to-r ${activeOsMeta.gradient} animate-gradient-shift`} />
            <div className="flex items-center gap-2.5">
              <div className={`p-2 rounded-xl bg-gradient-to-br ${activeOsMeta.gradient} text-white shadow-sm`}>
                <Smartphone className="w-5 h-5" />
              </div>
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
                {selectedOs === 'android'
                  ? androidCustom
                    ? `Application Android (${androidCustom.fileName || '.apk / Google Play'})`
                    : 'Android & Google Play (App Mobile PWA / Capacitor)'
                  : iosCustom
                    ? `Application iOS (${iosCustom.fileName || 'App Store / .ipa'})`
                    : 'iPhone, iPad & App Store (PWA Safari / Capacitor iOS)'}
              </h3>
            </div>
            {renderCustomInstallerDetails(selectedOs === 'android' ? androidCustom : iosCustom)}
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {selectedOs === 'android'
                ? androidCustom
                  ? 'Téléchargez directement le paquet Android officiel ou ouvrez la fiche Google Play configurée.'
                  : 'Installez instantanément la version mobile Android avec icône dédiée, cache hors-ligne et notifications de validation, ou téléchargez le manifest Capacitor prêt pour Google Play.'
                : iosCustom
                  ? 'Accédez à l’application iPhone / iPad officielle ou ajoutez la version web plein écran depuis Safari.'
                  : 'Ajoutez l’application plein écran sur votre iPhone / iPad depuis Safari sans attendre, ou récupérez la configuration Capacitor prête pour Xcode et l’App Store.'}
            </p>
            <div className="flex flex-wrap gap-3 pt-1">
              {selectedOs === 'android' && androidCustom && (
                <button
                  type="button"
                  onClick={() =>
                    triggerPlatformDownload('android', 'Téléchargement Android lancé.')
                  }
                  className={`relative group overflow-hidden inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r ${activeOsMeta.gradient} text-white text-xs font-bold shadow-md hover:shadow-lg hover:-translate-y-0.5 transition-all`}
                >
                  <span className="absolute inset-0 w-1/2 h-full bg-white/25 skew-x-[-20deg] -translate-x-full group-hover:animate-shimmer-sweep" />
                  <Download className="w-4 h-4 relative z-10" />
                  <span className="relative z-10">
                    Télécharger pour Android ({androidCustom.fileName || '.apk'})
                  </span>
                </button>
              )}
              {selectedOs === 'ios' && iosCustom && (
                <button
                  type="button"
                  onClick={() => triggerPlatformDownload('ios', 'Téléchargement iOS lancé.')}
                  className={`relative group overflow-hidden inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r ${activeOsMeta.gradient} text-white text-xs font-bold shadow-md hover:shadow-lg hover:-translate-y-0.5 transition-all`}
                >
                  <span className="absolute inset-0 w-1/2 h-full bg-white/25 skew-x-[-20deg] -translate-x-full group-hover:animate-shimmer-sweep" />
                  <Download className="w-4 h-4 relative z-10" />
                  <span className="relative z-10">
                    Télécharger pour iPhone / iPad ({iosCustom.fileName || 'App Store'})
                  </span>
                </button>
              )}
              {selectedOs === 'android' && canInstallNatively && (
                <button
                  type="button"
                  onClick={() => void onPromptPwaInstall()}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-emerald-300 dark:border-emerald-700 text-xs font-semibold text-emerald-800 dark:text-emerald-200 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 transition-colors"
                >
                  <Download className="w-4 h-4" />
                  <span>Installer la PWA Android maintenant</span>
                </button>
              )}
              <button
                type="button"
                onClick={() =>
                  triggerConfigDownload(
                    'capacitor-config',
                    'Configuration Capacitor Play Store / App Store téléchargée (capacitor.config.json).',
                  )
                }
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Manifest Capacitor (.json)</span>
              </button>
            </div>
          </div>
          <div className="lg:col-span-5 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 space-y-3 text-xs">
            <div className="font-semibold text-slate-900 dark:text-slate-100">
              {selectedOs === 'android' ? 'Installation directe sur Android' : 'Installation directe sur iPhone / iPad'}
            </div>
            {selectedOs === 'android' ? (
              <ol className="space-y-2 text-slate-600 dark:text-slate-400">
                <li>1. Ouvrez ce site dans Chrome sur votre téléphone Android ou téléchargez l’.apk.</li>
                <li>2. Appuyez sur « Installer l’application » dans le menu du navigateur.</li>
                <li>3. L’icône apparaît comme une app native avec fonctionnement hors-ligne.</li>
              </ol>
            ) : (
              <ol className="space-y-2 text-slate-600 dark:text-slate-400">
                <li>1. Ouvrez ce site dans Safari sur iPhone ou iPad.</li>
                <li>2. Appuyez sur le bouton Partager puis sur « Sur l’écran d’accueil ».</li>
                <li>3. Lancez l’application en plein écran depuis votre écran d’accueil.</li>
              </ol>
            )}
          </div>
        </div>
      )}

      {selectedOs === 'linux' && (
        <div className="relative overflow-hidden p-6 rounded-2xl border border-amber-200/80 dark:border-amber-800/70 bg-white dark:bg-slate-900 space-y-4 shadow-md studio-enter">
          <div className={`absolute inset-x-0 top-0 h-1 bg-gradient-to-r ${activeOsMeta.gradient} animate-gradient-shift`} />
          <div className="flex items-center gap-2.5">
            <div className={`p-2 rounded-xl bg-gradient-to-br ${activeOsMeta.gradient} text-white shadow-sm`}>
              <Terminal className="w-5 h-5" />
            </div>
            <h3 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
              {linuxCustom
                ? `Application Linux (${linuxCustom.fileName || '.AppImage / .deb'})`
                : 'Lanceur Desktop Linux (.sh + .desktop)'}
            </h3>
          </div>
          {renderCustomInstallerDetails(linuxCustom)}
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            {linuxCustom
              ? 'Téléchargez le paquet Linux officiel (.AppImage / .deb / .rpm) configuré par votre administrateur.'
              : 'Installe le raccourci applicatif Linux (~/.local/share/applications) et prépare la liaison Compagnon.'}
          </p>
          <button
            type="button"
            onClick={() =>
              triggerPlatformDownload(
                'linux',
                'Script Linux téléchargé : exécutez « chmod +x geniis-linux-installer.sh && ./geniis-linux-installer.sh ».',
              )
            }
            className={`relative group overflow-hidden inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r ${activeOsMeta.gradient} text-white text-xs font-bold shadow-md hover:shadow-lg hover:-translate-y-0.5 transition-all`}
          >
            <span className="absolute inset-0 w-1/2 h-full bg-white/25 skew-x-[-20deg] -translate-x-full group-hover:animate-shimmer-sweep" />
            <Download className="w-4 h-4 relative z-10" />
            <span className="relative z-10">
              {linuxCustom
                ? `Télécharger pour Linux (${linuxCustom.fileName || '.AppImage'})`
                : 'Télécharger l’installateur Linux (.sh)'}
            </span>
          </button>
        </div>
      )}
      </div>
    </div>
  );
};

export const AppsDownloadModal: React.FC<{
  open: boolean;
  onClose: () => void;
  organizationId?: string;
  appInstallers?: Partial<Record<AppInstallerPlatform, AppInstallerEntry>>;
}> = ({ open, onClose, organizationId, appInstallers }) => {
  const { platform, canInstallNatively, promptInstall } = usePWAInstall();
  useBodyScrollLock(open);

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[130] bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Télécharger les applications Windows, macOS, Android et iOS"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-4xl my-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5 shadow-2xl max-h-[90vh] overflow-y-auto"
      >
        <div className="flex items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
              Télécharger Geniis · Windows, Mac, Android & iOS
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Accès bureau ultrarapide, synchronisation hors-ligne PWA et connecteur Compagnon natif.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
            aria-label="Fermer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <AppsDownloadHubContent
          detectedPlatform={platform}
          organizationId={organizationId}
          canInstallNatively={canInstallNatively}
          onPromptPwaInstall={promptInstall}
          appInstallers={appInstallers}
        />
      </div>
    </div>,
    document.body,
  );
};
