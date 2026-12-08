import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// Gera um único dist/index.html com tudo embutido (JS, CSS, fontes, mascote e gráficos):
// funciona no GitHub Pages, dentro do APK e até aberto direto do arquivo, sem internet.
export default defineConfig({
  base: './',
  plugins: [viteSingleFile({ removeViteModuleLoader: true })],
  build: {
    target: 'es2022',
    assetsInlineLimit: Infinity,
    cssCodeSplit: false,
    reportCompressedSize: true,
  },
  test: {
    include: ['tests/unit/**/*.test.js'],
    environment: 'node',
    coverage: {
      provider: 'v8',
      include: ['src/lib/**', 'src/store.js'],
      exclude: ['src/lib/platform.js'], // ponte com o Android: coberta pelos testes E2E
      reporter: ['text', 'html'],
      thresholds: { lines: 90, functions: 90, branches: 85, statements: 90 },
    },
  },
});
