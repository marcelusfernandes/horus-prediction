import { pedido } from './openrouter.mjs';

// Só exporta um par de visitas completas. O diário do servidor fica fora da pasta pública.
export function exportar(diario) {
  const passos = [];
  const inicios = ['Calcular frete', 'Ver opções'];
  let visita = 0;
  let caminho = [];
  for (const linha of diario.trim().split('\n')) {
    const { tipo, entrada, decisao } = JSON.parse(linha);
    if (tipo !== 'resposta') continue;
    const solicitacao = pedido(entrada);
    if (!solicitacao || visita >= 2 || JSON.stringify(caminho) !== JSON.stringify(entrada.anteriores)
        || (!caminho.length && entrada.tela.opcoes[0] !== inicios[visita])
        || entrada.perfil !== 'Você está fazendo uma compra para sua própria casa.'
        || entrada.tarefa !== 'Consulte o valor do frete para o Sudeste.') throw Error('Sequência incompatível.');
    const { acao, percepcao, expectativa, modelo, custo, provedor, instante } = decisao;
    if (modelo !== solicitacao.model || !Number.isFinite(custo) || custo < 0 ||
        ![percepcao, expectativa, provedor].every(s => typeof s === 'string' && s.trim() && s.length <= 700)
        || new Date(instante).toISOString() !== instante || ![...entrada.tela.opcoes, 'desistir'].includes(acao))
      throw Error('Decisão incompatível.');
    passos.push({ entrada, decisao: { acao, percepcao, expectativa, modelo, custo, provedor, instante } });
    if (acao === 'desistir' || entrada.tela.opcoes.includes('Sudeste')) {
      visita++;
      caminho = [];
    } else caminho.push(acao);
  }
  if (visita !== 2) throw Error('Registro incompleto.');
  return passos;
}
