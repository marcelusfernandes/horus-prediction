import { useEffect, useState } from 'react';
import * as stylex from '@stylexjs/stylex';
import { api, type ApiClient } from './api/client';
import type { Configuration, NewSession, Profile, ProfileInput, SessionSummary } from './api/types';
import { Empty, ErrorBox, formatDate, Icon, LinkButton, Loading, PageHeading } from './ui/components';
import { s } from './ui/styles';
import { Profiles } from './features/Profiles';
import { Sessions } from './features/Sessions';
import { useSessionDrafts } from './features/useSessionDrafts';
import { History } from './features/History';
import { useCreation } from './features/useCreation';
import { EstudoFrete } from './horus/EstudoFrete';

export type HomeData = { profiles: Profile[]; sessions: SessionSummary[]; config: Configuration };
const navigation = [
  { href: '#/', label: 'Visão geral', icon: 'overview' },
  { href: '#/perfis', label: 'Perfis', icon: 'profiles' },
  { href: '#/sessoes', label: 'Sessões', icon: 'sessions' },
  { href: '#/historico', label: 'Histórico', icon: 'history' },
  { href: '#/horus', label: 'Estudo de frete', icon: 'overview' },
] as const;

export function App({ client = api }: { client?: ApiClient }) {
  const [route, setRoute] = useState(window.location.hash || '#/');
  const [data, setData] = useState<HomeData>();
  const [error, setError] = useState<unknown>();
  const [revision, setRevision] = useState(0);
  const [path, query] = route.split('?');
  const section = path.split('/')[1] || '';
  const estudoFrete = section === 'horus';
  const drafts = useSessionDrafts(client, (id, turn) => {
    setData(d => d ? { ...d, sessions: d.sessions.map(session => session.id === id ? { ...session, turnos: turn.turno } : session) } : d);
  });
  const profileCreation = useCreation<ProfileInput, Profile>(
    () => ({ nome: '', bio: '', voz: '', ocean_base: { abertura: 5, conscienciosidade: 5, extroversao: 5, amabilidade: 5, neuroticismo: 5 } }),
    value => value.nome.trim() ? undefined : 'Informe um nome para o perfil.',
    value => client.createProfile({ ...value, nome: value.nome.trim() }),
    client.profiles, profileCreated,
  );
  const sessionCreation = useCreation<{ persona_id: string }, NewSession>(
    () => ({ persona_id: '' }),
    value => data?.profiles.some(p => p.id === value.persona_id) ? undefined : 'Selecione um perfil disponível.',
    value => client.createSession(value.persona_id), client.sessions, sessionCreated,
  );
  useEffect(() => {
    const change = () => setRoute(window.location.hash || '#/');
    window.addEventListener('hashchange', change);
    return () => window.removeEventListener('hashchange', change);
  }, []);
  useEffect(() => {
    document.getElementById('page-title')?.focus();
    window.scrollTo?.(0, 0);
  }, [route, !!data]);
  useEffect(() => {
    if (estudoFrete) return;
    let active = true; setError(undefined);
    Promise.all([client.profiles(), client.sessions(), client.config()]).then(([profiles, sessions, config]) => {
      if (active) setData({ profiles, sessions: sessions.sort((a, b) => b.criada_em.localeCompare(a.criada_em)), config });
    }).catch(e => { if (active) setError(e); });
    return () => { active = false; };
  }, [client, revision, route, estudoFrete]);
  const selectedProfileId = new URLSearchParams(query).get('perfil') ?? undefined;
  function profileCreated(profile: Profile, origin: string) {
    setData(d => d ? { ...d, profiles: [...d.profiles.filter(p => p.id !== profile.id), profile] } : d);
    if (window.location.hash === origin) window.location.hash = `#/perfis/${profile.id}`;
  }
  function sessionCreated(session: NewSession, origin: string) {
    setData(d => d ? { ...d, sessions: [{ ...session, persona_nome: d.profiles.find(p => p.id === session.persona_id)?.nome || null, turnos: session.turnos.length }, ...d.sessions.filter(item => item.id !== session.id)] } : d);
    if (window.location.hash === origin) window.location.hash = `#/sessoes/${session.id}`;
  }
  return <div {...stylex.props(s.page)}>
    <a href="#main" onClick={e => { e.preventDefault(); document.getElementById('main')?.focus(); }} {...stylex.props(s.skip)}>Pular para o conteúdo</a>
    <div {...stylex.props(s.layout)}>
      <aside {...stylex.props(s.sidebar)}>
        <a href="#/" aria-label="Synthetic, início" {...stylex.props(s.brand)}><span aria-hidden="true" {...stylex.props(s.mark)}><i {...stylex.props(s.dot)} /><i {...stylex.props(s.dot, s.dotPink)} /><i {...stylex.props(s.dot, s.dotPeach)} /></span>synthetic<span {...stylex.props(s.small)}>®</span></a>
        <nav aria-label="Navegação principal" {...stylex.props(s.nav)}>{navigation.map(item => {
          const active = section === (item.href.split('/')[1] || '');
          return <a key={item.href} href={item.href} aria-current={active ? 'page' : undefined} {...stylex.props(s.navLink, active && s.activeNav)}><Icon name={item.icon} />{item.label}</a>;
        })}</nav>
        <div {...stylex.props(s.sideBottom)}><p {...stylex.props(s.eyebrow)}>Seu espaço de simulação</p><p>Perfis consistentes.<br />Interações rastreáveis.</p><a href="/">Abrir laboratório clássico ↗</a></div>
      </aside>
      <main id="main" tabIndex={-1} {...stylex.props(s.main)}>
        <div {...stylex.props(s.topbar)}><span>WORKSPACE <span aria-hidden="true">/</span> <strong>Local</strong></span><span {...stylex.props(s.badge, data?.config.llm ? s.good : s.pink)}>{estudoFrete ? 'Loja de demonstração' : data ? data.config.llm ? 'Conversa disponível' : 'Modo manual disponível' : 'Conectando ao laboratório…'}</span></div>
        <div {...stylex.props(s.stack)}>{[{ state: profileCreation, label: 'perfil', href: '#/perfis/novo' }, { state: sessionCreation, label: 'sessão', href: '#/sessoes/nova' }].filter(item => item.state.pending || item.state.uncertain).map(item => <p key={item.label} role="status" {...stylex.props(s.notice)}>Criação de {item.label} {item.state.pending ? 'em andamento' : 'com resultado incerto'} · <a href={item.href} {...stylex.props(s.link)}>Acompanhar criação de {item.label} →</a></p>)}{Object.entries(drafts.drafts).filter(([, draft]) => draft.pending || draft.uncertain).map(([id, draft]) => <p key={id} role="status" {...stylex.props(s.notice)}>{draft.pending ? 'Envio em andamento' : 'Envio com resultado incerto'} · <a href={`#/sessoes/${id}`} {...stylex.props(s.link)}>Acompanhar sessão {id.slice(-6)} →</a></p>)}{estudoFrete ? <EstudoFrete /> : error ? <ErrorBox error={error} retry={() => setRevision(r => r + 1)} /> : !data ? <Loading /> : section === '' ? <Overview data={data} /> : section === 'perfis' ? <Profiles key={path} client={client} profiles={data.profiles} selectedId={path.split('/')[2]} creation={profileCreation} /> : section === 'sessoes' ? <Sessions client={client} profiles={data.profiles} sessions={data.sessions} sessionId={path.split('/')[2]} selectedProfile={selectedProfileId} config={data.config} drafts={drafts} creation={sessionCreation} /> : section === 'historico' ? <History client={client} sessions={data.sessions} sessionId={path.split('/')[2]} /> : <><PageHeading title="Página não encontrada" description="Este endereço não corresponde a uma área do workspace." /><LinkButton href="#/">Voltar ao início</LinkButton></>}</div>
      </main>
    </div>
  </div>;
}

function Overview({ data }: { data: HomeData }) {
  const latest = data.sessions[0];
  return <>
    <PageHeading title="Seu próximo ponto de partida." description="Crie um perfil, conduza uma interação e acompanhe o que muda." action={<LinkButton href="#/perfis">Explorar perfis <span aria-hidden="true">↗</span></LinkButton>} />
    <div {...stylex.props(s.grid)}>
      <section {...stylex.props(s.card, s.hero)}><p {...stylex.props(s.eyebrow)}>{latest ? 'Retome uma sessão' : 'Comece pelo perfil'}</p><div {...stylex.props(s.tight)}><h2 {...stylex.props(s.h1)}>{latest ? latest.persona_nome || 'Perfil indisponível' : 'Uma personalidade.\nNovas perspectivas.'}</h2><p>{latest ? `${latest.turnos} turno(s) · Criada em ${formatDate(latest.criada_em)}` : 'Defina quem participa antes de iniciar a conversa.'}</p></div><LinkButton href={latest ? `#/sessoes/${latest.id}` : '#/perfis'} light>{latest ? 'Abrir sessão' : 'Ver perfis'} <span aria-hidden="true">→</span></LinkButton></section>
      <div {...stylex.props(s.stack)}><section {...stylex.props(s.card, s.row, s.between)}><div {...stylex.props(s.tight)}><p {...stylex.props(s.muted)}>Perfis disponíveis</p><p {...stylex.props(s.metric)}>{data.profiles.length}</p></div><span aria-hidden="true" {...stylex.props(s.avatar)}><Icon name="profiles" /></span></section><section {...stylex.props(s.card, s.row, s.between)}><div {...stylex.props(s.tight)}><p {...stylex.props(s.muted)}>Sessões salvas</p><p {...stylex.props(s.metric)}>{data.sessions.length}</p></div><span aria-hidden="true" {...stylex.props(s.avatar)}><Icon name="sessions" /></span></section></div>
    </div>
    <section {...stylex.props(s.card, s.tight)}><div {...stylex.props(s.row, s.between)}><h2 {...stylex.props(s.h2)}>Sessões recentes</h2><span {...stylex.props(s.small, s.muted)}>Por data de criação</span></div>{!data.sessions.length ? <Empty title="Nenhuma sessão por aqui"><p>Suas interações aparecerão aqui assim que você iniciar uma sessão.</p></Empty> : <ul {...stylex.props(s.list)}>{data.sessions.slice(0, 4).map(session => <li key={session.id} {...stylex.props(s.listItem)}><div {...stylex.props(s.row)}><span aria-hidden="true" {...stylex.props(s.avatar)}>{(session.persona_nome || '?').slice(0, 1)}</span><div><a href={`#/sessoes/${session.id}`} {...stylex.props(s.link)}>{session.persona_nome || 'Perfil indisponível'}</a><p {...stylex.props(s.small, s.muted)}>Criada em {formatDate(session.criada_em)}</p></div></div><span {...stylex.props(s.badge)}>{session.turnos} turno(s)</span></li>)}</ul>}</section>
    <p {...stylex.props(s.small, s.muted)}>Simulações para explorar hipóteses. Os resultados descrevem este modelo e precisam ser confrontados com pesquisa com pessoas.</p>
  </>;
}
