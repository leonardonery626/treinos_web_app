# Treinos

Web app para registrar treinos de musculação no celular, usando uma planilha do Google Sheets como banco de dados.

- **Treino**: sugere o próximo treino da rotação (A → B → C → D → A…), mostra a última vez de cada exercício e já preenche carga e reps. Você ajusta, marca o que pulou e toca em **Salvar treino**. A data e o horário são gravados automaticamente no envio.
- **Histórico**: sessões recentes. Tocar num registro abre a correção ou a exclusão.
- **Análises**: evolução de carga e 1RM estimado, volume semanal, frequência, recordes, comparativo de 4 semanas e exercícios sem evolução.

```
[GitHub Pages: index.html] ──GET/POST──► [Google Apps Script /exec] ──► [Google Sheets]
```

Tudo é HTML, CSS e JavaScript puro, sem etapa de build. O Chart.js vem de CDN.

## Estrutura

```
index.html             página única com as 3 abas
css/style.css          tema escuro, layout mobile
js/api.js              URL da API e chamadas (GET/POST com token)
js/app.js              abas, token e carregamento inicial
js/treino.js           aba Treino (registro e rascunho)
js/historico.js        aba Histórico (editar e apagar)
js/analises.js         aba Análises (gráficos e tabelas)
js/stats.js            cálculos das análises
js/store.js            estado compartilhado e cache local
js/ui.js               avisos, diálogo do token, erros
js/util.js             datas, números e fórmulas
js/mock.js             API simulada para testes (?mock=1)
apps-script/Code.gs    back-end (colar no editor do Apps Script)
manifest.webmanifest   PWA (instalar na tela inicial)
```

## Configuração passo a passo

### 1. Criar a planilha

1. Abra [sheets.new](https://sheets.new) e dê um nome à planilha, por exemplo **Treinos**.
2. Não precisa criar abas nem colunas: o `setup()` faz isso.

### 2. Colar o script

1. Na planilha, vá em **Extensões → Apps Script**.
2. Apague o conteúdo do arquivo `Código.gs` e cole o conteúdo de [`apps-script/Code.gs`](apps-script/Code.gs).
3. Clique em **Salvar** (ícone de disquete).
4. Em **Configurações do projeto** (engrenagem à esquerda), confira se o fuso horário está em **(GMT-03:00) Horário de Brasília**.

### 3. Definir o token

O token é a "senha" da API. Ele fica só nas Propriedades do script e no seu celular, nunca no código.

1. Gere um valor aleatório, por exemplo no PowerShell:

   ```powershell
   -join ((48..57) + (65..90) + (97..122) | Get-Random -Count 32 | ForEach-Object { [char]$_ })
   ```

2. No Apps Script, vá em **Configurações do projeto → Propriedades do script → Adicionar propriedade do script**.
3. Use **Propriedade** = `TOKEN` e **Valor** = o token gerado, e clique em **Salvar propriedades do script**.
4. Guarde o token: você vai digitá-lo uma vez no celular.

### 4. Rodar o `setup()`

1. Volte ao **Editor**, escolha a função `setup` na lista ao lado de **Executar** e clique em **Executar**.
2. Na primeira vez o Google pede autorização: **Revisar permissões**, escolha sua conta, depois **Avançado → Acessar (não seguro)** e **Permitir**. O aviso aparece porque o script é seu e não passou por verificação do Google.
3. Na planilha devem aparecer as abas `Exercicios` (já com os treinos A a D) e `Registros` (só o cabeçalho).

### 5. Publicar o Web App

1. Clique em **Implantar → Nova implantação**.
2. Em **Selecione o tipo** (engrenagem), escolha **App da Web**.
3. Preencha:
   - **Executar como:** Eu
   - **Quem pode acessar:** Qualquer pessoa
4. Clique em **Implantar** e copie a **URL do app da Web**, que termina em `/exec`.

"Qualquer pessoa" só quer dizer que a URL responde sem login do Google. Sem o token, qualquer requisição é recusada.

Para testar no navegador, troque `SEU_TOKEN` pelo seu token:

```
https://script.google.com/macros/s/.../exec?action=config&token=SEU_TOKEN
```

A resposta deve ser um JSON com `"ok":true`.

### 6. Colar a URL no front-end

Em [`js/api.js`](js/api.js), troque o valor de `API_URL` pela URL copiada:

```js
export const API_URL = 'https://script.google.com/macros/s/AKfy.../exec';
```

Faça commit e push. A URL não é segredo: a proteção é o token.

### 7. Ativar o GitHub Pages

1. No GitHub, abra o repositório e vá em **Settings → Pages**.
2. Em **Build and deployment → Source**, escolha **Deploy from a branch**.
3. Em **Branch**, escolha `main` e a pasta `/ (root)`, e clique em **Save**.
4. Em um ou dois minutos o site fica disponível em `https://leonardonery626.github.io/treinos_web_app/`.

O Pages publica a branch escolhida. Se você trabalha na `develop`, faça o merge na `main` para publicar, ou escolha `develop` nessa tela.

### 8. Usar no celular

1. Abra o endereço do GitHub Pages no celular e digite o token. Ele fica guardado no aparelho.
2. Instale na tela inicial:
   - **iPhone (Safari):** Compartilhar → **Adicionar à Tela de Início**.
   - **Android (Chrome):** menu ⋮ → **Instalar app** ou **Adicionar à tela inicial**.

Para trocar o token depois, toque na engrenagem no canto superior direito.

## Republicar o script sem mudar a URL

Sempre que alterar o `Code.gs`, cole a nova versão no editor e salve. Uma **Nova implantação** gera uma URL nova. Para manter a URL atual:

1. **Implantar → Gerenciar implantações**.
2. Selecione a implantação ativa e clique no **lápis (Editar)**.
3. Em **Versão**, escolha **Nova versão** e clique em **Implantar**.

A URL `/exec` continua a mesma e o front-end não precisa mudar.

## Planilha

**Aba `Exercicios`:** o cadastro dos treinos.

| id | treino | ordem | nome | series_padrao | reps_alvo | ativo |
|---|---|---|---|---|---|---|
| peck-deck | A | 1 | Peck deck | 2 | 8-12 | TRUE |

- **Trocar um exercício:** mude o `ativo` do antigo para `FALSE` e crie uma linha nova com outro `id`. O histórico nunca é apagado.
- **O mesmo movimento em treinos diferentes** usa o mesmo `id` (por exemplo, `cadeira-extensora` em A e C). Assim a "última vez" e os gráficos juntam os dois dias.
- **Mudar a ordem:** edite a coluna `ordem`.
- **A rotação** segue os treinos que têm exercícios ativos, em ordem alfabética.

**Aba `Registros`:** uma linha por exercício por treino. Ela é preenchida pelo app.

| id | timestamp | data | treino | exercicio_id | exercicio_nome | carga_max_kg | reps | obs |
|---|---|---|---|---|---|---|---|---|
| (uuid) | 2026-12-05T19:20:00 | 2026-12-05 | A | peck-deck | Peck deck | 80 | 10, 8 | máquina alta |

- **`carga_max_kg`:** a maior carga das séries válidas. Fica vazia em exercício só com peso do corpo.
- **`reps`:** as repetições de cada série válida, separadas por vírgula.

## Cálculos das análises

- **1RM estimado (Epley):** carga × (1 + maior número de reps / 30).
- **Volume:** carga × soma das reps de cada exercício, somado por semana. As semanas começam na segunda-feira.
- **Sequência:** semanas seguidas com pelo menos um treino. A semana atual ainda sem treino não quebra a sequência.
- **Últimas 4 semanas:** média de carga e de reps por série nos últimos 28 dias, comparada aos 28 dias anteriores.
- **Sem evolução:** exercícios feitos nas últimas X semanas cujo melhor 1RM estimado não melhora há mais de X semanas. O padrão é 4, e o valor pode ser ajustado na tela.

## API

Todas as chamadas exigem `token`. A resposta é sempre JSON, com `ok: true` ou `ok: false` e `error`.

| Método | Chamada | Retorno |
|---|---|---|
| GET | `?action=config` | exercícios ativos por treino, ordem e último treino |
| GET | `?action=last[&treino=A]` | último registro de cada exercício |
| GET | `?action=all` | todos os registros |
| POST | `{action:"save", treino, itens:[{exercicio_id, carga_max_kg, reps, obs}]}` | grava a sessão (data e hora do servidor) |
| POST | `{action:"update", id, carga_max_kg?, reps?, obs?, data?, treino?}` | corrige um registro |
| POST | `{action:"delete", id}` | apaga um registro |

O Apps Script não responde ao preflight CORS (OPTIONS). Por isso os POSTs vão com `Content-Type: text/plain` e o JSON no corpo.

## Testar sem a planilha

Abra o app com `?mock=1`, por exemplo `http://localhost:8000/?mock=1`. Ele usa uma API simulada no próprio navegador, com cerca de 10 semanas de histórico fictício. Qualquer token funciona, exceto `errado`, que simula um token inválido.

Para servir localmente (módulos ES não funcionam abrindo o arquivo direto):

```powershell
python -m http.server 8000
```

## Problemas comuns

- **"Token inválido":** o valor digitado é diferente da propriedade `TOKEN`. Toque na engrenagem e digite de novo.
- **"Resposta inválida da API":** a URL em `js/api.js` está errada, ou a implantação não está com acesso "Qualquer pessoa".
- **Mudei o `Code.gs` e nada mudou:** falta publicar uma **Nova versão** (veja "Republicar o script sem mudar a URL").
- **"Aba não existe":** rode `setup()` de novo. Ele pode rodar mais de uma vez sem perder nada.
