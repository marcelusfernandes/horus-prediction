import { expect, it, vi } from 'vitest';
import { decidir, mensagens, modelo, revisao } from './modelo';
import type { Entrada } from './tipos';

const entrada: Entrada = {
  perfil: 'Perfil sintético', tarefa: 'Tarefa sintética',
  tela: { texto: 'Texto visível', opcoes: [{ id: 'id-opaco', texto: 'Alternativa' }] },
  historico: [],
};

it('limita a entrada ao perfil, objetivo, tela e memória local, sem fornecer rota de navegação', () => {
  const turno = mensagens(entrada);
  const texto = JSON.stringify(turno);
  for (const s of ['Perfil sintético', 'Tarefa sintética', 'Texto visível', 'Alternativa', 'desistir']) {
    expect(texto).toContain(s);
  }
  expect(texto).not.toMatch(/id-opaco|variante|frete|sudeste|calcular|R\$|ambígua/i);
  const proximo = mensagens({ ...entrada, historico: [{
    antes: { texto: 'Anterior', opcoes: [{ id: 'a', texto: 'Opção anterior' }] },
    decisao: { acao: 'a', expectativa: 'Expectativa anterior', percepcao: 'Percepção', modelo, revisao },
    depois: 'Mudança visível',
  }] });
  expect(proximo[1].content).toContain('Opção anterior');
  expect(proximo[1].content).toContain('Mudança visível');
  expect(mensagens(entrada)).toEqual(turno);
  expect(revisao).toMatch(/^[a-f0-9]{40}$/);
});

it('não inicia download nem devolve escolha depois do cancelamento', async () => {
  const progresso = vi.fn();
  await expect(decidir(entrada, AbortSignal.abort(), progresso)).rejects.toMatchObject({ name: 'AbortError' });
  expect(progresso).not.toHaveBeenCalled();
});

it('recusa opções vazias, duplicadas ou reservadas antes da inferência', async () => {
  const a = entrada.tela.opcoes[0];
  for (const opcoes of [[], [a,a], [a,{ ...a, id: 'b' }], [{ ...a, id: 'desistir' }], [{ ...a, texto: 'Desistir' }]]) {
    await expect(decidir({ ...entrada, tela: { texto: '', opcoes } }, new AbortController().signal, vi.fn()))
      .rejects.toThrow(/rótulos únicos/);
  }
});

it('interrompe o preparo sem iniciar o worker quando o usuário cancela', async () => {
  const controle = new AbortController();
  await expect(decidir(entrada, controle.signal, () => controle.abort())).rejects.toMatchObject({ name: 'AbortError' });
});
