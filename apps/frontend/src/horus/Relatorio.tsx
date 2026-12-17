import { useId, type MouseEvent } from 'react';
import type { Resultado } from './tipos';
import { agrupar, caminhos, primeiraDiferenca, resumir } from './relatorioMetricas';
import './relatorio.css';

const status = { sucesso: 'Sucesso', desistencia: 'Desistência', erro: 'Erro' };
const percentual = new Intl.NumberFormat('pt-BR', { style: 'percent', maximumFractionDigits: 1 });
const decimal = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });

function Metricas({ resumo }: { resumo: ReturnType<typeof resumir> }) {
  const { total, sucessos, desistencias, erros, base, taxa, mediaPassos } = resumo;
  return <>
    <div className="rel-taxa">
      <strong>{taxa === null ? 'Sem taxa de sucesso' : `${percentual.format(taxa)} de sucesso`}</strong>
      {base > 0 && <span>{sucessos} de {base} sem erro</span>}
    </div>
    <p>{total} {total === 1 ? 'sessão' : 'sessões'} · {desistencias} {desistencias === 1 ? 'desistência' : 'desistências'} · {erros} {erros === 1 ? 'erro' : 'erros'}</p>
    {mediaPassos !== null && <p>Passos por sucesso em média · {decimal.format(mediaPassos)}</p>}
  </>;
}

// O aplicativo usa o fragmento da URL para mudar de tela.
function abrirRegistro(evento: MouseEvent<HTMLAnchorElement>) {
  evento.preventDefault();
  const alvo = document.getElementById(evento.currentTarget.hash.slice(1));
  if (alvo instanceof HTMLDetailsElement) {
    alvo.open = true;
    alvo.querySelector('summary')?.focus();
  } else {
    alvo?.focus();
  }
  alvo?.scrollIntoView?.({ block: 'start' });
}

function Recorte({ resultados, campo, prefixo, posicao }: {
  posicao: number | null;
  resultados: Resultado[];
  campo: 'perfil' | 'regiao';
  prefixo: string;
}) {
  const titulo = campo === 'perfil' ? 'Por perfil' : 'Por região';
  return <section aria-label={titulo}>
    <h3>{titulo}</h3>
    {agrupar(resultados, campo).map(({ nome, indices, resumo }) =>
      <div className="rel-grupo" key={nome}>
        <h4>{nome}</h4>
        <Metricas resumo={resumo} />
        {caminhos(resultados, indices, posicao).map(([rotulo, sessoes]) =>
          <div className="rel-caminho" key={rotulo}>
            {rotulo && <p><strong>{sessoes.length}</strong> · {rotulo}</p>}
            <div className="rel-links">
              {sessoes.map(i => {
                const { participante, status: desfecho } = resultados[i];
                return <a key={i} href={`#${prefixo}-${i}`} onClick={abrirRegistro}
                  aria-label={`Ver passos e motivo de ${participante.id} · ${status[desfecho]}`}>
                  {participante.id} · {status[desfecho]}
                </a>;
              })}
            </div>
          </div>
        )}
      </div>
    )}
  </section>;
}

function Registro({ resultado, id, inicio }: { resultado: Resultado; id: string; inicio: string }) {
  const { participante, passos, motivo } = resultado;
  return <details id={id} className="rel-registro">
    <summary>
      <strong>{participante.id}</strong> · {participante.perfil} · {participante.regiao} · {status[resultado.status]} · {passos.length} {passos.length === 1 ? 'passo' : 'passos'}
    </summary>
    <p><strong>Motivo</strong> · {motivo.trim() || 'Sem motivo registrado.'}</p>
    {passos.length ? <ol aria-label={`Passos de ${participante.id}`}>
      {passos.map(({ acao, alvo, evidencia }, i) => <li key={i}>
        <strong>{acao}</strong> · {alvo}
        <p>{evidencia.trim() || 'Sem evidência registrada.'}</p>
      </li>)}
    </ol> : <p>Nenhum passo registrado.</p>}
    <a href={`#${inicio}`} onClick={abrirRegistro}>Voltar às percepções</a>
  </details>;
}

export function Relatorio({ resultados }: { resultados: Resultado[] }) {
  const prefixo = useId();
  if (!resultados.length) return <p role="status">Ainda não há sessões concluídas.</p>;

  const posicao = primeiraDiferenca(resultados);
  return <div className="rel-frete">
    <h3 id={prefixo} tabIndex={-1}>Percepções simuladas</h3>
    <p>Busca pelo valor do frete em <code>demo://loja</code>. Estes resultados descrevem apenas as sessões sintéticas desta execução. Não permitem conclusões sobre pessoas reais.</p>
    <div className="rel-geral">
      <Metricas resumo={resumir(resultados)} />
      <p>A taxa considera sucessos e desistências. Erros ficam fora do cálculo.</p>
    </div>
    {posicao !== null && <p><strong>Os caminhos variaram no passo {posicao + 1}.</strong> Os grupos abaixo mostram a primeira diferença de ação, alvo ou número de passos entre sessões sem erro.</p>}
    <p>Selecione um participante para conferir os passos observados e o motivo do resultado.</p>
    <div className="rel-recortes">
      <Recorte resultados={resultados} campo="perfil" prefixo={prefixo} posicao={posicao} />
      <Recorte resultados={resultados} campo="regiao" prefixo={prefixo} posicao={posicao} />
    </div>
    <h3>Registro das ações</h3>
    {resultados.map((resultado, i) =>
      <Registro key={resultado.participante.id} id={`${prefixo}-${i}`} inicio={prefixo} resultado={resultado} />
    )}
  </div>;
}
