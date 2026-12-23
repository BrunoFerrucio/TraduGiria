# TraduGíria

Tradutor público de expressões brasileiras, com frontend React e API Node em TypeScript. O projeto tem um único arquivo de dependências travadas, na raiz. Não exige conta. O navegador guarda histórico e favoritos. O MongoDB guarda a memória compartilhada das respostas da IA, os votos e o orçamento.

## Como uma busca funciona

A consulta vai sempre do gratuito para o pago e para no primeiro passo que responder:

1. **Dicionário** ([terms.ts](apps/api/src/terms.ts), [lexicon.ts](apps/api/src/lexicon.ts) e [lessons.ts](apps/api/src/lessons.ts)). Funciona nos dois sentidos, em qualquer região, e entende “O que significa peixada?”.
2. **Grafia parecida.** Erros de digitação e palavras de mesmo som viram “Você quis dizer…?”.
3. **Memória.** Cada resposta da IA é guardada por 180 dias. Caixa, espaços, pontuação final e cidade do mesmo estado não geram outra cobrança. Uma dúvida é lembrada por 7 dias. Se o dicionário aprende uma gíria que está na frase, a resposta antiga deixa de valer e a IA é consultada mais uma vez.
4. **IA.** Uma chamada curta, só para o que nunca foi perguntado. Leva até quatro gírias do dicionário que aparecem na frase, mesmo conjugadas, no plural ou no outro gênero, com o outro sentido comum quando houver. Se o modelo não conhece o termo, o site passa para a busca.
5. **Busca na internet.** Só para expressões de até quatro palavras que a IA não conhece, com o Claude habilitado. É uma busca por expressão, só em dicionários (a lista está em `ai.ts`), custa até cerca de US$ 0,015 e tem limite de 20 por dia (`AI_SEARCHES_PER_DAY`), dentro do orçamento diário. Só vale resposta com fonte real. Sem isso, o site diz que não conhece.

O dicionário do projeto fica em `terms.ts`. O dia a dia é feito pelo painel, sem mexer em código.

O dicionário é a parte mais confiável. A IA pode errar com convicção em gírias regionais isoladas, por isso suas respostas aparecem como “Resposta da IA, pode errar” e só entram na página do dicionário depois de aprovadas por voto ou no painel.

## Painel de gírias

Abra [/admin](http://127.0.0.1:5173/admin) e entre com a senha de `ADMIN_PASSWORD`, no `.env` da raiz (12 caracteres ou mais). Sem senha, o painel fica fechado.

- **Adicionar e editar.** O que você salva vale na hora e tem prioridade sobre o dicionário do projeto e a IA.
- **Excluir.** Uma gíria sua é apagada. Uma gíria do projeto fica em **Ocultas** e pode ser restaurada.
- **Da IA.** Aprove, corrija ou descarte o que a IA respondeu. Descartar faz o site dizer que não conhece a palavra, sem nova cobrança.

- **Sugestões.** Reúne o que o público envia e o que a pesquisa encontra. Você pode decidir sozinho ou pedir ajuda da IA, e aprovar ou recusar em lote.
  - **Pesquisar gírias com IA** busca gírias novas do estado filtrado na internet e valida cada uma em outra busca.
  - **Validar com IA** confere o que já está na fila e mostra um parecer com o motivo e a fonte. Custa cerca de US$ 0,015 por gíria e conta no limite diário. Só funciona com o Claude habilitado.
  - A IA nunca publica. Só o que você aprova aparece no site.

O público usa **Sugerir gíria** (rodapé e Dicionário) e **Sugerir correção** (abaixo de cada resposta). Não pedimos nome nem contato, e quem envia só vê que a sugestão será avaliada.

As gírias ficam na coleção `entries` do MongoDB. **Para o painel local alterar o site publicado, os dois precisam usar a mesma `MONGODB_URI`.** O outro servidor percebe a mudança em até 30 segundos de uso. Sem URI, tudo fica em `.cache/mongo`, só neste computador. A sessão dura 8 horas ou até fechar a aba, e cinco senhas erradas bloqueiam novas tentativas por 15 minutos.

## Buscar gírias com o Claude Code

A skill `/buscar-girias` pesquisa, valida e envia gírias para a fila de Sugestões. Exemplos:

```text
/buscar-girias Pernambuco 40
/buscar-girias futebol em Porto Alegre, 20, ambos
```

- O agente `pesquisador-de-girias` (Sonnet, esforço médio) lê as páginas e grava um arquivo com fontes. O `validador-de-girias` (Sonnet, esforço alto) confere cada uma em outra fonte. Depois você confirma no `/admin`.
- O destino pode ser `local`, `plataforma` ou `ambos`. A plataforma precisa de `PLATAFORMA_URL` no `.env`, com o endereço HTTPS da API publicada, e de `PLATAFORMA_ADMIN_PASSWORD` se a senha de lá for outra.
- As regras de qualidade e o formato estão em [guia.md](.claude/skills/buscar-girias/guia.md). O mesmo comando funciona sem o Claude: `npm run girias`.

## Rodar o site

Use Node 24 ou 26 e npm. Execute na raiz do repositório.

```sh
npm ci
npm run dev
```

- Interface em [127.0.0.1:5173](http://127.0.0.1:5173/). Para testar, clique em **Afude**. Inverta as regiões ou experimente “Bah, que lugar tri!”.
- API em [127.0.0.1:3001/health](http://127.0.0.1:3001/health). O indicador `ai` mostra se existe modelo habilitado. Não verifica o saldo nem autentica no provedor.
- Para iniciar separadamente, use `npm run dev:api` e `npm run dev:web`. Interrompa o processo anterior antes de ocupar as mesmas portas.
- Em desenvolvimento sem URI, o servidor inicia um MongoDB local que guarda os dados em `.cache/mongo`. O primeiro uso precisa baixar o binário. A produção exige `MONGODB_URI`.
- Sem IA, há exemplos e verbetes reais no catálogo inicial. Frases inéditas podem mostrar trechos reconhecidos ou uma mensagem de indisponibilidade. Os resultados representam usos possíveis, sem exclusividade regional. A base de cidades não comprova que haja gírias verificadas para cada localidade.

## Ensinar e corrigir traduções

1. Selecione as regiões e o contexto de fala. Digite a expressão, clique em **Ensinar**, informe a tradução e salve. A combinação inclui a origem automática ou manual, o destino e os dois contextos. Para editar ou excluir um exemplo, abra **Ensinar → Minhas traduções**.
2. O navegador guarda até 100 exemplos pessoais. Repetições são resolvidas no próprio dispositivo. Se autorizar **Usar como exemplo em frases maiores**, o exemplo correspondente mais longo poderá acompanhar a consulta à IA como referência. Essas consultas ficam fora do cache coletivo. Limpar os dados do site apaga os exemplos locais. Histórico e favoritos são listas independentes.
3. Para publicar uma gíria para todos, use o painel `/admin`. Para uma frase inteira com direção definida, use [lessons.ts](apps/api/src/lessons.ts). Cada exemplo tem uma direção regional, uma frase e seu sentido. Use `variants` para formas equivalentes e `context` para uma pista adicional em frases maiores. A edição do dicionário coletivo exige a senha do painel. A memória fornece exemplos na consulta, sem alterar os pesos dos modelos.

Experimente “Pega o TRI” com destino Paulista e compare com “Bah, que lugar tri!”. Em “Leivei Xixi”, o tradutor sugere “Levei um xixi” e apresenta a leitura figurada. Clique na grafia sugerida para confirmar. A aproximação tolera uma edição em uma palavra de uma expressão conhecida, com restrições para termos curtos e ambiguidades. Suposições não entram no cache.

## Testar os provedores

O código de integração está em [apps/api/src/ai.ts](apps/api/src/ai.ts). As requisições prontas estão em [apps/api/tradugiria.http](apps/api/tradugiria.http).

1. Use o arquivo privado `.env` na raiz. Em uma clonagem nova, copie [.env.example](.env.example) uma vez. Não substitua um arquivo com chaves existentes. Nunca coloque segredos no frontend ou em variáveis com prefixo `VITE_`.
2. Preencha apenas a chave do serviço desejado. Use `OPENAI_API_KEY`, `CLAUDE_API_KEY` ou `GEMINI_API_KEY`. Confirme se a conta tem acesso ao modelo e se o preço corresponde à tarifa ativa. O campo `INPUT_NUSD` ou `OUTPUT_NUSD` de cada modelo representa nanodólares por token. Multiplique a tarifa em dólares por milhão de tokens por 1.000. Consulte [OpenAI](https://developers.openai.com/api/docs/pricing), [Anthropic](https://platform.claude.com/docs/en/about-claude/pricing) e [Gemini](https://ai.google.dev/gemini-api/docs/pricing).
3. Deixe `AI_ENABLED=false` e execute **um** dos comandos abaixo. Cada comando testa uma frase sintética diretamente no provedor especificado, sem cache nem troca automática. Ele consome crédito real mesmo com a IA do site desativada.

```sh
npm run ai:test -- openai
npm run ai:test -- claude
npm run ai:test -- gemini
```

4. Para avaliar um modelo, execute por exemplo `npm run evaluate -- openai`. São 30 cenários pelo mesmo caminho do site, incluindo cinco recusas locais esperadas. Só os casos fora do dicionário consomem orçamento. A triagem por palavras não substitui revisão linguística. Verifique sentido, contexto, recusas, tempo e custo. Exija 27 acertos e todos os controles críticos antes de liberar o modelo. Se trocar o modelo ou as instruções, reavalie.
5. Para ativar o site, liste somente as combinações aprovadas em `QUALIFIED_MODELS` no formato `openai:gpt-5.4-mini,claude:claude-haiku-5-5,gemini:gemini-3.1-flash-lite`, sem espaços. Pode começar com apenas uma. Mude `AI_ENABLED=true`, reinicie a API e confira `/health`. O seletor ordena as opções aprovadas por custo estimado. Se quiser desempatar por latência medida, defina `OPENAI_LATENCY_MS`, `CLAUDE_LATENCY_MS` e `GEMINI_LATENCY_MS`.
6. Use uma frase nova. “Afude” já consta do dicionário e não é um bom teste de cobrança. O navegador não escolhe provedor. Para isolar um modelo, prefira o comando de teste.

**Banco para testes pagos.** Sem URI, a CLI e o modo de desenvolvimento com IA ativada mantêm o orçamento no diretório local `.cache/mongo`. Execute-os um de cada vez, pois usam a mesma pasta. Não apague essa pasta para reiniciar a cota. Para compartilhar o limite entre processos, máquinas, CLI e produção, configure **o mesmo banco Atlas e o mesmo nome de banco**. Cada banco independente tem contadores independentes.

## API HTTP

```sh
curl http://127.0.0.1:3001/api/translations \
  -H 'Content-Type: application/json' \
  -H 'X-Visitor: 50eab6b6-1ed6-4580-a2cb-27dab3993d84' \
  -d '{"text":"O vivente ficou faceiro com a notícia.","from":"RS","to":"SP"}'
```

Use uma sigla de UF, o código do município como string ou um ID de contexto de [packages/contracts/src/index.ts](packages/contracts/src/index.ts). A origem aceita também `auto`. Os campos opcionais `fromDetail` e `toDetail` permitem indicar bairro ou grupo. A origem automática é uma hipótese. `X-Visitor` é um UUID do navegador, não uma credencial.

| Rota | Comportamento |
|---|---|
| `GET /health` | Verifica o banco e indica se há modelos habilitados |
| `GET /api/dictionary?q=termo` | Filtra o dicionário e as gírias da IA aprovadas por voto |
| `POST /api/translations` | Aceita um exemplo opcional em `hint` com `text` e `translation` quando a expressão integra a frase. Retorna leitura, significado, alternativas e origem. `source` pode ser `dictionary`, `cache`, `ai` ou `suggestion`. O campo opcional `correction` indica a grafia sugerida |
| `POST /api/suggestions` | Recebe `term`, `uf`, `equivalent` e, se quiser, `example` e `note`, com `X-Visitor`. Vai para a fila do painel |
| `POST /api/votes` | Recebe `version` e `positive` booleano, com `X-Visitor`. Só resultados persistidos têm versão |

## Gestão de risco

- O servidor limita o tamanho da consulta a 500 caracteres e rejeita comandos reconhecidos antes da IA. O contador aparece a partir de 400. Filtros heurísticos podem errar. As respostas passam por validação de esquema e não são executadas.
- O teto de aplicação é US$ 1 por dia em horário de Brasília. Reservas no MongoDB antecedem cada chamada e incluem testes pagos e eventual alternativa. A estimativa usa o tamanho da entrada com folga e o limite de saída. Se o consumo não puder ser confirmado, o valor reservado permanece comprometido. Tarifas incorretas, cobranças externas ou tokens não informados podem gerar divergência com a fatura. Configure limites e alertas adicionais nas contas dos provedores.
- O serviço reserva saldo no documento diário de `usage_daily`. Se a reserva falhar, nenhuma nova chamada é iniciada. Consultas atendidas pelo dicionário ou cache continuam disponíveis se o MongoDB estiver acessível. Defina `AI_ENABLED=false` e reinicie para pausar o consumo no servidor.
- Três votos negativos com maioria negativa fazem a resposta aparecer como duvidosa. Votos nunca acionam a IA. Um identificador de navegador não garante uma pessoa única. Votos não são tratados como comprovação linguística. As rotas de administração exigem senha.
- Frases genéricas ficam no cache por até 180 dias, sem prorrogação. O banco elimina documentos vencidos por TTL. A aplicação verifica a data durante a leitura. Filtros de dados pessoais são conservadores, mas não infalíveis. Dados informados podem seguir para um provedor de IA. Não envie dados pessoais nos testes. As APIs de voz do navegador podem depender da plataforma.

## Verificação

```sh
npm run typecheck
npm test
npm run build
```

Os testes automáticos usam um MongoDB local isolado e requisições de IA simuladas, sem utilizar suas chaves. O build gera `apps/web/dist` e `apps/api/dist`. Para atualizar as localidades, execute `npm run cities` e confira o diff. A fonte é a [API de localidades do IBGE](https://servicodados.ibge.gov.br/api/v1/localidades/municipios). Dados e exemplos de gírias são independentes do IBGE.

## Publicação

1. **MongoDB Atlas.** Crie um usuário de banco com permissão de leitura e escrita somente no banco da aplicação. Use conexão segura e restrinja a rede aos endereços de saída autorizados. A API cria os índices ao iniciar. As coleções `translations`, `translation_cache`, `slangs`, `regions`, `reviews` e `meta`, de versões anteriores, não são mais usadas.
2. **Render.** Defina **Root Directory** como `apps/api` ou use o [render.yaml](render.yaml). O serviço compila com `npm ci && npm run build`, inicia com `npm run start` e recebe `PORT` do ambiente. Configure `MONGODB_URI`, `ADMIN_PASSWORD` e `ALLOWED_ORIGINS` com as origens exatas da interface, separadas por vírgula e sem barra final. Defina as variáveis de IA no ambiente do Render, sem subir o arquivo local. Confirme o caminho `/health`. Revise a configuração de proxy caso haja outras camadas na frente do Render.
3. **Vercel.** Importe o repositório e defina **Root Directory** como `apps/web`. [apps/web/vercel.json](apps/web/vercel.json) configura a saída, as rotas legais e os cabeçalhos de segurança. Defina `VITE_API_URL` com a URL HTTPS pública da API, sem `/api`. Defina `VITE_CONTROLLER_NAME` (empresa responsável) e `VITE_CONTACT_EMAIL` (contato público). Sem os dois, as páginas legais mostram um aviso de demonstração. Revise o texto de [privacidade e termos](apps/web/src/Legal.tsx) com o responsável, os contatos públicos apropriados, regiões, contratos, retenções e transferências de dados aplicáveis. O site não inclui formulário de atendimento.
4. **Homologação.** Valide o acesso direto a `/privacidade` e `/termos-de-uso`, uma busca, uma consulta repetida, um voto e o modo sem IA. Confira a origem permitida no Render. Monitore custos e erros antes de liberar o domínio. Os documentos legais são minutas e não certificam conformidade jurídica.
5. **Reversão.** Desative a IA e reimplante a última versão estável de cada serviço. Preserve o banco e os contadores. Faça backup antes de alterar índices, estrutura ou retenção. O domínio sugerido não é requisito para rodar o projeto.

