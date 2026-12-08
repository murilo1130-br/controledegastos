// Depois do build: troca 'unsafe-inline' do script-src da política de segurança (CSP)
// pelos hashes SHA-256 dos scripts embutidos. Assim, só o código do próprio app roda;
// um script injetado (ex.: por um backup adulterado) é bloqueado pelo navegador.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';

const file = 'dist/index.html';
let html = readFileSync(file, 'utf8');
const hashes = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)]
  .map((m) => m[1])
  .filter((code) => code.trim())
  .map((code) => `'sha256-${createHash('sha256').update(code).digest('base64')}'`);
if (!hashes.length) throw new Error('Nenhum script embutido encontrado em dist/index.html');
const before = "script-src 'self' 'unsafe-inline'";
if (!html.includes(before)) throw new Error('CSP esperada não encontrada no index.html');
html = html.replace(before, `script-src 'self' ${hashes.join(' ')}`);
writeFileSync(file, html);
console.log(`CSP: ${hashes.length} script(s) liberado(s) por hash`);
