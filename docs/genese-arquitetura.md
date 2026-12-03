# Arquitetura da alpha Gênese

## Fluxo em execução

```mermaid
flowchart TD
    A[Mensagem] --> B[Orquestrador Gênese]
    B --> C[Adaptadores do Ayni 1.0]
    C --> D[Verificação matemática e habilidades]
    D --> E{Conhecimento suficiente ou resultado protegido?}
    E -->|Sim| F[Resposta própria e evidências]
    E -->|Lacuna com modelo carregado| G[Recuperação contextual]
    G --> H[Worker WebLLM]
    H -->|Texto| I[Resposta experimental]
    H -->|Tempo limite ou falha| F
    F --> J[Registro episódico]
    I --> J
    J --> K[IndexedDB]
```

`core/genese.js` registra somente as fases chamadas. O `EventTarget` em `core/eventos.js` emite contratos versão 1 com ID local de ciclo, módulo, duração em ms e resultado. O chat restringe a entrada a 300 caracteres, controla um turno de cada vez e fornece cancelamento ao Worker. O tempo do cálculo síncrono próprio é limitado por orçamentos estruturais. As pausas do Worker não interrompem JavaScript síncrono em execução.

As rotas próprias mantêm as regras de confirmação dos motores antigos. O verificador analisa expressões em uma árvore restrita, avalia frações com BigInt e distingue raízes aproximadas. Se um exemplo ensinado divergir, o chat apresenta as duas saídas e preserva o exemplo. O grafo existente carrega relações positivas e negativas, e a busca em largura registra premissas. As habilidades aprovadas passam por um interpretador fechado com limite de cinco nós e 32 números.

## Linguagem e atenção

A expansão token a token trata abreviações em composição. Relatos de cansaço e a causa sugerida pela mensagem seguinte têm tratamento no modo próprio. As outras situações passam pelo roteamento preexistente ou pela geração opcional. As 20 expressões pedidas são usadas como testes de expansão, incluindo casos cujo texto não precisa mudar. Isso mede normalização e cobre apenas três cenários de conversa no benchmark.

A recuperação usa cosseno lexical, cosseno de trigramas, proveniência e recência. A recência soma peso após a seleção por relevância textual. Os sinais e as fontes podem ser inspecionados por resposta. O contexto inclui até quatro turnos recentes e quatro evidências. A evidência é oferecida ao modelo como dados. A saída do modelo é texto em DOM seguro e não pode iniciar ações, ensinar fatos, alterar permissões ou executar procedimentos. O Ayni não fornece acesso a estados internos do Transformer. Busca com embeddings semânticos, histórico resumido e calibração factual permanecem pendentes.

## Runtime generativo e segurança

WebLLM reúne a engine WebGPU, tokenização do modelo, pré-processamento e streaming em um runtime. Foi selecionado para o caminho WebGPU; alternativas ONNX/WASM podem atender dispositivos com outras restrições, mas exigem validação própria de kernels, pesos, qualidade e memória. O build empacota apenas o WebLLM como runtime de inferência. esbuild e Playwright Core são ferramentas de desenvolvimento. WebLLM e os três Qwen2.5 escolhidos usam Apache 2.0. As dependências transitivas têm licenças documentadas em seus pacotes. O npm audit verifica o catálogo de advisories e não substitui a revisão de licenças.

| Perfil | Qwen2.5 MLC, q4f32_1 | Download aproximado | VRAM estimada pelo catálogo |
| --- | ---: | ---: | ---: |
| Econômico | 0,5 B | 296 MB | 1.061 MB |
| Equilibrado | 1,5 B | 887 MB | 1.889 MB |
| Avançado | 7 B | 4.303 MB | 5.901 MB |

Tamanhos obtidos pela lista de arquivos das revisões em `src/language/modelos.js` e pelo tamanho publicado dos binários. VRAM é estimativa do catálogo do WebLLM, não medição no navegador. Cada modelo tem contexto de 4.096 tokens, limite de geração conforme perfil, Top-p e temperatura ajustáveis, penalidade de repetição de 1,1 e streaming. Top-k e resumo progressivo aguardam implementação. O mecanismo de cache do runtime é separado do Service Worker do aplicativo. Carregamento cancela pela interrupção do Worker. Geração tem 90 s de limite, após os quais o modo próprio responde. Perfis maiores precisam ser medidos em hardware compatível.

O app aplica CSP sem JavaScript inline e permite a compilação de WASM. Mensagens e documentos são renderizados como texto. A interface não usa APIs de inferência remota nem envia telemetria. Os arquivos públicos de configuração, tokenizer, pesos e WASM só são requisitados após a ação de carregamento.

## Persistência e recuperação

A origem de hospedagem e o esquema físico existente do IndexedDB são mantidos. `migration/memoria.js` valida e reconstrói estruturas da 1.0. Campos experimentais têm contratos próprios. O envelope v2 é `{formato,versao,sha256,dados}`, com digest da serialização JSON de `dados`. Detecta corrupção acidental e não autentica o autor do backup. Dados do projeto permanecem privados por origem; o navegador pode removê-los sob pressão de armazenamento. Exportações permitem mantê-los fora da origem. A troca de memória usa uma transação, com revisão contra gravação de abas antigas. A recuperação descarta propostas transitórias. Uma exclusão integral remove cópias do IndexedDB, inclusive pesos próprios. O cache do modelo auxiliar e arquivos exportados são recursos separados.

O build registra hashes SHA-256 dos recursos da distribuição. O Service Worker instala a nova coleção com `Cache.addAll` e deixa a versão anterior ativa durante a atualização. Recarregue após fechar outras abas se uma atualização continuar aguardando. Se a instalação inicial falhar, visite a página online novamente. Assets grandes dos modelos são carregados somente pelo módulo opcional.

## Experimentos

GridWorld usa Q-learning tabular epsilon-greedy, limite de 80 passos por episódio e recompensa de chegada, movimento ou colisão. A previsão tabular armazena a próxima posição observada (dinâmica determinística). A avaliação distingue acerto de cobertura e usa partidas separadas, no mesmo mapa. A* usa Manhattan e custo unitário. Um plano inferido é reproduzido no simulador antes de ser marcado verificado.

A síntese enumera agregados e aritmética com até 3.200 candidatos. Treino e validação participam da seleção. Apenas o candidato selecionado passa pelo teste final. Uma falha encerra a busca. A biblioteca mantém até 50 versões de habilidades e valida todo procedimento ao importar. A edição é por nova versão. A aplicação pelo painel permite escolher versões anteriores.

A consolidação tem uma tarefa por vez, espera de 30 s após interação e intervalo mínimo de 5 min entre tentativas automáticas. Interação e ocultação interrompem o Worker. O limite de execução é de 10 s. A revisão salva relatório e mantém o modelo ativo. O replay contabiliza as perdas separadas. A reexecução inicia a partir do estado persistido; não existe continuação de uma época parcial.

## Referências

- [A formal basis for the heuristic determination of minimum cost paths, Hart, Nilsson e Raphael](https://doi.org/10.1109/TSSC.1968.300136)
- [Q-learning, Watkins e Dayan](https://doi.org/10.1007/BF00992698)
- [WebLLM, MLC AI](https://github.com/mlc-ai/web-llm)
- [Qwen2.5 Technical Report](https://arxiv.org/abs/2412.15115)
- [Learning Phrase Representations using RNN Encoder–Decoder, Cho et al.](https://arxiv.org/abs/1406.1078)
- [Adam, Kingma e Ba](https://arxiv.org/abs/1412.6980)
