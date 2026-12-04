# Treinamento e model card · Cognitive Ascension

Leve e Micro continuam a linhagem dos modelos próprios 2.1, inicializada do zero pelo Ayni. O catálogo seleciona os pesos da 2.2 por perfil. O commit `554055d` mantém os binários e manifestos anteriores para comparação. [Model card do baseline](ayni-lm-model-card.md)

| Modelo | Forma | Parâmetros base | Alterados no ajuste 2.2 | Contexto de inferência | Pesos |
| --- | --- | ---: | ---: | ---: | ---: |
| Leve | 3 camadas, dimensão 96, 4 cabeças, FFN 384, vocabulário 1.536 | 479.904 | 479.904 | 256 tokens | 498.440 bytes INT8 |
| Micro | 4 camadas, dimensão 256, 4 cabeças, FFN 1.024, vocabulário 4.096 | 4.196.608 | 4.196.608 | 512 tokens | 4.256.776 bytes INT8 |
| Core | 6 camadas, dimensão 384, 6 cabeças, FFN 1.536, vocabulário 8.192 | 13.767.552 | — | Configuração de 1.024 | Treinamento pendente |
| Advanced | 8 camadas, dimensão 512, 8 cabeças, FFN 2.048, vocabulário 8.192 | 29.368.832 | — | Configuração de 2.048 | Treinamento pendente |

As bases ativas mantêm embeddings compartilhados, RoPE, atenção causal, RMSNorm, GELU e cache KV. O pré-treino continuado e o ajuste de diálogo treinaram todos os parâmetros. O ajuste usa janelas de até 220 tokens no Leve e 300 no Micro. Os limites do ponteiro, de até 384 palavras em 20 mensagens, pertencem a um modelo distinto e não ampliam a janela do Transformer. [Manifesto Leve](../models/catalogo/leve/manifesto.json) · [Manifesto Micro](../models/catalogo/micro/manifesto.json)

## Dados

- **Tatoeba**. O arquivo detalhado verificou SHA-256, licença **CC BY 2.0 França** e código de idioma `por`. Os autores são os colaboradores indicados por sentença no snapshot. A preparação mantém arquivos de IDs de origem e seus hashes ao lado dos lotes. As partições usam atribuição de origem e a deduplicação dá prioridade às reservas. O treino contém 335.489 sentenças aprovadas. Com o vocabulário Leve são 6.228.098 posições e 1.431 IDs distintos. No Micro são 5.328.154 posições e 3.907 IDs distintos. Há variedades diferentes de português na fonte. O snapshot original é necessário para reprodução exata caso o endpoint móvel mude. [Downloads e atribuição](https://tatoeba.org/en/downloads) · [Licença](https://creativecommons.org/licenses/by/2.0/fr/)
- **OpenAssistant OASST1**. O snapshot é público e licenciado sob Apache 2.0. O filtro exige pt-BR, revisão humana positiva, origem declarada como não sintética, flags de qualidade e ausência de sinal de dados pessoais. Árvore de conversa determina a partição. O filtro de caracteres e padrões de privacidade rejeita endereços eletrônicos, URLs, cadeias longas de dígitos e aparentes segredos. Em treinamento restaram 38 diálogos no Leve e 73 no Micro. A diferença vem do orçamento por tokens. Os transcritos, pseudônimos e dados brutos ficam fora do Git. O filtro reduz riscos dentro dos campos disponíveis e a proveniência não demonstra remoção completa de dados pessoais. [Dataset](https://huggingface.co/datasets/OpenAssistant/oasst1) · [Licença do snapshot](https://huggingface.co/datasets/OpenAssistant/oasst1/raw/fdf72ae0827c1cda404aff25b6603abec9e3399b/LICENSE)
- **Machado de Assis e diálogos originais**. O corpus literário de domínio público mantém as mesmas obras reservadas da 2.1. O ajuste combina roteiros originais de contextos, relatos e narrativas, mais dados de conversa da 2.1. Deduplicação exata e MinHash com confirmação por Jaccard fazem parte da preparação. São 2.228 registros de diálogo do Leve e 2.263 do Micro, com famílias sintéticas predominantes. Nenhuma conversa privada foi incorporada ao catálogo. [Fontes e hashes](../training/fontes.json) · [Pipeline](../training/corpus_ascension.py)

As posições de treinamento disponíveis em Tatoeba e na literatura somam aproximadamente 9,96 milhões para o tokenizador Leve e 8,38 milhões para o Micro. Cada perfil processou apenas uma parte dessas posições na continuação. Os números de diálogos ficam abaixo da meta de 10 mil. Tokens repetidos em épocas entram separadamente na contagem de processamento.

## Resultados do treino

| Medida | Leve | Micro |
| --- | ---: | ---: |
| Continuação de pré-treino, passos / posições-alvo | 460 / 588.800 | 380 / 291.840 |
| Ajuste publicado, passo / posições-alvo | 525 / 85.495 | 595 / 59.043 |
| Posições de replay literário no checkpoint | 588.000 | 399.840 |
| Perda contemporânea da 2.1 FP32 → 2.2 INT8 | 4,850 → 3,740 | 5,271 → 4,131 |
| Perda em diálogo reservado da 2.1 FP32 → 2.2 INT8 | 2,027 → 1,852 | 3,791 → 3,404 |
| Perda em diálogo histórico da 2.1 FP32 → 2.2 INT8 | 1,410 → 1,337 | 1,635 → 1,536 |
| Perda em retenção literária 2.1 FP32 → 2.2 INT8 | 3,994 → 4,019 | 4,429 → 4,472 |
| Tempo de continuação / tempo até o ajuste selecionado | 33,0 s / 70,2 s | 100,2 s / 263,5 s |
| Pico de RSS no ajuste | 478.116 KiB | 766.588 KiB |

Perdas em nats por token-alvo. Perplexidade é `exp(perda)`. O corpus de diálogo reservado tem 79 registros Leve e 84 Micro. Os resultados são comparáveis dentro de cada vocabulário. Hardware Linux x64, AMD EPYC 9V45, duas CPUs efetivas por cgroup, PyTorch 2.9.1 CPU com uma thread por execução. A avaliação também registra pesos base, FP32 antes da quantização e continuação de pré-treino como ablação. [Medições Leve](benchmarks/ascension/leve.json) · [Medições Micro](benchmarks/ascension/micro.json)

**Encoder e ponteiro**. O encoder tem 159.648 parâmetros, dimensão 96, 30 classes e objetivo contrastivo supervisionado. O ponteiro tem 159.764 parâmetros, embeddings de palavra e fragmentos, convoluções e apontamento condicionado à pergunta com classe de abstinência. Os relatórios registram configurações, perdas, calibração candidata e linguagens reservadas. [Encoder](benchmarks/ascension/semantica.json) · [Ponteiro](../models/contexto/manifesto.json)

**Adaptação especializada**. O LoRA misto de posto 16 piorou a perda em relatos reservados dos dois modelos. As experiências narrativas de posto 8 melhoraram a perda de continuação em conjuntos pequenos. Uma cópia do Leve com ajuste integral atingiu 3,890 contra 4,374 nats ponderados em três referências reservadas. Em geração aberta, os três tipos de adaptação ainda produziram frases desconectadas. As bases publicadas seguem sem esses artefatos de estilo. Os experimentos e o formato testado continuam reproduzíveis. [LoRA Leve](benchmarks/ascension/lora-leve.json) · [LoRA Micro](benchmarks/ascension/lora-micro.json) · [Ajuste integral](benchmarks/ascension/narrativa-integral.json) · [Hu et al.](https://arxiv.org/abs/2106.09685)

## Reproduzir

Use Python 3.11+ e um ambiente com as dependências fixadas em `training/requirements.txt`. Ajudas de execução e treino para os checkpoints originais ficam no model card 2.1. Defina `base` como a pasta com os corpora, diálogos e checkpoints reproduzidos da 2.1. A pasta `training/runs` fica fora do Git. [Reprodução 2.1](ayni-lm-model-card.md#reprodução-em-cpu)

```sh
run=training/runs/ascension
mkdir -p "$run"
curl -fL 'https://huggingface.co/datasets/OpenAssistant/oasst1/resolve/fdf72ae0827c1cda404aff25b6603abec9e3399b/2023-04-12_oasst_ready.messages.jsonl.gz' -o "$run/oasst.jsonl.gz"
curl -fL 'https://downloads.tatoeba.org/exports/per_language/por/por_sentences_detailed.tsv.bz2' -o "$run/tatoeba.tsv.bz2"
python training/contextos.py --saida "$run/contextos"
python training/contextos.py --enriquecido --saida "$run/contextos-lexemas"
python training/treino_contexto.py --dados "$run/contextos-lexemas" --saida "$run/ponteiro" --passos 1120 --threads 1
python training/roteamento_dados.py --saida "$run/intencoes"
python training/semantica.py --dim 96 --revisao v2 --passos 650 --corpus "$base/leve" --dialogos "$run/intencoes" --saida "$run/semantica"

for perfil in leve micro; do
  python training/corpus_ascension.py --base "$base/$perfil" --saida "$run/$perfil-tatoeba" texto --arquivo "$run/tatoeba.tsv.bz2"
done
python training/treinar.py --perfil leve --corpus "$run/leve-tatoeba" --iniciar "$base/leve-replay/melhor.pt" \
  --saida "$run/leve-contemporaneo" --passos 460 --lote 10 --sequencia 128 --taxa .00044 --warmup 35 --avaliar-a-cada 100 --threads 1
python training/treinar.py --perfil micro --corpus "$run/micro-tatoeba" --iniciar "$base/micro-replay/melhor.pt" \
  --saida "$run/micro-contemporaneo" --passos 380 --lote 6 --sequencia 128 --taxa .00029 --warmup 28 --avaliar-a-cada 95 --threads 1
python training/corpus_ascension.py --base "$base/leve" --saida "$run/dialogos-leve" dialogos \
  --oasst "$run/oasst.jsonl.gz" --legados "$base/dialogos" --contexto "$run/contextos" --sequencia 220
python training/corpus_ascension.py --base "$base/micro" --saida "$run/dialogos-micro" dialogos \
  --oasst "$run/oasst.jsonl.gz" --legados "$base/dialogos" --contexto "$run/contextos" --sequencia 300
python training/treinar.py --perfil leve --corpus "$base/leve" --dialogos "$run/dialogos-leve" \
  --iniciar "$run/leve-contemporaneo/melhor.pt" --saida "$run/leve-instrucao" --passos 730 --lote 10 --sequencia 220 \
  --taxa .00048 --warmup 32 --avaliar-a-cada 75 --replay .37 --threads 1
python training/treinar.py --perfil micro --corpus "$base/micro" --dialogos "$run/dialogos-micro" \
  --iniciar "$run/micro-contemporaneo/melhor.pt" --saida "$run/micro-instrucao" --passos 680 --lote 6 --sequencia 300 \
  --taxa .00030 --warmup 30 --avaliar-a-cada 85 --replay .40 --threads 1
```

Para avaliar e exportar, faça uma cópia da 2.1 com `git archive 554055d` em `$baseline21`. Os relatórios de execução separam nome de modelo, pesos, provedor de dados e avaliação. Repita com `perfil=micro`, `seq=300` e sem `--semantica` no segundo perfil.

```sh
perfil=leve
seq=220
python training/avaliar_ascension.py --perfil "$perfil" --sequencia "$seq" --literario "$base/$perfil" \
  --contemporaneo "$run/$perfil-tatoeba" --dialogos "$run/dialogos-$perfil" --dialogos-anteriores "$base/dialogos" \
  --baseline "$base/$perfil-replay/melhor.pt" --pre "$run/$perfil-contemporaneo/melhor.pt" --ajuste "$run/$perfil-instrucao/melhor.pt" \
  --catalogo "$run/catalogo-$perfil" --manifesto-anterior "$baseline21/models/catalogo/$perfil/manifesto.json" \
  --relatorio "$run/$perfil.json" --semantica "$run/semantica"
python training/adaptar_linguagem.py --perfil "$perfil" --checkpoint "$run/$perfil-instrucao/melhor.pt" \
  --tokenizador "$base/$perfil/tokenizers.json" --catalogo "$run/catalogo-$perfil" --relatorio "$run/lora-$perfil.json"
python training/treino_narrativa.py --checkpoint "$run/leve-instrucao/melhor.pt" \
  --tokenizador "$base/leve/tokenizers.json" --saida "$run/narrativa"
PYTHONPATH=training python -m unittest discover -s training/tests -v
```

Use cópias locais de confiança para retomar checkpoints. `treinar.py` conserva pesos, AdamW, ordem e estado aleatório com `--retomar` e o mesmo contrato. `treino_contexto.py` conserva o checkpoint independente. Os pesos ativos no navegador têm formato binário, hash e origem vinculada ao manifesto. Ficam fora do bundle inicial os pesos maiores, incluindo o Leve e o Micro. As experiências privadas de ajuste local permanecem no IndexedDB do dispositivo.
