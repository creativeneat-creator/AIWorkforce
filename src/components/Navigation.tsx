import React from 'react';
import {
  Activity,
  ChevronLeft,
  ChevronRight,
  Code2,
  Cpu,
  CreditCard,
  FolderArchive,
  Globe2,
  HelpCircle,
  Laptop,
  LayoutDashboard,
  Palette,
  Play,
  Settings,
  Share2,
  ShieldAlert,
  Users,
} from 'lucide-react';
import type { SupportedLanguage, UiMode } from '../shared/types';
import { getUiTexts, type NavSectionId } from '../lib/i18n';

interface NavigationProps {
  activeSection: NavSectionId;
  onSelect: (section: NavSectionId) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  language: SupportedLanguage;
  uiMode: UiMode;
  pendingApprovalsCount: number;
  isPlatformAdmin?: boolean;
}

interface NavGroup {
  groupTitle: string;
  items: { id: NavSectionId; icon: React.ComponentType<{ className?: string }>; adminOnly?: boolean }[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    groupTitle: 'Pilotage',
    items: [
      { id: 'overview', icon: LayoutDashboard },
      { id: 'missions', icon: Play },
      { id: 'control', icon: Activity },
    ],
  },
  {
    groupTitle: 'Agents & Équipes IA',
    items: [{ id: 'workforce', icon: Users }],
  },
  {
    groupTitle: 'Studios & Ingénierie',
    items: [
      { id: 'creative', icon: Palette },
      { id: 'seo_studio', icon: Globe2 },
      { id: 'dev_studio', icon: Code2 },
      { id: 'runtime', icon: Laptop },
    ],
  },
  {
    groupTitle: 'Réseau, Modèles & Crédits',
    items: [
      { id: 'network', icon: Share2 },
      { id: 'byom', icon: Cpu },
      { id: 'payments', icon: CreditCard },
      { id: 'storage', icon: FolderArchive },
    ],
  },
  {
    groupTitle: 'Gouvernance & Aide',
    items: [
      { id: 'admin_backoffice', icon: ShieldAlert, adminOnly: true },
      { id: 'help', icon: HelpCircle },
      { id: 'settings', icon: Settings },
    ],
  },
];

export const DesktopSidebar: React.FC<NavigationProps> = ({
  activeSection,
  onSelect,
  collapsed,
  onToggleCollapse,
  language,
  uiMode,
  pendingApprovalsCount,
  isPlatformAdmin = false,
}) => {
  const texts = getUiTexts(language, uiMode);

  return (
    <aside
      className={`hidden lg:flex flex-col shrink-0 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 transition-all duration-200 ${
        collapsed ? 'w-[72px]' : 'w-[268px]'
      }`}
    >
      <div className="h-16 flex items-center justify-between px-4 border-b border-slate-200 dark:border-slate-800">
        {!collapsed && (
          <span className="font-display font-semibold text-base tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap truncate">
            {texts.appTitle}
          </span>
        )}
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label={collapsed ? 'Déplier la barre latérale' : 'Replier la barre latérale'}
          className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors focus-visible:outline-2 focus-visible:outline-sky-600"
        >
          {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto py-4 px-3 space-y-6" aria-label="Navigation principale">
        {NAV_GROUPS.map((group) => {
          const visibleItems = group.items.filter((i) => !i.adminOnly || isPlatformAdmin);
          if (visibleItems.length === 0) return null;
          return (
            <div key={group.groupTitle}>
              {!collapsed && (
                <div className="px-3 mb-2 text-xs font-medium text-slate-500 dark:text-slate-400">
                  {group.groupTitle}
                </div>
              )}
              <div className="space-y-1">
                {visibleItems.map((item) => {
                  const Icon = item.icon;
                  const active = activeSection === item.id;
                  const label = texts.label(item.id);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onSelect(item.id)}
                      title={collapsed ? label : undefined}
                      className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-sky-600 ${
                        active
                          ? 'bg-sky-50 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300'
                          : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      {!collapsed && <span className="truncate flex-1 text-left">{label}</span>}
                      {!collapsed && item.id === 'missions' && pendingApprovalsCount > 0 && (
                        <span className="font-mono-tabular text-xs font-semibold text-amber-700 dark:text-amber-400">
                          {pendingApprovalsCount}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </nav>
    </aside>
  );
};

export const MobileBottomNav: React.FC<{
  activeSection: NavSectionId;
  onSelect: (section: NavSectionId) => void;
}> = ({ activeSection, onSelect }) => {
  const quickItems: { id: NavSectionId; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'overview', label: 'Accueil', icon: LayoutDashboard },
    { id: 'workforce', label: 'Équipes IA', icon: Users },
    { id: 'missions', label: 'Missions', icon: Play },
    { id: 'creative', label: 'Studios', icon: Palette },
    { id: 'settings', label: 'Réglages', icon: Settings },
  ];

  return (
    <nav
      aria-label="Navigation mobile"
      className="lg:hidden fixed bottom-0 inset-x-0 z-30 h-16 bg-white/95 dark:bg-slate-900/95 backdrop-blur border-t border-slate-200 dark:border-slate-800 flex items-center justify-around px-2"
    >
      {quickItems.map((item) => {
        const Icon = item.icon;
        const active = activeSection === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onSelect(item.id)}
            className={`min-h-[44px] min-w-[56px] flex flex-col items-center justify-center gap-0.5 rounded-lg px-2 text-[11px] font-medium transition-colors whitespace-nowrap ${
              active
                ? 'text-sky-700 dark:text-sky-300'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            <Icon className="w-4 h-4" />
            <span>{item.label}</span>
          </button>
        );
      })}
    </nav>
  );
};
