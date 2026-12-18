// O cliente informa apenas observações da loja de demonstração. Não há proxy de prompts.
import { appendFileSync, existsSync, readFileSync } from 'node:fs';

const modelo = 'google/gemini-4-carbon';
const regioes = ['Norte', 'Nordeste', 'Centro-Oeste', 'Sudeste', 'Sul'];
const perfis = [
  'Você está fazendo uma compra para sua própria casa.',
  'Você está comprando um presente e tem pouco tempo.',
  'Você está fazendo sua primeira compra online e quer evitar custos surpresa.',
];
const inicio = 'Loja de demonstração · Valores fictícios Caderno de viagem · A5 ';
const texto = [
  'Consulte os custos de entrega.',
  'Entrega padrão. O frete varia por região e pode ser consultado sem cadastro ou compra.',
  'Escolha a região de entrega para consultar o frete.',
];

function validar(entrada) {
  const { perfil, tarefa, tela, anteriores } = entrada ?? {};
  if (!entrada || Object.keys(entrada).length !== 4 || !tela || Object.keys(tela).length !== 2) return false;
  if (!perfis.includes(perfil) || !regioes.some(r => tarefa === 'Consulte o valor do frete para o ' + r + '.')) return false;
  if (!Array.isArray(anteriores) || anteriores.length > 2 || !Array.isArray(tela?.opcoes)) return false;
  return [['Calcular frete', 'Condições de entrega'], ['Ver opções', 'Ver detalhes']].some(([a,b]) => {
    const caminho = JSON.stringify(anteriores);
    const etapa = caminho === '[]' ? 0 : caminho === JSON.stringify([b]) ? 1 :
      [JSON.stringify([a]), JSON.stringify([b,a])].includes(caminho) ? 2 : -1;
    const opcoes = [[a,b], [a], regioes][etapa];
    return opcoes && tela.texto === inicio + texto[etapa] + ' ' + opcoes.join(' ')
      && JSON.stringify(tela.opcoes) === JSON.stringify(opcoes);
  });
}

export function pedido(entrada) {
  if (!validar(entrada)) return null;
  const { perfil, tarefa, tela, anteriores } = entrada;
  const opcoes = [...tela.opcoes, 'desistir'];
  return {
    model: modelo,
    provider: { max_price: { prompt: 4, completion: 20, request: 0 } },
    max_tokens: 580, reasoning: { effort: "minimal", exclude: true },
    messages: [
      { role: 'system', content: 'Você é um cliente brasileiro em uma loja online. Fale em primeira pessoa, com naturalidade. Use apenas o que vê na tela e sua visita até aqui. Registre uma impressão concreta sobre um rótulo visível, uma expectativa ou dúvida distinta e escolha sua próxima ação, inclusive desistir se quiser. Não antecipe o que acontece após clicar, nem invente preços ou informações ausentes. Use a ferramenta agir uma vez.' },
      { role: 'user', content: JSON.stringify({ perfil, tarefa, cliquesAnteriores: anteriores, tela }) },
    ],
    tools: [{ type: 'function', function: {
      name: 'agir', description: 'Registra a impressão e a próxima ação do participante.',
      parameters: { type: 'object', additionalProperties: false, properties: {
        percepcao: { type:'string', description:'Uma frase em português citando um rótulo atual e o que entendi dele.' },
        expectativa: { type:'string', description:'Em uma frase em português, o que ainda não sei ou espero encontrar.' },
        acao: { type:'string', enum:opcoes, description:'Um rótulo exato desta tela ou desistir.' },
      }, required:['percepcao','expectativa','acao'] },
    }}],
    tool_choice: 'required',
  };
}

export function interpretar(dados, opcoes) {
  const chamadas = dados?.choices?.[0]?.message?.tool_calls;
  if (dados?.model !== modelo || !Number.isFinite(dados.usage?.cost) || dados.usage.cost < 0 || chamadas?.length !== 1 ||
      chamadas[0].function?.name !== 'agir') throw Error('Resposta inesperada');
  const { acao, percepcao, expectativa } = JSON.parse(chamadas[0].function.arguments);
  if (![...opcoes,'desistir'].includes(acao) ||
      ![percepcao,expectativa].every(s => typeof s === 'string' && s.trim() && s.length <= 700))
    throw Error('Decisão inválida');
  return { acao, percepcao, expectativa, modelo: dados.model, custo: dados.usage.cost, provedor: dados.provider ?? 'OpenRouter', instante: new Date().toISOString() };
}

export function criarRota({ origem, chave, registro, chamar = fetch }) {
  let ocupado = false;
  const eventos = registro && existsSync(registro)
    ? readFileSync(registro,'utf8').trim().split('\n').filter(Boolean).map(l => JSON.parse(l)) : [];
  let chamadas = eventos.filter(e => e.tipo === 'inicio').length;
  let custo = eventos.reduce((v,e)=>v+(e.decisao?.custo ?? 0),0);
  const gravar = evento => appendFileSync(registro,JSON.stringify(evento)+'\n',{mode:0o600});

  return async function decidir(req,res) {
    res.setHeader('Cache-Control','no-store');
    res.setHeader('Content-Type','application/json; charset=utf-8');
    const enviar = (status, corpo) => res.writeHead(status).end(JSON.stringify(corpo));
    if (req.method !== 'POST') return enviar(405,{ erro:'Método inválido.' });
    if (req.headers.origin !== origem || 'http://' + req.headers.host !== origem ||
        Object.keys(req.headers).some(k => k === 'forwarded' || k.startsWith('x-forwarded-')) || req.headers['content-type'] !== 'application/json' ||
        req.headers['x-horus'] !== 'estudo') return enviar(403,{ erro:'Origem inválida.' });
    if (!chave || !registro) return enviar(503,{ erro:'OpenRouter não configurado.' });
    let entrada, corpo = '';
    try {
      req.setEncoding('utf8');
      for await (const parte of req) {
        corpo += parte;
        if (corpo.length > 2400) return enviar(413,{erro:'Entrada muito longa.'});
      }
      entrada = JSON.parse(corpo);
      if (!pedido(entrada)) throw Error();
    } catch { return enviar(400,{erro:'A tela ou o estudo não corresponde à demonstração.'}); }
    // Orçamento conservador por chamada. Sem tentativas ou renovações automáticas.
    if (ocupado || chamadas >= 8 || custo > 0.18)
      return enviar(429,{erro:'Servidor ocupado ou limite deste teste atingido.'});
    chamadas++;
    try { gravar({tipo:'inicio',numero:chamadas}); }
    catch { return enviar(500,{erro:'Registro de uso indisponível.'}); }
    ocupado = true;
    const controle = new AbortController();
    res.once('close', () => controle.abort());
    try {
      const resposta = await chamar('https://openrouter.ai/api/v1/chat/completions', {
        method:'POST', redirect:'error',
        headers:{ Authorization:'Bearer '+chave, 'Content-Type':'application/json' },
        body:JSON.stringify(pedido(entrada)),
        signal: AbortSignal.any([controle.signal, AbortSignal.timeout(65000)]),
      });
      if (!resposta.ok) {
        const erro = await resposta.json().catch(() => ({}));
        const politica = String(erro?.error?.message ?? '').includes('ZDR violation');
        if (politica) return enviar(403,{erro:'Retenção zero de dados impediu o uso do Gemini 4 Carbon.'});
        return enviar(503,{ erro: resposta.status === 429 ? 'Limite temporário do OpenRouter. Tente mais tarde.' :
          'Modelo indisponível no OpenRouter ('+resposta.status+').' });
      }
      const decisao = interpretar(await resposta.json(),entrada.tela.opcoes);
      custo += decisao.custo;
      gravar({tipo:'resposta',numero:chamadas,entrada,decisao});
      return enviar(200,decisao);
    } catch {
      if (!res.destroyed) enviar(502,{erro:'Não foi possível validar a decisão do OpenRouter. Nenhum clique foi executado neste turno.'});
    } finally { ocupado = false; }
  };
}
