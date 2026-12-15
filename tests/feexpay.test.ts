import test from 'node:test';
import assert from 'node:assert/strict';
import {
  initiateFeexPayPayment,
  getFeexPayPaymentStatus,
  resolveFeexPayBaseUrls,
} from '../server/services/paymentsPhase711';
import { adminPlatformStore } from '../server/services/adminPlatformStore';

test('FeexPay credentials normalization detects sandbox test keys vs live keys', () => {
  const sandboxCreds = resolveFeexPayBaseUrls('test_key_live_preview_999', 'shop_test_123');
  assert.equal(sandboxCreds.isSandbox, true);
  assert.equal(sandboxCreds.primaryBaseUrl, 'https://sandbox-api.feexpay.me');

  const liveCreds = resolveFeexPayBaseUrls('fp_live_8901234567890123456789', '654321');
  assert.equal(liveCreds.isSandbox, false);
  assert.equal(liveCreds.primaryBaseUrl, 'https://api-v2.feexpay.me');
});

test('FeexPay gateway info exposes all supported West/Central African countries and operators', async () => {
  const readiness = await adminPlatformStore.getEffectiveTreasuryAndReadiness();
  assert.ok(readiness.feexpayInfo);
  assert.ok(readiness.feexpayInfo.shopId === null || typeof readiness.feexpayInfo.shopId === 'string');
  assert.deepEqual(readiness.feexpayInfo.supportedMethods, ['mobile_money', 'card']);

  const countries = readiness.feexpayInfo.availableOperatorsByCountry;
  assert.ok(Array.isArray(countries), 'availableOperatorsByCountry must be an array');
  const bj = countries.find((c) => c.code === 'BJ');
  assert.ok(bj, 'Benin must be in supported countries');
  assert.equal(bj.prefix, '+229');
  assert.ok(bj.operators.includes('MTN'));
  assert.ok(bj.operators.includes('Moov'));
  assert.ok(bj.operators.includes('Celtiis'));

  const ci = countries.find((c) => c.code === 'CI');
  assert.ok(ci, 'Cote d\'Ivoire must be in supported countries');
  assert.ok(ci.operators.includes('Wave'));

  const sn = countries.find((c) => c.code === 'SN');
  assert.ok(sn, 'Senegal must be in supported countries');
});

test('FeexPay payment initiation validates missing credentials and formats errors safely', async () => {
  const resultWithoutCreds = await initiateFeexPayPayment({
    amount: 15000,
    currency: 'XOF',
    referenceCode: 'TEST-REF-001',
    description: 'Abonnement Pro Geniis',
    paymentType: 'mobile_money',
    phoneNumber: '+229 97 00 00 00',
    countryCode: 'BJ',
    operator: 'mtn_bj',
  });

  assert.equal(resultWithoutCreds.ok, false);
  assert.ok(resultWithoutCreds.error?.includes('FeexPay'));

  // Test sandbox credential detection during init
  const resultWithTestCreds = await initiateFeexPayPayment({
    amount: 15000,
    currency: 'XOF',
    referenceCode: 'TEST-REF-002',
    description: 'Abonnement Pro Geniis Sandbox',
    paymentType: 'card',
    apiKey: 'test_key_sample_token',
    shopId: 'test_shop_123',
    customerName: 'Test Sandbox',
    customerEmail: 'test@sandbox.com',
  });

  assert.equal(resultWithTestCreds.isSandbox, true);
  assert.equal(typeof resultWithTestCreds.ok, 'boolean');
});
