export type Opcao = { id: string; texto: string };
export type Tela = { texto: string; opcoes: Opcao[] };
export type Decisao = {
  percepcao: string;
  expectativa: string;
  acao: string;
  modelo: string;
  revisao: string;
  custo?: number;
  instante?: string;
};
export type Passo = { antes: Tela; decisao: Decisao; depois: string };
export type Entrada = { perfil: string; tarefa: string; tela: Tela; historico: Passo[] };
export type Resultado = {
  variante: 'normal' | 'ambigua';
  passos: Passo[];
  status: 'sucesso' | 'desistencia' | 'erro';
  motivo: string;
};
