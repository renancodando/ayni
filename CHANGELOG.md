# Changelog

## 2.0.0-alpha.1

- Adiciona o orquestrador Gênese, o fluxo auditável de módulos e um verificador aritmético de frações.
- Preserva os motores da 1.0, migra dados locais e aceita backups antigos. Protege novos backups com SHA-256 e confirma a restauração no IndexedDB antes de trocar o estado em uso.
- Integra Qwen2.5 por WebLLM em Worker com três perfis, carregamento explícito, decodificação ajustável, limite de tempo e descarregamento. Adiciona normalização informal e recuperação lexical com sinais de contexto.
- Adiciona GridWorld com Q-learning, predição tabular, A*, exportação de experimentos e biblioteca de procedimentos sintetizados.
- Adiciona reversão de mutação neural, revisão local com replay experimental e busca em documentos textuais da sessão.
- Gera a distribuição estática com cache offline versionado e CSP de hospedagem. Validação em Chromium e benchmark inicial comparativo.

## 1.0.0 e anteriores

As mudanças históricas estão em [versoes-ate-1.0.md](docs/versoes-ate-1.0.md).
