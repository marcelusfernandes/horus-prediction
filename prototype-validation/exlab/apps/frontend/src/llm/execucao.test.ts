// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { executarVariante, limiteTurnos, type Decidir } from './execucao';

function loja() {
  const raiz = document.body.appendChild(document.createElement('div'));
  raiz.innerHTML = '<p>Sobre a entrega</p><p hidden>Texto oculto</p><button type="button" hidden>Atalho oculto</button><button type="button" disabled>Atalho desabilitado</button><button type="button">Consultar</button>';
  return raiz;
}

function rodar(raiz: HTMLElement, decidir: Decidir, sinal = new AbortController().signal, variante: 'normal' | 'ambigua' = 'normal') {
  return executarVariante({
    raiz, decidir, sinal, variante, perfil: 'Perfil de teste', tarefa: 'Consulte o frete para o Sudeste.',
    regiao: 'Sudeste', progresso: vi.fn(), aoPasso: vi.fn(),
  });
}

const decisao = (acao: string) => ({
  acao, percepcao: 'A opção menciona entrega.', expectativa: 'Ver a região.', modelo: 'teste', revisao: 'teste',
});

afterEach(() => document.body.replaceChildren());

it('envia apenas as opções visíveis e executa a escolha antes de verificar o frete', async () => {
  const raiz = loja();
  raiz.querySelector('button:last-child')!.addEventListener('click', () => {
    raiz.innerHTML = '<output>Frete para Sudeste — R$ 9,90</output>';
  });
  const decidir: Decidir = async entrada => {
    expect(Object.keys(entrada).sort()).toEqual(['historico', 'perfil', 'tarefa', 'tela']);
    expect(entrada.tela.texto).not.toContain('oculto');
    expect(entrada.tela.opcoes.map(opcao => opcao.texto)).toEqual(['Consultar']);
    expect(entrada.historico).toEqual([]);
    expect(raiz.querySelector('output')).toBeNull();
    return decisao(entrada.tela.opcoes[0].id);
  };
  expect(await rodar(raiz, decidir)).toMatchObject({
    status: 'sucesso', motivo: 'Frete para Sudeste — R$ 9,90', passos: [{ depois: 'Frete para Sudeste — R$ 9,90' }],
  });
});

it.each(['id inválido', 'tela mudou'])('recusa o clique quando %s', async caso => {
  const raiz = loja();
  const botao = raiz.querySelector<HTMLButtonElement>('button:last-child')!;
  const clique = vi.fn();
  botao.addEventListener('click', clique);
  const resultado = await rodar(raiz, async ({ tela }) => {
    if (caso === 'tela mudou') botao.disabled = true;
    return decisao(caso === 'tela mudou' ? tela.opcoes[0].id : 'externo');
  });
  expect(resultado.status).toBe('erro');
  expect(clique).not.toHaveBeenCalled();
});

it.each(['<output hidden>Frete para Sudeste — R$ 9,90</output>', '<output>Frete para Nordeste — R$ 18,90</output>'])
  ('exige cotação visível da região solicitada', async saida => {
    const raiz = loja();
    raiz.querySelector('button:last-child')!.addEventListener('click', () => { raiz.innerHTML = saida; });
    expect((await rodar(raiz, async ({ tela }) => decisao(tela.opcoes[0].id))).status).toBe('desistencia');
  });

it('mantém históricos independentes e limita a quantidade de decisões', async () => {
  const raiz = loja();
  const memorias: number[] = [];
  const decidir: Decidir = async ({ tela, historico }) => {
    memorias.push(historico.length);
    return decisao(tela.opcoes[0].id);
  };
  expect((await rodar(raiz, decidir)).passos).toHaveLength(limiteTurnos);
  expect((await rodar(loja(), decidir, undefined, 'ambigua')).passos).toHaveLength(limiteTurnos);
  expect(memorias).toEqual([...Array(limiteTurnos).keys(), ...Array(limiteTurnos).keys()]);
});

it('não executa uma decisão recebida após a interrupção', async () => {
  const raiz = loja();
  const controle = new AbortController();
  const clique = vi.fn();
  raiz.querySelector('button:last-child')!.addEventListener('click', clique);
  const resultado = await rodar(raiz, async ({ tela }) => {
    controle.abort();
    return decisao(tela.opcoes[0].id);
  }, controle.signal);
  expect(resultado).toMatchObject({ status: 'desistencia', motivo: 'Execução interrompida.', passos: [] });
  expect(clique).not.toHaveBeenCalled();
});
