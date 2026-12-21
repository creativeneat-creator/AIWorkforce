import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPublicVitrineUrl,
  formatWaOrderCode,
  hasRequiredStorefrontScopes,
  isAllowedWhatsAdsOriginUrl,
  normalizeStorefrontStatus,
  stripPrivateAffiliateFields,
  WHATSADS_STOREFRONT_REQUIRED_SCOPES,
} from '../src/shared/whatsadsStorefronts.ts';
import {
  computeWhatsAdsHmac,
  processWhatsAdsInboundWebhook,
  WHATSADS_REQUIRED_SCOPES,
} from '../server/services/revenueHunterAndWhatsAds.ts';
import {
  boostWhatsAdsStorefront,
  handleWhatsAdsStorefrontWebhookEvent,
  syncWhatsAdsStorefronts,
} from '../server/services/whatsadsStorefrontsService.ts';

test('WhatsAds OAuth scopes include all required storefront and campaign scopes', () => {
  const granted = WHATSADS_REQUIRED_SCOPES.split(/\s+/);
  for (const required of WHATSADS_STOREFRONT_REQUIRED_SCOPES) {
    assert.ok(granted.includes(required), `Scope manquant: ${required}`);
  }
  const missingCheck = hasRequiredStorefrontScopes(['wallet:read', 'campaigns:read']);
  assert.equal(missingCheck.ok, false);
  assert.ok(missingCheck.missing.includes('storefronts:read'));
  assert.ok(missingCheck.missing.includes('storefronts:write'));
});

test('stripPrivateAffiliateFields removes affiliate and commission keys recursively', () => {
  const sanitized = stripPrivateAffiliateFields({
    name: 'Boutique Solara',
    affiliateRate: 0.15,
    affiliate_rate: 15,
    commissionRate: 0.08,
    partner_share: 12,
    stats: {
      whatsappClicks: 42,
      taux_commission: 0.2,
      revenueMinor: 250000,
    },
    recentOrders: [
      { id: 'ord_1', orderCode: '[WA-1024]', affiliatePayoutMinor: 500, amountMinor: 50000 },
    ],
  });

  assert.equal(sanitized.name, 'Boutique Solara');
  assert.equal('affiliateRate' in sanitized, false);
  assert.equal('affiliate_rate' in sanitized, false);
  assert.equal('commissionRate' in sanitized, false);
  assert.equal('partner_share' in sanitized, false);
  assert.equal('taux_commission' in sanitized.stats, false);
  assert.equal(sanitized.stats.whatsappClicks, 42);
  assert.equal('affiliatePayoutMinor' in sanitized.recentOrders[0], false);
  assert.equal(sanitized.recentOrders[0].amountMinor, 50000);
});

test('formatWaOrderCode, status normalization, and URL origin guards work cleanly', () => {
  assert.equal(formatWaOrderCode('WA-4521'), '[WA-4521]');
  assert.equal(formatWaOrderCode('[WA-9876]'), '[WA-9876]');
  assert.equal(formatWaOrderCode('ord_123456789'), '[WA-456789]');
  assert.equal(normalizeStorefrontStatus('published'), 'published');
  assert.equal(normalizeStorefrontStatus('paused'), 'paused');
  assert.equal(normalizeStorefrontStatus('unknown'), 'draft');
  assert.equal(
    buildPublicVitrineUrl('https://whatsads.onrender.com/', 'Atelier Cotonou!'),
    'https://whatsads.onrender.com/vitrine/atelier-cotonou',
  );
  assert.equal(
    isAllowedWhatsAdsOriginUrl(
      'https://whatsads.onrender.com/bridge/storefront/new?intent=abc',
      'https://whatsads.onrender.com',
    ),
    true,
  );
  assert.equal(
    isAllowedWhatsAdsOriginUrl('https://evil.example/bridge', 'https://whatsads.onrender.com'),
    false,
  );
  assert.equal(
    isAllowedWhatsAdsOriginUrl('javascript:alert(1)', 'https://whatsads.onrender.com'),
    false,
  );
});

test('Signed HMAC webhooks persist storefront.created, storefront.updated and local_order.confirmed', async () => {
  const secret = 'test_hmac_secret_storefronts_2026';
  const prevSecret = process.env['WHATSADS_WEBHOOK_SECRET'];
  process.env['WHATSADS_WEBHOOK_SECRET'] = secret;
  const orgId = `org-test-sf-${Date.now()}`;

  try {
    const createPayload = {
      event: 'storefront.created',
      geniisOrganizationId: orgId,
      storefront: {
        id: 'wa_biz_01',
        whatsadsBusinessId: 'wa_biz_01',
        geniisBusinessId: orgId,
        name: 'Maison Kora',
        category: 'Restauration',
        city: 'Cotonou',
        countryCode: 'BJ',
        status: 'published',
        slug: 'maison-kora',
        productCount: 12,
        whatsappClicks: 35,
        affiliateRate: 0.18,
        currency: 'XOF',
      },
    };
    const rawCreate = JSON.stringify(createPayload);
    const sigCreate = `sha256=${computeWhatsAdsHmac(secret, rawCreate)}`;

    const resCreate = await processWhatsAdsInboundWebhook({
      rawBody: rawCreate,
      signatureHeader: sigCreate,
      payload: createPayload,
    });
    assert.equal(resCreate.accepted, true);
    assert.equal(resCreate.updatedStorefrontId, 'wa_biz_01');

    // Invalid signature must be rejected
    await assert.rejects(() =>
      processWhatsAdsInboundWebhook({
        rawBody: rawCreate,
        signatureHeader: 'sha256=deadbeef',
        payload: createPayload,
      }),
    );

    // Order confirmed webhook
    const orderPayload = {
      event: 'local_order.confirmed',
      geniisOrganizationId: orgId,
      whatsadsBusinessId: 'wa_biz_01',
      order: {
        id: 'ord_999',
        orderCode: 'WA-7742',
        status: 'confirmed',
        amountMinor: 1500000,
        currency: 'XOF',
        customerLabel: 'Client Cotonou',
        commission_rate: 0.12,
      },
    };
    const rawOrder = JSON.stringify(orderPayload);
    const sigOrder = `sha256=${computeWhatsAdsHmac(secret, rawOrder)}`;

    const resOrder = await processWhatsAdsInboundWebhook({
      rawBody: rawOrder,
      signatureHeader: sigOrder,
      payload: orderPayload,
    });
    assert.equal(resOrder.accepted, true);

    const state = await syncWhatsAdsStorefronts(orgId, { syncRemote: false });
    assert.equal(state.storefronts.length, 1);
    const sf = state.storefronts[0];
    assert.equal(sf.name, 'Maison Kora');
    assert.equal(sf.slug, 'maison-kora');
    assert.equal(sf.status, 'published');
    assert.equal(sf.productCount, 12);
    assert.equal(sf.whatsappClicks, 35);
    assert.equal(sf.confirmedOrdersCount, 1);
    assert.equal(sf.revenueMinor, 1500000);
    assert.equal(sf.recentOrders[0].orderCode, '[WA-7742]');
    assert.equal('affiliateRate' in (sf as any), false);
    assert.equal('commission_rate' in (sf.recentOrders[0] as any), false);

    // Check boost payload construction (local fallback without live WhatsAds token)
    const boostRes = await boostWhatsAdsStorefront({
      organizationId: orgId,
      storefrontId: 'wa_biz_01',
    });
    assert.equal(boostRes.title, 'Promo Maison Kora');
    assert.equal(boostRes.externalRef, 'geniis_storefront:wa_biz_01');
    assert.match(boostRes.targetUrl, /\/vitrine\/maison-kora$/);

    // Update storefront status via webhook handler
    await handleWhatsAdsStorefrontWebhookEvent({
      organizationId: orgId,
      eventType: 'storefront.paused',
      payload: { storefront: { id: 'wa_biz_01', slug: 'maison-kora' } },
    });
    const afterPause = await syncWhatsAdsStorefronts(orgId, { syncRemote: false });
    assert.equal(afterPause.storefronts[0].status, 'paused');
  } finally {
    if (prevSecret === undefined) delete process.env['WHATSADS_WEBHOOK_SECRET'];
    else process.env['WHATSADS_WEBHOOK_SECRET'] = prevSecret;
  }
});
