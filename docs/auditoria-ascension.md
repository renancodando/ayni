# Ayni 2.2 · Auditoria e protocolo experimental

O baseline é `554055d36a5cac66883df7a614753393bfa32b83`, conferido na `main`. A execução no Linux x64 passou em 105 testes Node, seis testes de fundação Python/JavaScript, build e suíte Chromium 156 com rede desativada após carregar os pesos. O executor disponibiliza duas CPUs efetivas, 8 GiB no cgroup e nenhuma GPU disponível para PyTorch.

| Área auditada | Baseline e ponto de intervenção |
| --- | --- |
| `training/`, `models/`, `language/ayni-lm/` | Decoder com RoPE, RMSNorm, GELU, embeddings compartilhados, cache KV, BPE de bytes e pesos INT8. Leve 479.904 e Micro 4.196.608 parâmetros treinados. Core 13.767.552 e Advanced 29.368.832 configurados. Treino processou 3.494.400 e 2.048.000 alvos de pré-treino, com 1.146 diálogos, principalmente combinações procedurais de respostas curtas. |
| `core/genese.js`, `cognicao.js`, `linguagem.js`, `nucleo.js` | Verificadores preservam lógica, cálculos, habilidades e confirmação de conhecimentos. O roteamento orientado aceita poucos tipos do interpretador anterior. O encoder só opina quando a estratégia antiga já admitiu geração. Partes importantes do histórico são filtradas quando uma afirmação só obteve resposta de desconhecimento. |
| `sequencia.js`, `dialogo-neural.js`, `core/consolidacao/` | GRU de 9.516 parâmetros suporta treino, validação, consolidação e reversão. O Transformer usa sessões de inferência sobre pesos fixos. Retenção literária do Leve implementada em treino externo, com checkpoints AdamW. |
| `language/ayni-lm/semantica.js`, `language/atencao.js` | Encoder de 76.944 parâmetros acerta 20/36 em classificação no conjunto reservado, contra 21/36 de trigramas. Candidatos não são usados como evidência factual. A recuperação que abastece o prompt é predominantemente lexical. |
| `world/`, `neural/`, `skills/`, `multimodal/` | MLP de transição 508 parâmetros e GridWorld tabular, expansão FFN avaliada contra controle e rejeitada, STDP pareada e DSL tipada. CNN de 2.255 parâmetros classifica três formas. Documentos de sessão são textuais e áudio, fala e PDF permanecem pendentes. |
| `migration/`, `memoria.js` | IDB `ayni-local` e backups versionados com SHA-256. Dados, pesos pessoais, grafo, habilidades, configurações e checkpoints seguem preservados. Alterações de memória permanecem fora da autoridade de modelos. |
| `tests/`, `docs/benchmarks/` | Ambas as redes acertaram 0/36 em contexto estrito, multiturno e negação. Na bateria cognitiva, os modelos isolados passaram 1/11 cada e a arquitetura integrada, 8/11 usando verificadores. Os benchmarks históricos permanecem congelados para comparação. |

## Critérios registrados antes do treino

- **Contexto e negação**. Avaliação de apontamento por igualdade do trecho normalizado, acerto por família e abstenção, desagregados por posição e comprimento. Treino, seleção e teste usam redações e entidades separadas. Metas de pesquisa de 85% em contexto e negação, 90% em recuperação de entidades, precisão de seleção de pelo menos 90% diante de respostas emitidas. Use a validação na promoção e reporte o teste reservado uma vez por candidato final. Conservar os resultados do baseline nos mesmos casos.
- **Geração**. Separar perplexidade de qualidade aberta. Avaliar se textos referenciam assunto solicitado e entidades, registrar reprodução literal e exemplos de falhas. Comparar com a saída antiga e avaliar retenção com textos reservados. As métricas não atestam naturalidade sem avaliação humana. Respostas de cálculo, dedução e efeitos na memória continuam sob os verificadores.
- **Semântica**. Comparar recuperação lexical, encoder próprio e combinação. Exigir ganho em conjunto reservado antes de usar resultados semânticos como evidências principais. Para roteamento distinguir intenção desconhecida, avaliar cobertura e erro entre os exemplos aceitos. Meta inicial de 85% em intenções e 80% em informalidade.
- **Progressão**. Uma melhoria em validação e teste contextual, retenção e custo mensurado antecedem a expansão de escala. Manter artefatos da versão 2.1 acessíveis pelo commit de referência. A alpha deve funcionar com o núcleo e pesos próprios sem inferência externa.

## Implantação

O deploy da aplicação `ayni` da 2.1 foi verificado em produção. O GitHub lista uma implantação distinta no projeto `training`. A leitura direta dos eventos da implantação `dpl_4czaiJdoWYY98krKot7GyABDf5x9` retornou HTTP 403 para o escopo da equipe, inclusive ao usar o identificador explícito da equipe. A descrição do check não fornece a causa. A hospedagem desse projeto não faz parte do runtime do Ayni. [Deploy independente](https://vercel.com/renancodandos-projects/training/4czaiJdoWYY98krKot7GyABDf5x9)
