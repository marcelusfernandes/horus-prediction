import { perfis, regioes } from './exemplo';
import { prioridadeDoPerfil } from './geracao';
import { montarLoja } from './loja';
import type { Estudo, Participante, Passo, Resultado } from './tipos';

const limite = 6;
const ocupadas = new WeakSet<HTMLElement>();

// Gramática limitada à consulta regional. Nunca executar instruções livres da tarefa.
function consultaDeFrete(tarefa: string) {
  const texto = tarefa.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ').trim().replace(/[.!?]$/, '')
    .replace(/,? sem (?:comprar|(?:realizar |fazer |finalizar |concluir )?(?:(?:uma|a) )?compra)$/, '');
  const pedido = texto
    .replace(/^(?:descubra|descobrir|encontre|encontrar|consulte|consultar|calcule|calcular|verifique|verificar|ver|saiba|saber|qual e|qual) /, '')
    .replace(/^(?:(?:o )?(?:valor|custo|preco) do |quanto custa |quanto e )/, '');
  return /^(?:o )?frete(?: (?:para|pra|na|da|por) (?:(?:a|sua|minha|cada|a sua|a minha|a respectiva) )?regiao(?: do participante)?)?$/.test(pedido);
}

function visivel(el: HTMLElement) {
  if (!el.isConnected || el.closest('[hidden], [inert], [aria-hidden="true"]')) return false;
  if (el.checkVisibility && !el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return false;
  for (let atual: HTMLElement | null = el; atual; atual = atual.parentElement) {
    const css = el.ownerDocument.defaultView!.getComputedStyle(atual);
    if (css.display === 'none' || css.visibility !== 'visible' || css.opacity === '0'
      || css.contentVisibility === 'hidden' || css.pointerEvents === 'none') return false;
  }
  return true;
}

function aguardar(sinal: AbortSignal) {
  return new Promise<void>(resolve => {
    const timer = setTimeout(terminar, 360);
    function terminar() {
      clearTimeout(timer);
      sinal.removeEventListener('abort', terminar);
      resolve();
    }
    sinal.addEventListener('abort', terminar, { once: true });
  });
}

export async function navegar(
  raiz: HTMLElement, participante: Participante, estudo: Estudo,
  aoPasso: (p: Passo) => void, sinal: AbortSignal,
): Promise<Resultado> {
  const passos: Passo[] = [];
  const concluir = (status: Resultado['status'], motivo: string): Resultado =>
    ({ participante, passos, status, motivo });
  const cancelar = () => concluir('desistencia', 'Sessão interrompida durante a consulta.');
  const { perfil, regiao } = participante;
  if (sinal.aborted) return cancelar();
  if (estudo.url !== 'demo://loja') return concluir('erro', 'Somente demo://loja está disponível.');
  if (!consultaDeFrete(estudo.tarefa)) return concluir('erro', 'Tarefa fora do escopo. Consulte o valor do frete para sua região sem comprar.');
  if (!perfis.includes(perfil) || !estudo.perfis.includes(perfil)
      || !regioes.includes(regiao) || !estudo.regioes.includes(regiao)) {
    return concluir('erro', 'Perfil ou região indisponível neste estudo.');
  }
  if (ocupadas.has(raiz) || raiz.childNodes.length || !visivel(raiz)) {
    return concluir('erro', 'A sessão precisa de uma área própria, vazia e visível.');
  }

  ocupadas.add(raiz);
  try {
    // Hipótese de preferência dos arquétipos do Horus. Nenhuma transição de estado PHB.
    const conferir = prioridadeDoPerfil(perfil) === 'condicoes';
    const { vitrine, controles } = montarLoja(raiz);
    let tela = vitrine.querySelector('p');
    while (passos.length < limite) {
      await aguardar(sinal);
      if (sinal.aborted) return cancelar();
      if (vitrine.parentElement !== raiz) return concluir('erro', 'Loja removida da sessão.');
      if (tela !== vitrine.querySelector('p')) {
        return concluir('erro', 'A loja mudou fora das ações da sessão.');
      }
      const opcoes = Array.from(vitrine.querySelectorAll('button')).filter(b =>
        controles.has(b) && b.type === 'button' && !b.childElementCount
        && !b.matches(':disabled, [aria-disabled="true"]') && visivel(b));
      const destino = opcoes.find(b => b.textContent === regiao);
      const condicoes = opcoes.find(b => b.textContent === 'Condições de entrega');
      const calculo = opcoes.find(b => b.textContent === 'Calcular frete');
      const alvo = destino ?? (conferir ? condicoes ?? calculo : calculo ?? condicoes);
      if (!alvo) return concluir('erro', 'Nenhuma opção visível permite consultar o frete para ' + regiao + '.');

      const rotulo = alvo.textContent!;
      alvo.click();
      if (sinal.aborted) return cancelar();
      const observacao = vitrine.querySelector<HTMLElement>('output, p');
      if (vitrine.parentElement !== raiz || !observacao || !visivel(observacao)
        || observacao.childElementCount || !observacao.textContent?.trim()) {
        return concluir('erro', 'A loja não exibiu uma resposta legível após o clique.');
      }
      const evidencia = observacao.textContent.trim();
      const passo = { acao: 'Clicou', alvo: rotulo, evidencia };
      passos.push(passo);
      aoPasso({ ...passo });
      if (sinal.aborted) return cancelar();
      if (observacao.tagName === 'OUTPUT') {
        const cotacao = evidencia.match(/^Frete para (.+) — R\$\s*\d{1,3}(?:\.\d{3})*,\d{2}$/);
        if (alvo !== destino || cotacao?.[1] !== regiao) {
          return concluir('erro', 'A cotação exibida não confirma o frete da região solicitada.');
        }
        // A interface troca de sessão ao receber o resultado. Mostre a cotação antes.
        await aguardar(sinal);
        return sinal.aborted ? cancelar() : concluir('sucesso', evidencia);
      }
      tela = vitrine.querySelector('p');
    }
    return concluir('desistencia', 'Limite de ' + limite + ' ações atingido sem confirmar o frete.');
  } catch {
    return concluir('erro', 'Falha ao executar ou registrar a consulta na loja.');
  } finally {
    if (sinal.aborted) raiz.replaceChildren();
    ocupadas.delete(raiz);
  }
}
