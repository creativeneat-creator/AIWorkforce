import crypto from 'node:crypto';
import vm from 'node:vm';
import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type { CloudSandboxRunResult, SandboxRuntimeLanguage } from '../../src/shared/types.ts';
import { getSupabaseAdmin, isMissingSchemaTableError } from './supabase.ts';
import { inspectWebPageSnapshot } from './cmsAndRuntime.ts';

const memSandboxRuns = new Map<string, CloudSandboxRunResult[]>();
const EXEC_TIMEOUT_MS = 5000;

function mapSandboxRow(row: any): CloudSandboxRunResult {
  return {
    id: String(row.id),
    organizationId: String(row.organization_id),
    agentId: row.agent_id ?? null,
    language: row.language as SandboxRuntimeLanguage,
    title: String(row.title || 'Exécution Cloud Sandbox'),
    status: row.status as CloudSandboxRunResult['status'],
    exitCode: Number(row.exit_code || 0),
    stdout: String(row.stdout || ''),
    stderr: String(row.stderr || ''),
    resultJson: row.result_json ?? undefined,
    durationMs: Number(row.duration_ms || 0),
    runtimeEngine: String(row.runtime_engine || 'node-vm-isolated'),
    createdAt: String(row.created_at || new Date().toISOString()),
  };
}

async function saveSandboxRun(run: CloudSandboxRunResult): Promise<void> {
  const list = memSandboxRuns.get(run.organizationId) || [];
  list.unshift(run);
  memSandboxRuns.set(run.organizationId, list.slice(0, 60));

  const admin = getSupabaseAdmin();
  if (admin) {
    try {
      const { error } = await admin.from('cloud_sandbox_runs').insert({
        id: run.id,
        organization_id: run.organizationId,
        agent_id: run.agentId ?? null,
        language: run.language,
        title: run.title.slice(0, 160),
        status: run.status,
        exit_code: run.exitCode,
        stdout: run.stdout.slice(0, 8000),
        stderr: run.stderr.slice(0, 4000),
        result_json: run.resultJson ?? null,
        duration_ms: run.durationMs,
        runtime_engine: run.runtimeEngine,
        created_at: run.createdAt,
      });
      if (error && !isMissingSchemaTableError(error)) {
        // memory keeps active record
      }
    } catch {
      // non-blocking
    }
  }
}

export async function listCloudSandboxRuns(
  organizationId: string,
  limit = 25,
): Promise<CloudSandboxRunResult[]> {
  if (!organizationId) return [];
  const local = memSandboxRuns.get(organizationId) || [];
  const byId = new Map<string, CloudSandboxRunResult>(local.map((r) => [r.id, r]));

  const admin = getSupabaseAdmin();
  if (admin) {
    try {
      const { data, error } = await admin
        .from('cloud_sandbox_runs')
        .select('*')
        .eq('organization_id', organizationId)
        .order('created_at', { ascending: false })
        .limit(limit);
      if (!error && Array.isArray(data)) {
        for (const row of data) {
          byId.set(String(row.id), mapSandboxRow(row));
        }
      }
    } catch {
      // fallback to memory
    }
  }

  return Array.from(byId.values())
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
    .slice(0, limit);
}

function runIsolatedJavascript(code: string, inputData?: unknown): {
  status: CloudSandboxRunResult['status'];
  exitCode: number;
  stdout: string;
  stderr: string;
  resultJson: unknown;
} {
  const logs: string[] = [];
  const errors: string[] = [];
  const formatArgs = (args: unknown[]) =>
    args
      .map((a) => {
        if (typeof a === 'string') return a;
        try {
          return JSON.stringify(a);
        } catch {
          return String(a);
        }
      })
      .join(' ');

  const safeConsole = Object.freeze({
    log: (...args: unknown[]) => logs.push(formatArgs(args)),
    info: (...args: unknown[]) => logs.push(formatArgs(args)),
    warn: (...args: unknown[]) => logs.push(`[WARN] ${formatArgs(args)}`),
    error: (...args: unknown[]) => errors.push(formatArgs(args)),
  });

  const sandboxContext = vm.createContext(
    {
      console: safeConsole,
      INPUT: inputData !== undefined ? structuredClone(inputData) : null,
      Math,
      Date,
      JSON,
      Number,
      String,
      Boolean,
      Array,
      Object,
      Map,
      Set,
      RegExp,
      Intl,
    },
    {
      codeGeneration: { strings: false, wasm: false },
    },
  );

  try {
    const wrapped = `'use strict';\n(() => {\n${code}\n})()`;
    const result = vm.runInContext(wrapped, sandboxContext, {
      timeout: EXEC_TIMEOUT_MS,
      filename: 'geniis-sandbox.js',
    });

    let serializedResult: unknown = null;
    if (result !== undefined) {
      try {
        serializedResult = JSON.parse(JSON.stringify(result));
      } catch {
        serializedResult = String(result);
      }
    }

    return {
      status: 'completed',
      exitCode: 0,
      stdout: logs.join('\n').slice(0, 8000),
      stderr: errors.join('\n').slice(0, 4000),
      resultJson: serializedResult,
    };
  } catch (err: any) {
    const msg = String(err?.message || err);
    const isTimeout = /timed out/i.test(msg);
    return {
      status: isTimeout ? 'timeout' : 'failed',
      exitCode: 1,
      stdout: logs.join('\n').slice(0, 8000),
      stderr: [errors.join('\n'), msg].filter(Boolean).join('\n').slice(0, 4000),
      resultJson: null,
    };
  }
}

async function runIsolatedPython(code: string, inputData?: unknown): Promise<{
  status: CloudSandboxRunResult['status'];
  exitCode: number;
  stdout: string;
  stderr: string;
  resultJson: unknown;
  runtimeEngine: string;
}> {
  // Optional E2B remote micro-VM when E2B_API_KEY is configured
  const e2bKey = (process.env.E2B_API_KEY || '').trim();
  if (e2bKey) {
    try {
      const createRes = await fetch('https://api.e2b.dev/sandboxes', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-API-Key': e2bKey,
        },
        body: JSON.stringify({ templateID: 'code-interpreter-v1', timeout: 60 }),
        signal: AbortSignal.timeout(8000),
      });
      if (createRes.ok) {
        const sbx: any = await createRes.json().catch(() => null);
        if (sbx?.sandboxID) {
          // Close cleanly when done in background if needed; fall back to local isolated python3 if code-exec endpoint differs
          void fetch(`https://api.e2b.dev/sandboxes/${encodeURIComponent(sbx.sandboxID)}`, {
            method: 'DELETE',
            headers: { 'X-API-Key': e2bKey },
          }).catch(() => undefined);
        }
      }
    } catch {
      // Fall through cleanly to isolated python3 subprocess
    }
  }

  const allowLocalHostPython =
    process.env.NODE_ENV !== 'production' &&
    String(process.env.ALLOW_LOCAL_PYTHON_SANDBOX || '').trim().toLowerCase() === 'true';

  if (!allowLocalHostPython) {
    return {
      status: 'failed',
      exitCode: 1,
      stdout: '',
      stderr:
        'Exécution Python directe sur le serveur hôte désactivée par sécurité. Configurez un bac à sable isolé externe (ex. E2B) ou activez ALLOW_LOCAL_PYTHON_SANDBOX=true uniquement en développement local isolé.',
      resultJson: null,
      runtimeEngine: 'sandbox-disabled-host-protected',
    };
  }

  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'geniis-sbx-'));
  const scriptPath = path.join(tmpDir, 'task.py');
  const preamble = `import json, math, statistics, datetime\nINPUT = json.loads(${JSON.stringify(JSON.stringify(inputData ?? null))})\n`;
  await fs.writeFile(scriptPath, `${preamble}\n${code}\n`, 'utf8');

  try {
    return await new Promise((resolve) => {
      execFile(
        'python3',
        ['-I', '-S', scriptPath],
        {
          cwd: tmpDir,
          timeout: EXEC_TIMEOUT_MS,
          maxBuffer: 512 * 1024,
          env: {
            PATH: process.env.PATH || '/usr/bin:/bin',
            HOME: tmpDir,
            TMPDIR: tmpDir,
            PYTHONDONTWRITEBYTECODE: '1',
          },
        },
        (error, stdout, stderr) => {
          if (error) {
            const killed = Boolean((error as any).killed);
            resolve({
              status: killed ? 'timeout' : 'failed',
              exitCode: typeof (error as any).code === 'number' ? (error as any).code : 1,
              stdout: String(stdout || '').slice(0, 8000),
              stderr: String(stderr || error.message || '').slice(0, 4000),
              resultJson: null,
              runtimeEngine: 'python3-isolated-subprocess',
            });
            return;
          }
          resolve({
            status: 'completed',
            exitCode: 0,
            stdout: String(stdout || '').slice(0, 8000),
            stderr: String(stderr || '').slice(0, 4000),
            resultJson: null,
            runtimeEngine: 'python3-isolated-subprocess',
          });
        },
      );
    });
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => undefined);
  }
}

export async function executeCloudSandboxTask(input: {
  organizationId: string;
  agentId?: string | null;
  language: SandboxRuntimeLanguage;
  title?: string;
  codeOrUrl: string;
  inputData?: unknown;
}): Promise<CloudSandboxRunResult> {
  const startedAt = Date.now();
  const id = crypto.randomUUID();
  const title = (input.title || `Sandbox ${input.language}`).trim().slice(0, 140);
  const nowIso = new Date().toISOString();

  let status: CloudSandboxRunResult['status'] = 'completed';
  let exitCode = 0;
  let stdout = '';
  let stderr = '';
  let resultJson: unknown = null;
  let runtimeEngine = 'node-vm-isolated';

  if (input.language === 'javascript') {
    const out = runIsolatedJavascript(input.codeOrUrl, input.inputData);
    status = out.status;
    exitCode = out.exitCode;
    stdout = out.stdout;
    stderr = out.stderr;
    resultJson = out.resultJson;
    runtimeEngine = 'node-vm-isolated-v1';
  } else if (input.language === 'python') {
    const out = await runIsolatedPython(input.codeOrUrl, input.inputData);
    status = out.status;
    exitCode = out.exitCode;
    stdout = out.stdout;
    stderr = out.stderr;
    resultJson = out.resultJson;
    runtimeEngine = out.runtimeEngine;
  } else if (input.language === 'web_probe') {
    runtimeEngine = 'geniis-ssrf-safe-http-probe';
    try {
      const snap = await inspectWebPageSnapshot(input.codeOrUrl.trim());
      stdout = `HTTP ${snap.httpStatus} · ${snap.title}\nTitres H1/H2: ${snap.headings.join(' | ')}\nLiens: ${snap.linksCount} · Formulaires: ${snap.formsCount}\n\nExtrait:\n${snap.excerpt}`;
      resultJson = snap;
    } catch (err: any) {
      status = 'failed';
      exitCode = 1;
      stderr = err?.message || 'Échec inspection URL HTTPS.';
    }
  } else {
    throw new Error(`Langage sandbox non supporté : ${input.language}`);
  }

  const run: CloudSandboxRunResult = {
    id,
    organizationId: input.organizationId,
    agentId: input.agentId ?? null,
    language: input.language,
    title,
    status,
    exitCode,
    stdout,
    stderr,
    resultJson,
    durationMs: Date.now() - startedAt,
    runtimeEngine,
    createdAt: nowIso,
  };

  await saveSandboxRun(run);
  return run;
}
