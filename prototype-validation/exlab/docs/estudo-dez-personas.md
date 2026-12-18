# Estudos públicos com até dez personas

Selecione de 1 a 10 participantes. Para configurar uma persona por linha,
informe os perfis e as regiões na mesma ordem. Cada perfil aceita até
150 caracteres e cada região, até 45. Se houver menos opções que participantes,
o formulário percorre cada lista novamente em ordem.

Para dez participantes, confira se o saldo cobre a reserva exibida. São
20 a 100 decisões possíveis conforme o máximo de 2 a 10 selecionado por pessoa.
Com 20 decisões no saldo, escolha **Até 2**. A reserva para essa combinação
é de US$ 1,20 (40 chamadas). Consulte o [contrato e cálculo do PHB](phb-usabilidade.md). Com acesso sintético, o Exlab usa uma sessão isolada por participante em paralelo, até dez por lote. O modo assistido antigo aceita uma pessoa por sessão.

O relatório separa o perfil, a região, as decisões, as páginas visitadas e o
desfecho de cada participante. A opção **Baixar relatório** inclui o registro
individual.

## Verificação

```sh
npm --prefix apps/frontend test -- navegacao/estudo-dez.test.mjs
```

Acrescente `HORUS_TESTAR_IANA=1` antes do comando para executar também o fluxo
no servidor local do Horus com o HTML público da IANA. O teste usa uma resposta
de modelo emulada, um diário descartável e zero chamadas ao OpenRouter.
Defina `HORUS_EVIDENCIA_DEZ` com um caminho novo para guardar o relatório
exportado dessa execução.

O limite padrão do servidor é de 20 chamadas. O teto acumulado pode ser configurado com `HORUS_LIMITE_CHAMADAS`, incluindo as tentativas anteriores registradas no diário. O lote de dez pessoas com até dez decisões requer 200 chamadas disponíveis e reserva de US$ 6,00. A reserva é conferida antes da abertura de sessões. O consumo real usa os valores indicados pelo provedor. Não há recarga automática.

O campo `simultaneidade` do JSON registra o pico e o tempo acumulado no pico em milissegundos. Cada intervalo começa antes da primeira leitura da tela da tarefa e termina ao sair do ciclo de decisões, sem incluir o aceite e a espera final pelo Exlab. É uma medida de sessões em andamento. Uma chamada individual ao modelo pode terminar enquanto outras continuam.

## Conferência do relatório em paralelo

Execute `npm --prefix apps/frontend test -- navegacao/relatorio-paralelo.test.mjs` na raiz. O teste usa eventos simulados e compara cada cartão com o texto e o JSON exportados, inclusive quando as seções de detalhes estão recolhidas. Também verifica a falha isolada, decisões repetidas, resultados duplicados, finais em conflito e a chegada de uma conclusão antes de todas as personas terminarem.

Ao interromper um lote, o relatório preserva os desfechos já recebidos. As sessões com alguma decisão e sem desfecho ficam interrompidas. As que ainda não tiveram decisões aparecem como não iniciadas. Os finais produzidos pelo cancelamento têm `cancelado: true` no JSON. O teste cobre três participantes avaliáveis, quatro interrompidos e três sem decisão, seguidos de uma nova execução.

## Digitalização e linguagem

O modo automático interpreta cada perfil separadamente. Escreva, por exemplo, “digitalização de baixa a média” ou “alta familiaridade digital”. As faixas explícitas usam ciclos embaralhados por perfil entre os níveis Baixíssima, Baixa, Média, Alta e Muito alta. Para aplicar uma faixa única ao grupo, escolha o modo manual. Para fixar um nível, selecione o mesmo nos dois campos.

Quando uma faixa não é reconhecida, o Gemini interpreta os hábitos descritos na primeira decisão. Sem indícios, deve marcar “Não informada”. A origem e o nível aparecem no cartão e no JSON. O código do grupo reproduz o sorteio dos nomes e dos traços OCEAN e a distribuição das faixas explícitas se os perfis e a ordem forem mantidos. Inferências do modelo podem variar entre execuções.

O Gemini gera o tom de voz na primeira resposta, considerando a região como contexto linguístico. Cada participante conserva o nível e o tom durante a visita. A fala é texto simulado. Ela não é enviada à pesquisa. Essas hipóteses comportamentais requerem comparação com pessoas reais para ter validade externa.

## Coerência por turno

Em estudos automáticos, confira no cartão ou no JSON de cada participante os campos `tomDeVoz`, `origemDigital`, `faixaDigitalizacao` e `digitalizacao`. Para cada turno, confronte a impressão simulada (`pensa`), a dúvida, a evidência e a fala com a opção escolhida (`acao`), a execução (`faz`) e os efeitos observados (`efeitos`). O Horus só marca a execução após confirmação do navegador ou abertura da página. Mudança de tela não prova sucesso. No Exlab, o resultado final requer um evento de desfecho aceito.

O PHB calcula os deltas entre estados de cada participante em `phb.variacao` e `phb.mudancasEstado`. Mudanças de clareza e esforço entre telas aparecem em `mudancas`. Uma dificuldade pode mudar a clareza sem alterar a confiança. O motor não recebeu novos eventos de usabilidade nem alterações de calibração. Arquivos antigos conservam somente os dados coletados na época. A extensão antiga e o ensaio avulso ficam fora deste fluxo.
