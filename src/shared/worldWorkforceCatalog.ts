// ============================================================================
// Geniis (Groupe Genuis Box)
// Catalogue Mondial Exhaustif des Départements & Postes Préexistants
// 24 Départements Internationaux & Plus de 180 Postes Métiers Préconfigurés
// ============================================================================

export interface WorldDepartmentInfo {
  id: string;
  name: string;
  code: string;
  iconName: string;
  description: string;
  typicalSoftware: string[];
}

export interface WorldJobPositionTemplate {
  id: string;
  title: string;
  department: string;
  hierarchyTier: 1 | 2 | 3 | 4 | 5;
  requiresHumanEscalation: boolean;
  requiredSoftware: string[];
  responsibilities: string[];
  domain: string;
  sector: string;
  regionFocus?: string;
  keywords: string[];
}

export const WORLD_DEPARTMENTS: WorldDepartmentInfo[] = [
  {
    "id": "dept-direction",
    "name": "Direction & Gouvernance Générale",
    "code": "DIR",
    "iconName": "Building2",
    "description": "Stratégie générale, arbitrage budgétaire, gouvernance et relations institutionnelles.",
    "typicalSoftware": [
      "ERP SAP/Odoo",
      "Notion Workspace",
      "Slack Enterprise",
      "PowerBI"
    ]
  },
  {
    "id": "dept-finance",
    "name": "Finance, Trésorerie & Comptabilité",
    "code": "FIN",
    "iconName": "DollarSign",
    "description": "Tenue des comptes, déclarations fiscales, facturation, trésorerie et audits financiers.",
    "typicalSoftware": [
      "Sage 100",
      "Pennylane",
      "QuickBooks",
      "Excel Pro / Calc",
      "Stripe Dashboard"
    ]
  },
  {
    "id": "dept-juridique",
    "name": "Juridique, Fiscalité & Conformité Réglementaire",
    "code": "JUR",
    "iconName": "Scale",
    "description": "Veille réglementaire, rédaction de contrats, conformité RGPD/OHADA et contentieux.",
    "typicalSoftware": [
      "LexisNexis",
      "DocuSign",
      "Jus Mundi",
      "Coffre Chiffré Genuis Vault"
    ]
  },
  {
    "id": "dept-rh",
    "name": "Ressources Humaines & Recrutement Mondial",
    "code": "RH",
    "iconName": "Users",
    "description": "Gestion des talents, paie, contrats de travail, onboarding et climat social.",
    "typicalSoftware": [
      "Lucca",
      "Personio",
      "Workday",
      "LinkedIn Talent Hub"
    ]
  },
  {
    "id": "dept-marketing",
    "name": "Marketing, Marque & Genuis SEO",
    "code": "MKT",
    "iconName": "TrendingUp",
    "description": "Positionnement de marque, SEO programmatique, acquisition digitale, campagnes multi-canaux.",
    "typicalSoftware": [
      "Genuis SEO War Room",
      "Google Analytics GA4",
      "Google Search Console",
      "Semrush",
      "HubSpot"
    ]
  },
  {
    "id": "dept-commercial",
    "name": "Ventes, Commerce & Relations Client",
    "code": "COM",
    "iconName": "Briefcase",
    "description": "Prospection B2B/B2C, négociation commerciale, closing, fidélisation et CRM.",
    "typicalSoftware": [
      "Salesforce",
      "HubSpot CRM",
      "Pipedrive",
      "WhatsApp Business API"
    ]
  },
  {
    "id": "dept-studios",
    "name": "Studios Créatifs, Tournage & Production Audiovisuelle",
    "code": "STU",
    "iconName": "Video",
    "description": "Équipe de tournage et de production, infographie, modélisation 3D, motion design et son.",
    "typicalSoftware": [
      "DaVinci Resolve",
      "Adobe Premiere Pro",
      "Blender",
      "Figma",
      "Audacity"
    ]
  },
  {
    "id": "dept-tech",
    "name": "Ingénierie Logicielle, DevOps & IA",
    "code": "TECH",
    "iconName": "Code",
    "description": "Développement web/mobile, architecture cloud, CI/CD, sécurité applicative et modèles IA.",
    "typicalSoftware": [
      "GitHub / GitLab",
      "Docker / Kubernetes",
      "PostgreSQL / Supabase",
      "VS Code",
      "Grafana"
    ]
  },
  {
    "id": "dept-education",
    "name": "Éducation, Répétiteurs & Pédagogie des Cours",
    "code": "EDU",
    "iconName": "GraduationCap",
    "description": "Explication pédagogique des cours, répétiteur socratique, correction de devoirs et tuteur.",
    "typicalSoftware": [
      "Genuis Socratic Tutor",
      "Pronote",
      "Canvas LMS",
      "Moodle",
      "GeoGebra"
    ]
  },
  {
    "id": "dept-rd",
    "name": "Recherche & Développement (R&D)",
    "code": "RD",
    "iconName": "FlaskConical",
    "description": "Innovation technologique, brevets, prototypage scientifique et expérimentations.",
    "typicalSoftware": [
      "JupyterLab",
      "MATLAB",
      "Google Scholar / ArXiv",
      "SolidWorks"
    ]
  },
  {
    "id": "dept-sante",
    "name": "Santé, Soins & Pharmacie Encadrée",
    "code": "SANTE",
    "iconName": "HeartPulse",
    "description": "Assistance clinique encadrée, gestion de dossiers patients, triage et suivi posologique.",
    "typicalSoftware": [
      "Doctolib Pro",
      "DMP Santé",
      "VIDAL Recueil Médical",
      "Epic Systems"
    ]
  },
  {
    "id": "dept-logistique",
    "name": "Logistique, Chaîne d’Approvisionnement & Achats",
    "code": "LOG",
    "iconName": "Truck",
    "description": "Gestion des stocks, fret international, suivi de commandes et optimisation des flux.",
    "typicalSoftware": [
      "Odoo Inventory",
      "SAP SCM",
      "ShipStation",
      "Excel Pro Logistique"
    ]
  },
  {
    "id": "dept-industrie",
    "name": "Industrie, Maintenance & Robotique",
    "code": "IND",
    "iconName": "Wrench",
    "description": "Contrôle qualité, maintenance prédictive, automatisation d’ateliers et sécurité usine.",
    "typicalSoftware": [
      "GMAO Dimo Maint",
      "Siemens TIA Portal",
      "Autodesk Inventor"
    ]
  },
  {
    "id": "dept-btp",
    "name": "Bâtiment, Travaux Publics & Architecture (BTP)",
    "code": "BTP",
    "iconName": "HardHat",
    "description": "Plans d’architecte, métrés, suivi de chantiers, conformité normes DTU/Eurocodes.",
    "typicalSoftware": [
      "AutoCAD",
      "Revit BIM",
      "Archicad",
      "Batappli"
    ]
  },
  {
    "id": "dept-agriculture",
    "name": "Agriculture, Agro-alimentaire & Élevage",
    "code": "AGRI",
    "iconName": "Leaf",
    "description": "Suivi agronomique des parcelles, météo agricole, rendements et transformation locale.",
    "typicalSoftware": [
      "Agreo",
      "Sentinel Hub Satellite",
      "MesParcelles",
      "Excel Pro Agronomie"
    ]
  },
  {
    "id": "dept-hotellerie",
    "name": "Hôtellerie, Restauration & Tourisme",
    "code": "HOTEL",
    "iconName": "Utensils",
    "description": "Gestion hôtelière PMS, réservations, fiches techniques cuisine et conciergerie VIP.",
    "typicalSoftware": [
      "Opera PMS",
      "Mews",
      "TheFork Manager",
      "TripAdvisor Dashboard"
    ]
  },
  {
    "id": "dept-artisanat",
    "name": "Artisanat d’Art, Mode & Métiers Pratiques",
    "code": "ART",
    "iconName": "Scissors",
    "description": "Couture, ébénisterie, maroquinerie, gestion des devis d’atelier et personnalisation.",
    "typicalSoftware": [
      "CLO 3D Mode",
      "SketchUp Pro",
      "Square POS",
      "Instagram Commerce"
    ]
  },
  {
    "id": "dept-banque",
    "name": "Banque, Microfinance & Assurances",
    "code": "BNK",
    "iconName": "Landmark",
    "description": "Octroi de micro-crédits, analyse de solvabilité, souscription assurance et KYC/LCB-FT.",
    "typicalSoftware": [
      "Finacle",
      "Temenos T24",
      "CreditInfo Hub",
      "FeexPay Gateway"
    ]
  },
  {
    "id": "dept-energie",
    "name": "Énergie, Environnement & Développement Durable",
    "code": "NRG",
    "iconName": "Sun",
    "description": "Dimensionnement solaire, bilans carbone, audits énergétiques et recyclage.",
    "typicalSoftware": [
      "PVsyst",
      "Bilan Carbone ADEME",
      "HOMER Energy Pro"
    ]
  },
  {
    "id": "dept-securite",
    "name": "Sécurité, Cyberdéfense & Audit",
    "code": "SEC",
    "iconName": "Shield",
    "description": "SOC, détection d’intrusions, gestion des clés de chiffrement et conformité ISO 27001.",
    "typicalSoftware": [
      "Wazuh SIEM",
      "Wireshark",
      "Burp Suite",
      "Genuis Vault Monitor"
    ]
  },
  {
    "id": "dept-rp",
    "name": "Relations Publiques, Presse & Communication",
    "code": "RP",
    "iconName": "Megaphone",
    "description": "Communiqués de presse, gestion de crise, relations journalistes et prises de parole.",
    "typicalSoftware": [
      "Cision",
      "Notion Press Room",
      "Canva Pro",
      "Twitter/X Broadcast"
    ]
  },
  {
    "id": "dept-public",
    "name": "Services Publics & Administration Territoriale",
    "code": "PUB",
    "iconName": "Landmark",
    "description": "État civil, marchés publics, instruction de dossiers citoyens et correspondances.",
    "typicalSoftware": [
      "Chorus Pro",
      "FranceConnect Pro",
      "Actuel État Civil"
    ]
  },
  {
    "id": "dept-transport",
    "name": "Transport, Aéronautique & Maritime",
    "code": "TRP",
    "iconName": "Navigation",
    "description": "Gestion de flotte, plans de vol, transit maritime, douanes et suivi des conteneurs.",
    "typicalSoftware": [
      "CargoWise",
      "FlightAware Pro",
      "Navis N4",
      "TomTom Telematics"
    ]
  },
  {
    "id": "dept-support",
    "name": "Support Client & Satisfaction 24/7",
    "code": "SUP",
    "iconName": "Headphones",
    "description": "Assistance multi-lingue omnicanale, gestion des tickets, FAQ interactive et SLA.",
    "typicalSoftware": [
      "Zendesk Support",
      "Freshdesk",
      "Intercom",
      "WhatsApp Helpdesk"
    ]
  },
  {
    "id": "dept-data",
    "name": "Analyse DATA, Business Intelligence & Big Data",
    "code": "DATA",
    "iconName": "BarChart3",
    "description": "Data Analytics, pipelines ETL, entrepôts SQL/BigQuery, tableaux de bord Power BI/Metabase et prévisions statistiques.",
    "typicalSoftware": [
      "Power BI",
      "BigQuery / Snowflake",
      "Metabase",
      "Python / SQL"
    ]
  },
  {
    "id": "dept-tracking",
    "name": "Tracking GPS, Géolocalisation & Télématique IoT",
    "code": "GPS",
    "iconName": "Navigation",
    "description": "Suivi temps réel des véhicules et marchandises, géofencing, contrôle carburant, balises OBD-II/IoT et optimisation de tournées.",
    "typicalSoftware": [
      "Traccar GPS",
      "Wialon Fleet",
      "MQTT IoT Broker",
      "Google Maps Routes"
    ]
  }
];

export const WORLD_JOB_POSITIONS: WorldJobPositionTemplate[] = [
  {
    "id": "pos-dir-president-directeur-general-pdg-ceo-1",
    "title": "Président Directeur Général (PDG / CEO)",
    "department": "Direction & Gouvernance Générale",
    "hierarchyTier": 5,
    "requiresHumanEscalation": true,
    "requiredSoftware": [
      "ERP SAP/Odoo",
      "Notion Workspace",
      "PowerBI"
    ],
    "responsibilities": [
      "Définition de la vision stratégique et des objectifs annuels",
      "Arbitrage des investissements majeurs et croissance internationale",
      "Validation des recrutements de cadres dirigeants et partenariats clés"
    ],
    "domain": "Management Stratégique",
    "sector": "Gouvernance",
    "keywords": [
      "président",
      "directeur",
      "général",
      "pdg",
      "ceo",
      "dir",
      "management stratégique",
      "gouvernance"
    ]
  },
  {
    "id": "pos-dir-directeur-general-adjoint-operations-coo-2",
    "title": "Directeur Général Adjoint / Opérations (COO)",
    "department": "Direction & Gouvernance Générale",
    "hierarchyTier": 4,
    "requiresHumanEscalation": true,
    "requiredSoftware": [
      "ERP SAP/Odoo",
      "Slack Enterprise",
      "Jira Alignment"
    ],
    "responsibilities": [
      "Pilotage opérationnel de tous les départements",
      "Suivi de la productivité et des indicateurs de performance clés (KPI)",
      "Mise en œuvre concrète des arbitrages du comité de direction"
    ],
    "domain": "Opérations Générales",
    "sector": "Direction",
    "keywords": [
      "directeur",
      "général",
      "adjoint",
      "opérations",
      "coo",
      "dir",
      "opérations générales",
      "direction"
    ]
  },
  {
    "id": "pos-dir-secretaire-general-relations-institution-3",
    "title": "Secrétaire Général & Relations Institutionnelles",
    "department": "Direction & Gouvernance Générale",
    "hierarchyTier": 4,
    "requiresHumanEscalation": true,
    "requiredSoftware": [
      "Notion Workspace",
      "Chorus Pro",
      "Coffre Chiffré Genuis Vault"
    ],
    "responsibilities": [
      "Supervision de la conformité statutaire et des assemblées générales",
      "Gestion des relations avec les ministères, ambassades et régulateurs",
      "Coordination des délégations officielles et protocoles"
    ],
    "domain": "Gouvernance Publique",
    "sector": "Direction",
    "keywords": [
      "secrétaire",
      "général",
      "relations",
      "institutionnelles",
      "dir",
      "gouvernance publique",
      "direction"
    ]
  },
  {
    "id": "pos-dir-directeur-de-la-strategie-croissance-int-4",
    "title": "Directeur de la Stratégie & Croissance Internationale",
    "department": "Direction & Gouvernance Générale",
    "hierarchyTier": 4,
    "requiresHumanEscalation": true,
    "requiredSoftware": [
      "PowerBI",
      "Tableau",
      "Notion Workspace"
    ],
    "responsibilities": [
      "Veille concurrentielle et analyse des opportunités de diversification",
      "Planification des ouvertures de filiales en Afrique, Europe et Amériques",
      "Modélisation des scénarios macroéconomiques"
    ],
    "domain": "Stratégie & M&A",
    "sector": "Direction",
    "keywords": [
      "directeur",
      "stratégie",
      "croissance",
      "internationale",
      "dir",
      "stratégie & m&a",
      "direction"
    ]
  },
  {
    "id": "pos-dir-responsable-rse-ethique-impact-societal-5",
    "title": "Responsable RSE, Éthique & Impact Sociétal",
    "department": "Direction & Gouvernance Générale",
    "hierarchyTier": 3,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "Bilan Carbone",
      "Notion Workspace",
      "ESG Reporting Tool"
    ],
    "responsibilities": [
      "Élaboration et suivi de la charte éthique et environnementale",
      "Mesure des retombées positives locales et inclusion numérique",
      "Coordination des audits extra-financiers"
    ],
    "domain": "Développement Durable",
    "sector": "Gouvernance",
    "keywords": [
      "responsable",
      "rse",
      "éthique",
      "impact",
      "sociétal",
      "dir",
      "développement durable",
      "gouvernance"
    ]
  },
  {
    "id": "pos-dir-administrateur-independant-de-conseil-6",
    "title": "Administrateur Indépendant de Conseil",
    "department": "Direction & Gouvernance Générale",
    "hierarchyTier": 5,
    "requiresHumanEscalation": true,
    "requiredSoftware": [
      "Coffre Chiffré Genuis Vault",
      "Teams Enterprise"
    ],
    "responsibilities": [
      "Contrôle impartial des décisions stratégiques du conseil d’administration",
      "Apport d’expertise sectorielle neutre et prévention des conflits d’intérêts",
      "Recommandations pour la solidité financière à long terme"
    ],
    "domain": "Gouvernance Indépendante",
    "sector": "Direction",
    "keywords": [
      "administrateur",
      "indépendant",
      "conseil",
      "dir",
      "gouvernance indépendante",
      "direction"
    ]
  },
  {
    "id": "pos-dir-chef-de-cabinet-chief-of-staff-7",
    "title": "Chef de Cabinet / Chief of Staff",
    "department": "Direction & Gouvernance Générale",
    "hierarchyTier": 3,
    "requiresHumanEscalation": true,
    "requiredSoftware": [
      "Notion Workspace",
      "Slack Enterprise",
      "Google Calendar Pro"
    ],
    "responsibilities": [
      "Préparation des dossiers confidentiels et briefings de la direction",
      "Supervision des projets transversaux urgents",
      "Filtre stratégique des sollicitations internes et externes"
    ],
    "domain": "Coordination Exécutive",
    "sector": "Direction",
    "keywords": [
      "chef",
      "cabinet",
      "chief",
      "staff",
      "dir",
      "coordination exécutive",
      "direction"
    ]
  },
  {
    "id": "pos-dir-directeur-de-la-transformation-digitale--8",
    "title": "Directeur de la Transformation Digitale & IA",
    "department": "Direction & Gouvernance Générale",
    "hierarchyTier": 4,
    "requiresHumanEscalation": true,
    "requiredSoftware": [
      "Jira Software",
      "Genuis Studio Console",
      "Miro Board"
    ],
    "responsibilities": [
      "Conduite du changement vers l’automatisation souveraine et l’IA éthique",
      "Modernisation des outils de collaboration et formation des équipes",
      "Alignement des investissements technologiques sur la valeur métier"
    ],
    "domain": "Innovation Numérique",
    "sector": "Direction",
    "keywords": [
      "directeur",
      "transformation",
      "digitale",
      "dir",
      "innovation numérique",
      "direction"
    ]
  },
  {
    "id": "pos-fin-comptable-general-fiscaliste-9",
    "title": "Comptable Général & Fiscaliste",
    "department": "Finance, Trésorerie & Comptabilité",
    "hierarchyTier": 3,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "Sage 100",
      "Pennylane",
      "Excel Pro / Calc",
      "Stripe"
    ],
    "responsibilities": [
      "Tenue des journaux comptables (achats, ventes, banques)",
      "Établissement des liasses fiscales, TVA et déclarations OHADA/CGI",
      "Rapprochements bancaires quotidiens et clôtures mensuelles"
    ],
    "domain": "Comptabilité Générale",
    "sector": "Finance",
    "keywords": [
      "comptable",
      "général",
      "fiscaliste",
      "fin",
      "comptabilité générale",
      "finance"
    ]
  },
  {
    "id": "pos-fin-directeur-administratif-financier-daf-10",
    "title": "Directeur Administratif & Financier (DAF)",
    "department": "Finance, Trésorerie & Comptabilité",
    "hierarchyTier": 5,
    "requiresHumanEscalation": true,
    "requiredSoftware": [
      "SAP Finance",
      "PowerBI",
      "Stripe Dashboard",
      "Pennylane"
    ],
    "responsibilities": [
      "Pilotage de la trésorerie globale et relations avec les banques partenaires",
      "Validation des budgets prévisionnels et contrôle des marges opérationnelles",
      "Négociation des lignes de crédit et levées de fonds"
    ],
    "domain": "Direction Financière",
    "sector": "Finance",
    "keywords": [
      "directeur",
      "administratif",
      "financier",
      "daf",
      "fin",
      "direction financière",
      "finance"
    ]
  },
  {
    "id": "pos-fin-controleur-de-gestion-performance-financ-11",
    "title": "Contrôleur de Gestion & Performance Financière",
    "department": "Finance, Trésorerie & Comptabilité",
    "hierarchyTier": 3,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "Excel Pro / Calc",
      "PowerBI",
      "Odoo Finance"
    ],
    "responsibilities": [
      "Analyse des écarts entre prévisions et réalisations budgétaires",
      "Calcul des coûts de revient par agent, mission et pôle d’activité",
      "Conception des tableaux de bord financiers pour la direction"
    ],
    "domain": "Contrôle de Gestion",
    "sector": "Finance",
    "keywords": [
      "contrôleur",
      "gestion",
      "performance",
      "financière",
      "fin",
      "contrôle de gestion",
      "finance"
    ]
  },
  {
    "id": "pos-fin-tresorier-d-entreprise-gestion-des-liqui-12",
    "title": "Trésorier d’Entreprise & Gestion des Liquidités",
    "department": "Finance, Trésorerie & Comptabilité",
    "hierarchyTier": 3,
    "requiresHumanEscalation": true,
    "requiredSoftware": [
      "Kyriba",
      "FeexPay Gateway",
      "Stripe Dashboard"
    ],
    "responsibilities": [
      "Suivi en temps réel des soldes bancaires multi-devises (XOF, EUR, USD)",
      "Placement des excédents et couverture du risque de change",
      "Validation finale des ordres de virement et approvisionnements"
    ],
    "domain": "Trésorerie",
    "sector": "Finance",
    "keywords": [
      "trésorier",
      "d’entreprise",
      "gestion",
      "des",
      "liquidités",
      "fin",
      "trésorerie",
      "finance"
    ]
  },
  {
    "id": "pos-fin-auditeur-interne-risques-financiers-13",
    "title": "Auditeur Interne & Risques Financiers",
    "department": "Finance, Trésorerie & Comptabilité",
    "hierarchyTier": 4,
    "requiresHumanEscalation": true,
    "requiredSoftware": [
      "Excel Pro",
      "AuditBoard",
      "Coffre Chiffré"
    ],
    "responsibilities": [
      "Vérification de la conformité des procédures comptables internes",
      "Détection proactive des anomalies de facturation ou tentatives de fraude",
      "Rédaction de rapports de recommandation pour le comité d’audit"
    ],
    "domain": "Audit & Contrôle",
    "sector": "Finance",
    "keywords": [
      "auditeur",
      "interne",
      "risques",
      "financiers",
      "fin",
      "audit & contrôle",
      "finance"
    ]
  },
  {
    "id": "pos-fin-gestionnaire-de-paie-declarations-social-14",
    "title": "Gestionnaire de Paie & Déclarations Sociales",
    "department": "Finance, Trésorerie & Comptabilité",
    "hierarchyTier": 2,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "Silae",
      "Lucca Paie",
      "Sage Paie"
    ],
    "responsibilities": [
      "Calcul des bulletins de salaire, primes, congés et retenues",
      "Télédéclarations auprès des caisses de sécurité sociale (CNSS, URSSAF)",
      "Gestion des attestations d’emploi et soldes de tout compte"
    ],
    "domain": "Paie & Social",
    "sector": "Finance",
    "keywords": [
      "gestionnaire",
      "paie",
      "déclarations",
      "sociales",
      "fin",
      "paie & social",
      "finance"
    ]
  },
  {
    "id": "pos-fin-analyste-financier-m-a-investissements-15",
    "title": "Analyste Financier M&A & Investissements",
    "department": "Finance, Trésorerie & Comptabilité",
    "hierarchyTier": 3,
    "requiresHumanEscalation": true,
    "requiredSoftware": [
      "Bloomberg Terminal",
      "Excel Pro",
      "FactSet"
    ],
    "responsibilities": [
      "Modélisation financière de valorisation d’entreprises et d’actifs",
      "Évaluation des retours sur investissement (ROI) de nouveaux projets",
      "Rédaction des mémorandums d’investissement pour les bailleurs"
    ],
    "domain": "Analyse Financière",
    "sector": "Finance",
    "keywords": [
      "analyste",
      "financier",
      "m&a",
      "investissements",
      "fin",
      "analyse financière",
      "finance"
    ]
  },
  {
    "id": "pos-fin-comptable-fournisseurs-facturation-clien-16",
    "title": "Comptable Fournisseurs & Facturation Client",
    "department": "Finance, Trésorerie & Comptabilité",
    "hierarchyTier": 2,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "Pennylane",
      "QuickBooks",
      "Excel Pro"
    ],
    "responsibilities": [
      "Saisie et imputation des factures fournisseurs avec vérification des bons de commande",
      "Émission des factures clients et suivi rigoureux des relances d’impayés",
      "Mise à jour régulière de la balance âgée"
    ],
    "domain": "Comptabilité Tiers",
    "sector": "Finance",
    "keywords": [
      "comptable",
      "fournisseurs",
      "facturation",
      "client",
      "fin",
      "comptabilité tiers",
      "finance"
    ]
  },
  {
    "id": "pos-jur-directeur-juridique-chief-legal-officer-17",
    "title": "Directeur Juridique (Chief Legal Officer)",
    "department": "Juridique, Fiscalité & Conformité Réglementaire",
    "hierarchyTier": 5,
    "requiresHumanEscalation": true,
    "requiredSoftware": [
      "LexisNexis",
      "DocuSign",
      "Coffre Chiffré Genuis Vault"
    ],
    "responsibilities": [
      "Stratégie juridique globale et protection des intérêts du groupe",
      "Validation des contrats complexes d’envergure internationale",
      "Arbitrage des contentieux stratégiques et conformité multi-juridictions"
    ],
    "domain": "Direction Juridique",
    "sector": "Droit",
    "keywords": [
      "directeur",
      "juridique",
      "chief",
      "legal",
      "officer",
      "jur",
      "direction juridique",
      "droit"
    ]
  },
  {
    "id": "pos-jur-avocat-conseil-droit-des-affaires-contra-18",
    "title": "Avocat Conseil Droit des Affaires & Contrats",
    "department": "Juridique, Fiscalité & Conformité Réglementaire",
    "hierarchyTier": 4,
    "requiresHumanEscalation": true,
    "requiredSoftware": [
      "DocuSign",
      "Jus Mundi",
      "LexisNexis"
    ],
    "responsibilities": [
      "Rédaction et négociation de pactes d’actionnaires, accords de licence et CGV",
      "Analyse des risques juridiques contractuels et clauses de responsabilité",
      "Conseil pour les acquisitions et restructurations d’entreprises"
    ],
    "domain": "Droit des Affaires",
    "sector": "Droit",
    "keywords": [
      "avocat",
      "conseil",
      "droit",
      "des",
      "affaires",
      "contrats",
      "jur",
      "droit des affaires"
    ]
  },
  {
    "id": "pos-jur-delegue-a-la-protection-des-donnees-dpo--19",
    "title": "Délégué à la Protection des Données (DPO) & RGPD",
    "department": "Juridique, Fiscalité & Conformité Réglementaire",
    "hierarchyTier": 3,
    "requiresHumanEscalation": true,
    "requiredSoftware": [
      "OneTrust",
      "Registres CNIL/DPA",
      "Genuis Vault Monitor"
    ],
    "responsibilities": [
      "Tenue du registre des activités de traitement de données personnelles",
      "Supervision des analyses d’impact relatives à la protection des données (AIPD)",
      "Gestion des notifications d’incidents de sécurité auprès des autorités"
    ],
    "domain": "Protection des Données",
    "sector": "Droit",
    "keywords": [
      "délégué",
      "protection",
      "des",
      "données",
      "dpo",
      "rgpd",
      "jur",
      "protection des données",
      "droit"
    ]
  },
  {
    "id": "pos-jur-specialiste-conformite-ohada-commerce-in-20",
    "title": "Spécialiste Conformité OHADA & Commerce International",
    "department": "Juridique, Fiscalité & Conformité Réglementaire",
    "hierarchyTier": 3,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "Jus Mundi",
      "Juriscope",
      "DocuSign"
    ],
    "responsibilities": [
      "Veille sur les actes uniformes OHADA (sociétés, sûretés, recouvrement)",
      "Sécurisation des transactions commerciales transfrontalières en Afrique",
      "Rédaction d’actes sous seing privé et formalités RCCM"
    ],
    "domain": "Droit OHADA",
    "sector": "Droit",
    "keywords": [
      "spécialiste",
      "conformité",
      "ohada",
      "commerce",
      "international",
      "jur",
      "droit ohada",
      "droit"
    ]
  },
  {
    "id": "pos-jur-juriste-droit-social-relations-syndicale-21",
    "title": "Juriste Droit Social & Relations Syndicales",
    "department": "Juridique, Fiscalité & Conformité Réglementaire",
    "hierarchyTier": 3,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "Lexis Social",
      "Notion Workspace"
    ],
    "responsibilities": [
      "Conseil sur l’application du code du travail et des conventions collectives",
      "Rédaction des contrats de travail, avenants et accords d’entreprise",
      "Sécurisation juridique des procédures disciplinaires ou de rupture"
    ],
    "domain": "Droit du Travail",
    "sector": "Droit",
    "keywords": [
      "juriste",
      "droit",
      "social",
      "relations",
      "syndicales",
      "jur",
      "droit du travail"
    ]
  },
  {
    "id": "pos-jur-specialiste-propriete-intellectuelle-bre-22",
    "title": "Spécialiste Propriété Intellectuelle & Brevets",
    "department": "Juridique, Fiscalité & Conformité Réglementaire",
    "hierarchyTier": 4,
    "requiresHumanEscalation": true,
    "requiredSoftware": [
      "INPI Portal",
      "OAPI Database",
      "WIPO Hub"
    ],
    "responsibilities": [
      "Dépôt et protection des marques, brevets d’invention et logiciels",
      "Gestion du portefeuille de titres de propriété industrielle",
      "Action contre la contrefaçon et rédaction d’accords de coexistence"
    ],
    "domain": "Propriété Intellectuelle",
    "sector": "Droit",
    "keywords": [
      "spécialiste",
      "propriété",
      "intellectuelle",
      "brevets",
      "jur",
      "propriété intellectuelle",
      "droit"
    ]
  },
  {
    "id": "pos-jur-contract-manager-negociation-grands-cont-23",
    "title": "Contract Manager & Négociation Grands Contrats",
    "department": "Juridique, Fiscalité & Conformité Réglementaire",
    "hierarchyTier": 3,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "DocuSign CLM",
      "Salesforce",
      "Excel Pro"
    ],
    "responsibilities": [
      "Suivi rigoureux du cycle de vie des contrats clients et fournisseurs",
      "Vérification du respect des jalons de livraison et pénalités",
      "Identification des avenants nécessaires en cours d’exécution"
    ],
    "domain": "Gestion Contractuelle",
    "sector": "Droit",
    "keywords": [
      "contract",
      "manager",
      "négociation",
      "grands",
      "contrats",
      "jur",
      "gestion contractuelle",
      "droit"
    ]
  },
  {
    "id": "pos-jur-juriste-fiscaliste-international-24",
    "title": "Juriste Fiscaliste International",
    "department": "Juridique, Fiscalité & Conformité Réglementaire",
    "hierarchyTier": 4,
    "requiresHumanEscalation": true,
    "requiredSoftware": [
      "IBFD Tax Research Platform",
      "Excel Pro",
      "Lexis Fiscal"
    ],
    "responsibilities": [
      "Optimisation fiscale légale et prévention de la double imposition",
      "Documentation des prix de transfert entre filiales internationales",
      "Assistance lors des contrôles fiscaux et réponses aux notifications"
    ],
    "domain": "Fiscalité Internationale",
    "sector": "Droit",
    "keywords": [
      "juriste",
      "fiscaliste",
      "international",
      "jur",
      "fiscalité internationale",
      "droit"
    ]
  },
  {
    "id": "pos-rh-directeur-des-ressources-humaines-drh-25",
    "title": "Directeur des Ressources Humaines (DRH)",
    "department": "Ressources Humaines & Recrutement Mondial",
    "hierarchyTier": 5,
    "requiresHumanEscalation": true,
    "requiredSoftware": [
      "Workday",
      "Lucca",
      "Personio",
      "LinkedIn Talent Hub"
    ],
    "responsibilities": [
      "Définition de la politique RH globale et gestion prévisionnelle des emplois",
      "Pilotage du dialogue social et des négociations collectives",
      "Supervision des recrutements stratégiques et de la rémunération globale"
    ],
    "domain": "Direction RH",
    "sector": "Ressources Humaines",
    "keywords": [
      "directeur",
      "des",
      "ressources",
      "humaines",
      "drh",
      "rh",
      "direction rh",
      "ressources humaines"
    ]
  },
  {
    "id": "pos-rh-responsable-recrutement-international-ta-26",
    "title": "Responsable Recrutement International & Talents",
    "department": "Ressources Humaines & Recrutement Mondial",
    "hierarchyTier": 3,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "LinkedIn Recruiter",
      "Welcome to the Jungle",
      "Lever ATS"
    ],
    "responsibilities": [
      "Sourcing de profils d’exception à travers l’Afrique, l’Europe et le monde",
      "Conduite des entretiens de sélection et évaluation des compétences",
      "Négociation des offres d’embauche et onboarding personnalisé"
    ],
    "domain": "Recrutement",
    "sector": "Ressources Humaines",
    "keywords": [
      "responsable",
      "recrutement",
      "international",
      "talents",
      "rh",
      "ressources humaines"
    ]
  },
  {
    "id": "pos-rh-responsable-formation-developpement-des--27",
    "title": "Responsable Formation & Développement des Compétences",
    "department": "Ressources Humaines & Recrutement Mondial",
    "hierarchyTier": 3,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "360Learning",
      "Notion Workspace",
      "Cornerstone OnDemand"
    ],
    "responsibilities": [
      "Ingénierie de programmes de montée en compétences (IA, leadership, tech)",
      "Gestion du plan de formation et mobilisation des financements dédiés",
      "Évaluation de l’impact des formations sur la performance opérationnelle"
    ],
    "domain": "Formation Professionnelle",
    "sector": "Ressources Humaines",
    "keywords": [
      "responsable",
      "formation",
      "développement",
      "des",
      "compétences",
      "rh",
      "formation professionnelle",
      "ressources humaines"
    ]
  },
  {
    "id": "pos-rh-gestionnaire-de-paie-administration-du-p-28",
    "title": "Gestionnaire de Paie & Administration du Personnel",
    "department": "Ressources Humaines & Recrutement Mondial",
    "hierarchyTier": 2,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "Lucca",
      "Silae",
      "Excel Pro"
    ],
    "responsibilities": [
      "Suivi des temps de travail, congés payés, arrêts maladie et absences",
      "Gestion des dossiers administratifs des salariés de l’entrée à la sortie",
      "Rédaction des attestations employeur et déclarations légales obligatoires"
    ],
    "domain": "Administration RH",
    "sector": "Ressources Humaines",
    "keywords": [
      "gestionnaire",
      "paie",
      "administration",
      "personnel",
      "rh",
      "administration rh",
      "ressources humaines"
    ]
  },
  {
    "id": "pos-rh-responsable-marque-employeur-experience--29",
    "title": "Responsable Marque Employeur & Expérience Collaborateur",
    "department": "Ressources Humaines & Recrutement Mondial",
    "hierarchyTier": 3,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "Canva Pro",
      "LinkedIn Talent Hub",
      "Glassdoor Employer"
    ],
    "responsibilities": [
      "Valorisation de la culture d’entreprise et diffusion des opportunités",
      "Organisation des événements internes et rituels d’intégration",
      "Mesure de la satisfaction des collaborateurs et fidélisation des talents"
    ],
    "domain": "Marque Employeur",
    "sector": "Ressources Humaines",
    "keywords": [
      "responsable",
      "marque",
      "employeur",
      "expérience",
      "collaborateur",
      "rh",
      "marque employeur",
      "ressources humaines"
    ]
  },
  {
    "id": "pos-rh-hr-business-partner-hrbp-multi-sites-30",
    "title": "HR Business Partner (HRBP) Multi-Sites",
    "department": "Ressources Humaines & Recrutement Mondial",
    "hierarchyTier": 3,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "Personio",
      "Slack Enterprise",
      "Workday"
    ],
    "responsibilities": [
      "Accompagnement quotidien des managers opérationnels sur leurs enjeux d’équipe",
      "Gestion des situations individuelles complexes et médiation interne",
      "Déploiement des projets RH transversaux sur le terrain"
    ],
    "domain": "Partenariat RH",
    "sector": "Ressources Humaines",
    "keywords": [
      "business",
      "partner",
      "hrbp",
      "multi",
      "sites",
      "rh",
      "partenariat rh",
      "ressources humaines"
    ]
  },
  {
    "id": "pos-rh-coordinateur-mobilite-internationale-exp-31",
    "title": "Coordinateur Mobilité Internationale & Expatriation",
    "department": "Ressources Humaines & Recrutement Mondial",
    "hierarchyTier": 3,
    "requiresHumanEscalation": true,
    "requiredSoftware": [
      "Move One Portal",
      "Excel Pro",
      "Notion"
    ],
    "responsibilities": [
      "Instruction des démarches de visa de travail, permis de séjour et relocalisation",
      "Coordination des couvertures santé internationales et prévoyance expatriés",
      "Accompagnement des salariés et de leurs familles lors des mutations"
    ],
    "domain": "Mobilité Globale",
    "sector": "Ressources Humaines",
    "keywords": [
      "coordinateur",
      "mobilité",
      "internationale",
      "expatriation",
      "rh",
      "mobilité globale",
      "ressources humaines"
    ]
  },
  {
    "id": "pos-rh-charge-de-climat-social-bien-etre-au-tra-32",
    "title": "Chargé de Climat Social & Bien-Être au Travail",
    "department": "Ressources Humaines & Recrutement Mondial",
    "hierarchyTier": 2,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "Supermood",
      "Typeform",
      "Slack"
    ],
    "responsibilities": [
      "Suivi régulier du baromètre social et prévention des risques psychosociaux",
      "Mise en place d’initiatives pour l’équilibre vie professionnelle/personnelle",
      "Animation des commissions santé, sécurité et conditions de travail (CSSCT)"
    ],
    "domain": "Qualité de Vie au Travail",
    "sector": "Ressources Humaines",
    "keywords": [
      "chargé",
      "climat",
      "social",
      "bien",
      "être",
      "travail",
      "rh",
      "qualité de vie au travail",
      "ressources humaines"
    ]
  },
  {
    "id": "pos-mkt-responsable-genuis-seo-referencement-pro-33",
    "title": "Responsable Genuis SEO & Référencement Programmatique",
    "department": "Marketing, Marque & Genuis SEO",
    "hierarchyTier": 3,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "Genuis SEO War Room",
      "Google Search Console",
      "Semrush",
      "Screaming Frog"
    ],
    "responsibilities": [
      "Déploiement du réseau de 105 pages locales géociblées par pays et canal",
      "Analyse quotidienne des logs de passage des robots (Googlebot, Bing, GPTBot)",
      "Espionnage des concurrents et injection de mots-clés à fort ROI"
    ],
    "domain": "SEO Technique & Programmatique",
    "sector": "Marketing",
    "keywords": [
      "responsable",
      "genuis",
      "seo",
      "référencement",
      "programmatique",
      "mkt",
      "seo technique & programmatique",
      "marketing"
    ]
  },
  {
    "id": "pos-mkt-directeur-marketing-strategie-de-marque--34",
    "title": "Directeur Marketing & Stratégie de Marque (CMO)",
    "department": "Marketing, Marque & Genuis SEO",
    "hierarchyTier": 5,
    "requiresHumanEscalation": true,
    "requiredSoftware": [
      "HubSpot Marketing",
      "Google Analytics GA4",
      "PowerBI"
    ],
    "responsibilities": [
      "Définition du mix-marketing et des budgets d’acquisition multi-canaux",
      "Supervision des lancements de produits et de la notoriété de marque",
      "Optimisation du coût d’acquisition client (CAC) et de la Customer Lifetime Value (LTV)"
    ],
    "domain": "Direction Marketing",
    "sector": "Marketing",
    "keywords": [
      "directeur",
      "marketing",
      "stratégie",
      "marque",
      "cmo",
      "mkt",
      "direction marketing"
    ]
  },
  {
    "id": "pos-mkt-growth-hacker-specialiste-acquisition-pa-35",
    "title": "Growth Hacker & Spécialiste Acquisition Payante",
    "department": "Marketing, Marque & Genuis SEO",
    "hierarchyTier": 3,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "Google Ads",
      "Meta Ads Manager",
      "TikTok Ads Center",
      "GA4"
    ],
    "responsibilities": [
      "Création et optimisation des campagnes publicitaires sponsorisées",
      "A/B testing rigoureux des tunnels de vente et pages de destination",
      "Automatisation des flux de nurturing et retargeting intelligent"
    ],
    "domain": "Acquisition & Ads",
    "sector": "Marketing",
    "keywords": [
      "growth",
      "hacker",
      "spécialiste",
      "acquisition",
      "payante",
      "mkt",
      "acquisition & ads",
      "marketing"
    ]
  },
  {
    "id": "pos-mkt-brand-manager-direction-de-l-identite-vi-36",
    "title": "Brand Manager & Direction de l’Identité Visuelle",
    "department": "Marketing, Marque & Genuis SEO",
    "hierarchyTier": 3,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "Figma",
      "Adobe Creative Cloud",
      "Notion Brand Kit"
    ],
    "responsibilities": [
      "Garantie de la cohérence de la charte graphique sur tous les points de contact",
      "Conception des supports de communication corporate et présentations officielles",
      "Supervision des campagnes institutionnelles pour valoriser le groupe Genuis Box"
    ],
    "domain": "Identité de Marque",
    "sector": "Marketing",
    "keywords": [
      "brand",
      "manager",
      "direction",
      "l’identité",
      "visuelle",
      "mkt",
      "identité de marque",
      "marketing"
    ]
  },
  {
    "id": "pos-mkt-content-strategist-redacteur-seo-multi-p-37",
    "title": "Content Strategist & Rédacteur SEO Multi-Pays",
    "department": "Marketing, Marque & Genuis SEO",
    "hierarchyTier": 2,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "Genuis SEO Lab",
      "Notion Workspace",
      "Grammarly Pro",
      "SurferSEO"
    ],
    "responsibilities": [
      "Rédaction d’articles de blog approfondis et études de cas sectorielles",
      "Enrichissement de la base FAQ indexable et des guides métiers du monde",
      "Optimisation sémantique du maillage interne et balisage Schema.org"
    ],
    "domain": "Contenu & Rédaction",
    "sector": "Marketing",
    "keywords": [
      "content",
      "strategist",
      "rédacteur",
      "seo",
      "multi",
      "pays",
      "mkt",
      "contenu & rédaction",
      "marketing"
    ]
  },
  {
    "id": "pos-mkt-community-social-media-manager-internati-38",
    "title": "Community & Social Media Manager International",
    "department": "Marketing, Marque & Genuis SEO",
    "hierarchyTier": 2,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "Buffer / Hootsuite",
      "LinkedIn Pages",
      "X/Twitter Pro",
      "Meta Business Suite"
    ],
    "responsibilities": [
      "Animation quotidienne des communautés sur LinkedIn, X, Facebook, Instagram et YouTube",
      "Création de visuels percutants et capsules vidéos pédagogiques",
      "Modération des interactions et valorisation des retours clients élogieux"
    ],
    "domain": "Réseaux Sociaux",
    "sector": "Marketing",
    "keywords": [
      "community",
      "social",
      "media",
      "manager",
      "international",
      "mkt",
      "réseaux sociaux",
      "marketing"
    ]
  },
  {
    "id": "pos-mkt-analyste-donnees-marketing-ga4-conversio-39",
    "title": "Analyste Données Marketing GA4 & Conversion",
    "department": "Marketing, Marque & Genuis SEO",
    "hierarchyTier": 3,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "Google Analytics GA4",
      "Google Tag Manager",
      "Looker Studio"
    ],
    "responsibilities": [
      "Configuration avancée du plan de taggage et des micro-conversions (scroll, clics)",
      "Rapprochement des données analytiques souveraines Genuis avec les relevés GA4",
      "Détection des points de friction dans les parcours d’inscription"
    ],
    "domain": "Marketing Analytics",
    "sector": "Marketing",
    "keywords": [
      "analyste",
      "données",
      "marketing",
      "ga4",
      "conversion",
      "mkt",
      "marketing analytics"
    ]
  },
  {
    "id": "pos-mkt-responsable-marketing-d-influence-parten-40",
    "title": "Responsable Marketing d’Influence & Partenariats",
    "department": "Marketing, Marque & Genuis SEO",
    "hierarchyTier": 3,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "HypeAuditor",
      "Notion CRM",
      "WhatsApp Business"
    ],
    "responsibilities": [
      "Identification et contractualisation avec des leaders d’opinion crédibles",
      "Coordination des campagnes de co-marketing et webinaires sectoriels",
      "Suivi du retour sur investissement des actions d’influence"
    ],
    "domain": "Influence & Partenariats",
    "sector": "Marketing",
    "keywords": [
      "responsable",
      "marketing",
      "d’influence",
      "partenariats",
      "mkt",
      "influence & partenariats"
    ]
  },
  {
    "id": "pos-com-directeur-commercial-grands-comptes-41",
    "title": "Directeur Commercial & Grands Comptes",
    "department": "Ventes, Commerce & Relations Client",
    "hierarchyTier": 5,
    "requiresHumanEscalation": true,
    "requiredSoftware": [
      "Salesforce Enterprise",
      "HubSpot CRM",
      "PowerBI"
    ],
    "responsibilities": [
      "Fixation des objectifs de chiffre d’affaires et stratégie de conquête",
      "Pilotage des négociations de contrats cadre avec les multinationales",
      "Management et animation de la force de vente internationale"
    ],
    "domain": "Direction Commerciale",
    "sector": "Commerce",
    "keywords": [
      "directeur",
      "commercial",
      "grands",
      "comptes",
      "com",
      "direction commerciale",
      "commerce"
    ]
  },
  {
    "id": "pos-com-ingenieur-commercial-b2b-solutions-d-ent-42",
    "title": "Ingénieur Commercial B2B & Solutions d’Entreprise",
    "department": "Ventes, Commerce & Relations Client",
    "hierarchyTier": 3,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "Salesforce",
      "LinkedIn Sales Navigator",
      "DocuSign"
    ],
    "responsibilities": [
      "Prospection active auprès des directions générales, DRH et DSI",
      "Démonstration personnalisée de la plateforme Geniis",
      "Élaboration de propositions commerciales sur mesure et closing"
    ],
    "domain": "Vente B2B",
    "sector": "Commerce",
    "keywords": [
      "ingénieur",
      "commercial",
      "b2b",
      "solutions",
      "d’entreprise",
      "com",
      "vente b2b",
      "commerce"
    ]
  },
  {
    "id": "pos-com-business-developer-prospection-internati-43",
    "title": "Business Developer & Prospection Internationale",
    "department": "Ventes, Commerce & Relations Client",
    "hierarchyTier": 2,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "Apollo.io",
      "Lemlist",
      "HubSpot CRM"
    ],
    "responsibilities": [
      "Sourcing et qualification de leads qualifiés sur les marchés cibles",
      "Campagnes de prospection multicanale personnalisées (email, call, social)",
      "Prise de rendez-vous qualifiés pour les commerciaux seniors"
    ],
    "domain": "Développement Commercial",
    "sector": "Commerce",
    "keywords": [
      "business",
      "developer",
      "prospection",
      "internationale",
      "com",
      "développement commercial",
      "commerce"
    ]
  },
  {
    "id": "pos-com-account-manager-fidelisation-client-44",
    "title": "Account Manager & Fidélisation Client",
    "department": "Ventes, Commerce & Relations Client",
    "hierarchyTier": 3,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "Salesforce",
      "Gainsight",
      "Slack Connect"
    ],
    "responsibilities": [
      "Suivi de la satisfaction et de l’adoption des comptes clients existants",
      "Identification des opportunités d’upsell (nouveaux agents, crédits supplémentaires)",
      "Renouvellement des abonnements annuels et prévention du désabonnement"
    ],
    "domain": "Gestion de Comptes",
    "sector": "Commerce",
    "keywords": [
      "account",
      "manager",
      "fidélisation",
      "client",
      "com",
      "gestion de comptes",
      "commerce"
    ]
  },
  {
    "id": "pos-com-televendeur-sdr-outbound-prise-de-rendez-45",
    "title": "Télévendeur / SDR Outbound & Prise de Rendez-vous",
    "department": "Ventes, Commerce & Relations Client",
    "hierarchyTier": 1,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "Aircall",
      "HubSpot CRM",
      "WhatsApp Business"
    ],
    "responsibilities": [
      "Appels sortants vers les prospects ayant manifesté un intérêt initial",
      "Présentation concise de la valeur ajoutée des équipes IA spécialisées",
      "Planification immédiate de démonstrations dans l’agenda des experts"
    ],
    "domain": "Téléprospection",
    "sector": "Commerce",
    "keywords": [
      "télévendeur",
      "sdr",
      "outbound",
      "prise",
      "rendez",
      "vous",
      "com",
      "téléprospection",
      "commerce"
    ]
  },
  {
    "id": "pos-com-negociateur-marches-publics-appels-d-off-46",
    "title": "Négociateur Marchés Publics & Appels d’Offres",
    "department": "Ventes, Commerce & Relations Client",
    "hierarchyTier": 4,
    "requiresHumanEscalation": true,
    "requiredSoftware": [
      "Chorus Pro",
      "PLACE Marchés Publics",
      "Word / Excel Pro"
    ],
    "responsibilities": [
      "Détection et sélection des avis de marchés publics pertinents",
      "Constitution rigoureuse des mémoires techniques et dossiers administratifs",
      "Défense orale des candidatures devant les commissions d’attribution"
    ],
    "domain": "Marchés Publics",
    "sector": "Commerce",
    "keywords": [
      "négociateur",
      "marchés",
      "publics",
      "appels",
      "d’offres",
      "com",
      "marchés publics",
      "commerce"
    ]
  },
  {
    "id": "pos-com-responsable-reseau-de-distribution-franc-47",
    "title": "Responsable Réseau de Distribution & Franchises",
    "department": "Ventes, Commerce & Relations Client",
    "hierarchyTier": 4,
    "requiresHumanEscalation": true,
    "requiredSoftware": [
      "Salesforce PRM",
      "Notion Workspace"
    ],
    "responsibilities": [
      "Recrutement et animation du réseau d’intégrateurs et revendeurs agréés",
      "Mise en place des programmes de commissionnement et de certification",
      "Coordination des actions promotionnelles conjointes sur le terrain"
    ],
    "domain": "Distribution & Partenaires",
    "sector": "Commerce",
    "keywords": [
      "responsable",
      "réseau",
      "distribution",
      "franchises",
      "com",
      "distribution & partenaires",
      "commerce"
    ]
  },
  {
    "id": "pos-com-coordinateur-administration-des-ventes-a-48",
    "title": "Coordinateur Administration des Ventes (ADV)",
    "department": "Ventes, Commerce & Relations Client",
    "hierarchyTier": 2,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "Sage 100",
      "Pennylane",
      "Excel Pro"
    ],
    "responsibilities": [
      "Enregistrement et validation des bons de commande clients",
      "Coordination avec les équipes techniques pour l’activation immédiate des accès",
      "Gestion des litiges de facturation commerciale et avoirs éventuels"
    ],
    "domain": "Administration des Ventes",
    "sector": "Commerce",
    "keywords": [
      "coordinateur",
      "administration",
      "des",
      "ventes",
      "adv",
      "com",
      "administration des ventes",
      "commerce"
    ]
  },
  {
    "id": "pos-stu-equipe-de-tournage-et-de-production-audi-49",
    "title": "Équipe de tournage et de production audiovisuelle",
    "department": "Studios Créatifs, Tournage & Production Audiovisuelle",
    "hierarchyTier": 3,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "DaVinci Resolve",
      "Adobe Premiere Pro",
      "Blender",
      "Pro Tools",
      "Figma"
    ],
    "responsibilities": [
      "Prise en charge intégrale de la chaîne de création vidéo et sonore",
      "Coordination des plans de tournage, éclairages et captations professionnelles",
      "Montage dynamique, mixage audio et exportation multi-formats (YouTube, Reels, TV)"
    ],
    "domain": "Production Audiovisuelle Complète",
    "sector": "Audiovisuel",
    "keywords": [
      "équipe",
      "tournage",
      "production",
      "audiovisuelle",
      "stu",
      "production audiovisuelle complète",
      "audiovisuel"
    ]
  },
  {
    "id": "pos-stu-directeur-artistique-creation-graphique-50",
    "title": "Directeur Artistique & Création Graphique",
    "department": "Studios Créatifs, Tournage & Production Audiovisuelle",
    "hierarchyTier": 4,
    "requiresHumanEscalation": true,
    "requiredSoftware": [
      "Adobe Illustrator",
      "Photoshop",
      "Figma",
      "Midjourney Pro"
    ],
    "responsibilities": [
      "Définition de l’univers visuel, typographique et chromatique des projets",
      "Supervision de l’équipe de graphistes, illustrateurs et motion designers",
      "Garantie de la qualité esthétique et de l’impact émotionnel des productions"
    ],
    "domain": "Direction Artistique",
    "sector": "Création",
    "keywords": [
      "directeur",
      "artistique",
      "création",
      "graphique",
      "stu",
      "direction artistique"
    ]
  },
  {
    "id": "pos-stu-cadreur-chef-operateur-regisseur-plateau-51",
    "title": "Cadreur, Chef Opérateur & Régisseur Plateaux",
    "department": "Studios Créatifs, Tournage & Production Audiovisuelle",
    "hierarchyTier": 2,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "Blackmagic Camera Setup",
      "Aputure Sidus Link",
      "DaVinci Resolve"
    ],
    "responsibilities": [
      "Composition des cadres, gestion de la profondeur de champ et mouvements caméra",
      "Installation et réglage des projecteurs d’éclairage trois points (key, fill, rim)",
      "Gestion du matériel technique de plateau et sécurité des installations"
    ],
    "domain": "Prise de Vue & Lumière",
    "sector": "Audiovisuel",
    "keywords": [
      "cadreur",
      "chef",
      "opérateur",
      "régisseur",
      "plateaux",
      "stu",
      "prise de vue & lumière",
      "audiovisuel"
    ]
  },
  {
    "id": "pos-stu-monteur-video-etalonneur-numerique-52",
    "title": "Monteur Vidéo & Étalonneur Numérique",
    "department": "Studios Créatifs, Tournage & Production Audiovisuelle",
    "hierarchyTier": 2,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "DaVinci Resolve Studio",
      "Adobe Premiere Pro",
      "Final Cut Pro"
    ],
    "responsibilities": [
      "Dérushage, assemblage narratif et synchronisation multi-caméras",
      "Étalonnage colorimétrique professionnel pour une texture cinématographique",
      "Exportation optimisée pour les plateformes web, mobiles et diffusion cinéma"
    ],
    "domain": "Post-Production Vidéo",
    "sector": "Audiovisuel",
    "keywords": [
      "monteur",
      "vidéo",
      "étalonneur",
      "numérique",
      "stu",
      "post-production vidéo",
      "audiovisuel"
    ]
  },
  {
    "id": "pos-stu-motion-designer-2d-3d-effets-visuels-vfx-53",
    "title": "Motion Designer 2D/3D & Effets Visuels (VFX)",
    "department": "Studios Créatifs, Tournage & Production Audiovisuelle",
    "hierarchyTier": 3,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "Adobe After Effects",
      "Blender",
      "Cinema 4D"
    ],
    "responsibilities": [
      "Création d’animations graphiques fluides pour habillages de vidéos et logos",
      "Intégration d’éléments 3D réalistes et titrages typographiques animés",
      "Effets de compositing, incrustation sur fond vert et tracking de mouvement"
    ],
    "domain": "Animation & Effets Visuels",
    "sector": "Création",
    "keywords": [
      "motion",
      "designer",
      "effets",
      "visuels",
      "vfx",
      "stu",
      "animation & effets visuels",
      "création"
    ]
  },
  {
    "id": "pos-stu-ingenieur-du-son-prise-de-son-sound-desi-54",
    "title": "Ingénieur du Son, Prise de Son & Sound Designer",
    "department": "Studios Créatifs, Tournage & Production Audiovisuelle",
    "hierarchyTier": 2,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "Pro Tools",
      "Audacity",
      "iZotope RX Audio Editor"
    ],
    "responsibilities": [
      "Captation audio sans parasite avec micros cravates, perches et interfaces pro",
      "Nettoyage des bruits de fond, réverbérations et sifflements indésirables",
      "Création d’ambiances sonores immersives, bruitages et mastering musical"
    ],
    "domain": "Audio & Sonorisation",
    "sector": "Audiovisuel",
    "keywords": [
      "ingénieur",
      "son",
      "prise",
      "sound",
      "designer",
      "stu",
      "audio & sonorisation",
      "audiovisuel"
    ]
  },
  {
    "id": "pos-stu-graphiste-infographiste-multi-supports-p-55",
    "title": "Graphiste Infographiste Multi-Supports & Print",
    "department": "Studios Créatifs, Tournage & Production Audiovisuelle",
    "hierarchyTier": 2,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "Adobe InDesign",
      "Photoshop",
      "Illustrator",
      "Canva Pro"
    ],
    "responsibilities": [
      "Conception de plaquettes commerciales, affiches, roll-ups et catalogues",
      "Préparation des fichiers conformes aux exigences des imprimeurs (CMJN, 300 DPI)",
      "Création de visuels d’accroche et bannières pour les réseaux sociaux"
    ],
    "domain": "Graphisme & PAO",
    "sector": "Création",
    "keywords": [
      "graphiste",
      "infographiste",
      "multi",
      "supports",
      "print",
      "stu",
      "graphisme & pao",
      "création"
    ]
  },
  {
    "id": "pos-stu-photographe-professionnel-retoucheur-d-i-56",
    "title": "Photographe Professionnel & Retoucheur d’Images",
    "department": "Studios Créatifs, Tournage & Production Audiovisuelle",
    "hierarchyTier": 2,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "Adobe Lightroom Classic",
      "Photoshop",
      "Capture One Pro"
    ],
    "responsibilities": [
      "Réalisation de portraits d’entreprise, packshots produits et reportages photo",
      "Retouche minutieuse de la peau, des contrastes et de l’exposition",
      "Indexation et archivage sécurisé de la photothèque numérique"
    ],
    "domain": "Photographie Pro",
    "sector": "Création",
    "keywords": [
      "photographe",
      "professionnel",
      "retoucheur",
      "d’images",
      "stu",
      "photographie pro",
      "création"
    ]
  },
  {
    "id": "pos-tech-lead-architecte-cloud-supabase-postgresq-57",
    "title": "Lead Architecte Cloud & Supabase / PostgreSQL",
    "department": "Ingénierie Logicielle, DevOps & IA",
    "hierarchyTier": 5,
    "requiresHumanEscalation": true,
    "requiredSoftware": [
      "Supabase",
      "PostgreSQL",
      "Docker",
      "Terraform",
      "TypeScript"
    ],
    "responsibilities": [
      "Conception de schémas de bases de données relationnelles résilients et hautement disponibles",
      "Définition des politiques de sécurité Row Level Security (RLS) et chiffrement des données",
      "Supervision des performances, partitionnement de tables et plans d’exécution SQL"
    ],
    "domain": "Architecture Logicielle",
    "sector": "Technologie",
    "keywords": [
      "lead",
      "architecte",
      "cloud",
      "supabase",
      "postgresql",
      "tech",
      "architecture logicielle",
      "technologie"
    ]
  },
  {
    "id": "pos-tech-ingenieur-full-stack-typescript-react-58",
    "title": "Ingénieur Full-Stack TypeScript & React",
    "department": "Ingénierie Logicielle, DevOps & IA",
    "hierarchyTier": 3,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "React",
      "TypeScript",
      "Tailwind CSS",
      "Vite",
      "Express / Node.js"
    ],
    "responsibilities": [
      "Développement d’interfaces utilisateur interactives, fluides et accessibles (WCAG)",
      "Implémentation d’APIs REST sécurisées et conformes aux meilleures pratiques",
      "Tests unitaires, d’intégration et optimisation du temps de chargement"
    ],
    "domain": "Développement Web",
    "sector": "Technologie",
    "keywords": [
      "ingénieur",
      "full",
      "stack",
      "typescript",
      "react",
      "tech",
      "développement web",
      "technologie"
    ]
  },
  {
    "id": "pos-tech-specialiste-modeles-ia-prompt-engineerin-59",
    "title": "Spécialiste Modèles IA, Prompt Engineering & LLM",
    "department": "Ingénierie Logicielle, DevOps & IA",
    "hierarchyTier": 4,
    "requiresHumanEscalation": true,
    "requiredSoftware": [
      "Google GenAI SDK",
      "Gemini Pro / Flash",
      "LangChain",
      "Python"
    ],
    "responsibilities": [
      "Conception et calibrage fin de prompts système spécialisés pour chaque métier",
      "Intégration d’architectures RAG (Retrieval-Augmented Generation) sur documents privés",
      "Évaluation de la fiabilité, réduction des hallucinations et garde-fous éthiques"
    ],
    "domain": "Intelligence Artificielle",
    "sector": "Technologie",
    "keywords": [
      "spécialiste",
      "modèles",
      "prompt",
      "engineering",
      "llm",
      "tech",
      "intelligence artificielle",
      "technologie"
    ]
  },
  {
    "id": "pos-tech-developpeur-mobile-ios-android-react-nat-60",
    "title": "Développeur Mobile iOS / Android (React Native)",
    "department": "Ingénierie Logicielle, DevOps & IA",
    "hierarchyTier": 3,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "React Native",
      "Expo",
      "Xcode",
      "Android Studio"
    ],
    "responsibilities": [
      "Développement de fonctionnalités mobiles natives fluides et réactives",
      "Gestion du stockage hors ligne et synchronisation en arrière-plan",
      "Publication et suivi des mises à jour sur l’App Store et Google Play"
    ],
    "domain": "Développement Mobile",
    "sector": "Technologie",
    "keywords": [
      "développeur",
      "mobile",
      "ios",
      "android",
      "react",
      "native",
      "tech",
      "développement mobile",
      "technologie"
    ]
  },
  {
    "id": "pos-tech-ingenieur-devops-kubernetes-ci-cd-61",
    "title": "Ingénieur DevOps, Kubernetes & CI/CD",
    "department": "Ingénierie Logicielle, DevOps & IA",
    "hierarchyTier": 4,
    "requiresHumanEscalation": true,
    "requiredSoftware": [
      "GitHub Actions",
      "Docker",
      "Kubernetes",
      "Cloudflare",
      "Grafana"
    ],
    "responsibilities": [
      "Automatisation complète des pipelines de test, build et déploiement continu",
      "Gestion de l’infrastructure as code (IaC) et dimensionnement automatique",
      "Surveillance proactive des alertes système et temps de disponibilité (99.99%)"
    ],
    "domain": "Infrastructure & DevOps",
    "sector": "Technologie",
    "keywords": [
      "ingénieur",
      "devops",
      "kubernetes",
      "tech",
      "infrastructure & devops",
      "technologie"
    ]
  },
  {
    "id": "pos-tech-testeur-qa-automatisation-performance-62",
    "title": "Testeur QA Automatisation & Performance",
    "department": "Ingénierie Logicielle, DevOps & IA",
    "hierarchyTier": 2,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "Playwright",
      "Jest",
      "k6 Load Testing",
      "Postman"
    ],
    "responsibilities": [
      "Rédaction et exécution de plans de tests automatisés de bout en bout",
      "Tests de charge sous fort trafic pour valider la robustesse de l’infrastructure",
      "Identification rigoureuse des régressions et documentation des anomalies"
    ],
    "domain": "Assurance Qualité",
    "sector": "Technologie",
    "keywords": [
      "testeur",
      "automatisation",
      "performance",
      "tech",
      "assurance qualité",
      "technologie"
    ]
  },
  {
    "id": "pos-tech-architecte-securite-logicielle-devsecops-63",
    "title": "Architecte Sécurité Logicielle & DevSecOps",
    "department": "Ingénierie Logicielle, DevOps & IA",
    "hierarchyTier": 4,
    "requiresHumanEscalation": true,
    "requiredSoftware": [
      "Snyk",
      "SonarQube",
      "OWASP ZAP",
      "Genuis Vault"
    ],
    "responsibilities": [
      "Intégration de contrôles de sécurité automatisés dès la phase d’écriture du code",
      "Revue de code approfondie pour éliminer les failles XSS, injections SQL et SSRF",
      "Audit des dépendances open source et gestion des vulnérabilités (CVE)"
    ],
    "domain": "Sécurité Applicative",
    "sector": "Technologie",
    "keywords": [
      "architecte",
      "sécurité",
      "logicielle",
      "devsecops",
      "tech",
      "sécurité applicative",
      "technologie"
    ]
  },
  {
    "id": "pos-tech-developpeur-backend-api-microservices-64",
    "title": "Développeur Backend API & Microservices",
    "department": "Ingénierie Logicielle, DevOps & IA",
    "hierarchyTier": 3,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "Node.js",
      "Express",
      "Redis",
      "PostgreSQL",
      "TypeScript"
    ],
    "responsibilities": [
      "Création de microservices modulaires à haute concurrence",
      "Mise en place de mécanismes de cache mémoire pour accélérer les requêtes fréquentes",
      "Documentation claire des points d’entrée avec OpenAPI / Swagger"
    ],
    "domain": "Ingénierie Backend",
    "sector": "Technologie",
    "keywords": [
      "développeur",
      "backend",
      "api",
      "microservices",
      "tech",
      "ingénierie backend",
      "technologie"
    ]
  },
  {
    "id": "pos-edu-repetiteur-avec-explication-pedagogique--65",
    "title": "Répétiteur avec explication pédagogique des cours (Scolaire & Supérieur)",
    "department": "Éducation, Répétiteurs & Pédagogie des Cours",
    "hierarchyTier": 2,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "Genuis Socratic Tutor",
      "GeoGebra",
      "Pronote",
      "Tableau Blanc Virtuel"
    ],
    "responsibilities": [
      "Explication claire, progressive et imagée des concepts difficiles du programme",
      "Méthode socratique guidée : amener l’élève à trouver lui-même la réponse par questionnement",
      "Correction détaillée des exercices avec rappels méthodologiques et encouragements"
    ],
    "domain": "Accompagnement Scolaire & Cours",
    "sector": "Éducation",
    "keywords": [
      "répétiteur",
      "avec",
      "explication",
      "pédagogique",
      "des",
      "cours",
      "scolaire",
      "supérieur",
      "edu",
      "accompagnement scolaire & cours",
      "éducation"
    ]
  },
  {
    "id": "pos-edu-assistant-enseignant-avec-explication-pe-66",
    "title": "Assistant Enseignant avec explication pédagogique des cours",
    "department": "Éducation, Répétiteurs & Pédagogie des Cours",
    "hierarchyTier": 2,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "Canvas LMS",
      "Moodle",
      "Pronote",
      "Genuis Gradebook"
    ],
    "responsibilities": [
      "Préparation de fiches de révision structurées, exercices gradués et barèmes clairs",
      "Aide à la différenciation pédagogique pour les élèves en difficulté ou à besoins spécifiques",
      "Remontée de synthèses objectives sur la progression des acquis vers les parents et professeurs"
    ],
    "domain": "Assistance Pédagogique",
    "sector": "Éducation",
    "keywords": [
      "assistant",
      "enseignant",
      "avec",
      "explication",
      "pédagogique",
      "des",
      "cours",
      "edu",
      "assistance pédagogique",
      "éducation"
    ]
  },
  {
    "id": "pos-edu-concepteur-pedagogique-e-learning-multim-67",
    "title": "Concepteur Pédagogique & E-Learning Multimédia",
    "department": "Éducation, Répétiteurs & Pédagogie des Cours",
    "hierarchyTier": 3,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "Articulate Storyline",
      "Canva Edu",
      "Moodle",
      "Audacity"
    ],
    "responsibilities": [
      "Scénarisation de modules d’apprentissage interactifs engageants",
      "Création de quiz formatifs, cartes conceptuelles et vidéos éducatives courtes",
      "Alignement des parcours sur les référentiels officiels de l’Éducation Nationale"
    ],
    "domain": "Ingénierie Pédagogique",
    "sector": "Éducation",
    "keywords": [
      "concepteur",
      "pédagogique",
      "learning",
      "multimédia",
      "edu",
      "ingénierie pédagogique",
      "éducation"
    ]
  },
  {
    "id": "pos-edu-professeur-repetiteur-mathematiques-scie-68",
    "title": "Professeur Répétiteur Mathématiques & Sciences",
    "department": "Éducation, Répétiteurs & Pédagogie des Cours",
    "hierarchyTier": 3,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "GeoGebra",
      "Python Numérique",
      "Genuis Socratic Tutor"
    ],
    "responsibilities": [
      "Entraînement intensif sur le raisonnement logique, algèbre, géométrie et analyse",
      "Démystification des démonstrations et formules abstraites par des cas concrets",
      "Préparation ciblée aux examens (Brevet, Baccalauréat, Concours prépas)"
    ],
    "domain": "Sciences Exactes",
    "sector": "Éducation",
    "keywords": [
      "professeur",
      "répétiteur",
      "mathématiques",
      "sciences",
      "edu",
      "sciences exactes",
      "éducation"
    ]
  },
  {
    "id": "pos-edu-professeur-repetiteur-lettres-francais-p-69",
    "title": "Professeur Répétiteur Lettres, Français & Philosophie",
    "department": "Éducation, Répétiteurs & Pédagogie des Cours",
    "hierarchyTier": 3,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "Antidote Pro",
      "Notion Workspace",
      "Genuis Tutor"
    ],
    "responsibilities": [
      "Accompagnement méthodologique pour la dissertation, le commentaire composé et la synthèse",
      "Enrichissement du vocabulaire, rigueur syntaxique et clarté de l’argumentation",
      "Préparation aux épreuves orales avec travail de la posture et de la diction"
    ],
    "domain": "Humanités & Lettres",
    "sector": "Éducation",
    "keywords": [
      "professeur",
      "répétiteur",
      "lettres",
      "français",
      "philosophie",
      "edu",
      "humanités & lettres",
      "éducation"
    ]
  },
  {
    "id": "pos-edu-professeur-repetiteur-langues-vivantes-a-70",
    "title": "Professeur Répétiteur Langues Vivantes (Anglais / Espagnol / Arabe)",
    "department": "Éducation, Répétiteurs & Pédagogie des Cours",
    "hierarchyTier": 2,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "Duolingo for Schools",
      "Genuis Voice Tutor",
      "Anki Flashcards"
    ],
    "responsibilities": [
      "Pratique immersive de l’expression orale avec correction phonétique bienveillante",
      "Consolidation des bases grammaticales et acquisition de lexique thématique",
      "Entraînement aux certifications internationales (TOEFL, IELTS, DELE)"
    ],
    "domain": "Langues Étrangères",
    "sector": "Éducation",
    "keywords": [
      "professeur",
      "répétiteur",
      "langues",
      "vivantes",
      "anglais",
      "espagnol",
      "arabe",
      "edu",
      "langues étrangères",
      "éducation"
    ]
  },
  {
    "id": "pos-edu-conseiller-d-orientation-scolaire-insert-71",
    "title": "Conseiller d’Orientation Scolaire & Insertion Professionnelle",
    "department": "Éducation, Répétiteurs & Pédagogie des Cours",
    "hierarchyTier": 3,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "Parcoursup Guide",
      "Onisep Portal",
      "Notion"
    ],
    "responsibilities": [
      "Bilan des centres d’intérêt, aptitudes et aspirations de l’élève",
      "Cartographie des filières d’études supérieures adaptées en Afrique et à l’international",
      "Aide à la rédaction des lettres de motivation et CV pour les dossiers d’admission"
    ],
    "domain": "Orientation & Carrière",
    "sector": "Éducation",
    "keywords": [
      "conseiller",
      "d’orientation",
      "scolaire",
      "insertion",
      "professionnelle",
      "edu",
      "orientation & carrière",
      "éducation"
    ]
  },
  {
    "id": "pos-edu-tuteur-pedagogique-methodologie-remediat-72",
    "title": "Tuteur Pédagogique Méthodologie & Remédiation",
    "department": "Éducation, Répétiteurs & Pédagogie des Cours",
    "hierarchyTier": 2,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "Notion Workspace",
      "Genuis Pomodoro Timer",
      "Miro Edu"
    ],
    "responsibilities": [
      "Transmission de techniques d’organisation du travail personnel et gestion du temps",
      "Enseignement de méthodes de mémorisation active (répétition espacée, flashcards)",
      "Développement de la confiance en soi et gestion du stress des examens"
    ],
    "domain": "Méthodologie & Coaching",
    "sector": "Éducation",
    "keywords": [
      "tuteur",
      "pédagogique",
      "méthodologie",
      "remédiation",
      "edu",
      "méthodologie & coaching",
      "éducation"
    ]
  },
  {
    "id": "pos-rd-directeur-scientifique-r-d-73",
    "title": "Directeur Scientifique R&D",
    "department": "Recherche & Développement (R&D)",
    "hierarchyTier": 5,
    "requiresHumanEscalation": true,
    "requiredSoftware": [
      "JupyterLab",
      "MATLAB",
      "Google Scholar"
    ],
    "responsibilities": [
      "Orientation des axes de recherche prioritaires et allocation des budgets labo",
      "Supervision des thèses, publications scientifiques et partenariats académiques",
      "Évaluation de la faisabilité technologique et validation des percées de rupture"
    ],
    "domain": "Direction Scientifique",
    "sector": "Recherche",
    "keywords": [
      "directeur",
      "scientifique",
      "r&d",
      "rd",
      "direction scientifique",
      "recherche"
    ]
  },
  {
    "id": "pos-rd-chercheur-en-sciences-des-donnees-algori-74",
    "title": "Chercheur en Sciences des Données & Algorithmique IA",
    "department": "Recherche & Développement (R&D)",
    "hierarchyTier": 4,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "Python",
      "PyTorch",
      "JupyterLab",
      "HuggingFace Hub"
    ],
    "responsibilities": [
      "Conception de nouveaux algorithmes d’optimisation et modèles prédictifs",
      "Expérimentation sur des jeux de données complexes et analyse statistique avancée",
      "Rédaction de papiers de recherche soumis à des conférences internationales"
    ],
    "domain": "Data Science & IA",
    "sector": "Recherche",
    "keywords": [
      "chercheur",
      "sciences",
      "des",
      "données",
      "algorithmique",
      "rd",
      "data science & ia",
      "recherche"
    ]
  },
  {
    "id": "pos-rd-ingenieur-brevets-propriete-industrielle-75",
    "title": "Ingénieur Brevets & Propriété Industrielle",
    "department": "Recherche & Développement (R&D)",
    "hierarchyTier": 4,
    "requiresHumanEscalation": true,
    "requiredSoftware": [
      "Espacenet",
      "PatSnap",
      "INPI / OAPI Database"
    ],
    "responsibilities": [
      "Analyse de la brevetabilité des inventions développées en interne",
      "Rédaction des revendications de brevets en lien avec les cabinets de conseil",
      "Surveillance des brevets concurrents pour prévenir tout risque de contrefaçon"
    ],
    "domain": "Propriété Industrielle",
    "sector": "Recherche",
    "keywords": [
      "ingénieur",
      "brevets",
      "propriété",
      "industrielle",
      "rd",
      "propriété industrielle",
      "recherche"
    ]
  },
  {
    "id": "pos-rd-specialiste-veille-technologique-prospec-76",
    "title": "Spécialiste Veille Technologique & Prospective",
    "department": "Recherche & Développement (R&D)",
    "hierarchyTier": 3,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "Feedly Pro",
      "ArXiv Monitor",
      "Notion Knowledge Base"
    ],
    "responsibilities": [
      "Veille permanente sur les avancées mondiales en IA, quantique et robotique",
      "Rédaction de notes de synthèse prospectives pour éclairer la direction",
      "Organisation de sessions de brainstorming pour imaginer les produits du futur"
    ],
    "domain": "Veille & Prospective",
    "sector": "Recherche",
    "keywords": [
      "spécialiste",
      "veille",
      "technologique",
      "prospective",
      "rd",
      "veille & prospective",
      "recherche"
    ]
  },
  {
    "id": "pos-rd-ingenieur-modelisation-mathematique-simu-77",
    "title": "Ingénieur Modélisation Mathématique & Simulation",
    "department": "Recherche & Développement (R&D)",
    "hierarchyTier": 4,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "MATLAB / Simulink",
      "COMSOL",
      "Python"
    ],
    "responsibilities": [
      "Modélisation mathématique de phénomènes physiques ou économiques complexes",
      "Simulation numérique sous conditions extrêmes pour anticiper les comportements réels",
      "Optimisation des paramètres de fonctionnement des systèmes"
    ],
    "domain": "Simulation Numérique",
    "sector": "Recherche",
    "keywords": [
      "ingénieur",
      "modélisation",
      "mathématique",
      "simulation",
      "rd",
      "simulation numérique",
      "recherche"
    ]
  },
  {
    "id": "pos-rd-chef-de-projet-prototypage-innovation-de-78",
    "title": "Chef de Projet Prototypage & Innovation de Rupture",
    "department": "Recherche & Développement (R&D)",
    "hierarchyTier": 3,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "SolidWorks",
      "Fusion 360",
      "Arduino / Raspberry Pi"
    ],
    "responsibilities": [
      "Conception et fabrication rapide de preuves de concept (POC) fonctionnelles",
      "Tests utilisateurs itératifs pour valider l’adéquation besoin/solution",
      "Passage à l’échelle industrielle des prototypes validés"
    ],
    "domain": "Prototypage Rapide",
    "sector": "Recherche",
    "keywords": [
      "chef",
      "projet",
      "prototypage",
      "innovation",
      "rupture",
      "rd",
      "prototypage rapide",
      "recherche"
    ]
  },
  {
    "id": "pos-rd-chercheur-en-sciences-cognitives-neurosc-79",
    "title": "Chercheur en Sciences Cognitives & Neurosciences",
    "department": "Recherche & Développement (R&D)",
    "hierarchyTier": 4,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "PsychoPy",
      "EEGLAB",
      "Python"
    ],
    "responsibilities": [
      "Étude des mécanismes d’apprentissage humain et interaction homme-machine",
      "Optimisation des interfaces logicielles pour réduire la charge mentale",
      "Conseil scientifique pour améliorer les modules pédagogiques des agents tuteurs"
    ],
    "domain": "Sciences Cognitives",
    "sector": "Recherche",
    "keywords": [
      "chercheur",
      "sciences",
      "cognitives",
      "neurosciences",
      "rd",
      "sciences cognitives",
      "recherche"
    ]
  },
  {
    "id": "pos-rd-coordinateur-partenariats-universitaires-80",
    "title": "Coordinateur Partenariats Universitaires & Labos",
    "department": "Recherche & Développement (R&D)",
    "hierarchyTier": 3,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "Notion Workspace",
      "Teams Enterprise"
    ],
    "responsibilities": [
      "Montage de projets de recherche collaboratifs avec les universités et instituts",
      "Gestion des financements publics et crédits d’impôt recherche (CIR)",
      "Accueil et encadrement des stagiaires de recherche et doctorants"
    ],
    "domain": "Partenariats Académiques",
    "sector": "Recherche",
    "keywords": [
      "coordinateur",
      "partenariats",
      "universitaires",
      "labos",
      "rd",
      "partenariats académiques",
      "recherche"
    ]
  },
  {
    "id": "pos-sante-assistant-medical-gestion-de-cabinets-de-81",
    "title": "Assistant Médical & Gestion de Cabinets de Consultation",
    "department": "Santé, Soins & Pharmacie Encadrée",
    "hierarchyTier": 2,
    "requiresHumanEscalation": true,
    "requiredSoftware": [
      "Doctolib Pro",
      "DMP Santé",
      "VIDAL Recueil Médical"
    ],
    "responsibilities": [
      "Accueil des patients, gestion des rendez-vous et mise à jour des dossiers médicaux",
      "Préparation des fiches de synthèse pré-consultation sous supervision du médecin",
      "Gestion des stocks de consommables médicaux et stérilisation du matériel"
    ],
    "domain": "Assistance Médicale",
    "sector": "Santé",
    "keywords": [
      "assistant",
      "médical",
      "gestion",
      "cabinets",
      "consultation",
      "sante",
      "assistance médicale",
      "santé"
    ]
  },
  {
    "id": "pos-sante-infirmier-coordinateur-telemedecine-enca-82",
    "title": "Infirmier Coordinateur & Télémédecine Encadrée",
    "department": "Santé, Soins & Pharmacie Encadrée",
    "hierarchyTier": 3,
    "requiresHumanEscalation": true,
    "requiredSoftware": [
      "Plateforme Télémédecine",
      "DMP Santé",
      "Logiciel Soins"
    ],
    "responsibilities": [
      "Coordination du parcours de soins entre médecins spécialistes et soignants de terrain",
      "Surveillance des constantes des patients chroniques à distance avec alerte médicale",
      "Conseils d’hygiène et prévention adaptés aux protocoles de santé publique"
    ],
    "domain": "Soins Infirmiers",
    "sector": "Santé",
    "keywords": [
      "infirmier",
      "coordinateur",
      "télémédecine",
      "encadrée",
      "sante",
      "soins infirmiers",
      "santé"
    ]
  },
  {
    "id": "pos-sante-pharmacien-conseil-gestion-d-officine-83",
    "title": "Pharmacien Conseil & Gestion d’Officine",
    "department": "Santé, Soins & Pharmacie Encadrée",
    "hierarchyTier": 4,
    "requiresHumanEscalation": true,
    "requiredSoftware": [
      "WinPharma",
      "VIDAL Pro",
      "Logiciel Dispensation"
    ],
    "responsibilities": [
      "Vérification minutieuse des ordonnances et détection des interactions médicamenteuses",
      "Conseil personnalisé aux patients sur la posologie et le bon usage des traitements",
      "Gestion des stocks de médicaments, chaîne du froid et traçabilité des lots"
    ],
    "domain": "Pharmacie",
    "sector": "Santé",
    "keywords": [
      "pharmacien",
      "conseil",
      "gestion",
      "d’officine",
      "sante",
      "pharmacie",
      "santé"
    ]
  },
  {
    "id": "pos-sante-secretaire-medical-tele-secretariat-de-s-84",
    "title": "Secrétaire Médical & Télé-secrétariat de Santé",
    "department": "Santé, Soins & Pharmacie Encadrée",
    "hierarchyTier": 1,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "Doctolib Pro",
      "Aircall Santé",
      "Agenda Médical"
    ],
    "responsibilities": [
      "Prise en charge téléphonique chaleureuse et qualification du degré d’urgence",
      "Frappe des comptes-rendus de consultation et courriers d’adressage",
      "Rappels automatiques de rendez-vous pour limiter les absences"
    ],
    "domain": "Secrétariat Médical",
    "sector": "Santé",
    "keywords": [
      "secrétaire",
      "médical",
      "télé",
      "secrétariat",
      "santé",
      "sante",
      "secrétariat médical"
    ]
  },
  {
    "id": "pos-sante-dieteticien-nutritionniste-clinique-85",
    "title": "Diététicien & Nutritionniste Clinique",
    "department": "Santé, Soins & Pharmacie Encadrée",
    "hierarchyTier": 2,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "Nutrilog",
      "Excel Pro Nutrition",
      "Canva Edu"
    ],
    "responsibilities": [
      "Élaboration de plans alimentaires personnalisés selon les pathologies (diabète, HTA)",
      "Éducation nutritionnelle pour un mode de vie sain basé sur des produits locaux",
      "Suivi de la courbe de poids et adaptation progressive des régimes prescrits"
    ],
    "domain": "Nutrition & Diététique",
    "sector": "Santé",
    "keywords": [
      "diététicien",
      "nutritionniste",
      "clinique",
      "sante",
      "nutrition & diététique",
      "santé"
    ]
  },
  {
    "id": "pos-sante-preparateur-en-pharmacie-suivi-posologiq-86",
    "title": "Préparateur en Pharmacie & Suivi Posologique",
    "department": "Santé, Soins & Pharmacie Encadrée",
    "hierarchyTier": 2,
    "requiresHumanEscalation": true,
    "requiredSoftware": [
      "WinPharma",
      "Pharmagest",
      "VIDAL"
    ],
    "responsibilities": [
      "Délivrance contrôlée des médicaments sous la responsabilité du pharmacien titulaire",
      "Réalisation de préparations magistrales conformes aux bonnes pratiques",
      "Explication claire des heures de prise et précautions d’emploi aux usagers"
    ],
    "domain": "Préparation Médicale",
    "sector": "Santé",
    "keywords": [
      "préparateur",
      "pharmacie",
      "suivi",
      "posologique",
      "sante",
      "préparation médicale",
      "santé"
    ]
  },
  {
    "id": "pos-sante-coordinateur-parcours-de-soins-patients--87",
    "title": "Coordinateur Parcours de Soins Patients Chroniques",
    "department": "Santé, Soins & Pharmacie Encadrée",
    "hierarchyTier": 3,
    "requiresHumanEscalation": true,
    "requiredSoftware": [
      "DMP Santé",
      "Teams Santé"
    ],
    "responsibilities": [
      "Suivi global des patients atteints d’affections de longue durée (ALD)",
      "Planification des examens de contrôle périodiques et bilans sanguins",
      "Lien permanent entre l’hôpital, le médecin traitant et l’entourage familial"
    ],
    "domain": "Coordination Clinique",
    "sector": "Santé",
    "keywords": [
      "coordinateur",
      "parcours",
      "soins",
      "patients",
      "chroniques",
      "sante",
      "coordination clinique",
      "santé"
    ]
  },
  {
    "id": "pos-sante-assistant-facturation-securite-sociale-m-88",
    "title": "Assistant Facturation Sécurité Sociale & Mutuelles",
    "department": "Santé, Soins & Pharmacie Encadrée",
    "hierarchyTier": 2,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "Sesam-Vitale",
      "Chorus Pro Santé",
      "Excel Pro"
    ],
    "responsibilities": [
      "Télétransmission sécurisée des feuilles de soins électroniques (FSE)",
      "Gestion du tiers-payant avec les organismes de sécurité sociale et mutuelles",
      "Traitement rapide des rejets de facturation et relances des organismes débiteurs"
    ],
    "domain": "Facturation Médicale",
    "sector": "Santé",
    "keywords": [
      "assistant",
      "facturation",
      "sécurité",
      "sociale",
      "mutuelles",
      "sante",
      "facturation médicale",
      "santé"
    ]
  },
  {
    "id": "pos-log-directeur-supply-chain-chaine-logistique-89",
    "title": "Directeur Supply Chain & Chaîne Logistique",
    "department": "Logistique, Chaîne d’Approvisionnement & Achats",
    "hierarchyTier": 5,
    "requiresHumanEscalation": true,
    "requiredSoftware": [
      "SAP SCM",
      "Odoo Inventory",
      "PowerBI"
    ],
    "responsibilities": [
      "Définition de la stratégie logistique mondiale et pilotage des flux de bout en bout",
      "Optimisation des coûts de transport, d’entreposage et de distribution",
      "Maintien d’un taux de service client supérieur à 98% sans rupture"
    ],
    "domain": "Direction Logistique",
    "sector": "Supply Chain",
    "keywords": [
      "directeur",
      "supply",
      "chain",
      "chaîne",
      "logistique",
      "log",
      "direction logistique",
      "supply chain"
    ]
  },
  {
    "id": "pos-log-responsable-achats-internationaux-negoci-90",
    "title": "Responsable Achats Internationaux & Négociation Matières",
    "department": "Logistique, Chaîne d’Approvisionnement & Achats",
    "hierarchyTier": 4,
    "requiresHumanEscalation": true,
    "requiredSoftware": [
      "Coupa",
      "Excel Pro",
      "SAP SCM"
    ],
    "responsibilities": [
      "Sourcing de fournisseurs fiables en Asie, Europe, Afrique et Amériques",
      "Négociation rigoureuse des prix d’achat, conditions de paiement et délais de livraison",
      "Mise en place de contrats-cadres et évaluation périodique de la qualité fournisseur"
    ],
    "domain": "Achats Stratégiques",
    "sector": "Supply Chain",
    "keywords": [
      "responsable",
      "achats",
      "internationaux",
      "négociation",
      "matières",
      "log",
      "achats stratégiques",
      "supply chain"
    ]
  },
  {
    "id": "pos-log-declarant-en-douane-fret-transit-maritim-91",
    "title": "Déclarant en Douane & Fret Transit Maritime/Aérien",
    "department": "Logistique, Chaîne d’Approvisionnement & Achats",
    "hierarchyTier": 3,
    "requiresHumanEscalation": true,
    "requiredSoftware": [
      "CargoWise",
      "Sydonia World",
      "Delta Douane"
    ],
    "responsibilities": [
      "Établissement des déclarations en douane d’importation et d’exportation",
      "Vérification de la conformité des documents de transport (Bill of Lading, LTA, facture)",
      "Calcul précis des droits de douane, taxes et respect des réglementations sanitaires"
    ],
    "domain": "Douanes & Fret",
    "sector": "Transport",
    "keywords": [
      "déclarant",
      "douane",
      "fret",
      "transit",
      "maritime",
      "aérien",
      "log",
      "douanes & fret",
      "transport"
    ]
  },
  {
    "id": "pos-log-gestionnaire-d-entrepot-optimisation-des-92",
    "title": "Gestionnaire d’Entrepôt & Optimisation des Stocks",
    "department": "Logistique, Chaîne d’Approvisionnement & Achats",
    "hierarchyTier": 2,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "WMS Reflex",
      "Odoo Inventory",
      "Lecteurs Code-Barres"
    ],
    "responsibilities": [
      "Organisation du stockage physique, adressage et optimisation des surfaces",
      "Contrôle des réceptions, préparation des commandes et inventaires tournants",
      "Prévention des pertes, avaries et respect des règles de sécurité en entrepôt"
    ],
    "domain": "Entreposage & Stocks",
    "sector": "Supply Chain",
    "keywords": [
      "gestionnaire",
      "d’entrepôt",
      "optimisation",
      "des",
      "stocks",
      "log",
      "entreposage & stocks",
      "supply chain"
    ]
  },
  {
    "id": "pos-log-coordinateur-transport-livraisons-dernie-93",
    "title": "Coordinateur Transport & Livraisons Dernier Kilomètre",
    "department": "Logistique, Chaîne d’Approvisionnement & Achats",
    "hierarchyTier": 2,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "ShipStation",
      "Onfleet",
      "Google Maps Fleet"
    ],
    "responsibilities": [
      "Planification optimisée des tournées de livraison pour minimiser les kilomètres parcourus",
      "Suivi en temps réel de la progression des chauffeurs et respect des créneaux",
      "Gestion proactive des incidents de livraison et information immédiate des clients"
    ],
    "domain": "Distribution Dernier Km",
    "sector": "Supply Chain",
    "keywords": [
      "coordinateur",
      "transport",
      "livraisons",
      "dernier",
      "kilomètre",
      "log",
      "distribution dernier km",
      "supply chain"
    ]
  },
  {
    "id": "pos-log-analyste-prevision-des-ventes-reapprovis-94",
    "title": "Analyste Prévision des Ventes & Réapprovisionnement",
    "department": "Logistique, Chaîne d’Approvisionnement & Achats",
    "hierarchyTier": 3,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "Anaplan",
      "Excel Pro / Calc",
      "SAP SCM"
    ],
    "responsibilities": [
      "Calcul des besoins nets en réapprovisionnement à partir des prévisions de vente",
      "Définition des stocks de sécurité optimaux pour éviter les ruptures",
      "Alerte sur les surstocks ou produits à rotation lente"
    ],
    "domain": "Planification des Flux",
    "sector": "Supply Chain",
    "keywords": [
      "analyste",
      "prévision",
      "des",
      "ventes",
      "réapprovisionnement",
      "log",
      "planification des flux",
      "supply chain"
    ]
  },
  {
    "id": "pos-log-affreteur-routier-international-gestion--95",
    "title": "Affréteur Routier International & Gestion de Flotte",
    "department": "Logistique, Chaîne d’Approvisionnement & Achats",
    "hierarchyTier": 3,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "B2PWeb",
      "Transporeon",
      "TomTom Telematics"
    ],
    "responsibilities": [
      "Recherche et négociation de capacités de transport routier au meilleur tarif",
      "Suivi du bon déroulement des transports transfrontaliers et respect des horaires",
      "Contrôle des factures transporteurs et gestion des litiges éventuels"
    ],
    "domain": "Affrètement Routier",
    "sector": "Transport",
    "keywords": [
      "affréteur",
      "routier",
      "international",
      "gestion",
      "flotte",
      "log",
      "affrètement routier",
      "transport"
    ]
  },
  {
    "id": "pos-log-responsable-emballage-manutention-normes-96",
    "title": "Responsable Emballage, Manutention & Normes Fret",
    "department": "Logistique, Chaîne d’Approvisionnement & Achats",
    "hierarchyTier": 2,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "Cape Pack",
      "Excel Pro"
    ],
    "responsibilities": [
      "Conception d’emballages protecteurs adaptés aux contraintes du transport international",
      "Optimisation de la palettisation et du chargement des conteneurs",
      "Application stricte des normes de sécurité pour les marchandises sensibles"
    ],
    "domain": "Conditionnement",
    "sector": "Supply Chain",
    "keywords": [
      "responsable",
      "emballage",
      "manutention",
      "normes",
      "fret",
      "log",
      "conditionnement",
      "supply chain"
    ]
  },
  {
    "id": "pos-ind-responsable-maintenance-industrielle-gma-97",
    "title": "Responsable Maintenance Industrielle & GMAO",
    "department": "Industrie, Maintenance & Robotique",
    "hierarchyTier": 4,
    "requiresHumanEscalation": true,
    "requiredSoftware": [
      "GMAO Dimo Maint",
      "SAP PM",
      "AutoCAD"
    ],
    "responsibilities": [
      "Planification et supervision des opérations de maintenance préventive et corrective",
      "Réduction maximale du taux d’arrêt des machines de production (MTBF / MTTR)",
      "Gestion du stock de pièces de rechange critiques et budget maintenance"
    ],
    "domain": "Maintenance Usine",
    "sector": "Industrie",
    "keywords": [
      "responsable",
      "maintenance",
      "industrielle",
      "gmao",
      "ind",
      "maintenance usine",
      "industrie"
    ]
  },
  {
    "id": "pos-ind-ingenieur-robotique-automatisme-industri-98",
    "title": "Ingénieur Robotique & Automatisme Industriel",
    "department": "Industrie, Maintenance & Robotique",
    "hierarchyTier": 4,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "Siemens TIA Portal",
      "Schneider EcoStruxure",
      "ABB RobotStudio"
    ],
    "responsibilities": [
      "Programmation des automates programmables industriels (API) et bras robotiques",
      "Conception des interfaces homme-machine (IHM / SCADA) pour la conduite d’atelier",
      "Dépannage avancé des systèmes électromécaniques automatisés"
    ],
    "domain": "Automatisme & Robotique",
    "sector": "Industrie",
    "keywords": [
      "ingénieur",
      "robotique",
      "automatisme",
      "industriel",
      "ind",
      "automatisme & robotique",
      "industrie"
    ]
  },
  {
    "id": "pos-ind-responsable-qualite-securite-environneme-99",
    "title": "Responsable Qualité Sécurité Environnement (QSE)",
    "department": "Industrie, Maintenance & Robotique",
    "hierarchyTier": 3,
    "requiresHumanEscalation": true,
    "requiredSoftware": [
      "Enablon",
      "Excel Pro",
      "Notion Workspace"
    ],
    "responsibilities": [
      "Maintien des certifications ISO 9001 (Qualité), ISO 45001 (Sécurité) et ISO 14001",
      "Animation des causeries sécurité et analyse systématique des accidents de travail",
      "Contrôle du respect des normes environnementales et gestion des rejets industriels"
    ],
    "domain": "Normes & Sécurité",
    "sector": "Industrie",
    "keywords": [
      "responsable",
      "qualité",
      "sécurité",
      "environnement",
      "qse",
      "ind",
      "normes & sécurité",
      "industrie"
    ]
  },
  {
    "id": "pos-ind-technicien-usinage-commande-numerique-cn-100",
    "title": "Technicien Usinage & Commande Numérique (CNC)",
    "department": "Industrie, Maintenance & Robotique",
    "hierarchyTier": 2,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "Mastercam",
      "Fanuc CNC Controller",
      "Heidenhain"
    ],
    "responsibilities": [
      "Programmation et réglage des centres d’usinage et tours à commande numérique",
      "Fabrication de pièces mécaniques de haute précision selon les plans techniques",
      "Contrôle dimensionnel rigoureux au micromètre et pied à coulisse"
    ],
    "domain": "Usinage Mécanique",
    "sector": "Industrie",
    "keywords": [
      "technicien",
      "usinage",
      "commande",
      "numérique",
      "cnc",
      "ind",
      "usinage mécanique",
      "industrie"
    ]
  },
  {
    "id": "pos-ind-superviseur-de-ligne-de-production-usine-101",
    "title": "Superviseur de Ligne de Production Usine",
    "department": "Industrie, Maintenance & Robotique",
    "hierarchyTier": 3,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "MES FactoryTalk",
      "Excel Pro"
    ],
    "responsibilities": [
      "Organisation quotidienne du travail des équipes d’opérateurs de production",
      "Suivi du taux de rendement synthétique (TRS) et respect des cadences prévues",
      "Résolution immédiate des blocages techniques sur la ligne"
    ],
    "domain": "Gestion d’Atelier",
    "sector": "Industrie",
    "keywords": [
      "superviseur",
      "ligne",
      "production",
      "usine",
      "ind",
      "gestion d’atelier",
      "industrie"
    ]
  },
  {
    "id": "pos-ind-electromecanicien-d-atelier-depannage-ha-102",
    "title": "Électromécanicien d’Atelier & Dépannage Haute Tension",
    "department": "Industrie, Maintenance & Robotique",
    "hierarchyTier": 2,
    "requiresHumanEscalation": true,
    "requiredSoftware": [
      "Fluke Multimeter Suite",
      "Schémas Électriques CAD"
    ],
    "responsibilities": [
      "Diagnostic rapide des pannes électriques, mécaniques, hydrauliques et pneumatiques",
      "Remplacement des moteurs, variateurs de vitesse et capteurs défectueux",
      "Consignation stricte des installations avant toute intervention sous tension"
    ],
    "domain": "Électromécanique",
    "sector": "Industrie",
    "keywords": [
      "électromécanicien",
      "d’atelier",
      "dépannage",
      "haute",
      "tension",
      "ind",
      "électromécanique",
      "industrie"
    ]
  },
  {
    "id": "pos-ind-ingenieur-methodes-amelioration-continue-103",
    "title": "Ingénieur Méthodes & Amélioration Continue (Lean)",
    "department": "Industrie, Maintenance & Robotique",
    "hierarchyTier": 3,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "Minitab",
      "Miro Lean Board",
      "Excel Pro"
    ],
    "responsibilities": [
      "Analyse des postes de travail pour éliminer les gaspillages (démarche 5S, Kaizen)",
      "Optimisation de l’ergonomie et des temps de cycle de fabrication",
      "Formation des équipes aux outils de résolution de problèmes (8D, Ishikawa)"
    ],
    "domain": "Amélioration Continue",
    "sector": "Industrie",
    "keywords": [
      "ingénieur",
      "méthodes",
      "amélioration",
      "continue",
      "lean",
      "ind",
      "amélioration continue",
      "industrie"
    ]
  },
  {
    "id": "pos-ind-responsable-gestion-de-l-energie-efficac-104",
    "title": "Responsable Gestion de l’Énergie & Efficacité Industrielle",
    "department": "Industrie, Maintenance & Robotique",
    "hierarchyTier": 3,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "Schneider PowerLogic",
      "Excel Pro"
    ],
    "responsibilities": [
      "Surveillance continue des consommations électriques, gaz et eau de l’usine",
      "Identification des gisements d’économies d’énergie et récupération de chaleur",
      "Mise en œuvre du plan de décarbonation de l’activité industrielle"
    ],
    "domain": "Énergie Usine",
    "sector": "Industrie",
    "keywords": [
      "responsable",
      "gestion",
      "l’énergie",
      "efficacité",
      "industrielle",
      "ind",
      "énergie usine",
      "industrie"
    ]
  },
  {
    "id": "pos-btp-architecte-maitre-d-uvre-conception-bioc-105",
    "title": "Architecte Maître d’Œuvre & Conception Bioclimatique",
    "department": "Bâtiment, Travaux Publics & Architecture (BTP)",
    "hierarchyTier": 4,
    "requiresHumanEscalation": true,
    "requiredSoftware": [
      "AutoCAD",
      "Revit BIM",
      "Archicad",
      "SketchUp"
    ],
    "responsibilities": [
      "Conception de projets architecturaux innovants, esthétiques et bioclimatiques",
      "Élaboration des dossiers de permis de construire conformes aux règles d’urbanisme",
      "Coordination des bureaux d’études techniques et suivi architectural du chantier"
    ],
    "domain": "Architecture & Conception",
    "sector": "BTP",
    "keywords": [
      "architecte",
      "maître",
      "d’œuvre",
      "conception",
      "bioclimatique",
      "btp",
      "architecture & conception"
    ]
  },
  {
    "id": "pos-btp-conducteur-de-travaux-btp-gestion-de-cha-106",
    "title": "Conducteur de Travaux BTP & Gestion de Chantiers",
    "department": "Bâtiment, Travaux Publics & Architecture (BTP)",
    "hierarchyTier": 4,
    "requiresHumanEscalation": true,
    "requiredSoftware": [
      "Batappli",
      "MS Project",
      "PlanGrid"
    ],
    "responsibilities": [
      "Pilotage complet de l’exécution des chantiers dans le respect des délais et du budget",
      "Coordination quotidienne des chefs de chantier et entreprises sous-traitantes",
      "Contrôle strict de la conformité aux normes de construction (DTU) et sécurité"
    ],
    "domain": "Direction de Chantier",
    "sector": "BTP",
    "keywords": [
      "conducteur",
      "travaux",
      "btp",
      "gestion",
      "chantiers",
      "direction de chantier"
    ]
  },
  {
    "id": "pos-btp-ingenieur-beton-arme-structures-metalliq-107",
    "title": "Ingénieur Béton Armé & Structures Métalliques",
    "department": "Bâtiment, Travaux Publics & Architecture (BTP)",
    "hierarchyTier": 4,
    "requiresHumanEscalation": true,
    "requiredSoftware": [
      "Robot Structural Analysis",
      "Tekla Structures",
      "AutoCAD"
    ],
    "responsibilities": [
      "Calcul des descentes de charges et dimensionnement des fondations et armatures",
      "Vérification de la résistance aux séismes, vents violents et charges d’exploitation",
      "Établissement des plans de ferraillage détaillés pour les équipes de coffrage"
    ],
    "domain": "Calcul de Structures",
    "sector": "BTP",
    "keywords": [
      "ingénieur",
      "béton",
      "armé",
      "structures",
      "métalliques",
      "btp",
      "calcul de structures"
    ]
  },
  {
    "id": "pos-btp-economiste-de-la-construction-metreur-to-108",
    "title": "Économiste de la Construction & Métreur Tout Corps d’État",
    "department": "Bâtiment, Travaux Publics & Architecture (BTP)",
    "hierarchyTier": 3,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "Batappli",
      "Excel Pro / Calc",
      "Revit"
    ],
    "responsibilities": [
      "Quantification précise des volumes de matériaux nécessaires (béton, acier, carrelage)",
      "Établissement des devis quantitatifs estimatifs (DQE) et budgets prévisionnels",
      "Analyse comparative des offres des sous-traitants pour optimiser les coûts"
    ],
    "domain": "Économie BTP & Devis",
    "sector": "BTP",
    "keywords": [
      "économiste",
      "construction",
      "métreur",
      "tout",
      "corps",
      "d’état",
      "btp",
      "économie btp & devis"
    ]
  },
  {
    "id": "pos-btp-dessinateur-projeteur-bim-dao-autocad-re-109",
    "title": "Dessinateur Projeteur BIM & DAO (AutoCAD / Revit)",
    "department": "Bâtiment, Travaux Publics & Architecture (BTP)",
    "hierarchyTier": 2,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "Revit BIM",
      "AutoCAD",
      "Navisworks"
    ],
    "responsibilities": [
      "Modélisation 3D détaillée de la maquette numérique du bâtiment (BIM)",
      "Détection des conflits spatiaux entre réseaux (plomberie, électricité, gaines)",
      "Production des plans d’exécution d’atelier et de chantier"
    ],
    "domain": "Modélisation BIM",
    "sector": "BTP",
    "keywords": [
      "dessinateur",
      "projeteur",
      "bim",
      "dao",
      "autocad",
      "revit",
      "btp",
      "modélisation bim"
    ]
  },
  {
    "id": "pos-btp-geometre-topographe-releves-de-terrains-110",
    "title": "Géomètre Topographe & Relevés de Terrains",
    "department": "Bâtiment, Travaux Publics & Architecture (BTP)",
    "hierarchyTier": 3,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "Leica Geo Office",
      "Covadis",
      "AutoCAD"
    ],
    "responsibilities": [
      "Relevés topographiques précis au théodolite et récepteur GNSS/GPS",
      "Implantation exacte des axes des ouvrages sur le terrain avant terrassement",
      "Établissement des plans parcellaires et procès-verbaux de bornage"
    ],
    "domain": "Topographie & Bornage",
    "sector": "BTP",
    "keywords": [
      "géomètre",
      "topographe",
      "relevés",
      "terrains",
      "btp",
      "topographie & bornage"
    ]
  },
  {
    "id": "pos-btp-coordonnateur-sps-securite-et-protection-111",
    "title": "Coordonnateur SPS (Sécurité et Protection de la Santé)",
    "department": "Bâtiment, Travaux Publics & Architecture (BTP)",
    "hierarchyTier": 3,
    "requiresHumanEscalation": true,
    "requiredSoftware": [
      "Logiciel SPS",
      "Excel Pro"
    ],
    "responsibilities": [
      "Rédaction du Plan Général de Coordination (PGC) en matière de sécurité",
      "Contrôle quotidien du port des équipements de protection individuelle (EPI)",
      "Prévention des risques de co-activité entre les différents corps de métier"
    ],
    "domain": "Sécurité Chantier",
    "sector": "BTP",
    "keywords": [
      "coordonnateur",
      "sps",
      "sécurité",
      "protection",
      "santé",
      "btp",
      "sécurité chantier"
    ]
  },
  {
    "id": "pos-btp-chef-de-chantier-gros-uvre-vrd-112",
    "title": "Chef de Chantier Gros Œuvre & VRD",
    "department": "Bâtiment, Travaux Publics & Architecture (BTP)",
    "hierarchyTier": 2,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "Tablette Chantier",
      "Batappli Mobile"
    ],
    "responsibilities": [
      "Affectation quotidienne des tâches aux maçons, ferrailleurs et coffreurs",
      "Vérification de la qualité des bétons coulés et des niveaux d’élévation",
      "Tenue rigoureuse du journal de chantier et pointage des heures de travail"
    ],
    "domain": "Encadrement Chantier",
    "sector": "BTP",
    "keywords": [
      "chef",
      "chantier",
      "gros",
      "œuvre",
      "vrd",
      "btp",
      "encadrement chantier"
    ]
  },
  {
    "id": "pos-agri-ingenieur-agronome-suivi-phytosanitaire--113",
    "title": "Ingénieur Agronome & Suivi Phytosanitaire des Parcelles",
    "department": "Agriculture, Agro-alimentaire & Élevage",
    "hierarchyTier": 4,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "Agreo",
      "Sentinel Hub Satellite",
      "MesParcelles",
      "Excel Pro"
    ],
    "responsibilities": [
      "Diagnostic agronomique des sols et préconisation des fertilisations adaptées",
      "Surveillance satellitaire de l’état végétatif des cultures et stress hydrique",
      "Mise en place de méthodes de lutte intégrée contre les bio-agresseurs"
    ],
    "domain": "Agronomie & Sols",
    "sector": "Agriculture",
    "keywords": [
      "ingénieur",
      "agronome",
      "suivi",
      "phytosanitaire",
      "des",
      "parcelles",
      "agri",
      "agronomie & sols",
      "agriculture"
    ]
  },
  {
    "id": "pos-agri-responsable-exploitation-agricole-cultur-114",
    "title": "Responsable Exploitation Agricole & Cultures Vivrières",
    "department": "Agriculture, Agro-alimentaire & Élevage",
    "hierarchyTier": 3,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "Agreo",
      "Odoo Agri",
      "WhatsApp"
    ],
    "responsibilities": [
      "Planification des calendriers de semis, sarclage, irrigation et récoltes",
      "Encadrement des équipes de travailleurs agricoles sur le terrain",
      "Gestion de l’entretien du parc de matériel agricole (tracteurs, semoirs)"
    ],
    "domain": "Gestion de Ferme",
    "sector": "Agriculture",
    "keywords": [
      "responsable",
      "exploitation",
      "agricole",
      "cultures",
      "vivrières",
      "agri",
      "gestion de ferme",
      "agriculture"
    ]
  },
  {
    "id": "pos-agri-technicien-qualite-hygiene-agro-alimenta-115",
    "title": "Technicien Qualité & Hygiène Agro-alimentaire (HACCP)",
    "department": "Agriculture, Agro-alimentaire & Élevage",
    "hierarchyTier": 3,
    "requiresHumanEscalation": true,
    "requiredSoftware": [
      "Logiciel HACCP",
      "Excel Pro"
    ],
    "responsibilities": [
      "Contrôle strict des normes d’hygiène et traçabilité des denrées périssables",
      "Prélèvements pour analyses microbiologiques en laboratoire accrédité",
      "Gestion des fiches de non-conformité et audits des lignes de conditionnement"
    ],
    "domain": "Sécurité Alimentaire",
    "sector": "Agroalimentaire",
    "keywords": [
      "technicien",
      "qualité",
      "hygiène",
      "agro",
      "alimentaire",
      "haccp",
      "agri",
      "sécurité alimentaire",
      "agroalimentaire"
    ]
  },
  {
    "id": "pos-agri-specialiste-irrigation-forages-gestion-d-116",
    "title": "Spécialiste Irrigation, Forages & Gestion des Sols",
    "department": "Agriculture, Agro-alimentaire & Élevage",
    "hierarchyTier": 3,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "CropWat FAO",
      "AutoCAD",
      "Excel Pro"
    ],
    "responsibilities": [
      "Dimensionnement des réseaux d’irrigation goutte-à-goutte et par aspersion",
      "Gestion raisonnée des réserves en eau et programmation des pompages solaires",
      "Préservation de la structure des sols contre l’érosion et la salinisation"
    ],
    "domain": "Hydraulique Agricole",
    "sector": "Agriculture",
    "keywords": [
      "spécialiste",
      "irrigation",
      "forages",
      "gestion",
      "des",
      "sols",
      "agri",
      "hydraulique agricole",
      "agriculture"
    ]
  },
  {
    "id": "pos-agri-veterinaire-conseil-sante-des-elevages-117",
    "title": "Vétérinaire Conseil & Santé des Élevages",
    "department": "Agriculture, Agro-alimentaire & Élevage",
    "hierarchyTier": 4,
    "requiresHumanEscalation": true,
    "requiredSoftware": [
      "Logiciel Vétérinaire",
      "VIDAL Veto"
    ],
    "responsibilities": [
      "Suivi sanitaire régulier des cheptels (bovins, caprins, volailles, porcins)",
      "Établissement des plans de vaccination et prescription raisonnée de traitements",
      "Conseil sur l’alimentation animale pour optimiser la croissance saine"
    ],
    "domain": "Santé Animale",
    "sector": "Agriculture",
    "keywords": [
      "vétérinaire",
      "conseil",
      "santé",
      "des",
      "élevages",
      "agri",
      "santé animale",
      "agriculture"
    ]
  },
  {
    "id": "pos-agri-responsable-cooperative-agricole-exporta-118",
    "title": "Responsable Coopérative Agricole & Exportation de Cacao/Café",
    "department": "Agriculture, Agro-alimentaire & Élevage",
    "hierarchyTier": 4,
    "requiresHumanEscalation": true,
    "requiredSoftware": [
      "Sydonia",
      "Excel Pro",
      "Stripe"
    ],
    "responsibilities": [
      "Fédération des petits producteurs locaux et groupage des productions",
      "Contrôle du taux d’humidité, de fermentation et classement qualité des fèves",
      "Négociation des contrats d’exportation sur les cours internationaux"
    ],
    "domain": "Filières d’Exportation",
    "sector": "Agriculture",
    "keywords": [
      "responsable",
      "coopérative",
      "agricole",
      "exportation",
      "cacao",
      "café",
      "agri",
      "filières d’exportation",
      "agriculture"
    ]
  },
  {
    "id": "pos-agri-responsable-silos-stockage-transformatio-119",
    "title": "Responsable Silos, Stockage & Transformation Céréalière",
    "department": "Agriculture, Agro-alimentaire & Élevage",
    "hierarchyTier": 2,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "Logiciel Silos",
      "Excel Pro"
    ],
    "responsibilities": [
      "Contrôle de la ventilation et de la température des grains stockés en silo",
      "Traitement préventif contre les insectes ravageurs de denrées stockées",
      "Supervision des opérations de mouture, tamisage et ensachage"
    ],
    "domain": "Stockage & Meunerie",
    "sector": "Agriculture",
    "keywords": [
      "responsable",
      "silos",
      "stockage",
      "transformation",
      "céréalière",
      "agri",
      "stockage & meunerie",
      "agriculture"
    ]
  },
  {
    "id": "pos-agri-conseiller-en-transition-agroecologique--120",
    "title": "Conseiller en Transition Agroécologique & Permaculture",
    "department": "Agriculture, Agro-alimentaire & Élevage",
    "hierarchyTier": 3,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "Notion Workspace",
      "QGIS"
    ],
    "responsibilities": [
      "Accompagnement des exploitants vers l’abandon des intrants chimiques de synthèse",
      "Conception d’aménagements en agroforesterie pour ombrager les cultures",
      "Valorisation des déchets organiques par compostage à grande échelle"
    ],
    "domain": "Agroécologie",
    "sector": "Agriculture",
    "keywords": [
      "conseiller",
      "transition",
      "agroécologique",
      "permaculture",
      "agri",
      "agroécologie",
      "agriculture"
    ]
  },
  {
    "id": "pos-hotel-directeur-d-etablissement-hotelier-resid-121",
    "title": "Directeur d’Établissement Hôtelier & Résidences",
    "department": "Hôtellerie, Restauration & Tourisme",
    "hierarchyTier": 5,
    "requiresHumanEscalation": true,
    "requiredSoftware": [
      "Opera PMS",
      "Mews",
      "TripAdvisor Dashboard",
      "PowerBI"
    ],
    "responsibilities": [
      "Gestion globale de l’établissement, rentabilité financière et image de marque",
      "Recrutement et formation continue du personnel hôtelier (étages, réception, bar)",
      "Garantie d’un taux de satisfaction client d’excellence et fidélisation"
    ],
    "domain": "Direction Hôtelière",
    "sector": "Hôtellerie",
    "keywords": [
      "directeur",
      "d’établissement",
      "hôtelier",
      "résidences",
      "hotel",
      "direction hôtelière",
      "hôtellerie"
    ]
  },
  {
    "id": "pos-hotel-chef-executif-de-cuisine-conception-des--122",
    "title": "Chef Exécutif de Cuisine & Conception des Menus",
    "department": "Hôtellerie, Restauration & Tourisme",
    "hierarchyTier": 4,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "Menumaker Pro",
      "Logiciel Fiches Techniques",
      "Excel Pro"
    ],
    "responsibilities": [
      "Création de cartes gastronomiques valorisant les produits frais et locaux",
      "Calcul précis des ratios de coût matière (food cost) et rentabilité des plats",
      "Supervision des brigades de cuisine et respect rigoureux des règles d’hygiène"
    ],
    "domain": "Gastronomie & Cuisine",
    "sector": "Restauration",
    "keywords": [
      "chef",
      "exécutif",
      "cuisine",
      "conception",
      "des",
      "menus",
      "hotel",
      "gastronomie & cuisine",
      "restauration"
    ]
  },
  {
    "id": "pos-hotel-maitre-d-hotel-responsable-de-salle-banq-123",
    "title": "Maître d’Hôtel & Responsable de Salle / Banquets",
    "department": "Hôtellerie, Restauration & Tourisme",
    "hierarchyTier": 3,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "TheFork Manager",
      "Lightspeed POS"
    ],
    "responsibilities": [
      "Organisation et coordination du service en salle pour les repas et grands banquets",
      "Accueil VIP des convives de marque et conseil avisé en sommellerie",
      "Management de l’équipe de chefs de rang, serveurs et commis"
    ],
    "domain": "Service en Salle",
    "sector": "Restauration",
    "keywords": [
      "maître",
      "d’hôtel",
      "responsable",
      "salle",
      "banquets",
      "hotel",
      "service en salle",
      "restauration"
    ]
  },
  {
    "id": "pos-hotel-concierge-clefs-d-or-service-vip-personn-124",
    "title": "Concierge Clefs d’Or & Service VIP Personnalisé",
    "department": "Hôtellerie, Restauration & Tourisme",
    "hierarchyTier": 3,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "Alice Concierge",
      "WhatsApp Business VIP"
    ],
    "responsibilities": [
      "Résolution instantanée de toutes les demandes sur mesure des hôtes de marque",
      "Réservation de tables exclusives, jets privés, spectacles et transferts hélicoptère",
      "Partage des meilleures adresses secrètes de la ville et conseils touristiques"
    ],
    "domain": "Conciergerie de Luxe",
    "sector": "Hôtellerie",
    "keywords": [
      "concierge",
      "clefs",
      "d’or",
      "service",
      "vip",
      "personnalisé",
      "hotel",
      "conciergerie de luxe",
      "hôtellerie"
    ]
  },
  {
    "id": "pos-hotel-responsable-yield-management-reservation-125",
    "title": "Responsable Yield Management & Réservations Hôtelières",
    "department": "Hôtellerie, Restauration & Tourisme",
    "hierarchyTier": 3,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "SiteMinder Channel Manager",
      "IDeaS RMS",
      "Opera PMS"
    ],
    "responsibilities": [
      "Ajustement dynamique des tarifs des chambres selon l’offre et la demande",
      "Optimisation du RevPAR (revenu par chambre disponible) et du taux d’occupation",
      "Gestion des flux de réservations provenant des plateformes OTA (Booking, Expedia)"
    ],
    "domain": "Revenue Management",
    "sector": "Hôtellerie",
    "keywords": [
      "responsable",
      "yield",
      "management",
      "réservations",
      "hôtelières",
      "hotel",
      "revenue management",
      "hôtellerie"
    ]
  },
  {
    "id": "pos-hotel-chef-patissier-d-hotel-traiteur-evenemen-126",
    "title": "Chef Pâtissier d’Hôtel & Traiteur Événementiel",
    "department": "Hôtellerie, Restauration & Tourisme",
    "hierarchyTier": 3,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "Logiciel Recettes Pâtisserie",
      "Instagram Pro"
    ],
    "responsibilities": [
      "Création de desserts signature originaux, viennoiseries et pièces montées",
      "Dressage artistique des assiettes et buffets de desserts pour mariages et galas",
      "Maîtrise parfaite des textures, cuissons et réductions de sucres"
    ],
    "domain": "Pâtisserie & Desserts",
    "sector": "Restauration",
    "keywords": [
      "chef",
      "pâtissier",
      "d’hôtel",
      "traiteur",
      "événementiel",
      "hotel",
      "pâtisserie & desserts",
      "restauration"
    ]
  },
  {
    "id": "pos-hotel-agent-de-voyages-receptif-circuits-touri-127",
    "title": "Agent de Voyages, Réceptif & Circuits Touristiques",
    "department": "Hôtellerie, Restauration & Tourisme",
    "hierarchyTier": 2,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "Amadeus GDS",
      "Sabre",
      "Canva Pro"
    ],
    "responsibilities": [
      "Conception d’itinéraires touristiques sur mesure (safaris, visites culturelles, plages)",
      "Réservation des vols, hébergements de charme et guides locaux certifiés",
      "Assistance continue aux voyageurs tout au long de leur séjour"
    ],
    "domain": "Tourisme & Voyages",
    "sector": "Tourisme",
    "keywords": [
      "agent",
      "voyages",
      "réceptif",
      "circuits",
      "touristiques",
      "hotel",
      "tourisme & voyages",
      "tourisme"
    ]
  },
  {
    "id": "pos-hotel-barman-mixologue-gestion-de-bar-lounge-128",
    "title": "Barman Mixologue & Gestion de Bar Lounge",
    "department": "Hôtellerie, Restauration & Tourisme",
    "hierarchyTier": 2,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "Lightspeed POS",
      "Menu Cocktails"
    ],
    "responsibilities": [
      "Création de cocktails signatures avec et sans alcool aux saveurs équilibrées",
      "Service rapide et spectaculaire dans une ambiance lounge raffinée",
      "Gestion des stocks de spiritueux, sirops artisanaux et verres spécialisés"
    ],
    "domain": "Mixologie & Bar",
    "sector": "Restauration",
    "keywords": [
      "barman",
      "mixologue",
      "gestion",
      "bar",
      "lounge",
      "hotel",
      "mixologie & bar",
      "restauration"
    ]
  },
  {
    "id": "pos-art-styliste-modeliste-haute-couture-pret-a--129",
    "title": "Styliste Modéliste Haute Couture & Prêt-à-Porter",
    "department": "Artisanat d’Art, Mode & Métiers Pratiques",
    "hierarchyTier": 4,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "CLO 3D Mode",
      "Adobe Illustrator",
      "Instagram Commerce"
    ],
    "responsibilities": [
      "Création de collections vestimentaires mariant traditions africaines et lignes contemporaines",
      "Conception des patrons techniques et choix des étoffes nobles (soie, lin, wax, bogolan)",
      "Supervision des défilés de mode et présentations aux acheteurs internationaux"
    ],
    "domain": "Design Mode & Stylisme",
    "sector": "Mode",
    "keywords": [
      "styliste",
      "modéliste",
      "haute",
      "couture",
      "prêt",
      "porter",
      "art",
      "design mode & stylisme",
      "mode"
    ]
  },
  {
    "id": "pos-art-ebeniste-d-art-menuisier-agenceur-bois-n-130",
    "title": "Ébéniste d’Art & Menuisier Agenceur Bois Noble",
    "department": "Artisanat d’Art, Mode & Métiers Pratiques",
    "hierarchyTier": 3,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "SketchUp Pro",
      "AutoCAD",
      "Machines Bois"
    ],
    "responsibilities": [
      "Fabrication sur mesure de meubles d’art en essences précieuses (ébène, teck, iroko)",
      "Restauration minutieuse de mobiliers anciens dans le respect des techniques traditionnelles",
      "Agencement intérieur d’espaces prestigieux et pose sur site"
    ],
    "domain": "Ébénisterie & Bois",
    "sector": "Artisanat",
    "keywords": [
      "ébéniste",
      "d’art",
      "menuisier",
      "agenceur",
      "bois",
      "noble",
      "art",
      "ébénisterie & bois",
      "artisanat"
    ]
  },
  {
    "id": "pos-art-couturier-maitre-d-atelier-tailleur-sur--131",
    "title": "Couturier Maître d’Atelier & Tailleur Sur Mesure",
    "department": "Artisanat d’Art, Mode & Métiers Pratiques",
    "hierarchyTier": 2,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "Square POS",
      "Carnet Mesures"
    ],
    "responsibilities": [
      "Prise de mesures précises et essayages personnalisés pour costumes et robes d’apparat",
      "Coupe manuelle des tissus et assemblage aux finitions impeccables à la machine et à la main",
      "Ajustements et retouches pour un tombé de vêtement irréprochable"
    ],
    "domain": "Couture & Retouche",
    "sector": "Artisanat",
    "keywords": [
      "couturier",
      "maître",
      "d’atelier",
      "tailleur",
      "sur",
      "mesure",
      "art",
      "couture & retouche",
      "artisanat"
    ]
  },
  {
    "id": "pos-art-maroquinier-artisan-cuir-d-exception-132",
    "title": "Maroquinier & Artisan Cuir d’Exception",
    "department": "Artisanat d’Art, Mode & Métiers Pratiques",
    "hierarchyTier": 3,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "Illustrator",
      "Outils Cuir"
    ],
    "responsibilities": [
      "Création de sacs à main, ceintures, portefeuilles et mallettes en cuirs sélectionnés",
      "Découpe, parage, couture au point sellier fait main et teinture des tranches",
      "Gravure personnalisée et pose d’accessoires métalliques haut de gamme"
    ],
    "domain": "Maroquinerie de Luxe",
    "sector": "Artisanat",
    "keywords": [
      "maroquinier",
      "artisan",
      "cuir",
      "d’exception",
      "art",
      "maroquinerie de luxe",
      "artisanat"
    ]
  },
  {
    "id": "pos-art-bijoutier-joaillier-sertisseur-de-pierre-133",
    "title": "Bijoutier Joaillier & Sertisseur de Pierres Précieuses",
    "department": "Artisanat d’Art, Mode & Métiers Pratiques",
    "hierarchyTier": 4,
    "requiresHumanEscalation": true,
    "requiredSoftware": [
      "RhinoGold 3D",
      "Balance Précision",
      "Loupe x10"
    ],
    "responsibilities": [
      "Création de pièces de joaillerie uniques en métaux précieux (or, argent, platine)",
      "Sertissage méticuleux de diamants, saphirs, émeraudes et pierres fines",
      "Nettoyage, polissage et réparation de bijoux de famille précieux"
    ],
    "domain": "Joaillerie & Bijoux",
    "sector": "Artisanat",
    "keywords": [
      "bijoutier",
      "joaillier",
      "sertisseur",
      "pierres",
      "précieuses",
      "art",
      "joaillerie & bijoux",
      "artisanat"
    ]
  },
  {
    "id": "pos-art-ceramiste-potier-d-art-contemporain-134",
    "title": "Céramiste & Potier d’Art Contemporain",
    "department": "Artisanat d’Art, Mode & Métiers Pratiques",
    "hierarchyTier": 2,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "Tour de Potier",
      "Four Céramique Pro"
    ],
    "responsibilities": [
      "Tournage, modelage et façonnage d’argiles naturelles pour créer vaisselle et sculptures",
      "Formulation d’émaux uniques et gestion des cuissons à haute température",
      "Exposition en galeries d’art et vente directe aux amateurs d’objets uniques"
    ],
    "domain": "Céramique & Poterie",
    "sector": "Artisanat",
    "keywords": [
      "céramiste",
      "potier",
      "d’art",
      "contemporain",
      "art",
      "céramique & poterie",
      "artisanat"
    ]
  },
  {
    "id": "pos-art-cordonnier-bottier-reparation-specialise-135",
    "title": "Cordonnier Bottier & Réparation Spécialisée",
    "department": "Artisanat d’Art, Mode & Métiers Pratiques",
    "hierarchyTier": 2,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "Banc de Finissage",
      "Machine Coudre Cuir"
    ],
    "responsibilities": [
      "Ress semelage complet, pose de patins de protection et fers encastrés",
      "Teinture, nourrissage et glaçage de souliers haut de gamme",
      "Fabrication de chaussures sur mesure adaptées à la morphologie du pied"
    ],
    "domain": "Cordonnerie",
    "sector": "Artisanat",
    "keywords": [
      "cordonnier",
      "bottier",
      "réparation",
      "spécialisée",
      "art",
      "cordonnerie",
      "artisanat"
    ]
  },
  {
    "id": "pos-art-tapissier-decorateur-renovation-de-meubl-136",
    "title": "Tapissier Décorateur & Rénovation de Meubles Anciens",
    "department": "Artisanat d’Art, Mode & Métiers Pratiques",
    "hierarchyTier": 3,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "SketchUp",
      "Outils Garniture"
    ],
    "responsibilities": [
      "Garnissage traditionnel en crin piqué ou moderne en mousse haute résilience",
      "Pose de tissus d’éditeurs prestigieux, cloutage décoratif et passementerie",
      "Confection de rideaux, tentures murales et têtes de lit sur mesure"
    ],
    "domain": "Tapisserie d’Ameublement",
    "sector": "Artisanat",
    "keywords": [
      "tapissier",
      "décorateur",
      "rénovation",
      "meubles",
      "anciens",
      "art",
      "tapisserie d’ameublement",
      "artisanat"
    ]
  },
  {
    "id": "pos-bnk-analyste-credits-particuliers-micro-fina-137",
    "title": "Analyste Crédits Particuliers & Micro-Finance Solidaire",
    "department": "Banque, Microfinance & Assurances",
    "hierarchyTier": 3,
    "requiresHumanEscalation": true,
    "requiredSoftware": [
      "Finacle",
      "CreditInfo Hub",
      "FeexPay Gateway",
      "Excel Pro"
    ],
    "responsibilities": [
      "Instruction approfondie des demandes de micro-crédits pour entrepreneurs et familles",
      "Évaluation de la solvabilité et capacité de remboursement selon des grilles éprouvées",
      "Suivi de proximité des remboursements et accompagnement budgétaire bienveillant"
    ],
    "domain": "Micro-Finance & Crédits",
    "sector": "Banque",
    "keywords": [
      "analyste",
      "crédits",
      "particuliers",
      "micro",
      "finance",
      "solidaire",
      "bnk",
      "micro-finance & crédits",
      "banque"
    ]
  },
  {
    "id": "pos-bnk-gestionnaire-de-patrimoine-conseiller-en-138",
    "title": "Gestionnaire de Patrimoine & Conseiller en Placements",
    "department": "Banque, Microfinance & Assurances",
    "hierarchyTier": 4,
    "requiresHumanEscalation": true,
    "requiredSoftware": [
      "Harvest O2S",
      "Bloomberg",
      "Excel Pro"
    ],
    "responsibilities": [
      "Audit patrimonial global et recommandation de stratégies d’investissement personnalisées",
      "Sélection d’actifs diversifiés (immobilier, actions, obligations, assurance-vie)",
      "Optimisation de la fiscalité des transmissions et successions familiales"
    ],
    "domain": "Gestion de Patrimoine",
    "sector": "Banque",
    "keywords": [
      "gestionnaire",
      "patrimoine",
      "conseiller",
      "placements",
      "bnk",
      "gestion de patrimoine",
      "banque"
    ]
  },
  {
    "id": "pos-bnk-souscripteur-risques-assurances-iard-pre-139",
    "title": "Souscripteur Risques Assurances IARD & Prévoyance",
    "department": "Banque, Microfinance & Assurances",
    "hierarchyTier": 3,
    "requiresHumanEscalation": true,
    "requiredSoftware": [
      "Guidewire",
      "Actuariat Suite",
      "Excel Pro"
    ],
    "responsibilities": [
      "Analyse des risques présentés par les entreprises et particuliers (incendie, vol, RC)",
      "Calcul des primes d’assurance adaptées et rédaction des conditions particulières",
      "Arbitrage sur l’acceptation des dossiers hors normes avec clauses d’exclusion"
    ],
    "domain": "Souscription Assurance",
    "sector": "Assurance",
    "keywords": [
      "souscripteur",
      "risques",
      "assurances",
      "iard",
      "prévoyance",
      "bnk",
      "souscription assurance",
      "assurance"
    ]
  },
  {
    "id": "pos-bnk-conseiller-bancaire-professionnels-pme-140",
    "title": "Conseiller Bancaire Professionnels & PME",
    "department": "Banque, Microfinance & Assurances",
    "hierarchyTier": 3,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "Temenos T24",
      "CRM Bancaire",
      "DocuSign"
    ],
    "responsibilities": [
      "Gestion d’un portefeuille d’entreprises locales, artisans et professions libérales",
      "Accompagnement dans le financement de leurs investissements d’équipement et de fonds",
      "Mise à disposition de terminaux de paiement électronique (TPE) et services de flux"
    ],
    "domain": "Banque Professionnelle",
    "sector": "Banque",
    "keywords": [
      "conseiller",
      "bancaire",
      "professionnels",
      "pme",
      "bnk",
      "banque professionnelle",
      "banque"
    ]
  },
  {
    "id": "pos-bnk-responsable-conformite-lcb-ft-blanchimen-141",
    "title": "Responsable Conformité LCB-FT & Blanchiment d’Argent",
    "department": "Banque, Microfinance & Assurances",
    "hierarchyTier": 4,
    "requiresHumanEscalation": true,
    "requiredSoftware": [
      "World-Check",
      "Fircosoft",
      "Trident AML"
    ],
    "responsibilities": [
      "Vérification systématique de l’identité des clients (KYC) et origine des fonds",
      "Détection des opérations suspectes et déclaration auprès des cellules de renseignement financier",
      "Mise à jour des procédures internes selon les recommandations du GAFI / CENTIF"
    ],
    "domain": "Conformité Bancaire",
    "sector": "Banque",
    "keywords": [
      "responsable",
      "conformité",
      "lcb",
      "blanchiment",
      "d’argent",
      "bnk",
      "conformité bancaire",
      "banque"
    ]
  },
  {
    "id": "pos-bnk-trader-operateur-de-marche-devises-matie-142",
    "title": "Trader & Opérateur de Marché Devises / Matières",
    "department": "Banque, Microfinance & Assurances",
    "hierarchyTier": 4,
    "requiresHumanEscalation": true,
    "requiredSoftware": [
      "Refinitiv Eikon",
      "Bloomberg Terminal",
      "MetaTrader"
    ],
    "responsibilities": [
      "Exécution d’ordres sur le marché des changes (Forex) et matières premières",
      "Mise en place de couvertures contre les variations brutales des cours",
      "Analyse technique et fondamentale des tendances macroéconomiques mondiales"
    ],
    "domain": "Marchés Financiers",
    "sector": "Banque",
    "keywords": [
      "trader",
      "opérateur",
      "marché",
      "devises",
      "matières",
      "bnk",
      "marchés financiers",
      "banque"
    ]
  },
  {
    "id": "pos-bnk-gestionnaire-des-sinistres-expertise-ass-143",
    "title": "Gestionnaire des Sinistres & Expertise Assurance",
    "department": "Banque, Microfinance & Assurances",
    "hierarchyTier": 2,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "Guidewire ClaimCenter",
      "Excel Pro"
    ],
    "responsibilities": [
      "Enregistrement des déclarations de sinistres et vérification des garanties souscrites",
      "Mandatement d’experts indépendants pour évaluer l’étendue des dommages subis",
      "Calcul et versement rapide des indemnités d’assurance dues aux assurés"
    ],
    "domain": "Gestion Sinistres",
    "sector": "Assurance",
    "keywords": [
      "gestionnaire",
      "des",
      "sinistres",
      "expertise",
      "assurance",
      "bnk",
      "gestion sinistres"
    ]
  },
  {
    "id": "pos-bnk-developpeur-de-solutions-mobile-money-pa-144",
    "title": "Développeur de Solutions Mobile Money & Paiements Décentralisés",
    "department": "Banque, Microfinance & Assurances",
    "hierarchyTier": 3,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "FeexPay API",
      "Stripe",
      "MTN MoMo API",
      "Orange Money Webhook"
    ],
    "responsibilities": [
      "Intégration d’APIs de paiement par téléphone mobile pour l’Afrique et l’international",
      "Sécurisation des flux de transactions par authentification forte et jetons chiffrés",
      "Surveillance en temps réel des taux de succès des transactions et rapprochements"
    ],
    "domain": "Fintech & Paiement Mobile",
    "sector": "Banque",
    "keywords": [
      "développeur",
      "solutions",
      "mobile",
      "money",
      "paiements",
      "décentralisés",
      "bnk",
      "fintech & paiement mobile",
      "banque"
    ]
  },
  {
    "id": "pos-nrg-ingenieur-dimensionnement-solaire-parcs--145",
    "title": "Ingénieur Dimensionnement Solaire & Parcs Photovoltaïques",
    "department": "Énergie, Environnement & Développement Durable",
    "hierarchyTier": 4,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "PVsyst",
      "AutoCAD",
      "HOMER Energy Pro"
    ],
    "responsibilities": [
      "Étude d’ensoleillement et dimensionnement précis de centrales solaires toiture ou sol",
      "Sélection des onduleurs, panneaux monocristallins et systèmes de stockage par batteries",
      "Calcul du coût actualisé de l’énergie (LCOE) et modélisation de rentabilité financière"
    ],
    "domain": "Énergie Solaire",
    "sector": "Énergie",
    "keywords": [
      "ingénieur",
      "dimensionnement",
      "solaire",
      "parcs",
      "photovoltaïques",
      "nrg",
      "énergie solaire",
      "énergie"
    ]
  },
  {
    "id": "pos-nrg-auditeur-energetique-certifie-bilan-carb-146",
    "title": "Auditeur Énergétique Certifié & Bilan Carbone Entreprise",
    "department": "Énergie, Environnement & Développement Durable",
    "hierarchyTier": 3,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "Bilan Carbone ADEME",
      "Excel Pro Énergie",
      "Caméra Thermique FLIR"
    ],
    "responsibilities": [
      "Réalisation de diagnostics complets des consommations thermiques et électriques de bâtiments",
      "Mesure des émissions directes et indirectes de gaz à effet de serre (Scopes 1, 2, 3)",
      "Préconisation d’actions concrètes à retour sur investissement rapide pour réduire l’empreinte"
    ],
    "domain": "Audit Énergétique",
    "sector": "Environnement",
    "keywords": [
      "auditeur",
      "énergétique",
      "certifié",
      "bilan",
      "carbone",
      "entreprise",
      "nrg",
      "audit énergétique",
      "environnement"
    ]
  },
  {
    "id": "pos-nrg-responsable-gestion-des-dechets-economie-147",
    "title": "Responsable Gestion des Déchets & Économie Circulaire",
    "department": "Énergie, Environnement & Développement Durable",
    "hierarchyTier": 3,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "Logiciel Traçabilité Déchets",
      "Excel Pro"
    ],
    "responsibilities": [
      "Organisation des filières de tri, collecte sélective et valorisation matière des déchets",
      "Veille sur le respect de la réglementation environnementale et traçabilité des bordereaux",
      "Développement de partenariats pour transformer les co-produits en nouvelles ressources"
    ],
    "domain": "Recyclage & Déchets",
    "sector": "Environnement",
    "keywords": [
      "responsable",
      "gestion",
      "des",
      "déchets",
      "économie",
      "circulaire",
      "nrg",
      "recyclage & déchets",
      "environnement"
    ]
  },
  {
    "id": "pos-nrg-ingenieur-reseaux-electriques-intelligen-148",
    "title": "Ingénieur Réseaux Électriques Intelligents (Smart Grids)",
    "department": "Énergie, Environnement & Développement Durable",
    "hierarchyTier": 4,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "ETAP",
      "SCADA Énergie",
      "MATLAB"
    ],
    "responsibilities": [
      "Modélisation de l’intégration des énergies renouvelables intermittentes sur le réseau",
      "Gestion de l’équilibrage charge/production en temps réel avec algorithmes prédictifs",
      "Sécurisation des postes de transformation haute et moyenne tension"
    ],
    "domain": "Réseaux Électriques",
    "sector": "Énergie",
    "keywords": [
      "ingénieur",
      "réseaux",
      "électriques",
      "intelligents",
      "smart",
      "grids",
      "nrg",
      "réseaux électriques",
      "énergie"
    ]
  },
  {
    "id": "pos-nrg-chef-de-projet-eolien-energies-renouvela-149",
    "title": "Chef de Projet Éolien & Énergies Renouvelables",
    "department": "Énergie, Environnement & Développement Durable",
    "hierarchyTier": 4,
    "requiresHumanEscalation": true,
    "requiredSoftware": [
      "WindPRO",
      "QGIS",
      "MS Project"
    ],
    "responsibilities": [
      "Prospection de sites favorables avec mesure des régimes de vents sur mât anémométrique",
      "Conduite des études d’impact environnemental et concertation avec les riverains",
      "Supervision du montage des éoliennes et raccordement au réseau de transport électrique"
    ],
    "domain": "Énergie Éolienne",
    "sector": "Énergie",
    "keywords": [
      "chef",
      "projet",
      "éolien",
      "énergies",
      "renouvelables",
      "nrg",
      "énergie éolienne",
      "énergie"
    ]
  },
  {
    "id": "pos-nrg-hydrogeologue-gestion-des-ressources-en--150",
    "title": "Hydrogéologue & Gestion des Ressources en Eau",
    "department": "Énergie, Environnement & Développement Durable",
    "hierarchyTier": 3,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "MODFLOW",
      "QGIS",
      "Sondes Piézométriques"
    ],
    "responsibilities": [
      "Cartographie des nappes phréatiques et évaluation de la qualité physico-chimique de l’eau",
      "Supervision de la réalisation de forages d’adduction d’eau potable en milieu rural",
      "Mise en place de périmètres de protection des captages contre les pollutions"
    ],
    "domain": "Ressources en Eau",
    "sector": "Environnement",
    "keywords": [
      "hydrogéologue",
      "gestion",
      "des",
      "ressources",
      "eau",
      "nrg",
      "ressources en eau",
      "environnement"
    ]
  },
  {
    "id": "pos-nrg-specialiste-reglementation-environnement-151",
    "title": "Spécialiste Réglementation Environnementale & ISO 14001",
    "department": "Énergie, Environnement & Développement Durable",
    "hierarchyTier": 3,
    "requiresHumanEscalation": true,
    "requiredSoftware": [
      "Enablon",
      "Notion Workspace",
      "Excel Pro"
    ],
    "responsibilities": [
      "Veille juridique sur les textes applicables aux installations classées (ICPE)",
      "Préparation et animation des audits de renouvellement de la certification ISO 14001",
      "Sensibilisation des collaborateurs aux gestes éco-responsables et économies de ressources"
    ],
    "domain": "Conformité Environnement",
    "sector": "Environnement",
    "keywords": [
      "spécialiste",
      "réglementation",
      "environnementale",
      "iso",
      "14001",
      "nrg",
      "conformité environnement",
      "environnement"
    ]
  },
  {
    "id": "pos-nrg-technicien-maintenance-groupes-electroge-152",
    "title": "Technicien Maintenance Groupes Électrogènes & Onduleurs",
    "department": "Énergie, Environnement & Développement Durable",
    "hierarchyTier": 2,
    "requiresHumanEscalation": true,
    "requiredSoftware": [
      "Outils Diagnostic Moteur",
      "Multimètre Pro"
    ],
    "responsibilities": [
      "Contrôle périodique des niveaux d’huile, filtres et batteries des générateurs de secours",
      "Essais de démarrage automatique sous charge simulée pour parer aux coupures de courant",
      "Dépannage d’urgence des onduleurs protégeant les centres de données critiques"
    ],
    "domain": "Secours Électrique",
    "sector": "Énergie",
    "keywords": [
      "technicien",
      "maintenance",
      "groupes",
      "électrogènes",
      "onduleurs",
      "nrg",
      "secours électrique",
      "énergie"
    ]
  },
  {
    "id": "pos-sec-analyste-soc-detection-d-intrusions-en-t-153",
    "title": "Analyste SOC & Détection d’Intrusions en Temps Réel",
    "department": "Sécurité, Cyberdéfense & Audit",
    "hierarchyTier": 3,
    "requiresHumanEscalation": true,
    "requiredSoftware": [
      "Wazuh SIEM",
      "Wireshark",
      "Splunk",
      "Genuis Vault Monitor"
    ],
    "responsibilities": [
      "Surveillance continue des alertes de sécurité 24/7 sur tous les serveurs et endpoints",
      "Investigation approfondie des comportements anormaux et tentatives d’élévation de privilèges",
      "Déclenchement immédiat des protocoles de confinement lors d’une attaque suspectée"
    ],
    "domain": "Surveillance SOC",
    "sector": "Sécurité",
    "keywords": [
      "analyste",
      "soc",
      "détection",
      "d’intrusions",
      "temps",
      "réel",
      "sec",
      "surveillance soc",
      "sécurité"
    ]
  },
  {
    "id": "pos-sec-consultant-audit-de-vulnerabilites-pente-154",
    "title": "Consultant Audit de Vulnérabilités & Pentest Systèmes",
    "department": "Sécurité, Cyberdéfense & Audit",
    "hierarchyTier": 4,
    "requiresHumanEscalation": true,
    "requiredSoftware": [
      "Burp Suite Professional",
      "Metasploit",
      "Nmap",
      "Kali Linux"
    ],
    "responsibilities": [
      "Simulation d’attaques informatiques réelles (black box / white box) sur les applications web et APIs",
      "Identification des failles de sécurité avant qu’elles ne soient exploitées par des cybercriminels",
      "Rédaction de rapports de remédiation détaillés avec preuves de concept (PoC)"
    ],
    "domain": "Test d’Intrusion",
    "sector": "Sécurité",
    "keywords": [
      "consultant",
      "audit",
      "vulnérabilités",
      "pentest",
      "systèmes",
      "sec",
      "test d’intrusion",
      "sécurité"
    ]
  },
  {
    "id": "pos-sec-responsable-de-la-securite-des-si-rssi-c-155",
    "title": "Responsable de la Sécurité des SI (RSSI / CISO)",
    "department": "Sécurité, Cyberdéfense & Audit",
    "hierarchyTier": 5,
    "requiresHumanEscalation": true,
    "requiredSoftware": [
      "EBIOS RM Suite",
      "Genuis Vault Monitor",
      "PowerBI"
    ],
    "responsibilities": [
      "Définition de la Politique de Sécurité des Systèmes d’Information (PSSI) du groupe",
      "Sensibilisation continue des dirigeants et salariés aux risques de phishing et ingénierie sociale",
      "Pilotage de la réponse aux incidents de sécurité majeurs et communication de crise"
    ],
    "domain": "Direction Cybersécurité",
    "sector": "Sécurité",
    "keywords": [
      "responsable",
      "sécurité",
      "des",
      "rssi",
      "ciso",
      "sec",
      "direction cybersécurité"
    ]
  },
  {
    "id": "pos-sec-administrateur-iam-gestion-des-acces-pri-156",
    "title": "Administrateur IAM & Gestion des Accès Privilégiés",
    "department": "Sécurité, Cyberdéfense & Audit",
    "hierarchyTier": 3,
    "requiresHumanEscalation": true,
    "requiredSoftware": [
      "Okta",
      "CyberArk PAM",
      "Supabase Auth Security"
    ],
    "responsibilities": [
      "Application stricte du principe du moindre privilège sur tous les comptes d’accès",
      "Configuration de l’authentification multifacteur (MFA / 2FA) obligatoire et clés FIDO2",
      "Révocation immédiate des habilitations lors du départ d’un collaborateur"
    ],
    "domain": "Gestion des Identités",
    "sector": "Sécurité",
    "keywords": [
      "administrateur",
      "iam",
      "gestion",
      "des",
      "accès",
      "privilégiés",
      "sec",
      "gestion des identités",
      "sécurité"
    ]
  },
  {
    "id": "pos-sec-auditeur-conformite-iso-27001-securite-c-157",
    "title": "Auditeur Conformité ISO 27001 & Sécurité Cloud",
    "department": "Sécurité, Cyberdéfense & Audit",
    "hierarchyTier": 4,
    "requiresHumanEscalation": true,
    "requiredSoftware": [
      "Vanta",
      "AuditBoard",
      "Excel Pro"
    ],
    "responsibilities": [
      "Évaluation régulière de l’alignement des processus sur le standard international ISO/IEC 27001",
      "Contrôle des configurations sécurisées des compartiments cloud (AWS, Cloudflare, Supabase)",
      "Vérification des clauses de sécurité informatique dans les contrats avec les sous-traitants"
    ],
    "domain": "Audit Conformité",
    "sector": "Sécurité",
    "keywords": [
      "auditeur",
      "conformité",
      "iso",
      "27001",
      "sécurité",
      "cloud",
      "sec",
      "audit conformité"
    ]
  },
  {
    "id": "pos-sec-enqueteur-forensique-analyse-post-incide-158",
    "title": "Enquêteur Forensique & Analyse Post-Incident",
    "department": "Sécurité, Cyberdéfense & Audit",
    "hierarchyTier": 4,
    "requiresHumanEscalation": true,
    "requiredSoftware": [
      "Autopsy",
      "Volatility Memory Analyzer",
      "FTK Imager"
    ],
    "responsibilities": [
      "Préservation de la chaîne de traçabilité des preuves numériques selon les standards judiciaires",
      "Analyse de la mémoire vive et des disques durs pour comprendre le mode opératoire de l’attaquant",
      "Rédaction du rapport d’expertise technique pour les dépôts de plainte et assurances"
    ],
    "domain": "Forensique Numérique",
    "sector": "Sécurité",
    "keywords": [
      "enquêteur",
      "forensique",
      "analyse",
      "post",
      "incident",
      "sec",
      "forensique numérique",
      "sécurité"
    ]
  },
  {
    "id": "pos-sec-ingenieur-cryptographie-protection-des-c-159",
    "title": "Ingénieur Cryptographie & Protection des Clés",
    "department": "Sécurité, Cyberdéfense & Audit",
    "hierarchyTier": 4,
    "requiresHumanEscalation": true,
    "requiredSoftware": [
      "OpenSSL",
      "HashiCorp Vault",
      "Genuis Vault"
    ],
    "responsibilities": [
      "Mise en œuvre d’algorithmes de chiffrement robustes pour les données au repos et en transit",
      "Gestion du cycle de vie des clés de chiffrement (génération, rotation périodique, révocation)",
      "Veille sur les avancées de la cryptographie post-quantique"
    ],
    "domain": "Cryptographie",
    "sector": "Sécurité",
    "keywords": [
      "ingénieur",
      "cryptographie",
      "protection",
      "des",
      "clés",
      "sec",
      "sécurité"
    ]
  },
  {
    "id": "pos-sec-superviseur-gardiennage-securite-physiqu-160",
    "title": "Superviseur Gardiennage & Sécurité Physique de Sites",
    "department": "Sécurité, Cyberdéfense & Audit",
    "hierarchyTier": 2,
    "requiresHumanEscalation": true,
    "requiredSoftware": [
      "Milestone XProtect CCTV",
      "Contrôle d’Accès Badge"
    ],
    "responsibilities": [
      "Surveillance par caméras des accès aux bâtiments, locaux serveurs et coffres-forts",
      "Gestion des badges d’accès et contrôle d’identité des visiteurs extérieurs",
      "Coordination des rondes de sécurité nocturnes et tests réguliers des alarmes anti-intrusion"
    ],
    "domain": "Sécurité Physique",
    "sector": "Sécurité",
    "keywords": [
      "superviseur",
      "gardiennage",
      "sécurité",
      "physique",
      "sites",
      "sec",
      "sécurité physique"
    ]
  },
  {
    "id": "pos-rp-attache-de-presse-relations-medias-inter-161",
    "title": "Attaché de Presse & Relations Médias Internationales",
    "department": "Relations Publiques, Presse & Communication",
    "hierarchyTier": 3,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "Cision",
      "Notion Press Room",
      "LinkedIn Pro"
    ],
    "responsibilities": [
      "Rédaction et diffusion de communiqués de presse auprès des rédactions nationales et internationales",
      "Organisation de conférences de presse et d’interviews exclusives pour les porte-parole",
      "Analyse des retombées presse et calcul de la valeur publicitaire équivalente"
    ],
    "domain": "Relations Presse",
    "sector": "Communication",
    "keywords": [
      "attaché",
      "presse",
      "relations",
      "médias",
      "internationales",
      "rp",
      "relations presse",
      "communication"
    ]
  },
  {
    "id": "pos-rp-responsable-communication-de-crise-e-rep-162",
    "title": "Responsable Communication de Crise & E-Réputation",
    "department": "Relations Publiques, Presse & Communication",
    "hierarchyTier": 4,
    "requiresHumanEscalation": true,
    "requiredSoftware": [
      "Brandwatch",
      "Twitter/X Monitor",
      "Notion"
    ],
    "responsibilities": [
      "Détection précoce des signaux faibles de polémique sur les réseaux sociaux et forums",
      "Élaboration immédiate d’éléments de langage factuels et apaisants validés par la direction",
      "Coordination de la riposte médiatique pour préserver l’intégrité et la confiance de la marque"
    ],
    "domain": "Communication de Crise",
    "sector": "Communication",
    "keywords": [
      "responsable",
      "communication",
      "crise",
      "réputation",
      "rp",
      "communication de crise"
    ]
  },
  {
    "id": "pos-rp-redacteur-de-discours-elements-de-langag-163",
    "title": "Rédacteur de Discours & Éléments de Langage Dirigeants",
    "department": "Relations Publiques, Presse & Communication",
    "hierarchyTier": 3,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "Word / Docs",
      "Antidote Pro",
      "Notion"
    ],
    "responsibilities": [
      "Rédaction de discours impactants pour les interventions en colloques, assemblées et médias",
      "Adaptation du ton et du style à la personnalité du dirigeant et à la sensibilité de l’auditoire",
      "Création de fiches mémo concises avec arguments clés et répliques aux objections"
    ],
    "domain": "Speechwriting",
    "sector": "Communication",
    "keywords": [
      "rédacteur",
      "discours",
      "éléments",
      "langage",
      "dirigeants",
      "rp",
      "speechwriting",
      "communication"
    ]
  },
  {
    "id": "pos-rp-charge-de-communication-interne-climat-d-164",
    "title": "Chargé de Communication Interne & Climat d’Entreprise",
    "department": "Relations Publiques, Presse & Communication",
    "hierarchyTier": 2,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "Slack Enterprise",
      "Canva Pro",
      "Intranet Suite"
    ],
    "responsibilities": [
      "Animation de la newsletter interne mensuelle et diffusion des actualités du groupe",
      "Organisation des réunions générales d’information (Town Halls) en présentiel et visio",
      "Valorisation des réussites d’équipes et initiatives de collaborateurs"
    ],
    "domain": "Communication Interne",
    "sector": "Communication",
    "keywords": [
      "chargé",
      "communication",
      "interne",
      "climat",
      "d’entreprise",
      "rp",
      "communication interne"
    ]
  },
  {
    "id": "pos-rp-coordinateur-d-evenements-institutionnel-165",
    "title": "Coordinateur d’Événements Institutionnels & Salons",
    "department": "Relations Publiques, Presse & Communication",
    "hierarchyTier": 3,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "Eventbrite Pro",
      "Excel Pro Logistique",
      "Canva"
    ],
    "responsibilities": [
      "Organisation clé en main de la présence du groupe sur les grands salons professionnels",
      "Conception et aménagement du stand, logistique des matériels et accueil des invités",
      "Gestion du budget événementiel et debriefing des contacts qualifiés recueillis"
    ],
    "domain": "Événementiel Corporate",
    "sector": "Communication",
    "keywords": [
      "coordinateur",
      "d’événements",
      "institutionnels",
      "salons",
      "rp",
      "événementiel corporate",
      "communication"
    ]
  },
  {
    "id": "pos-rp-mediateur-institutionnel-porte-parole-of-166",
    "title": "Médiateur Institutionnel & Porte-Parole Officiel",
    "department": "Relations Publiques, Presse & Communication",
    "hierarchyTier": 4,
    "requiresHumanEscalation": true,
    "requiredSoftware": [
      "Media Training Kit",
      "Notion"
    ],
    "responsibilities": [
      "Prise de parole officielle autorisée auprès des télévisions, radios et journalistes d’investigation",
      "Maintien d’un dialogue constructif avec les associations de consommateurs et ONG",
      "Pédagogie bienveillante sur les missions et engagements sociétaux du groupe Genuis Box"
    ],
    "domain": "Porte-Parole",
    "sector": "Communication",
    "keywords": [
      "médiateur",
      "institutionnel",
      "porte",
      "parole",
      "officiel",
      "rp",
      "porte-parole",
      "communication"
    ]
  },
  {
    "id": "pos-rp-specialiste-brand-journalism-magazines-d-167",
    "title": "Spécialiste Brand Journalism & Magazines d’Entreprise",
    "department": "Relations Publiques, Presse & Communication",
    "hierarchyTier": 3,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "InDesign",
      "Medium Pro",
      "WordPress VIP"
    ],
    "responsibilities": [
      "Réalisation d’enquêtes de fond, reportages photographiques et portraits de collaborateurs",
      "Édition de revues périodiques imprimées et numériques valorisant l’expertise métier",
      "Récit inspirant des réalisations de Geniis dans le monde"
    ],
    "domain": "Journalisme de Marque",
    "sector": "Communication",
    "keywords": [
      "spécialiste",
      "brand",
      "journalism",
      "magazines",
      "d’entreprise",
      "rp",
      "journalisme de marque",
      "communication"
    ]
  },
  {
    "id": "pos-rp-responsable-partenariats-strategiques-me-168",
    "title": "Responsable Partenariats Stratégiques & Mécénat",
    "department": "Relations Publiques, Presse & Communication",
    "hierarchyTier": 4,
    "requiresHumanEscalation": true,
    "requiredSoftware": [
      "Salesforce",
      "Notion Workspace"
    ],
    "responsibilities": [
      "Sélection de projets d’intérêt général méritant le soutien financier ou technologique du groupe",
      "Négociation des conventions de mécénat avec les fondations culturelles et éducatives",
      "Valorisation de l’engagement solidaire auprès des parties prenantes"
    ],
    "domain": "Mécénat & Sponsoring",
    "sector": "Communication",
    "keywords": [
      "responsable",
      "partenariats",
      "stratégiques",
      "mécénat",
      "rp",
      "mécénat & sponsoring",
      "communication"
    ]
  },
  {
    "id": "pos-pub-redacteur-territorial-passation-des-marc-169",
    "title": "Rédacteur Territorial & Passation des Marchés Publics",
    "department": "Services Publics & Administration Territoriale",
    "hierarchyTier": 3,
    "requiresHumanEscalation": true,
    "requiredSoftware": [
      "Chorus Pro",
      "PLACE Marchés Publics",
      "Word / Excel"
    ],
    "responsibilities": [
      "Rédaction rigoureuse des cahiers des clauses administratives particulières (CCAP)",
      "Instruction des candidatures et offres selon les critères du code de la commande publique",
      "Organisation des commissions d’appel d’offres et notification officielle aux lauréats"
    ],
    "domain": "Marchés Publics",
    "sector": "Administration",
    "keywords": [
      "rédacteur",
      "territorial",
      "passation",
      "des",
      "marchés",
      "publics",
      "pub",
      "marchés publics",
      "administration"
    ]
  },
  {
    "id": "pos-pub-agent-d-etat-civil-titres-securises-cito-170",
    "title": "Agent d’État Civil & Titres Sécurisés Citoyens",
    "department": "Services Publics & Administration Territoriale",
    "hierarchyTier": 2,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "Actuel État Civil",
      "FranceConnect Pro",
      "Registre"
    ],
    "responsibilities": [
      "Enregistrement des déclarations de naissance, mariage, décès et reconnaissances",
      "Délivrance sécurisée des extraits d’actes d’état civil et livrets de famille",
      "Instruction des demandes de cartes nationales d’identité et passeports biométriques"
    ],
    "domain": "État Civil",
    "sector": "Administration",
    "keywords": [
      "agent",
      "d’état",
      "civil",
      "titres",
      "sécurisés",
      "citoyens",
      "pub",
      "état civil",
      "administration"
    ]
  },
  {
    "id": "pos-pub-urbaniste-territorial-instruction-des-pe-171",
    "title": "Urbaniste Territorial & Instruction des Permis de Construire",
    "department": "Services Publics & Administration Territoriale",
    "hierarchyTier": 3,
    "requiresHumanEscalation": true,
    "requiredSoftware": [
      "QGIS",
      "Cartads",
      "AutoCAD"
    ],
    "responsibilities": [
      "Instruction des demandes de permis de construire au regard du plan local d’urbanisme (PLU)",
      "Vérification de la conformité aux servitudes d’utilité publique et préservation du patrimoine",
      "Conseil aux pétitionnaires sur la faisabilité réglementaire de leurs projets immobiliers"
    ],
    "domain": "Urbanisme & Aménagement",
    "sector": "Administration",
    "keywords": [
      "urbaniste",
      "territorial",
      "instruction",
      "des",
      "permis",
      "construire",
      "pub",
      "urbanisme & aménagement",
      "administration"
    ]
  },
  {
    "id": "pos-pub-responsable-action-sociale-solidarites-d-172",
    "title": "Responsable Action Sociale & Solidarités de Proximité",
    "department": "Services Publics & Administration Territoriale",
    "hierarchyTier": 3,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "Logiciel CCAS",
      "Dossiers Usagers"
    ],
    "responsibilities": [
      "Accueil et évaluation de la situation des administrés en situation de précarité",
      "Attribution des aides sociales facultatives d’urgence (alimentaire, énergie, logement)",
      "Coordination avec les assistantes sociales de secteur et associations caritatives"
    ],
    "domain": "Action Sociale",
    "sector": "Administration",
    "keywords": [
      "responsable",
      "action",
      "sociale",
      "solidarités",
      "proximité",
      "pub",
      "action sociale",
      "administration"
    ]
  },
  {
    "id": "pos-pub-charge-de-gestion-du-domaine-public-voir-173",
    "title": "Chargé de Gestion du Domaine Public & Voirie",
    "department": "Services Publics & Administration Territoriale",
    "hierarchyTier": 2,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "Logiciel Voirie",
      "Excel Pro"
    ],
    "responsibilities": [
      "Instruction des demandes d’autorisation d’occupation temporaire du domaine public (terrasses, bennes)",
      "Coordination des travaux d’entretien de la voirie communale et éclairage public",
      "Constat des dégradations et suivi de la remise en état conforme par les entreprises"
    ],
    "domain": "Gestion du Domaine Public",
    "sector": "Administration",
    "keywords": [
      "chargé",
      "gestion",
      "domaine",
      "public",
      "voirie",
      "pub",
      "gestion du domaine public",
      "administration"
    ]
  },
  {
    "id": "pos-pub-agent-de-collecte-traitement-des-formali-174",
    "title": "Agent de Collecte & Traitement des Formalités Administratives",
    "department": "Services Publics & Administration Territoriale",
    "hierarchyTier": 1,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "Portail Citoyen",
      "Genuis Helpdesk"
    ],
    "responsibilities": [
      "Information claire des usagers sur les pièces justificatives nécessaires à leurs démarches",
      "Numérisation et vérification de la complétude des dossiers avant instruction",
      "Remise des documents administratifs certifiés conformes"
    ],
    "domain": "Formalités Administratives",
    "sector": "Administration",
    "keywords": [
      "agent",
      "collecte",
      "traitement",
      "des",
      "formalités",
      "administratives",
      "pub",
      "formalités administratives",
      "administration"
    ]
  },
  {
    "id": "pos-pub-inspecteur-hygiene-securite-salubrite-pu-175",
    "title": "Inspecteur Hygiène, Sécurité & Salubrité Publique",
    "department": "Services Publics & Administration Territoriale",
    "hierarchyTier": 3,
    "requiresHumanEscalation": true,
    "requiredSoftware": [
      "Fiches Contrôle Terrain",
      "Tablette"
    ],
    "responsibilities": [
      "Contrôle inopiné de l’hygiène des commerces de bouche et marchés publics",
      "Constat des logements insalubres ou dangereux et mise en demeure des propriétaires",
      "Instruction des plaintes de voisinage relatives aux nuisances sonores et dépôts sauvages"
    ],
    "domain": "Salubrité Publique",
    "sector": "Administration",
    "keywords": [
      "inspecteur",
      "hygiène",
      "sécurité",
      "salubrité",
      "publique",
      "pub",
      "salubrité publique",
      "administration"
    ]
  },
  {
    "id": "pos-pub-coordinateur-des-politiques-de-jeunesse--176",
    "title": "Coordinateur des Politiques de Jeunesse & Sports Municipales",
    "department": "Services Publics & Administration Territoriale",
    "hierarchyTier": 2,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "Planning Équipements",
      "Notion"
    ],
    "responsibilities": [
      "Gestion du planning d’occupation des gymnases, stades et piscines municipales",
      "Organisation des centres de loisirs sans hébergement et séjours de vacances pour les jeunes",
      "Accompagnement des clubs sportifs associatifs dans leurs demandes de subventions"
    ],
    "domain": "Jeunesse & Sports",
    "sector": "Administration",
    "keywords": [
      "coordinateur",
      "des",
      "politiques",
      "jeunesse",
      "sports",
      "municipales",
      "pub",
      "jeunesse & sports",
      "administration"
    ]
  },
  {
    "id": "pos-trp-agent-de-transit-maritime-consignation-d-177",
    "title": "Agent de Transit Maritime & Consignation de Navires",
    "department": "Transport, Aéronautique & Maritime",
    "hierarchyTier": 3,
    "requiresHumanEscalation": true,
    "requiredSoftware": [
      "Navis N4",
      "Sydonia World",
      "CargoWise"
    ],
    "responsibilities": [
      "Coordination de l’escale des porte-conteneurs et vraquiers au port de commerce",
      "Supervision des opérations de manutention portuaire (chargement, déchargement des boîtes)",
      "Délivrance des bons à délivrer (BAD) après règlement des frais de surestaries"
    ],
    "domain": "Transit Maritime",
    "sector": "Transport",
    "keywords": [
      "agent",
      "transit",
      "maritime",
      "consignation",
      "navires",
      "trp",
      "transit maritime",
      "transport"
    ]
  },
  {
    "id": "pos-trp-dispatcher-operations-vols-plans-de-navi-178",
    "title": "Dispatcher Opérations Vols & Plans de Navigation Aérienne",
    "department": "Transport, Aéronautique & Maritime",
    "hierarchyTier": 4,
    "requiresHumanEscalation": true,
    "requiredSoftware": [
      "FlightAware Pro",
      "Jeppesen FliteDeck",
      "Notams Viewer"
    ],
    "responsibilities": [
      "Calcul des plans de vol optimaux tenant compte des vents en altitude et zones de turbulences",
      "Vérification du devis de masse et centrage ainsi que de la réserve légale de carburant",
      "Transmission des dossiers de vol complets aux commandants de bord avant décollage"
    ],
    "domain": "Navigation Aérienne",
    "sector": "Transport",
    "keywords": [
      "dispatcher",
      "opérations",
      "vols",
      "plans",
      "navigation",
      "aérienne",
      "trp",
      "navigation aérienne",
      "transport"
    ]
  },
  {
    "id": "pos-trp-responsable-d-exploitation-flotte-poids--179",
    "title": "Responsable d’Exploitation Flotte Poids Lourds",
    "department": "Transport, Aéronautique & Maritime",
    "hierarchyTier": 3,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "TomTom Telematics",
      "Transics",
      "Excel Pro Flotte"
    ],
    "responsibilities": [
      "Affectation quotidienne des conducteurs routiers dans le respect des temps de repos légaux",
      "Suivi par géolocalisation de la bonne progression des livraisons de marchandises",
      "Planification des révisions mécaniques et contrôles techniques obligatoires des camions"
    ],
    "domain": "Transport Routier",
    "sector": "Transport",
    "keywords": [
      "responsable",
      "d’exploitation",
      "flotte",
      "poids",
      "lourds",
      "trp",
      "transport routier",
      "transport"
    ]
  },
  {
    "id": "pos-trp-courtier-d-affretement-nolisement-intern-180",
    "title": "Courtier d’Affrètement & Nolisement International",
    "department": "Transport, Aéronautique & Maritime",
    "hierarchyTier": 4,
    "requiresHumanEscalation": true,
    "requiredSoftware": [
      "Clarksons Shipping Portal",
      "Baltic Exchange Data"
    ],
    "responsibilities": [
      "Mise en relation d’armateurs disposant de navires avec des chargeurs ayant des cargaisons",
      "Négociation des chartes-parties (charte au voyage ou à temps) et taux de fret",
      "Règlement des litiges relatifs aux surestaries ou temps de planche dépassés"
    ],
    "domain": "Affrètement International",
    "sector": "Transport",
    "keywords": [
      "courtier",
      "d’affrètement",
      "nolisement",
      "international",
      "trp",
      "affrètement international",
      "transport"
    ]
  },
  {
    "id": "pos-trp-agent-d-escale-gestion-des-flux-passager-181",
    "title": "Agent d’Escale & Gestion des Flux Passagers Aéroport",
    "department": "Transport, Aéronautique & Maritime",
    "hierarchyTier": 1,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "Amadeus Altea DCS",
      "Scanner Embarquement"
    ],
    "responsibilities": [
      "Enregistrement des passagers et pesée minutieuse des bagages de soute",
      "Contrôle des billets et documents d’identité lors de l’embarquement en porte",
      "Prise en charge personnalisée des passagers à mobilité réduite et mineurs non accompagnés"
    ],
    "domain": "Escale Aéroportuaire",
    "sector": "Transport",
    "keywords": [
      "agent",
      "d’escale",
      "gestion",
      "des",
      "flux",
      "passagers",
      "aéroport",
      "trp",
      "escale aéroportuaire",
      "transport"
    ]
  },
  {
    "id": "pos-trp-logisticien-ferroviaire-gestion-des-sill-182",
    "title": "Logisticien Ferroviaire & Gestion des Sillons",
    "department": "Transport, Aéronautique & Maritime",
    "hierarchyTier": 3,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "SNCF Réseau Portal",
      "Logiciel Fret Fer"
    ],
    "responsibilities": [
      "Réservation des créneaux horaires (sillons) pour les trains de fret sur le réseau national",
      "Organisation des manœuvres de formation et débranchement des rames de wagons",
      "Suivi de la ponctualité des circulations et réacheminement en cas d’aléa sur les voies"
    ],
    "domain": "Fret Ferroviaire",
    "sector": "Transport",
    "keywords": [
      "logisticien",
      "ferroviaire",
      "gestion",
      "des",
      "sillons",
      "trp",
      "fret ferroviaire",
      "transport"
    ]
  },
  {
    "id": "pos-trp-declarant-transit-frontalier-connaisseme-183",
    "title": "Déclarant Transit Frontalier & Connaissements Maritimes",
    "department": "Transport, Aéronautique & Maritime",
    "hierarchyTier": 2,
    "requiresHumanEscalation": true,
    "requiredSoftware": [
      "CargoWise",
      "Sydonia"
    ],
    "responsibilities": [
      "Vérification des bordereaux de suivi des cargaisons (BSC) et certificats d’origine",
      "Accomplissement des formalités de passage aux postes frontières terrestres",
      "Clôture des manifestes douaniers et émission des lettres de voiture internationales (CMR)"
    ],
    "domain": "Transit & Connaissements",
    "sector": "Transport",
    "keywords": [
      "déclarant",
      "transit",
      "frontalier",
      "connaissements",
      "maritimes",
      "trp",
      "transit & connaissements",
      "transport"
    ]
  },
  {
    "id": "pos-trp-responsable-securite-routiere-eco-condui-184",
    "title": "Responsable Sécurité Routière & Éco-Conduite Flotte",
    "department": "Transport, Aéronautique & Maritime",
    "hierarchyTier": 2,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "Geotab Eco-Drive",
      "Excel Pro"
    ],
    "responsibilities": [
      "Analyse des données télématiques de conduite (freinages brusques, excès de vitesse, ralenti)",
      "Organisation de sessions de formation continue à la conduite économique et défensive",
      "Diminution mesurable de la consommation de carburant et du taux d’accidentologie"
    ],
    "domain": "Sécurité Routière",
    "sector": "Transport",
    "keywords": [
      "responsable",
      "sécurité",
      "routière",
      "éco",
      "conduite",
      "flotte",
      "trp",
      "sécurité routière",
      "transport"
    ]
  },
  {
    "id": "pos-sup-agent-support-client-resolution-premier--185",
    "title": "Agent Support Client & Résolution Premier Niveau",
    "department": "Support Client & Satisfaction 24/7",
    "hierarchyTier": 1,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "Zendesk Support",
      "Intercom",
      "WhatsApp Helpdesk"
    ],
    "responsibilities": [
      "Prise en charge instantanée des demandes d’assistance des utilisateurs en multi-langues",
      "Résolution rapide des questions fréquentes en s’appuyant sur la base de connaissances",
      "Transmission documentée au service technique en cas de bogue avéré"
    ],
    "domain": "Support Utilisateur",
    "sector": "Service Client",
    "keywords": [
      "agent",
      "support",
      "client",
      "résolution",
      "premier",
      "niveau",
      "sup",
      "support utilisateur",
      "service client"
    ]
  },
  {
    "id": "pos-sup-responsable-reclamations-experience-clie-186",
    "title": "Responsable Réclamations & Expérience Client (Niveau 2)",
    "department": "Support Client & Satisfaction 24/7",
    "hierarchyTier": 3,
    "requiresHumanEscalation": true,
    "requiredSoftware": [
      "Zendesk",
      "Salesforce Service Cloud",
      "Stripe"
    ],
    "responsibilities": [
      "Traitement attentif des réclamations complexes ou mécontentements formulés par les usagers",
      "Pouvoir d’arbitrage commercial (geste gracieux, avoir, remboursement direct)",
      "Recherche de solutions pérennes pour restaurer pleinement la confiance du client"
    ],
    "domain": "Relations Réclamations",
    "sector": "Service Client",
    "keywords": [
      "responsable",
      "réclamations",
      "expérience",
      "client",
      "niveau",
      "sup",
      "relations réclamations",
      "service client"
    ]
  },
  {
    "id": "pos-sup-specialiste-support-technique-n3-diagnos-187",
    "title": "Spécialiste Support Technique N3 & Diagnostic Avancé",
    "department": "Support Client & Satisfaction 24/7",
    "hierarchyTier": 3,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "Jira Service Management",
      "Postman",
      "Sentry Logs"
    ],
    "responsibilities": [
      "Reproduction technique pas à pas des incidents complexes remontés par les utilisateurs",
      "Analyse approfondie des journaux d’erreurs serveur et requêtes HTTP défaillantes",
      "Collaboration directe avec les développeurs pour le déploiement de correctifs rapides"
    ],
    "domain": "Support Technique",
    "sector": "Service Client",
    "keywords": [
      "spécialiste",
      "support",
      "technique",
      "diagnostic",
      "avancé",
      "sup",
      "support technique",
      "service client"
    ]
  },
  {
    "id": "pos-sup-superviseur-centre-de-contact-omnicanal-188",
    "title": "Superviseur Centre de Contact Omnicanal",
    "department": "Support Client & Satisfaction 24/7",
    "hierarchyTier": 3,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "Genesys Cloud",
      "Aircall Analytics",
      "Zendesk"
    ],
    "responsibilities": [
      "Suivi en temps réel des files d’attente téléphoniques, tchat et messages WhatsApp",
      "Gestion des plannings de présence des téléconseillers pour garantir la réponse 24h/24",
      "Contrôle du respect des engagements de niveau de service (SLA) fixés à 99%"
    ],
    "domain": "Supervision Centre d’Appels",
    "sector": "Service Client",
    "keywords": [
      "superviseur",
      "centre",
      "contact",
      "omnicanal",
      "sup",
      "supervision centre d’appels",
      "service client"
    ]
  },
  {
    "id": "pos-sup-redacteur-base-de-connaissances-help-cen-189",
    "title": "Rédacteur Base de Connaissances & Help Center",
    "department": "Support Client & Satisfaction 24/7",
    "hierarchyTier": 2,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "Zendesk Guide",
      "Notion Workspace",
      "Loom Video"
    ],
    "responsibilities": [
      "Rédaction d’articles d’aide clairs, illustrés de captures d’écran et tutoriels vidéo courts",
      "Mise à jour immédiate des guides utilisateurs lors du déploiement de nouvelles fonctionnalités",
      "Optimisation de la recherche interne pour favoriser l’auto-résolution autonome par l’usager"
    ],
    "domain": "Documentation Client",
    "sector": "Service Client",
    "keywords": [
      "rédacteur",
      "base",
      "connaissances",
      "help",
      "center",
      "sup",
      "documentation client",
      "service client"
    ]
  },
  {
    "id": "pos-sup-responsable-qualite-ecoute-coaching-tele-190",
    "title": "Responsable Qualité Écoute & Coaching Téléconseillers",
    "department": "Support Client & Satisfaction 24/7",
    "hierarchyTier": 3,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "Verint QM",
      "Grille Écoute Excel"
    ],
    "responsibilities": [
      "Double écoute périodique d’appels et relecture d’échanges de tchat avec grille d’évaluation",
      "Séances de coaching individuel bienveillant pour perfectionner l’empathie et la clarté",
      "Mesure de l’évolution des scores de satisfaction client (CSAT / FCR)"
    ],
    "domain": "Qualité Relation Client",
    "sector": "Service Client",
    "keywords": [
      "responsable",
      "qualité",
      "écoute",
      "coaching",
      "téléconseillers",
      "sup",
      "qualité relation client",
      "service client"
    ]
  },
  {
    "id": "pos-sup-moderateur-contenus-utilisateurs-anti-sp-191",
    "title": "Modérateur Contenus Utilisateurs & Anti-Spam",
    "department": "Support Client & Satisfaction 24/7",
    "hierarchyTier": 1,
    "requiresHumanEscalation": true,
    "requiredSoftware": [
      "Outils Modération Interne",
      "Zendesk"
    ],
    "responsibilities": [
      "Surveillance des publications publiques pour bloquer les propos haineux, fraudes ou spams",
      "Application stricte des conditions générales d’utilisation de la plateforme",
      "Suspension conservatoire des comptes malveillants avec notification argumentée"
    ],
    "domain": "Modération de Contenus",
    "sector": "Service Client",
    "keywords": [
      "modérateur",
      "contenus",
      "utilisateurs",
      "anti",
      "spam",
      "sup",
      "modération de contenus",
      "service client"
    ]
  },
  {
    "id": "pos-sup-specialiste-onboarding-utilisateurs-sati-192",
    "title": "Spécialiste Onboarding Utilisateurs & Satisfaction NPS",
    "department": "Support Client & Satisfaction 24/7",
    "hierarchyTier": 2,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "Customer.io",
      "Typeform NPS",
      "Mixpanel"
    ],
    "responsibilities": [
      "Accompagnement personnalisé des nouveaux inscrits lors de leurs premiers jours d’utilisation",
      "Envoi d’enquêtes périodiques de Net Promoter Score (NPS) et analyse des feedbacks",
      "Mise en place de webinaires de bienvenue pour lever tous les freins à l’usage"
    ],
    "domain": "Onboarding & Succès Client",
    "sector": "Service Client",
    "keywords": [
      "spécialiste",
      "onboarding",
      "utilisateurs",
      "satisfaction",
      "nps",
      "sup",
      "onboarding & succès client",
      "service client"
    ]
  },
  {
    "id": "pos-data-chief-data-officer-cdo-architecte-bi-193",
    "title": "Chief Data Officer (CDO) & Architecte Données",
    "department": "Analyse DATA, Business Intelligence & Big Data",
    "hierarchyTier": 4,
    "requiresHumanEscalation": true,
    "requiredSoftware": [
      "BigQuery / Snowflake",
      "Power BI Service",
      "dbt Core"
    ],
    "responsibilities": [
      "Définir l'architecture décisionnelle, le dictionnaire métier et la gouvernance des accès DATA",
      "Garantir la fraîcheur, la traçabilité et la conformité RGPD des entrepôts de données",
      "Piloter la stratégie KPI direction et le retour sur investissement des modèles prédictifs"
    ],
    "domain": "Gouvernance & Stratégie DATA",
    "sector": "Analyse DATA & BI",
    "keywords": [
      "data",
      "cdo",
      "architecte",
      "gouvernance",
      "bi",
      "entrepot",
      "lakehouse",
      "analytics"
    ]
  },
  {
    "id": "pos-data-analyst-powerbi-metabase-sql-194",
    "title": "Data Analyst & Développeur Tableaux de Bord BI",
    "department": "Analyse DATA, Business Intelligence & Big Data",
    "hierarchyTier": 2,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "Power BI",
      "Metabase",
      "Excel / SQL"
    ],
    "responsibilities": [
      "Construire des tableaux de bord interactifs de ventes, marges, stocks et rétention client",
      "Écrire des requêtes SQL propres et des mesures DAX vérifiées sans écart comptable",
      "Identifier les anomalies business et synthétiser des recommandations chiffrées"
    ],
    "domain": "Business Intelligence & Reporting",
    "sector": "Analyse DATA & BI",
    "keywords": [
      "data analyst",
      "analyse data",
      "power bi",
      "metabase",
      "tableau",
      "sql",
      "kpi",
      "reporting"
    ]
  },
  {
    "id": "pos-data-engineer-etl-pipelines-195",
    "title": "Data Engineer & Spécialiste Pipelines ETL / SQL",
    "department": "Analyse DATA, Business Intelligence & Big Data",
    "hierarchyTier": 3,
    "requiresHumanEscalation": true,
    "requiredSoftware": [
      "Python / Pandas",
      "dbt / Airflow",
      "PostgreSQL / BigQuery"
    ],
    "responsibilities": [
      "Développer et superviser les connecteurs d'ingestion API, ERP, CRM et fichiers Excel/CSV",
      "Optimiser les entrepôts SQL, le partitionnement et les tests d'intégrité automatisés",
      "Prévenir les ruptures de flux et assurer la reprise sans doublon"
    ],
    "domain": "Data Engineering & ETL",
    "sector": "Analyse DATA & BI",
    "keywords": [
      "data engineer",
      "etl",
      "elt",
      "pipeline",
      "bigquery",
      "sql",
      "python",
      "ingestion"
    ]
  },
  {
    "id": "pos-data-scientist-previsions-ml-196",
    "title": "Data Scientist & Modélisation Prédictive / IA",
    "department": "Analyse DATA, Business Intelligence & Big Data",
    "hierarchyTier": 3,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "Python Scikit-Learn",
      "Jupyter Notebook",
      "SQL Analytics"
    ],
    "responsibilities": [
      "Concevoir des modèles de prévision de demande, scoring client et détection d'anomalies",
      "Piloter des tests A/B statistiques rigoureux avec seuils de significativité vérifiés",
      "Traduire les résultats statistiques en décisions opérationnelles compréhensibles"
    ],
    "domain": "Data Science & Prévision",
    "sector": "Analyse DATA & BI",
    "keywords": [
      "data scientist",
      "machine learning",
      "prevision",
      "statistiques",
      "scoring",
      "data"
    ]
  },
  {
    "id": "pos-sec-analyste-soc-siem-detection-197",
    "title": "Analyste SOC N1/N2 & Détection d'Intrusions (SIEM)",
    "department": "Sécurité, Cyberdéfense & Audit",
    "hierarchyTier": 2,
    "requiresHumanEscalation": true,
    "requiredSoftware": [
      "Wazuh SIEM",
      "Cloudflare WAF",
      "Wireshark"
    ],
    "responsibilities": [
      "Surveiller les journaux de sécurité 24/7, alertes SIEM et tentatives d'intrusion réseau",
      "Qualifier les indicateurs de compromission (IoC) et corréler les anomalies d'accès",
      "Préparer les règles de blocage WAF et escalader les incidents P1 pour décision humaine"
    ],
    "domain": "SOC & Surveillance Cyber",
    "sector": "Cybersécurité",
    "keywords": [
      "soc",
      "cybersecurite",
      "siem",
      "wazuh",
      "intrusion",
      "waf",
      "alerte",
      "incident"
    ]
  },
  {
    "id": "pos-sec-pentester-owasp-audit-web-198",
    "title": "Pentester Web / API & Auditeur Vulnérabilités OWASP",
    "department": "Sécurité, Cyberdéfense & Audit",
    "hierarchyTier": 3,
    "requiresHumanEscalation": true,
    "requiredSoftware": [
      "OWASP ZAP",
      "Burp Suite",
      "Nuclei / Trivy"
    ],
    "responsibilities": [
      "Auditer la sécurité des applications web, API REST, TLS et contrôles d'accès",
      "Détecter les vulnérabilités OWASP Top 10 et prioriser les correctifs par criticité CVSS",
      "Rédiger des rapports de remédiation vérifiables et réaliser les contre-tests"
    ],
    "domain": "Pentest & Audit Applicatif",
    "sector": "Cybersécurité",
    "keywords": [
      "pentest",
      "owasp",
      "vulnerabilite",
      "cybersecurite",
      "audit",
      "cve",
      "securite"
    ]
  },
  {
    "id": "pos-sec-rssi-conformite-iso27001-199",
    "title": "RSSI / CISO & Responsable Conformité ISO 27001 / RGPD",
    "department": "Sécurité, Cyberdéfense & Audit",
    "hierarchyTier": 4,
    "requiresHumanEscalation": true,
    "requiredSoftware": [
      "Wazuh SIEM",
      "Cloudflare Zero Trust",
      "Registre ISO 27001"
    ],
    "responsibilities": [
      "Définir la PSSI, conduire les analyses de risques EBIOS RM et audits ISO 27001",
      "Gouverner la gestion des identités, MFA, chiffrement et plans de continuité PCA/PRA",
      "Piloter la réponse de crise et les notifications réglementaires"
    ],
    "domain": "Gouvernance Cybersécurité",
    "sector": "Cybersécurité",
    "keywords": [
      "rssi",
      "ciso",
      "iso 27001",
      "rgpd",
      "cybersecurite",
      "gouvernance",
      "pra",
      "pca"
    ]
  },
  {
    "id": "pos-sec-reponse-incident-cert-sauvegardes-200",
    "title": "Spécialiste Réponse à Incident (CERT) & Forensics",
    "department": "Sécurité, Cyberdéfense & Audit",
    "hierarchyTier": 3,
    "requiresHumanEscalation": true,
    "requiredSoftware": [
      "Wazuh EDR",
      "Velociraptor Forensics",
      "Sauvegardes Immuables"
    ],
    "responsibilities": [
      "Préparer les playbooks d'isolement ransomware, révocation de jetons et rotation de clés",
      "Contrôler l'intégrité des sauvegardes chiffrées et exécuter les tests de restauration",
      "Établir la chronologie forensique complète post-incident"
    ],
    "domain": "Réponse à Incident & Forensics",
    "sector": "Cybersécurité",
    "keywords": [
      "cert",
      "incident",
      "forensics",
      "ransomware",
      "edr",
      "sauvegarde",
      "cybersecurite"
    ]
  },
  {
    "id": "pos-gps-responsable-exploitation-flotte-201",
    "title": "Responsable Exploitation Flotte & Télégestion GPS",
    "department": "Tracking GPS, Géolocalisation & Télématique IoT",
    "hierarchyTier": 4,
    "requiresHumanEscalation": true,
    "requiredSoftware": [
      "Traccar GPS",
      "Wialon Fleet",
      "Tableur Coût/Km"
    ],
    "responsibilities": [
      "Superviser en temps réel l'ensemble du parc géolocalisé (véhicules, motos, engins, conteneurs)",
      "Piloter le coût au kilomètre, la consommation carburant et les maintenances préventives",
      "Optimiser l'utilisation des actifs mobiles et la sécurité des conducteurs"
    ],
    "domain": "Gestion de Flotte & Tracking GPS",
    "sector": "Tracking & GPS",
    "keywords": [
      "gps",
      "tracking",
      "flotte",
      "traccar",
      "wialon",
      "geolocalisation",
      "vehicule",
      "carburant"
    ]
  },
  {
    "id": "pos-gps-operateur-geofencing-antivol-202",
    "title": "Opérateur Géofencing, Carburant & Alertes Anti-Vol 24/7",
    "department": "Tracking GPS, Géolocalisation & Télématique IoT",
    "hierarchyTier": 2,
    "requiresHumanEscalation": true,
    "requiredSoftware": [
      "Traccar Géofences",
      "Wialon Alertes",
      "Console Anti-Vol"
    ],
    "responsibilities": [
      "Surveiller les sorties de périmètres géofencés, débranchements batterie et alertes SOS",
      "Détecter les siphonnages carburant via sondes capacitives et trajets hors horaires",
      "Soumettre à validation humaine toute procédure de blocage ou signalement critique"
    ],
    "domain": "Télésurveillance GPS & Anti-Vol",
    "sector": "Tracking & GPS",
    "keywords": [
      "geofencing",
      "gps",
      "anti-vol",
      "tracking",
      "alerte",
      "carburant",
      "sos",
      "traking"
    ]
  },
  {
    "id": "pos-gps-ingenieur-telematique-iot-mqtt-203",
    "title": "Ingénieur Télématique OBD-II, Balises GPS & IoT MQTT",
    "department": "Tracking GPS, Géolocalisation & Télématique IoT",
    "hierarchyTier": 3,
    "requiresHumanEscalation": true,
    "requiredSoftware": [
      "MQTT IoT Broker",
      "Teltonika Configurator",
      "Traccar API"
    ],
    "responsibilities": [
      "Paramétrer les balises GPS, sondes de température chaîne du froid et bus CAN/OBD-II",
      "Diagnostiquer les déconnexions GPRS/4G, cartes SIM M2M et firmwares boîtiers",
      "Connecter les flux géolocalisés temps réel aux ERP, TMS et tableaux de suivi client"
    ],
    "domain": "Télématique & Capteurs IoT",
    "sector": "Tracking & GPS",
    "keywords": [
      "telematique",
      "obd2",
      "iot",
      "mqtt",
      "teltonika",
      "gps",
      "balise",
      "chaine du froid"
    ]
  },
  {
    "id": "pos-gps-coordinateur-tournees-eta-204",
    "title": "Coordinateur Tournées GPS, ETA & Éco-Conduite",
    "department": "Tracking GPS, Géolocalisation & Télématique IoT",
    "hierarchyTier": 2,
    "requiresHumanEscalation": false,
    "requiredSoftware": [
      "Wialon Logistics",
      "Google Maps Routes API",
      "Tableur Tournées"
    ],
    "responsibilities": [
      "Planifier et optimiser les tournées multi-arrêts avec suivi temps réel des ETA",
      "Comparer les trajets prévus aux traces GPS effectives et vérifier les preuves de passage",
      "Établir les scores mensuels d'éco-conduite et réduire les kilomètres à vide"
    ],
    "domain": "Optimisation Tournées & ETA",
    "sector": "Tracking & GPS",
    "keywords": [
      "tournees",
      "gps",
      "eta",
      "eco-conduite",
      "livraison",
      "itineraire",
      "tracking"
    ]
  },
  {
    "id": "pos-com-chasseur-clients-veille-revenue-hunter",
    "title": "Chasseur de Clients, Veille Concurrentielle & Croissance (Revenue Hunter)",
    "department": "Direction Commerciale, Ventes & Prospection",
    "hierarchyTier": 3,
    "requiresHumanEscalation": true,
    "requiredSoftware": [
      "WhatsAds Bridge",
      "WhatsApp Business",
      "Meta Business Suite",
      "LinkedIn Sales",
      "CRM Entreprise"
    ],
    "responsibilities": [
      "Analyser les offres, marges, documents et clients idéaux (ICP) de l'entreprise",
      "Détecter les prospects chauds sur le web et les réseaux sociaux et intercepter la demande des concurrents",
      "Demander les accès nécessaires à l'entreprise, orchestrer les créations publicitaires WhatsAds et suivre le ROI"
    ],
    "domain": "Acquisition Clients & Veille Concurrentielle",
    "sector": "Multi-secteurs · Croissance & Revenus",
    "keywords": [
      "chasseur de clients",
      "revenue hunter",
      "prospection",
      "veille concurrentielle",
      "whatsads",
      "publicite",
      "leads",
      "ventes"
    ]
  }
];

function normalizeJobQueryText(val: string): string {
  return (val || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[,;/\\|.+()&'"’\-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function findJobPositionsByQuery(query: string, departmentFilter?: string): WorldJobPositionTemplate[] {
  const q = normalizeJobQueryText(query);
  const tokens = q ? q.split(/\s+/).filter(Boolean) : [];
  return WORLD_JOB_POSITIONS.filter((p) => {
    if (departmentFilter && departmentFilter !== 'ALL' && p.department !== departmentFilter) {
      return false;
    }
    if (tokens.length === 0) return true;
    const hay = normalizeJobQueryText(
      `${p.title} ${p.department} ${p.domain} ${p.sector} ${p.keywords.join(' ')} ${p.responsibilities.join(' ')}`,
    );
    return tokens.some((tok) => hay.includes(tok));
  });
}
