#!/usr/bin/env node
/**
 * MasterHRMS — Phase D Live Multi-Persona API Authorization & Tenant Isolation Runner (P1–P9)
 *
 * Security & Hygiene:
 * - Zero hardcoded emails, passwords, tenant slugs, or tokens.
 * - Credentials are read exclusively from environment variables (never printed or persisted).
 * - Read-only API probes (no DB writes, no mutations to business records).
 *
 * Usage (PowerShell):
 *   $env:QA_API_BASE_URL = "http://127.0.0.1:4000"   # or https://www.masterhrms.com
 *   $env:QA_P1_EMAIL = "..."; $env:QA_P1_PASSWORD = "..."
 *   $env:QA_P2_EMAIL = "..."; $env:QA_P2_PASSWORD = "..."
 *   $env:QA_P9_EMAIL = "..."; $env:QA_P9_PASSWORD = "..."
 *   # Optional personas: QA_P3_*, QA_P4_*, QA_P5_*, QA_P6_*, QA_P7_*, QA_P8_*, QA_TENANT_B_*
 *   node mobile-app/scripts/phase-d-persona-verify.mjs
 */

import http from 'node:http';
import https from 'node:https';
import { URL } from 'node:url';

const BASE_URL = (process.env.QA_API_BASE_URL || 'http://127.0.0.1:4000').replace(/\/+$/, '');

if (process.argv.includes('--help') || process.argv.includes('-h')) {
  console.log(`MasterHRMS Phase D Multi-Persona Verifier (P1–P9)
Target API: ${BASE_URL}

Environment variables (set any subset to test those personas):
  QA_API_BASE_URL        Default: http://127.0.0.1:4000
  QA_P1_EMAIL / QA_P1_PASSWORD       Normal Employee (non-HR, 403 on HR endpoints)
  QA_P2_EMAIL / QA_P2_PASSWORD       Full HR Admin / Manager (HR + ESS dual mode)
  QA_P3_EMAIL / QA_P3_PASSWORD       Manager with Direct Reports (non-HR, canApprove=true)
  QA_P4_EMAIL / QA_P4_PASSWORD       Restricted HR (granular perms, 403 on payroll)
  QA_P5_EMAIL / QA_P5_PASSWORD       Employee + Assigned Core Modules
  QA_P6_EMAIL / QA_P6_PASSWORD       Tenant with NO Optional Add-ons
  QA_P7_EMAIL / QA_P7_PASSWORD       Tenant with Optional Add-ons Enabled
  QA_P8_EMAIL / QA_P8_PASSWORD       Dual-Mode User (HR + Employee self-service)
  QA_P9_EMAIL / QA_P9_PASSWORD       Super Admin (Negative: MUST return 403)
  QA_TENANT_B_EMAIL / QA_TENANT_B_PASSWORD  Second tenant for cross-tenant isolation probe
`);
  process.exit(0);
}

function apiRequest(method, path, body = null, extraHeaders = {}) {
  return new Promise((resolve, reject) => {
    const url = new URL(`${BASE_URL}${path}`);
    const lib = url.protocol === 'https:' ? https : http;
    const payload = body ? JSON.stringify(body) : null;
    const req = lib.request(
      {
        hostname: url.hostname,
        port: url.port || (url.protocol === 'https:' ? 443 : 80),
        path: `${url.pathname}${url.search}`,
        method,
        timeout: 15000,
        headers: {
          'Content-Type': 'application/json',
          'X-Client-Platform': 'mobile',
          ...(payload ? { 'Content-Length': Buffer.byteLength(payload) } : {}),
          ...extraHeaders,
        },
      },
      (res) => {
        let raw = '';
        res.on('data', (chunk) => (raw += chunk));
        res.on('end', () => {
          let json = null;
          try {
            json = JSON.parse(raw);
          } catch {
            // non-JSON response
          }
          resolve({ status: res.statusCode || 0, json });
        });
      }
    );
    req.on('error', reject);
    req.on('timeout', () => req.destroy(new Error(`Timeout calling ${method} ${path}`)));
    if (payload) req.write(payload);
    req.end();
  });
}

function extractAuth(res) {
  const root = res.json?.data || res.json || {};
  const token = root.accessToken || root.token || null;
  const user = root.user || {};
  const tenantId = user.tenantId || root.tenant?.id || '';
  return { token, user, tenantId };
}

function authHeaders(token, tenantId) {
  return {
    Authorization: `Bearer ${token}`,
    ...(tenantId ? { 'X-Tenant-Id': tenantId } : {}),
  };
}

const report = [];
function record(persona, check, status, detail = '') {
  report.push({ persona, check, status, detail });
  const tag = status === 'PASS' ? 'PASS' : status === 'SKIP' ? 'SKIP' : 'FAIL';
  console.log(`[${tag}] (${persona}) ${check}${detail ? ` — ${detail}` : ''}`);
}

async function loginPersona(persona, emailEnv, passEnv, tenantEnv = null) {
  const email = (process.env[emailEnv] || '').trim();
  const password = process.env[passEnv] || '';
  const tenantSlug = tenantEnv ? (process.env[tenantEnv] || '').trim() : '';
  if (!email || !password) {
    record(persona, 'Credentials configured', 'SKIP', `Set ${emailEnv} and ${passEnv}`);
    return null;
  }
  const res = await apiRequest(
    'POST',
    '/api/v1/auth/login',
    { email, password },
    tenantSlug ? { 'X-Tenant-Slug': tenantSlug } : {}
  );
  if (res.status === 423) {
    record(persona, 'Login', 'FAIL', 'HTTP 423 ACCOUNT_LOCKED (wait for lockout cooldown)');
    return { locked: true, res };
  }
  return { locked: false, res };
}

async function logoutSafe(token, tenantId) {
  if (!token) return;
  try {
    await apiRequest('POST', '/api/v1/auth/logout', {}, authHeaders(token, tenantId));
  } catch {
    // ignore cleanup errors
  }
}

async function run() {
  console.log(`MasterHRMS Phase D Live Persona Verification -> ${BASE_URL}\n`);

  let p1Session = null;
  let p2Session = null;

  // ── P1: Normal Employee ──
  const p1Login = await loginPersona('P1', 'QA_P1_EMAIL', 'QA_P1_PASSWORD', 'QA_P1_TENANT');
  if (p1Login && !p1Login.locked) {
    const auth = extractAuth(p1Login.res);
    const ok = p1Login.res.status === 200 && Boolean(auth.token);
    record('P1', 'Mobile login returns 200 + token', ok ? 'PASS' : 'FAIL', `HTTP ${p1Login.res.status}`);
    if (ok) {
      p1Session = auth;
      const h = authHeaders(auth.token, auth.tenantId);
      for (const ep of [
        '/api/v1/auth/me',
        '/api/v1/mobile/bootstrap',
        '/api/v1/me/dashboard',
        '/api/v1/me/payslips',
        '/api/v1/me/leaves',
        '/api/v1/me/documents',
      ]) {
        const r = await apiRequest('GET', ep, null, h);
        record('P1', `ESS GET ${ep} returns 200`, r.status === 200 ? 'PASS' : 'FAIL', `HTTP ${r.status}`);
      }
      for (const ep of [
        '/api/v1/hr/employees',
        '/api/v1/hr/payroll/runs',
        '/api/v1/hr/dashboard',
        '/api/v1/hr/compliance/posh/overview',
      ]) {
        const r = await apiRequest('GET', ep, null, h);
        record('P1-SEC', `Replay Employee JWT to ${ep} returns 403`, r.status === 403 ? 'PASS' : 'FAIL', `HTTP ${r.status}`);
      }
    }
  }

  // ── P2: Full HR Admin / Manager ──
  const p2Login = await loginPersona('P2', 'QA_P2_EMAIL', 'QA_P2_PASSWORD', 'QA_P2_TENANT');
  if (p2Login && !p2Login.locked) {
    const auth = extractAuth(p2Login.res);
    const ok = p2Login.res.status === 200 && Boolean(auth.token);
    record('P2', 'HR Mobile login returns 200 + token', ok ? 'PASS' : 'FAIL', `HTTP ${p2Login.res.status}`);
    if (ok) {
      p2Session = auth;
      const h = authHeaders(auth.token, auth.tenantId);
      for (const ep of [
        '/api/v1/auth/me',
        '/api/v1/mobile/bootstrap',
        '/api/v1/hr/dashboard',
        '/api/v1/hr/employees',
        '/api/v1/mobile/approvals/unified',
        '/api/v1/calendar/events',
      ]) {
        const r = await apiRequest('GET', ep, null, h);
        record('P2', `HR GET ${ep} returns 200`, r.status === 200 ? 'PASS' : 'FAIL', `HTTP ${r.status}`);
      }
    }
  }

  // ── P3: Manager with Direct Reports (Non-HR) ──
  const p3Login = await loginPersona('P3', 'QA_P3_EMAIL', 'QA_P3_PASSWORD', 'QA_P3_TENANT');
  if (p3Login && !p3Login.locked) {
    const auth = extractAuth(p3Login.res);
    if (p3Login.res.status === 200 && auth.token) {
      const h = authHeaders(auth.token, auth.tenantId);
      const appRes = await apiRequest('GET', '/api/v1/mobile/approvals/unified', null, h);
      const canApprove = Boolean((appRes.json?.data || appRes.json)?.canApprove);
      record('P3', 'Manager /approvals/unified returns 200 + canApprove=true', appRes.status === 200 && canApprove ? 'PASS' : 'FAIL', `HTTP ${appRes.status}, canApprove=${canApprove}`);
      const payRes = await apiRequest('GET', '/api/v1/hr/payroll/runs', null, h);
      record('P3-SEC', 'Manager (non-HR) blocked from /hr/payroll/runs (403)', payRes.status === 403 ? 'PASS' : 'FAIL', `HTTP ${payRes.status}`);
      await logoutSafe(auth.token, auth.tenantId);
    } else {
      record('P3', 'Manager login', 'FAIL', `HTTP ${p3Login.res.status}`);
    }
  }

  // ── P4: Restricted HR User (Granular Perms) ──
  const p4Login = await loginPersona('P4', 'QA_P4_EMAIL', 'QA_P4_PASSWORD', 'QA_P4_TENANT');
  if (p4Login && !p4Login.locked) {
    const auth = extractAuth(p4Login.res);
    if (p4Login.res.status === 200 && auth.token) {
      const h = authHeaders(auth.token, auth.tenantId);
      const empRes = await apiRequest('GET', '/api/v1/hr/employees', null, h);
      record('P4', 'Restricted HR permitted endpoint /hr/employees returns 200', empRes.status === 200 ? 'PASS' : 'FAIL', `HTTP ${empRes.status}`);
      const payRes = await apiRequest('GET', '/api/v1/hr/payroll/runs', null, h);
      record('P4-SEC', 'Restricted HR unpermitted /hr/payroll/runs returns 403', payRes.status === 403 ? 'PASS' : 'FAIL', `HTTP ${payRes.status}`);
      await logoutSafe(auth.token, auth.tenantId);
    } else {
      record('P4', 'Restricted HR login', 'FAIL', `HTTP ${p4Login.res.status}`);
    }
  }

  // ── P5: Employee + Assigned Core Modules ──
  const p5Login = await loginPersona('P5', 'QA_P5_EMAIL', 'QA_P5_PASSWORD', 'QA_P5_TENANT');
  if (p5Login && !p5Login.locked) {
    const auth = extractAuth(p5Login.res);
    if (p5Login.res.status === 200 && auth.token) {
      const h = authHeaders(auth.token, auth.tenantId);
      const bootRes = await apiRequest('GET', '/api/v1/mobile/bootstrap', null, h);
      const enabledKeys = (bootRes.json?.data || bootRes.json)?.enabledModuleKeys || [];
      record('P5', '/mobile/bootstrap returns module manifest', bootRes.status === 200 && Array.isArray(enabledKeys) ? 'PASS' : 'FAIL', `modules=${enabledKeys.join(',')}`);
      await logoutSafe(auth.token, auth.tenantId);
    } else {
      record('P5', 'Employee+Modules login', 'FAIL', `HTTP ${p5Login.res.status}`);
    }
  }

  // ── P6: Tenant with NO Optional Add-ons ──
  const p6Login = await loginPersona('P6', 'QA_P6_EMAIL', 'QA_P6_PASSWORD', 'QA_P6_TENANT');
  if (p6Login && !p6Login.locked) {
    const auth = extractAuth(p6Login.res);
    if (p6Login.res.status === 200 && auth.token) {
      const h = authHeaders(auth.token, auth.tenantId);
      const meRes = await apiRequest('GET', '/api/v1/auth/me', null, h);
      const activeAddons = (meRes.json?.data || meRes.json)?.activeAddons || [];
      record('P6', 'No-Addons tenant reports empty activeAddons[]', meRes.status === 200 && Array.isArray(activeAddons) && activeAddons.length === 0 ? 'PASS' : 'FAIL', `count=${activeAddons.length}`);
      await logoutSafe(auth.token, auth.tenantId);
    } else {
      record('P6', 'No-Addons tenant login', 'FAIL', `HTTP ${p6Login.res.status}`);
    }
  }

  // ── P7: Tenant with Optional Add-ons Enabled ──
  const p7Login = await loginPersona('P7', 'QA_P7_EMAIL', 'QA_P7_PASSWORD', 'QA_P7_TENANT');
  if (p7Login && !p7Login.locked) {
    const auth = extractAuth(p7Login.res);
    if (p7Login.res.status === 200 && auth.token) {
      const h = authHeaders(auth.token, auth.tenantId);
      const meRes = await apiRequest('GET', '/api/v1/auth/me', null, h);
      const activeAddons = (meRes.json?.data || meRes.json)?.activeAddons || [];
      record('P7', 'Full-Addons tenant reports activeAddons[] > 0', meRes.status === 200 && Array.isArray(activeAddons) && activeAddons.length > 0 ? 'PASS' : 'FAIL', `count=${activeAddons.length}`);
      await logoutSafe(auth.token, auth.tenantId);
    } else {
      record('P7', 'Full-Addons tenant login', 'FAIL', `HTTP ${p7Login.res.status}`);
    }
  }

  // ── P8: Dual-Mode HR + Employee ──
  const p8Login = await loginPersona('P8', 'QA_P8_EMAIL', 'QA_P8_PASSWORD', 'QA_P8_TENANT');
  if (p8Login && !p8Login.locked) {
    const auth = extractAuth(p8Login.res);
    if (p8Login.res.status === 200 && auth.token) {
      const h = authHeaders(auth.token, auth.tenantId);
      const hrRes = await apiRequest('GET', '/api/v1/hr/dashboard', null, h);
      const essRes = await apiRequest('GET', '/api/v1/me/dashboard', null, h);
      record('P8', 'Dual-Mode user accesses both /hr/dashboard & /me/dashboard', hrRes.status === 200 && essRes.status === 200 ? 'PASS' : 'FAIL', `hr=${hrRes.status}, ess=${essRes.status}`);
      await logoutSafe(auth.token, auth.tenantId);
    } else {
      record('P8', 'Dual-Mode login', 'FAIL', `HTTP ${p8Login.res.status}`);
    }
  }

  // ── P9 (Negative): Platform Super Admin Strictly Blocked ──
  const p9Login = await loginPersona('P9', 'QA_P9_EMAIL', 'QA_P9_PASSWORD');
  if (p9Login && !p9Login.locked) {
    const code = p9Login.res.json?.code || p9Login.res.json?.error || '';
    const auth = extractAuth(p9Login.res);
    const blocked = p9Login.res.status === 403 && !auth.token;
    record('P9-SEC', 'Super Admin mobile login strictly blocked (HTTP 403, no JWT)', blocked ? 'PASS' : 'FAIL', `HTTP ${p9Login.res.status} ${code}`);
  }

  // ── Cross-Tenant Isolation (Tenant A token vs Tenant B X-Tenant-Id) ──
  const tbLogin = await loginPersona('Tenant-B', 'QA_TENANT_B_EMAIL', 'QA_TENANT_B_PASSWORD', 'QA_TENANT_B_TENANT');
  if (tbLogin && !tbLogin.locked && p2Session) {
    const authB = extractAuth(tbLogin.res);
    if (tbLogin.res.status === 200 && authB.token && authB.tenantId && authB.tenantId !== p2Session.tenantId) {
      const spoofRes = await apiRequest('GET', '/api/v1/hr/employees', null, authHeaders(p2Session.token, authB.tenantId));
      record('Isolation', 'Tenant A JWT spoofed with Tenant B X-Tenant-Id rejected (403)', spoofRes.status === 403 ? 'PASS' : 'FAIL', `HTTP ${spoofRes.status}`);
      await logoutSafe(authB.token, authB.tenantId);
    } else {
      record('Isolation', 'Cross-tenant isolation check', 'FAIL', `Could not resolve distinct Tenant B (status=${tbLogin.res.status})`);
    }
  }

  if (p1Session) await logoutSafe(p1Session.token, p1Session.tenantId);
  if (p2Session) await logoutSafe(p2Session.token, p2Session.tenantId);

  const passed = report.filter((r) => r.status === 'PASS').length;
  const failed = report.filter((r) => r.status === 'FAIL').length;
  const skipped = report.filter((r) => r.status === 'SKIP').length;
  console.log(`\nPhase D Live API Summary: PASS=${passed}, FAIL=${failed}, SKIP=${skipped}`);
  if (failed > 0) process.exit(1);
}

run().catch((err) => {
  console.error('Phase D runner error:', err instanceof Error ? err.message : String(err));
  process.exit(1);
});
