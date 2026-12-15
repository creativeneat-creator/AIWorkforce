import crypto from 'node:crypto';
import nodemailer from 'nodemailer';
import type { EmailProviderType } from '../../src/shared/types.ts';
import { assertSafeExternalHttpsUrl } from './cmsAndRuntime.ts';

export type OtpPurpose = 'signup_verify' | 'login_2fa' | 'email_change' | 'password_reset';

const EPHEMERAL_OTP_PEPPER = crypto.randomBytes(32).toString('hex');

function getOtpPepper(): string {
  return (
    (process.env.VAULT_ENCRYPTION_KEY || '').trim() ||
    (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim() ||
    EPHEMERAL_OTP_PEPPER
  );
}

export function generateCryptographicSixDigitOtp(): string {
  const num = crypto.randomInt(0, 1_000_000);
  return num.toString().padStart(6, '0');
}

export function computeOtpHmac(params: {
  challengeId: string;
  salt: string;
  canonicalHash: string;
  purpose: OtpPurpose;
  code: string;
}): string {
  const payload = `${params.challengeId}:${params.salt}:${params.canonicalHash}:${params.purpose}:${params.code}`;
  return crypto.createHmac('sha256', getOtpPepper()).update(payload, 'utf8').digest('hex');
}

export function verifyOtpHmacConstantTime(expectedHex: string, candidateHex: string): boolean {
  const a = Buffer.from(expectedHex, 'hex');
  const b = Buffer.from(candidateHex, 'hex');
  if (a.length === 0 || a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export interface EmailProviderRuntimeConfig {
  id: string;
  providerType: EmailProviderType;
  label: string;
  fromEmail: string;
  fromName: string;
  smtpHost?: string | null;
  smtpPort?: number | null;
  smtpSecure?: boolean;
  smtpUser?: string | null;
  endpointUrl?: string | null;
  secretValue?: string;
}

export interface DispatchEmailResult {
  dispatched: boolean;
  previewMode: boolean;
  providerLabel: string;
  error?: string;
}

export interface EmailAttachmentPayload {
  filename: string;
  content: Buffer | string;
  contentType: string;
}

export async function dispatchTransactionalEmail(
  provider: EmailProviderRuntimeConfig | null,
  params: {
    to: string;
    subject: string;
    text: string;
    html: string;
    purpose?: string;
    attachments?: EmailAttachmentPayload[];
  },
): Promise<DispatchEmailResult> {
  if (!provider) {
    return {
      dispatched: false,
      previewMode: true,
      providerLabel: 'Aucun fournisseur e-mail configuré',
    };
  }

  const normalizedAttachments = (params.attachments || []).map((a) => ({
    filename: a.filename,
    contentType: a.contentType,
    buffer: Buffer.isBuffer(a.content) ? a.content : Buffer.from(a.content, 'utf8'),
  }));

  try {
    if (provider.providerType === 'smtp') {
      if (!provider.smtpHost || !provider.smtpUser || !provider.secretValue) {
        return {
          dispatched: false,
          previewMode: false,
          providerLabel: provider.label,
          error: 'Configuration SMTP incomplète (hôte, utilisateur ou mot de passe manquant).',
        };
      }
      const transporter = nodemailer.createTransport({
        host: provider.smtpHost,
        port: Number(provider.smtpPort || 587),
        secure: Boolean(provider.smtpSecure),
        auth: {
          user: provider.smtpUser,
          pass: provider.secretValue,
        },
        connectionTimeout: 8000,
        greetingTimeout: 8000,
      });
      await transporter.sendMail({
        from: `"${provider.fromName || 'Universal AI Workforce'}" <${provider.fromEmail}>`,
        to: params.to,
        subject: params.subject,
        text: params.text,
        html: params.html,
        attachments: normalizedAttachments.map((a) => ({
          filename: a.filename,
          content: a.buffer,
          contentType: a.contentType,
        })),
      });
      return { dispatched: true, previewMode: false, providerLabel: provider.label };
    }

    if (provider.providerType === 'resend') {
      if (!provider.secretValue) {
        return {
          dispatched: false,
          previewMode: false,
          providerLabel: provider.label,
          error: 'Clé API Resend manquante.',
        };
      }
      const resp = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${provider.secretValue}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: `${provider.fromName || 'Universal AI Workforce'} <${provider.fromEmail}>`,
          to: [params.to],
          subject: params.subject,
          html: params.html,
          text: params.text,
          ...(normalizedAttachments.length > 0
            ? {
                attachments: normalizedAttachments.map((a) => ({
                  filename: a.filename,
                  content: a.buffer.toString('base64'),
                })),
              }
            : {}),
        }),
      });
      if (!resp.ok) {
        const errBody = await resp.text().catch(() => '');
        throw new Error(`Resend HTTP ${resp.status}: ${errBody.slice(0, 180)}`);
      }
      return { dispatched: true, previewMode: false, providerLabel: provider.label };
    }

    if (provider.providerType === 'brevo') {
      if (!provider.secretValue) {
        return {
          dispatched: false,
          previewMode: false,
          providerLabel: provider.label,
          error: 'Clé API Brevo manquante.',
        };
      }
      const resp = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: {
          'api-key': provider.secretValue,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          sender: { name: provider.fromName || 'Universal AI Workforce', email: provider.fromEmail },
          to: [{ email: params.to }],
          subject: params.subject,
          htmlContent: params.html,
          textContent: params.text,
          ...(normalizedAttachments.length > 0
            ? {
                attachment: normalizedAttachments.map((a) => ({
                  name: a.filename,
                  content: a.buffer.toString('base64'),
                })),
              }
            : {}),
        }),
      });
      if (!resp.ok) {
        const errBody = await resp.text().catch(() => '');
        throw new Error(`Brevo HTTP ${resp.status}: ${errBody.slice(0, 180)}`);
      }
      return { dispatched: true, previewMode: false, providerLabel: provider.label };
    }

    if (provider.providerType === 'sendgrid') {
      if (!provider.secretValue) {
        return {
          dispatched: false,
          previewMode: false,
          providerLabel: provider.label,
          error: 'Clé API SendGrid manquante.',
        };
      }
      const resp = await fetch('https://api.sendgrid.com/v3/mail/send', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${provider.secretValue}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          personalizations: [{ to: [{ email: params.to }] }],
          from: { email: provider.fromEmail, name: provider.fromName || 'Universal AI Workforce' },
          subject: params.subject,
          content: [
            { type: 'text/plain', value: params.text },
            { type: 'text/html', value: params.html },
          ],
          ...(normalizedAttachments.length > 0
            ? {
                attachments: normalizedAttachments.map((a) => ({
                  content: a.buffer.toString('base64'),
                  filename: a.filename,
                  type: a.contentType,
                  disposition: 'attachment',
                })),
              }
            : {}),
        }),
      });
      if (!resp.ok) {
        const errBody = await resp.text().catch(() => '');
        throw new Error(`SendGrid HTTP ${resp.status}: ${errBody.slice(0, 180)}`);
      }
      return { dispatched: true, previewMode: false, providerLabel: provider.label };
    }

    if (provider.providerType === 'custom_http') {
      if (!provider.endpointUrl) {
        return {
          dispatched: false,
          previewMode: false,
          providerLabel: provider.label,
          error: 'URL du webhook e-mail personnalisé manquante.',
        };
      }
      await assertSafeExternalHttpsUrl(provider.endpointUrl);
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (provider.secretValue) {
        headers.Authorization = `Bearer ${provider.secretValue}`;
      }
      const resp = await fetch(provider.endpointUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          fromEmail: provider.fromEmail,
          fromName: provider.fromName,
          to: params.to,
          subject: params.subject,
          text: params.text,
          html: params.html,
          purpose: params.purpose || 'transactional',
          attachments: normalizedAttachments.map((a) => ({
            filename: a.filename,
            contentType: a.contentType,
            contentBase64: a.buffer.toString('base64'),
          })),
        }),
      });
      if (!resp.ok) {
        const errBody = await resp.text().catch(() => '');
        throw new Error(`Custom HTTP ${resp.status}: ${errBody.slice(0, 180)}`);
      }
      return { dispatched: true, previewMode: false, providerLabel: provider.label };
    }

    return {
      dispatched: false,
      previewMode: false,
      providerLabel: provider.label,
      error: 'Type de fournisseur e-mail non supporté.',
    };
  } catch (err: any) {
    return {
      dispatched: false,
      previewMode: false,
      providerLabel: provider.label,
      error: err?.message || 'Erreur lors de l’envoi de l’e-mail.',
    };
  }
}

export async function dispatchOtpEmail(
  provider: EmailProviderRuntimeConfig | null,
  params: {
    to: string;
    code: string;
    purpose: OtpPurpose;
    expiryMinutes: number;
  },
): Promise<DispatchEmailResult> {
  const subjectMap: Record<OtpPurpose, string> = {
    signup_verify: 'Votre code de vérification à 6 chiffres — Universal AI Workforce',
    login_2fa: 'Code de sécurité double facteur (2FA) — Universal AI Workforce',
    email_change: 'Confirmation de votre nouvelle adresse e-mail',
    password_reset: 'Réinitialisation sécurisée de votre accès',
  };

  const subject = subjectMap[params.purpose];
  const text = [
    `Bonjour,`,
    ``,
    `Voici votre code de vérification personnel à 6 chiffres : ${params.code}`,
    ``,
    `Ce code est valable pendant ${params.expiryMinutes} minutes et à usage unique.`,
    `Ne le partagez jamais avec quiconque (pas même avec un membre du support).`,
    ``,
    `Universal AI Workforce Platform`,
  ].join('\n');

  const html = `
  <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 520px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px; background: #ffffff; color: #0f172a;">
    <p style="font-size: 13px; color: #0369a1; font-weight: 600; margin: 0 0 8px;">Universal AI Workforce · Sécurité</p>
    <h1 style="font-size: 20px; margin: 0 0 12px;">Votre code de vérification</h1>
    <p style="font-size: 14px; line-height: 1.5; color: #334155;">Saisissez ce code à 6 chiffres pour confirmer votre identité. Il expire dans <strong>${params.expiryMinutes} minutes</strong> et reste strictement à usage unique.</p>
    <div style="margin: 24px 0; padding: 18px; text-align: center; background: #f1f5f9; border-radius: 10px; letter-spacing: 8px; font-size: 32px; font-weight: 700; font-family: monospace; color: #0f172a;">
      ${params.code}
    </div>
    <p style="font-size: 12px; color: #64748b; line-height: 1.4;">Si vous n’êtes pas à l’origine de cette demande, ignorez simplement ce message : aucune action ne sera effectuée sans ce code.</p>
  </div>`;

  return dispatchTransactionalEmail(provider, {
    to: params.to,
    subject,
    text,
    html,
    purpose: params.purpose,
  });
}
