import crypto from 'node:crypto';
import type { PaymentGatewayReadiness } from '../../src/shared/types.ts';

export interface CreditPackSpec {
  id: string;
  label: string;
  credits: number;
  amountXof: number;
  amountEur: number;
}

export const CREDIT_PACKS: CreditPackSpec[] = [
  { id: 'pack_50', label: 'Pack Découverte · 50 crédits permanents', credits: 50, amountXof: 5000, amountEur: 8 },
  { id: 'pack_150', label: 'Pack Starter · 150 crédits permanents', credits: 150, amountXof: 12500, amountEur: 19 },
  { id: 'pack_250', label: 'Pack Pro / Croissance · 500 crédits permanents', credits: 500, amountXof: 32000, amountEur: 49 },
  { id: 'pack_1000', label: 'Pack Business · 1 500 crédits permanents', credits: 1500, amountXof: 78000, amountEur: 119 },
  { id: 'pack_3500', label: 'Pack Business+ · 3 500 crédits permanents', credits: 3500, amountXof: 163000, amountEur: 249 },
  { id: 'pack_12000', label: 'Pack Entreprise · 12 000 crédits permanents', credits: 12000, amountXof: 387000, amountEur: 590 },
];

const EUR_FX_RATES: Record<string, number> = {
  EUR: 1,
  XOF: 655.957,
  XAF: 655.957,
  USD: 1.09,
  GBP: 0.85,
  CAD: 1.49,
  CHF: 0.96,
  MAD: 10.85,
  AED: 4.0,
};

export function computePackPriceInCurrency(
  pack: { amountEur: number; amountXof: number },
  requestedCurrency?: string,
): { currency: string; amount: number } {
  const code = String(requestedCurrency || 'XOF').trim().toUpperCase();
  if (code === 'EUR') {
    return { currency: 'EUR', amount: Number(pack.amountEur || 0) };
  }
  if (code === 'XOF') {
    return { currency: 'XOF', amount: Number(pack.amountXof || Math.round(pack.amountEur * 655.957)) };
  }
  const rate = EUR_FX_RATES[code];
  if (!rate) {
    return { currency: 'EUR', amount: Number(pack.amountEur || 0) };
  }
  const baseEur = Number(pack.amountEur || Math.round((pack.amountXof || 0) / 655.957));
  const rawAmount = baseEur * rate;
  const amount = code === 'XAF' ? Math.round(rawAmount / 50) * 50 : Math.round(rawAmount * 100) / 100;
  return { currency: code, amount };
}

export function getPaymentReadiness(): PaymentGatewayReadiness {
  const feexpayKey = (process.env.FEEXPAY_API_KEY || '').trim();
  const feexpayShop = (process.env.FEEXPAY_SHOP_ID || '').trim();
  const bankIban = (process.env.BANK_TRANSFER_IBAN || '').trim();
  const cryptoAddr = (process.env.CRYPTO_TREASURY_ADDRESS || '').trim();

  const missingSecrets: string[] = [];
  if (!feexpayKey) missingSecrets.push('FEEXPAY_API_KEY');
  if (!feexpayShop) missingSecrets.push('FEEXPAY_SHOP_ID');
  if (!bankIban) missingSecrets.push('BANK_TRANSFER_IBAN');
  if (!cryptoAddr) missingSecrets.push('CRYPTO_TREASURY_ADDRESS');

  return {
    feexpayConfigured: Boolean(feexpayKey && feexpayShop),
    bankTransferConfigured: Boolean(bankIban),
    cryptoTreasuryConfigured: Boolean(cryptoAddr),
    missingSecrets,
  };
}

export function getPublicTreasuryCoordinates() {
  return {
    bankAccountHolder: (process.env.BANK_TRANSFER_HOLDER || '').trim() || null,
    bankIbanMasked: (process.env.BANK_TRANSFER_IBAN || '').trim() || null,
    bankBic: (process.env.BANK_TRANSFER_BIC || '').trim() || null,
    cryptoNetwork: (process.env.CRYPTO_TREASURY_NETWORK || 'Polygon / Base USDC').trim(),
    cryptoAddress: (process.env.CRYPTO_TREASURY_ADDRESS || '').trim() || null,
  };
}

export function isValidCryptoTxHash(txHash: string): boolean {
  const clean = txHash.trim();
  // EVM 0x + 64 hex chars OR Bitcoin/Solana style alphanumeric >= 32 chars
  return /^0x[a-fA-F0-9]{64}$/.test(clean) || /^[a-zA-Z0-9]{32,128}$/.test(clean);
}

export function verifyFeexPayWebhookSignature(rawBody: string, signatureHeader: string | undefined): boolean {
  const secret = (process.env.FEEXPAY_WEBHOOK_SECRET || '').trim();
  if (!secret || !signatureHeader) return false;
  const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  try {
    return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(signatureHeader.trim()));
  } catch {
    return false;
  }
}

export function verifyUnifiedPaymentWebhookSignature(
  rawBody: string,
  signatureHeader: string | undefined,
): boolean {
  const secret = (process.env.PAYMENT_WEBHOOK_SECRET || process.env.FEEXPAY_WEBHOOK_SECRET || '').trim();
  if (!secret || !signatureHeader) return false;
  const cleanSig = signatureHeader.trim().replace(/^sha256=/i, '');
  const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  try {
    return crypto.timingSafeEqual(Buffer.from(expected, 'utf8'), Buffer.from(cleanSig, 'utf8'));
  } catch {
    return false;
  }
}

export interface FeexPayInitInput {
  amount: number;
  currency: string;
  referenceCode: string;
  description: string;
  callbackUrl?: string;
  paymentType?: 'mobile_money' | 'card';
  phoneNumber?: string;
  countryCode?: string;
  operator?: string;
  customerName?: string;
  customerEmail?: string;
  returnUrl?: string;
  cancelUrl?: string;
  apiKey?: string;
  shopId?: string;
}

export function resolveFeexPayBaseUrls(apiKey?: string, shopId?: string) {
  const effectiveKey = (apiKey || process.env.FEEXPAY_API_KEY || '').trim();
  const effectiveShop = (shopId || process.env.FEEXPAY_SHOP_ID || '').trim();
  const isSandbox =
    effectiveKey.startsWith('test_key_') ||
    effectiveShop.startsWith('test_') ||
    process.env.FEEXPAY_SANDBOX === 'true';

  return {
    isSandbox,
    primaryBaseUrl: isSandbox ? 'https://sandbox-api.feexpay.me' : 'https://api-v2.feexpay.me',
    fallbackBaseUrl: isSandbox ? 'https://sandbox-api.feexpay.me' : 'https://api.feexpay.me',
    apiKey: effectiveKey,
    shopId: effectiveShop,
  };
}

export async function initiateFeexPayPayment(
  input: FeexPayInitInput,
): Promise<{
  ok: boolean;
  transactionId?: string;
  paymentUrl?: string;
  status?: string;
  isSandbox?: boolean;
  error?: string;
}> {
  const { isSandbox, primaryBaseUrl, fallbackBaseUrl, apiKey, shopId } = resolveFeexPayBaseUrls(
    input.apiKey,
    input.shopId,
  );

  if (!apiKey || !shopId) {
    return {
      ok: false,
      error: 'Passerelle FeexPay : Clé API ou Shop ID non configuré.',
    };
  }

  const nameParts = (input.customerName || '').trim().split(/\s+/);
  const firstName = nameParts[0] || 'Client';
  const lastName = nameParts.slice(1).join(' ') || 'Workforce';

  const payload: Record<string, any> = {
    shop: shopId,
    amount: input.amount,
    currency: (input.currency || 'XOF').toUpperCase(),
    custom_id: input.referenceCode,
    description: input.description,
    callback_info: input.callbackUrl,
    callback_url: input.callbackUrl,
    mode: input.paymentType === 'card' ? 'CARD' : 'MOBILE',
  };

  if (input.phoneNumber) {
    payload.phoneNumber = input.phoneNumber.trim();
    payload.phone = input.phoneNumber.trim();
  }
  if (input.customerEmail) {
    payload.email = input.customerEmail.trim();
  }
  if (firstName) payload.first_name = firstName;
  if (lastName) payload.last_name = lastName;
  if (input.returnUrl) payload.return_url = input.returnUrl;
  if (input.cancelUrl) payload.cancel_url = input.cancelUrl;

  // 1. Try V2 RequestToPay Integration endpoint
  try {
    const v2Url = `${primaryBaseUrl}/api/transactions/requesttopay/integration`;
    const res = await fetch(v2Url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(12000),
    });

    const json: any = await res.json().catch(() => ({}));
    if (res.ok) {
      return {
        ok: true,
        transactionId: json?.reference || json?.id || input.referenceCode,
        paymentUrl: json?.payment_url || json?.url,
        status: json?.status || 'PENDING',
        isSandbox,
      };
    }

    // 2. Fallback to public RequestToPay init or standard init if v2 endpoint is unavailable or returns 404
    if (res.status === 404 || res.status === 502) {
      const fallbackUrl = `${fallbackBaseUrl}/api/transactions/public/init`;
      const fallbackRes = await fetch(fallbackUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(10000),
      });
      const fbJson: any = await fallbackRes.json().catch(() => ({}));
      if (fallbackRes.ok) {
        return {
          ok: true,
          transactionId: fbJson?.reference || fbJson?.id || input.referenceCode,
          paymentUrl: fbJson?.payment_url || fbJson?.url,
          status: fbJson?.status || 'PENDING',
          isSandbox,
        };
      }
    }

    return {
      ok: false,
      error:
        json?.message ||
        json?.error ||
        `Erreur passerelle FeexPay (${res.status}). Vérifiez vos identifiants Shop ID et clé API.`,
      isSandbox,
    };
  } catch (err: any) {
    return {
      ok: false,
      error: err?.message || 'Passerelle FeexPay temporairement injoignable.',
      isSandbox,
    };
  }
}

export async function getFeexPayPaymentStatus(
  reference: string,
  credentials?: { apiKey?: string; shopId?: string },
): Promise<{
  ok: boolean;
  status: 'SUCCESSFUL' | 'PENDING' | 'FAILED' | 'UNKNOWN';
  rawStatus?: string;
  amount?: number;
  currency?: string;
  message?: string;
  error?: string;
}> {
  const { primaryBaseUrl, fallbackBaseUrl, apiKey } = resolveFeexPayBaseUrls(
    credentials?.apiKey,
    credentials?.shopId,
  );

  if (!apiKey || !reference) {
    return {
      ok: false,
      status: 'UNKNOWN',
      error: 'Clé API ou référence FeexPay manquante.',
    };
  }

  try {
    const statusUrl = `${primaryBaseUrl}/api/transactions/public/single/status/${encodeURIComponent(reference)}`;
    let res = await fetch(statusUrl, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${apiKey}`,
      },
      signal: AbortSignal.timeout(10000),
    });

    if (res.status === 404 && primaryBaseUrl !== fallbackBaseUrl) {
      res = await fetch(
        `${fallbackBaseUrl}/api/transactions/public/single/status/${encodeURIComponent(reference)}`,
        {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${apiKey}`,
          },
          signal: AbortSignal.timeout(10000),
        },
      );
    }

    const json: any = await res.json().catch(() => ({}));
    if (!res.ok) {
      return {
        ok: false,
        status: 'UNKNOWN',
        error: json?.message || `Impossible de récupérer le statut (${res.status})`,
      };
    }

    const rawStatus = String(json?.status || json?.transaction?.status || '').toUpperCase();
    let status: 'SUCCESSFUL' | 'PENDING' | 'FAILED' | 'UNKNOWN' = 'PENDING';
    if (['SUCCESSFUL', 'SUCCESS', 'PAID', 'CONFIRMED'].includes(rawStatus)) {
      status = 'SUCCESSFUL';
    } else if (['FAILED', 'CANCELLED', 'REJECTED', 'EXPIRED'].includes(rawStatus)) {
      status = 'FAILED';
    } else if (['PENDING', 'PROCESSING', 'INITIATED', 'AWAITING'].includes(rawStatus)) {
      status = 'PENDING';
    }

    return {
      ok: true,
      status,
      rawStatus,
      amount: Number(json?.amount || json?.transaction?.amount || 0) || undefined,
      currency: json?.currency || json?.transaction?.currency,
      message: json?.message || json?.description,
    };
  } catch (err: any) {
    return {
      ok: false,
      status: 'UNKNOWN',
      error: err?.message || 'Erreur lors de la vérification du statut FeexPay.',
    };
  }
}

