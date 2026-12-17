// @vitest-environment jsdom
import { expect, it, vi } from 'vitest';
import { exemplo, perfis, regioes } from './exemplo';
import { gerarParticipantes, prioridadeDoPerfil } from './geracao';
import { navegar } from './navegacao';
import type { Estudo } from './tipos';

it('cruza os dois perfis nas duas regiões do exemplo e reproduz os IDs por estudo', () => {
  const pessoas = gerarParticipantes(exemplo);
  expect(pessoas.map(p => [p.id, p.perfil, p.regiao])).toEqual([
    ['P01', 'Cauteloso', 'Sudeste'],
    ['P02', 'Prático', 'Nordeste'],
    ['P03', 'Prático', 'Sudeste'],
    ['P04', 'Cauteloso', 'Nordeste'],
    ['P05', 'Cauteloso', 'Sudeste'],
    ['P06', 'Prático', 'Nordeste'],
  ]);
  expect(gerarParticipantes(exemplo)).toEqual(pessoas);
});

it('distribui o resto em ordem e ignora repetições sem mudar a entrada', () => {
  const estudo = {
    ...exemplo, quantidade: 5,
    regioes: ['Sul', 'Sul', 'Norte', 'Centro-Oeste', 'Norte'],
    perfis: ['Prático', 'Prático', 'Cauteloso'],
  };
  const original = structuredClone(estudo);
  const pessoas = gerarParticipantes(estudo);
  expect(pessoas.map(p => p.regiao)).toEqual(['Sul', 'Norte', 'Centro-Oeste', 'Sul', 'Norte']);
  expect(pessoas.map(p => p.perfil)).toEqual(['Prático', 'Cauteloso', 'Prático', 'Cauteloso', 'Prático']);
  expect(estudo).toEqual(original);
});

function subconjuntos(opcoes: string[]) {
  return Array.from({ length: 2 ** opcoes.length - 1 }, (_, i) =>
    opcoes.filter((_, j) => (i + 1) & (1 << j)));
}

it('equilibra todas as seleções e quantidades, contando também as cotas vazias', () => {
  for (const grupos of subconjuntos(perfis)) {
    for (const locais of subconjuntos(regioes)) {
      for (let quantidade = 1; quantidade <= 60; quantidade++) {
        const estudo = { ...exemplo, perfis: grupos, regioes: locais, quantidade };
        const pessoas = gerarParticipantes(estudo);
        const contexto = JSON.stringify([grupos, locais, quantidade]);
        expect(pessoas.length, contexto).toBe(quantidade);
        expect(new Set(pessoas.map(p => p.id)).size, contexto).toBe(quantidade);
        const porPerfil = grupos.map(g => pessoas.filter(p => p.perfil === g).length);
        const porRegiao = locais.map(l => pessoas.filter(p => p.regiao === l).length);
        const porPar = grupos.flatMap(g => locais.map(l =>
          pessoas.filter(p => p.perfil === g && p.regiao === l).length));
        for (const cotas of [porPerfil, porRegiao, porPar]) {
          expect(cotas.reduce((a, b) => a + b, 0), contexto).toBe(quantidade);
          expect(Math.max(...cotas) - Math.min(...cotas), contexto).toBeLessThanOrEqual(1);
        }
      }
    }
  }
});

it.each([0, -1, 1.5, 61, NaN, Infinity, '6', null])('recusa quantidade %s', quantidade => {
  expect(() => gerarParticipantes({ ...exemplo, quantidade } as Estudo)).toThrow(RangeError);
});

it.each([
  { perfis: [] }, { regioes: [] }, { perfis: null }, { regioes: 'Sul' },
  { perfis: ['Prático', 'Outro'] }, { regioes: ['Norte', 'Centro'] },
  { regioes: [''] }, { tarefa: '   ' }, { tarefa: null }, { url: 'https://example.invalid' },
])('recusa entradas inválidas sem preencher a seleção por conta própria (%j)', campos => {
  expect(() => gerarParticipantes({ ...exemplo, ...campos } as Estudo)).toThrow();
});

it('atribui a prioridade apenas aos perfis conhecidos', () => {
  expect(prioridadeDoPerfil('Cauteloso')).toBe('condicoes');
  expect(prioridadeDoPerfil('Prático')).toBe('calculo');
  expect(() => prioridadeDoPerfil('Outro')).toThrow(/Perfil/);
});

it('integra os seis participantes à loja e mantém a primeira ação por perfil nas duas regiões', async () => {
  vi.useFakeTimers();
  const area = document.body.appendChild(document.createElement('div'));
  try {
    const sessoes = gerarParticipantes(exemplo).map(p =>
      navegar(area.appendChild(document.createElement('div')), p, exemplo, () => {}, new AbortController().signal));
    await vi.runAllTimersAsync();
    for (const { participante, status, passos, motivo } of await Promise.all(sessoes)) {
      expect(status).toBe('sucesso');
      expect(passos[0].alvo).toBe(participante.perfil === 'Cauteloso' ? 'Condições de entrega' : 'Calcular frete');
      expect(passos.at(-1)?.alvo).toBe(participante.regiao);
      expect(motivo).toContain(participante.regiao);
    }
  } finally {
    area.remove();
    vi.useRealTimers();
  }
});
