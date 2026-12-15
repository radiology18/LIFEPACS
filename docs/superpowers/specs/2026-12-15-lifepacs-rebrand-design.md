# LIFEPACS — Reformulação Visual, Logo e Polimento (Design Spec)

## 1. Intenção e Escopo
Dar ao **LIFEPACS** uma identidade visual própria (logotipo + novo subtítulo), remover todas as referências visíveis a **R3** e **Foco & Rotina**, redesenhar o cabeçalho para deixá-lo mais limpo e respirável, e aplicar um polimento visual sutil no restante da interface sem alterar o layout dos 4 módulos nem a paleta dark que o usuário já gosta.

## 2. Abordagens Consideradas
1. **Opção 1 — PACS + Pulso Vital (Escolhida):** Emblema geométrico em carbono escuro com anel/mira de gantry PACS + onda de pulso vital em gradiente ciano-azul; cabeçalho com trilho unificado (*segmented pill*) para as 4 abas e ações secundárias discretas; polimento de bordas, contraste e numerais tabulares.
2. **Opção 2 — 4 Quadrantes (Grid Modular):** Visual estilo Linear/Notion mais corporativo; descartada por perder o vínculo visual com o conceito PACS/Vida.
3. **Opção 3 — Estação PACS (Irmão do RadRef):** Monograma técnico `LP` espelhando o RadRef; descartada por ficar mais sóbria/técnica do que o desejado para um painel de vida pessoal.

## 3. Identidade & Logo
- **Nome:** **LIFE**`PACS` (wordmark em `Plus Jakarta Sans`, `LIFE` em branco nítido e `PACS` em destaque ciano).
- **Subtítulo:** `Central de Vida` (substitui `Foco & Rotina • Dashboard`).
- **Logotipo (`icons/icon.svg` + PNGs 192/512/maskable/apple-touch-icon + SVG inline no cabeçalho):**
  - Base squircle em carbono escuro (`#0c1220 → #060a12`) com borda hairline ciano sutil.
  - Anel segmentado de visor/gantry PACS com 4 marcações de mira nos eixos cardeais.
  - Linha contínua de pulso vital (onda ECG estilizada) atravessando o centro em gradiente ciano (`#22d3ee`) → azul (`#3b82f6`) com ponto focal luminoso.
- **Remoção total de "R3" visível:**
  - `<title>`: `LIFEPACS • Central de Vida`
  - `manifest.webmanifest`: `name: "LIFEPACS — Central de Vida"`, `short_name: "LIFEPACS"`, descrição atualizada.
  - Item padrão da agenda (`DEFAULT_SCHEDULE`): `"Estudo & Artigo da Semana"` (em vez de `"Estudo R3 / Artigo da Semana"`).
  - Arquivo de backup exportado: `backup-lifepacs-YYYY-MM-DD.json`.
  - **Restrição preservada:** a chave interna do Firebase Firestore (`appId = 'produtividade-r3'`) permanece inalterada para manter 100% da compatibilidade com os dados já salvos na nuvem.

## 4. Cabeçalho Redesenhado
- **Desktop (1 linha limpa):**
  - **Esquerda:** Logo SVG (38×38) + `LIFEPACS` + `Central de Vida` e data compacta separada por ponto sutil.
  - **Centro:** As 4 abas (`Foco & Estudo`, `Serviços & Plantões`, `Investimentos`, `Saúde`) agrupadas em um trilho único (`bg-slate-900/90 border border-slate-800/90 rounded-2xl p-1`), com aba ativa em pílula ciano-gradiente suave e inativas limpas sem bordas individuais pesadas (`switchMainTab` atualizado para manter esse estilo).
  - **Direita:** Pill discreto de status da nuvem + grupo compacto de botões de ícone para Backup / Restaurar (com tooltips claros) + botão `Instalar` quando aplicável.
- **Mobile:** Logo + marca/data à esquerda, ações compactas à direita e o trilho das 4 abas com scroll horizontal suave sem scrollbar visível.

## 5. Polimento Geral no Restante do App
- Adicionar fonte `Plus Jakarta Sans` para títulos/wordmark, mantendo `Inter` no corpo e `JetBrains Mono` nos números.
- Aplicar `color-scheme: dark`, `font-variant-numeric: tabular-nums` nos timers/métricas/valores financeiros e `:focus-visible` ciano consistente.
- Refinar `.glass-card` (superfície mais calibrada, borda hairline mais limpa, transição sutil de hover) e eliminar barra de rolagem visível no menu horizontal mobile.
- Atualizar `CACHE_NAME` no `sw.js` (`lifepacs-cache-v4`) e `?v=4` no manifest para todos os dispositivos baixarem o novo logo e visual imediatamente.
