import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import { servidor } from '../api/index.ts';
import { consolidar } from '../shared/dados.mjs';

// O cliente HTTPS do motor consulta a página pública. Só o modelo recebe respostas fixas.
test(
  'site público pela API, do link da IANA à evidência salva',
  { skip: process.env.HORUS_TESTAR_IANA !== '1' },
  async (t) => {
    const pasta = mkdtempSync(join(tmpdir(), 'horus-publico-'));
    t.after(() => rmSync(pasta, { recursive: true, force: true }));
    const origem = 'https://horus.example';
    const cliente = globalThis.fetch;
    const modelo = t.mock.method(globalThis, 'fetch', async (url, { body }) => {
      assert.equal(url, 'https://openrouter.ai/api/v1/chat/completions');
      const dados = JSON.parse(body);
      const tela = JSON.parse(dados.messages[1].content);
      const name = dados.tools[0].function.name;
      const proxima = tela.anteriores.length > 0;
      const evidencia = proxima ? 'Domain Name Services' : 'Domain Names';
      const resposta =
        name === 'perceber'
          ? {
              evidencia,
              evento: 'neutro',
              intensidade: 'baixo',
              clareza: 'alto',
              esforco: 'baixo',
              tomDeVoz: 'Direto',
              notaDigital: 6,
            }
          : {
              acao: proxima ? 'FIM' : Object.keys(tela.links).find((k) => tela.links[k] === evidencia),
              evidencia,
              fala: 'Encontrei ' + evidencia,
              percepcao: 'Reconheço o título',
              duvida: 'Onde estão os detalhes?',
            };
      return Response.json({
        model: dados.model,
        usage: { cost: 0 },
        choices: [{ message: { tool_calls: [{ function: { name, arguments: JSON.stringify(resposta) } }] } }],
      });
    });
    const app = servidor({ pasta, origem, senha: 'exemplo', chave: 'sem-credencial', limite: 4 });
    t.after(() => app.close());
    app.listen(0, '127.0.0.1');
    await once(app, 'listening');
    let cookie = '';
    const req = (rota, valor) =>
      cliente('http://127.0.0.1:' + app.address().port + '/api/' + rota, {
        method: 'POST',
        headers: { origin: origem, cookie, 'content-type': 'application/json' },
        body: JSON.stringify(valor),
      });
    cookie = (await req('entrar', { senha: 'exemplo' })).headers.get('set-cookie').split(';')[0];
    const res = await req('estudo', {
      quantidade: 1,
      turnos: 2,
      perfis: 'Visitante',
      regioes: 'PE',
      url: 'https://www.iana.org/',
      tarefa: 'Encontre os serviços de nomes de domínio',
      arquivar: true,
    });
    assert.equal(res.status, 200);
    const linhas = (await res.text())
      .trim()
      .split('\n')
      .map((l) => JSON.parse(l));
    assert.equal(linhas.at(-1).arquivado, true);
    const arquivo = await (await req('documento', { id: linhas[0].execucao })).json();
    const d = consolidar(arquivo);
    const [p] = d.participantes;
    assert.equal(p.sucesso, true, p.fim?.motivo);
    assert.equal(p.turnos[0].faz.estado, 'executada');
    assert.equal(p.turnos[0].efeitos[0].url, 'https://www.iana.org/domains');
    assert.equal(p.turnos[1].confirmado, true);
    assert.equal(modelo.mock.callCount(), 4);
    assert.equal(d.totais.custo, 0);
  },
);
