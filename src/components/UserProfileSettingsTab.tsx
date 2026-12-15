import React, { useEffect, useState } from 'react';
import {
  Bell,
  Camera,
  CheckCircle2,
  Eye,
  EyeOff,
  Fingerprint,
  Key,
  KeyRound,
  Lock,
  Mail,
  Phone,
  Save,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  User,
} from 'lucide-react';
import type { UserProfileDetails } from '../shared/types';
import { apiFetch, isActionCancelled } from '../lib/supabaseClient';
import { CountrySelect } from './CountrySelect';

import avAfrica from '../assets/images/avatar_africa_executive_1797195324855.jpg';
import avAmericas from '../assets/images/avatar_americas_director_1797195323988.jpg';
import avEurope from '../assets/images/avatar_europe_strategist_1797195324285.jpg';
import avAsia from '../assets/images/avatar_asia_engineer_1797195323665.jpg';
import avExecClassic from '../assets/images/avatar_exec_classic_1797192275768.jpg';
import avCreativeStudio from '../assets/images/avatar_creative_studio_1797192275289.jpg';
import avTutorPedagogy from '../assets/images/avatar_tutor_pedagogy_1797192276921.jpg';
import avFinanceAdvisor from '../assets/images/avatar_3d_finance_advisor_1797252029404.jpg';
import avMedicalDoctor from '../assets/images/avatar_3d_medical_doctor_1797252029963.jpg';

interface UserProfileSettingsTabProps {
  currentEmail: string;
  onProfileUpdated?: (profile: UserProfileDetails) => void;
}

const AVATAR_PRESETS = [
  { id: 'av-1', url: avAfrica, label: 'Direction Afrique' },
  { id: 'av-2', url: avAmericas, label: 'Direction Amériques' },
  { id: 'av-3', url: avEurope, label: 'Stratège Europe' },
  { id: 'av-4', url: avAsia, label: 'Ingénieur Asie' },
  { id: 'av-5', url: avExecClassic, label: 'Direction Générale' },
  { id: 'av-6', url: avCreativeStudio, label: 'Directeur Créatif' },
  { id: 'av-7', url: avTutorPedagogy, label: 'Pédagogue IA' },
  { id: 'av-8', url: avFinanceAdvisor, label: 'Expert Finance 3D' },
  { id: 'av-9', url: avMedicalDoctor, label: 'Santé & Conseil 3D' },
];

export const UserProfileSettingsTab: React.FC<UserProfileSettingsTabProps> = ({
  currentEmail,
  onProfileUpdated,
}) => {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [profile, setProfile] = useState<UserProfileDetails>({
    id: '',
    email: currentEmail,
    fullName: '',
    phone: '',
    jobTitle: '',
    avatarUrl: AVATAR_PRESETS[0].url,
    country: 'FR',
    city: '',
    bio: '',
    companyName: '',
    notifyMissions: true,
    notifySecurity: true,
    notifyApprovals: true,
  });

  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Password change state
  const [showPasswordSection, setShowPasswordSection] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [passwordBusy, setPasswordBusy] = useState(false);
  const [passwordNotice, setPasswordNotice] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  // WebAuthn / FIDO2 security keys state
  const [webAuthnBusy, setWebAuthnBusy] = useState(false);
  const [webAuthnNotice, setWebAuthnNotice] = useState<string | null>(null);

  async function loadProfile() {
    setLoading(true);
    try {
      const res = await apiFetch<{ profile: UserProfileDetails }>('/api/user/profile');
      if (res.profile) {
        setProfile(res.profile);
      }
    } catch {
      // non blocking
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadProfile();
  }, [currentEmail]);

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    if (!profile.fullName.trim()) {
      setError('Veuillez renseigner votre nom complet.');
      return;
    }
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const res = await apiFetch<{ profile: UserProfileDetails; message: string }>('/api/user/profile', {
        method: 'PATCH',
        body: JSON.stringify(profile),
      });
      setProfile(res.profile);
      setNotice(res.message || 'Profil mis à jour avec succès.');
      onProfileUpdated?.(res.profile);
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setError(err?.message || 'Erreur lors de la sauvegarde du profil.');
    } finally {
      setSaving(false);
    }
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    if (!newPassword || newPassword.length < 6) {
      setPasswordError('Le nouveau mot de passe doit comporter au moins 6 caractères.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('La confirmation du mot de passe ne correspond pas.');
      return;
    }
    setPasswordBusy(true);
    setPasswordError(null);
    setPasswordNotice(null);
    try {
      const res = await apiFetch<{ ok: boolean; message: string }>('/api/user/change-password', {
        method: 'POST',
        body: JSON.stringify({ newPassword }),
      });
      setPasswordNotice(res.message || 'Mot de passe modifié avec succès.');
      setNewPassword('');
      setConfirmPassword('');
      setShowPasswordSection(false);
    } catch (err: any) {
      if (isActionCancelled(err)) return;
      setPasswordError(err?.message || 'Erreur lors du changement de mot de passe.');
    } finally {
      setPasswordBusy(false);
    }
  }

  function handleAvatarFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Veuillez sélectionner un fichier image valide (JPG, PNG, WEBP).');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const size = 256;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
        setProfile((prev) => ({ ...prev, avatarUrl: dataUrl }));
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  }

  async function handleRegisterSecurityKey() {
    if (typeof window === 'undefined' || !window.PublicKeyCredential) {
      setError("Votre navigateur ne prend pas en charge l'API WebAuthn / Clés FIDO2.");
      return;
    }
    setWebAuthnBusy(true);
    setWebAuthnNotice(null);
    setError(null);
    try {
      const challenge = new Uint8Array(32);
      window.crypto.getRandomValues(challenge);
      const userIdBuffer = new Uint8Array(16);
      window.crypto.getRandomValues(userIdBuffer);

      const credential = (await navigator.credentials.create({
        publicKey: {
          challenge,
          rp: {
            name: 'Universal AI Workforce',
            id: window.location.hostname === 'localhost' ? 'localhost' : undefined,
          },
          user: {
            id: userIdBuffer,
            name: profile.email,
            displayName: profile.fullName || profile.email,
          },
          pubKeyCredParams: [
            { type: 'public-key', alg: -7 },
            { type: 'public-key', alg: -257 },
          ],
          authenticatorSelection: {
            authenticatorAttachment: 'cross-platform',
            userVerification: 'preferred',
          },
          timeout: 60000,
          attestation: 'none',
        },
      })) as PublicKeyCredential | null;

      if (credential) {
        const keyId = credential.id;
        const newKey = {
          id: keyId,
          label: `Clé FIDO2 / YubiKey (${keyId.slice(0, 8)}...)`,
          registeredAt: new Date().toISOString(),
          type: 'fido2',
        };
        const currentKeys = profile.securityKeys || [];
        const nextKeys = [...currentKeys, newKey];
        await apiFetch('/api/user/profile', {
          method: 'PATCH',
          body: JSON.stringify({ securityKeys: nextKeys }),
        });
        setProfile((prev) => ({ ...prev, securityKeys: nextKeys }));
        setWebAuthnNotice('Clé de sécurité physique FIDO2 / WebAuthn enregistrée avec succès.');
      }
    } catch (err: any) {
      if (err?.name === 'NotAllowedError') {
        setError('Enregistrement de la clé annulé ou délai expiré.');
      } else {
        setError(err?.message || 'Erreur lors de la détection de la clé de sécurité.');
      }
    } finally {
      setWebAuthnBusy(false);
    }
  }

  async function handleRemoveSecurityKey(keyId: string) {
    const nextKeys = (profile.securityKeys || []).filter((k) => k.id !== keyId);
    setWebAuthnBusy(true);
    try {
      await apiFetch('/api/user/profile', {
        method: 'PATCH',
        body: JSON.stringify({ securityKeys: nextKeys }),
      });
      setProfile((prev) => ({ ...prev, securityKeys: nextKeys }));
      setWebAuthnNotice('Clé de sécurité révoquée.');
    } catch (err: any) {
      setError(err?.message || 'Erreur révocation clé.');
    } finally {
      setWebAuthnBusy(false);
    }
  }

  async function handleTestSecurityKey() {
    if (typeof window === 'undefined' || !window.PublicKeyCredential) {
      setError("WebAuthn non pris en charge sur ce terminal.");
      return;
    }
    setWebAuthnBusy(true);
    setWebAuthnNotice(null);
    try {
      const challenge = new Uint8Array(32);
      window.crypto.getRandomValues(challenge);
      const assertion = await navigator.credentials.get({
        publicKey: {
          challenge,
          timeout: 60000,
          userVerification: 'preferred',
        },
      });
      if (assertion) {
        setWebAuthnNotice('Test réussi ! Votre clé matérielle a validé le défi biométrique/FIDO2 avec succès.');
      }
    } catch (err: any) {
      if (err?.name !== 'NotAllowedError') {
        setError(err?.message || 'Échec du test de la clé.');
      }
    } finally {
      setWebAuthnBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      {notice && (
        <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs font-semibold text-emerald-800 dark:text-emerald-300 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            <span>{notice}</span>
          </div>
          <button type="button" onClick={() => setNotice(null)} className="text-emerald-600 hover:underline">
            Fermer
          </button>
        </div>
      )}

      {error && (
        <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-xs font-semibold text-red-800 dark:text-red-300 flex items-center justify-between">
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)} className="text-red-600 hover:underline">
            Fermer
          </button>
        </div>
      )}

      <form onSubmit={handleSaveProfile} className="space-y-6">
        {/* Profile Card Header with Avatar Selection */}
        <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-5">
          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-5 pb-5 border-b border-slate-200 dark:border-slate-800">
            <div className="relative group shrink-0">
              <img
                src={profile.avatarUrl || AVATAR_PRESETS[0].url}
                alt={profile.fullName || 'Photo de profil'}
                className="w-24 h-24 rounded-2xl object-cover border-2 border-sky-600/30 dark:border-sky-400/30 shadow-md"
              />
              <div className="absolute inset-0 rounded-2xl bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white text-xs font-semibold pointer-events-none">
                <Camera className="w-5 h-5" />
              </div>
            </div>

            <div className="space-y-1.5 flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-xl font-bold font-display text-slate-900 dark:text-slate-100 truncate">
                  {profile.fullName || 'Votre Nom'}
                </h2>
                {profile.isPlatformAdmin && (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300 border border-sky-300 dark:border-sky-800">
                    Propriétaire / Administrateur
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 font-mono-tabular flex items-center gap-1.5">
                <Mail className="w-3.5 h-3.5 text-slate-400" />
                {profile.email} · Compte vérifié
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                {profile.jobTitle || 'Directeur Général & Fondateur'} — {profile.companyName || 'Mon Organisation'}
              </p>
            </div>
          </div>

          {/* Quick Avatar Selector */}
          <div className="space-y-2">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center justify-between">
              <span>Choisir un avatar de profil prédéfini ou saisir une URL d'image :</span>
              <span className="text-[11px] text-slate-400 font-normal">Formats 3D réalistes & cartoons</span>
            </label>

            <div className="grid grid-cols-5 sm:grid-cols-9 gap-2">
              {AVATAR_PRESETS.map((p) => {
                const isSelected = profile.avatarUrl === p.url;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setProfile((prev) => ({ ...prev, avatarUrl: p.url }))}
                    title={p.label}
                    className={`p-1 rounded-xl border transition-all ${
                      isSelected
                        ? 'border-sky-600 ring-2 ring-sky-500/30 scale-105 bg-sky-50 dark:bg-sky-950'
                        : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <img src={p.url} alt={p.label} className="w-12 h-12 rounded-lg object-cover mx-auto" />
                  </button>
                );
              })}
            </div>

            <div className="pt-1 flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={profile.avatarUrl || ''}
                onChange={(e) => setProfile((prev) => ({ ...prev, avatarUrl: e.target.value }))}
                placeholder="Ou collez une URL d'image personnalisée (https://...)"
                className="flex-1 px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono-tabular"
              />
              <label className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0">
                <Upload className="w-3.5 h-3.5 text-sky-600" />
                <span>Importer photo</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleAvatarFileUpload}
                  className="hidden"
                />
              </label>
            </div>
          </div>
        </div>

        {/* Identity & Contact Fields */}
        <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
          <div className="flex items-center gap-2">
            <User className="w-5 h-5 text-sky-700 dark:text-sky-400" />
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Coordonnées & Informations Professionnelles
            </h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div className="space-y-1">
              <label className="font-semibold text-slate-700 dark:text-slate-300">
                Nom complet (Prénom & Nom) <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                required
                value={profile.fullName}
                onChange={(e) => setProfile((prev) => ({ ...prev, fullName: e.target.value }))}
                placeholder="Ex. : Bernadette Codjia"
                className="w-full px-3 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>

            <div className="space-y-1">
              <label className="font-semibold text-slate-700 dark:text-slate-300">
                Adresse E-mail principale
              </label>
              <input
                type="email"
                disabled
                value={profile.email}
                className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800/50 text-slate-500 font-mono-tabular cursor-not-allowed"
              />
            </div>

            <div className="space-y-1">
              <label className="font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                <Phone className="w-3.5 h-3.5 text-sky-600" /> Numéro WhatsApp / Téléphone direct
              </label>
              <input
                type="tel"
                value={profile.phone || ''}
                onChange={(e) => setProfile((prev) => ({ ...prev, phone: e.target.value }))}
                placeholder="Ex. : +229 97 00 00 00 ou +33 6 12 34 56 78"
                className="w-full px-3 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-tabular"
              />
            </div>

            <div className="space-y-1">
              <label className="font-semibold text-slate-700 dark:text-slate-300">
                Poste ou Titre dans l'entreprise
              </label>
              <input
                type="text"
                value={profile.jobTitle || ''}
                onChange={(e) => setProfile((prev) => ({ ...prev, jobTitle: e.target.value }))}
                placeholder="Ex. : Fondateur & Directeur Général"
                className="w-full px-3 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>

            <div className="space-y-1">
              <label className="font-semibold text-slate-700 dark:text-slate-300">
                Nom de l'entreprise ou structure
              </label>
              <input
                type="text"
                value={profile.companyName || ''}
                onChange={(e) => setProfile((prev) => ({ ...prev, companyName: e.target.value }))}
                placeholder="Ex. : Groupe Genuis Box"
                className="w-full px-3 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>

            <div className="space-y-1">
              <label className="font-semibold text-slate-700 dark:text-slate-300">
                Ville de résidence / Siège
              </label>
              <input
                type="text"
                value={profile.city || ''}
                onChange={(e) => setProfile((prev) => ({ ...prev, city: e.target.value }))}
                placeholder="Ex. : Cotonou / Paris / Abidjan"
                className="w-full px-3 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>

            <div className="sm:col-span-2 space-y-1">
              <label className="font-semibold text-slate-700 dark:text-slate-300">
                Pays d'intervention & fiscalité applicable
              </label>
              <CountrySelect
                value={profile.country || 'FR'}
                onChange={(val) => setProfile((prev) => ({ ...prev, country: val }))}
                showCurrency={false}
                className="w-full px-3 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>

            <div className="sm:col-span-2 space-y-1">
              <label className="font-semibold text-slate-700 dark:text-slate-300">
                Biographie / Présentation synthétique
              </label>
              <textarea
                rows={3}
                value={profile.bio || ''}
                onChange={(e) => setProfile((prev) => ({ ...prev, bio: e.target.value }))}
                placeholder="Décrivez votre rôle, vos objectifs stratégiques et le cadre de pilotage de vos équipes IA..."
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 leading-relaxed"
              />
            </div>
          </div>
        </div>

        {/* Notification Preferences */}
        <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
          <div className="flex items-center gap-2">
            <Bell className="w-5 h-5 text-sky-700 dark:text-sky-400" />
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Préférences de Notification & Alertes
            </h3>
          </div>

          <div className="space-y-3 text-xs">
            <label className="flex items-center justify-between p-3 rounded-lg border border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950 cursor-pointer">
              <div>
                <span className="font-semibold text-slate-900 dark:text-slate-100 block">
                  Alertes des validations de missions
                </span>
                <span className="text-slate-500 text-[11px]">
                  Recevoir une alerte immédiate dès qu’un agent IA sollicite votre approbation humaine.
                </span>
              </div>
              <input
                type="checkbox"
                checked={Boolean(profile.notifyApprovals)}
                onChange={(e) => setProfile((prev) => ({ ...prev, notifyApprovals: e.target.checked }))}
                className="rounded border-slate-300 text-sky-600 focus:ring-sky-500 w-4 h-4"
              />
            </label>

            <label className="flex items-center justify-between p-3 rounded-lg border border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950 cursor-pointer">
              <div>
                <span className="font-semibold text-slate-900 dark:text-slate-100 block">
                  Rapports de fin de mission
                </span>
                <span className="text-slate-500 text-[11px]">
                  Notification et synthèse des livrables générés par vos agents autonomes.
                </span>
              </div>
              <input
                type="checkbox"
                checked={Boolean(profile.notifyMissions)}
                onChange={(e) => setProfile((prev) => ({ ...prev, notifyMissions: e.target.checked }))}
                className="rounded border-slate-300 text-sky-600 focus:ring-sky-500 w-4 h-4"
              />
            </label>

            <label className="flex items-center justify-between p-3 rounded-lg border border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950 cursor-pointer">
              <div>
                <span className="font-semibold text-slate-900 dark:text-slate-100 block">
                  Alertes de sécurité & connexions
                </span>
                <span className="text-slate-500 text-[11px]">
                  Notification lors des nouvelles connexions, modifications 2FA ou activations de clés.
                </span>
              </div>
              <input
                type="checkbox"
                checked={Boolean(profile.notifySecurity)}
                onChange={(e) => setProfile((prev) => ({ ...prev, notifySecurity: e.target.checked }))}
                className="rounded border-slate-300 text-sky-600 focus:ring-sky-500 w-4 h-4"
              />
            </label>
          </div>
        </div>

        {/* WebAuthn & Clés de Sécurité Physiques (FIDO2 / YubiKey / Passkey) */}
        <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Fingerprint className="w-5 h-5 text-sky-700 dark:text-sky-400" />
              <div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Clés de Sécurité Physiques & Passkeys (FIDO2 / WebAuthn)
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Renforcez votre compte avec une clé matérielle (YubiKey, Touch ID, Windows Hello, biométrie mobile).
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {(profile.securityKeys || []).length > 0 && (
                <button
                  type="button"
                  disabled={webAuthnBusy}
                  onClick={handleTestSecurityKey}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5"
                >
                  <Key className="w-3.5 h-3.5 text-sky-600" />
                  Tester ma clé
                </button>
              )}
              <button
                type="button"
                disabled={webAuthnBusy}
                onClick={handleRegisterSecurityKey}
                className="px-3.5 py-1.5 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-sm"
              >
                <Fingerprint className="w-3.5 h-3.5" />
                {webAuthnBusy ? 'Détection...' : '+ Associer une clé FIDO2'}
              </button>
            </div>
          </div>

          {webAuthnNotice && (
            <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 p-2.5 rounded-lg border border-emerald-200 dark:border-emerald-800">
              {webAuthnNotice}
            </p>
          )}

          {(!profile.securityKeys || profile.securityKeys.length === 0) ? (
            <div className="p-4 rounded-xl border border-dashed border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 flex items-center justify-between">
              <span>Aucune clé de sécurité physique configurée. Cliquez sur « Associer une clé FIDO2 » pour insérer votre clé ou utiliser la biométrie de cet appareil.</span>
            </div>
          ) : (
            <div className="space-y-2">
              {profile.securityKeys.map((k) => (
                <div
                  key={k.id}
                  className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-sky-100 dark:bg-sky-950 text-sky-700 dark:text-sky-300 flex items-center justify-center font-bold">
                      <Key className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                        {k.label}
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                          Active
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 font-mono-tabular">
                        Enregistrée le {new Date(k.registeredAt).toLocaleDateString('fr-FR')} · ID {k.id.slice(0, 16)}...
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={webAuthnBusy}
                    onClick={() => handleRemoveSecurityKey(k.id)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
                    title="Révoquer cette clé"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Save Button */}
        <div className="flex items-center justify-between pt-2">
          <button
            type="button"
            onClick={() => setShowPasswordSection(!showPasswordSection)}
            className="text-xs font-semibold text-sky-700 dark:text-sky-300 hover:underline inline-flex items-center gap-1.5"
          >
            <KeyRound className="w-4 h-4" />
            {showPasswordSection ? 'Masquer la modification de mot de passe' : 'Modifier mon mot de passe'}
          </button>

          <button
            type="submit"
            disabled={saving}
            className="px-6 py-2.5 rounded-xl bg-sky-700 hover:bg-sky-800 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-2 shadow-sm"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Sauvegarde...' : 'Enregistrer mon profil'}
          </button>
        </div>
      </form>

      {/* Expandable Password Modification Section */}
      {showPasswordSection && (
        <form
          onSubmit={handleChangePassword}
          className="p-6 rounded-2xl border border-sky-200 dark:border-sky-900/60 bg-sky-50/40 dark:bg-slate-900 space-y-4 animate-in fade-in duration-200"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Lock className="w-5 h-5 text-sky-700 dark:text-sky-400" />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Sécurité du Compte · Modifier votre mot de passe
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setShowPasswords(!showPasswords)}
              className="text-xs text-slate-500 hover:text-slate-800 inline-flex items-center gap-1"
            >
              {showPasswords ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              {showPasswords ? 'Masquer' : 'Afficher'}
            </button>
          </div>

          {passwordNotice && (
            <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">{passwordNotice}</p>
          )}
          {passwordError && (
            <p className="text-xs font-semibold text-red-600 dark:text-red-400">{passwordError}</p>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div className="space-y-1">
              <label className="font-semibold text-slate-700 dark:text-slate-300">
                Nouveau mot de passe (6 caractères min.)
              </label>
              <input
                type={showPasswords ? 'text' : 'password'}
                required
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="••••••••••••"
                className="w-full px-3 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-tabular"
              />
            </div>

            <div className="space-y-1">
              <label className="font-semibold text-slate-700 dark:text-slate-300">
                Confirmer le nouveau mot de passe
              </label>
              <input
                type={showPasswords ? 'text' : 'password'}
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="••••••••••••"
                className="w-full px-3 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-tabular"
              />
            </div>
          </div>

          <div className="flex justify-end pt-1">
            <button
              type="submit"
              disabled={passwordBusy || !newPassword}
              className="px-5 py-2 rounded-lg bg-sky-700 hover:bg-sky-800 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-2"
            >
              {passwordBusy ? 'Mise à jour...' : 'Confirmer le changement de mot de passe'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
};
