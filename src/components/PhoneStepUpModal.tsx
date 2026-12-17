import React, { useState } from 'react';
import { CheckCircle2, Loader2, Lock, Phone, ShieldCheck, X } from 'lucide-react';
import { apiFetch, isActionCancelled } from '../lib/supabaseClient';

interface PhoneStepUpModalProps {
  open: boolean;
  organizationId: string;
  reason?: string | null;
  onClose: () => void;
  onVerified: (message: string) => Promise<void> | void;
}

export const PhoneStepUpModal: React.FC<PhoneStepUpModalProps> = ({
  open,
  organizationId,
  reason,
  onClose,
  onVerified,
}) => {
  const [phoneNumber, setPhoneNumber] = useState('');
  const [challengeId, setChallengeId] = useState<string | null>(null);
  const [maskedPhone, setMaskedPhone] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [previewCode, setPreviewCode] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  if (!open) return null;

  async function handleRequestSms(e: React.FormEvent) {
    e.preventDefault();
    if (!phoneNumber.trim() || busy) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await apiFetch<{
        challengeId: string;
        maskedPhone: string;
        expiresInMinutes: number;
        deliveryMode: string;
        previewCode?: string;
      }>('/api/phase711/free-tier/phone-otp/request', {
        method: 'POST',
        skipConfirm: true,
        body: JSON.stringify({
          organizationId,
          phoneNumber: phoneNumber.trim(),
        }),
      });
      setChallengeId(res.challengeId);
      setMaskedPhone(res.maskedPhone);
      setPreviewCode(res.previewCode || null);
      setNotice(
        res.previewCode
          ? `Code de vérification généré (mode prévisualisation) pour ${res.maskedPhone}.`
          : `Code SMS envoyé par Twilio vers ${res.maskedPhone} (valable ${res.expiresInMinutes} min).`,
      );
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Impossible d’envoyer le code SMS.');
    } finally {
      setBusy(false);
    }
  }

  async function handleVerifyCode(e: React.FormEvent) {
    e.preventDefault();
    if (!challengeId || !code.trim() || busy) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await apiFetch<{
        verified: boolean;
        maskedPhone: string;
        message: string;
      }>('/api/phase711/free-tier/phone-otp/verify', {
        method: 'POST',
        skipConfirm: true,
        body: JSON.stringify({
          organizationId,
          challengeId,
          code: code.trim(),
          phoneNumber: phoneNumber.trim(),
        }),
      });
      await onVerified(res.message);
      setChallengeId(null);
      setCode('');
      setPreviewCode(null);
      onClose();
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Code SMS incorrect ou expiré.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-sky-100 dark:bg-sky-950/50 text-sky-700 dark:text-sky-400 flex items-center justify-center">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-display font-bold text-slate-900 dark:text-slate-100">
                Vérification Mobile SMS (Twilio OTP)
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Protection de la capacité gratuite partagée
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
            aria-label="Fermer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs">
          <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
            {reason ||
              'Confirmez votre numéro de téléphone mobile réel par SMS (code unique Twilio) pour débloquer et sécuriser votre accès gratuit Découverte.'}
          </p>

          {error && (
            <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300">
              {error}
            </div>
          )}

          {notice && (
            <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-200 space-y-1">
              <p>{notice}</p>
              {previewCode && (
                <p className="font-mono-tabular font-bold">
                  Code prévisualisation : {previewCode}
                </p>
              )}
            </div>
          )}

          {!challengeId ? (
            <form onSubmit={handleRequestSms} className="space-y-3">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Numéro mobile (format international)
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="tel"
                    required
                    value={phoneNumber}
                    onChange={(e) => setPhoneNumber(e.target.value)}
                    placeholder="+229 01 90 00 00 00 ou +33 6 12 34 56 78"
                    className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-tabular text-xs"
                  />
                </div>
                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                  Numéros mobiles réels uniquement (les numéros virtuels/VoIP jetables sont refusés).
                </p>
              </div>
              <button
                type="submit"
                disabled={busy}
                className="w-full py-2.5 px-4 rounded-xl bg-sky-700 hover:bg-sky-800 text-white font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Phone className="w-4 h-4" />}
                <span>Recevoir le code SMS Twilio</span>
              </button>
            </form>
          ) : (
            <form onSubmit={handleVerifyCode} className="space-y-3">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Code à 6 chiffres reçu sur {maskedPhone}
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    inputMode="numeric"
                    autoFocus
                    required
                    maxLength={8}
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    placeholder="123456"
                    className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-tabular text-sm tracking-widest"
                  />
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setChallengeId(null);
                    setCode('');
                    setError(null);
                  }}
                  className="px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 font-medium"
                >
                  Changer de numéro
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="flex-1 py-2.5 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  {busy ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4" />
                  )}
                  <span>Valider & Débloquer</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
