import React, { useState } from 'react';
import { AgentFindings } from 'aui/agent-findings.tsx';
import { AgentTrail } from 'aui/agent-trail.tsx';
import { AgentTiming } from 'aui/agent-timing.tsx';
import { SegmentedControl } from 'aui/segmented-control.tsx';
import {
  Download,
  ChevronDown,
  ChevronRight,
  Square,
  Check,
  MessageCircleQuestion,
  Activity,
} from 'lucide-react';
import { Caminhos, Revisoes } from './pesquisa.jsx';
import { Avatar, moeda } from './main.jsx';

const nome = (p) => p.nome || 'Persona ' + p.id;
const rotulo = (t) =>
  t.rotulo ||
  {
    AJUDA: 'Pedir ajuda',
    FIM: 'Concluir',
    SAIR: 'Desistir',
    DESCER: 'Rolar para baixo',
    SUBIR: 'Rolar para cima',
    PARAR: 'Parar',
  }[t.acao] ||
  t.acao;
const decimal = (x) =>
  typeof x === 'number' ? x.toLocaleString('pt-BR', { maximumFractionDigits: 5 }) : '—';
const fim = (p, exlab, ativo) =>
  p.sucesso
    ? exlab
      ? 'Sucesso'
      : 'Trecho confirmado'
    : p.ajuda
      ? 'Pediu ajuda'
      : p.falha
        ? 'Interrompida'
        : p.fim
          ? 'Sem confirmação'
          : ativo
            ? p.nome
              ? 'Em curso'
              : 'Na fila'
            : p.turnos.length
              ? 'Parcial'
              : 'Sem decisões';
const evento = {
  rotulo_confuso: 'Rótulo confuso',
  controle_oculto: 'Controle oculto',
  sobrecarga: 'Sobrecarga',
  erro_visivel: 'Erro visível',
  progresso_visivel: 'Progresso visível',
  orientacao_clara: 'Orientação clara',
  neutro: 'Neutro',
};
const titulos = {
  abertura: 'Abertura',
  conscienciosidade: 'Conscienciosidade',
  extroversao: 'Extroversão',
  amabilidade: 'Amabilidade',
  neuroticismo: 'Neuroticismo',
  calor_afetivo: 'Calor afetivo',
  confianca: 'Confiança',
  respeito: 'Respeito',
  irritacao: 'Irritação',
  vigilancia: 'Vigilância',
  digitalizacao: 'Digitalização',
};
function baixar(doc, tipo) {
  const texto = [
    doc.resumo,
    doc.inicio?.navegador,
    ...doc.participantes.flatMap((p) => [
      nome(p),
      p.perfil,
      p.regiao,
      p.tomDeVoz,
      ...p.turnos.flatMap((t) => [
        'Decisão ' + t.numero + ' · ' + rotulo(t),
        t.pensa || t.percepcao,
        t.faz.descricao || t.faz.estado,
        t.fala,
        ...t.efeitos.map((v) => v.texto || v.titulo),
      ]),
      p.fim?.motivo,
    ]),
    'Registro completo',
    JSON.stringify(doc, null, 2),
  ]
    .filter(Boolean)
    .join('\n\n');
  const a = document.createElement('a');
  a.download = 'horus-' + (doc.inicio?.execucao || 'estudo') + '.' + tipo;
  a.href = URL.createObjectURL(
    new Blob([tipo === 'txt' ? texto : JSON.stringify(doc, null, 2)], {
      type: tipo === 'txt' ? 'text/plain;charset=utf-8' : 'application/json',
    }),
  );
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
}
function Parametros({ t }) {
  const phb = t.phb;
  if (!phb) return null;
  const grupos = { identidade: 'Identidade', ocean: 'OCEAN', rel: 'Estado afetivo', base: 'Base OCEAN' };
  const dados = Object.entries(phb.variacao || {}).flatMap(([g, campos]) =>
    Object.entries(campos).map(([k, d]) => [
      grupos[g],
      titulos[k] || k,
      phb.antes[g][k],
      phb.snapshot[g][k],
      d,
    ]),
  );
  return (
    <details className="info">
      <summary>
        Parâmetros PHB · {dados.filter((d) => d[4]).length + Object.keys(phb.mudancasEstado || {}).length}{' '}
        alterações
        <ChevronDown />
      </summary>
      <div className="table">
        <table>
          <thead>
            <tr>
              <th>Parâmetro</th>
              <th>Antes</th>
              <th>Depois</th>
              <th>Δ</th>
            </tr>
          </thead>
          <tbody>
            {dados.map(([g, n, a, b, d]) => (
              <tr key={g + n}>
                <td>
                  <small>{g}</small>
                  {n}
                </td>
                <td>{decimal(a)}</td>
                <td>{decimal(b)}</td>
                <td>{d ? (d > 0 ? '+' : '') + decimal(d) : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {Object.entries(phb.mudancasEstado || {}).map(([k, v]) => (
        <p key={k}>
          {k.replaceAll('_', ' ')} · {String(v.antes)} → {String(v.depois)}
        </p>
      ))}
      <p className="hint">
        Valores simulados. Os pesos de usabilidade ainda não foram calibrados com pessoas reais.
      </p>
    </details>
  );
}
function Pessoa({ p, ativo, exlab, fotos, inicial, anotar }) {
  const [numero, selecionar] = useState(inicial);
  const t = p.turnos.find((t) => t.numero === numero) || p.turnos.at(-1);
  const foto = t && fotos[p.id + '-' + t.numero];
  return (
    <div className="detail">
      <div className="identity">
        <Avatar n={p.id} />
        <div>
          <h2>{nome(p)}</h2>
          <span>
            {p.regiao} · {p.digitalizacao || 'Sem nível'}{' '}
            {p.digitalBase != null && ' · ' + p.digitalBase + '/10'}
          </span>
        </div>
        <b>{fim(p, exlab, ativo)}</b>
      </div>
      <details className="info">
        <summary>
          Perfil e personalidade
          <ChevronDown />
        </summary>
        <p>{p.perfil}</p>
        <p>{p.tomDeVoz}</p>
        {p.oceanInicial &&
          Object.entries(p.oceanInicial).map(([k, v]) => (
            <div className="trait" key={k}>
              <span>{titulos[k] || k}</span>
              <meter min={0} max={10} value={v} />
              {decimal(v)}
            </div>
          ))}
        <p>{p.fim?.motivo}</p>
        {p.fim?.metricas && (
          <p>
            {p.fim.metricas.cliques} cliques registrados · {p.fim.metricas.eventos} eventos ·{' '}
            {decimal(p.fim.ms / 1000)} s
          </p>
        )}
      </details>
      <AgentTrail
        title="Percurso"
        steps={p.turnos.map((d) => ({
          id: String(d.numero),
          title: rotulo(d),
          state: 'done',
          duration: d.latenciaMs,
          substeps: [{ title: d.faz.descricao || d.faz.estado }],
        }))}
        labels={{
          empty: ativo ? 'Aguardando decisões' : 'Sem decisões',
          done: 'Registrada',
          pending: 'Na fila',
          earlier: 'anteriores',
          more: 'mais',
          fewer: 'Ver menos',
        }}
        expanded={t ? [String(t.numero)] : []}
        onExpandedChange={(ids) => selecionar(+ids.find((x) => x !== String(t?.numero)) || null)}
      />
      {foto && (
        <details className="info" open={ativo}>
          <summary>
            Tela da decisão {t.numero}
            <ChevronDown />
          </summary>
          <img src={foto} alt={`Tela vista por ${nome(p)} na decisão ${t.numero}`} />
        </details>
      )}
      {t && (
        <div className="decision">
          <div className="flex">
            <h3>Decisão {t.numero}</h3>
            {!ativo && !p.fim && <small>Participação parcial. Achados indisponíveis.</small>}
            {anotar && (
              <button className="link" onClick={() => anotar({ pessoa: p.id, turno: t.numero })}>
                + Achado
              </button>
            )}
            <select aria-label="Ver decisão" value={t.numero} onChange={(e) => selecionar(+e.target.value)}>
              {p.turnos.map((d) => (
                <option key={d.numero} value={d.numero}>
                  {d.numero} · {rotulo(d)}
                </option>
              ))}
            </select>
          </div>
          <dl>
            {[
              ['Pensa', t.pensa || t.percepcao],
              ['Faz', t.faz?.descricao || t.faz.estado],
              ['Fala', t.fala && '“' + t.fala + '”'],
              [
                'Efeito',
                t.efeitos
                  .filter((e) => e.efeito)
                  .map((e) => e.texto)
                  .join(' ') || (t.faz.estado === 'executada' ? 'Sem efeito verificado' : null),
              ],
            ].map(
              ([k, v]) =>
                v && (
                  <div key={k}>
                    <dt>{k}</dt>
                    <dd>{v}</dd>
                  </div>
                ),
            )}
          </dl>
          {t.leitura && (
            <div className="signal">
              <b>{evento[t.leitura.evento] || t.leitura.evento?.replaceAll('_', ' ')}</b>
              <span>
                Clareza ·{' '}
                {{ baixo: 'baixa', medio: 'média', alto: 'alta' }[t.leitura.clareza] || t.leitura.clareza}
              </span>
              <span>Esforço · {t.leitura.esforco === 'medio' ? 'médio' : t.leitura.esforco}</span>
            </div>
          )}
          <Parametros t={t} />
          <details className="info">
            <summary>
              Evidências e custo
              <ChevronDown />
            </summary>
            {[
              t.objetivo && 'Interpretação da persona · ' + t.objetivo,
              t.duvida,
              t.leitura?.evidencia,
              t.evidencia,
              t.criterioDigital,
              t.observacao && (exlab ? 'Enunciado observado · ' : 'Texto da página · ') + t.observacao,
              t.opcoes?.join(' · '),
              t.modelo + ' · ' + moeda(t.custo),
            ].map((v, i) => v && <p key={i}>{v}</p>)}
          </details>
        </div>
      )}
    </div>
  );
}
export function Analise({ doc, ativo, parar, fotos, atividade = {}, salvo, membro, destino, reutilizar }) {
  const [alvo, anotar] = useState(null),
    [tab, aba] = useState(destino?.aba || (destino ? 'perfis' : 'geral')),
    [foco, ver] = useState(destino ? { id: destino.pessoa, numero: destino.turno } : { id: 1 });
  const { participantes: pp, configuracao: c, totais: s, simultaneidade: sim, inicio } = doc;
  const enunciados = c.exlab
    ? [...new Set(pp.flatMap((p) => p.turnos.map((t) => t.observacao?.trim()).filter(Boolean)))]
    : [];
  const tarefa = !c.exlab
    ? c.tarefa
    : enunciados.length > 1
      ? 'Os enunciados variam. Confira a tarefa em cada decisão.'
      : enunciados[0] || (ativo ? 'Aguardando a leitura do Exlab.' : 'Enunciado não registrado.');
  const atual = pp.find((p) => p.id === foco.id) || pp[0];
  const achados = doc.eventos.filter(
    (e) =>
      e.tipo === 'passo' &&
      (e.acao === 'AJUDA' ||
        ['controle_oculto', 'rotulo_confuso', 'sobrecarga', 'erro_visivel'].includes(e.leitura?.evento)),
  );
  const grupos = Object.entries(
    achados.reduce((acc, t) => {
      const k = evento[t.leitura?.evento] ? t.leitura.evento : 'ajuda';
      (acc[k] ??= []).push(t);
      return acc;
    }, Object.create(null)),
  )
    .map(([k, v]) => ({ k, v, n: new Set(v.map((t) => t.id)).size }))
    .sort((a, b) => b.n - a.n);
  function abrir(id, n) {
    ver({ id, numero: n });
    aba('perfis');
  }
  const estado = ativo
    ? 'Em andamento'
    : !s.concluido
      ? 'Estudo parcial'
      : pp.some((p) => p.falha)
        ? 'Encerrado com falhas'
        : 'Estudo encerrado';
  return (
    <>
      <div className="heading">
        <div>
          <div className="kicker" role="status">
            {estado}
            {!ativo && salvo ? ' · Salvo' : ''}
          </div>
          <h1>{c.nomeEstudo || (c.exlab ? 'Teste no Exlab' : new URL(c.url).hostname)}</h1>
        </div>
        <div className="actions">
          {ativo ? (
            <button onClick={parar}>
              <Square />
              Interromper
            </button>
          ) : (
            <>
              <button onClick={() => reutilizar(doc)}>Duplicar</button>
              <button onClick={() => baixar(doc, 'txt')}>Texto</button>
              <button onClick={() => baixar(doc, 'json')}>
                <Download />
                JSON
              </button>
            </>
          )}
        </div>
      </div>
      <div className="surface numbers">
        {[
          [c.exlab ? 'Sucesso no Exlab' : 'Trecho confirmado', s.sucessos + ' / ' + s.quantidade],
          ['Pediram ajuda', s.ajuda],
          ['Decisões', s.decisoes],
          ['Custo registrado', moeda(s.custo)],
        ].map(([k, v]) => (
          <div key={k}>
            <small>{k}</small>
            <strong>{v}</strong>
          </div>
        ))}
      </div>
      <div className="tabs">
        <SegmentedControl
          aria-label="Análise"
          value={tab}
          onChange={(k) => {
            anotar(null);
            aba(k);
          }}
          options={[
            { value: 'geral', label: 'Visão geral' },
            { value: 'perfis', label: 'Personas' },
            { value: 'caminhos', label: 'Caminhos' },
            ...(salvo && inicio?.execucao ? [{ value: 'achados', label: 'Achados' }] : []),
            ...(sim ? [{ value: 'tempo', label: 'Paralelismo' }] : []),
          ]}
        />
      </div>
      {tab === 'caminhos' && <Caminhos doc={doc} abrir={abrir} />}
      {tab === 'achados' && (
        <Revisoes doc={doc} abrir={abrir} membro={membro} alvo={alvo} limpar={() => anotar(null)} />
      )}
      {tab === 'geral' && (
        <div className="layout">
          <AgentFindings
            title="Decisões por persona"
            rows={4}
            now={0}
            agents={pp.map((p) => ({
              id: String(p.id),
              name: nome(p),
              avatar: <Avatar n={p.id} />,
              done: p.turnos.length,
              total: c.turnos,
              status: p.falha ? 'failed' : p.fim || !ativo ? 'done' : 'running',
              step:
                !p.fim && ativo
                  ? atividade[p.id] || 'Na fila'
                  : fim(p, c.exlab, ativo) + (p.digitalBase ? ' · ' + p.digitalBase + '/10' : ''),
            }))}
            findings={achados.map((t, i) => ({
              id: String(i),
              agentId: String(t.id),
              title: t.acao === 'AJUDA' ? 'Pediu ajuda' : evento[t.leitura.evento],
              severity: t.acao === 'AJUDA' ? 'critical' : 'warning',
              location: 'D' + t.numero,
              at: i,
            }))}
            onOpen={(f) => {
              const t = achados[+f.id];
              abrir(t.id, t.numero);
            }}
          />
          <aside>
            <div className="surface insights">
              <h2>
                <Activity />
                Dificuldades
              </h2>
              {grupos.map(({ k, n, v }) => (
                <button key={k} onClick={() => abrir(v[0].id, v[0].numero)}>
                  <span>{evento[k] || 'Pedido de ajuda'}</span>
                  <b>
                    {n}/{pp.length}
                  </b>
                  <ChevronRight />
                </button>
              ))}
              {!grupos.length && <p className="muted">Nenhuma dificuldade sinalizada.</p>}
              <p className="hint">Personas por sinal. Selecione para ver um exemplo.</p>
            </div>
            <div className="surface insights">
              <h2>Tarefa</h2>
              <small>{[c.projeto, c.versao, inicio?.autor].filter(Boolean).join(' · ')}</small>
              <p>{tarefa}</p>
              <small>{inicio?.navegador}</small>
              <details className="plan">
                <summary>Plano e execução</summary>
                {c.pergunta && <p>{c.pergunta}</p>}
                {c.criterio && <p>Critério · {c.criterio}</p>}
                <small>{inicio?.modelo}</small>
                <small>{inicio?.phb}</small>
                <small>{inicio?.execucao}</small>
              </details>
              {inicio?.semente && <small>Grupo · {inicio.semente}</small>}
              {ativo && <p>Mantenha esta aba aberta até o fim.</p>}
            </div>
          </aside>
        </div>
      )}
      {tab === 'perfis' && (
        <div className="personas">
          <div className="surface people">
            {pp.map((p) => (
              <button key={p.id} aria-pressed={atual.id === p.id} onClick={() => ver({ id: p.id })}>
                <Avatar n={p.id} />
                <span>
                  {nome(p)}
                  <small>{fim(p, c.exlab, ativo)}</small>
                </span>
                {p.sucesso ? <Check /> : p.ajuda ? <MessageCircleQuestion /> : <ChevronRight />}
              </button>
            ))}
          </div>
          <Pessoa
            key={foco.id + '-' + foco.numero}
            p={atual}
            ativo={ativo}
            exlab={c.exlab}
            fotos={fotos}
            anotar={
              salvo && atual.fim && inicio?.execucao && membro && membro.papel !== 'leitura'
                ? (a) => {
                    anotar(a);
                    aba('achados');
                  }
                : null
            }
            inicial={foco.numero}
          />
        </div>
      )}
      {tab === 'tempo' && sim && (
        <div className="timing">
          <AgentTiming
            title="Tempo em navegação"
            participants={pp.map((p) => ({ id: String(p.id), name: nome(p) }))}
            segments={sim.intervalos.map((t) => ({
              who: String(t.id),
              state: 'tool',
              label: 'Navegação',
              start: t.inicio / 1000,
              end: t.fim / 1000,
            }))}
          />
          <p>
            Pico de {sim.pico} {sim.pico === 1 ? 'sessão' : 'sessões'} por {decimal(sim.duracaoMs / 1000)} s.
            Apenas intervalos de navegação encerrados.
          </p>
        </div>
      )}
      <p className="hint">
        {c.exlab ? 'O Exlab confirma o resultado da sessão.' : 'Um trecho encontrado não comprova sucesso.'}{' '}
        Impressões e falas são simuladas.
      </p>
    </>
  );
}
