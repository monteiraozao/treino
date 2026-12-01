# Plano de Treino (PWA)

Web app instalável para registar os treinos no iPhone. Funciona offline e guarda tudo no telemóvel.

## Como está organizada

| Ficheiro | Para que serve |
|---|---|
| `index.html` | Esqueleto da página: barra de topo, 3 separadores e as tags para o iPhone (`apple-touch-icon`, `apple-mobile-web-app-*`). |
| `style.css` | Aspeto visual. As cores estão em variáveis no `:root`. `env(safe-area-inset-*)` evita o notch. |
| `data.js` | O teu plano inicial (dias, exercícios, alternativas, séries e reps). |
| `app.js` | Toda a lógica: treino do dia, registo de séries, progressão, rotação, semana leve, gráfico, editor e backup. |
| `manifest.webmanifest` | Diz ao sistema o nome, ícones e cores da app quando é instalada. |
| `sw.js` | Service worker: guarda os ficheiros em cache para a app abrir sem internet. |
| `icons/` | Ícones (180 px para o iPhone, 192/512 px para o manifest). |

## Os conceitos principais

1. **localStorage**: um pequeno "armário" do browser onde guardamos texto. A app guarda tudo num único objeto `db` (plano, definições, estado de cada exercício, histórico) convertido em JSON. Cada toque grava logo, por isso não perdes nada se a app fechar a meio do treino.
2. **Render a partir dos dados**: cada separador tem uma função (`renderTreino`, `renderProgresso`, `renderPlano`) que gera o HTML a partir do `db`. Mudou alguma coisa? Guarda e volta a desenhar.
3. **Event delegation**: em vez de pôr um listener em cada botão, há um só no `<main>` que lê o atributo `data-action` do elemento tocado.
4. **Semana do ciclo**: conta-se a partir da "data de início do ciclo" (editável no separador Plano). Daí sai:
   - **rotação**: variante = `floor(semana / 2) % nº de alternativas` (os fixos usam sempre a 1.ª);
   - **semana leve**: semanas 8, 16, 24… com menos uma série e o mesmo peso (sem mexer na progressão).
5. **Progressão** (ao carregar em "Terminar treino"):
   - máximo de reps em todas as séries → o próximo treino já vem com +2,5 kg e aparece a sugestão;
   - abaixo do mínimo duas vezes seguidas → o peso baixa 10% (arredondado a 0,5 kg);
   - o estado é guardado **por nome de exercício**, por isso cada variante tem o seu próprio histórico de peso.
6. **Service worker**: na primeira visita guarda os ficheiros em cache. Depois responde logo com a cache e, em segundo plano, vai buscar a versão nova. **Quando alterares ficheiros, muda `CACHE = 'treino-v1'` para `v2`, `v3`…** para o telemóvel atualizar.

## Publicar no GitHub Pages (pelo site, sem instalar nada)

1. Cria conta em <https://github.com> (se ainda não tiveres).
2. Canto superior direito, **+ → New repository**. Nome: por exemplo `treino`. Escolhe **Public** (o GitHub Pages grátis precisa de repositório público) e carrega em **Create repository**.
3. Na página do repositório, carrega em **uploading an existing file**. Arrasta **o conteúdo** da pasta `gym-app` (os ficheiros e a pasta `icons`, não a pasta `gym-app` em si) e carrega em **Commit changes**.
4. Vai a **Settings → Pages**. Em *Build and deployment*, escolhe **Source: Deploy from a branch**, **Branch: main** e pasta **/ (root)**. Carrega em **Save**.
5. Espera 1 a 2 minutos. O endereço aparece no topo dessa página: `https://O-TEU-UTILIZADOR.github.io/treino/`.

Os caminhos na app são todos relativos (`./sw.js`, `icons/...`), por isso funciona bem dentro de `/treino/`.

Para atualizar mais tarde: carrega os ficheiros alterados da mesma forma (**Add file → Upload files**) e lembra-te de subir a versão da cache no `sw.js`.

## Instalar no iPhone

1. Abre o endereço no **Safari** (tem de ser o Safari).
2. Toca no botão **Partilhar** (quadrado com seta para cima).
3. Desliza e escolhe **Adicionar ao ecrã principal**, depois **Adicionar**.
4. Abre a app pelo ícone novo. Abre-a uma vez com internet para ficar em cache; depois funciona offline no ginásio.

Notas do iPhone:
- Os dados da app instalada são **separados** dos do Safari. Usa sempre o ícone do ecrã principal.
- Se apagares a app do ecrã principal, os dados vão com ela. Faz **Exportar backup** (separador Plano) de vez em quando e guarda em Ficheiros/iCloud Drive. Para recuperar: **Importar backup**.

## Experimentar no computador

Os service workers só funcionam em `https://` ou `localhost`. Na pasta da app:

```
python3 -m http.server 8000
```

e abre <http://localhost:8000>.
