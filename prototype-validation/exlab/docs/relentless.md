# Desenvolvimento do Horus Prediction

O projeto usa [Relentless 2.0.0](https://github.com/marcelusfernandes/relentless/tree/6f8f51312a8aa58854dab16061a8a4d233569f41).
A configuração em [config.json](../.relentless/config.json) usa `main` como base, modelos de issue e de pull request e integração manual. A verificação automática por GitHub Actions está desligada.

## Preparar o ambiente

Use Git, GitHub CLI, jq, Python 3.12, Make e Node 22.22.3 ou superior. Autentique o GitHub CLI com acesso ao repositório. Mantenha credenciais fora dos arquivos do projeto.

Para instalar em um novo ambiente Codex, execute uma vez no perfil que vai trabalhar neste projeto.

```sh
codex plugin marketplace add marcelusfernandes/relentless --ref 6f8f51312a8aa58854dab16061a8a4d233569f41
codex plugin add relentless@relentless
```

No servidor compartilhado do OpenBot, o plugin já está em um perfil isolado. Na raiz do repositório, use o bloco abaixo para localizar as ferramentas desse perfil no terminal atual.

```sh
export HORUS_TOOLS="$(cd ../.horus-tools && pwd)"
export PATH="$HORUS_TOOLS/bin:$HORUS_TOOLS/node/bin:$PATH"
export CODEX_HOME="$HORUS_TOOLS/codex"
```

Em qualquer instalação Codex, localize os scripts e confira o destino antes de trabalhar.

```sh
export RELENTLESS_ROOT="${CODEX_HOME:-$HOME/.codex}/plugins/cache/relentless/relentless/2.0.0"
export GH_REPO=marcelusfernandes/horus-prediction
git remote get-url origin
gh repo view "$GH_REPO" --json nameWithOwner,visibility
bash "$RELENTLESS_ROOT/core/scripts/check-milestone-outcomes.sh" --repo "$GH_REPO"
```

Para o Claude Code, o projeto declara o marketplace e o plugin em `.claude/settings.json`. Confirme o carregamento local antes de usar os comandos do plugin.

## Conduzir uma entrega

1. Defina um resultado mensurável no [marco](https://github.com/marcelusfernandes/horus-prediction/milestones). Abra um épico com a hipótese de produto e o critério de conclusão.
2. Vincule as [tarefas](https://github.com/marcelusfernandes/horus-prediction/issues) como sub-issues nativas do épico. Para cada uma, mantenha um tipo e um estado. Especifique dependências e evidências esperadas.
3. Crie uma branch por alteração. Execute `npm ci --prefix apps/frontend` e `make test`. Registre o resultado no pedido de revisão junto com a referência à tarefa.
4. Em `state:review`, aguarde a decisão humana. Marque a entrega como concluída depois da integração e confira os critérios do marco.

Os arquivos com sufixo `.disabled` preservam as automações e modelos do laboratório original. O material sobre o fluxo anterior em `docs/codex.md` serve como histórico. Nunca direcione gravações deste projeto ao laboratório.
