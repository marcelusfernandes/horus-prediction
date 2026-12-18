// Preços fictícios do catálogo local. Só a loja conhece a tabela de entrega.
const tarifas = new Map([
  ['Norte', 24.9], ['Nordeste', 18.9], ['Centro-Oeste', 15.9],
  ['Sudeste', 9.9], ['Sul', 12.9],
]);
const reais = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

export function montarLoja(raiz: HTMLElement) {
  const doc = raiz.ownerDocument;
  const vitrine = doc.createElement('article');
  vitrine.setAttribute('aria-label', 'Loja de demonstração');
  vitrine.style.cssText = 'background:white;border:1px solid #dedce5;border-radius:10px;padding:16px;display:grid;gap:12px';
  const produto = doc.createElement('strong');
  produto.textContent = 'Caderno de viagem · A5';
  const aviso = doc.createElement('small');
  aviso.textContent = 'Loja de demonstração · Valores fictícios';
  const painel = doc.createElement('div');
  painel.style.cssText = 'display:grid;gap:12px';
  vitrine.append(aviso, produto, painel);
  const controles = new WeakSet<HTMLButtonElement>();

  function mostrar(texto: string, opcoes: [string, () => void][]) {
    const mensagem = doc.createElement(opcoes.length ? 'p' : 'output');
    mensagem.textContent = texto;
    painel.replaceChildren(mensagem);
    if (!opcoes.length) {
      mensagem.style.cssText = 'color:#156344;font-weight:700;font-size:1.1em';
      return;
    }
    const acoes = doc.createElement('div');
    acoes.className = 'horus-acoes';
    for (const [rotulo, acao] of opcoes) {
      const botao = doc.createElement('button');
      botao.type = 'button';
      botao.textContent = rotulo;
      if (!acoes.childElementCount) botao.className = 'horus-primario';
      botao.addEventListener('click', acao);
      controles.add(botao);
      acoes.append(botao);
    }
    painel.append(acoes);
  }

  function calcular() {
    mostrar('Escolha a região de entrega para consultar o frete.',
      Array.from(tarifas, ([regiao, valor]) => [regiao, () => {
        mostrar('Frete para ' + regiao + ' — ' + reais.format(valor), []);
      }]));
  }

  function condicoes() {
    mostrar('Entrega padrão. O frete varia por região e pode ser consultado sem cadastro ou compra.',
      [['Calcular frete', calcular]]);
  }

  mostrar('Consulte os custos de entrega.', [
    ['Calcular frete', calcular], ['Condições de entrega', condicoes],
  ]);
  raiz.replaceChildren(vitrine);
  return { vitrine, controles };
}
