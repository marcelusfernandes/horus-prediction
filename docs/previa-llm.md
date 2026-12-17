# Prévia de percepção com LLM

Na raiz do repositório, prepare e sirva a interface.

```sh
npm ci --prefix apps/frontend
npm --prefix apps/frontend run build:llm
npm --prefix apps/frontend run serve:llm
```

Abra o endereço local exibido no terminal. O servidor escuta em `127.0.0.1`.
Autorize o download e clique em **Executar as duas variantes**. O relatório mostra
o modelo e a revisão de cada decisão. O **controle por regras** abre a prévia
anterior, empacotada como uma página independente.

O servidor prepara o Transformers.js 3.7.6 a partir do pacote npm, fora de
`apps/frontend/dist-llm/`. Ele serve a biblioteca e o WebAssembly na mesma origem
do HTML. O WebAssembly SIMD ocupa cerca de 21,6 MB e ultrapassa a cota da hospedagem
estática. Para o estudo funcionar em um link publicado, a mesma origem também
precisa servir os três arquivos de execução nos caminhos `./runtime/` usados
pelo servidor local.

No primeiro uso, a autorização libera o download dos pesos do
Qwen2.5-0.5B-Instruct q8 pelo navegador, via Hugging Face. Reserve cerca de
550 MB para os arquivos e vários GB livres de memória. O modelo decide na CPU do
navegador e recebe só texto e a memória da respectiva visita. As duas visitas
usam o mesmo perfil e tarefa, têm até seis turnos e podem ser interrompidas.
Uma falha de carregamento ou inferência aparece como erro da variante.

O aplicativo registra percepção e expectativa simuladas. A comprovação do
sucesso vem da cotação visível para a região solicitada. O modelo pode desistir,
escolher outra região ou completar as frases com conteúdo irrelevante. Consulte
o [protocolo do estudo](protocolo-llm.md) e os
[detalhes do modelo](../apps/frontend/src/llm/modelo.md).

Para verificar a mensagem de indisponibilidade, execute
`npm --prefix apps/frontend run serve:llm -- --sem-runtime` e inicie o estudo.

## Gemini 4 Carbon via OpenRouter

O modo pago usa `google/gemini-4-carbon` para escolher cada ação. O modelo recebe
o texto visível da loja de demonstração, as opções atuais, o perfil fictício,
a tarefa e os cliques anteriores da mesma visita. Ele pode escolher um botão
ou desistir. A aplicação confere o botão e o resultado no navegador. A simulação
usa um perfil no Sudeste, sem imagens, sites externos ou motor afetivo.
O relatório reúne o caminho, a impressão e a expectativa por turno, com modelo,
provedor, horário UTC e custo informado pela API. Uma visita por variante
não permite atribuir causalidade aos rótulos.

### Executar um estudo local autorizado

Compile antes de disponibilizar a chave ao servidor. Use um arquivo de registro
novo fora do projeto, em diretório privado, e um único processo por arquivo.
O servidor lê `OPENROUTER_API_KEY` do ambiente. Não exponha a porta paga por túnel.
Confira a política de retenção e o orçamento da conta antes de executar.
Quando nenhum provedor compatível está disponível, a execução falha sem trocar de modelo.

```sh
cd apps/frontend
npm run build:openrouter
export HORUS_REGISTRO="$(mktemp -d)/estudo.jsonl"
HORUS_LLM_PORTA=45192 HORUS_ORIGEM=http://127.0.0.1:45192 npm run serve:openrouter
```

Abra a origem acima e clique em **Executar as duas variantes**. Interrompa o
servidor ao terminar. Cada solicitação reserva uma das oito tentativas do
arquivo, inclusive em caso de erro. O servidor limita a geração a 580 tokens
por turno e rejeita novos pedidos se o custo registrado ultrapassar US$ 0,18.
O diário só soma respostas válidas. Em caso de interrupção, confirme os valores
no OpenRouter. Estes limites locais não substituem o limite de gastos da chave.

### Compartilhar o estudo sem acesso pago

Mantenha `HORUS_REGISTRO` apontando para o mesmo arquivo, confira os textos que
serão publicados e remova a chave do ambiente antes de gerar a reprodução.

```sh
unset OPENROUTER_API_KEY
npm run build:registro
npm run serve:llm
```

A página inicial de `dist-llm` reproduz as decisões registradas sobre as duas
lojas. Ela valida a correspondência da tela antes de cada clique. O arquivo
público `registro.json` contém o perfil, a tarefa, as telas e as decisões com
custos e horários. O servidor deste modo não oferece a rota de inferência.
A página `local.html` permite um novo estudo com Qwen no navegador e
`controle.html` abre o controle por regras. Gerar `build:llm` de novo substitui
a reprodução pela versão local. Os testes automatizados usam um provedor simulado.
