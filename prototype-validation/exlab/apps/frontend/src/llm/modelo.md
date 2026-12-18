# Inferência experimental local

A prévia separada de #8 só carrega o modelo ao iniciar o estudo com autorização. O servidor local prepara os arquivos de execução na primeira inicialização. O navegador roda a inferência localmente, sem chaves ou envio de entradas a um servidor de inferência.

- Modelo de texto `onnx-community/Qwen2.5-0.5B-Instruct`, revisão `22942cb7d7ba4cc81bb4673549ca4d4614469b5e`, ONNX q8. Pesos de 512.096.557 bytes. Reserve cerca de 550 MB para os arquivos e vários GB livres de memória durante a execução.
- Transformers.js 3.7.6, CPU via WebAssembly SIMD em Worker de módulo. Requer navegador moderno. A biblioteca e o WASM são servidos na mesma origem da prévia. O navegador acessa o Hugging Face para obter os pesos e o tokenizador. O cache depende do navegador.
- A política da prévia autoriza WebAssembly e Worker local. O download dos pesos pode redirecionar para us.aws.cdn.hf.co. O laboratório original e o controle mantêm suas próprias permissões.
- A entrada do modelo é textual. As percepções são hipóteses simuladas, sujeitas a erros. Nenhuma atualização de estado afetivo do PHB é executada neste adaptador.

## Como a decisão é obtida

O SHA-256 conferido no download de `onnx/model_quantized.onnx` foi `41834041ab1b29eff9fc592f1a29a1844133aea35832ea9fa91682be13016100`. O navegador usa a revisão fixa. A verificação independente do hash foi feita na preparação, sem duplicar o consumo de memória no navegador.

A cada turno, `mensagens` usa perfil, tarefa, texto, opções atuais e o histórico de escolhas, expectativas e consequências daquela visita. A variante e os IDs internos ficam fora do prompt. O Worker executa um novo `generate` antes da ação, com no máximo 90 tokens, seleção pelo maior escore e sem amostragem. Os pesos ficam em memória para o próximo turno.

A saída usa uma gramática. Na escolha, o modelo completa um dos rótulos atuais ou “desistir”. A cada token, o adaptador mantém os escores do modelo para todas as continuações válidas, inclusive quando os rótulos compartilham o mesmo início. O rótulo completo determina o ID por correspondência exata. O início das frases é fixo (“Esse texto me parece” e “Espero encontrar”). O modelo completa ambas antes do clique. Esses inícios e o rótulo delimitam os campos, não são evidência de opinião humana. O modelo pode repetir texto ou sugerir algo inexistente. O executor verifica o resultado na tela.

Falha de download, campos incompletos, tempo acima de cinco minutos por decisão ou cancelamento encerram a inferência. Não há caminho de ação alternativo.

## Verificação

- Execute `npm --prefix apps/frontend test -- src/llm/modelo.test.ts` para o contrato de entrada e cancelamento, sem baixar pesos.
- Para validar as duas variantes pelo navegador, siga [a preparação da prévia](../../../../docs/previa-llm.md). O harness `modeloAtivo.ts` também aceita uma página de desenvolvimento que disponibilize o runtime nos mesmos caminhos relativos ao documento. Ele compara a ordem dos avisos de inferência e eventos de clique com as decisões registradas.

## Evidência no navegador OpenBot

Teste manual anterior à integração final em 17/12/2026 com CPU, usando a loja, o cenário e o executor da prévia. O teste ativo conferiu chamadas e cliques em ordem. O perfil e a tarefa permaneceram iguais. Resultados de uma execução com a formulação “Minha escolha é” e “Esse texto me parece”:

| Loja | Escolhas do modelo em ordem | Observação do executor |
| --- | --- | --- |
| Normal | Calcular frete → Sudeste | Frete para Sudeste — R$ 9,90 |
| Ambígua | Ver detalhes → desistir | Um clique, sem cotação |

Exemplo de percepção na primeira escolha da loja normal: “«Calcular frete». Esse texto me parece um pouco mais formal e formalista do que o que você pediu.” A expectativa “Espero encontrar uma solução.” é genérica. Na ambígua, o modelo mencionou tarefas de aprendizado sem relação com a loja. As frases exigem revisão.

Em uma segunda execução experimental, alterando os inícios das frases para “Minha escolha:”, “para mim significa” e “Na loja espero encontrar”, o modelo inventou referências a venda e escolheu Norte nas duas lojas. O executor não aceitou essas cotações para Sudeste. A versão entregue preserva a primeira formulação. A mudança de comportamento com o enunciado impede atribuir a diferença entre duas sessões somente aos rótulos.
