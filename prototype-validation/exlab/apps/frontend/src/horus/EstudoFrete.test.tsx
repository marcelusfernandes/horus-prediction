// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { EstudoFrete } from './EstudoFrete';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

it.each(['terminar', 'interromper'])('mantém a loja e os passos na sessão ativa até %s o estudo', async desfecho => {
  vi.useFakeTimers();
  render(<EstudoFrete />);
  fireEvent.change(screen.getByRole('spinbutton', { name: 'Quantidade de participantes' }), { target: { value: '2' } });
  fireEvent.click(screen.getByRole('button', { name: 'Iniciar estudo' }));

  const participantes = within(screen.getByRole('list', { name: 'Participantes' }));
  const [p01, p02] = participantes.getAllByRole('button');
  const sessao = screen.getByRole('region', { name: 'Sessão selecionada' });
  const painel = within(sessao);
  for (let etapa = 0; etapa < 10; etapa++) {
    await act(() => vi.advanceTimersToNextTimerAsync());
    if (p02.textContent?.includes('Em andamento') && painel.queryByRole('status')) break;
  }
  expect(p01.textContent).toContain('Sucesso');
  expect(p02.textContent).toContain('Em andamento');
  expect(painel.getByRole('status').textContent).toMatch(/Nordeste — R\$\s*18,90/);

  fireEvent.click(p01);
  expect(sessao.querySelector(':scope > p')?.textContent).toBeUndefined();
  expect([p01, p02].every(botao => botao.hasAttribute('disabled'))).toBe(true);
  expect(p01.getAttribute('aria-pressed')).toBe('false');
  expect(p02.getAttribute('aria-pressed')).toBe('true');
  expect(painel.getByRole('status').textContent).toMatch(/Nordeste — R\$\s*18,90/);
  expect(painel.getByText('Passos de P02 (2)')).toBeTruthy();
  expect(screen.getByText(/seleção manual fica disponível/)).toBeTruthy();

  if (desfecho === 'interromper') {
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Interromper estudo' })); });
    expect(screen.getByText(/Estudo interrompido/)).toBeTruthy();
  } else {
    await act(() => vi.runAllTimersAsync());
    expect(p02.textContent).toContain('Sucesso');
  }

  expect([p01, p02].every(botao => !botao.hasAttribute('disabled'))).toBe(true);
  fireEvent.click(p01);
  expect(p01.getAttribute('aria-pressed')).toBe('true');
  expect(painel.getByRole('status').textContent).toMatch(/Sudeste — R\$\s*9,90/);
  expect(sessao.querySelector(':scope > p')?.textContent).toMatch(/Sudeste — R\$\s*9,90/);
  expect(painel.getByText('Passos de P01 (3)')).toBeTruthy();
});
