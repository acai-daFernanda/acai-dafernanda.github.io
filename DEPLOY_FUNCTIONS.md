# Como deployar a Cloud Function de notificações push

A função `novoPedidoPush` está no repositório na pasta `functions/`. Ela escuta novos pedidos no Realtime Database (`/pedidos`) e envia notificação push via FCM para todos os dispositivos cadastrados em `/tokens/`.

## Pré-requisitos no seu computador

1. **Node.js** instalado (versão 20+)
2. **Firebase CLI** instalado:
   ```bash
   npm install -g firebase-tools
   ```
3. **Login no Firebase**:
   ```bash
   firebase login
   ```

## Passos para deploy

### 1. Baixe a pasta functions
Os arquivos `functions/index.js` e `functions/package.json` já estão no GitHub. Baixe para o seu computador ou clone o repositório:
```bash
git clone https://github.com/acai-dafernanda/acai-dafernanda.github.io.git
cd acai-dafernanda.github.io
```

### 2. Inicialize o Firebase na pasta (se ainda não tiver)
Dentro da pasta do projeto:
```bash
firebase init functions
```
- Escolha o projeto **acai-da-fernanda**
- Selecione **JavaScript**
- Não sobrescreva os arquivos `index.js` e `package.json` que já existem na pasta `functions/`

### 3. Instale as dependências
```bash
cd functions
npm install
```

### 4. Faça o deploy
```bash
firebase deploy --only functions
```

## O que a função faz

- Escuta quando um novo pedido é criado em `/pedidos/{id}` com status `novo`
- Busca todos os tokens salvos em `/tokens/` (cadastrados pelo cliente ao aceitar notificações no site)
- Envia uma notificação push via FCM com: título "Açaí da Fernanda", corpo com número do pedido, nome, total e hora
- Funciona com o PWA fechado ou em segundo plano (Android)

## Testar

Após o deploy, quando um cliente fizer um pedido pelo site e ele for salvo no Firebase Realtime Database, a função será disparada automaticamente e todos os dispositivos com notificações ativadas receberão o aviso.
