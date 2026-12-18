# Relatório das variantes de frete

As colunas apresentam as sessões normal e ambígua na mesma ordem, mesmo se
os resultados chegarem em ordem inversa. Abra ou recolha cada decisão pelo
título. Compare o texto e as opções do turno com a percepção simulada,
a expectativa e a ação escolhida. A consequência mostra o registro posterior,
que pode incluir uma recusa de clique. O identificador da ação só é resolvido
entre as opções daquela tela. A decisão de desistir aparece como “Desistir”.

O executor verifica o frete observado e fornece o desfecho e o motivo. A
categoria de desistência também pode incluir limite de turnos ou interrupção.
Só o registro da escolha permite identificar uma desistência explícita do
modelo. Uma falha pode preservar decisões anteriores. Variantes sem resultado,
sessões sem decisões e consequências vazias são indicadas separadamente.

A identificação do modelo e a revisão vêm de cada decisão. O relatório não
executa o modelo nem verifica de forma independente a origem da inferência.
Ele exibe somente os campos públicos recebidos como texto. Não estima
preferências humanas, classifica uma variante como melhor ou atribui causas
às diferenças. Consulte o [protocolo](../../../../docs/protocolo-llm.md).

Na raiz do projeto, execute `npm --prefix apps/frontend test -- src/llm/relatorio.test.tsx`.
Os testes usam registros sintéticos locais. A inferência e a interação no
navegador exigem verificação separada na prévia integrada.
