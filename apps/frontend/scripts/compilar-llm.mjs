import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
import react from '@vitejs/plugin-react';
import './compilar-previa.mjs';
import { exportar } from './registro.mjs';

const frontend = new URL('../', import.meta.url);
const remoto = process.argv.includes('--openrouter');
const saida = new URL(remoto ? 'dist-openrouter/' : 'dist-llm/', frontend);
const [compilado] = await build({
  root: fileURLToPath(frontend),
  base: './',
  configFile: false,
  plugins: [react()],
  define: { 'process.env.NODE_ENV': JSON.stringify('production') },
  build: {
    write: false,
    lib: {
      entry: fileURLToPath(new URL('src/llm/main.tsx', frontend)),
      formats: ['es'],
      fileName: 'experimento',
    },
  },
});

const arquivos = new Map(compilado.output.map(item =>
  [item.fileName, Buffer.from(item.type === 'chunk' ? item.code : item.source)]));
const entrada = compilado.output.find(item => item.type === 'chunk' && item.isEntry);
if (!entrada) throw new Error('O JavaScript de entrada do estudo não foi gerado.');
const estilos = [...arquivos.keys()].filter(nome => nome.endsWith('.css'))
  .map(nome => `<link rel="stylesheet" href="./${nome}">`).join('\n');

arquivos.set('index.html', Buffer.from(`<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; connect-src 'self' https://huggingface.co https://*.huggingface.co https://*.hf.co; worker-src 'self' blob:; img-src data:; form-action 'none'; base-uri 'none'">
  ${remoto ? '<meta name="horus" content="openrouter"><meta http-equiv="Content-Security-Policy" content="connect-src \'self\'; worker-src \'none\'">' : ''}
  <title>Horus · Percepção de frete com LLM</title>
  ${estilos}
</head>
<body>
  <div id="root"></div>
  <noscript>Ative JavaScript para abrir o estudo de frete.</noscript>
  <script type="module" src="./${entrada.fileName}"></script>
</body>
</html>
`));
arquivos.set('controle.html', await readFile(new URL('dist-horus/index.html', frontend)));

if (process.argv.includes('--registro')) {
  if (remoto || !process.env.HORUS_REGISTRO) throw Error('Indique o arquivo HORUS_REGISTRO e use o modo local.');
  const registros = exportar(await readFile(process.env.HORUS_REGISTRO, 'utf8'));
  arquivos.set('registro.json', Buffer.from(JSON.stringify(registros)));
  const pagina = arquivos.get('index.html');
  arquivos.set('local.html', pagina);
  arquivos.set('index.html', Buffer.from(pagina.toString().replace('</head>',
    `<meta name="horus" content="registro"><meta http-equiv="Content-Security-Policy" content="connect-src 'self'; worker-src 'none'"></head>`)));
}

let total = 0;
for (const [nome, bytes] of arquivos) {
  if (bytes.length >= 1_000_000) throw new Error(`${nome} excede o limite de 1 MB por arquivo.`);
  total += bytes.length;
}
if (total >= 2_000_000) throw new Error(`O pacote de ${total} bytes excede o limite de 2 MB.`);

await rm(saida, { recursive: true, force: true });
for (const [nome, bytes] of arquivos) {
  const arquivo = new URL(nome, saida);
  await mkdir(new URL('.', arquivo), { recursive: true });
  await writeFile(arquivo, bytes);
}
console.log(`${fileURLToPath(new URL('index.html', saida))} (${total} bytes no pacote)`);
