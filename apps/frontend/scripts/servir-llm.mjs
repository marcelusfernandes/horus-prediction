import { execFile } from 'node:child_process';
import { createReadStream } from 'node:fs';
import { mkdir, mkdtemp, readdir, rename, rm, stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

import { criarRota } from './openrouter.mjs';

const remoto = process.argv.includes('--openrouter');
const executar = promisify(execFile);
const frontend = fileURLToPath(new URL('../', import.meta.url));
const previa = join(frontend, remoto ? 'dist-openrouter' : 'dist-llm');
const cache = join(frontend, '.runtime-llm', '3.7.6');
const tipos = { json: 'application/json', html: 'text/html', css: 'text/css', js: 'text/javascript', mjs: 'text/javascript', wasm: 'application/wasm' };
const runtime = {
  '/runtime/transformers/transformers.min.js': 'transformers.min.js',
  '/runtime/onnx/ort-wasm-simd-threaded.jsep.mjs': 'ort-wasm-simd-threaded.jsep.mjs',
  '/runtime/onnx/ort-wasm-simd-threaded.jsep.wasm': 'ort-wasm-simd-threaded.jsep.wasm',
};

async function prepararRuntime() {
  const instalados = await Promise.all(Object.values(runtime).map(nome => stat(join(cache, nome)).catch(() => null)));
  if (instalados.every(f => f?.isFile() && f.size > 0)) return;
  await mkdir(cache, { recursive: true });
  const temporaria = await mkdtemp(join(cache, 'preparacao-'));
  try {
    const { stdout } = await executar('npm', ['pack', '--ignore-scripts', '--json', '@huggingface/transformers@3.7.6'], {
      cwd: temporaria,
    });
    const [{ filename }] = JSON.parse(stdout);
    await executar('tar', ['-xf', filename, ...Object.values(runtime).map(nome => 'package/dist/' + nome)], { cwd: temporaria });
    for (const nome of Object.values(runtime)) {
      await rename(join(temporaria, 'package', 'dist', nome), join(cache, nome));
    }
  } finally {
    await rm(temporaria, { recursive: true });
  }
}

const arquivos = new Map([['/', join(previa, 'index.html')]]);
for (const entrada of await readdir(previa, { recursive: true, withFileTypes: true })) {
  if (!entrada.isFile()) continue;
  const caminho = join(entrada.parentPath, entrada.name);
  arquivos.set(caminho.slice(previa.length), caminho);
}
if (!remoto && !process.argv.includes('--sem-runtime')) {
  await prepararRuntime();
  for (const [rota, nome] of Object.entries(runtime)) arquivos.set(rota, join(cache, nome));
}

if (remoto && (!process.env.OPENROUTER_API_KEY || !process.env.HORUS_REGISTRO || !/^http:\/\/127[.]0[.]0[.]1:\d+$/.test(process.env.HORUS_ORIGEM ?? '')))
  throw Error('Defina OPENROUTER_API_KEY, HORUS_REGISTRO e HORUS_ORIGEM local no servidor.');
const decidir = remoto && criarRota({ origem:process.env.HORUS_ORIGEM, chave:process.env.OPENROUTER_API_KEY, registro:process.env.HORUS_REGISTRO });
const servidor = createServer(async (req, res) => {
  if (req.headers.host !== `127.0.0.1:${servidor.address().port}`) return res.writeHead(403).end();
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Cache-Control', 'no-store');
  if (decidir && req.url === '/api/decidir') return decidir(req,res);
  if (req.method !== 'GET' && req.method !== 'HEAD') return res.writeHead(405).end();
  const caminho = arquivos.get(req.url.split('?')[0]);
  if (!caminho) return res.writeHead(404).end();
  try {
    const info = await stat(caminho);
    res.writeHead(200, {
      'Content-Type': tipos[caminho.split('.').at(-1)] ?? 'application/octet-stream',
      'Content-Length': info.size,
      'X-Content-Type-Options': 'nosniff',
    });
    if (req.method === 'HEAD') return res.end();
    await pipeline(createReadStream(caminho), res);
  } catch {
    res.destroy();
  }
});

servidor.listen(Number(process.env.HORUS_LLM_PORTA || 0), '127.0.0.1', () => {
  console.log(`Prévia local em http://127.0.0.1:${servidor.address().port}/`);
});
