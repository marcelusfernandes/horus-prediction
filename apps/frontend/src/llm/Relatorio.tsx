import { useId } from 'react';
import type { Decisao, Opcao, Passo, Resultado, Tela } from './tipos';
import './relatorio.css';

const variantes = ['normal', 'ambigua'] as const;
const titulo = { normal: 'Variante normal', ambigua: 'Variante ambígua' };
const situacao = { sucesso: 'Sucesso', desistencia: 'Desistência', erro: 'Erro de execução' };

function rotulo(acao: Decisao['acao'], opcoes: Opcao[]) {
  if (acao === 'desistir') return 'Desistir';
  if (!acao.trim()) return 'Ação não registrada.';
  const candidatas = opcoes.filter(opcao => opcao.id === acao);
  if (candidatas.length !== 1) return 'Ação sem correspondência única nas opções observadas.';
  return candidatas[0].texto.trim() || 'Opção sem rótulo registrado.';
}

function Observacao({ tela }: { tela: Tela }) {
  return <dl>
    <dt>Observação textual antes da decisão</dt>
    <dd>{tela.texto.trim() || 'Sem texto registrado.'}</dd>
    <dt>Opções observadas</dt>
    <dd>{tela.opcoes.length
      ? <ul>{tela.opcoes.map((opcao, i) =>
        <li key={i}>{opcao.texto.trim() || 'Sem rótulo registrado.'}</li>
      )}</ul>
      : 'Nenhuma opção registrada.'}</dd>
  </dl>;
}

function Registro({ passo, numero }: { passo: Passo; numero: number }) {
  const { antes, decisao, depois } = passo;
  const acao = rotulo(decisao.acao, antes.opcoes);
  return <details className="llm-decisao" open>
    <summary>Decisão {numero} · {acao}</summary>
    <Observacao tela={antes} />
    <dl className="llm-hipotese">
      <dt>Percepção simulada</dt>
      <dd>{decisao.percepcao.trim() || 'Percepção não registrada.'}</dd>
      <dt>Dúvida ou expectativa</dt>
      <dd>{decisao.expectativa.trim() || 'Dúvida ou expectativa não registrada.'}</dd>
    </dl>
    <dl>
      <dt>Ação escolhida</dt>
      <dd>{acao}</dd>
      <dt>Consequência observada</dt>
      <dd>{depois.trim() || 'Sem evidência após a decisão.'}</dd>
    </dl>
    <dl className="llm-origem">
      <dt>Modelo</dt>
      <dd>{decisao.modelo.trim() || 'Não informado'}</dd>
      <dt>{decisao.instante ? 'Via' : 'Revisão'}</dt>
      <dd>{decisao.revisao.trim() || 'Não informada'}</dd>
      {decisao.instante && <><dt>Horário UTC</dt><dd>{decisao.instante.slice(0,19).replace('T',' ')}</dd></>}
      {decisao.custo !== undefined && <><dt>Custo</dt><dd>US$ {decisao.custo.toFixed(6).replace('.',',')}</dd></>}
    </dl>
  </details>;
}

function Sessao({ resultado }: { resultado: Resultado }) {
  const { status, motivo, passos } = resultado;
  const semEvidencia = !passos.at(-1)?.depois.trim();
  return <div className="llm-sessao">
    <p className="llm-desfecho" data-status={status}>
      <strong>{status === 'sucesso' && semEvidencia
        ? 'Sucesso informado sem evidência final'
        : situacao[status]}</strong>
      {' · '}{passos.length} {passos.length === 1 ? 'decisão registrada' : 'decisões registradas'}
    </p>
    <p>{motivo.trim() || 'Motivo não registrado.'}</p>
    {passos.length === 0 && <p>Sem evidência de decisão nesta sessão.</p>}
    {passos.map((passo, i) => <Registro key={i} passo={passo} numero={i + 1} />)}
  </div>;
}

export function Relatorio({ resultados }: { resultados: Resultado[] }) {
  const id = useId();
  return <section className="llm-relatorio" aria-labelledby={id}>
    <h2 id={id}>Relatório por variante</h2>
    <p>O modelo recebe apenas texto. As percepções e expectativas são hipóteses simuladas.
      Estes registros não demonstram o efeito dos rótulos nem representam pessoas reais.</p>
    <div className="llm-grade">
      {variantes.map(variante => {
        const sessoes = resultados.filter(r => r.variante === variante);
        const cabecalho = `${id}-${variante}`;
        return <section key={variante} className="llm-painel" aria-labelledby={cabecalho}>
          <h3 id={cabecalho}>{titulo[variante]}</h3>
          {sessoes.length === 0 && <p>Sem resultado registrado para esta variante.</p>}
          {sessoes.map((resultado, i) => <Sessao key={i} resultado={resultado} />)}
        </section>;
      })}
    </div>
  </section>;
}
