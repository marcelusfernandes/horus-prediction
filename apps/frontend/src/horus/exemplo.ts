import type { Estudo } from './tipos';

export const perfis: string[] = ['Cauteloso', 'Prático'];

export const regioes: string[] = [
  'Norte',
  'Nordeste',
  'Centro-Oeste',
  'Sudeste',
  'Sul',
];

export const exemplo: Estudo = {
  perfis: ['Cauteloso', 'Prático'],
  quantidade: 6,
  regioes: ['Sudeste', 'Nordeste'],
  url: 'demo://loja',
  tarefa: 'Descubra o valor do frete para sua região sem comprar.',
};
