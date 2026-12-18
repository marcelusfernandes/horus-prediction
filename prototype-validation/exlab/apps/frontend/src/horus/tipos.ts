export type Estudo = {
  perfis: string[];
  quantidade: number;
  regioes: string[];
  url: string;
  tarefa: string;
};

export type Participante = { id: string; perfil: string; regiao: string };

export type Passo = { acao: string; alvo: string; evidencia: string };

export type Resultado = {
  participante: Participante;
  passos: Passo[];
  status: 'sucesso' | 'desistencia' | 'erro';
  motivo: string;
};
