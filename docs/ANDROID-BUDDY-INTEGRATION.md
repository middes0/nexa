# NEXA para Android — integração com Buddy

## Objetivo

Criar um aplicativo Android próprio da NEXA usando o projeto Buddy como camada de integração com o sistema Android, sem substituir nem quebrar a NEXA web já publicada.

- **NEXA:** identidade, prompt central, memória, conversação e serviços de IA hospedados no Cloudflare Pages.
- **Buddy:** serviço de acessibilidade, bolha flutuante, ferramentas do telefone, servidor MCP local, ambiente Linux e aprovações de segurança.
- **Aplicativo final:** uma edição Android identificada como NEXA, com o cérebro remoto da NEXA e ferramentas locais do Buddy.

## Estado atual confirmado

A NEXA já possui POST /api/chat em functions/api/chat.js. Ele aceita messages (ou history), userId e mode, usa GROQ_API_KEY no servidor e retorna respostas em streaming. O mesmo endpoint também mantém ações de memória e voz.

O Buddy mantém o controle do telefone separado do provedor de IA:
- ChatHub.java coordena conversas e sessões.
- Tools.java registra as ferramentas e aplica verificações antes de cada chamada.
- McpServer.java disponibiliza as ferramentas locais por MCP.
- O controle de tela fica na camada de acessibilidade, não no site da NEXA.

## Estratégia de integração

Não copiar a interface web da NEXA para dentro de uma WebView como solução final e não remover os controles de segurança do Buddy.

### Fase 1 — ponte de inteligência

1. Criar um adaptador Android para enviar o histórico da conversa ao endpoint da NEXA.
2. Preservar o formato de mensagens { role, content }, o identificador estável do usuário e o modo de resposta.
3. Adaptar o streaming retornado pela NEXA para os eventos de mensagem usados pelo chat Android.
4. Manter a NEXA como fonte de verdade para personalidade, memória e seleção de ferramentas do lado do servidor.
5. Não embutir GROQ_API_KEY, ELEVENLABS_API_KEY ou qualquer segredo no APK.

### Fase 2 — ferramentas do telefone

1. Manter as ferramentas de tela do Buddy e seu servidor MCP local.
2. Expor à NEXA apenas um conjunto limitado de ações Android por uma ponte explícita.
3. Toda ação que envie mensagens, publique, compre, apague ou altere configurações deve continuar exigindo confirmação visível do usuário.
4. Nunca permitir que conteúdo de páginas, notificações ou mensagens substitua as instruções do usuário.
5. Não permitir que o agente digite senhas, códigos de autenticação ou dados de pagamento.

### Fase 3 — identidade NEXA

1. Criar uma edição/fork Android com nome, ícone, cores e textos da NEXA.
2. Manter créditos e avisos de licença do Buddy e das dependências.
3. Usar um novo application ID para que o APK NEXA não sobrescreva o Buddy instalado.
4. Criar assinatura própria e guardar a chave de assinatura em local seguro; sem a mesma chave, futuras versões não poderão atualizar o APK instalado.
5. Só depois de validar a integração, gerar APK de teste.

## Contrato inicial da API NEXA

Endpoint: POST https://nexa-2.pages.dev/api/chat

Exemplo de corpo:

    {
      "userId": "android-user-stable-id",
      "mode": "medium",
      "messages": [
        { "role": "user", "content": "Nexa, abra minhas configurações" }
      ]
    }

O endpoint atual retorna streaming próprio da NEXA. Não conectar diretamente esse stream ao parser de eventos do Buddy sem um adaptador: os protocolos precisam ser normalizados e testados primeiro.

## Decisões de segurança e privacidade

- O APK não terá segredos de provedores.
- O endpoint continuará em HTTPS.
- O identificador de usuário deve ser estável por instalação/conta, mas não deve ser um segredo nem servir sozinho como autenticação.
- O acesso às ferramentas do telefone deve permanecer local e protegido pelo mecanismo de aprovação do Buddy.
- Antes de habilitar ações reais, validar com ferramentas inofensivas: ler tela, listar aplicativos e abrir uma tela não sensível.
- Ações externas exigem confirmação a cada operação, não uma autorização genérica permanente.

## Compatibilidade e compilação

O Buddy documenta Android 11+ e dispositivos ARM64 para a versão distribuída. O projeto também documenta compilação no próprio Android via Termux, mas exige JDK 17, aapt2, d8, apksigner, Python, Clang, Make e Android SDK Platform 36.

## Adaptador OpenAI-compatible criado nesta branch

Foram adicionadas duas rotas protegidas:

- POST /api/v1/chat/completions — converte requisições OpenAI Chat Completions para o endpoint interno da NEXA e devolve resposta compatível, inclusive no modo stream (a resposta é entregue em um único bloco após a NEXA concluir).
- GET /api/v1/models — lista o modelo nexa para clientes compatíveis.

A autenticação móvel usa pareamento e tokens assinados, não uma chave compartilhada embutida no APK. Configure no Cloudflare Pages estas variáveis como Secrets:

- `NEXA_MOBILE_PAIRING_CODE`: código aleatório de pelo menos 24 caracteres, entregue manualmente ao dono do aparelho para parear.
- `NEXA_MOBILE_AUTH_SECRET`: segredo aleatório de pelo menos 32 caracteres usado para assinar sessões. Nunca o coloque no APK.
- `NEXA_MOBILE_USER_ID`: identificador estável da conta NEXA cuja memória será usada pelo aplicativo.

O app envia o código apenas uma vez a `POST /api/v1/session`; o servidor devolve um JWT assinado com validade de 30 dias. O app guarda o token no Android Keystore e o usa como Bearer nas rotas `/api/v1/models` e `/api/v1/chat/completions`. O identificador do usuário é definido no servidor, nunca aceito de um cabeçalho enviado pelo cliente. Rotacionar `NEXA_MOBILE_AUTH_SECRET` invalida todas as sessões existentes; trocar o código impede novos pareamentos. Este marco não implementa revogação individual por dispositivo.

Exemplo de configuração OpenCode para testar no Buddy (substitua o token e o identificador; não coloque valores reais em arquivos versionados):

    {
      "$schema": "https://opencode.ai/config.json",
      "model": "nexa/nexa",
      "providers": {
        "nexa": {
          "name": "NEXA",
          "package": "@opencode-ai/ai/providers/openai-compatible",
          "settings": {
            "baseURL": "https://nexa-2.pages.dev/api/v1",
            "apiKey": "{env:NEXA_MOBILE_TOKEN}"
          },
          "headers": {
            "X-NEXA-MODE": "medium"
          },
          "models": {
            "nexa": {
              "name": "NEXA",
              "capabilities": {
                "tools": false,
                "input": ["text"],
                "output": ["text"]
              },
              "limit": {
                "context": 12000,
                "output": 3000
              }
            }
          }
        }
      }
    }

O modelo está marcado intencionalmente com tools=false: este primeiro adaptador conecta a inteligência conversacional e a memória da NEXA, mas ainda não encaminha chamadas de ferramentas do agente para o MCP local do Buddy. O controle do Android permanece desativado até implementarmos e testarmos essa ponte local; não se deve anunciar automação do telefone nesta etapa.

A documentação atual do OpenCode confirma o formato de provedor OpenAI-compatible, baseURL, apiKey e mapa explícito de modelos: https://opencode.ai/docs/providers/.

A compilação do APK não faz parte desta primeira alteração. Primeiro será testado o adaptador e a autenticação; depois será implementada a ponte local de ferramentas e gerado o APK NEXA.

## Repositórios de referência

- NEXA: https://github.com/middes0/nexa
- Buddy: https://github.com/ghorbelhamdi/buddy-android
- Guia técnico do Buddy: https://github.com/ghorbelhamdi/buddy-android/blob/main/docs/GUIDE.md

## Pareamento Android seguro (implementado na branch)

- `POST /api/v1/session` troca o código de pareamento por um JWT assinado.
- `POST /api/v1/chat/completions` e `GET /api/v1/models` validam assinatura, emissor, público, usuário e expiração do JWT.
- O servidor escolhe `userId` a partir de `NEXA_MOBILE_USER_ID`; cabeçalhos de usuário enviados pelo aparelho são ignorados.
- Tokens duram 30 dias. Girar `NEXA_MOBILE_AUTH_SECRET` invalida todos os tokens emitidos.
- O app Android ainda precisa de uma tela de pareamento e armazenamento do token no Android Keystore. Não existe cliente Android conectado nesta etapa.
