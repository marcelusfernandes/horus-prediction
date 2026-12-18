import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pesquisa } from '../api/pesquisa.ts';
import { arquivos, serializar } from '../api/arquivo.mjs';
import { consolidar, faixaValida } from '../shared/dados.mjs';

const config = { tipo: 'configuracao', quantidade: 2, exlab: true };
const passo = { tipo: 'passo', id: 1, numero: 1, acao: 'L1', fala: 'Clico aqui' };
const clique = { tipo: 'resultado', id: 1, executada: true, texto: 'Clicou', acao: 'L1' };
const efeito = { tipo: 'resultado', id: 1, numero: 1, efeito: true, texto: 'Abriu', telaApos: 'segunda' };
const fim = { tipo: 'fim', id: 1, metricas: { resultado: 'success' } };
const id = '1797548800000-1234567890abcdef';
const nota = { pessoa: 1, turno: 1, titulo: 'Dúvida', acao: 'Rever', prioridade: 'Alta', estado: 'Validado' };
const membro = { nome: 'Revisor', papel: 'revisao' };
function pasta(t) {
  const nome = mkdtempSync(join(tmpdir(), 'horus-integridade-'));
  t.after(() => rmSync(nome, { recursive: true, force: true }));
  return nome;
}

test('outra sessão só pode validar após o fim da persona, mesmo com a rodada parcial', (t) => {
  const eventos = [config, passo, { ...clique, numero: 1 }, { ...fim, id: 2 }];
  const notas = pesquisa(pasta(t), () => eventos);
  assert.equal(notas.gravar(nota, membro, id), 409);
  eventos.push(efeito);
  assert.equal(notas.gravar(nota, membro, id), 409);
  assert.equal(notas.listar().length, 0);
  eventos.push(fim);
  const salva = notas.gravar(nota, membro, id);
  assert.equal(salva.dados.estado, 'Validado');
  assert.equal(notas.historico(id)[0].dados.assinatura, salva.dados.assinatura);
});

test('consulta sinaliza evidência alterada ou ausente sem reescrever o histórico', (t) => {
  const eventos = [config, passo, fim];
  const dir = pasta(t);
  const notas = pesquisa(dir, () => eventos);
  const salva = notas.gravar(nota, membro, id);
  eventos.splice(2, 0, efeito);
  for (const r of [notas.listar()[0], notas.historico(id)[0]]) {
    assert.equal(r.dados.estado, 'Evidência alterada');
    assert.equal(r.dados.estadoOriginal, 'Validado');
    assert.equal(r.dados.assinatura, salva.dados.assinatura);
  }
  const revisao = { ...nota, registro: salva.id, revisao: 1 };
  assert.equal(notas.gravar(revisao, membro, id), 409);
  assert.equal(
    pesquisa(dir, () => {
      throw Error();
    }).listar()[0].dados.estado,
    'Evidência indisponível',
  );
  assert.equal(pesquisa(dir, () => [config, passo, fim]).listar()[0].dados.estado, 'Validado');
  const descarte = { ...revisao, estado: 'Descartado' };
  assert.equal(notas.gravar(descarte, { ...membro, papel: 'pesquisa' }, id), 403);
  const resposta = notas.gravar(descarte, membro, id);
  assert.equal(resposta.dados.estado, 'Descartado');
  assert.equal(resposta.dados.alerta, 'Evidência alterada');
  assert.equal(resposta.dados.assinatura, salva.dados.assinatura);
  assert.deepEqual(resposta, notas.historico(id).at(-1));
  assert.equal(notas.historico(id).length, 2);
});

test('cliques e visitas antigos sem número respeitam o intervalo de cada persona', () => {
  const outro = { ...passo, id: 2 };
  const lista = [
    config,
    { ...clique, texto: 'Antes' },
    passo,
    outro,
    clique,
    clique,
    { ...passo, numero: 2 },
    { ...clique, tipo: 'visita', id: 2 },
    clique,
    efeito,
    fim,
  ];
  const doc = consolidar(lista);
  const [a, b] = doc.participantes;
  assert.deepEqual(
    a.turnos.map((t) => t.faz.estado),
    ['executada', 'executada'],
  );
  assert.deepEqual(
    a.turnos.map((t) => t.efeitos.length),
    [2, 1],
  );
  assert.equal(b.turnos[0].faz.estado, 'executada');
  assert.equal(a.turnos[0].efeitos[1].texto, 'Abriu');
  assert.equal(clique.numero, undefined);
  assert.deepEqual(consolidar(doc.eventos), doc);
});

test('o convite oculto no texto jamais altera tipos, ações, identificadores ou o desfecho', (t) => {
  const arquivo = arquivos(pasta(t));
  for (const token of ['success', 'passo', 'fim', 'AJUDA', '123', 'resultado']) {
    const url = 'https://exlab.tech/t/' + token;
    const gravar = arquivo.documento(id, { ...config, url, perfis: token });
    gravar({ tipo: 'inicio', execucao: id });
    gravar({ ...passo, acao: 'AJUDA', fala: token, opcoes: [url], leitura: { evidencia: token } });
    gravar(fim);
    const doc = consolidar(arquivo.ler(id));
    assert.equal(doc.inicio.execucao, id);
    assert.equal(doc.totais.sucessos, 1);
    assert.equal(doc.totais.decisoes, 1);
    const [t] = doc.participantes[0].turnos;
    assert.equal(t.acao, 'AJUDA');
    assert.equal(t.fala, '[convite oculto]');
    assert.equal(t.leitura.evidencia, '[convite oculto]');
    assert.equal(t.opcoes[0], 'https://exlab.tech/t/[convite oculto]');
    assert.equal(doc.configuracao.perfis, '[convite oculto]');
  }
});

test('a faixa é estrutural somente no campo próprio e com limites reconhecidos', () => {
  const faixa = ['Alta', 'Alta'];
  const leitura = JSON.parse(serializar({ faixaDigitalizacao: faixa, opcoes: faixa, fala: 'Alta' }, 'Alta'));
  assert.deepEqual(leitura.faixaDigitalizacao, faixa);
  assert.deepEqual(leitura.opcoes, ['[convite oculto]', '[convite oculto]']);
  assert.equal(leitura.fala, '[convite oculto]');
  for (const invalida of [
    null,
    [],
    ['Alta'],
    ['Alta', 'Baixa'],
    ['[convite oculto]', 'Alta'],
    ['Alta', 'inválido'],
  ]) {
    assert.equal(faixaValida(invalida), false);
  }
  assert.deepEqual(
    JSON.parse(serializar({ faixaDigitalizacao: ['Alta', 'invalida'] }, 'invalida')).faixaDigitalizacao,
    ['Alta', '[convite oculto]'],
  );
});

test('os indicadores da sessão independem da descrição textual e mantêm compatibilidade com arquivos anteriores', () => {
  const novo = consolidar([
    config,
    { tipo: 'inicio', formato: 'horus-3' },
    { tipo: 'fim', id: 1, interrompido: true, motivo: 'Falha de comunicação' },
    { tipo: 'fim', id: 2, pediuAjuda: true, motivo: 'Fim da tentativa' },
  ]);
  assert.equal(novo.formato, 'horus-3');
  assert.equal(novo.participantes[0].falha, true);
  assert.equal(novo.totais.ajuda, 1);
  const antigo = consolidar([
    config,
    { tipo: 'inicio', phb: 'PHB v3 · usabilidade experimental 1' },
    { tipo: 'fim', id: 1, motivo: 'Interrompido · Falha' },
    { tipo: 'fim', id: 2, motivo: 'Pediu ajuda' },
  ]);
  assert.equal(antigo.formato, 'horus-3');
  assert.equal(antigo.participantes[0].falha, true);
  assert.equal(antigo.totais.ajuda, 1);
});
