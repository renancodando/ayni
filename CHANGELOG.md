# Changelog

## 2.2.0-alpha.1

- Continua o treinamento do Leve e do Micro com fontes contemporâneas verificadas, diálogos de colaboradores e replay literário. Preserva os pesos anteriores como referência no histórico Git.
- Adiciona um ponteiro neural próprio para trechos da conversa, vínculos verificados, tratamento de correções e negação em formas delimitadas e um encoder contrastivo de 30 classes.
- Encaminha mensagens desconhecidas ao processamento neural em modo orientado, preserva verificadores e reforça a triagem de relevância. Registra resultados e falhas de criação e contexto em duas reservas.
- Adiciona ajuste local e reversível dos logits do AYNI-LM na consolidação, condicionado à autorização e a validação e retenção. Os testes cobrem promoção, reversão, integridade dos pesos e geração offline.

## 2.1.0-alpha.1

- Treina dois Transformers autoregressivos próprios do zero com BPE em português, ajuste conversacional e replay. Distribui Leve e Micro quantizados e validados por hash, com geração e cancelamento local em Worker, inclusive offline após carregar os pesos.
- Integra a geração experimental a contextos selecionados e preserva verificadores de memória, inferência e cálculo. Isola WebLLM/Qwen no painel legado. Adiciona um encoder próprio para inspeção de candidatos.
- Adiciona equações e sistemas lineares, conversões dimensionais e probabilidade elementar ao verificador. Adiciona composição tipada de habilidades com filtros e ordenação.
- Treina e avalia um preditor de transições em mapas reservados, verifica planos contra o simulador e permite investigações locais persistentes com pausa e retomada.
- Adiciona promoção autorizada e reversível da GRU na consolidação. Registra comparação de uma expansão de FFN com controle e um ensaio de STDP com atividade real.
- Integra modelo convolucional próprio de formas PNG, formatação segura de respostas e cópia de texto. Preserva pesos, backups, experimentos e memórias das versões anteriores.
- Publica relatórios de dados, treino e avaliação com separação de conjuntos e limites de generalização. Core e Advanced permanecem como configurações para pesquisa.

## 2.0.0-alpha.1

- Adiciona o orquestrador Gênese, o fluxo auditável de módulos e um verificador aritmético de frações.
- Preserva os motores da 1.0, migra dados locais e aceita backups antigos. Protege novos backups com SHA-256 e confirma a restauração no IndexedDB antes de trocar o estado em uso.
- Integra Qwen2.5 por WebLLM em Worker com três perfis, carregamento explícito, decodificação ajustável, limite de tempo e descarregamento. Adiciona normalização informal e recuperação lexical com sinais de contexto.
- Adiciona GridWorld com Q-learning, predição tabular, A*, exportação de experimentos e biblioteca de procedimentos sintetizados.
- Adiciona reversão de mutação neural, revisão local com replay experimental e busca em documentos textuais da sessão.
- Gera a distribuição estática com cache offline versionado e CSP de hospedagem. Validação em Chromium e benchmark inicial comparativo.

## 1.0.0 e anteriores

As mudanças históricas estão em [versoes-ate-1.0.md](docs/versoes-ate-1.0.md).
