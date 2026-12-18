import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  Plus,
  ArrowRight,
  ChevronDown,
  Link2,
  Users,
  SlidersHorizontal,
  LogOut,
  LockKeyhole,
  X,
  History,
  Globe,
  ChartNoAxesColumn,
} from 'lucide-react';
import { NumberInput } from 'aui/number-input.tsx';
import { consolidar, faixas, faixaValida } from '../shared/dados.mjs';
import { Acervo, Revisoes } from './pesquisa.jsx';
import { Analise } from './analise.jsx';
import './style.css';

export const moeda = (n) =>
  'US$ ' + Number(n).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 4 });
const lista = (s) =>
  s
    .split(/[|\n]/)
    .map((v) => v.trim())
    .filter(Boolean)
    .join('|');
const inicial = {
  projeto: '',
  versao: '',
  pergunta: '',
  criterio: '',
  nomeEstudo: '',
  url: '',
  tarefa: '',
  perfis: '',
  regioes: '',
  quantidade: 3,
  turnos: 3,
  manual: false,
  min: 0,
  max: 4,
  semente: '',
  arquivar: true,
  janela: false,
  aceite: false,
};
const cores = [
  '#bda8ff',
  '#ffc38b',
  '#83d5c3',
  '#f8a8bd',
  '#9fc8ff',
  '#fcda85',
  '#a3da9c',
  '#e2b2ee',
  '#91d7eb',
  '#efa999',
];
export function Avatar({ n, ativo = true }) {
  const i = (n - 1) % 10;
  const olhos = [4, 5, 6, 5, 4, 6, 5, 4, 6, 5][i],
    y = i % 3 === 2 ? 6 : 5;
  return (
    <svg
      aria-hidden="true"
      className={'avatar' + (ativo ? '' : ' off')}
      viewBox="0 0 16 16"
      shapeRendering="crispEdges"
    >
      <path
        fill={cores[i]}
        d={
          [
            'M4 2h8v2h2v2h1v7h-2v2H3v-2H1V6h1V4h2z',
            'M2 2h3v2h6V2h3v4h1v7h-2v2H3v-2H1V6h1z',
            'M6 1h4v2h3v2h2v9H1V5h2V3h3z',
            'M3 2h10v2h2v8h-2v2H3v-2H1V4h2z',
          ][i % 4]
        }
      />
      <path fill="#272436" d={`M${olhos} ${y}h2v3h-2zM${olhos + 5} ${y}h2v3h-2z`} />
      <path stroke="#272436" fill="none" d={i % 2 ? 'M6 11.5h4' : 'M6.5 10v1.5h3V10'} />
    </svg>
  );
}
export async function api(rota, d = {}, signal) {
  const r = await fetch('/api/' + rota, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(d),
    signal,
  });
  if (!r.ok)
    throw Object.assign(Error((await r.json().catch(() => null))?.erro || 'Falha na conexão com o Horus.'), {
      status: r.status,
    });
  return rota === 'estudo' ? r : r.json();
}
function Config({ form, set, run, saldo, busy }) {
  const f = form,
    exlab = /^(https:\/\/)?exlab\.tech\/t\/[\w-]+\/?$/.test(f.url.trim());
  const ed = (k, v) => set((s) => ({ ...s, [k]: v, aceite: false }));
  const texto = (k) => ({ value: f[k], onChange: (e) => ed(k, e.target.value) });
  const reserva = f.quantidade * f.turnos,
    livres = saldo && Math.floor(saldo.restam / 2);
  const grande = saldo && livres < reserva;
  function enviar(e) {
    e.preventDefault();
    const url = f.url.trim().replace(/^(?!https?:\/\/)/i, 'https://');
    run({
      url,
      projeto: f.projeto,
      versao: f.versao,
      pergunta: f.pergunta,
      criterio: f.criterio,
      nomeEstudo: f.nomeEstudo.trim(),
      tarefa: exlab ? 'Ler a tarefa no Exlab' : f.tarefa.trim(),
      perfis: lista(f.perfis),
      regioes: lista(f.regioes),
      quantidade: f.quantidade,
      turnos: f.turnos,
      exlab,
      aceite: exlab && f.aceite,
      janela: exlab && f.janela,
      arquivar: f.arquivar,
      semente: f.semente || undefined,
      faixaDigitalizacao: f.manual ? [faixas[f.min], faixas[f.max]] : undefined,
    });
  }
  const previa = {
    previa: true,
    quantidade: f.quantidade,
    turnos: f.turnos,
    perfis: lista(f.perfis),
    regioes: lista(f.regioes),
    semente: f.semente || undefined,
    faixaDigitalizacao: f.manual ? [faixas[f.min], faixas[f.max]] : undefined,
  };
  const leitura = saldo?.membro?.papel === 'leitura';
  function salvar() {
    const { url, aceite, janela, arquivar, ...resto } = f;
    delete resto.amostra;
    run({ rascunho: true, ...resto, tarefa: exlab ? '' : f.tarefa });
  }
  return (
    <>
      <div className="heading">
        <h1>Novo estudo</h1>
        <span className="muted model">
          <i />
          Gemini 4 Carbon
        </span>
      </div>
      <form className="layout" onSubmit={enviar}>
        <div className="surface fields">
          <section>
            <div className="pair">
              <label className="field">
                Projeto
                <input maxLength={64} {...texto('projeto')} placeholder="Ex. Loja online" />
              </label>
              <label className="field">
                Nome do estudo
                <input maxLength={80} {...texto('nomeEstudo')} placeholder="Ex. Fluxo de compra" />
              </label>
            </div>
            <details className="plan">
              <summary>
                Pergunta e critérios de pesquisa <ChevronDown />
              </summary>
              <label className="field">
                Qual decisão o estudo vai orientar?
                <textarea maxLength={280} {...texto('pergunta')} />
              </label>
              <label className="field">
                Critério para avaliar a hipótese
                <textarea maxLength={280} {...texto('criterio')} />
              </label>
              <label className="field">
                Versão do protótipo
                <input maxLength={40} {...texto('versao')} />
              </label>
              <p className="hint">
                Apenas para análise da equipe. Os agentes recebem a tarefa separadamente.
              </p>
            </details>
          </section>
          <section>
            <h2>
              <Globe /> Experiência
            </h2>
            <label className="field">
              Site ou convite do Exlab
              <div className="iconfield">
                <Link2 />
                <input
                  required
                  maxLength={1500}
                  placeholder="https://exemplo.com"
                  value={f.url}
                  onChange={(e) => {
                    const url = e.target.value,
                      is = /^(https:\/\/)?exlab\.tech\/t\/[\w-]+\/?$/.test(url.trim());
                    set({
                      ...f,
                      url,
                      aceite: false,
                      turnos: f.editou || exlab === is ? f.turnos : is ? 10 : 3,
                    });
                  }}
                />
              </div>
            </label>
            {exlab ? (
              <p className="good">Exlab · O agente lê a tarefa, observa a tela, clica e rola o protótipo.</p>
            ) : (
              <label className="field">
                Tarefa
                <textarea
                  required
                  maxLength={240}
                  placeholder="Ex. Encontre o prazo de devolução."
                  {...texto('tarefa')}
                />
                {f.url.trim() && (
                  <small>
                    Site público · Apenas texto e links do mesmo site. Sem login, formulários ou JavaScript.
                  </small>
                )}
              </label>
            )}
          </section>
          <section>
            <h2>
              <Users /> Público
            </h2>
            <label className="field">
              Perfis
              <textarea
                required
                maxLength={1509}
                placeholder="Ex. Pessoas que usam o celular para conversar, mas raramente compram online."
                {...texto('perfis')}
              />
            </label>
            <div className="pair">
              <label className="field">
                Regiões
                <textarea
                  className="short"
                  rows={1}
                  required
                  maxLength={459}
                  placeholder="Ex. Recife, PE"
                  {...texto('regioes')}
                />
              </label>
              <label className="field">
                Digitalização
                <select
                  value={f.manual ? 'manual' : 'auto'}
                  onChange={(e) => ed('manual', e.target.value === 'manual')}
                >
                  <option value="auto">Inferir pelo perfil</option>
                  <option value="manual">Definir faixa</option>
                </select>
              </label>
            </div>
            {f.manual && (
              <div className="pair">
                {['min', 'max'].map((k) => (
                  <label key={k} className="field">
                    {k === 'min' ? 'Mínima' : 'Máxima'}
                    <select value={f[k]} onChange={(e) => ed(k, +e.target.value)}>
                      {faixas.map((v, i) => (
                        <option key={v} value={i} disabled={k === 'min' ? i > f.max : i < f.min}>
                          {i * 2 + 1}–{i * 2 + 2} · {v}
                        </option>
                      ))}
                    </select>
                  </label>
                ))}
              </div>
            )}
            <p className="hint">Um perfil ou região por linha. As listas se repetem na ordem informada.</p>
            <button
              type="button"
              className="link preview"
              disabled={busy || leitura || !previa.perfis || !previa.regioes}
              onClick={() => run(previa)}
            >
              Conferir personas sem consumir decisões
            </button>
            {f.amostra?.chave === JSON.stringify(previa) && (
              <div className="previewList">
                {f.amostra.pessoas.map((p) => (
                  <details key={p.id}>
                    <summary>
                      <Avatar n={p.id} />
                      {p.nome}
                      <small>
                        {p.digitalBase ? p.digitalBase + '/10' : 'A inferir'} · {p.regiao}
                      </small>
                    </summary>
                    <p>{p.perfil}</p>
                    <small>OCEAN · {Object.values(p.ocean).join(' / ')}</small>
                  </details>
                ))}
                <small>O nível pendente será estimado pelo modelo durante o estudo.</small>
              </div>
            )}
          </section>
          <details className="settings">
            <summary>
              <SlidersHorizontal /> Ajustes do estudo
              <ChevronDown />
            </summary>
            <div className="pair">
              <label className="field">
                Código do grupo
                <input
                  pattern="[0-9a-f]{16}"
                  maxLength={16}
                  placeholder="Gerar ao iniciar"
                  {...texto('semente')}
                />
              </label>
            </div>
            <p className="hint">
              Repita o código e a ordem dos perfis para reutilizar os nomes e traços de personalidade.
            </p>
            <label className="check">
              <input
                type="checkbox"
                checked={f.arquivar}
                onChange={(e) => ed('arquivar', e.target.checked)}
              />
              Salvar perfis e decisões no histórico, sem capturas
            </label>
          </details>
        </div>
        <aside className="surface config">
          <div className="faces" aria-label={f.quantidade + ' personas'}>
            {cores.map((_, i) => (
              <Avatar key={i} n={i + 1} ativo={i < f.quantidade} />
            ))}
          </div>
          <div className="count">
            <span>Personas</span>
            <NumberInput
              aria-label="Personas"
              size="lg"
              min={1}
              max={10}
              value={f.quantidade}
              onValueChange={(v) => ed('quantidade', v ?? 1)}
            />
          </div>
          <div className="count">
            <span>Decisões por pessoa</span>
            <NumberInput
              aria-label="Decisões por pessoa"
              size="lg"
              min={2}
              max={10}
              value={f.turnos}
              onValueChange={(v) => set({ ...f, turnos: v ?? 2, editou: true, aceite: false })}
            />
          </div>
          {exlab && (
            <>
              <label className="check">
                <input type="checkbox" checked={f.janela} onChange={(e) => ed('janela', e.target.checked)} />
                Mostrar capturas ao vivo
              </label>
              <label className="check">
                <input
                  type="checkbox"
                  required
                  checked={f.aceite}
                  onChange={(e) => set({ ...f, aceite: e.target.checked })}
                />
                Autorizo o aceite e registro no Exlab e o envio das telas ao Gemini via OpenRouter. O Google
                pode reter imagens por segurança.
              </label>
            </>
          )}
          <div className="price">
            <span>Reserva máxima</span>
            <b>{moeda(reserva * 0.06)}</b>
          </div>
          <p className="muted">
            {reserva} decisões · {reserva * 2} chamadas
          </p>
          {grande && (
            <p role="alert">Há saldo para {livres} decisões. Reduza o número de personas ou de decisões.</p>
          )}
          <button className="primary full" disabled={busy || grande || leitura}>
            Iniciar estudo <ArrowRight />
          </button>
          <button
            type="button"
            className="link draft"
            disabled={busy || leitura || !f.nomeEstudo.trim()}
            onClick={salvar}
          >
            Salvar rascunho
          </button>
          <p className="hint">
            {leitura
              ? 'Acesso somente para leitura.'
              : f.nomeEstudo.trim()
                ? 'O rascunho exclui endereço e aceite.'
                : 'Dê um nome para salvar um rascunho.'}
          </p>
          <p className="hint">
            {exlab
              ? 'Mantenha a aba aberta até o fim.'
              : 'Sites públicos usam texto e links. O Exlab usa leitura visual.'}{' '}
            Use apenas dados fictícios. {exlab ? '' : 'Perfil e conteúdo seguem ao Gemini via OpenRouter.'}
          </p>
        </aside>
      </form>
    </>
  );
}
function App() {
  const [tela, ir] = useState('novo'),
    [form, set] = useState(inicial),
    [saldo, conta] = useState(null),
    [pedido, pedir] = useState(null);
  const [historico, hist] = useState({ estudos: [] }),
    [semRelatorio, abrirRevisoes] = useState(null),
    [busy, ocupar] = useState(false),
    [erro, alerta] = useState(''),
    [dados, exibir] = useState(null);
  const dialog = useRef(),
    controle = useRef(),
    exec = useRef(false);
  useEffect(() => {
    api('saldo')
      .then(conta)
      .catch(() => {});
  }, []);
  useEffect(() => {
    if (pedido) dialog.current.showModal();
    else dialog.current.close();
  }, [pedido]);
  function mudar(dest) {
    ir(dest);
    alerta('');
    window.scrollTo(0, 0);
  }
  function reutilizar(doc) {
    const c = doc.configuracao;
    const faixa = c.faixaDigitalizacao;
    if ((c.modoDigital === 'manual' || faixa != null) && !faixaValida(faixa)) {
      alerta(
        'A faixa de digitalização original está incompleta. Crie um novo estudo e defina a faixa manualmente.',
      );
      return;
    }
    set({
      ...inicial,
      projeto: c.projeto || '',
      nomeEstudo: c.nomeEstudo || '',
      versao: c.versao || '',
      criterio: c.criterio || '',
      pergunta: c.pergunta || '',
      perfis: (c.perfis || '').replaceAll('|', '\n'),
      regioes: (c.regioes || '').replaceAll('|', '\n'),
      tarefa: c.exlab ? '' : c.tarefa || '',
      semente: doc.inicio?.semente || '',
      turnos: c.turnos,
      quantidade: c.quantidade,
      editou: true,
      manual: !!faixa,
      min: faixa ? faixas.indexOf(faixa[0]) : 0,
      max: faixa ? faixas.indexOf(faixa[1]) : 4,
    });
    mudar('novo');
  }
  async function solicitar(req, senha) {
    if (exec.current) return;
    if (!saldo && !senha) {
      pedir(req);
      return;
    }
    exec.current = true;
    ocupar(true);
    alerta('');
    try {
      if (senha) {
        const s = await api('entrar', { senha });
        conta(s);
        pedir(null);
      }
      if (req?.previa) {
        const r = await api('previa', req);
        set((f) => ({
          ...f,
          semente: r.semente,
          aceite: false,
          amostra: { chave: JSON.stringify({ ...req, semente: r.semente }), pessoas: r.pessoas },
        }));
      } else if (req?.rascunho) {
        const r = await api('rascunho', req);
        set((f) => ({ ...f, registro: r.id, revisao: r.revisao }));
        hist(await api('estudos'));
        mudar('historico');
      } else if (req === 'historico') {
        hist(await api('estudos'));
        mudar('historico');
      } else if (req?.abrir) {
        // O diário de revisões é independente do relatório de navegação.
        if (!req.destino?.semRelatorio) {
          try {
            const arq = await api('documento', { id: req.abrir });
            exibir({ destino: req.destino, doc: consolidar(arq), ativo: false, fotos: {}, salvo: true });
            mudar('analise');
            return;
          } catch (e) {
            if (!req.destino || e.status !== 404) throw e;
          }
        }
        abrirRevisoes(req.abrir);
        mudar('revisoes');
      } else await iniciar(req);
    } catch (e) {
      if (e.status === 401) {
        conta(null);
        pedir(req);
      }
      alerta(e.message || 'Algo deu errado. Confira o histórico antes de repetir.');
    } finally {
      ocupar(false);
      exec.current = false;
    }
  }
  async function iniciar(d) {
    const ac = new AbortController();
    controle.current = ac;
    const r = await api('estudo', d, ac.signal);
    const { url, aceite, ...seguro } = d;
    const eventos = [
      {
        tipo: 'configuracao',
        ...seguro,
        modoDigital: d.faixaDigitalizacao ? 'manual' : 'auto',
        url: d.exlab ? 'https://exlab.tech/t/[convite oculto]' : new URL(url).origin,
      },
    ];
    const fotos = {},
      atividade = {};
    const publicar = (ativo) =>
      exibir({
        doc: consolidar(eventos),
        ativo,
        fotos: { ...fotos },
        atividade: { ...atividade },
        salvo: eventos.at(-1)?.arquivado,
      });
    set((s) => ({ ...s, aceite: false }));
    publicar(true);
    mudar('analise');
    const processar = (l) => {
      if (!l.trim()) return;
      const e = JSON.parse(l);
      if (e.tipo === 'captura') {
        if (e.imagem?.startsWith('data:image/jpeg;base64,')) fotos[e.id + '-' + e.numero] = e.imagem;
      } else if (e.tipo === 'andamento') atividade[e.id] = e.texto;
      else {
        eventos.push(e);
        if (e.tipo === 'leitura') atividade[e.id] = 'Escolhendo a ação';
        if (e.tipo === 'erro' && !e.id) throw Error(e.texto);
      }
    };
    try {
      const leitor = r.body.pipeThrough(new TextDecoderStream()).getReader();
      let resto = '';
      while (true) {
        const { value, done } = await leitor.read();
        if (done) {
          processar(resto);
          break;
        }
        const partes = (resto + value).split('\n');
        resto = partes.pop();
        partes.forEach(processar);
        publicar(true);
      }
      if (!consolidar(eventos).totais.concluido) throw Error('Conexão encerrada antes do resultado.');
      if (d.arquivar && !eventos.at(-1)?.arquivado) alerta('Falha ao salvar. Baixe o JSON antes de sair.');
    } catch (e) {
      alerta(ac.signal.aborted ? 'Estudo interrompido. O consumo em andamento pode ser cobrado.' : e.message);
      ac.abort();
    } finally {
      publicar(false);
      controle.current = null;
      api('saldo')
        .then(conta)
        .catch(() => {});
    }
  }
  const ativo = tela === 'analise' && dados?.ativo;
  return (
    <>
      <header className="bar">
        <div className="container">
          <div className="brand">
            <svg width="34" height="30" viewBox="0 0 40 32" aria-hidden="true">
              <path
                d="M2 14 Q20 -5 38 14 Q20 33 2 14 M20 24 Q19 31 13 29 M28 22 L34 28"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.8"
              />
              <circle cx="20" cy="14" r="6" fill="currentColor" />
            </svg>
            Horus
          </div>
          <nav>
            <button
              disabled={busy}
              aria-current={tela === 'novo' ? 'page' : undefined}
              onClick={() => {
                if (tela === 'analise' || (form.registro && tela !== 'novo')) set(inicial);
                mudar('novo');
              }}
            >
              <Plus />
              Novo estudo
            </button>
            <button
              disabled={busy}
              aria-current={tela === 'historico' || tela === 'revisoes' ? 'page' : undefined}
              onClick={() => solicitar('historico')}
            >
              <History />
              Biblioteca
            </button>
            {dados && (
              <button
                disabled={busy}
                aria-current={tela === 'analise' ? 'page' : undefined}
                onClick={() => mudar('analise')}
              >
                <ChartNoAxesColumn />
                Resultado
              </button>
            )}
          </nav>
          {saldo ? (
            <div className="account">
              <span>
                {saldo.membro?.nome} · {Math.floor(saldo.restam / 2)} decisões disponíveis
              </span>
              <button
                title="Sair"
                aria-label="Sair"
                disabled={busy}
                onClick={async () => {
                  try {
                    await api('sair');
                    location.reload();
                  } catch {
                    alerta('Não foi possível sair. Tente novamente.');
                  }
                }}
              >
                <LogOut />
              </button>
            </div>
          ) : (
            <button className="login" onClick={() => solicitar('historico')}>
              <LockKeyhole />
              Entrar
            </button>
          )}
        </div>
      </header>
      <main className="container">
        {erro && !pedido && (
          <div className="alert" role="alert">
            {erro}
            <button aria-label="Fechar aviso" onClick={() => alerta('')}>
              <X />
            </button>
          </div>
        )}
        <div hidden={tela !== 'novo'}>
          <Config form={form} set={set} saldo={saldo} busy={busy} run={solicitar} />
        </div>
        {tela === 'historico' && (
          <Acervo
            historico={historico}
            abrir={(abrir, destino) => solicitar({ abrir, destino })}
            busy={busy}
            retomar={(r) => {
              set({ ...inicial, ...r.dados, registro: r.id, revisao: r.revisao });
              mudar('novo');
            }}
          />
        )}
        {tela === 'revisoes' && (
          <>
            <div className="heading">
              <h1>Achados da rodada</h1>
            </div>
            <p role="status">Relatório indisponível. O histórico dos achados foi preservado.</p>
            <Revisoes key={semRelatorio} id={semRelatorio} membro={saldo?.membro} />
          </>
        )}
        {tela === 'analise' && (
          <Analise
            membro={saldo?.membro}
            reutilizar={reutilizar}
            key={dados.doc.inicio?.execucao}
            {...dados}
            parar={() => controle.current?.abort()}
          />
        )}
        {!ativo && (
          <footer>
            <span>Horus Prediction</span>
            <span>Estudos de usabilidade</span>
          </footer>
        )}
      </main>
      <dialog
        ref={dialog}
        onCancel={() => {
          pedir(null);
          alerta('');
        }}
        aria-labelledby="tituloLogin"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const senha = e.currentTarget.senha.value;
            e.currentTarget.reset();
            solicitar(pedido, senha);
          }}
        >
          <div className="flex">
            <h2 id="tituloLogin">Entrar no Horus</h2>
            <button
              type="button"
              aria-label="Fechar"
              onClick={() => {
                pedir(null);
                alerta('');
              }}
            >
              <X />
            </button>
          </div>
          <label className="field">
            Código de acesso
            <input name="senha" type="password" autoFocus required autoComplete="current-password" />
          </label>
          {erro && <p role="alert">{erro}</p>}
          <button disabled={busy} className="primary full">
            {pedido?.rascunho ? 'Entrar e salvar' : pedido?.url ? 'Entrar e iniciar estudo' : 'Entrar'}
            <ArrowRight />
          </button>
        </form>
      </dialog>
    </>
  );
}
createRoot(document.getElementById('root')).render(<App />);
