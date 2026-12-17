import { useEffect, useRef, useState } from 'react';
import { perfil, regiao, tarefa } from './cenario';
import { executarVariante, limiteTurnos, type Decidir } from './execucao';
import { montarLoja } from './loja';
import { Relatorio } from './Relatorio';
import { requisitosModelo } from './requisitos';
import type { Passo, Resultado } from './tipos';
import './experimento.css';

const variantes = ['normal', 'ambigua'] as const;
const rotulo = { normal: 'Normal', ambigua: 'Ambígua' };
type Variante = Resultado['variante'];
const decidir: Decidir = async (entrada, sinal, progresso) => {
  const modelo = await import('./modelo');
  sinal.throwIfAborted();
  return modelo.decidir(entrada, sinal, progresso);
};

export function Experimento() {
  const [consentimento, setConsentimento] = useState(false);
  const [ativa, setAtiva] = useState<Variante>();
  const [resultados, setResultados] = useState<Resultado[]>([]);
  const [andamento, setAndamento] = useState('');
  const [ultimos, setUltimos] = useState<Partial<Record<Variante, Passo>>>({});
  const controle = useRef<AbortController | null>(null);
  const lojas = useRef<Partial<Record<Variante, HTMLDivElement | null>>>({});
  const progresso = useRef<HTMLHeadingElement>(null);

  useEffect(() => () => controle.current?.abort(), []);

  async function iniciar() {
    if (!consentimento || controle.current) return;
    const execucao = new AbortController();
    controle.current = execucao;
    setResultados([]);
    setUltimos({});
    for (const raiz of Object.values(lojas.current)) raiz?.replaceChildren();
    progresso.current?.focus();
    try {
      for (const variante of variantes) {
        if (execucao.signal.aborted) break;
        const raiz = lojas.current[variante];
        if (!raiz) continue;
        setAtiva(variante);
        setAndamento(`Preparando a loja ${rotulo[variante].toLowerCase()}.`);
        let resultado: Resultado;
        let turno = 1;
        try {
          montarLoja(raiz, variante);
          resultado = await executarVariante({
            raiz, variante, perfil, tarefa, regiao, decidir, sinal: execucao.signal,
            progresso: texto => {
              if (!execucao.signal.aborted) setAndamento(`${texto} · Turno ${turno} de ${limiteTurnos}`);
            },
            aoPasso: passo => {
              turno += 1;
              setUltimos(anteriores => ({ ...anteriores, [variante]: passo }));
            },
          });
        } catch (erro) {
          resultado = { variante, passos: [], status: 'erro',
            motivo: erro instanceof Error ? erro.message : 'Não foi possível montar a loja.' };
        }
        setResultados(anteriores => [...anteriores, resultado]);
      }
    } finally {
      controle.current = null;
      setAtiva(undefined);
      setAndamento(execucao.signal.aborted ? 'Execução interrompida.' : 'Execução concluída. Consulte os resultados por variante.');
    }
  }

  return <main className="llm">
    <header className="llm-cabecalho">
      <nav aria-label="Modos de estudo"><a href="./controle.html">Abrir estudo com controle por regras</a></nav>
      <h1>Percepção de frete com LLM</h1>
      <p>Observe como o mesmo perfil consulta o frete em duas lojas com rótulos diferentes.</p>
    </header>

    <section className="llm-painel" aria-labelledby="llm-modelo">
      <h2 id="llm-modelo">Antes de iniciar</h2>
      <p><strong>Perfil.</strong> {perfil}</p>
      <p><strong>Tarefa.</strong> {tarefa}</p>
      <p>{requisitosModelo}</p>
      <p>O modelo recebe somente o texto visível, as opções disponíveis e o histórico da própria sessão.
        Cada variante tem até {limiteTurnos} turnos.</p>
      <label className="llm-consentimento">
        <input type="checkbox" checked={consentimento} disabled={!!ativa}
          onChange={event => setConsentimento(event.target.checked)} />
        Autorizo o download dos arquivos necessários para rodar o modelo localmente.
      </label>
      <div className="llm-acoes">
        <button type="button" disabled={!consentimento || !!ativa} onClick={() => void iniciar()}>Executar as duas variantes</button>
        {ativa && <button type="button" onClick={() => controle.current?.abort()}>Interromper execução</button>}
      </div>
    </section>

    <section aria-labelledby="llm-andamento">
      <h2 id="llm-andamento" ref={progresso} tabIndex={-1}>Acompanhar as lojas</h2>
      {andamento && <p className="llm-progresso" role="status">{ativa ? `${rotulo[ativa]} · ` : ''}{andamento}</p>}
      <div className="llm-grade">
        {variantes.map(variante => {
          const resultado = resultados.find(item => item.variante === variante);
          const passo = ultimos[variante];
          return <section key={variante} className="llm-painel" aria-label={`Loja ${rotulo[variante].toLowerCase()}`}>
            <h3>{rotulo[variante]}</h3>
            <div className="llm-loja" ref={raiz => { lojas.current[variante] = raiz; }}
              onClickCapture={evento => {
                if (evento.nativeEvent.isTrusted) {
                  evento.preventDefault();
                  evento.stopPropagation();
                }
              }} />
            {passo && <p>{passo.antes.opcoes.find(opcao => opcao.id === passo.decisao.acao)?.texto ?? passo.decisao.acao}
              {' · '}{passo.depois}</p>}
            {resultado && <p><strong>{{ sucesso: 'Sucesso', desistencia: 'Desistência', erro: 'Erro' }[resultado.status]}.</strong> {resultado.motivo}</p>}
          </section>;
        })}
      </div>
    </section>
    {resultados.length > 0 && <Relatorio resultados={resultados} />}
  </main>;
}
