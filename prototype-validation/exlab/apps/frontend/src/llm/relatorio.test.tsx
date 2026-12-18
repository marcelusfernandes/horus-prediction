// @vitest-environment jsdom
import { afterEach, expect, it } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Relatorio } from './Relatorio';
import type { Passo, Resultado } from './tipos';

afterEach(cleanup);

// Registros sintéticos de entrada. Estes casos testam a apresentação, sem inferência.
function passo(texto: string): Passo {
  return {
    antes: { texto: 'Loja de teste', opcoes: [{ id: 'a', texto: 'Outro' }, { id: 'b', texto }] },
    decisao: {
      acao: 'b', percepcao: 'Vejo duas opções.', expectativa: 'Vou ver a região?',
      modelo: 'modelo de teste', revisao: 'versão de teste',
    },
    depois: 'Selecione a região',
  };
}

function sessao(variante: Resultado['variante'], ...passos: Passo[]): Resultado {
  return { variante, passos, status: 'sucesso', motivo: 'Frete para Sudeste — R$ 9,90' };
}

function coluna(nome: string) {
  return screen.getByRole('region', { name: 'Variante ' + nome });
}

function campo(registro: HTMLElement, nome: string) {
  return within(registro).getByText(nome, { selector: 'dt' }).nextElementSibling?.textContent;
}

it('resolve IDs locais por turno e variante e separa texto, hipóteses, escolha e consequência', () => {
  const fim = passo('Sudeste');
  fim.antes.texto = 'Selecione a região';
  fim.depois = 'Frete para Sudeste — R$ 9,90';
  fim.decisao.modelo = 'outra identificação';
  fim.decisao.revisao = 'outra revisão';
  render(<Relatorio resultados={[
    sessao('ambigua', passo('Ver opções'), fim),
    sessao('normal', passo('Calcular frete'), fim),
  ]} />);
  for (const [nome, rotulo] of [['normal', 'Calcular frete'], ['ambígua', 'Ver opções']]) {
    const registros = coluna(nome).querySelectorAll('details');
    expect(registros).toHaveLength(2);
    const [primeiro, ultimo] = registros;
    expect(campo(primeiro, 'Observação textual antes da decisão')).toBe('Loja de teste');
    expect(Array.from(primeiro.querySelectorAll('li'), li => li.textContent)).toEqual(['Outro', rotulo]);
    expect(campo(primeiro, 'Percepção simulada')).toBe('Vejo duas opções.');
    expect(campo(primeiro, 'Dúvida ou expectativa')).toBe('Vou ver a região?');
    expect(campo(primeiro, 'Ação escolhida')).toBe(rotulo);
    expect(campo(primeiro, 'Consequência observada')).toBe('Selecione a região');
    expect(campo(primeiro, 'Modelo')).toBe('modelo de teste');
    expect(campo(primeiro, 'Revisão')).toBe('versão de teste');
    expect(campo(ultimo, 'Ação escolhida')).toBe('Sudeste');
    expect(campo(ultimo, 'Consequência observada')).toBe(fim.depois);
    expect(campo(ultimo, 'Modelo')).toBe(fim.decisao.modelo);
    expect(campo(ultimo, 'Revisão')).toBe(fim.decisao.revisao);
  }
});

it('mantém duas desistências idênticas sem inventar um clique ou uma diferença', async () => {
  const p = passo('Abrir');
  p.decisao.acao = 'desistir';
  p.depois = 'Tentativa encerrada sem clique.';
  const r: Resultado = { variante: 'normal', status: 'desistencia', passos: [p], motivo: 'Fim da tentativa.' };
  render(<Relatorio resultados={[r, { ...r, variante: 'ambigua' }]} />);
  expect(screen.getByText(/apenas texto/).textContent).toContain('hipóteses simuladas');
  expect(screen.getAllByText('Desistência')).toHaveLength(2);
  expect(screen.getAllByText('Desistir')).toHaveLength(2);
  expect(coluna('normal').querySelector('.llm-sessao')?.textContent)
    .toBe(coluna('ambígua').querySelector('.llm-sessao')?.textContent);
  const user = userEvent.setup();
  const registro = coluna('normal').querySelector('details')!;
  // O simulador de teclado não ativa summary com Enter.
  const controle = registro.querySelector('summary')!;
  controle.focus();
  expect(document.activeElement).toBe(controle);
  await user.click(controle);
  expect(registro.open).toBe(false);
  expect(coluna('ambígua').querySelector('details')!.open).toBe(true);
});

it('distingue resultado ausente, erro sem decisão e erro com registros parciais', () => {
  const { rerender } = render(<Relatorio resultados={[]} />);
  expect(screen.getAllByText(/Sem resultado registrado/)).toHaveLength(2);
  const erro: Resultado = { variante: 'normal', status: 'erro', motivo: 'Falha ao carregar.', passos: [] };
  rerender(<Relatorio resultados={[erro]} />);
  expect(within(coluna('normal')).getByText('Erro de execução')).toBeTruthy();
  expect(screen.getByText('Falha ao carregar.')).toBeTruthy();
  expect(screen.getByText(/Sem evidência de decisão/)).toBeTruthy();
  expect(within(coluna('ambígua')).getByText(/Sem resultado registrado/)).toBeTruthy();
  expect(screen.queryByText('Modelo')).toBeNull();
  rerender(<Relatorio resultados={[{ ...erro, passos: [passo('Detalhes')], motivo: 'Falha no turno seguinte.' }]} />);
  expect(screen.getByText('Falha no turno seguinte.')).toBeTruthy();
  expect(screen.getByText('Detalhes', { selector: 'dd' })).toBeTruthy();
  expect(screen.queryByText('Desistência')).toBeNull();
  expect(screen.queryByText('Sucesso')).toBeNull();
});

it.each(['desconhecido', 'duplicado'])('não atribui um rótulo ao ID %s', caso => {
  const p = passo('Consultar');
  if (caso === 'duplicado') p.antes.opcoes[0].id = 'b';
  else p.decisao.acao = 'inexistente';
  p.depois = 'Clique recusado.';
  render(<Relatorio resultados={[{ ...sessao('normal', p), status: 'erro', motivo: 'Opção inválida.' }]} />);
  expect(campo(coluna('normal'), 'Ação escolhida')).toMatch(/sem correspondência única/);
  expect(campo(coluna('normal'), 'Consequência observada')).toBe('Clique recusado.');
});

it('não completa lacunas com outras decisões, com o motivo ou com uma hipótese', () => {
  const p: Passo = {
    antes: { texto: '', opcoes: [] }, depois: ' ',
    decisao: { acao: '', percepcao: 'Acho que vi o frete.', expectativa: '', modelo: '', revisao: '' },
  };
  render(<Relatorio resultados={[sessao('normal', p)]} />);
  expect(screen.getByText('Sucesso informado sem evidência final')).toBeTruthy();
  expect(screen.getByText('Sem evidência após a decisão.')).toBeTruthy();
  expect(screen.getByText('Sem texto registrado.')).toBeTruthy();
  expect(screen.getByText('Nenhuma opção registrada.')).toBeTruthy();
  expect(screen.getByText('Dúvida ou expectativa não registrada.')).toBeTruthy();
  expect(campo(coluna('normal'), 'Modelo')).toBe('Não informado');
  expect(campo(coluna('normal'), 'Revisão')).toBe('Não informada');
});

it('mantém texto literal e não exibe campos privados nem cria recursos externos', () => {
  const texto = '<img src="x" onerror="alert(1)">';
  const p = passo(texto);
  const registro = { ...p, decisao: { ...p.decisao, percepcao: texto, privado: 'restrito' }, interno: 'restrito' };
  const { container } = render(<Relatorio resultados={[sessao('ambigua', registro)]} />);
  expect(campo(coluna('ambígua'), 'Percepção simulada')).toBe(texto);
  expect(campo(coluna('ambígua'), 'Ação escolhida')).toBe(texto);
  expect(container.textContent).not.toContain('restrito');
  expect(container.querySelector('img,script,iframe,a')).toBeNull();
});
