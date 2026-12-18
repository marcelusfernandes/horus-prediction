// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { exemplo, regioes } from './exemplo';
import { navegar } from './navegacao';
import type { Passo } from './tipos';

const pratico = { id: 'a', perfil: 'Prático', regiao: 'Sudeste' };
const cauteloso = { id: 'b', perfil: 'Cauteloso', regiao: 'Nordeste' };
const area = () => document.body.appendChild(document.createElement('div'));
const iniciar = (raiz: HTMLElement, pessoa = pratico, aoPasso: (p: Passo) => void = () => {},
  controle = new AbortController()) => navegar(raiz, pessoa, { ...exemplo, regioes }, aoPasso, controle.signal);

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => {
  vi.useRealTimers();
  document.body.replaceChildren();
});

it('acompanha cliques e evidências de duas sessões simultâneas sem trocar regiões', async () => {
  const sessoes = [pratico, cauteloso].map(pessoa => {
    const raiz = area();
    const cliques: string[] = [];
    const telas: string[] = [];
    raiz.addEventListener('click', e => cliques.push((e.target as HTMLElement).textContent!), true);
    const resultado = iniciar(raiz, pessoa, () => telas.push(raiz.querySelector('p,output')!.textContent!));
    return { raiz, cliques, telas, resultado };
  });
  await vi.runAllTimersAsync();
  for (const { raiz, cliques, telas, resultado } of sessoes) {
    const r = await resultado;
    expect(r.status).toBe('sucesso');
    expect(r.passos.map(p => p.alvo)).toEqual(cliques);
    expect(r.passos.map(p => p.evidencia)).toEqual(telas);
    expect(r.motivo).toBe(raiz.querySelector('output')?.textContent);
    expect(r.motivo).toContain(r.participante.regiao);
  }
  expect(sessoes[0].cliques).toEqual(['Calcular frete', 'Sudeste']);
  expect(sessoes[1].cliques).toEqual(['Condições de entrega', 'Calcular frete', 'Nordeste']);
});

it.each(regioes)('lê a cotação exibida em %s', async regiao => {
  const raiz = area();
  const promessa = iniciar(raiz, { ...pratico, regiao });
  await vi.runAllTimersAsync();
  const r = await promessa;
  expect(r.status).toBe('sucesso');
  expect(r.passos.at(-1)?.evidencia).toContain('Frete para ' + regiao + ' — R$');
});

it('muda o caminho se a opção preferida estiver oculta e ignora botões alheios', async () => {
  const raiz = area();
  const promessa = iniciar(raiz);
  const botao = raiz.querySelector('button')!;
  botao.style.display = 'none';
  const externo = document.createElement('button');
  externo.textContent = 'Calcular frete';
  const intruso = vi.fn();
  externo.onclick = intruso;
  botao.before(externo);
  await vi.runAllTimersAsync();
  const r = await promessa;
  expect(intruso).not.toHaveBeenCalled();
  expect(r.passos[0].alvo).toBe('Condições de entrega');
  expect(r.status).toBe('sucesso');
});

it('recusa região desabilitada sem escolher uma vizinha', async () => {
  const raiz = area();
  const promessa = iniciar(raiz, pratico, () => {
    for (const el of raiz.querySelectorAll('button')) el.disabled = el.textContent === pratico.regiao;
  });
  await vi.runAllTimersAsync();
  const r = await promessa;
  expect(r.status).toBe('erro');
  expect(r.passos).toHaveLength(1);
  expect(raiz.querySelector('output')).toBeNull();
});

it.each(['oculto', 'região incorreta', 'sem valor', 'preço alterado'])('verifica o texto observado após o clique (%s)', async caso => {
  const raiz = area();
  raiz.addEventListener('click', () => {
    const saida = raiz.querySelector('output');
    if (!saida) return;
    if (caso === 'oculto') saida.hidden = true;
    if (caso === 'região incorreta') saida.textContent = 'Frete para Sul — R$ 1,00';
    if (caso === 'sem valor') saida.textContent = 'Frete para Sudeste — Indisponível';
    if (caso === 'preço alterado') saida.textContent = 'Frete para Sudeste — R$ 32,10';
  });
  const promessa = iniciar(raiz);
  await vi.runAllTimersAsync();
  const r = await promessa;
  expect(r.status).toBe(caso === 'preço alterado' ? 'sucesso' : 'erro');
  if (caso === 'preço alterado') expect(r.motivo).toContain('32,10');
});

it('cancela durante a espera, limpa a raiz e permite reiniciar', async () => {
  const raiz = area();
  const controle = new AbortController();
  const passo = vi.fn();
  const primeira = iniciar(raiz, pratico, passo, controle);
  expect((await iniciar(raiz, cauteloso)).status).toBe('erro');
  await vi.advanceTimersToNextTimerAsync();
  controle.abort();
  expect((await primeira).status).toBe('desistencia');
  expect(raiz.childNodes).toHaveLength(0);
  expect(vi.getTimerCount()).toBe(0);
  const segunda = iniciar(raiz, cauteloso);
  await vi.runAllTimersAsync();
  expect((await segunda).status).toBe('sucesso');
  expect(passo).toHaveBeenCalledTimes(1);
});

it('interrompe em seis cliques se a loja não avançar', async () => {
  const raiz = area();
  raiz.addEventListener('click', e => e.stopPropagation(), true);
  const promessa = iniciar(raiz);
  await vi.runAllTimersAsync();
  const r = await promessa;
  expect(r.status).toBe('desistencia');
  expect(r.passos).toHaveLength(6);
});

it.each([
  { url: 'demo://loja/extra' }, { url: 'https://exemplo.invalid' },
  { tarefa: 'Comprar depois de consultar o frete' }, { tarefa: 'Consulte o prazo de entrega' },
  { tarefa: 'Calcule o frete e pague' }, { tarefa: '' },
])('recusa estudo fora do escopo antes de montar a loja %j', async diferenca => {
  const raiz = area();
  const r = await navegar(raiz, pratico, { ...exemplo, ...diferenca }, vi.fn(), new AbortController().signal);
  expect(r.status).toBe('erro');
  expect(raiz.childNodes).toHaveLength(0);
  expect(r.passos).toHaveLength(0);
});

it('recusa perfil, região e raiz invisível', async () => {
  const raiz = area();
  expect((await iniciar(raiz, { ...pratico, perfil: 'Outro' })).status).toBe('erro');
  expect((await iniciar(raiz, { ...pratico, regiao: 'Exterior' })).status).toBe('erro');
  raiz.hidden = true;
  expect((await iniciar(raiz)).status).toBe('erro');
});

it('não atribui uma intervenção manual ao participante', async () => {
  const raiz = area();
  const promessa = iniciar(raiz);
  raiz.querySelector('button')!.click();
  await vi.runAllTimersAsync();
  expect(await promessa).toMatchObject({ status: 'erro', passos: [] });
});

it('aceita a consulta regional reformulada sem mudar a região do participante', async () => {
  const estudo = { ...exemplo, tarefa: 'Encontrar o valor do frete para a região do participante, sem comprar.' };
  const promessa = navegar(area(), pratico, estudo, vi.fn(), new AbortController().signal);
  await vi.runAllTimersAsync();
  expect((await promessa).status).toBe('sucesso');
});
