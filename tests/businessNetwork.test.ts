import assert from 'node:assert/strict';
import test from 'node:test';
import {
  isSafePublicAssetUrl,
  normalizeSlug,
  toPublicBusinessCard,
} from '../src/shared/businessNetwork.ts';
import {
  createDemandRequest,
  getPublicBusinessBySlug,
  listDemandsForOrg,
  listPublicBusinesses,
  runA2aBusinessMatch,
  submitDemandOffer,
  updateDemandOfferStatus,
  upsertOrgBusinessProfile,
} from '../server/services/businessNetworkService.ts';

test('business network normalizes slugs and blocks unsafe asset URLs', () => {
  assert.equal(normalizeSlug('Bâtiment & Peinture Élite — Cotonou!'), 'batiment-peinture-elite-cotonou');
  assert.equal(isSafePublicAssetUrl('/api/studios/assets/abc123?sig=xyz'), true);
  assert.equal(isSafePublicAssetUrl('https://cdn.example.com/photo.jpg'), true);
  assert.equal(isSafePublicAssetUrl('javascript:alert(1)'), false);
  assert.equal(isSafePublicAssetUrl('data:text/html,<script>alert(1)</script>'), false);
});

test('opt-in showcase enforces privacy by default, strips internal IDs, and powers A2A matching', async () => {
  const privateOrg = 'org-test-private-net-1';
  const publicOrg = 'org-test-public-net-2';

  await upsertOrgBusinessProfile({
    organizationId: privateOrg,
    input: {
      isPublic: false,
      displayName: 'Atelier Secret',
      city: 'Cotonou',
      professions: ['Peintre'],
    },
  });

  const savedPub = await upsertOrgBusinessProfile({
    organizationId: publicOrg,
    input: {
      isPublic: true,
      displayName: 'Élite Peinture & Carrelage',
      headline: 'Peinture intérieure mate & satinée à Cotonou',
      country: 'BJ',
      city: 'Cotonou',
      categories: ['BTP, Architecture & Peinture'],
      professions: ['Peintre', 'Carreleur', 'Maçon'],
      pricingHint: '1 800 FCFA / m²',
      publicPhone: '+229 01 90 00 00 00',
      showcaseItems: [
        {
          id: 's1',
          title: 'Salon Duplex Fidjrossè',
          domain: 'btp_painting',
          summary: 'Finition mate beige sable',
          imageUrl: 'javascript:evil()',
          createdAt: new Date().toISOString(),
        },
      ],
    },
  });

  // Unsafe URL stripped in public projection
  const card = toPublicBusinessCard(savedPub);
  assert.equal(card.showcaseItems[0].imageUrl, undefined);
  assert.equal('organizationId' in card, false);

  // Private profile is NOT returned in public explorer
  const list = await listPublicBusinesses({ q: 'peintre cotonou' });
  assert.equal(
    list.businesses.some((b) => b.displayName === 'Atelier Secret'),
    false,
  );
  assert.equal(
    list.businesses.some((b) => b.slug === savedPub.slug),
    true,
  );

  // Slug lookup works only for public opt-in org
  const found = await getPublicBusinessBySlug(savedPub.slug);
  assert.ok(found);
  assert.equal(found.displayName, 'Élite Peinture & Carrelage');

  // A2A match ranks the opt-in business and prepares a chat brief
  const match = await runA2aBusinessMatch('Je cherche un peintre à Cotonou pour 40 m² avant vendredi');
  assert.ok(match.proposals.length >= 1);
  assert.equal(match.proposals[0].business.slug, savedPub.slug);
  assert.ok(match.proposals[0].chatBriefPrompt.includes('Cotonou'));
  assert.equal(match.extractedIntent.city, 'Cotonou');
});

test('anonymized demand board protects requester identity until offer acceptance', async () => {
  const requesterOrg = 'org-dem-requester-1';
  const providerOrg = 'org-test-public-net-2';

  const demand = await createDemandRequest({
    organizationId: requesterOrg,
    title: 'Peinture salon 45 m²',
    description: 'Finition mate beige claire, disponible semaine prochaine.',
    country: 'BJ',
    city: 'Cotonou',
    budgetLabel: '180 000 FCFA',
    category: 'BTP, Architecture & Peinture',
  });

  // Provider sees open demand without requesterOrgId or offers
  const providerView = await listDemandsForOrg({ organizationId: providerOrg, q: 'peinture' });
  const visible = providerView.find((d) => d.id === demand.id);
  assert.ok(visible);
  assert.equal(visible.isMine, false);
  assert.equal(visible.offers, undefined);
  assert.equal('requesterOrgId' in visible, false);

  // Provider submits an offer
  const offer = await submitDemandOffer({
    demandId: demand.id,
    providerOrgId: providerOrg,
    message: 'Disponible dès mardi avec devis détaillé peinture 15L.',
    estimatedPriceLabel: '165 000 FCFA',
    estimatedDelay: '3 jours',
  });
  assert.equal(offer.status, 'pending');
  assert.equal(offer.contactRevealed, undefined);

  // Requester accepts offer -> contact info revealed
  const accepted = await updateDemandOfferStatus({
    demandId: demand.id,
    offerId: offer.id,
    requesterOrgId: requesterOrg,
    status: 'accepted',
  });
  assert.equal(accepted.status, 'accepted');
  assert.equal(accepted.contactRevealed?.phone, '+229 01 90 00 00 00');
});
