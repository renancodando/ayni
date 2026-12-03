# Relatório de validação · 2.0.0-alpha.1

Branch de desenvolvimento `genesis/2.0-alpha`. Ayni 1.0 em `322b29ce1ac45829f8eb7f8eaaf84688fb0507c5` é o baseline. Autoria do projeto RNCWEB — Renan Pereira Fabres.

## Resultados executados

| Verificação | Resultado |
| --- | --- |
| Baseline Node | 65 testes aprovados |
| Alpha Node | 87 testes aprovados |
| Build estático | 62 recursos no manifesto, Worker empacotado e Service Worker gerado |
| Chromium 156.0.8078.79 | Conversa, dedução, cálculo, migração de IndexedDB 1.0, treino GRU, backup, importação, exclusão integral e navegação |
| Chromium offline | Recarga, conversa e inferência sobre estado restaurado, cálculo, Worker GridWorld, síntese de habilidade, busca textual, consolidação manual e agendada com relógio simulado |
| Layout | Campo do chat e rolagem horizontal verificados em 320, 375, 390, 430, 768, 1024, 1440 e 1920 px |
| Rede e console | Zero requisições externas no modo próprio e zero erros de console ou página nos casos do smoke |
| Híbrido Qwen2.5 0,5 B | Pesos carregados via WebGPU e carregados novamente com rede desativada. A geração com SwiftShader teve timeout após 90 s no executor. O roteador registrou a falha e a interface recuperou o modo próprio. |
| Dependências | `npm audit` com zero advisories reportados nesta execução |
| Produção | Configuração de build estático para Vercel disponível. Alterações no branch de desenvolvimento. Deploy de produção, comparação com commit publicado e fumaça pública pendentes. |

## Comparação com 1.0

A suíte pequena de benchmark mediu os mesmos critérios em ambas as versões. A alpha passou em 3/3 cenários informais e 2/2 de aritmética, frente a 0/3 e 0/2 na 1.0. Ambas passaram nos casos de dedução, recuperação e lacuna. A latência p95 observada na alpha foi de 30,45 ms frente a 8,15 ms no baseline, com 45 chamadas por modo em Node. Essa amostra é insuficiente para estabelecer metas gerais. Consulte os dados de GridWorld, síntese, tempos e RSS no [resultado bruto](benchmark-alpha.1.json).

Na migração, foram preservados exemplos, pesos MLP e GRU, fatos, grafo, ocorrências e reservas de avaliação. Os testes verificam a leitura de um IndexedDB 1.0, o round trip de um backup com integridade e rejeição de alteração no conteúdo. A alpha mantém verificações, modelos e ferramentas da 1.0.

A validação completa do híbrido em GPU física, dos perfis maiores, de Firefox, Edge, Safari, de hardware móvel e de acessibilidade assistiva permanece pendente. As pendências funcionais e científicas estão na [matriz](matriz-genese.md). O [projeto de arquitetura](genese-arquitetura.md) registra algoritmos, limites e dependências.
