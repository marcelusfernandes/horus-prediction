import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { flushSync } from 'react-dom';
import { exemplo, perfis, regioes } from './exemplo';
import { gerarParticipantes } from './geracao';
import { navegar } from './navegacao';
import { Relatorio } from './Relatorio';
import type { Estudo, Participante, Passo, Resultado } from './tipos';
import './horus.css';

const maxParticipantes = 60;
const lojaDemo = 'demo://loja';

type Sessao = {
  participante: Participante;
  raiz: HTMLDivElement;
  passos: Passo[];
  resultado?: Resultado;
};

function Loja({ raiz, visivel }: { raiz: HTMLElement; visivel: boolean }) {
  const host = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    host.current?.append(raiz);
    return () => raiz.remove();
  }, [raiz]);
  return <div ref={host} hidden={!visivel} />;
}

function Opcoes({ titulo, opcoes, selecionadas, onChange }: {
  titulo: string;
  opcoes: string[];
  selecionadas: string[];
  onChange: (valores: string[]) => void;
}) {
  return <fieldset className="horus-opcoes">
    <legend>{titulo}</legend>
    <div>{opcoes.map(opcao => <label key={opcao}>
      <input type="checkbox" checked={selecionadas.includes(opcao)} onChange={event => {
        const marcadas = new Set(selecionadas);
        if (event.target.checked) marcadas.add(opcao);
        else marcadas.delete(opcao);
        onChange(opcoes.filter(valor => marcadas.has(valor)));
      }} />
      {opcao}
    </label>)}</div>
  </fieldset>;
}

const statusTexto = {
  sucesso: 'Sucesso',
  desistencia: 'Desistência',
  erro: 'Erro',
} satisfies Record<Resultado['status'], string>;

export function EstudoFrete() {
  const [estudo, setEstudo] = useState<Estudo>(exemplo);
  const [sessaoId, setSessaoId] = useState<string>();
  const [sessoes, setSessoes] = useState<Sessao[]>([]);
  const [estado, setEstado] = useState<'aguardando' | 'executando' | 'concluido' | 'interrompido'>('aguardando');
  const [mostrarRelatorio, setMostrarRelatorio] = useState(false);
  const [erro, setErro] = useState('');
  const controle = useRef<AbortController | null>(null);
  const acompanhamento = useRef<HTMLHeadingElement>(null);
  const relatorio = useRef<HTMLHeadingElement>(null);
  const executando = estado === 'executando';
  const resultados = sessoes.flatMap(sessao => sessao.resultado ? [sessao.resultado] : []);
  const selecionada = sessoes.find(sessao => sessao.participante.id === sessaoId);

  useEffect(() => () => controle.current?.abort(), []);
  useEffect(() => {
    if (estado === 'executando') acompanhamento.current?.focus();
  }, [estado]);
  useEffect(() => {
    if (mostrarRelatorio) relatorio.current?.focus();
  }, [mostrarRelatorio]);

  async function iniciar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (controle.current) return;
    setErro('');
    const configuracao = { ...estudo, url: estudo.url.trim(), tarefa: estudo.tarefa.trim() };
    if (configuracao.url !== lojaDemo) {
      setErro('Use demo://loja. A prévia estática executa apenas a loja incluída.');
      return;
    }
    if (!configuracao.perfis.length || !configuracao.regioes.length || !configuracao.tarefa
        || !Number.isInteger(configuracao.quantidade)
        || configuracao.quantidade < 1 || configuracao.quantidade > maxParticipantes) {
      setErro(`Selecione perfis e regiões, informe a tarefa e escolha entre 1 e ${maxParticipantes} participantes.`);
      return;
    }

    let novasSessoes: Sessao[];
    try {
      const participantes = gerarParticipantes(configuracao);
      if (participantes.length !== configuracao.quantidade
          || new Set(participantes.map(p => p.id)).size !== participantes.length) {
        throw new Error('A geração retornou uma quantidade incorreta ou identificadores duplicados.');
      }
      novasSessoes = participantes.map(participante => ({
        participante, raiz: document.createElement('div'), passos: [],
      }));
    } catch (falha) {
      setErro(falha instanceof Error ? falha.message : 'Não foi possível gerar os participantes.');
      return;
    }

    const execucao = new AbortController();
    controle.current = execucao;
    flushSync(() => {
      setSessoes(novasSessoes);
      setSessaoId(novasSessoes[0]?.participante.id);
      setMostrarRelatorio(false);
      setEstado('executando');
    });
    for (const sessao of novasSessoes) {
      if (execucao.signal.aborted) break;
      const { participante, raiz } = sessao;
      flushSync(() => setSessaoId(participante.id));
      const passos: Passo[] = [];
      const atualizar = (mudanca: Partial<Sessao>) => {
        setSessoes(atuais => atuais.map(item =>
          item.participante.id === participante.id ? { ...item, ...mudanca } : item));
      };
      try {
        const resultado = await navegar(raiz, participante, configuracao, passo => {
          if (execucao.signal.aborted) return;
          passos.push(passo);
          atualizar({ passos: [...passos] });
        }, execucao.signal);
        if (!execucao.signal.aborted) atualizar({ resultado, passos: resultado.passos });
      } catch (falha) {
        if (!execucao.signal.aborted) atualizar({ resultado: {
          participante,
          passos,
          status: 'erro',
          motivo: falha instanceof Error ? falha.message : 'A navegação da sessão falhou.',
        } });
      }
    }
    controle.current = null;
    setEstado(execucao.signal.aborted ? 'interrompido' : 'concluido');
  }

  return <section className="horus" aria-labelledby="page-title">
    <header className="horus-cabecalho">
      <h1 id="page-title" tabIndex={-1}>Estudo de frete</h1>
      <p>Acompanhe como participantes sintéticos procuram o frete na loja de demonstração.</p>
    </header>

    <div className="horus-grade">
      <section className="horus-painel" aria-labelledby="configuracao-horus">
        <h2 id="configuracao-horus">Configurar estudo</h2>
        <form onSubmit={iniciar} noValidate>
          <fieldset className="horus-formulario" disabled={executando}>
            <Opcoes titulo="Perfis" opcoes={perfis} selecionadas={estudo.perfis}
              onChange={valores => setEstudo(atual => ({ ...atual, perfis: valores }))} />
            <div className="horus-campo">
              <label htmlFor="horus-quantidade">Quantidade de participantes</label>
              <input id="horus-quantidade" type="number" min={1} max={maxParticipantes} step={1} required
                value={Number.isNaN(estudo.quantidade) ? '' : estudo.quantidade}
                onChange={event => setEstudo(atual => ({ ...atual, quantidade: event.target.valueAsNumber }))} />
            </div>
            <Opcoes titulo="Regiões" opcoes={regioes} selecionadas={estudo.regioes}
              onChange={valores => setEstudo(atual => ({ ...atual, regioes: valores }))} />
            <div className="horus-campo">
              <label htmlFor="horus-url">URL do estudo</label>
              <input id="horus-url" value={estudo.url} spellCheck={false} inputMode="url"
                aria-describedby="horus-url-limite" required
                onChange={event => setEstudo(atual => ({ ...atual, url: event.target.value }))} />
              <small id="horus-url-limite">Esta prévia aceita apenas <code>demo://loja</code>.</small>
            </div>
            <div className="horus-campo">
              <label htmlFor="horus-tarefa">Tarefa</label>
              <textarea id="horus-tarefa" value={estudo.tarefa} rows={3} required aria-describedby="horus-tarefa-limite"
                onChange={event => setEstudo(atual => ({ ...atual, tarefa: event.target.value }))} />
              <small id="horus-tarefa-limite">A loja permite consultar frete por região, sem concluir uma compra.</small>
            </div>
            <button className="horus-primario" type="submit">Iniciar estudo</button>
          </fieldset>
        </form>
        {erro && <p className="horus-erro" role="alert">{erro}</p>}
      </section>

      <section className="horus-painel" aria-labelledby="acompanhamento-horus">
        <h2 id="acompanhamento-horus" ref={acompanhamento} tabIndex={-1}>Acompanhar estudo</h2>
        {estado === 'aguardando' ? <p className="horus-vazio">Inicie o estudo para ver as sessões, os passos e seus resultados.</p> : <>
          <div className="horus-progresso">
            <p role="status">
              {estado === 'interrompido' ? 'Estudo interrompido. ' : ''}
              {resultados.length} de {sessoes.length} sessões concluídas
            </p>
            <progress aria-label="Sessões concluídas" value={resultados.length} max={sessoes.length} />
          </div>
          <div className="horus-acoes">
            {executando && <button type="button" onClick={() => controle.current?.abort()}>Interromper estudo</button>}
            {!executando && resultados.length > 0 && <button className="horus-primario" type="button"
              onClick={() => mostrarRelatorio ? relatorio.current?.focus() : setMostrarRelatorio(true)}>
              Abrir relatório
            </button>}
          </div>
          {executando && <small id="horus-selecao-sessoes">
            A seleção manual fica disponível quando o estudo terminar ou for interrompido.
          </small>}
          <ul className="horus-sessoes" aria-label="Participantes"
            aria-describedby={executando ? 'horus-selecao-sessoes' : undefined}>
            {sessoes.map(({ participante, resultado }, indice) => <li key={participante.id}>
              <button type="button" disabled={executando} aria-pressed={sessaoId === participante.id}
                onClick={() => setSessaoId(participante.id)}>
                <strong>{indice + 1}. {participante.perfil}</strong>
                <span>{participante.regiao}</span>
                <span className="horus-situacao">{resultado ? statusTexto[resultado.status]
                  : estado === 'interrompido' ? 'Interrompida'
                  : executando && sessaoId === participante.id ? 'Em andamento' : 'Pendente'}</span>
              </button>
            </li>)}
          </ul>
          <section className="horus-sessao" aria-label="Sessão selecionada" hidden={!selecionada}>
            {selecionada && <h3>Loja · {selecionada.participante.perfil} · {selecionada.participante.regiao}</h3>}
            {sessoes.map(sessao => <Loja key={sessao.participante.id} raiz={sessao.raiz}
              visivel={sessao === selecionada} />)}
            {selecionada?.resultado && <p>{selecionada.resultado.motivo}</p>}
            {selecionada && selecionada.passos.length > 0 && <details key={selecionada.participante.id}>
              <summary>Passos de {selecionada.participante.id} ({selecionada.passos.length})</summary>
              <ol>{selecionada.passos.map((passo, indice) => <li key={indice}>
                <strong>{passo.acao}</strong> · {passo.alvo}<br />{passo.evidencia}
              </li>)}</ol>
            </details>}
          </section>
        </>}
      </section>
    </div>

    {mostrarRelatorio && <section className="horus-painel horus-relatorio" aria-labelledby="relatorio-horus">
      <h2 id="relatorio-horus" ref={relatorio} tabIndex={-1}>Resultados do estudo</h2>
      <Relatorio resultados={resultados} />
    </section>}
    <p className="horus-limites">As sessões do estudo ficam nesta página. Os resultados descrevem a simulação com a loja incluída.</p>
  </section>;
}
