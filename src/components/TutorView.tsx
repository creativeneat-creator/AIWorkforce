import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Award,
  BookOpen,
  CheckCircle2,
  Clock,
  Download,
  GraduationCap,
  Link2,
  Loader2,
  Mic,
  Paperclip,
  Pause,
  Play,
  RotateCcw,
  Send,
  ShieldCheck,
  Square,
  Volume2,
} from 'lucide-react';
import type {
  AdaptiveQuizQuestion,
  StudentParentNote,
  StudentProfile,
  SupportedLanguage,
  TeacherClass,
  TutorSession,
  TutorTeacherLink,
  UiMode,
} from '../shared/types';
import {
  apiFetch,
  downloadAuthenticatedBinary,
  isActionCancelled,
} from '../lib/supabaseClient';
import { confirmAndRunAction } from '../lib/actionConfirmBus';
import { SmartDelegationCard } from './SmartDelegationCard';

interface TutorViewProps {
  uiMode: UiMode;
  language: SupportedLanguage;
  organizationId: string;
  onBackToDesk?: () => void;
}

interface Phase3TutorState {
  students: StudentProfile[];
  tutorSessions: TutorSession[];
  classes: TeacherClass[];
  links: TutorTeacherLink[];
  parentNotes?: StudentParentNote[];
}

interface StudentEducativePassport {
  studentId: string;
  studentName: string;
  gradeLevel: string;
  curriculum: string;
  country: string;
  totalSessions: number;
  averageMasteryPercent: number;
  subjects: {
    subject: string;
    sessionsCount: number;
    topicsCovered: string[];
    masteryHighlights: string[];
    masteryPercent: number;
    badge: string;
    lastSessionAt: string;
  }[];
  verificationCode: string;
  issuedAt: string;
}

export const TutorView: React.FC<TutorViewProps> = ({
  uiMode,
  language,
  organizationId,
  onBackToDesk,
}) => {
  const [state, setState] = useState<Phase3TutorState>({
    students: [],
    tutorSessions: [],
    classes: [],
    links: [],
    parentNotes: [],
  });

  const [fullName, setFullName] = useState('');
  const [country, setCountry] = useState('FR');
  const [curriculum, setCurriculum] = useState('Programme National');
  const [gradeLevel, setGradeLevel] = useState('Terminale / Lycée');
  const [isMinor, setIsMinor] = useState(true);
  const [parentSupervision, setParentSupervision] = useState(true);

  const [selectedStudentId, setSelectedStudentId] = useState('');
  const [mode, setMode] = useState<'socratic' | 'quiz' | 'research_outline'>('socratic');
  const [subject, setSubject] = useState('Mathématiques');
  const [topic, setTopic] = useState('Dérivées et variations');
  const [prompt, setPrompt] = useState('');
  const [exerciseFile, setExerciseFile] = useState<File | null>(null);
  const [activeSessionId, setActiveSessionId] = useState<string | undefined>(undefined);

  const [speakingIndex, setSpeakingIndex] = useState<number | null>(null);
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);

  const [timerPresetMin, setTimerPresetMin] = useState(25);
  const [timerRemainingSec, setTimerRemainingSec] = useState(25 * 60);
  const [timerRunning, setTimerRunning] = useState(false);

  const [parentAuthor, setParentAuthor] = useState('Parent / Tuteur');
  const [parentNoteText, setParentNoteText] = useState('');
  const [savingNote, setSavingNote] = useState(false);

  const [quizQuestions, setQuizQuestions] = useState<AdaptiveQuizQuestion[]>([]);
  const [quizAnswers, setQuizAnswers] = useState<Record<number, number>>({});
  const [quizSubmitted, setQuizSubmitted] = useState(false);

  const [passport, setPassport] = useState<StudentEducativePassport | null>(null);
  const [loading, setLoading] = useState(false);
  const [delegationBusyIdx, setDelegationBusyIdx] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function loadState() {
    try {
      const res = await apiFetch<Phase3TutorState>(
        `/api/phase3/state?organizationId=${encodeURIComponent(organizationId)}`,
      );
      setState(res);
      if (!selectedStudentId && res.students[0]) setSelectedStudentId(res.students[0].id);
    } catch {
      // handled cleanly
    }
  }

  useEffect(() => {
    loadState();
  }, [organizationId]);

  useEffect(() => {
    const sid = selectedStudentId || state.students[0]?.id;
    if (!sid) {
      setPassport(null);
      return;
    }
    let cancelled = false;
    apiFetch<{ passport: StudentEducativePassport }>(
      `/api/phase3/tutor/students/${encodeURIComponent(sid)}/passport?organizationId=${encodeURIComponent(organizationId)}`,
      { skipConfirm: true },
    )
      .then((res) => {
        if (!cancelled) setPassport(res.passport || null);
      })
      .catch(() => {
        if (!cancelled) setPassport(null);
      });
    return () => {
      cancelled = true;
    };
  }, [organizationId, selectedStudentId, state.students.length, state.tutorSessions.length]);

  useEffect(() => {
    if (!timerRunning) return;
    const id = window.setInterval(() => {
      setTimerRemainingSec((prev) => {
        if (prev <= 1) {
          setTimerRunning(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning]);

  function selectTimerPreset(min: number) {
    setTimerRunning(false);
    setTimerPresetMin(min);
    setTimerRemainingSec(min * 60);
  }

  const timerDisplay = `${String(Math.floor(timerRemainingSec / 60)).padStart(2, '0')}:${String(
    timerRemainingSec % 60,
  ).padStart(2, '0')}`;

  const activeStudent =
    state.students.find((s) => s.id === selectedStudentId) || state.students[0] || null;
  const activeSession =
    state.tutorSessions.find((s) => s.id === activeSessionId) ||
    state.tutorSessions.find((s) => s.studentId === activeStudent?.id && s.mode === mode) ||
    null;
  const studentNotes = (state.parentNotes || []).filter((n) => n.studentId === activeStudent?.id);

  async function handleCreateStudent(e: React.FormEvent) {
    e.preventDefault();
    if (!fullName.trim()) return;
    setError(null);
    try {
      const res = await apiFetch<{ student: StudentProfile }>('/api/phase3/tutor/students', {
        method: 'POST',
        body: JSON.stringify({
          organizationId,
          fullName: fullName.trim(),
          country,
          curriculum,
          gradeLevel,
          isMinor,
          parentSupervisionEnabled: parentSupervision,
        }),
      });
      setFullName('');
      await loadState();
      setSelectedStudentId(res.student.id);
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Impossible de créer le profil élève.');
    }
  }

  async function handleSendTurn(e: React.FormEvent) {
    e.preventDefault();
    if (!activeStudent || (!prompt.trim() && !exerciseFile)) return;
    setLoading(true);
    setError(null);
    try {
      let res: { session: TutorSession };
      if (exerciseFile) {
        const fd = new FormData();
        fd.append('organizationId', organizationId);
        if (activeSession?.id) fd.append('sessionId', activeSession.id);
        fd.append('studentId', activeStudent.id);
        fd.append('studentName', activeStudent.fullName);
        fd.append('country', activeStudent.country);
        fd.append('curriculum', activeStudent.curriculum);
        fd.append('gradeLevel', activeStudent.gradeLevel);
        fd.append('isMinor', String(activeStudent.isMinor));
        fd.append('subject', subject);
        fd.append('topic', topic);
        fd.append('mode', mode);
        fd.append('history', JSON.stringify(activeSession?.messages || []));
        fd.append('message', prompt.trim() || 'Analyse cet exercice et guide-moi étape par étape.');
        fd.append('language', language);
        fd.append('file', exerciseFile);

        res = await apiFetch<{ session: TutorSession }>('/api/phase3/tutor/message', {
          method: 'POST',
          body: fd,
          confirmTitle: 'Envoyer l’exercice et le fichier au répétiteur',
          confirmDescription: `Confirmez l’envoi de votre demande avec la pièce jointe « ${exerciseFile.name} ».`,
        });
      } else {
        res = await apiFetch<{ session: TutorSession }>('/api/phase3/tutor/message', {
          method: 'POST',
          body: JSON.stringify({
            organizationId,
            sessionId: activeSession?.id,
            studentId: activeStudent.id,
            studentName: activeStudent.fullName,
            country: activeStudent.country,
            curriculum: activeStudent.curriculum,
            gradeLevel: activeStudent.gradeLevel,
            isMinor: activeStudent.isMinor,
            subject,
            topic,
            mode,
            history: activeSession?.messages || [],
            message: prompt.trim(),
            language,
          }),
        });
      }
      setPrompt('');
      setExerciseFile(null);
      setActiveSessionId(res.session.id);
      await loadState();
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Erreur lors de la réponse du répétiteur.');
    } finally {
      setLoading(false);
    }
  }

  async function handleTutorGenerateHdImage(msgIdx: number, messageId?: string) {
    if (!activeSession || delegationBusyIdx !== null) return;
    setDelegationBusyIdx(msgIdx);
    setError(null);
    try {
      const res = await apiFetch<{ session: TutorSession }>(
        `/api/phase3/tutor/sessions/${encodeURIComponent(activeSession.id)}/hd-image`,
        {
          method: 'POST',
          body: JSON.stringify({
            organizationId,
            messageId,
            messageIndex: msgIdx,
          }),
          confirmTitle: 'Générer l’illustration HD',
          confirmDescription:
            'Notre Studio Graphique IA va générer l’illustration photoréaliste haute définition (2 crédits).',
          successMessage: 'Illustration HD générée pour ce cours.',
        },
      );
      setState((prev) => ({
        ...prev,
        tutorSessions: prev.tutorSessions.map((s) =>
          s.id === res.session.id ? res.session : s,
        ),
      }));
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Impossible de générer l’image HD.');
    } finally {
      setDelegationBusyIdx(null);
    }
  }

  async function handleTutorResolveDelegation(
    msgIdx: number,
    decision: 'execute_code' | 'theory_only',
    messageId?: string,
  ) {
    if (!activeSession || delegationBusyIdx !== null) return;
    setDelegationBusyIdx(msgIdx);
    setError(null);
    try {
      const res = await apiFetch<{ session: TutorSession }>(
        `/api/phase3/tutor/sessions/${encodeURIComponent(activeSession.id)}/resolve-delegation`,
        {
          method: 'POST',
          skipConfirm: true,
          body: JSON.stringify({
            organizationId,
            messageId,
            messageIndex: msgIdx,
            decision,
            language,
          }),
        },
      );
      setState((prev) => ({
        ...prev,
        tutorSessions: prev.tutorSessions.map((s) =>
          s.id === res.session.id ? res.session : s,
        ),
      }));
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Impossible de traiter votre choix.');
    } finally {
      setDelegationBusyIdx(null);
    }
  }

  async function handleSpeakMessage(text: string, idx: number) {
    setSpeakingIndex(idx);
    setError(null);
    try {
      const res = await apiFetch<{ audioBase64: string; mimeType: string }>('/api/phase3/tutor/tts', {
        method: 'POST',
        body: JSON.stringify({ organizationId, text }),
      });
      const audio = new Audio(`data:${res.mimeType};base64,${res.audioBase64}`);
      audio.onended = () => setSpeakingIndex(null);
      await audio.play();
    } catch (err: any) {
      setSpeakingIndex(null);
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Lecture audio indisponible.');
    }
  }

  async function transcribeAudioBlob(blob: Blob, filename: string) {
    setTranscribing(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.append('organizationId', organizationId);
      fd.append('audio', blob, filename);
      const json = await apiFetch<{ transcript?: string }>('/api/phase3/tutor/transcribe', {
        method: 'POST',
        body: fd,
        confirmTitle: 'Transcrire la dictée vocale',
        confirmDescription: 'Confirmez l’envoi de votre enregistrement audio pour transcription.',
        successMessage: 'Dictée vocale transcrite.',
      });
      const transcript = json.transcript;
      if (transcript) {
        setPrompt((prev) => (prev ? `${prev} ${transcript}` : transcript));
      }
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Impossible de transcrire la dictée vocale.');
    } finally {
      setTranscribing(false);
    }
  }

  async function handleToggleRecording() {
    if (recording && mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      setRecording(false);
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Microphone non pris en charge par ce navigateur.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      audioChunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(audioChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        transcribeAudioBlob(blob, 'dictee.webm');
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch {
      setError('Accès au microphone refusé.');
    }
  }

  async function handleSaveParentNote(e: React.FormEvent) {
    e.preventDefault();
    if (!activeStudent || !parentNoteText.trim()) return;
    setSavingNote(true);
    setError(null);
    try {
      await apiFetch('/api/phase3/tutor/parent-notes', {
        method: 'POST',
        body: JSON.stringify({
          organizationId,
          studentId: activeStudent.id,
          authorName: parentAuthor.trim() || 'Parent / Tuteur',
          note: parentNoteText.trim(),
        }),
      });
      setParentNoteText('');
      await loadState();
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Erreur enregistrement note parentale.');
    } finally {
      setSavingNote(false);
    }
  }

  async function handleGenerateQuiz() {
    if (!activeStudent) return;
    setLoading(true);
    setError(null);
    setQuizAnswers({});
    setQuizSubmitted(false);
    try {
      const res = await apiFetch<{ questions: AdaptiveQuizQuestion[] }>('/api/phase3/tutor/quiz', {
        method: 'POST',
        body: JSON.stringify({
          organizationId,
          country: activeStudent.country,
          gradeLevel: activeStudent.gradeLevel,
          subject,
          topic,
          language,
        }),
      });
      setQuizQuestions(res.questions || []);
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Impossible de générer le quiz.');
    } finally {
      setLoading(false);
    }
  }

  async function handleExportRevisionSheet(format: 'pdf' | 'docx') {
    if (!activeSession) return;
    setError(null);
    try {
      const url = `/api/phase3/tutor/sessions/${encodeURIComponent(
        activeSession.id,
      )}/export?organizationId=${encodeURIComponent(organizationId)}&format=${format}`;
      await downloadAuthenticatedBinary(
        url,
        `fiche-revision-${subject.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.${format}`,
      );
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Erreur export fiche de révision.');
    }
  }

  async function handleToggleConsentLink(classId: string, currentlyConsented: boolean) {
    if (!activeStudent) return;
    try {
      await apiFetch('/api/phase3/tutor-teacher-link', {
        method: 'POST',
        body: JSON.stringify({
          organizationId,
          studentId: activeStudent.id,
          classId,
          consentGranted: !currentlyConsented,
        }),
      });
      await loadState();
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Erreur mise à jour autorisation.');
    }
  }

  const quizCorrectCount = quizQuestions.filter((q, idx) => quizAnswers[idx] === q.correctIndex).length;

  return (
    <div className="space-y-8 studio-enter">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
            {uiMode === 'simple'
              ? 'Répétiteur scolaire & explication pédagogique des cours'
              : 'Cahier de Bord Pédagogique · Explication des Cours & Socratique'}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Explication pédagogique des cours étape par étape sans livrer la réponse brute, photo/PDF d’exercices, synthèse vocale, minuterie d’examen, suivi parental et exports PDF/Word.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600 dark:text-slate-400 font-mono-tabular shrink-0">
          {onBackToDesk && (
            <button
              type="button"
              onClick={onBackToDesk}
              className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 font-sans font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Retour au Bureau & Chat IA
            </button>
          )}
          <span>{state.students.length} élève(s)</span>
          <span aria-hidden="true">·</span>
          <span>{state.tutorSessions.length} séance(s)</span>
          {activeStudent?.isMinor && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1 font-sans font-medium">
                <ShieldCheck className="w-4 h-4" /> Protection mineurs active
              </span>
            </>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Control Column */}
        <div className="lg:col-span-4 space-y-5">
          <form
            onSubmit={handleCreateStudent}
            className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3"
          >
            <div className="flex items-center gap-2">
              <GraduationCap className="w-5 h-5 text-sky-700 dark:text-sky-400" />
              <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                Profil élève / étudiant
              </h2>
            </div>
            {state.students.length > 0 && (
              <select
                value={activeStudent?.id || ''}
                onChange={(e) => {
                  setSelectedStudentId(e.target.value);
                  setActiveSessionId(undefined);
                }}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              >
                {state.students.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.fullName} · {s.gradeLevel} ({s.country})
                  </option>
                ))}
              </select>
            )}
            <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Nom de l’élève"
                className="col-span-2 px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
              <input
                type="text"
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                placeholder="Pays (FR, BJ, SN...)"
                className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
              <input
                type="text"
                value={gradeLevel}
                onChange={(e) => setGradeLevel(e.target.value)}
                placeholder="Niveau (3e, Terminale, L1...)"
                className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
              <input
                type="text"
                value={curriculum}
                onChange={(e) => setCurriculum(e.target.value)}
                placeholder="Programme officiel"
                className="col-span-2 px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
              <label className="inline-flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={isMinor}
                  onChange={(e) => setIsMinor(e.target.checked)}
                />
                Protection mineur
              </label>
              <label className="inline-flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={parentSupervision}
                  onChange={(e) => setParentSupervision(e.target.checked)}
                />
                Contrôle parental
              </label>
            </div>
            <button
              type="submit"
              disabled={!fullName.trim()}
              className="w-full px-3 py-2 text-xs font-medium rounded-lg bg-sky-700 hover:bg-sky-800 disabled:opacity-50 text-white"
            >
              Créer le profil élève
            </button>

            {activeStudent && state.classes.length > 0 && (
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200">
                  <Link2 className="w-3.5 h-3.5 text-sky-700 dark:text-sky-400" />
                  Liaison consentie avec l’enseignant
                </div>
                {state.classes.map((cls) => {
                  const link = state.links.find(
                    (l) => l.studentId === activeStudent.id && l.classId === cls.id,
                  );
                  const granted = Boolean(link?.consentGranted);
                  return (
                    <div key={cls.id} className="flex items-center justify-between text-xs">
                      <span className="text-slate-600 dark:text-slate-400">
                        {cls.name} ({cls.subject})
                      </span>
                      <button
                        type="button"
                        onClick={() => handleToggleConsentLink(cls.id, granted)}
                        className={`px-2.5 py-1 rounded-md font-medium ${
                          granted
                            ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300'
                            : 'border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {granted ? 'Partage autorisé' : 'Autoriser'}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </form>

          {/* Exam Countdown Timer */}
          <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
                <Clock className="w-4 h-4 text-sky-700 dark:text-sky-400" />
                Mode examen chronométré
              </span>
              <span className="text-xl font-bold font-mono-tabular text-slate-900 dark:text-slate-100">
                {timerDisplay}
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              {[15, 25, 45].map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => selectTimerPreset(m)}
                  className={`px-2.5 py-1 text-xs rounded-md border font-mono-tabular ${
                    timerPresetMin === m
                      ? 'border-sky-600 bg-sky-50 dark:bg-sky-950/40 font-semibold text-sky-800 dark:text-sky-300'
                      : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {m} min
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  const willRun = !timerRunning;
                  void confirmAndRunAction(
                    {
                      title: willRun ? 'Démarrer le chronomètre d’examen' : 'Mettre le chronomètre en pause',
                      description: willRun
                        ? `Confirmez le lancement de la minuterie (${timerPresetMin} min).`
                        : 'Confirmez la mise en pause du chronomètre d’examen.',
                      successMessage: willRun ? 'Chronomètre démarré.' : 'Chronomètre mis en pause.',
                    },
                    () => setTimerRunning(willRun),
                  );
                }}
                className="ml-auto px-3 py-1 text-xs rounded-md bg-sky-700 text-white inline-flex items-center gap-1"
              >
                {timerRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                {timerRunning ? 'Pause' : 'Démarrer'}
              </button>
              <button
                type="button"
                onClick={() => {
                  void confirmAndRunAction(
                    {
                      title: 'Réinitialiser le chronomètre',
                      description: `Confirmez la remise à zéro sur ${timerPresetMin} min.`,
                      successMessage: 'Chronomètre réinitialisé.',
                    },
                    () => selectTimerPreset(timerPresetMin),
                  );
                }}
                aria-label="Réinitialiser minuteur"
                className="px-2.5 py-1 text-xs rounded-md border border-slate-300 dark:border-slate-700 inline-flex items-center text-slate-700 dark:text-slate-300"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {activeStudent && (
            <form
              onSubmit={handleSaveParentNote}
              className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3"
            >
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Journal de suivi parental · {activeStudent.fullName}
              </h3>
              <input
                type="text"
                value={parentAuthor}
                onChange={(e) => setParentAuthor(e.target.value)}
                placeholder="Parent / Tuteur"
                className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
              <textarea
                rows={2}
                value={parentNoteText}
                onChange={(e) => setParentNoteText(e.target.value)}
                placeholder="Consigne ou observation parentale..."
                className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
              <button
                type="submit"
                disabled={savingNote || !parentNoteText.trim()}
                className="w-full py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200"
              >
                Enregistrer la note parentale
              </button>
              {studentNotes.length > 0 && (
                <div className="space-y-1.5 pt-2 border-t border-slate-100 dark:border-slate-800 max-h-36 overflow-y-auto">
                  {studentNotes.map((n) => (
                    <div key={n.id} className="text-xs text-slate-600 dark:text-slate-300">
                      <span className="font-semibold">{n.authorName} :</span> {n.note}
                    </div>
                  ))}
                </div>
              )}
            </form>
          )}

          {activeStudent && passport && (
            <div className="p-5 rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/40 dark:bg-emerald-950/20 space-y-3 text-xs">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-semibold text-slate-900 dark:text-slate-100 inline-flex items-center gap-1.5">
                    <Award className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                    Passeport Éducatif Vérifiable
                  </div>
                  <div className="font-mono-tabular text-[11px] text-emerald-800 dark:text-emerald-300 mt-0.5">
                    Code : {passport.verificationCode} · Moy. {passport.averageMasteryPercent}%
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    void downloadAuthenticatedBinary(
                      `/api/phase3/tutor/students/${encodeURIComponent(activeStudent.id)}/passport.pdf?organizationId=${encodeURIComponent(organizationId)}`,
                      `passeport-educatif-${activeStudent.fullName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.pdf`,
                    );
                  }}
                  className="px-2.5 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-semibold inline-flex items-center gap-1 shrink-0"
                >
                  <Download className="w-3.5 h-3.5" /> PDF Scellé
                </button>
              </div>
              <div className="space-y-2">
                {passport.subjects.map((sub) => (
                  <div
                    key={sub.subject}
                    className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        {sub.subject}
                      </span>
                      <span className="font-mono-tabular text-[11px] text-sky-700 dark:text-sky-400">
                        {sub.badge} · {sub.masteryPercent}%
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full bg-emerald-600 rounded-full"
                        style={{ width: `${sub.masteryPercent}%` }}
                      />
                    </div>
                    {sub.topicsCovered.length > 0 && (
                      <div className="text-[11px] text-slate-500 truncate">
                        Notions : {sub.topicsCovered.join(', ')}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Interactive Pedagogical Stage */}
        <div className="lg:col-span-8 p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-5">
          {!activeStudent ? (
            <div className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
              Créez un profil élève à gauche pour démarrer l’explication pédagogique des cours, un quiz adaptatif ou un exposé sourcé.
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
                <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
                  {[
                    { id: 'socratic' as const, label: 'Explication pédagogique des cours' },
                    { id: 'quiz' as const, label: 'Quiz adaptatif' },
                    { id: 'research_outline' as const, label: 'Exposé sourcé' },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setMode(tab.id)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                        mode === tab.id
                          ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {activeStudent.fullName} · {activeStudent.gradeLevel}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Matière"
                  className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
                <input
                  type="text"
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  placeholder="Chapitre ou notion de cours"
                  className="px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </div>

              {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}

              {mode === 'quiz' ? (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setMode('socratic')}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-300 hover:text-sky-600 hover:border-sky-400 transition-colors shadow-2xs"
                      >
                        <ArrowLeft className="w-3.5 h-3.5" />
                        Retour à l’explication de cours
                      </button>
                      <button
                        type="button"
                        onClick={handleGenerateQuiz}
                        disabled={loading}
                        className="px-4 py-1.5 text-xs font-medium rounded-lg bg-sky-700 hover:bg-sky-800 text-white inline-flex items-center gap-2"
                      >
                        {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <BookOpen className="w-4 h-4" />}
                        Générer un quiz ({activeStudent.gradeLevel})
                      </button>
                    </div>
                    {quizSubmitted && quizQuestions.length > 0 && (
                      <span className="text-sm font-semibold font-mono-tabular text-slate-900 dark:text-slate-100">
                        Maîtrise : {quizCorrectCount} / {quizQuestions.length}
                      </span>
                    )}
                  </div>

                  {quizQuestions.map((q, qIdx) => (
                    <div
                      key={qIdx}
                      className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2 text-sm"
                    >
                      <div className="font-medium text-slate-900 dark:text-slate-100">
                        {qIdx + 1}. {q.question}
                      </div>
                      <div className="space-y-1.5">
                        {q.choices.map((choice, cIdx) => {
                          const picked = quizAnswers[qIdx] === cIdx;
                          const isCorrect = q.correctIndex === cIdx;
                          return (
                            <button
                              key={cIdx}
                              type="button"
                              onClick={() =>
                                setQuizAnswers((prev) => ({ ...prev, [qIdx]: cIdx }))
                              }
                              className={`w-full text-left px-3 py-2 rounded-lg border text-xs transition-colors ${
                                quizSubmitted && isCorrect
                                  ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200'
                                  : picked
                                    ? 'border-sky-600 bg-sky-50 dark:bg-sky-950/30 text-slate-900 dark:text-slate-100'
                                    : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                              }`}
                            >
                              {choice}
                            </button>
                          );
                        })}
                      </div>
                      {quizSubmitted && (
                        <p className="text-xs text-slate-600 dark:text-slate-400 pt-1">
                          Explication : {q.explanation}
                        </p>
                      )}
                    </div>
                  ))}

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                    {quizQuestions.length > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          void confirmAndRunAction(
                            {
                              title: 'Vérifier et corriger le quiz',
                              description: 'Confirmez la soumission de vos réponses pour afficher le score et les explications.',
                              successMessage: 'Quiz corrigé avec explications détaillées.',
                            },
                            () => setQuizSubmitted(true),
                          )
                        }
                        className="px-4 py-2 text-xs font-medium rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900"
                      >
                        Vérifier mes réponses
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setMode('socratic')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-300 hover:text-sky-600 hover:border-sky-400 transition-colors"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      Retour à l’explication de cours
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="max-h-[380px] overflow-y-auto space-y-3 p-4 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                    {!activeSession || activeSession.messages.length === 0 ? (
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {mode === 'socratic'
                          ? 'Posez une question de cours ou joignez la photo/PDF de votre exercice : le répétiteur explique le cours pas à pas et vous guide vers la solution.'
                          : 'Indiquez votre sujet d’exposé : le répétiteur génère un plan structuré et des pistes de sources à vérifier.'}
                      </p>
                    ) : (
                      activeSession.messages.map((msg, i) => (
                        <div
                          key={i}
                          className={`p-3.5 rounded-lg text-sm whitespace-pre-line ${
                            msg.role === 'student'
                              ? 'bg-sky-700 text-white ml-8'
                              : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 mr-8 text-slate-800 dark:text-slate-200'
                          }`}
                        >
                          {msg.imageAttachmentName && (
                            <div className="text-[11px] opacity-80 mb-1">
                              Pièce jointe : {msg.imageAttachmentName}
                            </div>
                          )}
                          <div>{msg.content}</div>
                          {msg.role === 'tutor' && msg.smartDelegation && (
                            <SmartDelegationCard
                              smartDelegation={msg.smartDelegation}
                              deliverableFiles={msg.deliverableFiles}
                              busy={delegationBusyIdx === i}
                              onGenerateHdImage={() =>
                                void handleTutorGenerateHdImage(i, msg.id)
                              }
                              onResolveCodeDelegation={(decision) =>
                                void handleTutorResolveDelegation(i, decision, msg.id)
                              }
                            />
                          )}
                          {msg.role === 'tutor' &&
                            msg.deliverableFiles &&
                            msg.deliverableFiles.length > 0 && (
                              <div className="mt-2 flex flex-wrap gap-2">
                                {msg.deliverableFiles.map((df) => (
                                  <a
                                    key={df.id}
                                    href={df.downloadUrl}
                                    download={df.filename}
                                    className="px-2.5 py-1 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-[11px] font-semibold inline-flex items-center gap-1"
                                  >
                                    <Download className="w-3 h-3" />
                                    {df.filename}
                                  </a>
                                ))}
                              </div>
                            )}
                          {msg.role === 'tutor' && (
                            <button
                              type="button"
                              onClick={() => handleSpeakMessage(msg.content, i)}
                              disabled={speakingIndex === i}
                              className="mt-2 px-2 py-1 text-[11px] rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1 text-slate-600 dark:text-slate-300"
                            >
                              <Volume2 className="w-3 h-3" />
                              {speakingIndex === i ? 'Lecture...' : 'Écouter'}
                            </button>
                          )}
                        </div>
                      ))
                    )}
                  </div>

                  {activeSession && (
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
                      <span className="inline-flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                        Prochaine révision espacée :{' '}
                        <span className="font-mono-tabular">
                          {activeSession.nextReviewAt
                            ? new Date(activeSession.nextReviewAt).toLocaleDateString('fr-FR')
                            : 'Planifiée'}
                        </span>
                      </span>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => handleExportRevisionSheet('pdf')}
                          className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 font-medium text-slate-800 dark:text-slate-200"
                        >
                          <Download className="w-3.5 h-3.5" /> Fiche PDF
                        </button>
                        <button
                          type="button"
                          onClick={() => handleExportRevisionSheet('docx')}
                          className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 font-medium text-slate-800 dark:text-slate-200"
                        >
                          <Download className="w-3.5 h-3.5" /> Word (.docx)
                        </button>
                      </div>
                    </div>
                  )}

                  <form onSubmit={handleSendTurn} className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <label className="px-2.5 py-1.5 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 cursor-pointer inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                        <Paperclip className="w-3.5 h-3.5" />
                        <span>{exerciseFile ? exerciseFile.name : 'Joindre photo / PDF exercice'}</span>
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp,application/pdf"
                          onChange={(e) => setExerciseFile(e.target.files?.[0] || null)}
                          className="sr-only"
                        />
                      </label>
                      <button
                        type="button"
                        onClick={handleToggleRecording}
                        disabled={transcribing}
                        className={`px-2.5 py-1.5 rounded-lg border inline-flex items-center gap-1.5 ${
                          recording
                            ? 'border-red-600 bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300'
                            : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {recording ? <Square className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                        {recording ? 'Arrêter dictée' : transcribing ? 'Transcription...' : 'Dicter'}
                      </button>
                    </div>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={prompt}
                        onChange={(e) => setPrompt(e.target.value)}
                        placeholder={
                          mode === 'socratic'
                            ? 'Demandez une explication du cours ou expliquez votre raisonnement...'
                            : 'Précisez le sujet et la durée de votre exposé...'
                        }
                        className="flex-1 px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                      />
                      <button
                        type="submit"
                        disabled={loading || (!prompt.trim() && !exerciseFile)}
                        className="px-4 py-2.5 text-sm font-medium rounded-lg bg-sky-700 hover:bg-sky-800 disabled:opacity-50 text-white inline-flex items-center gap-2 whitespace-nowrap"
                      >
                        {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                        Envoyer
                      </button>
                    </div>
                  </form>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
