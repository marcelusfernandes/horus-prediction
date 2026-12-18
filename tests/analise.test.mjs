import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createRequire } from 'node:module';
import { build } from 'vite';
import { consolidar } from '../shared/dados.mjs';

// Renderiza a tela real em memória. Somente os componentes externos ao painel são substituídos.
const pacote = await build({
  configFile: false,
  logLevel: 'error',
  plugins: [
    {
      name: 'dependencias-do-painel',
      enforce: 'pre',
      resolveId(id) {
        if (id.startsWith('aui/') || id === './main.jsx') return '\0' + id;
      },
      load(id) {
        if (id === '\0./main.jsx') return 'export const Avatar=()=>null,moeda=String,api=()=>[];';
        if (id.startsWith('\0aui/'))
          return 'export const AgentFindings=()=>null,AgentTrail=()=>null,AgentTiming=()=>null,SegmentedControl=()=>null;';
      },
    },
  ],
  build: { ssr: 'web/analise.jsx', write: false, rolldownOptions: { output: { format: 'cjs' } } },
});
const modulo = { exports: {} };
new Function('module', 'exports', 'require', pacote.output[0].code)(
  modulo,
  modulo.exports,
  createRequire(import.meta.url),
);
const config = { tipo: 'configuracao', quantidade: 1, exlab: true, tarefa: 'Ler a tarefa no Exlab' };
const passo = {
  tipo: 'passo',
  id: 1,
  numero: 1,
  acao: 'L1',
  observacao: 'Enunciado original',
  objetivo: 'Interpretação da persona',
  fala: 'Fala um',
};
function render(eventos, destino) {
  return renderToStaticMarkup(
    createElement(modulo.exports.Analise, {
      doc: consolidar(eventos),
      ativo: true,
      fotos: { '1-1': 'fotoUm', '1-2': 'fotoDois', '2-1': 'outraPessoa' },
      destino,
      salvo: true,
      membro: { papel: 'revisao' },
    }),
  );
}
test('a captura seguinte aguarda sua própria decisão em modo automático', () => {
  const html = render([config, passo], { pessoa: 1 });
  assert.match(html, /Fala um/);
  assert.match(html, /fotoUm/);
  assert.doesNotMatch(html, /fotoDois|outraPessoa/);
  assert.doesNotMatch(render([config], { pessoa: 1 }), /fotoUm|fotoDois/);
  const duas = [config, passo, { ...passo, numero: 2, fala: 'Fala dois' }];
  assert.match(render(duas, { pessoa: 1 }), /fotoDois/);
  assert.match(render(duas, { pessoa: 1, turno: 1 }), /fotoUm/);
});
test('a tarefa é o enunciado observado no Exlab ou o texto informado no site comum', () => {
  assert.match(render([config, passo]), /Enunciado original/);
  assert.doesNotMatch(render([config, passo]), /Interpretação da persona/);
  assert.match(render([config, passo], { pessoa: 1 }), /Interpretação da persona/);
  assert.match(
    render([{ ...config, url: 'https:\/\/example.org', exlab: false, tarefa: 'Tarefa cadastrada' }, passo]),
    /Tarefa cadastrada/,
  );
});
test('achados só ficam disponíveis ao encerrar a participação', () => {
  const eventos = [config, { tipo: 'inicio', execucao: 'rodada' }, passo];
  assert.doesNotMatch(render(eventos, { pessoa: 1 }), /\+ Achado/);
  assert.match(render([...eventos, { tipo: 'fim', id: 1 }], { pessoa: 1 }), /\+ Achado/);
});
