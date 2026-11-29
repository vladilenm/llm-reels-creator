#!/usr/bin/env node
// Карточка публикации рилса: какой файл, с какой подписью, на какой аккаунт.
// Ничего не публикует. Пишет <проект>/publish/PUBLISH.md и печатает карточку,
// которую агент показывает перед «да». Сценарий публикации — scripts/publish/README.md.
//
//   node scripts/publish/prepare.mjs <проект> [--file renders/final.mp4] [--caption CAPTION.txt]
//                                    [--account <ник>]
//
// Аккаунт: --account или IG_PUBLISH_ACCOUNT в .env (ник, не секрет). Без него карточка
// помечает публикацию как заблокированную.

import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync, createReadStream } from 'node:fs';
import { basename, join, relative, resolve } from 'node:path';

export const LIMITS = {
  captionChars: 2200,
  hashtags: 5, // консервативно: Instagram урезал лимит хэштегов, ig-caption ставит три
  mentions: 20,
  minSeconds: 3,
  maxSeconds: 180,
};

export function checkCaption(text) {
  const problems = [];
  const chars = [...text].length;
  const hashtags = text.match(/(^|\s)#[\p{L}\p{N}_]+/gu) ?? [];
  const mentions = text.match(/(^|\s)@[\w.]+/gu) ?? [];
  if (!text.trim()) problems.push('подпись пустая');
  if (chars > LIMITS.captionChars) problems.push(`подпись ${chars} > ${LIMITS.captionChars} символов`);
  if (hashtags.length > LIMITS.hashtags) problems.push(`хэштегов ${hashtags.length} > ${LIMITS.hashtags}`);
  if (mentions.length > LIMITS.mentions) problems.push(`упоминаний ${mentions.length} > ${LIMITS.mentions}`);
  return { chars, hashtags: hashtags.length, mentions: mentions.length, problems };
}

export function checkVideo({ codec, width, height, seconds }) {
  const problems = [];
  if (!['h264', 'hevc'].includes(codec)) problems.push(`кодек ${codec}, нужен h264 или hevc`);
  if (width * 16 !== height * 9) problems.push(`кадр ${width}×${height}, нужен 9:16`);
  if (seconds < LIMITS.minSeconds) problems.push(`длительность ${seconds.toFixed(1)} с < ${LIMITS.minSeconds} с`);
  if (seconds > LIMITS.maxSeconds) problems.push(`длительность ${seconds.toFixed(1)} с > ${LIMITS.maxSeconds} с`);
  return problems;
}

function probe(file) {
  const out = execFileSync('ffprobe', [
    '-v', 'error', '-select_streams', 'v:0',
    '-show_entries', 'stream=codec_name,width,height:format=duration,size',
    '-of', 'json', file,
  ]).toString();
  const j = JSON.parse(out);
  const s = j.streams?.[0] ?? {};
  return {
    codec: s.codec_name,
    width: Number(s.width),
    height: Number(s.height),
    seconds: Number(j.format?.duration ?? 0),
    bytes: Number(j.format?.size ?? 0),
  };
}

function sha256(file) {
  return new Promise((ok, fail) => {
    const h = createHash('sha256');
    createReadStream(file).on('data', (d) => h.update(d)).on('end', () => ok(h.digest('hex'))).on('error', fail);
  });
}

function envAccount() {
  if (!existsSync('.env')) return '';
  const line = readFileSync('.env', 'utf8').split('\n').find((l) => l.startsWith('IG_PUBLISH_ACCOUNT='));
  return line ? line.slice('IG_PUBLISH_ACCOUNT='.length).trim().replace(/^["']|["']$/g, '') : '';
}

function arg(argv, name) {
  const i = argv.indexOf(name);
  return i >= 0 ? argv[i + 1] : undefined;
}

async function main(argv) {
  const project = argv[0];
  if (!project || project.startsWith('--')) {
    console.error('usage: node scripts/publish/prepare.mjs <проект> [--file …] [--caption …] [--account …]');
    process.exit(2);
  }
  const dir = resolve(project);
  const file = resolve(dir, arg(argv, '--file') ?? 'renders/final.mp4');
  const captionFile = resolve(dir, arg(argv, '--caption') ?? 'CAPTION.txt');
  const account = (arg(argv, '--account') ?? process.env.IG_PUBLISH_ACCOUNT ?? envAccount()).replace(/^@/, '');

  const blockers = [];
  if (!existsSync(file)) blockers.push(`нет файла ${relative(process.cwd(), file)}`);
  const caption = existsSync(captionFile) ? readFileSync(captionFile, 'utf8').trim() : '';
  if (!existsSync(captionFile)) blockers.push(`нет подписи ${relative(process.cwd(), captionFile)} (сделай /reel-package)`);
  if (!account) blockers.push('не задан аккаунт: --account или IG_PUBLISH_ACCOUNT в .env');

  let video = null;
  let hash = '';
  if (existsSync(file)) {
    video = probe(file);
    blockers.push(...checkVideo(video));
    hash = await sha256(file);
  }
  const cap = checkCaption(caption);
  if (existsSync(captionFile)) blockers.push(...cap.problems);

  const firstLine = caption.split('\n')[0] ?? '';
  const card = [
    `# Публикация: ${basename(dir)}`,
    '',
    `- Аккаунт: ${account ? '@' + account : '— не задан —'}`,
    `- Файл: ${relative(process.cwd(), file)}`,
    video ? `- Видео: ${video.width}×${video.height}, ${video.codec}, ${video.seconds.toFixed(1)} с, ${(video.bytes / 1e6).toFixed(1)} МБ` : '- Видео: —',
    hash ? `- SHA-256: ${hash}` : '',
    `- Подпись: ${cap.chars} симв., хэштегов ${cap.hashtags}, упоминаний ${cap.mentions}`,
    `- Первая строка: «${firstLine}»`,
    '',
    '## Подпись целиком',
    '',
    '```text',
    caption || '(пусто)',
    '```',
    '',
    blockers.length ? '## Блокирует публикацию' : '## Проверки пройдены',
    '',
    ...(blockers.length ? blockers.map((b) => `- ${b}`) : ['- можно показывать карточку и ждать «да»']),
    '',
    `Статус: ${blockers.length ? 'заблокировано' : 'ждёт «да»'}`,
    '',
  ].filter((l) => l !== null).join('\n');

  const outDir = join(dir, 'publish');
  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, 'PUBLISH.md'), card);
  console.log(card);
  console.log(`→ ${relative(process.cwd(), join(outDir, 'PUBLISH.md'))}`);
  process.exit(blockers.length ? 1 : 0);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main(process.argv.slice(2));
}
