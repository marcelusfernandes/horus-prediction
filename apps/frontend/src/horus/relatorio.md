# Como conferir o relatório de frete

Em **Abrir relatório**, selecione o identificador de uma sessão em **Por perfil** ou
**Por região**. Os dois links abrem o mesmo registro, com o motivo e os passos em
ordem de execução. Cada passo mostra ação, alvo e evidência. Use **Voltar às
percepções** para retornar ao resumo.

O relatório usa apenas os resultados recebidos nesta execução. Uma sessão ainda
sem resultado não entra na contagem. Cada resultado entra uma vez no total,
uma vez no seu perfil e uma vez na sua região. Não some os dois recortes.

- A taxa de sucesso divide os sucessos pela soma de sucessos e desistências.
  Erros aparecem à parte. Se só há erros, não há taxa.
- A média de passos usa apenas sessões com sucesso. Os cálculos usam os valores
  completos e a interface arredonda para até uma casa decimal.
- Para localizar a primeira diferença, o relatório compara ação e alvo na mesma
  posição entre todas as sessões sem erro. Uma sessão mais curta pode não ter
  registro nessa posição. Valores diferentes na evidência, por si só, não
  indicam rotas distintas. Se todos os caminhos coincidem, não há destaque.

Esses dados descrevem a execução em `demo://loja`. Não indicam causa nem
preferência de pessoas reais. O componente recebe campos públicos de exibição
e não persiste resultados. A origem deve fornecer motivos e evidências próprios
para leitura, sem segredos, diagnósticos privados ou estado do motor.

Na raiz do projeto, com as dependências do frontend instaladas, execute
`npm --prefix apps/frontend test -- src/horus/relatorio.test.tsx`.
O teste usa dados sintéticos em DOM de teste. Na amostra de seis sessões,
três sucessos, uma desistência e dois erros resultam em 75% de sucesso.
