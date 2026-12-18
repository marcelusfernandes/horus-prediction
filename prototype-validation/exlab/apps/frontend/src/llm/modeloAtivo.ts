// Teste manual optativo em página local de testes com DOM, após autorizar o download.
// Não é importado pelo aplicativo. Executa a loja, o modelo e o executor de produção.
import { perfil, regiao, tarefa } from './cenario';
import { montarLoja } from './loja';
import { executarVariante } from './execucao';
import { decidir, modelo, revisao } from './modelo';
import type { Resultado } from './tipos';

export async function testarModelo(container: HTMLElement, sinal: AbortSignal) {
  const resultados: Resultado[] = [];
  for (const variante of ['normal', 'ambigua'] as const) {
    sinal.throwIfAborted();
    const raiz = container.appendChild(document.createElement('section'));
    montarLoja(raiz, variante);
    const eventos: string[] = [];
    raiz.addEventListener('click', e => eventos.push('clique ' + (e.target as HTMLElement).textContent), true);
    const resultado = await executarVariante({
      raiz, variante, perfil, regiao, tarefa, decidir, sinal,
      progresso(texto) {
        if (texto.startsWith('Inferência local')) eventos.push('inferência');
      },
      aoPasso() {},
    });
    const previstos = resultado.passos.flatMap(({ antes, decisao }) => {
      if (decisao.modelo !== modelo || decisao.revisao !== revisao || !decisao.percepcao || !decisao.expectativa) {
        throw new Error('Decisão incompleta.');
      }
      if (decisao.acao === 'desistir') return ['inferência'];
      const acao = antes.opcoes.find(o => o.id === decisao.acao);
      if (!acao) throw new Error('Ação indisponível.');
      return ['inferência', 'clique ' + acao.texto];
    });
    if (resultado.status === 'erro') throw new Error(resultado.motivo);
    if (!previstos.length || JSON.stringify(eventos) !== JSON.stringify(previstos)) {
      throw new Error('A sequência de chamadas e cliques divergiu do registro.');
    }
    resultados.push(resultado);
  }
  return resultados;
}
