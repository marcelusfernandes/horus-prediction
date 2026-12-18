import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';
import { expect, test, vi } from 'vitest';
import { prepararTela } from './assistido.mjs';
import { validar } from './estudo.mjs';

const url = 'https://www.iana.org/';
const origem = 'https://horus.example';
const tarefa = 'Encontre a página de serviços de nomes de domínio.';
const perfis = Array.from({ length: 10 }, (_, i) => `Persona ${i + 1} · Busca por informação `.padEnd(150, 'x'));
const regioes = Array.from({ length: 10 }, (_, i) => `Região fictícia ${i + 1} `.padEnd(45, 'y'));

function configurar(quantidade) {
  return {
    url, tarefa, quantidade, turnos: 2,
    perfis: perfis.slice(0, quantidade).join('|'),
    regioes: regioes.slice(0, quantidade).join('|'),
  };
}

test.each([1, 5, 6, 10])('valida %i personas distintas com perfil e região', quantidade => {
  expect(validar(configurar(quantidade)).pessoas).toEqual(
    Array.from({ length: quantidade }, (_, i) => ({ id: i + 1, perfil: perfis[i], regiao: regioes[i] })),
  );
});

test('recusa 11 personas e preserva os limites individuais e a quantidade de opções', () => {
  const dez = configurar(10);
  expect(() => validar({ ...dez, quantidade: 11 })).toThrow(/1 a 10/);
  expect(() => validar({ ...dez, quantidade: 6 })).toThrow(/incluir todos/);
  expect(() => validar({ ...dez, perfis: 'x'.repeat(151) })).toThrow(/limites/);
  expect(() => validar({ ...dez, regioes: 'x'.repeat(46) })).toThrow(/limites/);
  expect(() => validar({ ...dez, perfis: 'A|'.repeat(10) + 'B' })).toThrow(/incluir todos/);
});

test('o formulário oferece dez opções e comporta dez perfis e regiões completos', async () => {
  const html = await readFile(new URL('./web/index.html', import.meta.url), 'utf8');
  const { window } = new JSDOM(html);
  try {
    const { document } = window;
    expect([...document.querySelector('#quantidade').options].map(opcao => +opcao.value))
      .toEqual(Array.from({ length: 10 }, (_, i) => i + 1));
    expect(document.querySelector('#perfis').maxLength).toBe(perfis.join('\n').length);
    expect(document.querySelector('#regioes').maxLength).toBe(regioes.join('\n').length);
    expect(document.querySelector('#limite-personas').textContent).toMatch(/40 chamadas.*10 exigem 200/);
    expect([...document.querySelector('#turnos').options].map(opcao=>+opcao.value)).toEqual([2,3,4,5,6,7,8,9,10]);
  } finally {
    window.close();
  }
});

test('o modo assistido do Exlab aceita uma pessoa por sessão', () => {
  const sessao = {
    ...configurar(1), perfis: 'Visitante', regioes: 'Sudeste',
    aceite: true, texto: 'Painel de gestão', opcoes: ['Relatórios'], anteriores: [],
  };
  expect(() => prepararTela(sessao)).not.toThrow();
  expect(() => prepararTela({ ...sessao, ...configurar(10) })).toThrow(/um participante por sessão/);
  expect(() => prepararTela({ ...sessao, perfis: 'Perfil A|Perfil B' })).toThrow(/incluir todos/);
});

// O subprocesso sobe o servidor original. Somente a resposta do modelo é emulada.
// Todo fetch do subprocesso é interceptado. A leitura de HTML da IANA usa HTTPS real.
function emularOpenRouter() {
  globalThis.fetch = async (destino, pedido) => {
    if (destino !== 'https://openrouter.ai/api/v1/chat/completions'
        || pedido.headers.Authorization !== 'Bearer horus-emulador-sem-chave') throw Error('Modelo inesperado');
    const corpo = JSON.parse(pedido.body);
    const pessoa = JSON.parse(corpo.messages[1].content);
    if(!['Baixíssima','Baixa','Média'].includes(pessoa.digitalizacao)||!pessoa.familiaridadeDigital)throw Error('Digitalização ausente.');
    if(corpo.tools[0].function.name==='perceber'){
      if(corpo.tools[0].function.parameters.properties.acao)throw Error('Leitura com ação.');
      const leitura={evidencia:'Domain',tomDeVoz:'Informal '+pessoa.id,clareza:'alto',esforco:'baixo',evento:'neutro',intensidade:'baixo'};
      return Response.json({model:corpo.model,usage:{cost:0},choices:[{message:{tool_calls:[{function:{name:'perceber',arguments:JSON.stringify(leitura)}}]}}]});
    }
    if(!pessoa.relacao||!pessoa.leitura)throw Error('Sem estado atualizado.');
    const evidencia = pessoa.anteriores.length ? 'Domain Name Services' : 'Domain Names';
    const acao = pessoa.anteriores.length
      ? 'FIM'
      : Object.keys(pessoa.links).find(id => pessoa.links[id] === evidencia);
    if (!acao || (pessoa.anteriores.length && pessoa.anteriores.join('|') !== 'Domain Names')) {
      throw Error('Página ou histórico inesperado');
    }
    return Response.json({ model: corpo.model, usage: { cost: 0 },
      choices: [{ message: { tool_calls: [{ function: { name: 'agir', arguments: JSON.stringify({
        acao, evidencia, tomDeVoz:'Informal '+pessoa.id,fala:'Fala '+pessoa.id, clareza:'alto', esforco:'baixo', evento:'neutro', intensidade:'baixo', percepcao: `Observação de teste ${pessoa.id}.`, duvida: 'Onde está a página?',
      }) } }] } }],
    });
  };
}

test.runIf(process.env.HORUS_TESTAR_IANA === '1')('estudo público com 10 visitas independentes e relatório por pessoa', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'horus-dez-'));
  const diario = join(dir, 'uso.jsonl');
  await writeFile(diario,('{"inicio":1}\n{"custo":0}\n').repeat(20));
  const reserva = createServer().listen(0, '127.0.0.1');
  await once(reserva, 'listening');
  const { port } = reserva.address();
  await new Promise(resolve => reserva.close(resolve));
  const base = `http://127.0.0.1:${port}`;
  const preload = 'data:text/javascript,' + encodeURIComponent(`(${emularOpenRouter.toString()})()`);
  const servidor = spawn(process.execPath, ['--import', preload, fileURLToPath(new URL('./servidor.mjs', import.meta.url))], {
    env: {
      HORUS_LOTE_DEZ:'1', HORUS_PORTA: String(port), HORUS_PUBLICO: origem, HORUS_ORCAMENTO: diario,
      HORUS_ACCESS_CODE: 'horus-teste-local', OPENROUTER_API_KEY: 'horus-emulador-sem-chave',
    },
  });
  let saida = '';
  servidor.stdout.on('data', dados => { saida += dados; });
  servidor.stderr.on('data', dados => { saida += dados; });
  let janela;
  try {
    await vi.waitFor(() => expect(saida).toContain('Horus disponível'), { timeout: 5000 });
    let cookie;
    const enviar = (rota, dados) => fetch(base + rota, {
      method: 'POST', body: JSON.stringify(dados), signal: AbortSignal.timeout(180000),
      headers: { 'Content-Type': 'application/json', Origin: origem, ...(cookie ? { Cookie: cookie } : {}) },
    });
    const sessao = await enviar('/api/entrar', { senha: 'horus-teste-local' });
    expect(sessao.status).toBe(200);
    cookie = sessao.headers.get('set-cookie').split(';')[0];
    expect((await enviar('/api/estudo', { ...configurar(10), quantidade: 11 })).status).toBe(400);
    expect((await enviar('/api/estudo', { ...configurar(10), turnos: 3 })).status).toBe(429);
    expect((await enviar('/api/saldo', {}).then(r => r.json())).restam).toBe(40);

    janela = new JSDOM(await fetch(base + '/').then(r => r.text()), { runScripts: 'outside-only', url: origem }).window;
    janela.fetch = (rota, opcoes) => enviar(rota, JSON.parse(opcoes.body));
    janela.HTMLElement.prototype.scrollIntoView = () => {};
    Object.defineProperty(janela.HTMLElement.prototype, 'innerText', { get() { return this.textContent; } });
    janela.TextDecoderStream = TextDecoderStream;
    janela.Blob = Blob;
    janela.HTMLAnchorElement.prototype.click = () => {};
    let download;
    janela.URL.createObjectURL = blob => { download = blob; return 'blob:horus-teste'; };
    janela.URL.revokeObjectURL = () => {};
    janela.eval(await fetch(base + '/app.js').then(r => r.text()));
    const el = id => janela.document.getElementById(id);
    await vi.waitFor(() => expect(el('acesso').hidden).toBe(true));
    const dez = configurar(10);
    expect(el('modoDigital').value).toBe('auto');
    el('modoDigital').value='manual';
    el('modoDigital').onchange();
    el('digitalMax').value='Média';
    for (const [campo, valor] of Object.entries(dez)) el(campo).value = String(valor).replaceAll('|', '\n');
    el('turnos').dispatchEvent(new janela.Event('change'));
    expect(el('previsto').textContent).toContain('20 decisões · 40 chamadas · reserva de US$ 1,20');
    await el('form').onsubmit({ preventDefault() {} });
    expect(el('status').textContent,el('resumo').textContent).toContain('10 de 10 com objetivo indicado e trecho confirmado');

    const artigos = [...el('visitas').querySelectorAll('article')];
    expect(artigos).toHaveLength(10);
    for (const [i, artigo] of artigos.entries()) {
      expect(artigo.querySelector('h3').textContent).toContain(`Participante ${i + 1} · `);
      expect(artigo.querySelector('h3').textContent).toContain(` · ${regioes[i]}`);
      expect(artigo.textContent).toContain(perfis[i]);
      expect(artigo.textContent).toContain('OCEAN inicial');
      expect([...artigo.querySelectorAll('.passo a')].map(a => a.href)).toEqual([url, url + 'domains']);
      expect(artigo.querySelectorAll('.passo')).toHaveLength(2);
    }
    el('baixar').click();
    const exportado = await download.text();
    const eventos = JSON.parse(exportado.split('\nRegistro das decisões\n')[1]);
    expect(eventos.filter(e => e.tipo === 'pessoa').map(e => e.id)).toEqual(artigos.map((_, i) => i + 1));
    expect(eventos.filter(e => e.tipo === 'fim')).toHaveLength(10);
    expect(eventos.filter(e => e.tipo === 'passo')).toHaveLength(20);
    expect(await enviar('/api/saldo', {}).then(r => r.json())).toMatchObject({ restam: 0, gasto: 0 });
    expect((await enviar('/api/estudo', configurar(1))).status).toBe(429);
    el('json').click();
    const doc=JSON.parse(await download.text());
    expect(new Set(doc.participantes.map(p=>p.nome)).size).toBe(10);
    expect(doc.configuracao.faixaDigitalizacao).toEqual(['Baixíssima','Média']);
    expect(doc.porDigitalizacao.map(g=>g.ids.length).sort()).toEqual([3,3,4]);
    expect(exportado).toContain('Digitalização · Baixíssima');
    for(const p of doc.participantes){
      expect(p.tomDeVoz).toBe('Informal '+p.id);
      expect(p.turnos[0].faz.estado).toBe('executada');
      expect(p.turnos[1].faz.estado).toBe('decisão sem interação');
      expect(p.turnos.every(t=>t.fala==='Fala '+p.id&&t.pensa===t.percepcao)).toBe(true);
      expect(p.turnos.every(t=>t.digitalizacao===p.digitalizacao)).toBe(true);
      expect(artigos[p.id-1].querySelector('.nivelDigital').textContent).toContain(p.digitalizacao);
      expect(p.turnos[0].phb.antes.ocean).toEqual(p.oceanInicial);
      expect(p.turnos[1].phb.antes).toEqual(p.turnos[0].phb.snapshot);
    }
    expect(await enviar('/api/historico',{}).then(r=>r.json())).toEqual([doc.inicio.execucao]);
    expect((await enviar('/api/documento',{id:doc.inicio.execucao}).then(r=>r.json())).filter(e=>e.tipo==='passo')).toHaveLength(20);
    await el('listar').onclick();
    await el('rever').onclick();
    el('json').click();
    const reaberto=JSON.parse(await download.text());
    expect(reaberto.porDigitalizacao).toEqual(doc.porDigitalizacao);
    expect(reaberto.configuracao.faixaDigitalizacao).toEqual(['Baixíssima','Média']);
    const evidencia = process.env.HORUS_EVIDENCIA_DEZ;
    if (evidencia) await writeFile(evidencia, exportado, { flag: 'wx' });
  } finally {
    janela?.close();
    if (servidor.exitCode === null) {
      const fechou = once(servidor, 'exit');
      servidor.kill();
      await fechou;
    }
    await rm(dir, { recursive: true, force: true });
  }
}, 200000);

test('39 chamadas não abrem 10 sessões com duas decisões cada',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'horus-reserva-'));
  const diario=join(dir,'uso.jsonl');
  const anterior=('{"inicio":1}\n{"custo":0}\n').repeat(21);
  await writeFile(diario,anterior);
  const reserva=createServer().listen(0,'127.0.0.1');
  await once(reserva,'listening');
  const {port}=reserva.address();
  await new Promise(resolve=>reserva.close(resolve));
  const servidor=spawn(process.execPath,[fileURLToPath(new URL('./servidor.mjs',import.meta.url))],{env:{
    HORUS_PORTA:String(port),HORUS_PUBLICO:origem,HORUS_ORCAMENTO:diario,HORUS_LOTE_DEZ:'1',
    HORUS_ACCESS_CODE:'teste-local',OPENROUTER_API_KEY:'ficticia'
  }});
  try{
    await once(servidor.stdout,'data');
    let cookie;
    const enviar=(rota,d)=>fetch('http://127.0.0.1:'+port+rota,{method:'POST',headers:{Origin:origem,'Content-Type':'application/json',...(cookie?{Cookie:cookie}:{})},body:JSON.stringify(d)});
    const login=await enviar('/api/entrar',{senha:'teste-local'});
    cookie=login.headers.get('set-cookie').split(';')[0];
    expect((await login.json()).restam).toBe(39);
    const r=await enviar('/api/estudo',{...configurar(10),arquivar:true});
    expect(r.status).toBe(429);
    expect(await readFile(diario,'utf8')).toBe(anterior);
    expect(await (await enviar('/api/historico',{})).json()).toEqual([]);
  }finally{
    if(servidor.exitCode===null){const encerrou=once(servidor,'exit');servidor.kill();await encerrou;}
    await rm(dir,{recursive:true,force:true});
  }
},12000);

test('aceita de 2 a 10 decisões por pessoa e bloqueia valores fora do intervalo',()=>{
  for(let turnos=2;turnos<=10;turnos++)expect(validar({...configurar(10),turnos}).turnos).toBe(turnos);
  for(const turnos of [1,11,9.5,'10',null])expect(()=>validar({...configurar(10),turnos})).toThrow();
});
