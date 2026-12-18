# Participantes do estudo de frete

A prévia aceita de 1 a 60 participantes, em acordo com a tela. O gerador exige a URL `demo://loja` e uma tarefa preenchida. A navegação verifica se a tarefa é uma consulta de frete. Os nomes devem corresponder às opções de [exemplo.ts](exemplo.ts). A seleção exige pelo menos um perfil e uma região. Repetir um nome preserva só a primeira ocorrência, sem aumentar o peso da opção.

## Como as cotas funcionam

Cada rodada percorre uma vez as regiões na ordem recebida. Os perfis alternam entre regiões. A cada nova rodada, o perfil inicial também alterna. Com um só perfil, ele ocupa todas as vagas. Assim, mesmo com um número par de regiões, todos os pares aparecem antes de se repetir.

O resto vai para as primeiras regiões da lista. Quando faltam vagas, alguns grupos ficam sem observações. Com os dois perfis atuais, tanto os totais por perfil e por região quanto as contagens por combinação diferem em no máximo uma vaga dentro de cada comparação. Os identificadores de `P01` a `P60` são exclusivos dentro do estudo e reiniciam na próxima execução.

| Exemplo | Cauteloso | Prático | Total |
| --- | --- | --- | --- |
| Sudeste | 2 | 1 | 3 |
| Nordeste | 1 | 2 | 3 |
| Total | 3 | 3 | 6 |

## O que o perfil muda

Se as duas ações estão disponíveis, [a navegação](navegacao.ts) usa a prioridade de [geracao.ts](geracao.ts).

- **Cauteloso** confere as condições de entrega primeiro. A hipótese deriva da atenção à transparência de preços no [Caçador de Ofertas](../../../../arquetipos/cacador_ofertas.md).
- **Prático** vai direto ao cálculo. A hipótese deriva da preferência por rapidez do [Comprador Conveniente](../../../../arquetipos/comprador_conveniente.md).

A região define a cota e a opção de frete. Trocar só a região deve preservar a primeira escolha de cada perfil na mesma tela. Com seis sessões, a composição dos perfis varia entre as regiões e pode explicar diferenças na média de passos. Repetir a mesma regra em várias sessões não fornece observações humanas independentes.

O [PHB v3](../../../../phb/engine_v3.py) não oferece esses dois perfis prontos nem um evento específico para a consulta de frete. A prévia local reutiliza os critérios qualitativos dos arquétipos do Horus. Não chama o motor Python, não cria traços nem atualiza estado afetivo, consentimento ou calibração. Qualquer transição futura de estado deve passar por `engine_v3.step()`.

Na raiz do Horus, execute `npm --prefix apps/frontend test -- src/horus/geracao.test.ts src/horus/navegacao.test.ts`.
