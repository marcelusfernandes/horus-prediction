import type { Decisao, Entrada, Passo, Resultado, Tela } from './tipos';

export const limiteTurnos = 6;
export type Decidir = (entrada: Entrada, sinal: AbortSignal, progresso: (texto: string) => void) => Promise<Decisao>;

function textoLimpo(texto: string) {
  return texto.replace(/\s+/g, ' ').trim();
}

function visivel(elemento: HTMLElement) {
  if (!elemento.isConnected) return false;
  const janela = elemento.ownerDocument.defaultView;
  if (!janela) return false;
  for (let atual: HTMLElement | null = elemento; atual; atual = atual.parentElement) {
    if (atual.matches('script, style, template, [hidden]')) return false;
    const { display, visibility, opacity, contentVisibility } = janela.getComputedStyle(atual);
    if (display === 'none' || visibility === 'hidden' || visibility === 'collapse'
        || opacity === '0' || contentVisibility === 'hidden') return false;
  }
  return true;
}

function textoVisivel(raiz: HTMLElement) {
  const arvore = raiz.ownerDocument.createTreeWalker(raiz, NodeFilter.SHOW_TEXT);
  const partes: string[] = [];
  for (let no = arvore.nextNode(); no; no = arvore.nextNode()) {
    if (no.parentElement && visivel(no.parentElement)) partes.push(no.textContent ?? '');
  }
  return textoLimpo(partes.join(' '));
}

function observar(raiz: HTMLElement, turno: number) {
  const mapa = new Map<string, HTMLButtonElement>();
  const opcoes: Tela['opcoes'] = [];
  for (const botao of raiz.querySelectorAll<HTMLButtonElement>('button[type="button"]')) {
    if (botao.matches(':disabled') || botao.closest('[inert], [aria-disabled="true"]') || !visivel(botao)
        || botao.ownerDocument.defaultView?.getComputedStyle(botao).pointerEvents === 'none') continue;
    const texto = textoVisivel(botao);
    if (!texto) continue;
    const id = `b${(turno * 31 + mapa.size).toString(36)}`;
    mapa.set(id, botao);
    opcoes.push({ id, texto });
  }
  return { tela: { texto: textoVisivel(raiz), opcoes }, mapa };
}

function cotacaoVisivel(raiz: HTMLElement, regiao: string) {
  for (const saida of raiz.querySelectorAll('output')) {
    if (!visivel(saida)) continue;
    const texto = textoVisivel(saida);
    const cotacao = /^Frete para (.+?)\s*[—–-]\s*R\$\s*\d{1,3}(?:\.\d{3})*,\d{2}$/i.exec(texto);
    if (cotacao?.[1].localeCompare(regiao.trim(), 'pt-BR', { sensitivity: 'accent' }) === 0) return texto;
  }
}

export async function executarVariante({ raiz, variante, perfil, tarefa, regiao, decidir, sinal, progresso, aoPasso }: {
  raiz: HTMLElement;
  variante: Resultado['variante'];
  perfil: string;
  tarefa: string;
  regiao: string;
  decidir: Decidir;
  sinal: AbortSignal;
  progresso: (texto: string) => void;
  aoPasso: (passo: Passo) => void;
}): Promise<Resultado> {
  const passos: Passo[] = [];
  const concluir = (status: Resultado['status'], motivo: string): Resultado => ({ variante, passos, status, motivo });
  try {
    for (let turno = 0; turno < limiteTurnos; turno++) {
      sinal.throwIfAborted();
      if (!visivel(raiz) || !raiz.childElementCount) return concluir('erro', 'A loja deixou de estar visível.');
      const { tela: antes, mapa } = observar(raiz, turno);
      if (!mapa.size) return concluir('desistencia', 'A loja ficou sem ações visíveis e o frete da região não foi confirmado.');
      const decisao = await decidir({ perfil, tarefa, tela: antes, historico: passos.slice() }, sinal, progresso);
      sinal.throwIfAborted();
      const registrar = (depois: string) => {
        const passo = { antes, decisao, depois };
        passos.push(passo);
        aoPasso(passo);
      };
      if (decisao.acao === 'desistir') {
        registrar('O modelo encerrou a tentativa sem clicar.');
        return concluir('desistencia', 'O modelo decidiu desistir.');
      }
      const botao = mapa.get(decisao.acao);
      const atual = observar(raiz, turno);
      if (!botao || atual.mapa.get(decisao.acao) !== botao || JSON.stringify(atual.tela) !== JSON.stringify(antes)) {
        registrar('O clique foi recusado porque a opção não estava disponível na tela observada.');
        return concluir('erro', 'O modelo indicou uma opção indisponível ou a tela mudou durante a decisão.');
      }
      const anterior = cotacaoVisivel(raiz, regiao);
      botao.click();
      const evidencia = cotacaoVisivel(raiz, regiao);
      registrar(textoVisivel(raiz));
      if (evidencia && evidencia !== anterior) return concluir('sucesso', evidencia);
    }
    return concluir('desistencia', `A sessão atingiu o limite de ${limiteTurnos} turnos sem confirmar o frete da região.`);
  } catch (erro) {
    if (sinal.aborted) return concluir('desistencia', 'Execução interrompida.');
    return concluir('erro', erro instanceof Error ? erro.message : 'Falha durante a decisão ou a navegação.');
  }
}
