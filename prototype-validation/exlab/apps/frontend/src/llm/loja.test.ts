// @vitest-environment jsdom
import { afterEach, expect, it } from 'vitest';
import { montarLoja as montarControle } from '../horus/loja';
import { montarLoja } from './loja';

const tarifas = [
  ['Norte', '24,90'], ['Nordeste', '18,90'], ['Centro-Oeste', '15,90'],
  ['Sudeste', '9,90'], ['Sul', '12,90'],
] as const;
const regioes = tarifas.map(([nome]) => nome);
const criarRaiz = () => document.body.appendChild(document.createElement('div'));
const botoes = (raiz: HTMLElement) => Array.from(raiz.querySelectorAll('button'));
const rotulos = (raiz: HTMLElement) => botoes(raiz).map(botao => botao.textContent);
afterEach(() => document.body.replaceChildren());

function comparar(controle: HTMLElement, normal: HTMLElement, ambigua: HTMLElement,
  esperados: string[], alternativos: string[]) {
  expect(rotulos(controle)).toEqual(esperados);
  expect(rotulos(normal)).toEqual(esperados);
  expect(rotulos(ambigua)).toEqual(alternativos);
  expect(normal.textContent).toBe(controle.textContent);

  // Depois de substituir somente os textos esperados, até os atributos e estilos coincidem.
  const copia = ambigua.cloneNode(true) as HTMLElement;
  botoes(copia).forEach((botao, i) => { botao.textContent = esperados[i]; });
  expect(copia.innerHTML).toBe(normal.innerHTML);
  expect(normal.querySelector('[id], [hidden], [title], [data-variante], .horus-primario')).toBeNull();
  for (const botao of botoes(normal)) {
    expect(botao.getAttributeNames()).toEqual(['type']);
    expect(botao.type).toBe('button');
  }
}

for (const viaCondicoes of [false, true]) {
  const caminho = viaCondicoes ? 'pelas condições' : 'direto';
  it.each(tarifas)(`preserva ordem, conteúdo e cotação no acesso ${caminho} a %s`, (regiao, valor) => {
    const controle = criarRaiz();
    const normal = criarRaiz();
    const ambigua = criarRaiz();
    montarControle(controle);
    montarLoja(normal, 'normal');
    montarLoja(ambigua, 'ambigua');
    const lojas = [controle, normal, ambigua] as const;

    function clicar(indice: number) {
      for (const loja of lojas) {
        expect(loja.querySelector('output')).toBeNull();
        botoes(loja)[indice].click();
      }
    }

    comparar(...lojas, ['Calcular frete', 'Condições de entrega'], ['Ver opções', 'Ver detalhes']);
    if (viaCondicoes) {
      clicar(1);
      comparar(...lojas, ['Calcular frete'], ['Ver opções']);
    }
    clicar(0);
    comparar(...lojas, regioes, regioes);
    clicar(regioes.indexOf(regiao));
    comparar(...lojas, [], []);
    expect(normal.innerHTML).toBe(controle.innerHTML);
    expect(normal.querySelectorAll('output')).toHaveLength(1);
    expect(normal.querySelector('output')?.textContent?.replace(/\s/g, ' '))
      .toBe(`Frete para ${regiao} — R$ ${valor}`);
  });
}

it('isola raízes simultâneas e descarta os controles da montagem anterior', () => {
  const a = criarRaiz();
  const b = criarRaiz();
  montarLoja(a, 'ambigua');
  montarLoja(b, 'normal');
  const anterior = botoes(a)[1];
  anterior.click();
  expect(rotulos(a)).toEqual(['Ver opções']);
  expect(rotulos(b)).toEqual(['Calcular frete', 'Condições de entrega']);
  const antigo = botoes(a)[0];
  montarLoja(a, 'normal');
  antigo.click();
  expect(a.innerHTML).toBe(b.innerHTML);
  botoes(a)[0].click();
  expect(rotulos(a)).toEqual(regioes);
  expect(rotulos(b)).toEqual(['Calcular frete', 'Condições de entrega']);
});
