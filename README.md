# Plano de Treino (PWA) · v2

Web app instalável para registar treinos no iPhone. Funciona offline e guarda tudo no telemóvel.

## Ficheiros

| Ficheiro | Para que serve |
|---|---|
| `index.html` | Esqueleto: topo com o dragão (SVG), 3 separadores, temporizador e tags para o iPhone. |
| `style.css` | Visual claro estilo Apple, vermelho laca e rosa-sakura, animações (séries, pétalas). |
| `library.js` | Biblioteca de exercícios: nome, músculos, equipamento, composto/isolamento e imagem (free-exercise-db, domínio público). |
| `app.js` | Lógica: gerador de planos, progressão, recordes, temporizador, calculadora de discos, gráfico, editor, backup e migração dos dados da v1. |
| `sw.js` | Service worker: cache da app (offline) e das imagens dos exercícios. |
| `manifest.webmanifest` | Nome, ícones e cores da app instalada. |

## Como funciona o plano

- **Dias fixos**: Seg Upper, Ter Lower, Qua Push, Qui Pull, Sex Legs. Fim de semana é descanso (podes escolher um treino na mesma).
- **Planos de 4 semanas**: a app conta as semanas desde a data de início. A cada 4 semanas gera um plano novo a partir da biblioteca, **sem repetir nenhum exercício do plano anterior** (nem dentro do mesmo plano). "Gerar outro plano" refaz o plano atual.
- **Moldes por dia** (`TEMPLATES` em `app.js`): ordem pesado → leve. 1.º exercício de força (5–8 reps), meio hipertrofia (8–12), fim volume (12–15). Upper e Lower têm 2 exercícios de força com 4 séries. Lower e Legs acabam com abdominais + oblíquos. 5–6 exercícios e 15–18 séries por treino.
- **Sem elevações de glúteos**: o gerador e o editor bloqueiam hip thrust, glute bridge e variantes.
- **Histórico por exercício**: guardado pelo nome. Se o exercício voltar num plano futuro, a app lembra-se do último peso.
- **Progressão**: máximo de reps em todas as séries → sugere +2,5 kg; abaixo do mínimo duas vezes seguidas → baixa 10%.

## Dados e migração

Os dados ficam no `localStorage` com a chave `planoTreino.v2`. Na primeira abertura, a app copia o histórico e os pesos da versão anterior (`planoTreino.v1`), que fica intacta como cópia de segurança. Exporta um backup de vez em quando (separador Plano).

## Publicar uma versão nova

1. Altera os ficheiros.
2. Sobe a versão em `sw.js` (`treino-v2` → `treino-v3`).
3. Faz commit e push para `main`. O GitHub Pages publica em 1–2 minutos.
4. No iPhone, abre a app duas vezes (a 1.ª descarrega a versão nova, a 2.ª mostra-a).

## Instalar no iPhone

Safari → abre o endereço → **Partilhar** → **Adicionar ao ecrã principal**.
