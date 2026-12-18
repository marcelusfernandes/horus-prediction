import { montarLoja as montarVitrine } from '../horus/loja';

const rotulosGenericos = new Map([
  ['Calcular frete', 'Ver opções'],
  ['Condições de entrega', 'Ver detalhes'],
]);

export function montarLoja(raiz: HTMLElement, variante: 'normal' | 'ambigua'): void {
  const { vitrine } = montarVitrine(raiz);

  function apresentarAcoes() {
    const acoes = vitrine.querySelector<HTMLElement>('.horus-acoes');
    if (!acoes) return;

    // A mesma grade nas duas lojas evita deslocar botões conforme o tamanho do texto.
    acoes.style.cssText = 'display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,14rem),1fr));gap:8px';
    for (const botao of acoes.querySelectorAll('button')) {
      if (botao.className === 'horus-primario') botao.removeAttribute('class');
      if (variante === 'ambigua') {
        const rotulo = rotulosGenericos.get(botao.textContent);
        if (rotulo) botao.textContent = rotulo;
      }
    }
  }

  apresentarAcoes();
  // O botão já trocou o painel quando o clique chega à vitrine. O executor
  // pode ler os novos rótulos imediatamente após o retorno de click().
  vitrine.addEventListener('click', apresentarAcoes);
}
