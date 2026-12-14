import type { NavSectionId, SupportedLanguage, UiMode } from '../shared/types';

export type { NavSectionId };

export interface LanguageOption {
  code: SupportedLanguage;
  label: string;
  continent: string;
  rtl?: boolean;
}

export const CONTINENTAL_LANGUAGES: LanguageOption[] = [
  // Europe & Amériques
  { code: 'fr', label: 'Français', continent: 'Europe · Afrique · Amériques' },
  { code: 'en', label: 'English', continent: 'Global · Amériques · Europe · Océanie' },
  { code: 'es', label: 'Español', continent: 'Amériques · Europe' },
  { code: 'pt', label: 'Português', continent: 'Amériques · Europe · Afrique' },
  { code: 'de', label: 'Deutsch', continent: 'Europe' },
  { code: 'it', label: 'Italiano', continent: 'Europe' },
  // Afrique & Moyen-Orient
  { code: 'ar', label: 'العربية', continent: 'Moyen-Orient · Afrique du Nord', rtl: true },
  { code: 'sw', label: 'Kiswahili', continent: 'Afrique de l’Est' },
  { code: 'yo', label: 'Yorùbá', continent: 'Afrique de l’Ouest' },
  { code: 'wo', label: 'Wolof', continent: 'Afrique de l’Ouest' },
  // Asie & Océanie
  { code: 'zh', label: '中文', continent: 'Asie' },
  { code: 'ja', label: '日本語', continent: 'Asie' },
  { code: 'hi', label: 'हिन्दी', continent: 'Asie' },
  { code: 'id', label: 'Bahasa Indonesia', continent: 'Asie · Océanie' },
];

export const LANGUAGE_LABELS: Record<SupportedLanguage, string> = Object.fromEntries(
  CONTINENTAL_LANGUAGES.map((l) => [l.code, l.label]),
) as Record<SupportedLanguage, string>;

export function isRtlLanguage(lang: SupportedLanguage): boolean {
  return lang === 'ar';
}

export const RISK_LABELS: Record<string, { simple: string; expert: string; desc: string }> = {
  A: {
    simple: 'Lecture seule',
    expert: 'Classe A · Lecture / Brouillon',
    desc: 'Aucune modification externe ; exécution libre.',
  },
  B: {
    simple: 'Action locale contrôlée',
    expert: 'Classe B · Modification interne',
    desc: 'Création ou édition interne traçable.',
  },
  C: {
    simple: 'Publication / Externe',
    expert: 'Classe C · Action externe',
    desc: 'Validation humaine recommandée avant diffusion.',
  },
  D: {
    simple: 'Action sensible',
    expert: 'Classe D · Suppression / Admin',
    desc: 'Approbation explicite obligatoire.',
  },
  E: {
    simple: 'Critique / Financier',
    expert: 'Classe E · Critique / Financier',
    desc: 'Double validation humaine ou blocage strict.',
  },
};

export const AUTONOMY_LABELS: Record<number, { simple: string; expert: string }> = {
  1: { simple: 'Assisté (propose seulement)', expert: 'Niveau 1 · Assisté' },
  2: { simple: 'Supervisé (demande accord)', expert: 'Niveau 2 · Supervisé' },
  3: { simple: 'Autonome en interne', expert: 'Niveau 3 · Autonome interne' },
  4: { simple: 'Autonome avec garde-fous', expert: 'Niveau 4 · Autonome contrôlé' },
  5: { simple: 'Pilote automatique encadré', expert: 'Niveau 5 · Autopilot encadré' },
};

export interface UiTextBundle {
  appTitle: string;
  simpleMode: string;
  expertMode: string;
  signIn: string;
  signUp: string;
  signOut: string;
  newMission: string;
  homeSite: string;
  openDashboard: string;
  heroEyebrow: string;
  heroTitle: string;
  heroSubtitle: string;
  heroPrimaryCta: string;
  heroSecondaryCta: string;
  professionsBannerTitle: string;
  professionsBannerSubtitle: string;
  securityTitle: string;
  securitySubtitle: string;
  pricingTitle: string;
  pricingSubtitle: string;
  faqTitle: string;
  legalNotice: string;
  privacyPolicy: string;
  termsOfUse: string;
  nav: Record<NavSectionId, { simple: string; expert: string }>;
}

const FR_TEXTS: UiTextBundle = {
  appTitle: 'Universal AI Workforce',
  simpleMode: 'Mode Simple',
  expertMode: 'Mode Expert',
  signIn: 'Connexion',
  signUp: 'Créer un compte',
  signOut: 'Déconnexion',
  newMission: 'Nouvelle mission',
  homeSite: 'Accueil site',
  openDashboard: 'Ouvrir le tableau de bord',
  heroEyebrow: 'Plateforme mondiale pour grandes entreprises, équipes et particuliers',
  heroTitle: 'Pilotez vos équipes et assistants IA dans tous les métiers du monde.',
  heroSubtitle:
    'Créez vos agents, attribuez-leur un métier, des qualifications, des horaires et des droits vérifiables. De la direction d’entreprise à l’accompagnement scolaire, chaque action sensible reste soumise à votre accord.',
  heroPrimaryCta: 'Démarrer gratuitement',
  heroSecondaryCta: 'Se connecter',
  professionsBannerTitle: 'Tous les métiers du monde entier, classés par catégorie et secteur',
  professionsBannerSubtitle:
    'Explorez des centaines de métiers prêts à l’emploi (Santé, Droit, Finance, Ingénierie, Éducation, Artisanat, Commerce, Industrie, Création) ou créez le vôtre sur mesure.',
  securityTitle: 'Vos données restent strictement privées, isolées et sous votre contrôle',
  securitySubtitle:
    'Conçue pour répondre aux exigences des directions sécurité d’entreprise comme aux attentes des familles et particuliers.',
  pricingTitle: 'Forfaits adaptés aux particuliers comme aux grandes organisations',
  pricingSubtitle: 'Devise et langue adaptées automatiquement à votre pays, ajustables à tout moment.',
  faqTitle: 'Questions fréquentes',
  legalNotice: 'Mentions légales',
  privacyPolicy: 'Politique de confidentialité',
  termsOfUse: 'Conditions d’utilisation',
  nav: {
    overview: { simple: 'Tableau de bord', expert: 'Console de pilotage' },
    workforce: { simple: 'Entreprises, Postes & Agents', expert: 'Entreprises, Postes, Agents & Droits' },
    missions: { simple: 'Missions & validations', expert: 'Missions, File & Approbations' },
    control: { simple: 'Journal & crédits', expert: 'Audit, Registre & Quotas' },
    tutor: { simple: 'Répétiteur & Cours', expert: 'Répétiteur · Explication Pédagogique' },
    teacher: { simple: 'Assistant Enseignant', expert: 'Enseignant · Cours & Évaluations' },
    creative: { simple: 'Studio Créatif & Tournage', expert: 'Studio Créatif, Tournage & Production' },
    seo_studio: { simple: 'Audit Visibilité Web', expert: 'Audit Technique Web & Balisage' },
    dev_studio: { simple: 'Atelier Technique', expert: 'Atelier Correctifs & Restauration' },
    runtime: { simple: 'Extensions, Sites & Appareils', expert: 'Extensions, Plateformes, Logiciels & Appareils' },
    network: { simple: 'Bibliothèque & Performance', expert: 'Bibliothèque Partagée, Performance & Expansion' },
    payments: { simple: 'Abonnements & paiements', expert: 'Forfaits, Paiements & Simulation' },
    byom: { simple: 'Moteurs & Modèles IA', expert: 'Moteurs, Modèles IA & Fournisseurs' },
    storage: { simple: 'Coffre fichiers & PDF', expert: 'Coffre Documentaire Chiffré' },
    admin_backoffice: { simple: 'Administration', expert: 'Gouvernance & Modération' },
    site_settings: { simple: 'Réglages Site & SEO', expert: 'Identité, Contacts, GA4, Robots & Sitemap' },
    genuis_seo: { simple: 'Genuis SEO War Room', expert: 'Genuis SEO War Room & Lab Expert' },
    admin_database: { simple: 'Base de données', expert: 'Base de données & Synchro' },
    help: { simple: 'Aide & support', expert: 'Centre d’aide & Tickets' },
    settings: { simple: 'Organisation & sécurité', expert: 'Organisations, Compte & Double Sécurité' },
  },
};

const EN_TEXTS: UiTextBundle = {
  appTitle: 'Universal AI Workforce',
  simpleMode: 'Simple Mode',
  expertMode: 'Expert Mode',
  signIn: 'Sign In',
  signUp: 'Create Account',
  signOut: 'Sign Out',
  newMission: 'New Mission',
  homeSite: 'Home',
  openDashboard: 'Open Dashboard',
  heroEyebrow: 'Global platform for enterprises, teams, and individuals',
  heroTitle: 'Build and direct specialized AI teams across every profession worldwide.',
  heroSubtitle:
    'Create agents, assign any profession, qualifications, schedules, and clear permissions. From corporate operations to personal tutoring, every sensitive action requires your approval.',
  heroPrimaryCta: 'Start Free Workspace',
  heroSecondaryCta: 'Sign In',
  professionsBannerTitle: 'Every profession worldwide, organized by category and sector',
  professionsBannerSubtitle:
    'Select ready-to-use professions across Healthcare, Law, Finance, Engineering, Education, Trades, Commerce, Industry, and Creative Arts — or define your own.',
  securityTitle: 'Your data stays strictly private, isolated, and under human control',
  securitySubtitle:
    'Built to satisfy enterprise security governance as well as individual and family privacy.',
  pricingTitle: 'Plans built for individuals and global enterprises',
  pricingSubtitle: 'Automatically adapted to your local language and currency, changeable anytime.',
  faqTitle: 'Frequently Asked Questions',
  legalNotice: 'Legal Notice',
  privacyPolicy: 'Privacy Policy',
  termsOfUse: 'Terms of Use',
  nav: {
    overview: { simple: 'Dashboard', expert: 'Command Console' },
    workforce: { simple: 'Companies, Positions & Agents', expert: 'Companies, Positions & Rules' },
    missions: { simple: 'Missions & Approvals', expert: 'Missions & Approval Queue' },
    control: { simple: 'Activity & Credits', expert: 'Audit Trail & Ledger' },
    tutor: { simple: 'Tutor & Lessons', expert: 'Role · Pedagogical Course Tutor' },
    teacher: { simple: 'Teacher Assistant', expert: 'Role · Teaching & Grading' },
    creative: { simple: 'Creative & Production Studio', expert: 'Creative, Film Crew & Production' },
    seo_studio: { simple: 'Web Visibility Audit', expert: 'Technical Web Audit & Structured Data' },
    dev_studio: { simple: 'Engineering Studio', expert: 'Code Review & Restore Studio' },
    runtime: { simple: 'Software, Sites & Devices', expert: 'Software Control, Sites & Procedures' },
    network: { simple: 'Network & Performance', expert: 'Shared Network & Performance' },
    payments: { simple: 'Plans & Billing', expert: 'Subscriptions, Payments & Twin' },
    byom: { simple: 'AI Engines & Models', expert: 'AI Engines, Models & Providers' },
    storage: { simple: 'File & PDF Vault', expert: 'Encrypted Document Vault' },
    admin_backoffice: { simple: 'Administration', expert: 'Governance & Moderation' },
    site_settings: { simple: 'Site & SEO Settings', expert: 'Identity, Contacts, GA4, Robots & Sitemap' },
    genuis_seo: { simple: 'Genuis SEO War Room', expert: 'Genuis SEO War Room & Expert Lab' },
    admin_database: { simple: 'Database & Sync', expert: 'Database & Supabase Sync' },
    help: { simple: 'Help & Support', expert: 'Help Center & Tickets' },
    settings: { simple: 'Organization & Security', expert: 'Organizations, Account & 2FA' },
  },
};

const TEXTS: Partial<Record<SupportedLanguage, UiTextBundle>> = {
  fr: FR_TEXTS,
  en: EN_TEXTS,
  es: {
    ...EN_TEXTS,
    simpleMode: 'Modo Simple',
    expertMode: 'Modo Experto',
    signIn: 'Iniciar sesión',
    signUp: 'Crear cuenta',
    signOut: 'Cerrar sesión',
    newMission: 'Nueva misión',
    homeSite: 'Inicio',
    openDashboard: 'Abrir panel',
    heroEyebrow: 'Plataforma mundial para grandes empresas y particulares',
    heroTitle: 'Dirija equipos de IA especializados en todos los oficios del mundo.',
    heroSubtitle:
      'Cree agentes, asigne oficios, cualificaciones, horarios y permisos verificables. Cada acción sensible requiere su aprobación humana.',
    heroPrimaryCta: 'Comenzar gratis',
    heroSecondaryCta: 'Iniciar sesión',
    professionsBannerTitle: 'Todos los oficios del mundo por categoría y sector',
    securityTitle: 'Sus datos permanecen privados, aislados y bajo su control',
    pricingTitle: 'Planes para particulares y grandes empresas',
    faqTitle: 'Preguntas frecuentes',
    legalNotice: 'Aviso legal',
    privacyPolicy: 'Política de privacidad',
    termsOfUse: 'Condiciones de uso',
    nav: {
      overview: { simple: 'Panel principal', expert: 'Consola de control' },
      workforce: { simple: 'Estudio de Agentes y Equipos', expert: 'Agentes, Oficios y Reglas' },
      missions: { simple: 'Misiones y aprobaciones', expert: 'Misiones y Cola de Aprobación' },
      control: { simple: 'Registro y créditos', expert: 'Auditoría y Libro Contable' },
      tutor: { simple: 'Espacio Tutor', expert: 'Oficio · Tutor Socrático' },
      teacher: { simple: 'Espacio Docente', expert: 'Oficio · Asistente Docente' },
      creative: { simple: 'Estudio Creativo', expert: 'Estudio Creativo y Exportación' },
      seo_studio: { simple: 'Auditoría Web', expert: 'Auditoría Técnica Web' },
      dev_studio: { simple: 'Taller Técnico', expert: 'Parches y Restauración' },
      runtime: { simple: 'Software, Sitios y Equipos', expert: 'Control Software y Procesos' },
      network: { simple: 'Red y rendimiento', expert: 'Red Compartida y Rendimiento' },
      payments: { simple: 'Planes y pagos', expert: 'Suscripciones y Simulación' },
      byom: { simple: 'Motores y Modelos IA', expert: 'Motores, Modelos IA y Proveedores' },
      storage: { simple: 'Bóveda de archivos y PDF', expert: 'Almacenamiento Cifrado' },
      admin_backoffice: { simple: 'Administración', expert: 'Gobernanza y Moderación' },
      site_settings: { simple: 'Ajustes Sitio y SEO', expert: 'Identidad, GA4, Robots y Sitemap' },
      genuis_seo: { simple: 'Genuis SEO War Room', expert: 'Genuis SEO War Room y Laboratorio' },
      admin_database: { simple: 'Base de datos', expert: 'Base de datos y Sincronización' },
      help: { simple: 'Ayuda y soporte', expert: 'Centro de Ayuda y Tickets' },
      settings: { simple: 'Organización y seguridad', expert: 'Organizaciones y Doble Seguridad' },
    },
  },
  pt: {
    ...EN_TEXTS,
    simpleMode: 'Modo Simples',
    expertMode: 'Modo Especialista',
    signIn: 'Entrar',
    signUp: 'Criar conta',
    signOut: 'Sair',
    newMission: 'Nova missão',
    homeSite: 'Início',
    openDashboard: 'Abrir painel',
    heroEyebrow: 'Plataforma global para grandes empresas e particulares',
    heroTitle: 'Lidere equipes de IA especializadas em todas as profissões do mundo.',
    heroPrimaryCta: 'Começar grátis',
    heroSecondaryCta: 'Entrar',
    professionsBannerTitle: 'Todas as profissões do mundo por categoria e setor',
    securityTitle: 'Os seus dados ficam privados, isolados e sob o seu controlo',
    pricingTitle: 'Planos para particulares e grandes empresas',
    faqTitle: 'Perguntas frequentes',
    legalNotice: 'Aviso legal',
    privacyPolicy: 'Política de privacidade',
    termsOfUse: 'Termos de utilização',
    nav: {
      ...EN_TEXTS.nav,
      overview: { simple: 'Painel', expert: 'Console de Comando' },
      workforce: { simple: 'Estúdio de Agentes e Equipas', expert: 'Agentes, Profissões e Regras' },
      missions: { simple: 'Missões e aprovações', expert: 'Missões e Fila' },
      storage: { simple: 'Cofre de ficheiros e PDF', expert: 'Armazenamento Cifrado' },
      settings: { simple: 'Organização e segurança', expert: 'Organizações e Dupla Segurança' },
    },
  },
  de: {
    ...EN_TEXTS,
    simpleMode: 'Einfach-Modus',
    expertMode: 'Experten-Modus',
    signIn: 'Anmelden',
    signUp: 'Konto erstellen',
    signOut: 'Abmelden',
    newMission: 'Neue Aufgabe',
    homeSite: 'Startseite',
    openDashboard: 'Dashboard öffnen',
    heroEyebrow: 'Globale Plattform für Unternehmen und Privatpersonen',
    heroTitle: 'Steuern Sie spezialisierte KI-Teams für alle Berufe weltweit.',
    heroPrimaryCta: 'Kostenlos starten',
    heroSecondaryCta: 'Anmelden',
    professionsBannerTitle: 'Alle Berufe weltweit nach Kategorie und Branche',
    securityTitle: 'Ihre Daten bleiben privat, isoliert und unter Ihrer Kontrolle',
    pricingTitle: 'Tarife für Privatpersonen und Großunternehmen',
    faqTitle: 'Häufige Fragen',
    legalNotice: 'Impressum',
    privacyPolicy: 'Datenschutzerklärung',
    termsOfUse: 'Nutzungsbedingungen',
    nav: {
      ...EN_TEXTS.nav,
      overview: { simple: 'Dashboard', expert: 'Steuerungskonsole' },
      workforce: { simple: 'Agenten- & Team-Studio', expert: 'Agenten, Berufe & Regeln' },
      storage: { simple: 'Datei- & PDF-Tresor', expert: 'Verschlüsselter Datentresor' },
      settings: { simple: 'Organisation & Sicherheit', expert: 'Organisationen & 2FA-Schutz' },
    },
  },
  it: {
    ...EN_TEXTS,
    simpleMode: 'Modalità Semplice',
    expertMode: 'Modalità Esperto',
    signIn: 'Accedi',
    signUp: 'Crea account',
    signOut: 'Esci',
    homeSite: 'Home',
    openDashboard: 'Apri dashboard',
    heroEyebrow: 'Piattaforma globale per grandi aziende e privati',
    heroTitle: 'Guida team IA specializzati in tutte le professioni del mondo.',
    heroPrimaryCta: 'Inizia gratis',
    heroSecondaryCta: 'Accedi',
    professionsBannerTitle: 'Tutte le professioni del mondo per categoria e settore',
    securityTitle: 'I tuoi dati restano privati, isolati e sotto il tuo controllo',
    legalNotice: 'Note legali',
    privacyPolicy: 'Informativa sulla privacy',
    termsOfUse: 'Termini di utilizzo',
  },
  ar: {
    ...EN_TEXTS,
    simpleMode: 'الوضع البسيط',
    expertMode: 'وضع الخبراء',
    signIn: 'تسجيل الدخول',
    signUp: 'إنشاء حساب',
    signOut: 'تسجيل الخروج',
    newMission: 'مهمة جديدة',
    homeSite: 'الرئيسية',
    openDashboard: 'فتح لوحة التحكم',
    heroEyebrow: 'منصة عالمية للشركات الكبرى والأفراد',
    heroTitle: 'قُد فرق ذكاء اصطناعي متخصصة في جميع المهن حول العالم.',
    heroSubtitle:
      'أنشئ وكلاءك وحدد مهنهم ومؤهلاتهم وجداولهم وصلاحياتهم بدقة، مع موافقة بشرية إلزامية قبل أي إجراء حساس.',
    heroPrimaryCta: 'ابدأ مجاناً',
    heroSecondaryCta: 'تسجيل الدخول',
    professionsBannerTitle: 'جميع المهن في العالم مصنفة حسب الفئة والقطاع',
    securityTitle: 'بياناتك تبقى خاصة ومعزولة وتحت إشرافك الكامل',
    pricingTitle: 'خطط مصممة للأفراد والشركات الكبرى',
    faqTitle: 'الأسئلة الشائعة',
    legalNotice: 'الإشعار القانوني',
    privacyPolicy: 'سياسة الخصوصية',
    termsOfUse: 'شروط الاستخدام',
    nav: {
      overview: { simple: 'لوحة التحكم', expert: 'وحدة القيادة' },
      workforce: { simple: 'استوديو الوكلاء والفرق', expert: 'الوكلاء والمهن والصلاحيات' },
      missions: { simple: 'المهام والموافقات', expert: 'سجل المهام والاعتماد' },
      control: { simple: 'السجل والرصيد', expert: 'سجل التدقيق والمحاسبة' },
      tutor: { simple: 'المعلم الخاص', expert: 'مهنة · المعلم التفاعلي' },
      teacher: { simple: 'مساعد التدريس', expert: 'مهنة · مساعد المعلم' },
      creative: { simple: 'الاستوديو الإبداعي', expert: 'الإبداع وتصدير الملفات' },
      seo_studio: { simple: 'تدقيق الظهور الرقمي', expert: 'التدقيق التقني للمواقع' },
      dev_studio: { simple: 'ورشة الهندسة', expert: 'مراجعة الشيفرة والاستعادة' },
      runtime: { simple: 'البرامج والمواقع والأجهزة', expert: 'التحكم في البرامج والإجراءات' },
      network: { simple: 'الشبكة والأداء', expert: 'الشبكة المشتركة والأداء' },
      payments: { simple: 'الاشتراكات والمدفوعات', expert: 'الباقات والمدفوعات والمحاكاة' },
      byom: { simple: 'نماذج ذكاء خارجية', expert: 'ربط النماذج الخارجية' },
      storage: { simple: 'خزنة الملفات والوثائق', expert: 'الخزنة الرقمية المشفرة' },
      admin_backoffice: { simple: 'الإدارة', expert: 'الحوكمة والإشراف' },
      site_settings: { simple: 'إعدادات الموقع وSEO', expert: 'الهوية والتحليلات وخريطة الموقع' },
      genuis_seo: { simple: 'مختبر Genuis SEO', expert: 'غرفة عمليات Genuis SEO والمختبر' },
      admin_database: { simple: 'قاعدة البيانات والمزامنة', expert: 'قاعدة البيانات ومزامنة سوبابيز' },
      help: { simple: 'المساعدة والدعم', expert: 'مركز المساعدة والتذاكر' },
      settings: { simple: 'المؤسسة والأمان', expert: 'المؤسسات والحماية الثنائية' },
    },
  },
  sw: {
    ...EN_TEXTS,
    signIn: 'Ingia',
    signUp: 'Fungua Akaunti',
    signOut: 'Toka',
    homeSite: 'Mwanzo',
    openDashboard: 'Fungua Dashibodi',
    heroEyebrow: 'Jukwaa la kimataifa kwa makampuni makubwa na watu binafsi',
    heroTitle: 'Unda na uongoze timu za wataalamu wa AI katika taaluma zote duniani.',
    heroPrimaryCta: 'Anza Bure',
    heroSecondaryCta: 'Ingia',
    professionsBannerTitle: 'Taaluma zote duniani kwa kategoria na sekta',
    securityTitle: 'Data yako inabaki salama, imetengwa na chini ya udhibiti wako',
    legalNotice: 'Notisi ya Kisheria',
    privacyPolicy: 'Sera ya Faragha',
    termsOfUse: 'Masharti ya Matumizi',
  },
  yo: {
    ...EN_TEXTS,
    signIn: 'Wọlé',
    signUp: 'Ṣẹ̀dá Àkọọ́lẹ̀',
    signOut: 'Jáde',
    homeSite: 'Ilé',
    heroEyebrow: 'Pẹpẹ àgbáyé fún ilé-iṣẹ́ ńlá àti ẹnìkọ̀ọ̀kan',
    heroTitle: 'Darí àwọn ẹgbẹ́ amọ̀ja AI ní gbogbo iṣẹ́ àgbáyé.',
    heroPrimaryCta: 'Bẹ̀rẹ̀ lọ́fẹ̀ẹ́',
    heroSecondaryCta: 'Wọlé',
    professionsBannerTitle: 'Gbogbo iṣẹ́ lágbàáyé ní ìpín àti ẹ̀ka',
    legalNotice: 'Àkíyèsí Òfin',
    privacyPolicy: 'Ìlànà Àṣírí',
    termsOfUse: 'Àwọn Òfin Lílò',
  },
  wo: {
    ...FR_TEXTS,
    signIn: 'Dugg',
    signUp: 'Ubbi kont',
    signOut: 'Génn',
    homeSite: 'Dal bi',
    heroEyebrow: 'Platform bu àdduna bi ngir entreprees yu mag yi ak kenn ku nekk',
    heroTitle: 'Saytu sa liggéeykat yi ci bépp liggéey ci àdduna bi.',
    heroPrimaryCta: 'Tàmbali ci njàng mi',
    heroSecondaryCta: 'Dugg',
    professionsBannerTitle: 'Liggéey yépp ci àdduna bi ci séen xeet ak séen wàll',
    legalNotice: 'Yëgle ci yoon',
    privacyPolicy: 'Sutural sa dundin',
    termsOfUse: 'Sàrt yu jëfandikoo',
  },
  zh: {
    ...EN_TEXTS,
    simpleMode: '简洁模式',
    expertMode: '专家模式',
    signIn: '登录',
    signUp: '创建账户',
    signOut: '退出',
    newMission: '新建任务',
    homeSite: '首页',
    openDashboard: '进入控制台',
    heroEyebrow: '面向大型企业与个人的全球智能工作平台',
    heroTitle: '组建并管理覆盖全球各行业的专业 AI 团队。',
    heroPrimaryCta: '免费开始',
    heroSecondaryCta: '登录',
    professionsBannerTitle: '涵盖全球所有行业与职业分类',
    securityTitle: '您的数据严格保密、隔离存储，并始终由人工掌控',
    pricingTitle: '适合个人与大型企业的透明方案',
    faqTitle: '常见问题',
    legalNotice: '法律声明',
    privacyPolicy: '隐私政策',
    termsOfUse: '使用条款',
  },
  ja: {
    ...EN_TEXTS,
    simpleMode: 'シンプル',
    expertMode: 'エキスパート',
    signIn: 'ログイン',
    signUp: 'アカウント作成',
    signOut: 'ログアウト',
    newMission: '新規ミッション',
    homeSite: 'ホーム',
    openDashboard: 'ダッシュボードへ',
    heroEyebrow: '大企業から個人まで対応するグローバル業務基盤',
    heroTitle: '世界中のあらゆる職種に対応する専門 AI チームを統括。',
    heroPrimaryCta: '無料で始める',
    heroSecondaryCta: 'ログイン',
    professionsBannerTitle: '世界の全職種をカテゴリー・業種別に網羅',
    securityTitle: 'データは完全に分離・暗号化され、常に人間の承認下で管理されます',
    legalNotice: '法的表記',
    privacyPolicy: 'プライバシーポリシー',
    termsOfUse: '利用規約',
  },
  hi: {
    ...EN_TEXTS,
    signIn: 'साइन इन करें',
    signUp: 'खाता बनाएं',
    signOut: 'साइन आउट',
    homeSite: 'होम',
    openDashboard: 'डैशबोर्ड खोलें',
    heroEyebrow: 'बड़े उद्यमों और व्यक्तियों के लिए वैश्विक प्लेटफ़ॉर्म',
    heroTitle: 'दुनिया भर के हर व्यवसाय के लिए विशेषज्ञ AI टीम का नेतृत्व करें।',
    heroPrimaryCta: 'मुफ़्त शुरू करें',
    heroSecondaryCta: 'साइन इन करें',
    professionsBannerTitle: 'श्रेणी और क्षेत्र के अनुसार दुनिया भर के सभी व्यवसाय',
    securityTitle: 'आपका डेटा पूरी तरह निजी, सुरक्षित और आपके नियंत्रण में रहता है',
    legalNotice: 'कानूनी सूचना',
    privacyPolicy: 'गोपनीयता नीति',
    termsOfUse: 'उपयोग की शर्तें',
  },
  id: {
    ...EN_TEXTS,
    signIn: 'Masuk',
    signUp: 'Buat Akun',
    signOut: 'Keluar',
    homeSite: 'Beranda',
    openDashboard: 'Buka Dasbor',
    heroEyebrow: 'Platform global untuk perusahaan besar dan individu',
    heroTitle: 'Kelola tim AI spesialis untuk seluruh profesi di dunia.',
    heroPrimaryCta: 'Mulai Gratis',
    heroSecondaryCta: 'Masuk',
    professionsBannerTitle: 'Semua profesi di seluruh dunia berdasarkan kategori dan sektor',
    securityTitle: 'Data Anda tetap pribadi, terisolasi, dan dalam kendali manusia',
    legalNotice: 'Pemberitahuan Hukum',
    privacyPolicy: 'Kebijakan Privasi',
    termsOfUse: 'Ketentuan Penggunaan',
  },
};

export function getUiTexts(lang: SupportedLanguage, mode: UiMode) {
  const t = TEXTS[lang] || FR_TEXTS;
  return {
    ...t,
    label: (id: NavSectionId) => (t.nav[id] || FR_TEXTS.nav[id])[mode],
  };
}
