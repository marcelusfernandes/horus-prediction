import React, { useState, useEffect } from 'react';
import { Search, ArrowUpRight, FilePenLine, BookOpen, ChartNoAxesColumn, Download } from 'lucide-react';
import { api, moeda } from './main.jsx';

const data = (n) => new Date(n).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
const filtrar = (q, ...v) => v.join(' ').toLowerCase().includes(q.trim().toLowerCase());
function Filtro({ valor, set, opcoes, titulo }) {
  return (
    <select aria-label={titulo} value={valor} onChange={(e) => set(e.target.value)}>
      <option value="">{titulo}</option>
      {[...new Set(opcoes.filter(Boolean))].map((v) => (
        <option key={v}>{v}</option>
      ))}
    </select>
  );
}
function Busca({ q, set, placeholder }) {
  return (
    <div className="iconfield">
      <Search />
      <input
        type="search"
        aria-label={placeholder}
        value={q}
        onChange={(e) => set(e.target.value)}
        placeholder={placeholder}
      />
    </div>
  );
}
export function Acervo({ historico: { estudos, registros = [], indisponiveis }, abrir, busy, retomar }) {
  const [q, busca] = useState(''),
    [projeto, projetar] = useState(''),
    [sec, ir] = useState('Estudos'),
    [filtro, filtra] = useState(''),
    [par, selecionar] = useState([]);
  const notas = registros.filter((r) => r.estudo),
    rascunhos = registros.filter((r) => !r.estudo);
  const indice = new Map(estudos.map((e) => [e.id, e]));
  const doProjeto = (x) => !projeto || x.projeto === projeto;
  const lista = estudos.filter(
    (x) =>
      doProjeto(x) &&
      filtrar(q, x.titulo, x.projeto, x.pergunta, x.versao, x.autor) &&
      (!filtro || filtro === (x.concluido ? 'Encerrados' : 'Parciais')),
  );
  const modelos = rascunhos.filter(
    ({ dados: x, autor }) => doProjeto(x) && filtrar(q, x.nomeEstudo, x.projeto, x.pergunta, x.versao, autor),
  );
  const achados = notas.filter(
    ({ dados: x, autor, estudo }) =>
      doProjeto(indice.get(estudo) || {}) &&
      filtrar(q, x.titulo, x.acao, x.responsavel, autor, indice.get(estudo)?.titulo) &&
      (!filtro || filtro === x.estado),
  );
  const contagem = { Estudos: lista.length, Rascunhos: modelos.length, Achados: achados.length };
  return (
    <>
      <div className="heading">
        <h1>Biblioteca</h1>
        <Busca q={q} set={busca} placeholder="Buscar na biblioteca" />
      </div>
      <div className="tools">
        <div className="switch">
          {Object.keys(contagem).map((k) => (
            <button
              key={k}
              aria-pressed={k === sec}
              onClick={() => {
                ir(k);
                filtra('');
                selecionar([]);
              }}
            >
              {k}
            </button>
          ))}
        </div>
        <Filtro
          titulo="Todos os projetos"
          valor={projeto}
          set={projetar}
          opcoes={[...estudos, ...rascunhos.map((r) => r.dados)].map((x) => x.projeto)}
        />
        {sec !== 'Rascunhos' && (
          <Filtro
            valor={filtro}
            set={filtra}
            titulo="Todos os estados"
            opcoes={
              sec === 'Achados'
                ? [
                    'Em revisão',
                    'Validado',
                    'Descartado',
                    'Resolvido',
                    'Evidência alterada',
                    'Evidência indisponível',
                  ]
                : ['Encerrados', 'Parciais']
            }
          />
        )}
      </div>
      {par.length > 0 && (
        <div className="surface compare">
          <div className="flex">
            <h2>Comparar rodadas</h2>
            <button className="link" onClick={() => selecionar([])}>
              Limpar
            </button>
          </div>
          {par.length === 1 ? (
            <p>Selecione mais um estudo.</p>
          ) : (
            <>
              <div className="pair">
                {par.map((k) => {
                  const e = indice.get(k);
                  return (
                    <div key={k}>
                      <small>{data(+k.slice(0, 13))}</small>
                      <h3>{[e.titulo, e.versao].filter(Boolean).join(' · ')}</h3>
                      <p>
                        {e.sucessos} de {e.quantidade}{' '}
                        {e.exlab ? 'com sucesso no Exlab' : 'com trecho confirmado'} · {e.ajuda} pediram ajuda
                      </p>
                      <small>
                        {e.decisoes} decisões · {moeda(e.custo)} · {e.concluido ? 'Encerrado' : 'Parcial'}
                      </small>
                    </div>
                  );
                })}
              </div>
              <small>
                Confira tarefa, público e versão antes de interpretar diferenças. Trechos e sucessos medem
                coisas distintas.
              </small>
            </>
          )}
        </div>
      )}
      <div className="surface history">
        {sec === 'Estudos' &&
          lista.map((x) => (
            <div className="row" key={x.id}>
              <input
                type="checkbox"
                aria-label={'Comparar ' + x.titulo}
                checked={par.includes(x.id)}
                disabled={par.length === 2 && !par.includes(x.id)}
                onChange={(e) =>
                  selecionar(e.target.checked ? [...par, x.id] : par.filter((k) => k !== x.id))
                }
              />
              <button disabled={busy} onClick={() => abrir(x.id)}>
                <span className="glyph">
                  <ChartNoAxesColumn />
                </span>
                <span className="histName">
                  <strong>{[x.projeto, x.titulo, x.versao].filter(Boolean).join(' · ')}</strong>
                  <small>
                    {data(+x.id.slice(0, 13))} · {x.decisoes} decisões {x.autor && ' · ' + x.autor}
                  </small>
                </span>
                <span>{notas.filter((r) => r.estudo === x.id).length} achados</span>
                <span>
                  {!x.concluido
                    ? 'Parcial'
                    : x.sucessos + ' de ' + x.quantidade + (x.exlab ? ' com sucesso' : ' com trecho')}
                </span>
                <ArrowUpRight />
              </button>
            </div>
          ))}
        {sec === 'Rascunhos' &&
          modelos.map((r) => (
            <button key={r.id} onClick={() => retomar(r)}>
              <FilePenLine />
              <span className="histName">
                <strong>{[r.dados.projeto, r.dados.nomeEstudo].filter(Boolean).join(' · ')}</strong>
                <small>
                  {r.autor} · {data(r.quando)} · Revisão {r.revisao}
                </small>
              </span>
              <ArrowUpRight />
            </button>
          ))}
        {sec === 'Achados' &&
          achados.map((r) => (
            <button
              disabled={busy}
              key={r.id}
              onClick={() =>
                abrir(
                  r.estudo,
                  !indice.has(r.estudo)
                    ? { semRelatorio: true }
                    : r.dados.alerta
                      ? { aba: 'achados' }
                      : r.dados,
                )
              }
            >
              <BookOpen />
              <span className="histName">
                <strong>{r.dados.titulo}</strong>
                <small>
                  {indice.get(r.estudo)?.titulo} · {r.dados.prioridade} ·{' '}
                  {r.dados.responsavel || 'Sem responsável'}
                </small>
              </span>
              <span>{r.dados.estado}</span>
              <ArrowUpRight />
            </button>
          ))}
        {!contagem[sec] && <p>Nenhum registro nesta seleção.</p>}
      </div>
      <p className="hint">
        {sec === 'Estudos' ? 'Marque dois estudos para comparar as rodadas. ' : ''}
        {indisponiveis > 0 && indisponiveis + ' arquivo(s) indisponível(is).'}
      </p>
    </>
  );
}
export function Caminhos({ doc, abrir }) {
  const [q, busca] = useState(''),
    [regiao, regional] = useState(''),
    [digital, nivel] = useState(''),
    [estado, filtro] = useState('');
  const todos = doc.participantes;
  const resultado = (p) =>
    p.sucesso
      ? doc.totais.exlab
        ? 'Sucesso'
        : 'Trecho confirmado'
      : p.ajuda
        ? 'Pediu ajuda'
        : p.falha
          ? 'Interrupção'
          : 'Sem confirmação';
  const grupos = new Map();
  let total = 0;
  for (const p of todos) {
    if (
      (estado && resultado(p) !== estado) ||
      (digital && digital !== p.digitalizacao) ||
      (regiao && regiao !== p.regiao)
    )
      continue;
    const termos = (t) => [t.rotulo, t.fala, t.pensa, t.percepcao, t.evidencia, t.faz.descricao, t.acao];
    const alvo = p.turnos.find((t) => filtrar(q, ...termos(t)));
    if (!alvo && !filtrar(q, p.nome, p.perfil)) continue;
    const caminho =
      p.turnos
        .map((t) =>
          t.faz.estado === 'executada'
            ? t.faz.rotulo || t.faz.descricao || t.faz.acao
            : t.faz.descricao || t.faz.estado,
        )
        .join(' → ') || 'Sem decisões';
    if (!grupos.has(caminho)) grupos.set(caminho, []);
    grupos.get(caminho).push({ p, alvo });
    total++;
  }
  return (
    <>
      <div className="tools">
        <Busca q={q} set={busca} placeholder="Buscar fala ou ação" />
        <Filtro valor={estado} set={filtro} titulo="Todos os resultados" opcoes={todos.map(resultado)} />
        <Filtro valor={regiao} set={regional} titulo="Todas as regiões" opcoes={todos.map((p) => p.regiao)} />
        <Filtro
          valor={digital}
          set={nivel}
          titulo="Digitalização"
          opcoes={todos.map((p) => p.digitalizacao)}
        />
      </div>
      <div className="surface notebook">
        <h2>
          {grupos.size} {grupos.size === 1 ? 'caminho' : 'caminhos'} · {total} de {todos.length} personas
        </h2>
        {[...grupos]
          .sort((a, b) => b[1].length - a[1].length)
          .map(([k, itens]) => (
            <div key={k} className="entry">
              <b>{k}</b>
              <div className="tools">
                {itens.map(({ p, alvo }) => (
                  <button className="chip" key={p.id} onClick={() => abrir(p.id, alvo?.numero)}>
                    {p.nome || 'Persona ' + p.id} · {resultado(p)}
                  </button>
                ))}
              </div>
            </div>
          ))}
      </div>
    </>
  );
}
export function Revisoes({ doc, id = doc?.inicio?.execucao, abrir, membro, alvo, limpar }) {
  const [list, dados] = useState(null),
    [erro, aviso] = useState(''),
    [atual, editar] = useState(null),
    [salvando, ocupar] = useState(false);
  useEffect(() => {
    let ativo = true;
    api('revisoes', { id })
      .then((r) => {
        if (ativo) dados(r);
      })
      .catch((e) => aviso(e.message));
    return () => {
      ativo = false;
    };
  }, [id]);
  const lista = [...new Map((list || []).map((r) => [r.id, r])).values()].reverse();
  const origem = atual?.dados || alvo;
  const p = doc?.participantes.find((p) => p.id === origem?.pessoa),
    t = p?.turnos.find((t) => t.numero === origem.turno);
  function sair() {
    editar(null);
    limpar?.();
  }
  async function salvar(e) {
    e.preventDefault();
    ocupar(true);
    aviso('');
    const form = Object.fromEntries(new FormData(e.currentTarget));
    try {
      const r = await api('achado', {
        ...form,
        id,
        pessoa: origem.pessoa,
        turno: origem.turno,
        registro: atual?.id,
        revisao: atual?.revisao,
      });
      dados([...list, r]);
      sair();
    } catch (e) {
      aviso(e.message);
    } finally {
      ocupar(false);
    }
  }
  return (
    <div className="surface notebook">
      <div className="flex">
        <h2>{origem ? 'Revisar evidência' : 'Achados da equipe'}</h2>
        {list?.length > 0 && (
          <button
            className="link"
            onClick={() => {
              const a = document.createElement('a');
              a.download = 'revisoes-' + id + '.json';
              a.href = URL.createObjectURL(
                new Blob([JSON.stringify(list, null, 2)], { type: 'application/json' }),
              );
              a.click();
              setTimeout(() => URL.revokeObjectURL(a.href), 3000);
            }}
          >
            <Download /> Histórico JSON
          </button>
        )}
      </div>
      {erro && <p role="alert">{erro}</p>}
      {origem?.alerta && (
        <form onSubmit={salvar}>
          <h3>{origem.titulo}</h3>
          <p>{origem.alerta}. O descarte preserva o histórico e o vínculo original.</p>
          <input type="hidden" name="estado" value="Descartado" />
          <label className="field">
            Motivo do descarte
            <textarea name="acao" required maxLength={320} />
          </label>
          <div className="tools">
            <button className="primary" disabled={salvando}>
              Confirmar descarte
            </button>
            <button type="button" disabled={salvando} onClick={sair}>
              Cancelar
            </button>
          </div>
        </form>
      )}
      {t && !origem.alerta && (
        <form key={atual?.id || 'novo'} onSubmit={salvar}>
          <div className="quote">
            <small>
              {p.nome || 'Persona ' + p.id} · Decisão {t.numero} · Fala simulada
            </small>
            <p>{t.fala || 'Sem fala'}</p>
            <small>{t.faz.descricao || t.faz.estado}</small>
          </div>
          <label className="field">
            Achado
            <input name="titulo" maxLength={140} required defaultValue={origem.titulo} />
          </label>
          <label className="field">
            Recomendação ou justificativa
            <textarea name="acao" maxLength={320} required defaultValue={origem.acao} />
          </label>
          <div className="pair">
            <label className="field">
              Prioridade
              <select name="prioridade" defaultValue={origem.prioridade || 'Média'}>
                <option>Alta</option>
                <option>Média</option>
                <option>Baixa</option>
              </select>
            </label>
            <label className="field">
              Responsável
              <input name="responsavel" maxLength={64} defaultValue={origem.responsavel} />
            </label>
          </div>
          <label className="field">
            Estado
            <select name="estado" defaultValue={origem.estado}>
              <option>Em revisão</option>
              {membro?.papel === 'revisao' && (
                <>
                  <option>Validado</option>
                  <option>Descartado</option>
                  <option>Resolvido</option>
                </>
              )}
            </select>
          </label>
          <div className="tools">
            <button className="primary" disabled={!list || salvando}>
              Salvar achado
            </button>
            <button type="button" disabled={salvando} onClick={sair}>
              Cancelar
            </button>
          </div>
        </form>
      )}
      {!origem && list && !lista.length && (
        <p>
          {doc
            ? 'Abra uma decisão em Personas para registrar o primeiro achado.'
            : 'Sem achados nesta rodada.'}
        </p>
      )}
      {!origem &&
        lista.map((r) => {
          const a = r.dados;
          return (
            <article key={r.id} className="entry">
              <small>
                {a.prioridade} · {a.estado} · {a.responsavel || 'Sem responsável'}
              </small>
              <h3>{a.titulo}</h3>
              <p>{a.acao}</p>
              {a.alerta && (
                <p>
                  {a.alerta}
                  {a.estado !== 'Descartado' && ' · Estado anterior · ' + a.estadoOriginal}
                </p>
              )}
              <div className="tools">
                {doc && !a.alerta && (
                  <button className="chip" onClick={() => abrir(a.pessoa, a.turno)}>
                    {doc.participantes.find((p) => p.id === a.pessoa)?.nome || 'Persona ' + a.pessoa} ·
                    Decisão {a.turno} ↗
                  </button>
                )}
                {a.alerta && a.estado !== 'Descartado' && membro?.papel === 'revisao' && (
                  <button className="link" onClick={() => editar(r)}>
                    Descartar
                  </button>
                )}
                {doc &&
                  !a.alerta &&
                  (membro?.papel === 'revisao' ||
                    (membro?.papel === 'pesquisa' && a.estado === 'Em revisão')) && (
                    <button className="link" onClick={() => editar(r)}>
                      Revisar
                    </button>
                  )}
              </div>
              <details>
                <summary>Histórico · {r.revisao}</summary>
                {list
                  .filter((v) => v.id === r.id)
                  .map((v) => (
                    <div className="quote" key={v.revisao}>
                      <small>
                        {data(v.quando)} · {v.autor} · {v.dados.estadoOriginal || v.dados.estado} ·{' '}
                        {v.dados.prioridade} · {v.dados.responsavel || 'Sem responsável'}
                      </small>
                      {v.dados.titulo} · {v.dados.acao}
                    </div>
                  ))}
              </details>
            </article>
          );
        })}
    </div>
  );
}
