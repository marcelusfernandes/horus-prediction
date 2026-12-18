# PHB na navegação do Horus

O estudo automático usa um contrato de capacidade por pessoa, inspirado no Marcelo v1 e na Mariana v2. A matemática permanece no servidor. O Gemini interpreta a tela em uma chamada e recebe o estado atualizado antes de emitir a escolha em uma segunda chamada. A captura é a mesma nas duas etapas. A primeira etapa visual omite as listas de alvos e gestos e rejeita uma ação antecipada. A segunda usa o conjunto de controles permitidos. O executor verifica a tela antes de agir.

## Perfil e comportamento

Em modo automático, escreva “Digitalização 1/10” até “Digitalização 10/10” no perfil para fixar a base. Uma faixa textual ou manual distribui as categorias entre participantes e sorteia a nota inteira dentro de cada categoria, com a semente do grupo. O modo manual prevalece. Sem faixa ou nota, o Gemini interpreta os hábitos na primeira leitura. Sem pistas, a capacidade fica indisponível. O zero de inferência indica ausência de informação e nunca vira nota.

| Base | Repertório |
|---|---|
| 1–2 | Cliques básicos e instruções diretas |
| 3–4 | Rotinas conhecidas e interfaces simples |
| 5–6 | Tarefas comuns com algum esforço |
| 7–8 | Exploração autônoma e resolução de problemas |
| 9–10 | Conforto com interfaces técnicas desconhecidas |

A região orienta a linguagem. A tarefa, o histórico e os parâmetros dão contexto para uma decisão livre. A pessoa pode pedir ajuda, desistir ou concluir. AJUDA encerra a tentativa sem contato externo. No Exlab, somente um task_outcome aceito comprova o desfecho. O relatório separa a impressão e a fala simuladas do comando, da execução e do efeito.

## Estado e rastreamento

A cada leitura o Gemini classifica um evento, intensidade, pista visual ou textual, clareza e esforço. A intensidade é 0 no neutro ou 0,25, 0,50 e 0,75. O processo Python isolado carrega um catálogo experimental de seis eventos de interface e remove os atributos específicos da influenciadora Mariana. Reproduz os eventos da pessoa com engine_v3.step, configuração original e relação com a interface. A versão e os pesos do adaptador estão em personalidade.py. O motor e a calibração compartilhados permanecem inalterados.

O adaptador usa os deltas observados do OCEAN após o cálculo do motor. A mudança de capacidade é 0,2 × (0,3 × Δ abertura + 0,2 × Δ conscienciosidade − 0,4 × Δ neuroticismo). O resultado acumulado é limitado ao intervalo de 0 a 10 e a dois pontos da base. A nota base é fixa. Esse intervalo é uma escolha experimental inspirada na faixa de 0 a 3 do Marcelo de base 1. Até um turno neutro pode ter variação pelo retorno do estado. A nota efetiva arredondada define o repertório aplicado. A magnitude das mudanças e os pesos dos eventos precisam de calibração com pessoas reais.

O JSON horus-3 inclui digitalBase, digitalAtual, criterioDigital, leitura, phb.antes, phb.snapshot, phb.variacao, phb.log.propagacao, custos e efeitos. A propagação contém parcelas por traço. O custo por turno já soma leitura e ação. Os eventos de consumo permitem conferir cobranças parciais sem somá-las novamente. A reserva é de duas chamadas por turno, a US$ 0,03 cada. Os estudos anteriores preservam a estrutura original.

## Validação

Execute HORUS_TESTAR_BOTS=1 HORUS_TESTAR_IANA=1 make test na raiz com Node 22, Chromium do Playwright e Xvfb. A IANA é acessada por HTTPS, com modelo emulado. O protótipo Exlab desses testes é local. Para comparação real, repita o grupo com a mesma semente, mesma posição, tarefa e região, alterando só a nota inicial. Verifique a identificação, a continuidade dos estados, o custo e o desfecho. Não exija falha de uma pessoa com nota baixa como condição de aprovação.

## Confirmações tardias

O Exlab informa o desfecho da sessão sem identificar a ação responsável. Consulte participantes[].fim.metricas.resultado. O exportador não associa essa confirmação ao último turno. A tela observada após a ação, quando disponível, tem prioridade sobre a próxima captura no campo proximaTela. Mudança de conteúdo sozinha não indica sucesso.

A partir da revisão de rastreamento, efeitoAnterior contém somente a observação disponível antes da nova leitura naquela sessão. Essa informação é enviada tanto para leitura quanto para decisão. Estudos anteriores não recebem novas observações retroativas.
