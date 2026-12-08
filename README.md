# NEXA

Assistente pessoal multiplataforma. A versão Web é a base de desenvolvimento e teste; o aplicativo Android empacota os mesmos arquivos da interface usando Capacitor e adiciona os serviços nativos.

## Estrutura

- `index.html`, `style.css`, `script.js`: interface, chat, histórico local, preferências, voz e integração com a API.
- `automation.js`: lembretes e rotinas compartilhados entre Web e Android.
- `functions/api/chat.js`: API do Cloudflare Pages, integração com os modelos Groq, pesquisa, análise de imagens, memórias e ElevenLabs.
- `native/NEXAVoiceService.java`: serviço de voz em segundo plano no Android.
- `native/NEXAReminderReceiver.java`: receptor nativo de lembretes.
- `capacitor.config.json`: configuração do aplicativo Android.
- `.github/workflows/android.yml`: geração automática do APK de depuração.

## Configuração no Cloudflare Pages

Configure as seguintes variáveis/integrações no projeto Pages:

| Nome | Tipo | Uso |
|---|---|---|
| `GROQ_API_KEY` | Secret | Chat, raciocínio, pesquisa e análise de imagens |
| `ELEVENLABS_API_KEY` | Secret | Lista de vozes e síntese de fala |
| `DB` | Binding D1 | Memórias persistentes |

A API também funciona sem a chave da ElevenLabs, mas os recursos de voz que dependem dela não estarão disponíveis. O binding D1 é necessário para memórias persistentes; sem ele, as operações de memória retornam listas vazias ou não salvam alterações.

**Nunca coloque chaves de API no HTML, CSS, JavaScript público ou no repositório.** Cadastre-as como Secrets nas configurações do Cloudflare Pages.

## Android

O workflow `Build NEXA APK` é executado em pushes para `main` e também pode ser iniciado manualmente em Actions. Ele prepara os arquivos Web, cria o projeto Capacitor, adiciona os serviços nativos e gera um APK de depuração como artefato.

Para compilar localmente:

```bash
npm install
npx cap add android
npx cap sync android
npx cap open android
```

O projeto Android precisa ser sincronizado novamente sempre que os arquivos Web ou dependências mudarem.

## Segurança: pendências importantes

- O identificador `userId` atualmente é criado no navegador e enviado pelo cliente. **Ele não é autenticação.** Como a API usa esse valor para selecionar memórias no D1, alguém que descubra ou consiga adivinhar um identificador pode tentar acessar ou alterar os dados associados a ele. Não trate as memórias atuais como dados privados ou protegidos por conta.
- Antes de armazenar informações pessoais ou disponibilizar a NEXA publicamente, implementar autenticação real e autorização no servidor (por exemplo, sessão assinada e verificada no backend ou um provedor de identidade). Nunca confiar em `userId` enviado livremente pelo navegador.
- Configurar limites de uso por IP/usuário no Cloudflare (Rate Limiting) para controlar abuso e consumo das APIs pagas.
- Revisar as permissões e a origem CORS quando a origem definitiva do site e do aplicativo Android estiverem estabelecidas. A origem ampla atual é compatibilidade, não mecanismo de autenticação.
- Revisar a política de retenção, exportação e exclusão das memórias antes de uso com dados pessoais.

## Limite de solicitação

A API rejeita corpos maiores que 18 MiB antes de interpretar o JSON. Imagens devem continuar sendo comprimidas pela interface antes do envio.

## Testes recomendados antes de publicar

1. Enviar uma mensagem simples e confirmar resposta completa.
2. Forçar indisponibilidade do modelo principal em ambiente de teste e verificar o fallback.
3. Testar imagem pequena, imagem inválida e payload acima do limite.
4. Criar, listar, atualizar e apagar memórias em dois navegadores com identificadores diferentes.
5. Testar lembretes com o navegador fechado e no Android após reiniciar o aparelho.
6. Gerar o APK pelo workflow e instalar em um dispositivo de teste.
