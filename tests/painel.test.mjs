import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tmpdir } from 'node:os';
import { mkdtempSync, rmSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { once } from 'node:events';
import { servidor } from '../api/index.ts';
import { arquivos } from '../api/arquivo.mjs';
import { consolidar, resumoEstudo } from '../shared/dados.mjs';
import { estudarExlab, validarExlab, politica } from '../api/motor/exlab.mjs';
const origem = 'https://horus.example';
const d = {
  tipo: 'configuracao',
  url: 'https://exlab.tech/t/ficticio',
  tarefa: 'Ler a tarefa',
  perfis: 'Visitante',
  regioes: 'PE',
  exlab: true,
  quantidade: 10,
  turnos: 10,
  aceite: true,
};
const passo = { tipo: 'passo', id: 1, numero: 1, acao: 'L1', custo: 0.01 };
const consumo = { tipo: 'consumo', id: 1, numero: 1, etapa: 'perceber', custo: 0.005 };
const ok = { tipo: 'fim', id: 1, metricas: { resultado: 'success' } };
const id = '1797548800000-1234567890abcdef';
test('o histórico considera apenas o desfecho da sessão, mesmo após uma ação tardia', () => {
  const eventos = [
    d,
    passo,
    { tipo: 'passo', id: 1, numero: 2, acao: 'AJUDA' },
    { tipo: 'resultado', id: 1, numero: 1, executada: true, texto: 'Clicou' },
    ok,
  ];
  const doc = consolidar(eventos),
    [a, b] = doc.participantes[0].turnos;
  assert.equal(a.faz.estado, 'executada');
  assert.equal(b.faz.estado, 'decisão sem interação');
  assert.equal(b.efeitos.length, 0);
  assert.equal(doc.totais.sucessos, 1);
  assert.equal(consolidar(eventos.slice(0, -1)).totais.sucessos, 0);
});
test('custos conhecidos, saldo parcial e duplicatas ficam por persona', () => {
  const doc = consolidar([
    d,
    consumo,
    consumo,
    passo,
    passo,
    { ...consumo, id: 2 },
    { tipo: 'concluido' },
    ok,
    { ...ok, metricas: {} },
  ]);
  assert.deepEqual(doc.totais, {
    exlab: true,
    quantidade: 10,
    decisoes: 1,
    custo: 0.015,
    sucessos: 1,
    ajuda: 0,
    concluido: false,
  });
  assert.equal(doc.participantes[1].custo, 0.005);
});
test('intervalos concluídos preservam a duração da interseção', () => {
  const nav = (id, fase, loteMs) => ({ tipo: 'navegacao', id, fase, loteMs });
  const x = consolidar([d, nav(1, 'inicio', 20), nav(2, 'inicio', 25), nav(1, 'fim', 63), nav(2, 'fim', 90)]);
  assert.equal(x.simultaneidade.pico, 2);
  assert.equal(x.simultaneidade.duracaoMs, 38);
});
test('a credencial do Exlab não acompanha links, recursos ou outros domínios', () => {
  assert.equal(politica(d.url, 'GET', d.url), 'bot');
  assert.equal(politica('https://exlab.tech/api/t/ficticio/session', 'POST', d.url), 'bot');
  for (const u of [
    d.url + '2',
    'https://exlab.tech/assets',
    'https://run.exlab.tech/p/abc',
    'https://example.org',
  ])
    assert.notEqual(politica(u, 'GET', d.url), 'bot');
});
test('dez agentes em paralelo, com uma falha isolada', async () => {
  let ativos = 0,
    pico = 0;
  const eventos = [];
  await estudarExlab(
    validarExlab(d),
    {},
    new AbortController().signal,
    (e) => eventos.push(e),
    'teste',
    async () => ({ close: async () => {} }),
    async (b, est, p, m, s, emitir) => {
      emitir({ tipo: 'pessoa', ...p });
      pico = Math.max(pico, ++ativos);
      await new Promise((r) => setTimeout(r, 15));
      ativos--;
      if (p.id === 1) throw Error('falha de teste');
      emitir({ tipo: 'fim', metricas: { resultado: 'success' } });
    },
  );
  assert.equal(pico, 10);
  assert.equal(resumoEstudo(id, [d, ...eventos]).sucessos, 9);
  assert.equal(eventos.filter((e) => e.tipo === 'fim').length, 10);
});
test('a API protege os arquivos, oculta o convite e recusa 200 chamadas com saldo 199', async (t) => {
  const pasta = mkdtempSync(join(tmpdir(), 'horus-test-'));
  const app = servidor({
    origem,
    pasta,
    senha: 'senha-teste',
    chave: 'modelo-ficticio',
    exlab: 'teste',
    limite: 199,
  });
  t.after(() => {
    app.close();
    rmSync(pasta, { recursive: true, force: true });
  });
  app.listen(0, '127.0.0.1');
  await once(app, 'listening');
  let cookie = '';
  const req = (path, data = {}, origin = origem) =>
    fetch('http://127.0.0.1:' + app.address().port + '/api/' + path, {
      method: 'POST',
      body: JSON.stringify(data),
      headers: { 'Content-Type': 'application/json', origin, cookie },
    });
  assert.equal((await req('estudos')).status, 401);
  assert.equal((await req('entrar', { senha: 'senha-teste' }, 'https://outro.example')).status, 403);
  const login = await req('entrar', { senha: 'senha-teste' });
  assert.match(login.headers.get('set-cookie'), /HttpOnly; Secure; SameSite=Strict/);
  cookie = login.headers.get('set-cookie').split(';')[0];
  assert.equal((await req('estudo', d)).status, 429);
  assert.equal((await req('estudo', { ...d, aceite: false })).status, 400);
  assert.equal((await req('estudo', { ...d, nomeEstudo: d.url })).status, 400);
  assert.equal((await (await req('saldo')).json()).restam, 199);
  const arq = join(pasta, 'relatorios-horus');
  const gravar = arquivos(arq).documento(id, { ...d, nomeEstudo: 'Painel' });
  gravar({ tipo: 'captura', imagem: 'imagem-privada' });
  gravar({ ...passo, texto: d.url });
  writeFileSync(join(arq, '1797548800001-1234567890abcdef.json'), '{');
  const lista = await (await req('estudos')).json();
  assert.equal(lista.estudos[0].titulo, 'Painel');
  assert.equal(lista.indisponiveis, 1);
  assert.doesNotMatch(JSON.stringify(lista), /Visitante|exlab\.tech/);
  assert.equal((await req('documento', { id: '../dados' })).status, 404);
  assert.doesNotMatch(await (await req('documento', { id })).text(), /ficticio|imagem-privada/);
  await req('sair');
  assert.equal((await req('documento', { id })).status, 401);
});
test('o fluxo autenticado entrega eventos independentes e reabre o resultado sem capturas no disco', async (t) => {
  const pasta = mkdtempSync(join(tmpdir(), 'horus-fluxo-'));
  const app = servidor(
    { origem, pasta, senha: 'teste', chave: 'teste', exlab: 'teste', limite: 200 },
    async (estudo, motor, sinal, enviar) => {
      for (const p of estudo.pessoas) enviar({ tipo: 'pessoa', ...p });
      for (const p of estudo.pessoas.toReversed()) {
        enviar({ tipo: 'captura', id: p.id, imagem: 'quadro-privado', numero: 1 });
        enviar({ ...passo, id: p.id, acao: p.id <= 2 ? 'AJUDA' : 'L1', pensa: 'ficticio' });
        enviar({
          ...ok,
          id: p.id,
          motivo: p.id === 2 ? 'Interrompido · ' + estudo.url : 'Encerrado',
          metricas: { resultado: p.id <= 2 ? null : 'success' },
        });
      }
    },
  );
  t.after(() => {
    app.close();
    rmSync(pasta, { recursive: true, force: true });
  });
  app.listen(0, '127.0.0.1');
  await once(app, 'listening');
  let cookie = '';
  const req = (path, data = {}) =>
    fetch('http://127.0.0.1:' + app.address().port + '/api/' + path, {
      method: 'POST',
      body: JSON.stringify(data),
      headers: { 'Content-Type': 'application/json', origin: origem, cookie },
    });
  cookie = (await req('entrar', { senha: 'teste' })).headers.get('set-cookie').split(';')[0];
  for (const convite of [
    'success',
    'passo',
    'Alta',
    'Interrompido',
    'experimental',
    'usabilidade',
    'horus',
  ]) {
    const faixaDigitalizacao = ['Alta', 'Alta'];
    const r = await req('estudo', {
      ...d,
      faixaDigitalizacao,
      url: 'https://exlab.tech/t/' + convite,
      arquivar: true,
    });
    const linhas = (await r.text())
      .trim()
      .split('\n')
      .map((l) => JSON.parse(l));
    const aoVivo = consolidar([d, ...linhas]);
    const salvo = consolidar(await (await req('documento', { id: linhas[0].execucao })).json());
    assert.equal(aoVivo.totais.sucessos, 8);
    assert.equal(aoVivo.totais.decisoes, 10);
    assert.deepEqual(aoVivo.totais, salvo.totais);
    assert.deepEqual(salvo.configuracao.faixaDigitalizacao, faixaDigitalizacao);
    for (const doc of [aoVivo, salvo]) {
      assert.deepEqual(doc.participantes[0].faixaDigitalizacao, faixaDigitalizacao);
      assert.equal(doc.participantes[1].falha, true);
      assert.match(doc.participantes[1].fim.motivo, /\[convite oculto\]/);
      assert.equal(doc.formato, 'horus-3');
    }
    const copia = await (
      await req('previa', {
        ...d,
        faixaDigitalizacao: salvo.configuracao.faixaDigitalizacao,
        semente: salvo.inicio.semente,
      })
    ).json();
    assert.deepEqual(
      copia.pessoas.map((p) => p.digitalBase),
      salvo.participantes.map((p) => p.digitalBase),
    );
  }
  const resposta = await req('estudo', { ...d, arquivar: true });
  assert.equal(resposta.status, 200);
  const texto = await resposta.text();
  assert.doesNotMatch(texto, /ficticio/);
  const eventos = texto
    .trim()
    .split('\n')
    .map((x) => JSON.parse(x));
  assert.equal(eventos.at(-1).arquivado, true);
  const { estudos } = await (await req('estudos')).json();
  const estudo = estudos.find((e) => e.id === eventos[0].execucao);
  assert.equal(estudo.sucessos, 8);
  assert.equal(estudo.ajuda, 2);
  assert.equal(estudo.id, eventos[0].execucao);
  const documento = await (await req('documento', { id: estudo.id })).json();
  assert.doesNotMatch(JSON.stringify(documento), /quadro-privado|ficticio/);
  const doc = consolidar(documento);
  assert.equal(doc.participantes.filter((p) => p.sucesso).length, 8);
  assert.equal(doc.participantes[0].turnos[0].acao, 'AJUDA');
});

import { calcular, sortear } from '../api/motor/personalidade.mjs';
import { createHash } from 'node:crypto';
test('os 18 arquivos de referência e os 10 do motor correspondem aos executados na validação', () => {
  const base = new URL('../prototype-validation/exlab/', import.meta.url);
  let n = 0,
    m = 0;
  for (const l of readFileSync(new URL('SHA256SUMS', base), 'utf8').trim().split('\n')) {
    const [hash, nome] = l.split(/\s+/);
    const conteudo = readFileSync(new URL('apps/frontend/navegacao/' + nome, base));
    assert.equal(createHash('sha256').update(conteudo).digest('hex'), hash);
    n++;
    if (!/^\.\/(?:web\/|arquivo\.|assistido\.|servidor\.)/.test(nome)) {
      assert.deepEqual(readFileSync(new URL('../api/motor/' + nome, import.meta.url)), conteudo);
      m++;
    }
  }
  assert.deepEqual([n, m], [18, 10]);
});
test('a leitura de usabilidade chega ao Python isolado e altera o estado antes da decisão', async () => {
  const estudo = validarExlab(d);
  sortear(estudo, 'abcd1234abcd1234');
  const r = await calcular(estudo.pessoas[0].ocean, [{ tipo: 'controle_oculto', intensidade: 0.75 }], 2);
  assert.equal(r.antes.identidade.digitalizacao, 2);
  assert.ok(r.variacao.rel.irritacao > 0);
  assert.ok(r.snapshot.identidade.digitalizacao < 2);
});
async function ambiente(t) {
  const pasta = mkdtempSync(join(tmpdir(), 'horus-time-'));
  const arq = arquivos(join(pasta, 'relatorios-horus'));
  const salvar = arq.documento(id, d);
  salvar({ tipo: 'inicio', execucao: id });
  salvar(passo);
  salvar(ok);
  const equipe = ['pesquisa', 'leitura', 'revisao'].map((papel) => ({
    nome: 'Time ' + papel,
    papel,
    codigo: 'teste-' + papel,
  }));
  const app = servidor({ origem, pasta, equipe, chave: 'teste', limite: 200 });
  app.listen(0, '127.0.0.1');
  await once(app, 'listening');
  t.after(() => {
    app.close();
    rmSync(pasta, { recursive: true, force: true });
  });
  async function acesso(papel) {
    let cookie = '';
    const req = (rota, dados = {}) =>
      fetch('http://127.0.0.1:' + app.address().port + '/api/' + rota, {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin: origem, cookie },
        body: JSON.stringify(dados),
      });
    const login = await req('entrar', { senha: 'teste-' + papel });
    cookie = login.headers.get('set-cookie').split(';')[0];
    assert.deepEqual((await login.json()).membro, { nome: 'Time ' + papel, papel });
    return req;
  }
  return {
    pasta,
    escrita: await acesso('pesquisa'),
    leitura: await acesso('leitura'),
    revisao: await acesso('revisao'),
  };
}
test('prévia determinística e rascunhos sem convite, aceite ou senha', async (t) => {
  const { escrita, leitura } = await ambiente(t);
  const req = {
    ...d,
    perfis: 'Digitalização 1/10|Digitalização 10/10',
    nomeEstudo: 'Compra',
    projeto: 'Loja',
    min: 0,
    max: 4,
    senha: 'nao-persista',
  };
  const { pessoas, semente } = await (await escrita('previa', req)).json();
  assert.equal(pessoas.length, 10);
  assert.deepEqual(
    pessoas.slice(0, 2).map((p) => p.digitalBase),
    [1, 10],
  );
  assert.deepEqual((await (await escrita('previa', { ...req, semente })).json()).pessoas, pessoas);
  assert.equal((await (await escrita('saldo')).json()).restam, 200);
  const r = await (await escrita('rascunho', req)).json();
  assert.equal(r.dados.projeto, 'Loja');
  assert.doesNotMatch(JSON.stringify(r), /ficticio|aceite|nao-persista/);
  assert.equal((await escrita('rascunho', { ...req, pergunta: d.url })).status, 400);
  assert.equal((await escrita('rascunho', { ...req, registro: r.id, revisao: 0 })).status, 409);
  assert.equal((await leitura('estudo', d)).status, 403);
  assert.equal((await leitura('rascunho', req)).status, 403);
});
test('achados vinculados à evidência, autoria no servidor, revisões concorrentes e integridade', async (t) => {
  const { escrita, leitura, revisao } = await ambiente(t);
  const inicio = await (await leitura('documento', { id })).text();
  const achado = {
    id,
    pessoa: 1,
    turno: 1,
    titulo: 'Confirmação oculta',
    acao: 'Rever posição',
    prioridade: 'Alta',
    estado: 'Em revisão',
    autor: 'Falso',
  };
  assert.equal((await escrita('achado', { ...achado, turno: 2 })).status, 400);
  assert.equal((await escrita('achado', { ...achado, estado: 'Validado' })).status, 403);
  assert.equal((await leitura('achado', achado)).status, 403);
  const nota = await (await escrita('achado', achado)).json();
  assert.equal(nota.autor, 'Time pesquisa');
  const dados = { ...achado, registro: nota.id, revisao: 1, estado: 'Validado' };
  const resultados = await Promise.all([revisao('achado', dados), revisao('achado', dados)]);
  assert.deepEqual(resultados.map((x) => x.status).sort(), [200, 409]);
  const lista = await (await leitura('revisoes', { id })).json();
  assert.equal(lista.length, 2);
  assert.equal(lista[1].dados.assinatura, lista[0].dados.assinatura);
  assert.equal(lista[1].autor, 'Time revisao');
  assert.equal((await (await leitura('estudos')).json()).registros.length, 1);
  assert.equal(await (await leitura('documento', { id })).text(), inicio);
});

test('o histórico permite descarte justificado mesmo após perder o relatório de origem', async (t) => {
  const { pasta, leitura, escrita, revisao } = await ambiente(t);
  const nota = {
    id,
    pessoa: 1,
    turno: 1,
    titulo: 'Controle',
    acao: 'Investigar',
    estado: 'Validado',
    prioridade: 'Alta',
  };
  const inicial = await (await revisao('achado', nota)).json();
  rmSync(join(pasta, 'relatorios-horus', id + '.json'));
  assert.equal((await leitura('documento', { id })).status, 404);
  const { estudos, registros } = await (await leitura('estudos')).json();
  assert.equal(estudos.length, 0);
  assert.equal(registros[0].dados.alerta, 'Evidência indisponível');
  const descartar = {
    id,
    registro: inicial.id,
    revisao: 1,
    pessoa: 1,
    turno: 1,
    estado: 'Descartado',
    acao: 'Fonte ausente',
  };
  assert.equal((await escrita('achado', descartar)).status, 403);
  assert.equal((await revisao('achado', { ...descartar, acao: '' })).status, 400);
  const salvo = await (await revisao('achado', descartar)).json();
  assert.equal(salvo.dados.alerta, 'Evidência indisponível');
  assert.equal(salvo.dados.estado, 'Descartado');
  assert.equal(salvo.dados.assinatura, inicial.dados.assinatura);
  const diario = await (await leitura('revisoes', { id })).json();
  assert.equal(diario.length, 2);
  assert.deepEqual(salvo, diario[1]);
  assert.equal((await revisao('achado', descartar)).status, 409);
});
