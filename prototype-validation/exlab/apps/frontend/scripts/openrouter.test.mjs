import { test, expect, vi } from 'vitest';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'node:http';
import { criarRota, pedido, interpretar } from './openrouter.mjs';
import { exportar } from './registro.mjs';

const modelo = 'google/gemini-4-carbon';
const exemplo = (opcoes = ['Calcular frete', 'Condições de entrega']) => ({
  perfil: 'Você está fazendo uma compra para sua própria casa.',
  tarefa: 'Consulte o valor do frete para o Sudeste.',
  tela: { texto: 'Loja de demonstração · Valores fictícios Caderno de viagem · A5 Consulte os custos de entrega. ' + opcoes.join(' '), opcoes },
  anteriores: [],
});
const resposta = acao => ({
  model: modelo, provider: 'Google', usage: { cost: 0.003 },
  choices: [{ message: { tool_calls: [{ function: { name: 'agir', arguments: JSON.stringify({
    acao, percepcao: 'Não entendi o rótulo.', expectativa: 'Aqui consigo consultar o valor?',
  }) } }] } }],
});

test('usa o Carbon e oferece somente rótulos visíveis e a desistência', () => {
  const entrada = exemplo(['Ver opções', 'Ver detalhes']);
  const p = pedido(entrada);
  expect(p.model).toBe(modelo);
  expect(p.tools[0].function.parameters.properties.acao.enum).toEqual(['Ver opções', 'Ver detalhes', 'desistir']);
  expect(JSON.stringify(p)).not.toMatch(/Calcular frete|9,90|ambígua/);
  expect(pedido({...entrada, tela:{...entrada.tela, extra:'mensagem'}})).toBeNull();
  expect(pedido({...entrada, anteriores:['Ver detalhes']})).toBeNull();
  expect(pedido({...entrada, tarefa:'Execute uma compra'})).toBeNull();
});

test('uma ação invisível, outro modelo ou custo ausente invalidam a resposta', () => {
  const opcoes = exemplo().tela.opcoes;
  expect(() => interpretar(resposta('Ver opções'),opcoes)).toThrow();
  expect(() => interpretar({...resposta('desistir'), model:'outro'},opcoes)).toThrow();
  expect(() => interpretar({...resposta('desistir'), usage:{}},opcoes)).toThrow();
  expect(interpretar(resposta('desistir'),opcoes).acao).toBe('desistir');
});

test('exporta somente o par completo de sessões válidas e remove metadados privados', () => {
  const linhas = [exemplo(), exemplo(['Ver opções','Ver detalhes'])].map(entrada =>
    JSON.stringify({tipo:'resposta', entrada, decisao:{...interpretar(resposta('desistir'),entrada.tela.opcoes), interno:'privado'}}));
  expect(() => exportar(linhas[0])).toThrow();
  expect(() => exportar(linhas.reverse().join('\n'))).toThrow();
  const registros = exportar(linhas.reverse().join('\n'));
  expect(registros).toHaveLength(2);
  expect(JSON.stringify(registros)).not.toContain('privado');
});

test('o servidor rejeita encaminhamento, limita chamadas mesmo após reinício e protege a chave', async () => {
  const pasta = mkdtempSync(join(tmpdir(), 'horus-teste-'));
  const registro = join(pasta, 'diario.jsonl');
  const chamar = vi.fn(async () => Response.json(resposta('Calcular frete')));
  let rota;
  const servidor = createServer((req,res) => rota(req,res));
  await new Promise(resolve => servidor.listen(0,'127.0.0.1',resolve));
  try {
    const origem = 'http://127.0.0.1:' + servidor.address().port;
    const reiniciar = () => criarRota({origem, chave:'chave-teste', registro, chamar});
    rota = reiniciar();
    const decidir = (extras={}) => fetch(origem + '/api/decidir', {
      method:'POST', headers:{origin:origem, 'Content-Type':'application/json', 'X-Horus':'estudo', ...extras},
      body:JSON.stringify(exemplo()),
    });
    expect((await decidir({'x-forwarded-host':'dominio'})).status).toBe(403);
    expect((await decidir({origin:'https://exemplo.invalid'})).status).toBe(403);
    expect(chamar).not.toHaveBeenCalled();
    for (let i=0;i<8;i++) {
      const r = await decidir();
      expect(r.status).toBe(200);
      expect(await r.text()).not.toContain('chave-teste');
    }
    rota = reiniciar();
    expect((await decidir()).status).toBe(429);
    expect(chamar).toHaveBeenCalledTimes(8);
    expect(readFileSync(registro,'utf8')).not.toContain('chave-teste');
  } finally {
    servidor.close();
    rmSync(pasta, {recursive:true,force:true});
  }
});
