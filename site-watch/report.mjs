#!/usr/bin/env node
// Site watch report: turns site-watch/out/results/*.json into problems, a fix prompt per problem,
// an optional Claude fixer session, and one email to info@revaudio.net.
//
//   node site-watch/report.mjs analyze            -> out/problems.json + out/summary.md (no network, no secrets)
//   node site-watch/report.mjs fire               -> starts the fixer routine for NEW code problems (needs SW_FIRE_TOKEN)
//   node site-watch/report.mjs email [--dry-run]  -> sends the email via Resend (needs RESEND_KEY); --dry-run writes out/email.html
//
// Environment (all optional except the secrets for their own step):
//   SW_MODE deploy|weekly|manual   SW_EMAIL always|on-fail   SW_SHA   SW_RUN_URL   SW_SMOKE (conclusion)   SW_SMOKE_URL
//   SW_AUTOFIX on|off   SW_FIRE_URL   SW_FIRE_TOKEN (secret)   SW_STATE_DIR (cached: which problems were already sent)
//   RESEND_KEY (secret)   SW_TO (default info@revaudio.net)   SW_FROM
import { readFileSync, writeFileSync, existsSync, readdirSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(HERE, 'out');
const ROOT = join(HERE, '..');
const env = process.env;
const MODE = env.SW_MODE || 'manual';
const SITE = 'https://revaudio.net';
const TODAY = new Date().toISOString().slice(0, 10);
const MAX_FIRES_PER_DAY = 3;

const readJson = (p, fallback) => { try { return JSON.parse(readFileSync(p, 'utf8')); } catch { return fallback; } };
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// ---------- analyze ----------

// where a page's code most likely lives
function fileHint(path) {
  if (!path || path === '(site)') return 'src/layouts/BaseLayout.astro or a component on every page';
  const name = path.replace(/^\/|\/$/g, '') || 'index';
  if (existsSync(join(ROOT, 'src/pages', `${name}.astro`))) return `src/pages/${name}.astro`;
  if (existsSync(join(ROOT, 'src/pages', name, 'index.astro'))) return `src/pages/${name}/index.astro`;
  return `src/pages/[slug].astro + src/data/plugins.ts (slug '${name}')`;
}

// a stable fingerprint: no blob ids, no build hashes, no numbers that change per visit
const norm = (s) => s
  .replace(/blob:[^\s,)]+/g, 'blob:…')
  .replace(/\.[A-Za-z0-9_-]{8,}\.(js|css|webp|png|jpg|avif|woff2?)/g, '.…$1')
  .replace(/\?[^\s"')]*/g, '')
  .replace(/\b\d{3,}\b/g, '#')
  .slice(0, 160);

function classify(line) {
  if (/^CSP: /.test(line)) return { owner: 'yoni-gil', what: 'The browser blocked something (Content Security Policy)' };
  // 403 / 429 / 5xx / no answer for the page itself = Cloudflare or the host (a bot block on GitHub's runner, a rate limit), not site code
  if (/^HTTP (403|429|5\d\d|no answer) for the page itself|^did not load/.test(line)) return { owner: 'yoni-gil', what: 'The page did not load (hosting / Cloudflare)' };
  if (/^HTTP \d+ for the page itself/.test(line)) return { owner: 'code', what: 'The page itself is missing or broken' };
  if (/^JS error/.test(line)) return { owner: 'code', what: 'A JavaScript error on the page' };
  if (/^console error/.test(line)) return { owner: 'code', what: 'An error in the browser console' };
  if (/^HTTP (403|429): https:\/\/revaudio\.net\//.test(line)) return { owner: 'yoni-gil', what: 'Cloudflare refused a file (bot block / rate limit)' };
  if (/^HTTP \d+: https:\/\/revaudio\.net\//.test(line)) return { owner: 'code', what: 'A file the page loads is missing' };
  if (/^HTTP \d+: /.test(line)) return { owner: 'outside', what: 'An outside service the page uses failed' };
  return { owner: 'code', what: 'A problem on the page' };
}

function analyze() {
  const dir = join(OUT, 'results');
  const recs = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => readJson(join(dir, f), null)).filter(Boolean) : [];
  const pages = recs.filter((r) => r.kind === 'page');
  // 1. every problem line, classified
  const items = [];
  for (const r of pages) for (const line of r.problems || []) items.push({ r, line, n: norm(line), ...classify(line) });
  // 2. the same error on 4+ pages is one site-wide problem
  const pathsByNorm = new Map();
  for (const it of items) { const s = pathsByNorm.get(it.n) || new Set(); s.add(it.r.path); pathsByNorm.set(it.n, s); }
  // 3. one problem per page and owner (a 404 page is one problem, not three lines)
  const SEVERITY = ['The page did not load (hosting / Cloudflare)', 'The page itself is missing or broken', 'A JavaScript error on the page',
    'The browser blocked something (Content Security Policy)', 'A file the page loads is missing', 'An error in the browser console', 'A problem on the page'];
  const groups = new Map();
  for (const it of items) {
    const site = (pathsByNorm.get(it.n)?.size || 0) >= 4;
    const path = site ? '(site)' : it.r.path;
    const key = `${path}|${it.owner}`;
    const g = groups.get(key) || { path, owner: it.owner, url: site ? SITE + '/' : it.r.url, projects: [], whats: new Set(), norms: new Set(), evidence: [], pages: new Set() };
    if (!g.projects.includes(it.r.project)) g.projects.push(it.r.project);
    g.whats.add(it.what); g.pages.add(it.r.path);
    if (!g.norms.has(it.n)) { g.norms.add(it.n); if (g.evidence.length < 4) g.evidence.push(it.line); }
    groups.set(key, g);
  }
  const problems = [...groups.values()].map((g) => {
    const what = SEVERITY.find((w) => g.whats.has(w)) || 'A problem on the page';
    const more = g.whats.size > 1 ? ` (+${g.whats.size - 1} more kind${g.whats.size > 2 ? 's' : ''})` : '';
    return { id: `page|${g.path}|${g.owner}|${what}`, owner: g.owner,
      title: `${what} on ${g.path === '(site)' ? 'many pages' : g.path}${more}`, path: g.path, url: g.url, projects: g.projects, pages: [...g.pages],
      evidence: g.evidence, test: g.path === '(site)' ? 'page ' : `page ${g.path}`, hint: fileHint(g.path) };
  });
  const links = recs.find((r) => r.kind === 'links');
  for (const line of links?.problems || []) {
    const fp = `link|${norm(line.split(' answers ')[0])}`;
    problems.push({ id: fp, owner: 'code', title: `A broken internal link: ${line.split(' ')[0]}`, path: (line.match(/linked from (\S+)\)/) || [])[1] || '/',
      url: SITE + line.split(' ')[0], projects: ['laptop'], evidence: [line], test: 'internal links answer', hint: 'the page that links to it (see "linked from")' });
  }
  const prices = recs.find((r) => r.kind === 'prices');
  for (const line of prices?.problems || []) {
    problems.push({ id: `price|${norm(line)}`, owner: 'decision', title: `A price does not match Paddle: ${line.split(' ')[0]}`, path: '/', url: SITE + '/',
      projects: ['laptop'], evidence: [line], test: 'buy prices match Paddle', hint: 'src/data/plugins.ts (introPriceUsd / regularPriceUsd / paddlePriceId) or the Paddle dashboard' });
  }
  const downloads = recs.find((r) => r.kind === 'downloads');
  for (const line of downloads?.problems || []) {
    problems.push({ id: `downloads|${norm(line)}`, owner: 'yoni-gil', title: 'A download link is broken (licence worker board)', path: '/downloads',
      url: downloads.url, projects: ['laptop'], evidence: [line], test: 'download links (worker board)', hint: 'the licence worker BUILD_MAP (Revlimiter repo, tools/RevLicenseKeygen/gumroad-worker), wiki distribute-release' });
  }
  if (env.SW_SMOKE === 'failure') {
    problems.push({ id: `smoke|${env.SW_SMOKE}`, owner: 'code', title: `The smoke test is red on main (${env.SW_SMOKE})`, path: '(repo)', url: env.SW_SMOKE_URL || '',
      projects: ['CI'], evidence: [`GitHub Actions "Smoke test" for ${short(env.SW_SHA)} ended: ${env.SW_SMOKE}`], test: '', hint: 'tests/*.spec.ts or playwright.config.ts (npm test)' });
  }

  const expected = readJson(join(OUT, 'expected.json'), null);
  const want = expected ? expected.pages * expected.projects : 0;
  if (!expected || pages.length < want || !links || !prices || !downloads) {
    problems.push({ id: 'watcher|broke', owner: 'watcher', title: 'The site watch itself broke: some checks wrote no result', path: '(watch)', url: env.SW_RUN_URL || '',
      projects: ['CI'], evidence: [`${pages.length} of ${want || '?'} page checks wrote a result; links ${links ? 'ok' : 'missing'}, prices ${prices ? 'ok' : 'missing'}, downloads ${downloads ? 'ok' : 'missing'}`],
      test: '', hint: 'the GitHub run log of "Check the live site" (browser install, a timeout, a crash)' });
  }

  const known = readJson(join(HERE, 'known-issues.json'), []);
  for (const p of problems) {
    const k = known.find((k) => { try { return new RegExp(k.match).test(p.id) || new RegExp(k.match).test(p.title); } catch { return false; } });
    if (k) { p.known = true; p.knownNote = `${k.owner}: ${k.note}`; }
  }
  for (const p of problems) p.prompt = promptFor(p);

  const pagesOk = pages.filter((r) => !(r.problems || []).length).length;
  const status = {
    mode: MODE, sha: env.SW_SHA || '', runUrl: env.SW_RUN_URL || '', date: TODAY,
    pagesChecked: pages.length, pagesOk,
    links: links ? `${links.checked} internal links, ${links.problems.length} broken` : 'not checked',
    prices: prices ? `${(prices.rows || []).filter((r) => !r.problem).length} of ${(prices.rows || []).length} prices match Paddle` : 'not checked',
    downloads: downloads ? (downloads.problems.length ? 'BROKEN' : 'all download links OK') : 'not checked',
    smoke: env.SW_SMOKE || 'unknown', smokeUrl: env.SW_SMOKE_URL || '',
  };
  const stateDir = env.SW_STATE_DIR || join(OUT, 'state');
  mkdirSync(stateDir, { recursive: true });
  const statePath = join(stateDir, 'fired.json');
  const state = readJson(statePath, { days: {}, sent: {}, mailed: {} });
  state.mailed ||= {};
  const now = new Set(problems.map((p) => p.id));
  for (const id of Object.keys(state.sent)) if (!now.has(id)) delete state.sent[id];
  for (const id of Object.keys(state.mailed)) if (!now.has(id)) delete state.mailed[id];
  writeFileSync(statePath, JSON.stringify(state, null, 2));
  for (const p of problems) p.mailedBefore = !!state.mailed[p.id];
  const fresh = problems.filter((p) => !p.known);
  const out = { status, problems, fresh: fresh.map((p) => p.id), shots: pages.map((r) => ({ path: r.path, project: r.project, shot: r.shot, bad: (r.problems || []).length > 0 })) };
  mkdirSync(OUT, { recursive: true });
  writeFileSync(join(OUT, 'problems.json'), JSON.stringify(out, null, 2));
  writeFileSync(join(OUT, 'summary.md'), summaryMd(out));
  if (env.GITHUB_STEP_SUMMARY) writeFileSync(env.GITHUB_STEP_SUMMARY, summaryMd(out), { flag: 'a' });
  console.log(`site-watch: ${pages.length} page checks, ${problems.length} problems (${fresh.length} new)`);
  return out;
}

const short = (sha) => (sha || '').slice(0, 7);

function promptFor(p) {
  const where = p.path === '(site)' ? `pages ${p.pages.slice(0, 6).join(', ')}${p.pages.length > 6 ? ' …' : ''}` : p.url;
  const ev = p.evidence.slice(0, 3).map((e) => `- ${e.length > 240 ? e.slice(0, 240) + '…' : e}`).join('\n');
  if (p.owner === 'yoni-gil') {
    return [`RevAudio site watch ${TODAY}: not a site-code fix, for Yoni/Gil.`, `Problem: ${p.title} (${where}; ${p.projects.join(' + ')})`, `Evidence:\n${ev}`,
      `Where to look: ${p.hint}. CSP lives in the Cloudflare Transform Rule (dashboard), not in the repo.`,
      `Check it again after the fix: GitHub → revaudioplugins/revaudio-website → Actions → "Site watch (live)" → Run workflow.`].join('\n');
  }
  if (p.owner === 'outside' || p.owner === 'watcher') {
    return [`RevAudio site watch ${TODAY}: ${p.owner === 'watcher' ? 'the watch itself failed' : 'an outside service failed'}, not a site-code fix.`, `Problem: ${p.title} (${where})`, `Evidence:\n${ev}`,
      `Where to look: ${p.hint}. If it keeps happening, check whether the page should still use that service.`].join('\n');
  }
  if (p.owner === 'decision') {
    return [`RevAudio site watch ${TODAY}: a price decision, for Gil/Dan.`, `Problem: ${p.title}`, `Evidence:\n${ev}`,
      `The site's price is in ${p.hint}. Decide which one is right before anything changes; never change a price without Gil's or Dan's word.`].join('\n');
  }
  const verify = p.test
    ? `npx playwright test -c site-watch/playwright.config.ts -g "${p.test.replace(/"/g, '')}" (the live site, after deploy) and npm test (the built preview)`
    : 'npm test (the built preview, the same suite as GitHub\'s "Smoke test")';
  return [`Fix on revaudio.net (RevAudio site watch, ${TODAY}).`, `Problem: ${p.title} (${where}; ${p.projects.join(' + ')})`, `Evidence:\n${ev}`,
    `Likely source: ${p.hint}`,
    `Repo revaudioplugins/revaudio-website (Astro). Start a new branch from origin/main. Find the root cause, make the smallest fix.`,
    `Verify: ${verify}.`,
    `Commit, push the branch, open a draft PR. Never push to main or merge: that is a live deploy and waits for Dan's word.`].join('\n');
}

function summaryMd(o) {
  const s = o.status;
  const fresh = o.problems.filter((p) => !p.known);
  const lines = [`## Site watch — ${fresh.length ? `🔴 ${fresh.length} new problem${fresh.length > 1 ? 's' : ''}` : '✅ all clear'} (${s.mode}${s.sha ? ', ' + short(s.sha) : ''})`, '',
    `- Pages: ${s.pagesOk} of ${s.pagesChecked} checks clean (laptop 1312x734 + phone)`, `- Links: ${s.links}`, `- Prices: ${s.prices}`, `- Downloads: ${s.downloads}`, `- Smoke test: ${s.smoke}`, ''];
  for (const p of o.problems) lines.push(`### ${p.known ? '(known) ' : ''}${p.title}`, '', '```', p.prompt, '```', '');
  return lines.join('\n');
}

// ---------- fire (the fixer routine) ----------

async function fire() {
  const o = readJson(join(OUT, 'problems.json'), null);
  if (!o) throw new Error('run analyze first');
  const code = o.problems.filter((p) => !p.known && p.owner === 'code');
  const result = { fired: false, reason: '', sessionUrl: '' };
  const stateDir = env.SW_STATE_DIR || join(OUT, 'state');
  mkdirSync(stateDir, { recursive: true });
  const statePath = join(stateDir, 'fired.json');
  const state = readJson(statePath, { days: {}, sent: {}, mailed: {} });
  const notSent = code.filter((p) => !state.sent[p.id]);
  if (env.SW_AUTOFIX !== 'on') result.reason = 'auto-fix is off (repo variable SITEWATCH_AUTOFIX)';
  else if (!env.SW_FIRE_TOKEN || !env.SW_FIRE_URL) result.reason = 'no fixer token / URL set';
  else if (!code.length) result.reason = 'no new code problems';
  else if (!notSent.length) result.reason = 'these problems were already sent to a fixer session';
  else if ((state.days[TODAY] || 0) >= MAX_FIRES_PER_DAY) result.reason = `already ${MAX_FIRES_PER_DAY} fixer sessions today`;
  else {
    const text = [`site-watch ${TODAY}, mode ${MODE}, commit ${short(o.status.sha)}, run ${o.status.runUrl}`, '',
      ...notSent.map((p, i) => `### Problem ${i + 1}\n${p.prompt}`)].join('\n').slice(0, 60_000);
    let res = null;
    try {
      res = await fetch(env.SW_FIRE_URL, {
        method: 'POST',
        headers: { Authorization: `Bearer ${env.SW_FIRE_TOKEN}`, 'anthropic-beta': 'experimental-cc-routine-2026-04-01', 'anthropic-version': '2023-06-01', 'Content-Type': 'application/json' },
        body: JSON.stringify({ text }),
        signal: AbortSignal.timeout(30_000),
      });
    } catch (e) { result.reason = `the routine API did not answer (${String(e).slice(0, 80)})`; }
    const body = res ? await res.json().catch(() => ({})) : {};
    if (res && res.ok) {
      result.fired = true; result.sessionUrl = body.claude_code_session_url || '';
      state.days = { [TODAY]: (state.days[TODAY] || 0) + 1 };
      for (const p of notSent) state.sent[p.id] = TODAY;
      writeFileSync(statePath, JSON.stringify(state, null, 2));
    } else if (res) result.reason = `the routine did not start (HTTP ${res.status})`;
  }
  writeFileSync(join(OUT, 'fixer.json'), JSON.stringify(result, null, 2));
  console.log(`site-watch fixer: ${result.fired ? 'started ' + result.sessionUrl : result.reason}`);
}

// ---------- email ----------

function shouldMail(o) {
  if (env.SW_EMAIL === 'always' || MODE === 'weekly') return true;
  return o.problems.some((p) => !p.known && !p.mailedBefore);
}

function rememberMailed(o) {
  const statePath = join(env.SW_STATE_DIR || join(OUT, 'state'), 'fired.json');
  const state = readJson(statePath, { days: {}, sent: {}, mailed: {} });
  state.mailed ||= {};
  for (const p of o.problems) if (!p.known) state.mailed[p.id] ||= TODAY;
  writeFileSync(statePath, JSON.stringify(state, null, 2));
}

function buildEmail(o, dry) {
  const s = o.status;
  const fresh = o.problems.filter((p) => !p.known);
  const knownList = o.problems.filter((p) => p.known);
  const fixer = readJson(join(OUT, 'fixer.json'), null);
  const attachments = [];
  const img = (rel, w) => {
    const file = join(OUT, rel);
    if (!existsSync(file)) return '<span style="color:#999">no picture</span>';
    const b64 = readFileSync(file).toString('base64');
    if (dry) return `<img src="data:image/jpeg;base64,${b64}" width="${w}" style="display:block;border:1px solid #ddd">`;
    const cid = `shot${attachments.length}`;
    attachments.push({ filename: rel.replace(/\//g, '-'), content: b64, content_id: cid });
    return `<img src="cid:${cid}" width="${w}" style="display:block;border:1px solid #ddd">`;
  };
  const badge = (owner) => ({ code: '#b3261e', 'yoni-gil': '#8a5a00', decision: '#3d4ea8', outside: '#555', watcher: '#555' }[owner] || '#555');
  const ownerName = (owner) => ({ code: 'site code', 'yoni-gil': 'for Yoni / Gil', decision: 'a decision', outside: 'outside service', watcher: 'the watch itself' }[owner] || owner);
  const word = MODE === 'deploy' ? 'new' : 'open';
  const subject = fresh.length
    ? `[RevAudio site] 🔴 ${fresh.length} ${word} problem${fresh.length > 1 ? 's' : ''}${MODE === 'deploy' ? ' after deploy ' + short(s.sha) : ''}`
    : `[RevAudio site] ✅ All clear — ${s.pagesChecked} page checks (${MODE === 'weekly' ? 'weekly' : MODE})`;
  const h = [];
  h.push(`<div style="font-family:-apple-system,Segoe UI,Arial,sans-serif;font-size:14px;color:#111;max-width:760px">`);
  h.push(`<h2 style="margin:0 0 6px">${fresh.length ? `🔴 ${fresh.length} ${word} problem${fresh.length > 1 ? 's' : ''} on revaudio.net` : '✅ revaudio.net looks right'}</h2>`);
  h.push(`<p style="margin:0 0 14px;color:#555">${esc(s.date)} · ${esc(MODE)}${s.sha ? ' · commit ' + esc(short(s.sha)) : ''}${s.runUrl ? ` · <a href="${esc(s.runUrl)}">the run on GitHub</a>` : ''}</p>`);
  if (fixer?.fired && fixer.sessionUrl) h.push(`<p style="background:#eef6ee;padding:10px;border-radius:6px">🤖 Claude is already working on the code problems: <a href="${esc(fixer.sessionUrl)}">open the session</a>. It opens a draft PR and never merges.</p>`);
  else if (fresh.some((p) => p.owner === 'code') && fixer?.reason) h.push(`<p style="color:#555">No fixer session: ${esc(fixer.reason)}. Paste a prompt below into a Claude session.</p>`);
  for (const p of fresh) {
    h.push(`<div style="border:1px solid #ddd;border-radius:8px;padding:10px 12px;margin:0 0 12px">`);
    h.push(`<div><span style="background:${badge(p.owner)};color:#fff;border-radius:4px;padding:1px 6px;font-size:12px">${ownerName(p.owner)}</span> <b>${esc(p.title)}</b></div>`);
    h.push(`<div style="color:#555;margin:4px 0">${p.url ? `<a href="${esc(p.url)}">${esc(p.url)}</a> · ` : ''}${esc(p.projects.join(' + '))}</div>`);
    h.push(`<div style="color:#555;font-size:12px;margin:6px 0 2px">Fix prompt — copy into a Claude session:</div>`);
    h.push(`<pre style="white-space:pre-wrap;background:#f6f6f6;border-radius:6px;padding:8px;font-size:12px;margin:0">${esc(p.prompt)}</pre></div>`);
  }
  h.push(`<table style="border-collapse:collapse;margin:6px 0 14px;font-size:13px">`);
  const row = (k, v, ok) => h.push(`<tr><td style="padding:2px 10px 2px 0">${ok ? '✅' : '🔴'} ${esc(k)}</td><td style="padding:2px 0;color:#333">${v}</td></tr>`);
  row('Pages', `${s.pagesOk} of ${s.pagesChecked} checks clean (laptop 1312x734 + iPhone)`, s.pagesOk === s.pagesChecked);
  row('Links', esc(s.links), !/[1-9]\d* broken/.test(s.links));
  row('Prices', esc(s.prices), !o.problems.some((p) => p.id.startsWith('price|')));
  row('Downloads', esc(s.downloads), s.downloads !== 'BROKEN');
  row('Smoke test', s.smokeUrl ? `<a href="${esc(s.smokeUrl)}">${esc(s.smoke)}</a>` : esc(s.smoke), ['success', 'unknown'].includes(s.smoke));
  h.push(`</table>`);
  if (knownList.length) {
    h.push(`<p style="margin:0 0 4px"><b>Known, already owned</b> (site-watch/known-issues.json):</p><ul style="margin:0 0 14px">`);
    for (const p of knownList) h.push(`<li>${esc(p.title)} — ${esc(p.knownNote)}</li>`);
    h.push(`</ul>`);
  }
  // pictures: every page on the weekly mail, only the failing ones after a deploy
  const byPath = new Map();
  for (const x of o.shots) { const r = byPath.get(x.path) || { path: x.path, bad: false }; r[x.project] = x.shot; r.bad ||= x.bad; byPath.set(x.path, r); }
  const showAll = MODE === 'weekly' || env.SW_EMAIL === 'always';
  const rows = [...byPath.values()].filter((r) => showAll || r.bad);
  if (rows.length) {
    h.push(`<p style="margin:0 0 6px"><b>${showAll ? 'Every page, first screen' : 'The pages with a problem'}</b> (laptop · phone):</p><table style="border-collapse:collapse">`);
    for (const r of rows) {
      h.push(`<tr><td colspan="2" style="padding:8px 0 2px;font-size:13px">${r.bad ? '🔴' : '✅'} <a href="${SITE}${esc(r.path)}">${esc(r.path)}</a></td></tr>`);
      h.push(`<tr><td style="padding:0 8px 0 0;vertical-align:top">${r.laptop ? img(r.laptop, 420) : ''}</td><td style="vertical-align:top">${r.phone ? img(r.phone, 130) : ''}</td></tr>`);
    }
    h.push(`</table>`);
  }
  h.push(`<p style="color:#777;font-size:12px;margin-top:16px">From .github/workflows/live-check.yml in revaudioplugins/revaudio-website: after every deploy (mails only on a new problem) and every Monday 07:00 Israel. It sends no analytics beacon, no form and no checkout (its page loads still show in Cloudflare's raw request counts). Turn off: GitHub → Actions → "Site watch (live)" → ⋯ → Disable workflow. Details: site-watch/README.md.</p></div>`);
  return { subject, html: h.join('\n'), attachments };
}

async function email(dry) {
  const o = readJson(join(OUT, 'problems.json'), null);
  if (!o) throw new Error('run analyze first');
  if (!dry && !shouldMail(o)) { console.log('site-watch email: nothing new, no mail'); return; }
  const { subject, html, attachments } = buildEmail(o, dry);
  if (dry) {
    writeFileSync(join(OUT, 'email.html'), `<!doctype html><meta charset="utf-8"><title>${esc(subject)}</title><p style="font:13px sans-serif;color:#777">Subject: ${esc(subject)}</p>${html}`);
    console.log(`site-watch email (dry run): ${join(OUT, 'email.html')} — subject: ${subject}`);
    return;
  }
  if (!env.RESEND_KEY) { console.log('site-watch email: skipped (no RESEND_KEY secret). The report is in the run summary and the artifact.'); return; }
  let res;
  try {
    res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.RESEND_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: env.SW_FROM || 'RevAudio Site Watch <sitewatch@revaudio.net>', to: [env.SW_TO || 'info@revaudio.net'], subject, html, attachments }),
      signal: AbortSignal.timeout(60_000),
    });
  } catch (e) { console.error(`site-watch email: Resend did not answer (${String(e).slice(0, 120)})`); process.exitCode = 1; return; }
  const body = await res.text();
  if (!res.ok) { console.error(`site-watch email: Resend answered ${res.status}: ${body.slice(0, 300)}`); process.exitCode = 1; return; }
  rememberMailed(o);
  console.log(`site-watch email: sent (${subject})`);
}

const cmd = process.argv[2];
const dry = process.argv.includes('--dry-run');
if (cmd === 'analyze') analyze();
else if (cmd === 'fire') await fire();
else if (cmd === 'email') await email(dry);
else { console.error('usage: report.mjs analyze | fire | email [--dry-run]'); process.exit(2); }
