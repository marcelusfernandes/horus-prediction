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
