// Com o dist-horus do integrador, execute em apps/frontend com Node 22.22.3+.
// node tests/horus-e2e.mjs --browser   (abra / para uso manual ou /teste para a suíte)
// node tests/horus-e2e.mjs --jsdom    (sem navegador, JSON em stdout)
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import assert from 'node:assert/strict';
import { executar } from './horus-e2e-fluxo.mjs';

const arquivo = new URL('../dist-horus/index.html', import.meta.url);
const build = await readFile(arquivo);
const sha256 = createHash('sha256').update(build).digest('hex');
const html = build.toString();
assert.match(html, /Content-Security-Policy[^>]+default-src 'none'/);
assert.doesNotMatch(html, /<script[^>]+\bsrc=|<link[^>]+href=|@import\s|\bconnect-src\s+(?!'none')/i);

if (process.argv[2] === '--browser') {
  // Só o HTML congelado e a suíte, sem expor diretórios ou arquivos do projeto.
  const suite = await readFile(new URL('./horus-e2e-fluxo.mjs', import.meta.url));
  const pagina = `<!doctype html><meta charset="utf-8"><title>QA Horus</title>
  <pre id="saida">Iniciando</pre><iframe src="/" style="width:99%;height:800px"></iframe>
  <script type="module">
    import { executar } from '/suite.mjs';
    const frame = document.querySelector('iframe');
    const saida = document.querySelector('#saida');
    function registrar(dados) {
      saida.textContent = JSON.stringify({sha256:'${sha256}', ...dados}, null, 2);
      saida.dataset.etapa = dados.etapa;
    }
    if (frame.contentDocument.readyState !== 'complete' || frame.contentWindow.location.href === 'about:blank') {
      await new Promise(resolve => frame.addEventListener('load', resolve, {once:true}));
    }
    await executar(frame.contentWindow, registrar);
  </script>`;
  const servidor = createServer((req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (req.method === 'GET' && req.headers.host === '127.0.0.1:' + servidor.address().port) {
      const rota = new Map([['/', build], ['/teste', pagina], ['/suite.mjs', suite]]).get(req.url);
      if (rota) {
        res.setHeader('Content-Type', (rota === suite ? 'text/javascript' : 'text/html') + '; charset=utf-8');
        return res.end(rota);
      }
    }
    res.writeHead(404).end();
  });
  servidor.listen(0, '127.0.0.1', () => console.log({ sha256, teste:'http://127.0.0.1:' + servidor.address().port + '/teste' }));
  servidor.unref();
  process.stdin.resume();
  process.stdin.on('data', () => { servidor.close(); process.stdin.pause(); });
  setTimeout(() => { servidor.close(); process.stdin.pause(); }, 900000).unref();
} else if (process.argv[2] === '--jsdom') {
  const { JSDOM, VirtualConsole } = await import('jsdom');
  const erros = [];
  const vc = new VirtualConsole();
  for (const tipo of ['jsdomError', 'error']) vc.on(tipo, e => erros.push(String(e)));
  const dom = new JSDOM(html, {
    url: arquivo.href, runScripts: 'dangerously', pretendToBeVisual: true, virtualConsole: vc,
    beforeParse(w) {
      // jsdom não aplica CSP. Recursos externos ficam desativados e APIs de rede bloqueadas.
      const negar = () => { erros.push('Tentativa de rede'); throw Error('Rede proibida'); };
      w.fetch = w.navigator.sendBeacon = negar;
      w.XMLHttpRequest = w.WebSocket = w.EventSource = class { constructor() { negar(); } };
    },
  });
  try {
    const resultado = await executar(dom.window, r => console.error(r.etapa));
    console.log(JSON.stringify({sha256, ambiente: 'jsdom', errosDoAmbiente: erros, ...resultado}, null, 2));
    if (resultado.etapa !== 'concluído' || erros.length) process.exitCode = 1;
  } finally { dom.window.close(); }
} else throw Error('Escolha --browser ou --jsdom');
