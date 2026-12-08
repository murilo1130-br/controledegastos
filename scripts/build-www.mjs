// Monta a pasta www/ que vira o conteúdo do APK.
// O index.html da raiz continua sendo o site (GitHub Pages); aqui só se acrescenta
// o runtime do Capacitor, que dá acesso ao armazenamento nativo, compartilhar e botão voltar.
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';

const out = 'www';
rmSync(out, { recursive: true, force: true });
mkdirSync(out);

const html = readFileSync('index.html', 'utf8');
const marker = '<!-- capacitor-runtime -->';
if (!html.includes(marker)) throw new Error(`Marcador ${marker} não encontrado no index.html`);
writeFileSync(`${out}/index.html`, html.replace(marker, '<script src="capacitor.js"></script>'));

cpSync('assets', `${out}/assets`, { recursive: true });
cpSync('node_modules/@capacitor/core/dist/capacitor.js', `${out}/capacitor.js`);
console.log('www/ pronto');
