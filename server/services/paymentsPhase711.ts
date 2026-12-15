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
  { id: 'pack_250', label: 'Pack Croissance · 250 crédits permanents', credits: 250, amountXof: 22000, amountEur: 34 },
  { id: 'pack_1000', label: 'Pack Entreprise · 1000 crédits permanents', credits: 1000, amountXof: 78000, amountEur: 120 },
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

export async function initiateFeexPayPayment(input: {
  amount: number;
  currency: string;
  referenceCode: string;
  description: string;
  callbackUrl: string;
}): Promise<{ ok: boolean; transactionId?: string; paymentUrl?: string; error?: string }> {
  const apiKey = (process.env.FEEXPAY_API_KEY || '').trim();
  const shopId = (process.env.FEEXPAY_SHOP_ID || '').trim();
  if (!apiKey || !shopId) {
    return {
      ok: false,
      error: 'Passerelle de paiement mobile et carte en cours d’activation.',
    };
  }

  try {
    const res = await fetch('https://api.feexpay.me/api/transactions/public/init', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        shop: shopId,
        amount: input.amount,
        currency: input.currency,
        custom_id: input.referenceCode,
        description: input.description,
        callback_info: input.callbackUrl,
      }),
      signal: AbortSignal.timeout(10000),
    });
    const json: any = await res.json().catch(() => ({}));
    if (!res.ok) {
      return { ok: false, error: json?.message || `Erreur passerelle FeexPay (${res.status})` };
    }
    return {
      ok: true,
      transactionId: json?.reference || json?.id || input.referenceCode,
      paymentUrl: json?.url || json?.payment_url,
    };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Passerelle FeexPay injoignable.' };
  }
}
