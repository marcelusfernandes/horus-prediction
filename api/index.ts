import { createServer, type ServerResponse } from 'node:http';
import { randomBytes, createHash, timingSafeEqual } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { sortear, instrumentar } from './motor/personalidade.mjs';
import { criarMotor, estudar, validar } from './motor/estudo.mjs';
import { estudarExlab, validarExlab } from './motor/exlab.mjs';
import { pesquisa, plano, type Membro } from './pesquisa.ts';
import { arquivos, descricaoPHB, serializar } from './arquivo.mjs';
import { resumoEstudo } from '../shared/dados.mjs';

type Evento = { tipo: string; [nome: string]: unknown };
type Config = {
  origem: string;
  pasta: string;
  senha?: string;
  equipe?: (Membro & { codigo: string })[];
  chave: string;
  limite: number;
  exlab?: string;
  estaticos?: string;
};
type Pedido = {
  url: string;
  quantidade: number;
  turnos: number;
  perfis: string;
  regioes: string;
  nomeEstudo?: string;
  exlab?: boolean;
  arquivar?: boolean;
  semente?: string;
  faixaDigitalizacao?: string[];
};
type Estudo = ReturnType<typeof validar> & {
  janela?: boolean;
  semente?: string;
  faixaDigitalizacao?: string[];
};
const motorId = createHash('sha256');
for (const nome of [
  'personalidade.mjs',
  'personalidade.py',
  'phb/engine_v3.py',
  'phb/config_v3_ideal.json',
  'phb/run_turn.py',
  'visual.mjs',
  'exlab.mjs',
  'estudo.mjs',
  'paginas.mjs',
  'janela.sh',
])
  motorId.update(readFileSync(new URL('./motor/' + nome, import.meta.url)));
const versaoMotor = motorId.digest('hex');
const hash = (s: string) => createHash('sha256').update(s).digest();
const mime: Record<string, string> = {
  html: 'text/html; charset=utf-8',
  js: 'text/javascript',
  css: 'text/css',
  woff2: 'font/woff2',
};
const json = (res: ServerResponse, status: number, obj: unknown) =>
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' }).end(JSON.stringify(obj));

export function servidor(c: Config, executar = estudarExlab) {
  const equipe = c.equipe ?? [{ nome: 'Equipe', papel: 'revisao', codigo: c.senha }];
  if (
    !Array.isArray(equipe) ||
    !equipe.length ||
    equipe.some(
      (m) =>
        !m ||
        typeof m.codigo !== 'string' ||
        !m.codigo ||
        typeof m.nome !== 'string' ||
        !m.nome.trim() ||
        !['pesquisa', 'leitura', 'revisao'].includes(m.papel),
    ) ||
    new Set(equipe.map((m) => m.codigo)).size !== equipe.length ||
    new Set(equipe.map((m) => m.nome)).size !== equipe.length ||
    !c.chave ||
    !c.pasta ||
    !Number.isSafeInteger(c.limite) ||
    c.limite < 1 ||
    !c.origem?.startsWith('https://') ||
    new URL(c.origem).origin !== c.origem
  )
    throw Error('Confira a configuração do servidor.');
  mkdirSync(c.pasta, { recursive: true, mode: 0o700 });
  const motor = criarMotor(join(c.pasta, 'uso-url.jsonl'), c.chave, fetch, c.limite);
  const documentos = arquivos(join(c.pasta, 'relatorios-horus'));
  const acervo = pesquisa(join(c.pasta, 'pesquisa'), documentos.ler);
  const site = new Map<string, Buffer>();
  if (c.estaticos) {
    for (const nome of readdirSync(c.estaticos))
      if (/^[a-z0-9_-]+\.(woff2|css|js|html)$/i.test(nome))
        site.set('/' + nome, readFileSync(join(c.estaticos, nome)));
    if (!site.has('/index.html')) throw Error('Compile a interface antes de iniciar.');
  }
  const sessoes = new Map<string, { ate: number; membro: Membro }>(),
    falhas: number[] = [];
  const resumos = new Map<string, ReturnType<typeof resumoEstudo>>();
  let ocupado = false;
  function historico() {
    const ids = documentos.listar();
    for (const id of resumos.keys()) if (!ids.includes(id)) resumos.delete(id);
    const estudos = [];
    let indisponiveis = 0;
    for (const id of ids) {
      try {
        const resumo = resumos.get(id) ?? resumoEstudo(id, documentos.ler(id));
        if (resumo.concluido) resumos.set(id, resumo);
        estudos.push(resumo);
      } catch {
        indisponiveis++;
      }
    }
    return { estudos, indisponiveis };
  }
  return createServer(async (req, res) => {
    const path = req.url?.split('?')[0] || '/';
    const erro = (n: number, msg: string) => json(res, n, { erro: msg });
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src data:; font-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'",
    );
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (req.headers.host !== '127.0.0.1:' + req.socket.localPort) return erro(403, 'Host inválido.');
    if (req.method === 'GET' || req.method === 'HEAD') {
      const nome = path === '/' ? '/index.html' : path,
        arquivo = site.get(nome);
      if (!arquivo) return erro(404, 'Página indisponível.');
      return res.writeHead(200, { 'content-type': mime[nome.split('.').at(-1)!] }).end(arquivo);
    }
    if (
      req.method !== 'POST' ||
      req.headers.origin !== c.origem ||
      req.headers['content-type'] !== 'application/json'
    )
      return erro(403, 'Origem inválida.');
    let d: Pedido & Record<string, unknown> & { id?: string; senha?: string };
    try {
      let corpo = '';
      req.setEncoding('utf8');
      for await (const parte of req) {
        corpo += parte;
        if (corpo.length > 7000) throw Error();
      }
      d = JSON.parse(corpo);
      if (!d || typeof d !== 'object' || Array.isArray(d)) throw Error();
    } catch {
      return erro(400, 'Dados inválidos.');
    }
    const agora = Date.now();
    for (const [id, { ate }] of sessoes) if (ate <= agora) sessoes.delete(id);
    while (falhas.length && falhas[0] < agora - 60000) falhas.shift();
    const sid = req.headers.cookie?.match(/(?:^|; *)__Host-horus=([a-f0-9]{64})(?:;|$)/)?.[1];
    if (path === '/api/entrar') {
      if (falhas.length >= 8) return erro(429, 'Aguarde um minuto antes de tentar novamente.');
      const codigo = hash(typeof d.senha === 'string' ? d.senha : '');
      const [conta] = equipe.filter((m) => timingSafeEqual(codigo, hash(m.codigo!)));
      if (!conta) {
        falhas.push(agora);
        return erro(401, 'Senha incorreta.');
      }
      if (sessoes.size >= 15) sessoes.delete(sessoes.keys().next().value!);
      const id = randomBytes(32).toString('hex');
      const membro: Membro = { nome: conta.nome, papel: conta.papel };
      sessoes.set(id, { ate: agora + 7200000, membro });
      res.setHeader(
        'Set-Cookie',
        '__Host-horus=' + id + '; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=7200',
      );
      return json(res, 200, { ...motor.saldo(), membro });
    }
    if (!sid || !sessoes.has(sid)) return erro(401, 'Entre no Horus para continuar.');
    const { membro } = sessoes.get(sid)!;
    if (path === '/api/sair') {
      sessoes.delete(sid);
      res.setHeader('Set-Cookie', '__Host-horus=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0');
      return json(res, 200, {});
    }
    if (path === '/api/saldo') return json(res, 200, { ...motor.saldo(), membro });
    if (path === '/api/estudos') {
      try {
        return json(res, 200, { ...historico(), registros: acervo.listar() });
      } catch {
        return erro(503, 'Histórico indisponível.');
      }
    }
    if (path === '/api/documento') {
      try {
        return json(res, 200, documentos.ler(d.id));
      } catch {
        return erro(404, 'Relatório indisponível.');
      }
    }
    if (path === '/api/revisoes') {
      if (typeof d.id !== 'string') return erro(400, 'Estudo inválido.');
      return json(res, 200, acervo.historico(d.id));
    }
    if (membro.papel === 'leitura') return erro(403, 'Acesso somente para leitura.');
    if (path === '/api/rascunho' || path === '/api/achado') {
      if (path === '/api/achado' && (!d.id || typeof d.id !== 'string')) return erro(400, 'Estudo inválido.');
      try {
        const r = acervo.gravar(d, membro, path === '/api/achado' ? d.id : undefined);
        if (r === 409)
          return erro(
            409,
            path === '/api/achado'
              ? 'Aguarde o fim da participação e reabra o estudo para conferir a versão atual.'
              : 'O rascunho mudou. Reabra a versão atual antes de editar.',
          );
        if (r === 403) return erro(403, 'Apenas revisores podem alterar a validação.');
        return json(res, 200, r);
      } catch (e) {
        if (e instanceof Error && 'code' in e && e.code !== 'ENOENT')
          return erro(503, 'Não foi possível salvar.');
        return erro(400, 'Confira os campos e a decisão de origem. Não inclua links nem credenciais.');
      }
    }
    if (path === '/api/previa') {
      try {
        const amostra: Estudo = validar({ ...d, url: 'https://example.org/', tarefa: 'Prévia local' });
        sortear(amostra, d.semente, d.faixaDigitalizacao);
        return json(res, 200, { pessoas: amostra.pessoas, semente: amostra.semente });
      } catch {
        return erro(400, 'Confira os perfis, as regiões, o código e a quantidade de personas.');
      }
    }
    if (path !== '/api/estudo') return erro(404, 'Rota desconhecida.');
    if (ocupado) return erro(409, 'Há um estudo em andamento.');
    if (
      d.nomeEstudo != null &&
      (typeof d.nomeEstudo !== 'string' ||
        d.nomeEstudo.length > 80 ||
        /https?:|exlab\.tech|[\r\n]/i.test(d.nomeEstudo))
    )
      return erro(400, 'Use um nome de até 80 caracteres sem links.');
    if (d.exlab !== undefined && typeof d.exlab !== 'boolean') return erro(400, 'Modo de estudo inválido.');
    const bots = d.exlab === true;
    if (bots && !c.exlab) return erro(503, 'Acesso sintético indisponível.');
    let estudo: Estudo, contexto: ReturnType<typeof plano>;
    try {
      contexto = plano(d);
    } catch {
      return erro(400, 'Confira o plano e retire links e credenciais.');
    }
    try {
      estudo = bots ? validarExlab(d) : validar(d);
      sortear(estudo, d.semente, d.faixaDigitalizacao);
    } catch (e) {
      return erro(
        400,
        e instanceof Error && e.constructor === Error ? e.message : 'Confira os dados do estudo.',
      );
    }
    if (!bots && /^(www\.)?exlab\.tech\.?$/i.test(new URL(estudo.url).hostname))
      return erro(400, 'Use o convite do Exlab e confirme o aceite.');
    if (estudo.pessoas.length * estudo.turnos * 2 > motor.saldo().restam)
      return erro(429, 'Saldo insuficiente. Reduza a quantidade de personas ou de decisões.');
    ocupado = true;
    const ac = new AbortController();
    res.once('close', () => ac.abort());
    const execucao = Date.now() + '-' + randomBytes(8).toString('hex');
    const privado = bots ? new URL(estudo.url).pathname.split('/')[2] : null;
    let salvar =
      d.arquivar === true
        ? documentos.documento(execucao, {
            ...d,
            ...contexto,
            faixaDigitalizacao: estudo.faixaDigitalizacao,
            url: estudo.url,
            tarefa: estudo.tarefa,
          })
        : null;
    const enviar = (evento: Evento) => {
      const e = { ...evento };
      // Classificações independentes da redação e da ocultação do convite.
      if (e.tipo === 'fim' && typeof e.motivo === 'string') {
        e.interrompido = e.motivo.startsWith('Interrompido');
        e.pediuAjuda = e.motivo.startsWith('Pediu ajuda');
      }
      if (salvar)
        try {
          salvar(e);
        } catch {
          salvar = null;
        }
      if (e.tipo === 'concluido') e.arquivado = !!salvar;
      if (!res.destroyed) res.write(serializar(e, privado) + '\n');
    };
    res.writeHead(200, { 'Content-Type': 'application/x-ndjson; charset=utf-8', 'X-Accel-Buffering': 'no' });
    try {
      const agente = instrumentar(motor, estudo.pessoas, (e?: Evento) => {
        if (e) enviar(e);
      });
      enviar({
        tipo: 'inicio',
        execucao,
        autor: membro.nome,
        versaoMotor,
        semente: estudo.semente,
        phb: descricaoPHB,
        formato: 'horus-3',
        navegador: bots
          ? estudo.janela
            ? 'Playwright · Chromium com janela'
            : 'Playwright · Chromium sem janela'
          : 'HTML',
        modelo: 'google/gemini-4-carbon',
        ...motor.saldo(),
      });
      if (bots) await executar(estudo, agente, ac.signal, enviar, c.exlab);
      else await estudar(estudo, agente, ac.signal, enviar);
      enviar({ tipo: 'concluido', ...motor.saldo() });
    } catch {
      enviar({ tipo: 'erro', texto: 'Estudo interrompido.' });
    } finally {
      ocupado = false;
      res.end();
    }
  });
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const env = process.env;
  const app = servidor({
    origem: env.HORUS_PUBLICO!,
    senha: env.HORUS_ACCESS_CODE,
    equipe: env.HORUS_EQUIPE ? JSON.parse(env.HORUS_EQUIPE) : undefined,
    chave: env.OPENROUTER_API_KEY!,
    exlab: env.EXLAB_SINTETICO,
    limite: Number(env.HORUS_LIMITE_CHAMADAS),
    pasta: env.HORUS_DADOS!,
    estaticos: resolve('dist'),
  });
  app.listen(Number(env.HORUS_PORTA || 44852), '127.0.0.1');
}
