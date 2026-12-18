# Roteiro de testes da 0.2.0

Use a branch `feature/0.2.0`. Esta versão está em revisão. Marque cada item depois de comparar o resultado com o esperado.

## Preparação

Na raiz do repositório, com Node 26 e as dependências instaladas, rode `npm run dev`. Para testar com dados separados no macOS ou Linux, use o comando abaixo em vez do anterior. O servidor cria um novo administrador e mostra as credenciais no terminal.

```sh
SYNAPSE_DATA_DIR="$(mktemp -d)" npm run dev
```

Abra o endereço do frontend exibido no terminal. Crie um projeto de teste sem sincronização remota. Use o provedor simulado para testar a interface. Para avaliar a qualidade das alterações e correções, selecione um modelo de código conectado. Os testes automáticos em Docker exigem o daemon ativo e podem baixar imagens, instalar pacotes e usar a rede. Use apenas projetos confiáveis.

## Projeto de exemplo

Na aba **Code**, crie os três arquivos abaixo. Também é possível importar um ZIP com esses arquivos na raiz.

**package.json**

```json
{"name":"teste-synapse","version":"1.0.0","private":true,"scripts":{"test":"node --test"}}
```

**soma.js**

```js
module.exports = (a, b) => a + b
```

**soma.test.js**

```js
const test = require('node:test')
const assert = require('node:assert/strict')
const soma = require('./soma.js')
test('soma dois números', () => assert.equal(soma(2, 3), 5))
```

## Chat e código

- [ ] **01 · Ask**. No chat do projeto digite `Explique @som` e selecione `soma.js`. A resposta deve aparecer sem disparar execução ou modificar o projeto.
- [ ] **02 · Plan**. Peça “Adicione um teste de soma com número negativo”. Confira o plano no canvas. Não deve iniciar sozinho. Edite o modelo e clique em **Run workflow**. Verifique que executou o plano escolhido.
- [ ] **03 · Build**. Peça “Adicione um teste com zero, mantendo o código existente”. A execução começa automaticamente. Verifique o diff e o filtro de alterados em **Code**.
- [ ] **04 · Contexto**. Peça para seguir o padrão dos testes existentes. Verifique se o agente usa o executor nativo do Node e preserva as interfaces.
- [ ] **05 · Resumo**. Peça para criar `.env.example` com `PORT=3000`. Veja a chave PORT em **Change details**. O resumo não exibe o valor.
- [ ] **06 · Checks**. Em **Project → Code**, clique em **Run checks**, confirme e abra o resultado. Deve passar. Use **Review snapshot** para conferir a cópia testada.
- [ ] **07 · Fix errors**. Salve `a - b` no lugar de `a + b`. Rode a verificação novamente. Clique em **Fix errors**. Revise o resultado separado e confirme que o teste não foi enfraquecido. Se o modelo corrigiu o arquivo, use **Apply file** em `soma.js`. Se não, restaure o arquivo manualmente.
- [ ] **08 · Verificação automática**. Ative **Checks** no chat e faça uma alteração pequena. Confira a etapa final no canvas. Com falha persistente, o limite é de duas tentativas automáticas de reparo por execução da etapa. A publicação automática deve ficar bloqueada.
- [ ] **09 · HTML**. Em outro projeto, crie `index.html` com `<script src="ausente.js"></script>`. A verificação deve indicar o arquivo ausente. Crie o arquivo com `console.log(42)` e repita. O teste verifica referências locais e sintaxe, sem renderizar a página.

## Workflows e proteção de arquivos

- [ ] **10 · Ciclo**. No editor crie duas etapas que dependem uma da outra. A execução deve falhar antes de chamar os agentes.
- [ ] **11 · Conflito**. Oriente dois agentes paralelos a escrever conteúdos diferentes em `mesmo.txt`. Verifique se a publicação é bloqueada. Ligue uma etapa à outra e repita para testar edição sequencial.
- [ ] **12 · Retomada**. Em uma execução finalizada, use **Redo from a step**. Adicione instruções ao agente, confirme e verifique que os passos anteriores são mantidos. Em caso de falha, confira também a troca de modelo.
- [ ] **13 · Recuperação**. Em um chat do projeto, faça uma etapa produzir um arquivo e a seguinte falhar. No provedor simulado, use `#fail` na instrução da segunda etapa. Confira que o projeto ficou intacto. Revise o arquivo da execução em **Code** e aplique apenas o arquivo desejado.
- [ ] **14 · Exclusão**. Com uma CLI que edita arquivos diretamente, peça para remover um arquivo descartável em um patch. Confirme a exclusão na Timeline.
- [ ] **15 · Reversão individual**. Abra uma alteração com vários arquivos na **Timeline** e use **Revert file**. Apenas o arquivo escolhido deve voltar ao estado anterior.
- [ ] **16 · Versão completa**. Selecione uma alteração antiga, use **Compare with current** e confira os diffs. **Restore version** restaura o estado logo após a alteração escolhida e cria um novo registro reversível.
- [ ] **17 · Edição concorrente**. Abra a comparação em uma aba. Salve uma edição em outra. A prévia antiga deve ser rejeitada ao confirmar. Saia da comparação e abra novamente.
- [ ] **18 · Planejamento full-stack**. Em Plan, peça uma aplicação com API e frontend. Revise responsabilidades e contrato de rotas. A composição da equipe depende do modelo e da tarefa.
- [ ] **19 · Resume dentro de uma etapa**. Em um projeto de teste, peça ao agente para executar um script local que acrescente uma linha a um arquivo descartável via `run_media_pipeline`. Interrompa depois do resultado e antes de concluir a etapa. Troque de modelo, use **Resume** e confira que a primeira etapa concluída foi mantida. Se o agente pedir o mesmo script com os mesmos argumentos, confira o contador de repetições evitadas e a linha única no arquivo. Use **Redo from a step** para executar o script novamente.

## Voltar ao código anterior

Pare o servidor e preserve alterações locais. Para testar o ponto de retorno sem alterar a branch de trabalho, use uma pasta separada.

```sh
git worktree add --detach ../Synapse-anterior f4686f6
cd ../Synapse-anterior
npm ci
npm run build
```

A referência local `rollback/pre-0.2.0-f4686f6` aponta para o mesmo commit. Voltar ao código anterior não desfaz alterações de dados, envios ao Git remoto nem ações externas de ferramentas. Para restaurar arquivos de um projeto, use a Timeline.
