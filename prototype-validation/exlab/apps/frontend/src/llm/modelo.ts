import type { Decisao, Entrada, Opcao } from './tipos';

export const modelo = 'onnx-community/Qwen2.5-0.5B-Instruct';
export const revisao = '22942cb7d7ba4cc81bb4673549ca4d4614469b5e';

export function mensagens({ perfil, tarefa, tela, historico }: Entrada) {
  const memoria = historico.map(({ antes, decisao, depois }) => ({
    escolha: antes.opcoes.find(o => o.id === decisao.acao)?.texto,
    expectativa: decisao.expectativa, resultado: depois,
  }));
  return [
    { role: 'system', content: 'Você é um cliente de uma loja. Responda em português, em primeira pessoa. Use só o texto da tela e a memória desta visita. Escolha um botão visível ou desistir. Diga em duas frases curtas o que o rótulo sugere e o que espera encontrar ou uma dúvida. Sem explicações.' },
    { role: 'user', content: [
      'Perfil: ' + perfil,
      ...(memoria.length ? ['Visita até agora: ' + JSON.stringify(memoria)] : []),
      'Tela atual: ' + tela.texto,
      'Opções: ' + [...tela.opcoes.map(o => o.texto), 'desistir'].join(' | '),
      'Tarefa: ' + tarefa,
    ].join('\n') },
  ];
}

type Pedido = {
  biblioteca: string; wasm: string; modelo: string; revisao: string;
  mensagens: ReturnType<typeof mensagens>; opcoes: Opcao[];
};
type Escolha = Pick<Decisao, 'percepcao' | 'expectativa' | 'acao'>;
type Evento = { progresso: string } | { erro: string } | { escolha: Escolha };

// Função autônoma serializada como Worker. Reutiliza apenas os pesos e o tokenizador.
// Cada generate começa com um contexto novo, sem cache de diálogo entre decisões.
function executarModelo() {
  const enviar = (evento: Evento) => self.postMessage(evento);
  const progresso = (texto: string) => enviar({ progresso: texto });
  async function carregar({ biblioteca, wasm, modelo, revisao }: Pedido) {
    const t = await import(/* @vite-ignore */ biblioteca);
    t.env.allowLocalModels = false;
    t.env.backends.onnx.wasm.numThreads = 1;
    t.env.backends.onnx.wasm.wasmPaths = wasm;
    let anterior = 0;
    return t.pipeline('text-generation', modelo, {
      revision: revisao, device: 'wasm', dtype: 'q8',
      progress_callback: (e: { file: string; status: string; loaded: number }) => {
        if (e.file !== 'onnx/model_quantized.onnx') return;
        if (e.status === 'download') progresso('Carregando pesos locais ou baixando 512 MB…');
        if (e.status === 'progress' && e.loaded - anterior >= 10_000_000) {
          anterior = e.loaded;
          progresso('Carregando modelo · ' + Math.floor(anterior / 1e6) + ' MB');
        }
        if (e.status === 'done') progresso('Preparando o modelo na CPU…');
      },
    });
  }
  let motor: Awaited<ReturnType<typeof carregar>>;
  self.onmessage = async ({ data }: MessageEvent<Pedido>) => {
    let etapa = 'carregar o modelo. Confira o servidor local da prévia, a conexão e o suporte a WebAssembly SIMD';
    try {
      motor ??= await carregar(data);
      etapa = 'gerar uma decisão na CPU';
      progresso('Inferência local · ' + data.modelo + ' · ' + data.revisao.slice(0, 8));
      const tok = motor.tokenizer;
      const codificar = (s: string): number[] => tok.encode(s, { add_special_tokens: false });
      const ler = (ids: number[]): string => tok.decode(ids, { skip_special_tokens: true });
      const prompt = tok.apply_chat_template(data.mensagens, { tokenize: false, add_generation_prompt: true });
      const entrada = tok(prompt + 'Minha escolha é «', { add_special_tokens: false });
      const tamanho = entrada.input_ids.dims[1];
      const opcoes = [...data.opcoes, { id: 'desistir', texto: 'desistir' }];
      const caminhos = opcoes.map(o => ({ ...o, tokens: codificar(o.texto + '»') }));
      const primeiro = codificar('. Esse texto me parece');
      const segundo = codificar('\nEspero encontrar');
      const eos = tok.eos_token_id;
      let acao = '';
      let rotulo = '';
      let posicao = 0;
      let percepcao = '';
      let expectativa = '';
      type Scores = { data: Float32Array };
      // Gramática de saída. Dentro das alternativas preserva os logits originais
      // (pontuações do modelo). Nunca ordena as opções nem pontua palavras da tarefa.
      function limitar(ids: bigint[][], logits: Scores) {
        const gerados = ids[0].slice(tamanho).map(Number);
        const permitir = (tokens: number[]) => {
          const valores = tokens.map(i => logits.data[i]);
          if (!valores.some(Number.isFinite)) throw new Error('Sem token permitido');
          logits.data.fill(-Infinity);
          tokens.forEach((t, i) => { logits.data[t] = valores[i]; });
          return logits;
        };
        if (!acao) {
          const possiveis = caminhos.filter(c => gerados.every((v, i) => v === c.tokens[i]));
          const completa = possiveis.find(c => c.tokens.length === gerados.length);
          if (!completa) return permitir(possiveis.map(c => c.tokens[gerados.length]));
          acao = completa.id;
          rotulo = ler(gerados);
          posicao = gerados.length;
        }
        const prefixo = percepcao ? segundo : primeiro;
        if (gerados.length < posicao + prefixo.length) return permitir([prefixo[gerados.length - posicao]]);
        if (gerados.length === posicao + prefixo.length) return logits;
        const texto = ler(gerados.slice(posicao + prefixo.length));
        if (/[.!?\n]/.test(texto)) {
          const frase = texto.split('\n')[0].trim();
          if (!frase || !/\p{L}/u.test(frase)) throw new Error('Frase vazia');
          if (!percepcao) {
            percepcao = '«' + rotulo + '. Esse texto me parece ' + frase;
            posicao = gerados.length;
            return permitir([segundo[0]]);
          }
          expectativa = 'Espero encontrar ' + frase;
          return permitir([eos]);
        }
        return logits;
      }
      await motor.model.generate({
        ...entrada, max_new_tokens: 90, do_sample: false, repetition_penalty: 1,
        logits_processor: [limitar],
      });
      if (!acao || !percepcao || !expectativa) {
        enviar({ erro: 'O modelo não completou os três campos da decisão.' });
        return;
      }
      enviar({ escolha: { acao, percepcao, expectativa } });
    } catch {
      enviar({ erro: 'Não foi possível ' + etapa + '.' });
    }
  };
}

let instancia: Worker | undefined;
let ocupado = false;

export async function decidir(entrada: Entrada, sinal: AbortSignal, progresso: (texto: string) => void): Promise<Decisao> {
  sinal.throwIfAborted();
  if (ocupado) throw new Error('Há uma inferência em andamento.');
  const opcoes = entrada.tela.opcoes;
  if (!opcoes.length || opcoes.some(o => !o.id || !o.texto.trim() || o.id === 'desistir' || o.texto.includes('»'))
      || new Set(opcoes.map(o => o.id)).size !== opcoes.length
      || new Set(opcoes.map(o => o.texto.toLowerCase()).concat('desistir')).size !== opcoes.length + 1) {
    throw new Error('As opções precisam de identificadores e rótulos únicos.');
  }
  if (!instancia) {
    progresso('Carregando Transformers.js 3.7.6 e ' + modelo + '…');
    sinal.throwIfAborted();
    const url = URL.createObjectURL(new Blob(['(' + executarModelo.toString() + ')()'], { type: 'text/javascript' }));
    try { instancia = new Worker(url, { type: 'module' }); }
    finally { URL.revokeObjectURL(url); }
  }
  const worker = instancia;
  ocupado = true;
  let limpar = () => {};
  try {
    return await new Promise<Decisao>((resolve, reject) => {
      const cancelar = () => reject(sinal.reason);
      const tempo = setTimeout(() => reject(new Error('A inferência local excedeu cinco minutos.')), 300_000);
      sinal.addEventListener('abort', cancelar, { once: true });
      worker.onerror = () => reject(new Error('Não foi possível iniciar ou manter o modelo no navegador.'));
      worker.onmessage = ({ data }: MessageEvent<Evento>) => {
        if ('progresso' in data) progresso(data.progresso);
        else if ('erro' in data) reject(new Error(data.erro));
        else if (data.escolha.acao !== 'desistir' && !opcoes.some(o => o.id === data.escolha.acao)) {
          reject(new Error('O modelo selecionou uma ação indisponível.'));
        } else resolve({ ...data.escolha, modelo, revisao });
      };
      limpar = () => {
        clearTimeout(tempo);
        sinal.removeEventListener('abort', cancelar);
        worker.onmessage = worker.onerror = null;
      };
      const base = new URL('./runtime/', document.baseURI);
      worker.postMessage({
        biblioteca: new URL('transformers/transformers.min.js', base).href,
        wasm: new URL('onnx/', base).href,
        modelo, revisao, opcoes, mensagens: mensagens(entrada),
      } satisfies Pedido);
    });
  } catch (erro) {
    worker.terminate();
    instancia = undefined;
    throw erro;
  } finally {
    limpar();
    ocupado = false;
  }
}
