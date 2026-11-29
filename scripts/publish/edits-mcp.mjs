#!/usr/bin/env node
// Клиент MCP-сервера Edits для Mac (metapilot-native, 127.0.0.1:19501) для /reel-publish.
// Токен берётся из ~/.claude.json (mcpServers.metapilot-native.headers.Authorization) и нигде не печатается.
// Подключение сервера делает человек: команда из Edits → Settings → Automation.
//
//   node scripts/publish/edits-mcp.mjs import <проект> [--file renders/final.mp4]
//       копия ролика и обложки в ~/Movies/Reels Studio/publish/ (Edits в песочнице видит только ~/Movies),
//       новый проект, 30 fps, клип на таймлайн, проверка длительности, сохранение
//   node scripts/publish/edits-mcp.mjs export-status [--wait]
//   node scripts/publish/edits-mcp.mjs call <tool> ['{"json":"args"}']
//   node scripts/publish/edits-mcp.mjs tools

import { copyFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { basename, join, resolve } from 'node:path';
import { homedir } from 'node:os';

const SERVER = 'metapilot-native';
const PV = '2025-06-18';
export const MOVIES_DIR = join(homedir(), 'Movies', 'Reels Studio', 'publish');

function serverConfig() {
  const cfgPath = join(homedir(), '.claude.json');
  const cfg = existsSync(cfgPath) ? JSON.parse(readFileSync(cfgPath, 'utf8')) : {};
  const s = cfg.mcpServers?.[SERVER];
  if (!s?.headers?.Authorization) {
    throw new Error(`MCP Edits не подключён: нет ${SERVER} в ~/.claude.json. Включи Edits → Settings → Automation и выполни оттуда команду claude mcp add.`);
  }
  return { url: s.url ?? 'http://127.0.0.1:19501/mcp', auth: s.headers.Authorization };
}

export class EditsMcp {
  constructor() { Object.assign(this, serverConfig()); this.session = ''; this.n = 0; }

  async post(body) {
    const headers = {
      'Content-Type': 'application/json', Accept: 'application/json, text/event-stream',
      Authorization: this.auth, 'MCP-Protocol-Version': PV,
    };
    if (this.session) headers['Mcp-Session-Id'] = this.session;
    let r;
    try { r = await fetch(this.url, { method: 'POST', headers, body: JSON.stringify(body) }); }
    catch { throw new Error('Edits не отвечает на 127.0.0.1:19501 — открыт ли Edits и включён ли Automation server?'); }
    const sid = r.headers.get('mcp-session-id'); if (sid) this.session = sid;
    const t = await r.text();
    if (r.status === 401 || r.status === 403) throw new Error('Edits отклонил токен: скопируй команду из Settings → Automation заново.');
    const m = t.match(/^data: (.*)$/m);
    try { return JSON.parse(m ? m[1] : t); } catch { return { raw: t, status: r.status }; }
  }

  async connect() {
    const init = await this.post({ jsonrpc: '2.0', id: ++this.n, method: 'initialize',
      params: { protocolVersion: PV, capabilities: {}, clientInfo: { name: 'reel-publish', version: '1' } } });
    await this.post({ jsonrpc: '2.0', method: 'notifications/initialized', params: {} });
    return init.result;
  }

  async tools() {
    const r = await this.post({ jsonrpc: '2.0', id: ++this.n, method: 'tools/list', params: {} });
    return r.result?.tools ?? [];
  }

  async call(name, args = {}) {
    const r = await this.post({ jsonrpc: '2.0', id: ++this.n, method: 'tools/call', params: { name, arguments: args } });
    if (r.error) throw new Error(`${name}: ${r.error.message ?? JSON.stringify(r.error)}`);
    const text = (r.result?.content ?? []).map((c) => c.text ?? '').join('');
    let data; try { data = JSON.parse(text); } catch { data = { text }; }
    if (data.ok === false) throw new Error(`${name}: ${data.error ?? text}`);
    return data;
  }
}

const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));

function seconds(file) {
  return Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file]).toString().trim());
}

export async function importReel(project, file = 'renders/final.mp4') {
  const dir = resolve(project);
  const slug = basename(dir);
  const src = resolve(dir, file);
  if (!existsSync(src)) throw new Error(`нет файла ${src}`);
  mkdirSync(MOVIES_DIR, { recursive: true });
  const video = join(MOVIES_DIR, `${slug}.mp4`);
  copyFileSync(src, video);
  const coverSrc = join(dir, 'cover', 'cover.png');
  const cover = existsSync(coverSrc) ? join(MOVIES_DIR, `${slug}-cover.png`) : null;
  if (cover) copyFileSync(coverSrc, cover);

  const e = new EditsMcp();
  await e.connect();
  const project_ = await e.call('newProject');
  await e.call('setTitle', { name: slug });
  await e.call('setCanvas', { aspect: '9:16', frameRate: 30 });
  await e.call('importMedia', { path: video });
  const { clips } = await e.call('clips');
  const want = seconds(src);
  const got = clips.reduce((m, c) => Math.max(m, c.endTime), 0);
  if (clips.length !== 1 || Math.abs(got - want) > 0.1) {
    throw new Error(`на таймлайне ${clips.length} клип(ов), конец ${got.toFixed(2)} с, а файл ${want.toFixed(2)} с`);
  }
  const saved = await e.call('saveProject');
  return { projectId: saved.projectId ?? project_.id, title: slug, video, cover, seconds: got };
}

export async function exportStatus({ wait = false, timeoutMs = 300000 } = {}) {
  const e = new EditsMcp();
  await e.connect();
  const t0 = Date.now();
  for (;;) {
    const s = await e.call('exportStatus');
    if (!wait || s.state === 'complete' || s.state === 'failed' || Date.now() - t0 > timeoutMs) return s;
    await sleep(3000);
  }
}

async function main([cmd, ...rest]) {
  if (cmd === 'import') {
    const fileIdx = rest.indexOf('--file');
    const r = await importReel(rest[0], fileIdx >= 0 ? rest[fileIdx + 1] : undefined);
    console.log(JSON.stringify(r, null, 2));
  } else if (cmd === 'export-status') {
    console.log(JSON.stringify(await exportStatus({ wait: rest.includes('--wait') }), null, 2));
  } else if (cmd === 'call') {
    const e = new EditsMcp(); await e.connect();
    console.log(JSON.stringify(await e.call(rest[0], rest[1] ? JSON.parse(rest[1]) : {}), null, 2));
  } else if (cmd === 'tools') {
    const e = new EditsMcp(); await e.connect();
    for (const t of await e.tools()) console.log(`${t.name} — ${(t.description ?? '').split('\n')[0]}`);
  } else {
    console.error('usage: edits-mcp.mjs import <проект> | export-status [--wait] | call <tool> [json] | tools');
    process.exit(2);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main(process.argv.slice(2)).catch((err) => { console.error(`✗ ${err.message}`); process.exit(1); });
}
