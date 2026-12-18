import type { Decidir } from './execucao';
import type { Entrada } from './tipos';

type Escolha = {
  modelo: string; acao: string; percepcao: string; expectativa: string;
  custo: number; provedor: string; instante: string;
};
type Registro = {entrada: ReturnType<typeof preparar>; decisao: Escolha};
const preparar = (e: Entrada) => ({
  perfil: e.perfil, tarefa: e.tarefa,
  tela: { texto: e.tela.texto, opcoes: e.tela.opcoes.map(o => o.texto) },
  anteriores: e.historico.map(p => p.antes.opcoes.find(o => o.id === p.decisao.acao)?.texto),
});

export const modo = document.querySelector<HTMLMetaElement>('meta[name="horus"]')?.content;
export const gravado = modo === 'registro';
export const remoto = gravado || modo === 'openrouter';

export const escolher: Decidir = async (entrada, sinal, progresso) => {
  const dados = preparar(entrada);
  let resposta: Escolha;
  if (gravado) {
    progresso('Reproduzindo decisão registrada do Gemini 4 Carbon');
    const r = await fetch('./registro.json', { signal: sinal });
    const registros: Registro[] = await r.json();
    const achado = registros.find(x => JSON.stringify(x.entrada) === JSON.stringify(dados));
    if (!achado) throw Error('Não há decisão registrada para esta tela.');
    await new Promise(resolve => setTimeout(resolve, 1200));
    resposta = achado.decisao;
  } else {
    progresso('Gemini 4 Carbon está interpretando a tela via OpenRouter');
    const r = await fetch('/api/decidir', {
      method: 'POST', signal: sinal, body: JSON.stringify(dados),
      headers: { 'Content-Type':'application/json', 'X-Horus':'estudo' },
    });
    const resultado = await r.json();
    if (!r.ok) throw Error(resultado.erro || 'Falha ao acessar o OpenRouter.');
    resposta = resultado;
  }
  const acao = resposta.acao === 'desistir' ? 'desistir' :
    entrada.tela.opcoes.find(o => o.texto === resposta.acao)?.id;
  if (!acao || resposta.modelo !== 'google/gemini-4-carbon') throw Error('Resposta incompatível com o estudo.');
  return {
    acao, modelo:resposta.modelo, percepcao:resposta.percepcao, expectativa:resposta.expectativa,
    revisao:'OpenRouter · '+resposta.provedor, custo:resposta.custo, instante:resposta.instante,
  };
};
