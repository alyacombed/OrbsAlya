# Alya

Automação de quests do Discord para ganhar **Orbs**, em um app desktop Electron com interface premium (glassmorphism lilás/branco).

O Alya aceita, completa e resgata as quests do Discord enquanto você fica AFK. Ele **não pede token**: relança o seu próprio Discord com uma porta de depuração e injeta a engine na página, então todas as requisições são feitas pela sua própria sessão.

> **Discord Orbs bot / quest automation for Windows.** Alya accepts, completes and claims Discord Quests automatically while you are AFK, in a premium Electron desktop UI.

**Palavras-chave:** bot de orbs, discord orbs, quests do discord, automação de quests, orb farming, discord bot, electron, windows.

## Recursos

- **Painel** com cards em tempo real: missões concluídas, disponíveis, em andamento, indisponíveis, Orbs atuais, Orbs potenciais, ganhos na sessão e tempo de execução.
- **Missões** com cards individuais (recompensa, progresso, estado), filtros (todas, disponíveis, em andamento, concluídas, indisponíveis, com erro) e pesquisa por nome.
- **Orbs** com saldo real lido do Discord (`/users/@me/virtual-currency/balance`), total potencial, diferença, ganhos da sessão, meta personalizada, gráfico de evolução e histórico de saldo.
- **Histórico** de sessões (duração, missões concluídas, falhas, Orbs ganhas) com filtro por período.
- **Estatísticas** com totais e gráficos (Orbs por sessão, missões por sessão, distribuição de estados).
- **Console** profissional: níveis INFO/SUCCESS/WARNING/ERROR/DEBUG, pesquisa, filtro por nível, copiar tudo, exportar TXT, limpar, pausar/retomar e detalhes expansíveis.
- **Configurações**: tema claro/escuro/automático, cor de destaque, densidade, animações, idioma (PT/EN), notificações e exportar/importar/backup/restaurar.
- **Diagnóstico** real do estado do app (Discord instalado, porta de depuração, engine conectada/viva, sessão).
- **Controles**: Iniciar, Pausar/Continuar, Encerrar, Pular quest, Reparar.

## Requisitos

- Windows 10/11 (x64)
- Discord para desktop instalado e logado
- Para rodar do código: Node.js 18+

## Rodando do código

```bash
npm install
npm start
```

## Gerando o executável

```bash
npx electron-builder --win portable
```

O `Alya.exe` portátil sai em `dist/`.

## Estrutura

```
main.js           processo principal (janela, IPC, Discord via CDP)
preload.js        ponte segura entre a interface e o main
alya-engine.js    engine injetada no Discord (quests, progresso, resgate)
renderer/         interface (index.html, style.css, app.js, i18n.js)
test/run.js       testes estáticos do projeto
```

## Privacidade

- Nenhum token, senha ou cookie é lido ou armazenado.
- Configurações, histórico e saldo ficam no seu computador (`%APPDATA%\Alya` / localStorage).
- O saldo de Orbs é consultado pela API do próprio Discord, na sua sessão.

## Créditos

Baseado no **OrbSniper** de synaps_ss (MIT) e com partes adaptadas do **OrbMiner** de supertrio17. Veja [CREDITS.md](CREDITS.md), [NOTICE](NOTICE) e [LICENSE](LICENSE).

## Aviso

Projeto não afiliado ao Discord. O uso de automação é por sua conta e risco, respeitando os termos da plataforma.
