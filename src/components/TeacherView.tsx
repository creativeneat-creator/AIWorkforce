import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  ArrowLeft,
  CheckCircle2,
  Download,
  FileCheck2,
  Loader2,
  School,
  Share2,
  Upload,
  Users,
} from 'lucide-react';
import type {
  GradebookEntry,
  SupportedLanguage,
  TeacherAssessment,
  TeacherClass,
  UiMode,
} from '../shared/types';
import {
  apiFetch,
  downloadAuthenticatedBinary,
  isActionCancelled,
} from '../lib/supabaseClient';
import { confirmAndRunAction } from '../lib/actionConfirmBus';

interface TeacherViewProps {
  uiMode: UiMode;
  language: SupportedLanguage;
  organizationId: string;
  onBackToDesk?: () => void;
}

interface DeterministicRanking {
  studentName: string;
  weightedAverage: number;
  confirmedCount: number;
  pendingConfirmationCount: number;
  rank: number;
  isExAequo: boolean;
}

interface Phase3TeacherState {
  classes: TeacherClass[];
  assessments: TeacherAssessment[];
  gradebook: GradebookEntry[];
  gradebooksByClass: Record<
    string,
    {
      rankings: DeterministicRanking[];
      classAverage: number | null;
      minAverage: number | null;
      maxAverage: number | null;
    }
  >;
}

function escapeCsvCell(val: string | number | boolean): string {
  let s = String(val ?? '');
  if (/^[=+\-@\t\r]/.test(s)) {
    s = `'${s}`;
  }
  return `"${s.replace(/"/g, '""')}"`;
}

export const TeacherView: React.FC<TeacherViewProps> = ({
  uiMode,
  language,
  organizationId,
  onBackToDesk,
}) => {
  const [state, setState] = useState<Phase3TeacherState>({
    classes: [],
    assessments: [],
    gradebook: [],
    gradebooksByClass: {},
  });

  const [className, setClassName] = useState('');
  const [classSubject, setClassSubject] = useState('Mathématiques');
  const [classLevel, setClassLevel] = useState('3e');
  const [classScale, setClassScale] = useState(20);
  const [selectedClassId, setSelectedClassId] = useState('');
  const [showArchived, setShowArchived] = useState(false);

  const [coTeacherEmail, setCoTeacherEmail] = useState('');
  const [csvRosterText, setCsvRosterText] = useState('');

  const [assessTitle, setAssessTitle] = useState('');
  const [assessMax, setAssessMax] = useState(20);
  const [assessWeight, setAssessWeight] = useState(1);
  const [selectedAssessId, setSelectedAssessId] = useState('');
  const [creatingAssess, setCreatingAssess] = useState(false);

  const [copyStudentName, setCopyStudentName] = useState('');
  const [copyText, setCopyText] = useState('');
  const [copyFile, setCopyFile] = useState<File | null>(null);
  const [batchFiles, setBatchFiles] = useState<FileList | null>(null);
  const [evaluatingCopy, setEvaluatingCopy] = useState(false);

  const [overrideScores, setOverrideScores] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function loadState() {
    try {
      const res = await apiFetch<Phase3TeacherState>(
        `/api/phase3/state?organizationId=${encodeURIComponent(organizationId)}`,
      );
      setState(res);
      if (!selectedClassId && res.classes[0]) setSelectedClassId(res.classes[0].id);
    } catch {
      // handled cleanly
    }
  }

  useEffect(() => {
    loadState();
  }, [organizationId]);

  const visibleClasses = state.classes.filter((c) => (showArchived ? true : !c.archived));
  const activeClass =
    visibleClasses.find((c) => c.id === selectedClassId) || visibleClasses[0] || null;
  const classAssessments = state.assessments.filter((a) => a.classId === activeClass?.id);
  const activeAssess =
    classAssessments.find((a) => a.id === selectedAssessId) || classAssessments[0] || null;
  const classEntries = state.gradebook.filter((g) => g.classId === activeClass?.id);
  const summary = activeClass ? state.gradebooksByClass[activeClass.id] : undefined;

  async function handleCreateClass(e: React.FormEvent) {
    e.preventDefault();
    if (!className.trim()) return;
    setError(null);
    setNotice(null);
    try {
      const res = await apiFetch<{ teacherClass: TeacherClass }>('/api/phase3/teacher/classes', {
        method: 'POST',
        body: JSON.stringify({
          organizationId,
          name: className.trim(),
          subject: classSubject.trim(),
          gradeLevel: classLevel.trim(),
          gradingScale: classScale,
        }),
      });
      setClassName('');
      await loadState();
      setSelectedClassId(res.teacherClass.id);
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Erreur création classe.');
    }
  }

  async function handleArchiveClass(cls: TeacherClass) {
    setError(null);
    setNotice(null);
    try {
      await apiFetch(`/api/phase3/teacher/classes/${cls.id}/archive`, {
        method: 'PATCH',
        body: JSON.stringify({ organizationId, archived: !cls.archived }),
      });
      setNotice(cls.archived ? 'Classe restaurée.' : 'Classe archivée.');
      await loadState();
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Erreur archivage classe.');
    }
  }

  async function handleShareClass(e: React.FormEvent) {
    e.preventDefault();
    if (!activeClass || !coTeacherEmail.trim()) return;
    setError(null);
    setNotice(null);
    try {
      await apiFetch(`/api/phase3/teacher/classes/${activeClass.id}/share`, {
        method: 'POST',
        body: JSON.stringify({ organizationId, email: coTeacherEmail.trim() }),
      });
      setCoTeacherEmail('');
      setNotice('Classe partagée avec le co-enseignant.');
      await loadState();
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Erreur partage classe.');
    }
  }

  async function handleImportRosterCsv(e: React.FormEvent) {
    e.preventDefault();
    if (!csvRosterText.trim()) return;
    setError(null);
    setNotice(null);
    try {
      const res = await apiFetch<{ importedCount: number }>('/api/phase3/teacher/import-roster-csv', {
        method: 'POST',
        body: JSON.stringify({
          organizationId,
          csvText: csvRosterText,
          country: activeClass?.country || 'FR',
          gradeLevel: activeClass?.gradeLevel || classLevel,
          subject: activeClass?.subject || classSubject,
        }),
      });
      setCsvRosterText('');
      setNotice(`${res.importedCount} élève(s) importé(s) depuis la liste CSV.`);
      await loadState();
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Erreur import CSV.');
    }
  }

  async function handleCreateAssessment(e: React.FormEvent) {
    e.preventDefault();
    if (!activeClass || !assessTitle.trim()) return;
    setCreatingAssess(true);
    setError(null);
    try {
      const res = await apiFetch<{ assessment: TeacherAssessment }>('/api/phase3/teacher/assessments', {
        method: 'POST',
        body: JSON.stringify({
          organizationId,
          classId: activeClass.id,
          title: assessTitle.trim(),
          country: activeClass.country,
          gradeLevel: activeClass.gradeLevel,
          subject: activeClass.subject,
          maxScore: assessMax,
          weight: assessWeight,
          generateWithAI: true,
          language,
        }),
      });
      setAssessTitle('');
      await loadState();
      setSelectedAssessId(res.assessment.id);
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Erreur création séance / barème.');
    } finally {
      setCreatingAssess(false);
    }
  }

  async function handleEvaluateCopy(e: React.FormEvent) {
    e.preventDefault();
    if (!activeClass || !activeAssess || !copyStudentName.trim()) return;
    if (!copyText.trim() && !copyFile) {
      setError('Fournissez soit le texte de la copie, soit une image/PDF scanné.');
      return;
    }
    setEvaluatingCopy(true);
    setError(null);
    setNotice(null);
    try {
      const fd = new FormData();
      fd.append('organizationId', organizationId);
      fd.append('classId', activeClass.id);
      fd.append('assessmentId', activeAssess.id);
      fd.append('studentName', copyStudentName.trim());
      fd.append('subject', activeClass.subject);
      fd.append('maxScore', String(activeAssess.maxScore));
      fd.append('rubricJson', JSON.stringify(activeAssess.rubric || []));
      fd.append('copyText', copyText.trim());
      fd.append('language', language);
      if (copyFile) fd.append('file', copyFile);

      await apiFetch('/api/phase3/teacher/evaluate-copy', {
        method: 'POST',
        body: fd,
        confirmTitle: `Analyser la copie de ${copyStudentName.trim()}`,
        confirmDescription: 'Confirmez la correction assistée de cette copie (la note finale restera soumise à votre validation).',
        successMessage: 'Copie analysée et prête pour validation humaine.',
      });

      setCopyStudentName('');
      setCopyText('');
      setCopyFile(null);
      await loadState();
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Erreur lors de la correction.');
    } finally {
      setEvaluatingCopy(false);
    }
  }

  async function handleEvaluateBatch() {
    if (!activeClass || !activeAssess || !batchFiles || batchFiles.length === 0) return;
    setEvaluatingCopy(true);
    setError(null);
    setNotice(null);
    try {
      const fd = new FormData();
      fd.append('organizationId', organizationId);
      fd.append('classId', activeClass.id);
      fd.append('assessmentId', activeAssess.id);
      fd.append('subject', activeClass.subject);
      fd.append('maxScore', String(activeAssess.maxScore));
      fd.append('rubricJson', JSON.stringify(activeAssess.rubric || []));
      fd.append('language', language);
      Array.from(batchFiles).forEach((f) => fd.append('files', f));

      const json = await apiFetch<{ count: number }>('/api/phase3/teacher/evaluate-batch', {
        method: 'POST',
        body: fd,
        confirmTitle: `Lancer la correction par lot (${batchFiles.length} copie(s))`,
        confirmDescription: 'Confirmez l’OCR et l’analyse groupée de ces copies avant votre validation finale.',
        successMessage: `${batchFiles.length} copie(s) analysée(s) et mise(s) en attente de validation enseignant.`,
      });

      setBatchFiles(null);
      setNotice(`${json.count} copie(s) analysée(s) et mise(s) en attente de confirmation enseignant.`);
      await loadState();
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Erreur correction par lot.');
    } finally {
      setEvaluatingCopy(false);
    }
  }

  async function handleConfirmGrade(entry: GradebookEntry) {
    const raw = overrideScores[entry.id] ?? String(entry.aiSuggestedScore ?? 0);
    const val = Number(raw);
    if (Number.isNaN(val)) return;
    setError(null);
    try {
      await apiFetch('/api/phase3/teacher/confirm-grade', {
        method: 'POST',
        body: JSON.stringify({
          organizationId,
          entryId: entry.id,
          humanFinalScore: val,
        }),
      });
      await loadState();
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Impossible de confirmer la note.');
    }
  }

  function handleExportCsv() {
    if (!activeClass || !summary) return;
    void confirmAndRunAction(
      {
        title: `Exporter le bulletin CSV (${activeClass.name})`,
        description: 'Confirmez le téléchargement du classement et des moyennes au format CSV.',
        successMessage: `Bulletin CSV de ${activeClass.name} téléchargé.`,
      },
      () => {
        const headers = ['Rang', 'Ex-aequo', 'Élève', `Moyenne pondérée /${activeClass.gradingScale}`, 'Copies confirmées'];
        const rows = summary.rankings.map((r) => [
          r.rank,
          r.isExAequo ? 'Oui' : 'Non',
          r.studentName,
          r.weightedAverage.toFixed(2),
          r.confirmedCount,
        ]);
        const csv = [headers, ...rows].map((row) => row.map(escapeCsvCell).join(';')).join('\n');
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `bulletin-${activeClass.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.csv`;
        a.click();
        URL.revokeObjectURL(url);
      },
    );
  }

  async function handleExportBinaryReport(format: 'pdf' | 'xlsx' | 'docx') {
    if (!activeClass) return;
    setError(null);
    try {
      const url = `/api/phase3/teacher/classes/${encodeURIComponent(
        activeClass.id,
      )}/export-report?organizationId=${encodeURIComponent(organizationId)}&format=${format}`;
      await downloadAuthenticatedBinary(
        url,
        `bulletin-${activeClass.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.${format}`,
      );
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Erreur export bulletin.');
    }
  }

  const pendingConfirmations = classEntries.filter((e) => !e.isConfirmedByHuman).length;

  return (
    <div className="space-y-8 studio-enter">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
            {uiMode === 'simple'
              ? 'Assistant enseignant : explication pédagogique des cours, copies & bulletins'
              : 'Espace Enseignant · Explication des Cours, OCR par Lot & Carnet Déterministe'}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Explication pédagogique des cours et fiches de séance, import CSV d’élèves, correction individuelle ou par lot avec incertitudes OCR signalées, confirmation humaine obligatoire et exports PDF/Excel/Word.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 font-mono-tabular shrink-0">
          {onBackToDesk && (
            <button
              type="button"
              onClick={onBackToDesk}
              className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 font-sans font-semibold inline-flex items-center gap-1.5 whitespace-nowrap mr-1"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Retour au Bureau & Chat IA
            </button>
          )}
          <span>{visibleClasses.length} classe(s)</span>
          <span aria-hidden="true">·</span>
          <span>{classAssessments.length} devoir(s)</span>
          <span aria-hidden="true">·</span>
          <span>{pendingConfirmations} note(s) à confirmer</span>
        </div>
      </div>

      {notice && <p className="text-sm text-emerald-700 dark:text-emerald-400">{notice}</p>}
      {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-4 space-y-6">
          <form
            onSubmit={handleCreateClass}
            className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <School className="w-5 h-5 text-sky-700 dark:text-sky-400" />
                <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Classes
                </h2>
              </div>
              <label className="text-xs text-slate-500 inline-flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={showArchived}
                  onChange={(e) => setShowArchived(e.target.checked)}
                />
                Archivées
              </label>
            </div>
            {visibleClasses.length > 0 && (
              <select
                value={activeClass?.id || ''}
                onChange={(e) => setSelectedClassId(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              >
                {visibleClasses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} · {c.subject} (/{c.gradingScale}){c.archived ? ' [Archivée]' : ''}
                  </option>
                ))}
              </select>
            )}
            {activeClass && (
              <div className="flex items-center justify-between gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => handleArchiveClass(activeClass)}
                  className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1 text-slate-700 dark:text-slate-300"
                >
                  <Archive className="w-3.5 h-3.5" />
                  {activeClass.archived ? 'Restaurer' : 'Archiver la classe'}
                </button>
                {activeClass.sharedTeacherEmails && activeClass.sharedTeacherEmails.length > 0 && (
                  <span className="text-slate-500 truncate">
                    Partagée : {activeClass.sharedTeacherEmails.join(', ')}
                  </span>
                )}
              </div>
            )}
            <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <input
                type="text"
                value={className}
                onChange={(e) => setClassName(e.target.value)}
                placeholder="Nom de la classe (ex. 3e B)"
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="text"
                  value={classSubject}
                  onChange={(e) => setClassSubject(e.target.value)}
                  placeholder="Matière"
                  className="px-2.5 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
                <input
                  type="text"
                  value={classLevel}
                  onChange={(e) => setClassLevel(e.target.value)}
                  placeholder="Niveau"
                  className="px-2.5 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
                <input
                  type="number"
                  value={classScale}
                  onChange={(e) => setClassScale(Number(e.target.value))}
                  placeholder="/20"
                  className="px-2.5 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-mono-tabular"
                />
              </div>
              <button
                type="submit"
                disabled={!className.trim()}
                className="w-full px-3 py-2 text-xs font-medium rounded-lg bg-sky-700 hover:bg-sky-800 disabled:opacity-50 text-white"
              >
                Créer la classe
              </button>
            </div>
          </form>

          {activeClass && (
            <form
              onSubmit={handleShareClass}
              className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2.5"
            >
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-slate-100">
                <Share2 className="w-4 h-4 text-sky-700 dark:text-sky-400" />
                Partager avec un co-enseignant
              </div>
              <div className="flex gap-2">
                <input
                  type="email"
                  value={coTeacherEmail}
                  onChange={(e) => setCoTeacherEmail(e.target.value)}
                  placeholder="collegue@etablissement.org"
                  className="flex-1 px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
                <button
                  type="submit"
                  disabled={!coTeacherEmail.trim()}
                  className="px-3 py-1.5 text-xs rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-medium"
                >
                  Partager
                </button>
              </div>
            </form>
          )}

          <form
            onSubmit={handleImportRosterCsv}
            className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2.5"
          >
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-slate-100">
              <Users className="w-4 h-4 text-sky-700 dark:text-sky-400" />
              Import liste d’élèves (CSV)
            </div>
            <textarea
              rows={3}
              value={csvRosterText}
              onChange={(e) => setCsvRosterText(e.target.value)}
              placeholder={'Nom;Pays;Niveau;Matière\nAwa Mensah;BJ;3e;Mathématiques'}
              className="w-full px-3 py-2 text-xs font-mono-tabular rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs text-sky-700 dark:text-sky-400 cursor-pointer underline">
                Charger fichier .csv
                <input
                  type="file"
                  accept=".csv,text/csv"
                  className="sr-only"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) f.text().then(setCsvRosterText);
                  }}
                />
              </label>
              <button
                type="submit"
                disabled={!csvRosterText.trim()}
                className="px-3 py-1.5 text-xs font-medium rounded-lg bg-sky-700 hover:bg-sky-800 disabled:opacity-50 text-white"
              >
                Importer CSV
              </button>
            </div>
          </form>
        </div>

        <div className="lg:col-span-8 space-y-6">
          {!activeClass ? (
            <div className="p-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-center text-sm text-slate-500 dark:text-slate-400">
              Créez votre première classe à gauche pour générer l’explication pédagogique des cours, les séquences et corriger des copies.
            </div>
          ) : (
            <>
              <form
                onSubmit={handleCreateAssessment}
                className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3"
              >
                <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Préparer une séance & explication pédagogique ({activeClass.name})
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <input
                    type="text"
                    value={assessTitle}
                    onChange={(e) => setAssessTitle(e.target.value)}
                    placeholder="Titre devoir / chapitre"
                    className="sm:col-span-2 px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  />
                  <input
                    type="number"
                    min={1}
                    value={assessMax}
                    onChange={(e) => setAssessMax(Number(e.target.value))}
                    placeholder="Barème"
                    className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-mono-tabular"
                  />
                  <input
                    type="number"
                    min={0.5}
                    step={0.5}
                    value={assessWeight}
                    onChange={(e) => setAssessWeight(Number(e.target.value))}
                    placeholder="Coeff"
                    className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-mono-tabular"
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  {classAssessments.length > 0 && (
                    <select
                      value={activeAssess?.id || ''}
                      onChange={(e) => setSelectedAssessId(e.target.value)}
                      className="px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                    >
                      {classAssessments.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.title} (/{a.maxScore}, coeff {a.weight})
                        </option>
                      ))}
                    </select>
                  )}
                  <button
                    type="submit"
                    disabled={creatingAssess || !assessTitle.trim()}
                    className="ml-auto px-3.5 py-2 text-xs font-medium rounded-lg bg-sky-700 hover:bg-sky-800 disabled:opacity-50 text-white inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    {creatingAssess && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    Générer cours & barème
                  </button>
                </div>

                {activeAssess?.lessonPlan && (
                  <details className="pt-2 text-xs text-slate-600 dark:text-slate-300">
                    <summary className="cursor-pointer font-medium text-sky-700 dark:text-sky-400">
                      Voir la fiche de séance et l’explication pédagogique générées
                    </summary>
                    <p className="mt-2 whitespace-pre-line">{activeAssess.lessonPlan}</p>
                  </details>
                )}
              </form>

              {activeAssess && (
                <div className="space-y-4">
                  <form
                    onSubmit={handleEvaluateCopy}
                    className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3"
                  >
                    <div className="flex items-center gap-2">
                      <FileCheck2 className="w-4 h-4 text-sky-700 dark:text-sky-400" />
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        Corriger une copie · {activeAssess.title}
                      </h3>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input
                        type="text"
                        value={copyStudentName}
                        onChange={(e) => setCopyStudentName(e.target.value)}
                        placeholder="Nom complet de l’élève"
                        className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                      />
                      <label className="px-3 py-2 text-xs rounded-lg border border-dashed border-slate-300 dark:border-slate-700 flex items-center gap-2 cursor-pointer text-slate-600 dark:text-slate-300">
                        <Upload className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">
                          {copyFile ? copyFile.name : 'Joindre photo/PDF de copie'}
                        </span>
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp,application/pdf"
                          onChange={(e) => setCopyFile(e.target.files?.[0] || null)}
                          className="sr-only"
                        />
                      </label>
                    </div>
                    <textarea
                      rows={3}
                      value={copyText}
                      onChange={(e) => setCopyText(e.target.value)}
                      placeholder="Ou collez directement la réponse / rédaction de l’élève..."
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                    />
                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={evaluatingCopy || !copyStudentName.trim()}
                        className="px-4 py-2 text-xs font-medium rounded-lg bg-sky-700 hover:bg-sky-800 disabled:opacity-50 text-white inline-flex items-center gap-2"
                      >
                        {evaluatingCopy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                        Analyser la copie (à valider)
                      </button>
                    </div>
                  </form>

                  <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="text-xs">
                      <div className="font-semibold text-slate-900 dark:text-slate-100">
                        Correction par lot (multi-copies PDF/images)
                      </div>
                      <p className="text-slate-500 dark:text-slate-400">
                        Nommez chaque fichier avec le nom de l’élève (ex. Awa_Mensah.pdf) pour lancer l’OCR groupé.
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <label className="px-3 py-1.5 text-xs rounded-lg border border-dashed border-slate-300 dark:border-slate-700 cursor-pointer text-slate-700 dark:text-slate-300">
                        {batchFiles && batchFiles.length > 0
                          ? `${batchFiles.length} fichier(s)`
                          : 'Choisir copies'}
                        <input
                          type="file"
                          multiple
                          accept="image/png,image/jpeg,image/webp,application/pdf"
                          onChange={(e) => setBatchFiles(e.target.files)}
                          className="sr-only"
                        />
                      </label>
                      <button
                        type="button"
                        disabled={evaluatingCopy || !batchFiles || batchFiles.length === 0}
                        onClick={handleEvaluateBatch}
                        className="px-3 py-1.5 text-xs font-medium rounded-lg bg-slate-900 dark:bg-slate-100 disabled:opacity-40 text-white dark:text-slate-900"
                      >
                        Lancer le lot
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {classEntries.length > 0 && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-200 dark:divide-slate-800">
          <div className="px-5 py-4">
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              Copies corrigées & validation enseignant obligatoire
            </h2>
          </div>
          {classEntries.map((entry) => (
            <div key={entry.id} className="p-5 space-y-3 text-sm">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="font-semibold text-slate-900 dark:text-slate-100">
                    {entry.studentName}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 font-mono-tabular">
                    Proposition IA : {entry.aiSuggestedScore ?? '-'} ·{' '}
                    {entry.isConfirmedByHuman
                      ? `Note confirmée : ${entry.humanFinalScore}`
                      : 'En attente de validation humaine'}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    step="0.25"
                    value={overrideScores[entry.id] ?? String(entry.humanFinalScore ?? entry.aiSuggestedScore ?? '')}
                    onChange={(e) =>
                      setOverrideScores((prev) => ({ ...prev, [entry.id]: e.target.value }))
                    }
                    className="w-20 px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-mono-tabular"
                  />
                  <button
                    type="button"
                    onClick={() => handleConfirmGrade(entry)}
                    className="px-3 py-1.5 text-xs font-medium rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white inline-flex items-center gap-1.5"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {entry.isConfirmedByHuman ? 'Mettre à jour' : 'Confirmer note'}
                  </button>
                </div>
              </div>

              {entry.uncertaintyFlags.length > 0 && (
                <div className="p-2.5 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 text-xs text-amber-800 dark:text-amber-300 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <div>
                    <strong>Incertitudes OCR / lecture signalées : </strong>
                    {entry.uncertaintyFlags.join(' · ')}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs text-slate-600 dark:text-slate-300">
                <div>
                  <strong>Retour factuel : </strong>
                  {entry.factualFeedback}
                </div>
                <div>
                  <strong>Remédiation pédagogique : </strong>
                  {entry.remediationPlan}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {activeClass && summary && summary.rankings.length > 0 && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                Classement & Moyennes déterministes · {activeClass.name}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-mono-tabular">
                Moyenne classe : {summary.classAverage ?? '-'} · Min : {summary.minAverage ?? '-'} · Max : {summary.maxAverage ?? '-'}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleExportCsv}
                className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" /> CSV
              </button>
              <button
                type="button"
                onClick={() => handleExportBinaryReport('xlsx')}
                className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" /> Excel (.xlsx)
              </button>
              <button
                type="button"
                onClick={() => handleExportBinaryReport('pdf')}
                className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" /> Bulletin PDF
              </button>
              <button
                type="button"
                onClick={() => handleExportBinaryReport('docx')}
                className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" /> Word (.docx)
              </button>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="py-2.5 px-4 font-medium">Rang</th>
                  <th className="py-2.5 px-4 font-medium">Élève</th>
                  <th className="py-2.5 px-4 font-medium text-right">
                    Moyenne /{activeClass.gradingScale}
                  </th>
                  <th className="py-2.5 px-4 font-medium text-right">Copies validées</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {summary.rankings.map((r) => (
                  <tr key={r.studentName}>
                    <td className="py-2.5 px-4 font-mono-tabular font-medium">
                      {r.rank}
                      {r.isExAequo ? ' ex-aequo' : ''}
                    </td>
                    <td className="py-2.5 px-4 font-medium text-slate-900 dark:text-slate-100">
                      {r.studentName}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono-tabular font-semibold">
                      {r.confirmedCount > 0 ? r.weightedAverage.toFixed(2) : 'En attente'}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono-tabular text-xs text-slate-500">
                      {r.confirmedCount} ({r.pendingConfirmationCount} à confirmer)
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
