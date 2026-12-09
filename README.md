# Plano de Treino (PWA) · v2

Web app instalável para registar treinos no iPhone. Funciona offline e guarda tudo no telemóvel.

## Ficheiros

| Ficheiro | Para que serve |
|---|---|
| `index.html` | Esqueleto: topo com o dragão (SVG), 3 separadores, temporizador e tags para o iPhone. |
| `style.css` | Visual claro estilo Apple, vermelho laca e rosa-sakura, animações (séries, pétalas). |
| `extras.js` | Aquecimento de mobilidade, alongamentos e máquinas de cardio. |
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

## RIR, aquecimento, alongamentos, cardio e peso

- **RIR** (repetições em reserva): alvo por tipo (força 2, hipertrofia 1–2, volume 0–1). Em cada série podes registar o RIR que sentiste (0, 1, 2, 3, 4+). Máximo de reps com RIR acima do alvo → subida de peso maior (2× o incremento). Falha (RIR 0) abaixo do mínimo de reps → mantém o peso.
- **Aquecimento** (~5 min) e **alongamentos** (~5 min, 30 s cada, com temporizador): 4 de cada por dia, escolhidos com o plano e mudam de 4 em 4 semanas.
- **Cardio leve** (opcional) à Segunda, Quarta e Quinta: máquina, minutos e feito. Não conta para a duração.
- **Dropsets**: em cada treino, 1–2 exercícios de volume/isolamento (máquinas, polias, halteres) têm um dropset na **última série**. Nunca em exercícios de força nem com barra/Smith (agachamento, supino, peso morto, remada com barra), nem em peso corporal ou abdominais. A app sugere os pesos: **Drop 1** = −25% até perto da falha; **Drop 2** (opcional) = mais −25%. Arredonda ao incremento do equipamento (2,5 kg em máquinas e polias; 1 kg nos halteres até 10 kg, 2 kg acima). Os drops aparecem como sub-linhas da última série (peso + reps + ✓). Sem descanso entre os drops: o temporizador não arranca na última série nem no 1.º drop, só depois do último. Os drops ficam no histórico mas não contam para a progressão. São escolhidos com o plano (rodam de 4 em 4 semanas) e podem ser ligados/desligados no editor do plano.
- **Peso corporal** (separador Progresso): gráfico com média semanal, média por mês e ritmo em kg/mês (objetivo +0,5–1 kg/mês).

## Dados e migração

Os dados ficam no `localStorage` com a chave `planoTreino.v2`. Na primeira abertura, a app copia o histórico e os pesos da versão anterior (`planoTreino.v1`), que fica intacta como cópia de segurança. Exporta um backup de vez em quando (separador Plano).

## Publicar uma versão nova

1. Altera os ficheiros.
2. Sobe a versão em `sw.js` (`treino-v13` → `treino-v14`).
3. Faz commit e push para `main`. O GitHub Pages publica em 1–2 minutos.
4. No iPhone, abre a app duas vezes (a 1.ª descarrega a versão nova, a 2.ª mostra-a).

## Instalar no iPhone

Safari → abre o endereço → **Partilhar** → **Adicionar ao ecrã principal**.
