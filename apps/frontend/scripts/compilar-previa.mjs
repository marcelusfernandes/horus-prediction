import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
import react from '@vitejs/plugin-react';

const frontend = fileURLToPath(new URL('../', import.meta.url));
const saida = new URL('../dist-horus/', import.meta.url);
const [buildHorus] = await build({
  root: frontend,
  configFile: false,
  plugins: [react()],
  define: { 'process.env.NODE_ENV': JSON.stringify('production') },
  build: {
    write: false,
    lib: {
      entry: fileURLToPath(new URL('../src/horus/main.tsx', import.meta.url)),
      name: 'Horus',
      formats: ['iife'],
    },
  },
});
const script = buildHorus.output.find(item => item.type === 'chunk' && item.isEntry);
const estilo = buildHorus.output.find(item => item.type === 'asset' && item.fileName.endsWith('.css'));
if (!script || !estilo || buildHorus.output.length !== 2) {
  throw new Error('A prévia deve conter somente o JavaScript e o CSS embutidos.');
}

await mkdir(saida, { recursive: true });
await writeFile(new URL('index.html', saida), `<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; form-action 'none'; base-uri 'none'">
  <title>Horus Prediction · Estudo de frete</title>
  <style>${String(estilo.source).replace(/<\/style/gi, '<\\/style')}</style>
</head>
<body class="horus-standalone">
  <main id="root"></main>
  <script>${script.code.replace(/<\/script/gi, '<\\/script')}</script>
</body>
</html>
`);
console.log(fileURLToPath(new URL('index.html', saida)));
