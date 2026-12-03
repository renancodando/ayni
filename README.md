# Ayni 2.0.0-alpha.1 · Projeto Gênese

Plataforma experimental de IA local, desenvolvida por **RNCWEB — Renan Pereira Fabres**. O navegador mantém os ensinamentos, experiências, relações, pesos próprios e configurações no IndexedDB. O projeto continua utilizável sem conta nem API de inferência.

## Executar

Use Node 22 ou posterior.

```sh
npm ci
npm run build
npm run preview
```

Abra `http://localhost:3000/#conversa`. Use HTTPS ou localhost para verificação de backups, Service Worker e WebGPU. `AYNI_PORT` define outra porta da prévia. O build gera `dist/`. A Vercel usa a mesma saída e aplica os cabeçalhos de `vercel.json`.

## Usar

- **Conversa** usa os motores próprios. Experimente «oi ayni, td bm?», «to cansado hj», «trabalhei dms» ou «Quanto é 1/3 + 1/6?». Para ensinar «Thor é um cachorro», confirme a proposta no chat. Abra **Evidências e execução** para consultar a origem, as operações executadas e os tempos medidos.
- **Modelos locais** habilita o modo híbrido mediante carregamento explícito. Confira perfil, origem, licença, tamanho aproximado e requisitos antes de baixar. A origem dos pesos é a Hugging Face e os binários WebAssembly estão no GitHub. As mensagens são processadas no navegador.
- **Laboratório** inspeciona e treina a MLP e a rede LIF preexistentes. Em uma rede de usuário, a última mutação aceita gera um checkpoint que pode restaurar apenas a rede afetada.
- **Mundo virtual** treina Q-learning, compara a política aprendida com uma política aleatória, mede a tabela de transições e verifica um plano A*. Reexecute configurações e exporte JSON ou CSV.
- **Habilidades** sintetiza funções lista numérica → número com conjuntos distintos de treino, validação e teste. Após aprovar uma média, use «Use Média em 10 11 12 13 14».
- **Consolidação** revisa contradições e mede replay experimental da GRU. Ative a revisão durante a ociosidade se desejar.
- **Documentos** indexa texto UTF-8 no Worker desta sessão e cita nome e linha. Os arquivos saem da memória quando são removidos ou a página é recarregada.

Em **Dados locais**, exporte um backup antes de mudar de origem, navegador ou versão. O backup da alpha tem integridade SHA-256 e importa JSON bruto da 1.0. Em **Memória**, as cópias anteriores permitem recuperação. Reiniciar o cérebro elimina também as cópias locais. Arquivos previamente exportados ficam sob seu controle. Limpe os pesos pré-treinados separadamente em **Modelos locais**.

## Verificação

```sh
npm test
npm run test:e2e
npm run benchmark
```

A suíte de navegador usa Chromium via Playwright Core. Informe `AYNI_CHROMIUM=/caminho/do/chromium` quando necessário. O teste opcional `AYNI_TESTAR_MODELO=1 npm run test:e2e` baixa o perfil econômico e exercita WebGPU. O cache da aplicação é aquecido após a instalação do Service Worker. No Cloud com WebGPU por software, o modelo econômico recarregou offline e a geração excedeu o limite de 90 segundos.

Consulte a [arquitetura](docs/genese-arquitetura.md), a [matriz de implementação](docs/matriz-genese.md), a [auditoria da 1.0](docs/auditoria-1.0.md), o [benchmark](docs/benchmark-alpha.1.json), o [relatório de validação](docs/relatorio-alpha.1.md) e o [changelog](CHANGELOG.md). A [documentação histórica](docs/versoes-ate-1.0.md) descreve as funções preservadas.
