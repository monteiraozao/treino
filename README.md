# Plano de Treino (PWA) · v2

Web app instalável para registar treinos no iPhone. Funciona offline e guarda tudo no telemóvel.

## Ficheiros

| Ficheiro | Para que serve |
|---|---|
| `index.html` | Esqueleto: topo com o dragão (SVG), 3 separadores, temporizador e tags para o iPhone. |
| `style.css` | Visual claro estilo Apple, vermelho laca e rosa-sakura, animações (séries, pétalas). |
| `extras.js` | Aquecimento, alongamentos, rotina da noite e máquinas de cardio. |
| `library.js` | Biblioteca de exercícios: nome, músculos, equipamento, composto/isolamento e imagem (free-exercise-db, domínio público). |
| `app.js` | Lógica: gerador de planos, progressão, recordes, temporizador, calculadora de discos, gráfico, editor, backup e migração dos dados da v1. |
| `sw.js` | Service worker: cache da app (offline) e das imagens dos exercícios. |
| `manifest.webmanifest` | Nome, ícones e cores da app instalada. |

## Como funciona o plano

- **Dias fixos**: Seg Upper, Ter Lower, Qua Push, Qui Pull, Sex Legs. Fim de semana é descanso (podes escolher um treino na mesma).
- **Planos de 4 semanas**: a app conta as semanas desde a data de início. O início do plano seguinte pode ser mudado no separador Plano (`db.planStarts`; o plano atual estica ou encolhe até lá). A cada 4 semanas gera um plano novo a partir da biblioteca, **sem repetir nenhum exercício do plano anterior** (nem dentro do mesmo plano). "Gerar outro plano" refaz o plano atual.
- **Moldes por dia** (`TEMPLATES` em `app.js`): ordem pesado → leve. 1.º exercício de força (5–8 reps), meio hipertrofia (8–12), fim volume (12–15). Upper e Lower têm 2 exercícios de força com 4 séries. Lower e Legs acabam com estabilidade da coluna (dead bug/prancha). 5–6 exercícios e 15–18 séries por treino.
- **Sem elevações de glúteos**: o gerador e o editor bloqueiam hip thrust, glute bridge e variantes.
- **Histórico por exercício**: guardado pelo nome. Se o exercício voltar num plano futuro, a app lembra-se do último peso.
- **Progressão**: máximo de reps em todas as séries → sugere +2,5 kg; abaixo do mínimo duas vezes seguidas → baixa 10%.
- **Upper (Seg)**: 1 pressão de força + 1 puxada vertical de força, depois 1 remada composta de hipertrofia e 2–3 isolamentos (peito/ombro/braços), sempre a alternar empurrar e puxar (ex. press de peito → puxada → fly → remada → tríceps → bíceps).
- **Empurrar ↔ puxar** (`sortDay`): em todos os treinos, os exercícios de empurrar (peito, ombros, tríceps, quadríceps) e de puxar (costas, deltoide posterior, bíceps, posteriores) alternam enquanto houver dos dois. Dentro de cada lado mantém-se a ordem pesado → leve, por isso os compostos de cada músculo vêm sempre antes dos isolamentos desse músculo. Gémeos, lombar e core ficam no fim. No Push e no Pull (só um lado) fica a ordem de sempre. Ex. terça: leg curl pesado → leg extension → outro leg curl → gémeos → hiperextensão; sexta: agachamento → leg curl → leg extension → gémeos. Planos em curso: os mesmos exercícios, só a ordem muda (`migrateRules14`). Teste `node tests/ordem.test.js`.
- **Séries**: hipertrofia e força no mínimo 3; 2 séries só em exercícios de volume no fim (máx. 2 por treino); 15–18 por treino.
- **Ângulo do peito**: pressão principal inclinada → isolamento plano ou de cima para baixo, e vice-versa.
- **Braços completos**: variantes parciais (reverse-grip pushdown, kickback, hammer, reverse curl, concentration) só como 2.º exercício. Na semana há tríceps acima da cabeça e tríceps de empurrar para baixo; o bíceps principal é sempre um curl de palma para cima.
- **Dropsets** só a partir da 2.ª vez num exercício (com os pesos calculados).
- **Séries de aproximação** antes do 1.º exercício de força (50% × 8, 70% × 5, 85% × 2), à parte: não contam.
- **Aquecimento registado**: ao terminar, uma série muito mais leve que as outras (< 70%) ou RIR 4+ com poucas reps no início → pergunta se foi aquecimento; se sim, não conta.
- **Fadiga e ordem**: o histórico guarda a posição no treino e as séries dos mesmos músculos feitas antes (os do lado oposto, ex. a puxada entre o press e o fly, não cansam o peito). Mais trabalho antes do que da última vez → peso 5–10% abaixo; mais cedo → o mesmo ou mais. Menos reps explicadas pelo contexto não contam como falha. Com a nova ordem (empurrar ↔ puxar), um exercício que passou para mais cedo ou mais tarde é comparado com o contexto da última vez e o peso sugerido ajusta-se sozinho.
- **Peso corporal** (pull-ups, dips): máximo de reps em todas as séries → caneleiras, a subir aos poucos (o total possível logo acima, normalmente +1 kg; pode combinar várias, ex. 4 + 3 kg). O peso extra fica registado. Com todas postas → descida de 4 s ou pausa em cima. A app pergunta uma vez que caneleiras tens (ex. «1-6»; muda no Plano).
- **Remadas**: com barra (bent-over, Pendlay, Yates) e T-bar entram na Segunda e na Quinta. Só a dobradiça da anca com carga (RDL, stiff, good morning, peso morto) fica excluída.
- **Dia mau** (botão no treino, no ecrã de treino concluído e no histórico): um ou mais motivos (comi mal, dormi mal, álcool, doente, stress/cansaço, outro; `session.bad` é uma lista). A sessão fica no histórico com a etiqueta, mas não conta para a progressão (não baixa pesos, não conta como falhado), nem para os recordes, nem para a «última vez»; a sugestão seguinte usa a última sessão normal (`session.prog` guarda o estado antes/depois para se poder marcar mais tarde ou desfazer). O balanço do plano mostra quantos dias maus houve e porquê. Teste `node tests/diamau.test.js`.
- **Check-in antes do treino**: sono, dores musculares e energia (3 toques). Com 2 ou mais respostas más, sugere treino ajustado: menos 1 série por exercício e RIR +1, sem baixar o peso (aceitar ou ignorar). Fica no histórico; nesse dia, menos reps não contam como falha.
- **Dias falhados**: se ontem ficou por fazer, pergunta «treino de ontem, de hoje ou juntar os dois (versão curta)». Dias sem ginásio (no treino ou no Plano): há um treino em casa opcional e não contam como falhados, nem no balanço. Uma semana inteira sem treinos não conta para as 4 semanas do plano.
- **Alívio automático**: se em 2 sessões seguidas o rendimento descer em 3 ou mais exercícios (ou RIR muito abaixo do alvo com menos reps), sugere uma semana leve (menos 1 série, pesos −10%). Só sugere. Nessa semana a progressão não mexe.
- **Balanço do plano** (fim de cada plano e no Progresso): onde subiste, onde estagnaste, séries por músculo feitas vs planeadas, treinos feitos vs planeados, peso corporal e mobilidade, com «Copiar texto». O plano seguinte dá mais séries aos músculos que estagnaram ou ficaram abaixo das 10 séries/semana (até 3) e troca os exercícios estagnados.
- **Resumo do dia** (separador Treino): ecrã compacto que cabe num print. Antes do treino mostra séries × reps, peso sugerido e RIR; depois, peso × reps @RIR de cada série, recordes e notas. «Copiar texto» (uma linha por exercício) e «Partilhar».

## RIR, aquecimento, alongamentos, cardio e peso

- **RIR** (repetições em reserva): alvo por tipo (força 2, hipertrofia 1–2, volume 0–1). Em cada série podes registar o RIR que sentiste (0, 1, 2, 3, 4+). Máximo de reps com RIR acima do alvo → subida de peso maior (2× o incremento). Falha (RIR 0) abaixo do mínimo de reps → mantém o peso.
- **Aquecimento no ginásio** (3–4 min, tudo de pé): 3 exercícios do dia (Upper/Push: ombros e omoplatas; Pull: omoplatas e torácica; Lower/Legs: pernas, agachamento e tornozelo). Depois, as séries de aproximação no 1.º exercício de força.
- **Alongamentos** no fim do treino (3–4 min, 30 s cada, com temporizador): só os músculos que trabalharam de facto no dia (ex. no Pull: dorsais, bíceps, antebraços e deltoide posterior, nunca tríceps). Por causa da postura curvada, nada que arredonde as costas ou afaste as omoplatas (sem abraço às costas, postura da criança, joelhos ao peito); têm preferência os que abrem o peito e esticam os dorsais.
- **Rotina da noite** (separador 🌙 Noite, ~20–23 min, sem limite de tempo, todos os dias em casa): open books, cat-cow (acaba a arquear), rotação torácica em quatro apoios com a mão na nuca (cotovelo para baixo e depois para o teto), 90/90 e círculos de anca todas as noites, mais **2 de posteriores/compressão** (2 destes 3: pike stretch sentado com as costas direitas, elevações de pernas sentado, posteriores deitado com toalha), 1 de flexores da anca, 1 de peito/ombros, 1 de dorsais e 3 de **postura** (chin tucks, wall angels, Y-T-W, extensão torácica na cadeira, extensão torácica ajoelhado na beira da cama, esfinge, band pull-aparts, prone cobra, bird dog), que rodam de dia para dia, cada um com descrição e temporizador. Nada que arredonde as costas (saiu o thread the needle; o cat-cow fica porque acaba a desarredondar). Nunca repete o que foi feito nesse dia no aquecimento ou alongamentos do ginásio.
- **Calistenia** (`CALI` em `extras.js`): progressões por níveis. O muscle-up vem logo depois do aquecimento; o **L-sit (terça e sexta) vem no FIM**, depois do último exercício e antes dos alongamentos (não cansa o core e os flexores da anca antes do agachamento), substitui o exercício de core desses dias e não entra na fadiga de nenhum exercício. L-sit (terça e sexta), muscle-up a empurrar (dips na barra, quarta) e a puxar (pull-ups explosivos → transição → negativos, quinta); o muscle-up completo só desbloqueia com as duas partes no último nível. Regista reps/segundos por série; meta cumprida em 2 sessões seguidas → sugere subir de nível (◀ ▶ para mudar à mão). Conta no volume semanal e na fadiga/contexto: os pesos seguintes descem 5–10% quando necessário e menos reps explicadas por isso não contam como falha. Para caber no tempo saíram o core da terça, o tríceps pushdown da quarta, o 2.º bíceps da quinta e a adução da sexta. Sem contexto guardado, o 1.º composto depois da calistenia vem 5–10% abaixo.
- **Treino ao fim de semana e trocas** (`db.dayPlan`, `dowOf`): ao sábado e ao domingo dá para escolher Upper, Lower, Push, Pull ou Legs; fica registado com a data desse dia. Em «Próximos dias» (Plano) dá para trocar o treino de qualquer dia: se já estava noutro dia da semana, os dois trocam. Os treinos do Natal/Ano Novo de 2026 entraram com `migrateXmas26`. Teste `node tests/calendario.test.js`.
- **L-sit, níveis e postura**: suporte → tuck sit → uma perna esticada (troca em cada série) → **uma perna esticada, alternando** (troca a cada ~5 s dentro da série, 3 × 10–20 s) → L-sit. Só sobe de nível (no ginásio e no treino em casa, também com ▶) quem marcar «Mantive a postura»; para a app sugerir subir, a meta e a postura têm de estar cumpridas em 2 sessões seguidas. Teste `node tests/lsit.test.js`.
- **Pino contra a parede** (sábado e domingo, separador Noite, ~10 min antes da rotina): 1 min de pulsos e depois o nível (prancha com pés na parede → pino de peito para a parede → tirar os pés → pino livre).
- **Dia da app**: começa às 4h (`DAY_START_H`), para um treino ou a rotina da noite que passe da meia-noite ficar no dia em que começou.
- **Exercícios excluídos e planos novos**: o gerador nunca bloqueia. Se com os excluídos não der um plano todo novo, deixa repetir alguns do plano anterior e troca os que der. Teste `node tests/robustez.test.js` (também cobre os backups).
- **Cardio leve** (opcional) à Segunda, Quarta e Quinta: máquina, minutos e feito. Não conta para a duração.
- **Dropsets**: em cada treino, 1–2 exercícios de volume/isolamento (máquinas, polias, halteres) têm um dropset na **última série**. O dropset só pode estar no **último exercício desse músculo** no treino: nenhum exercício depois dele trabalha o mesmo músculo, nem como secundário (ex. puxada com dropset e depois remada: não; fly com dropset e depois tríceps: sim). Quando um dropset não pode ficar num exercício (outro do mesmo músculo a seguir, −25% abaixo do peso mínimo, 1.ª vez sem pesos, «Sem dropset aqui»), **passa** para o último exercício elegível desse grupo muscular no treino ou, se não houver, para outro exercício elegível (`dropTarget`; no plano com `fixDrops`, no treino do dia com `dropsToday`). O cartão diz porquê e para onde foi. Cada treino fica com 1–2 dropsets; só fica sem nenhum se não houver nenhum exercício elegível. Teste `node tests/dropsets.test.js`. **Dias de pernas** (2026-12-21): à terça o dropset é só no último leg curl (a 45° hyperextension a seguir é lombar e não conta) e à sexta só na leg extension; nesses dias os gémeos levam o **2.º dropset**, na última série (`addCalfDrop`; não no Smith). **Máquinas de pino ou de discos** (2026-12-22): as duas levam dropset. A app pergunta uma vez no cartão qual é, guarda em `db.machine` e dá para mudar no fundo do cartão. Nas de discos, cada drop tira um disco inteiro de cada lado (20, 10, 5, 2,5 ou 1,25 kg, o mais perto de −25%; `dropPlate`) e o cartão diz qual, com a dica de pôr os discos mais pequenos por fora. Sem resposta, calcula como máquina de pino. Nunca em exercícios de força nem com barra/Smith (agachamento, supino, peso morto, remada com barra), nem em peso corporal ou abdominais. A app sugere os pesos: **Drop 1** = −25% até perto da falha; **Drop 2** (opcional) = mais −25%. Arredonda ao incremento do equipamento (2,5 kg em máquinas e polias; 1 kg nos halteres até 10 kg, 2 kg acima). Os drops aparecem como sub-linhas da última série (peso + reps + ✓). Sem descanso entre os drops: o temporizador não arranca na última série nem no 1.º drop, só depois do último. Os drops ficam no histórico mas não contam para a progressão. São escolhidos com o plano (rodam de 4 em 4 semanas) e podem ser ligados/desligados no editor do plano.
- **Peso corporal** (separador Progresso): gráfico com média semanal, média por mês e ritmo em kg/mês (objetivo +0,5–1 kg/mês).

## Dados e migração

Os dados ficam no `localStorage` com a chave `planoTreino.v2`. Na primeira abertura, a app copia o histórico e os pesos da versão anterior (`planoTreino.v1`), que fica intacta como cópia de segurança. Exporta um backup de vez em quando (separador Plano).

## Publicar uma versão nova

1. Altera os ficheiros.
2. Sobe a versão em `sw.js` (`treino-v26` → `treino-v27`).
3. Faz commit e push para `main`. O GitHub Pages publica em 1–2 minutos.
4. No iPhone, abre a app duas vezes (a 1.ª descarrega a versão nova, a 2.ª mostra-a).

## Instalar no iPhone

Safari → abre o endereço → **Partilhar** → **Adicionar ao ecrã principal**.

- **Dropsets (2026-12-17)**: escolhidos pelo músculo principal do dia (não pelo papel «volume»), de preferência máquina/polia: Pull/Upper lat pulldown, remada na polia/máquina, rear delt, curl principal; Push fly/pec deck, pushdown, laterais; pernas leg extension e leg curl. Nunca em variantes (hammer, reverse curl, kickback, unilaterais) nem compostos pesados com barra; peso mínimo e só a partir da 2.ª vez.
