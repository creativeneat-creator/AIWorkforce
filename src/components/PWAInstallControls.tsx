import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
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
import { usePWAInstall, type DetectedClientPlatform } from '../hooks/usePWAInstall';
import { useBodyScrollLock } from '../lib/scrollLock';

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
  onOpenAppsHub?: () => void;
}> = ({ compact = false, onOpenAppsHub }) => {
  const { canInstallNatively, isInstalled, isIOS, promptInstall } = usePWAInstall();
  const [showIosGuide, setShowIosGuide] = useState(false);
  const [justInstalled, setJustInstalled] = useState(false);

  if (isInstalled || justInstalled) {
    if (compact) return null;
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
        <Check className="w-3.5 h-3.5" />
        Application installée
      </span>
    );
  }

  const handleClick = async () => {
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
          {canInstallNatively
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
}> = ({ detectedPlatform, organizationId, canInstallNatively, onPromptPwaInstall }) => {
  const [selectedOs, setSelectedOs] = useState<DetectedClientPlatform>(detectedPlatform);
  const [downloadNotice, setDownloadNotice] = useState<string | null>(null);

  const buildInstallerUrl = (os: 'windows' | 'macos' | 'linux' | 'tauri-config' | 'capacitor-config') => {
    const q = new URLSearchParams({ os });
    if (organizationId) q.set('organizationId', organizationId);
    return `/api/devices/autopilot/desktop-installer?${q.toString()}`;
  };

  const triggerDownload = (os: 'windows' | 'macos' | 'linux' | 'tauri-config' | 'capacitor-config', msg: string) => {
    const url = buildInstallerUrl(os);
    const a = document.createElement('a');
    a.href = url;
    a.download = '';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setDownloadNotice(msg);
  };

  const osTabs: { id: DetectedClientPlatform; label: string; sub: string }[] = [
    { id: 'windows', label: 'Windows 10 / 11', sub: 'Installateur Bureau .cmd + Compagnon' },
    { id: 'macos', label: 'macOS Apple Silicon & Intel', sub: 'Bundle .app + Compagnon .command' },
    { id: 'android', label: 'Android & Play Store', sub: 'PWA native + Manifest Capacitor' },
    { id: 'ios', label: 'iPhone & App Store', sub: 'App écran d’accueil + Manifest iOS' },
    { id: 'linux', label: 'Linux Desktop', sub: 'Lanceur .desktop + Compagnon' },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2">
        {osTabs.map((tab) => {
          const active = selectedOs === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSelectedOs(tab.id)}
              className={`px-3.5 py-2.5 rounded-xl border text-left transition-colors ${
                active
                  ? 'border-sky-600 bg-sky-50 dark:bg-sky-950/60 text-sky-900 dark:text-sky-100'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-700'
              }`}
            >
              <div className="text-xs font-bold flex items-center gap-1.5">
                {tab.label}
                {detectedPlatform === tab.id && (
                  <span className="text-[10px] font-semibold text-sky-700 dark:text-sky-400">
                    (Détecté)
                  </span>
                )}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{tab.sub}</div>
            </button>
          );
        })}
      </div>

      {downloadNotice && (
        <div className="p-3.5 rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-xs text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
          <Check className="w-4 h-4 shrink-0" />
          <span>{downloadNotice}</span>
        </div>
      )}

      {selectedOs === 'windows' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          <div className="lg:col-span-7 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
            <div className="flex items-center gap-2.5">
              <Monitor className="w-5 h-5 text-sky-700 dark:text-sky-400" />
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
                Application Bureau Windows (.cmd + Mode App)
              </h3>
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              Crée automatiquement le raccourci sur votre Bureau et Menu Démarrer Windows pour ouvrir
              Universal AI Workforce en fenêtre applicative dédiée sans barre de navigateur, et relie votre
              poste au Compagnon local en 1 clic.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-slate-600 dark:text-slate-400">
              <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">
                <div className="font-semibold text-slate-900 dark:text-slate-100 mb-1">
                  Démarrage instantané
                </div>
                Ouverture directe depuis le Bureau Windows avec session persistante.
              </div>
              <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">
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
                  triggerDownload(
                    'windows',
                    'Installateur Windows téléchargé : double-cliquez sur « AIWorkforce-Windows-Installer.cmd » pour créer votre application Bureau.',
                  )
                }
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold shadow-sm"
              >
                <Download className="w-4 h-4" />
                Télécharger l’installateur Windows (.cmd)
              </button>
              {canInstallNatively && (
                <button
                  type="button"
                  onClick={() => void onPromptPwaInstall()}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Installer via Edge / Chrome maintenant
                </button>
              )}
              <button
                type="button"
                onClick={() =>
                  triggerDownload(
                    'tauri-config',
                    'Configuration Tauri desktop téléchargée pour compiler votre binaire signé .exe / .msi.',
                  )
                }
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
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
              <li>1. Téléchargez le fichier <strong>AIWorkforce-Windows-Installer.cmd</strong>.</li>
              <li>2. Double-cliquez pour créer le raccourci fenêtre native Edge/Chrome sur votre Bureau.</li>
              <li>3. Épinglez l’icône à la barre des tâches pour un accès instantané au quotidien.</li>
            </ol>
          </div>
        </div>
      )}

      {selectedOs === 'macos' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          <div className="lg:col-span-7 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
            <div className="flex items-center gap-2.5">
              <Laptop className="w-5 h-5 text-sky-700 dark:text-sky-400" />
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
                Application macOS (.app / .command)
              </h3>
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              Installe l’application <strong>Universal AI Workforce.app</strong> directement dans votre dossier
              Applications macOS (compatible puces Apple M1/M2/M3/M4 et Intel) avec lancement rapide dans
              le Dock.
            </p>
            <div className="flex flex-wrap gap-3 pt-1">
              <button
                type="button"
                onClick={() =>
                  triggerDownload(
                    'macos',
                    'Installateur macOS téléchargé : lancez « AIWorkforce-macOS-Installer.command » pour installer dans ~/Applications.',
                  )
                }
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold shadow-sm"
              >
                <Download className="w-4 h-4" />
                Télécharger l’installateur macOS (.command)
              </button>
              <button
                type="button"
                onClick={() =>
                  triggerDownload(
                    'tauri-config',
                    'Manifest Tauri téléchargé pour générer le bundle macOS .dmg signé.',
                  )
                }
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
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
              <li>1. Ouvrez <strong>AIWorkforce-macOS-Installer.command</strong> (clic droit → Ouvrir).</li>
              <li>2. L’application apparaît dans votre dossier <strong>Applications</strong>.</li>
              <li>3. Glissez-la dans votre Dock pour ouvrir vos agents en 1 clic.</li>
            </ol>
          </div>
        </div>
      )}

      {(selectedOs === 'android' || selectedOs === 'ios') && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          <div className="lg:col-span-7 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
            <div className="flex items-center gap-2.5">
              <Smartphone className="w-5 h-5 text-sky-700 dark:text-sky-400" />
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
                {selectedOs === 'android'
                  ? 'Android & Google Play (App Mobile PWA / Capacitor)'
                  : 'iPhone, iPad & App Store (PWA Safari / Capacitor iOS)'}
              </h3>
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {selectedOs === 'android'
                ? 'Installez instantanément la version mobile Android avec icône dédiée, cache hors-ligne et notifications de validation, ou téléchargez le manifest Capacitor prêt pour Google Play.'
                : 'Ajoutez l’application plein écran sur votre iPhone / iPad depuis Safari sans attendre, ou récupérez la configuration Capacitor prête pour Xcode et l’App Store.'}
            </p>
            <div className="flex flex-wrap gap-3 pt-1">
              {selectedOs === 'android' && canInstallNatively && (
                <button
                  type="button"
                  onClick={() => void onPromptPwaInstall()}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold shadow-sm"
                >
                  <Download className="w-4 h-4" />
                  Installer l’application Android maintenant
                </button>
              )}
              <button
                type="button"
                onClick={() =>
                  triggerDownload(
                    'capacitor-config',
                    'Configuration Capacitor Play Store / App Store téléchargée (capacitor.config.json).',
                  )
                }
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <Download className="w-4 h-4" />
                Télécharger Manifest Play Store & App Store (.json)
              </button>
            </div>
          </div>
          <div className="lg:col-span-5 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 space-y-3 text-xs">
            <div className="font-semibold text-slate-900 dark:text-slate-100">
              {selectedOs === 'android' ? 'Installation directe sur Android' : 'Installation directe sur iPhone / iPad'}
            </div>
            {selectedOs === 'android' ? (
              <ol className="space-y-2 text-slate-600 dark:text-slate-400">
                <li>1. Ouvrez ce site dans Chrome sur votre téléphone Android.</li>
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
        <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
          <div className="flex items-center gap-2.5">
            <Terminal className="w-5 h-5 text-sky-700 dark:text-sky-400" />
            <h3 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
              Lanceur Desktop Linux (.sh + .desktop)
            </h3>
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            Installe le raccourci applicatif Linux (~/.local/share/applications) et prépare la liaison Compagnon.
          </p>
          <button
            type="button"
            onClick={() =>
              triggerDownload(
                'linux',
                'Script Linux téléchargé : exécutez « chmod +x aiworkforce-linux-installer.sh && ./aiworkforce-linux-installer.sh ».',
              )
            }
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold shadow-sm"
          >
            <Download className="w-4 h-4" />
            Télécharger l’installateur Linux (.sh)
          </button>
        </div>
      )}
    </div>
  );
};

export const AppsDownloadModal: React.FC<{
  open: boolean;
  onClose: () => void;
  organizationId?: string;
}> = ({ open, onClose, organizationId }) => {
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
              Télécharger Universal AI Workforce · Windows, Mac, Android & iOS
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
        />
      </div>
    </div>,
    document.body,
  );
};
