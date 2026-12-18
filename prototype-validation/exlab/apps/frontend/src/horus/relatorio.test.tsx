// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it } from 'vitest';
import { Relatorio } from './Relatorio';
import { agrupar, caminhos, primeiraDiferenca, resumir } from './relatorioMetricas';
import type { Resultado } from './tipos';

afterEach(cleanup);

// Massa sintética para o contrato do relatório. Não simula a execução da loja.
function caso(id: string, perfil: string, regiao: string, status: Resultado['status'], n: number): Resultado {
  return {
    participante: { id, perfil, regiao }, status, motivo: `Motivo de ${id}`,
    passos: Array.from({ length: n }, (_, i) => ({
      acao: `Ação ${i + 1}`, alvo: `Alvo ${id}`, evidencia: `Observação ${id}.${i + 1}`,
    })),
  };
}

const casos = [
  caso('P1', 'Cauteloso', 'Sudeste', 'sucesso', 4),
  caso('P2', 'Prático', 'Nordeste', 'sucesso', 2),
  caso('P3', 'Cauteloso', 'Nordeste', 'desistencia', 6),
  caso('P4', 'Prático', 'Sudeste', 'erro', 0),
  caso('P5', 'Cauteloso', 'Sudeste', 'sucesso', 5),
  caso('P6', 'Prático', 'Nordeste', 'erro', 3),
];

it('separa erros e calcula passos apenas entre sucessos nos dois recortes', () => {
  expect(resumir(casos)).toEqual({
    total: 6, sucessos: 3, desistencias: 1, erros: 2, base: 4, taxa: 0.75, mediaPassos: 11 / 3,
  });
  expect(agrupar(casos, 'perfil')).toMatchObject([
    { nome: 'Cauteloso', indices: [0, 2, 4], resumo: { taxa: 2 / 3, mediaPassos: 4.5, erros: 0 } },
    { nome: 'Prático', indices: [1, 3, 5], resumo: { taxa: 1, mediaPassos: 2, erros: 2 } },
  ]);
  expect(agrupar(casos, 'regiao')).toMatchObject([
    { nome: 'Sudeste', indices: [0, 3, 4], resumo: { taxa: 1, erros: 1, base: 2 } },
    { nome: 'Nordeste', indices: [1, 2, 5], resumo: { taxa: 0.5, erros: 1, base: 2 } },
  ]);
  render(<Relatorio resultados={casos} />);
  expect(screen.getByText('75% de sucesso')).toBeTruthy();
  expect(screen.getByText('Passos por sucesso em média · 3,7')).toBeTruthy();
  expect(within(screen.getByRole('region', { name: 'Por perfil' })).getByText('66,7% de sucesso')).toBeTruthy();
  expect(within(screen.getByRole('region', { name: 'Por região' })).getByText('50% de sucesso')).toBeTruthy();
});

it('distingue lista vazia, erros sem passos e taxa zero por desistência', async () => {
  const { rerender } = render(<Relatorio resultados={[]} />);
  expect(screen.getByRole('status').textContent).toContain('Ainda não');
  expect(screen.queryByRole('link')).toBeNull();
  rerender(<Relatorio resultados={[casos[3]]} />);
  expect(screen.getAllByText('Sem taxa de sucesso')).toHaveLength(3);
  expect(screen.queryByText(/% de sucesso/)).toBeNull();
  await userEvent.click(screen.getAllByRole('link')[0]);
  expect(screen.getByText('Nenhum passo registrado.').closest('details')?.open).toBe(true);
  rerender(<Relatorio resultados={[casos[2]]} />);
  expect(screen.getAllByText('0% de sucesso')).toHaveLength(3);
  expect(screen.queryByText(/Passos por sucesso/)).toBeNull();
  expect(screen.queryByText(/P4/)).toBeNull();
});

it('abre o registro correto pelos dois recortes e retorna por teclado sem trocar de rota', async () => {
  const user = userEvent.setup();
  const rota = window.location.href;
  render(<Relatorio resultados={casos} />);
  for (const nome of ['Por perfil', 'Por região']) {
    const links = within(screen.getByRole('region', { name: nome })).getAllByRole('link');
    expect(links).toHaveLength(casos.length);
    for (const resultado of casos) {
      const link = links.find(a => a.textContent?.startsWith(resultado.participante.id))!;
      const registro = document.getElementById(link.getAttribute('href')!.slice(1)) as HTMLDetailsElement;
      expect(registro.open).toBe(false);
      link.focus();
      await user.keyboard('{Enter}');
      expect(registro.open).toBe(true);
      expect(document.activeElement).toBe(registro.querySelector('summary'));
      expect(registro.textContent).toContain(resultado.motivo);
      const itens = Array.from(registro.querySelectorAll('li'), li => li.textContent);
      expect(itens).toEqual(resultado.passos.map(p => `${p.acao} · ${p.alvo}${p.evidencia}`));
      await user.tab();
      await user.keyboard('{Enter}');
      expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Percepções simuladas' }));
      expect(window.location.href).toBe(rota);
      await user.click(registro.querySelector('summary')!);
    }
  }
});

it('exibe somente os campos públicos como texto e cria apenas destinos locais', async () => {
  const texto = '<img src="x" onerror="alert(1)">';
  const entrada = {
    ...casos[0], estadoInterno: 'restrito', motivo: texto,
    participante: { ...casos[0].participante, id: 'javascript:exemplo', interno: 'restrito' },
    passos: [{ acao: texto, alvo: texto, evidencia: texto, interno: 'restrito' }],
  };
  const { container } = render(<Relatorio resultados={[entrada]} />);
  await userEvent.click(screen.getAllByRole('link')[0]);
  expect(container.textContent).toContain(texto);
  expect(container.textContent).not.toContain('restrito');
  expect(container.querySelector('img,script,iframe')).toBeNull();
  for (const a of container.querySelectorAll('a')) {
    expect(a.getAttribute('href')).toMatch(/^#/);
    expect(a.hash).not.toContain('javascript');
    expect(document.getElementById(a.hash.slice(1))).toBeTruthy();
  }
});

it('preserva todos os vínculos no limite de 60 sessões', () => {
  const dados = Array.from({ length: 60 }, (_, i) => caso(`S${i}`, 'Prático', 'Sul', 'sucesso', 1));
  const { container } = render(<Relatorio resultados={dados} />);
  expect(container.querySelectorAll('details')).toHaveLength(60);
  const destinos = Array.from(container.querySelectorAll('section a'), a => a.getAttribute('href'));
  expect(destinos).toHaveLength(120);
  expect(new Set(destinos).size).toBe(60);
});

it('destaca a primeira diferença de ação ou alvo, sem comparar preços nem contar erros', () => {
  const a = caso('A', 'Cauteloso', 'Norte', 'sucesso', 2);
  const b = caso('B', 'Prático', 'Sul', 'sucesso', 2);
  b.passos = a.passos.map(p => ({ ...p, evidencia: 'Outro preço' }));
  const dados = [a, b, casos[3]];
  expect(primeiraDiferenca(dados)).toBeNull();
  b.passos[1].alvo = 'Calcular';
  expect(primeiraDiferenca(dados)).toBe(1);
  expect(caminhos(dados, [0, 1, 2], 1)).toEqual([
    ['Ação 2 · Alvo A', [0]], ['Ação 2 · Calcular', [1]], ['Erros de execução', [2]],
  ]);
  render(<Relatorio resultados={dados} />);
  expect(screen.getByText('Os caminhos variaram no passo 2.')).toBeTruthy();
  const curto = { ...b, status: 'desistencia' as const, passos: b.passos.slice(0, 1) };
  expect(primeiraDiferenca([curto, a])).toBe(1);
  expect(caminhos([curto], [0], 1)).toEqual([['Sem registro neste passo', [0]]]);
});
