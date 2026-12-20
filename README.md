# Alya

[Português](#português) · [English](#english)

Automação de quests do Discord para ganhar **Orbs**, em um app desktop Electron com interface premium (glassmorphism lilás/branco).

---

## Português

O Alya aceita, completa e resgata as quests do Discord enquanto você fica AFK. Ele **não pede token**: relança o seu próprio Discord com uma porta de depuração e injeta a engine na página, então todas as requisições são feitas pela sua própria sessão.

### Recursos

- **Painel** com cards em tempo real: missões concluídas, disponíveis, em andamento, indisponíveis, Orbs atuais, Orbs potenciais, ganhos na sessão e tempo de execução.
- **Missões** com cards individuais (recompensa, progresso, estado), filtros e pesquisa por nome.
- **Orbs** com saldo real lido do Discord, total potencial, diferença, ganhos da sessão, meta personalizada, gráfico de evolução e histórico de saldo.
- **Histórico** de sessões com filtro por período.
- **Estatísticas** com totais e gráficos (Orbs por sessão, missões por sessão, distribuição de estados).
- **Console** profissional: níveis INFO/SUCCESS/WARNING/ERROR/DEBUG, pesquisa, filtro, copiar, exportar TXT, pausar/retomar e detalhes expansíveis.
- **Configurações**: tema claro/escuro/automático, cor de destaque, densidade, animações, idioma (PT/EN), notificações e exportar/importar/backup/restaurar.
- **Diagnóstico** real do estado do app.
- **Controles**: Iniciar, Pausar/Continuar, Encerrar, Pular quest, Reparar.

### Requisitos

- Windows 10/11 (x64)
- Discord para desktop instalado e logado
- Para rodar do código: Node.js 18+

### Rodando do código

```bash
npm install
npm start
```

### Gerando o executável

```bash
npx electron-builder --win portable
```

### Estrutura

```
main.js           processo principal (janela, IPC, Discord via CDP)
preload.js        ponte segura entre a interface e o main
alya-engine.js    engine injetada no Discord
renderer/         interface (index.html, style.css, app.js, i18n.js)
test/run.js       testes estáticos
```

### Privacidade

- Nenhum token, senha ou cookie é lido ou armazenado.
- Configurações, histórico e saldo ficam no seu computador.
- O saldo de Orbs é consultado pela API do próprio Discord, na sua sessão.

### Créditos

Baseado no **OrbSniper** de synaps_ss (MIT) e com partes adaptadas do **OrbMiner** de supertrio17. Veja [CREDITS.md](CREDITS.md), [NOTICE](NOTICE) e [LICENSE](LICENSE).

### Aviso

Projeto não afiliado ao Discord. O uso de automação é por sua conta e risco.

---

## English

Alya accepts, completes and claims Discord quests for **Orbs** while you are AFK, in a premium Electron desktop app (lilac/white glassmorphism). It **never asks for a token**: it relaunches your own Discord with a debug port and injects the engine into the page, so every request runs in your own session.

### Features

- **Dashboard** with live cards: completed, available, running and unavailable quests, current Orbs, potential Orbs, session gains and uptime.
- **Quests** with individual cards (reward, progress, status), filters and name search.
- **Orbs** with the real Discord balance, potential total, difference, session gains, custom goal, evolution chart and balance history.
- **History** of sessions with period filters.
- **Statistics** with totals and charts (Orbs per session, quests per session, status distribution).
- **Console**: INFO/SUCCESS/WARNING/ERROR/DEBUG levels, search, filter, copy, export TXT, pause/resume and expandable details.
- **Settings**: light/dark/auto theme, accent color, density, animations, language (PT/EN), notifications and export/import/backup/restore.
- **Diagnostics** with real checks of the app state.
- **Controls**: Start, Pause/Resume, Stop, Skip quest, Repair.

### Requirements

- Windows 10/11 (x64)
- Discord desktop installed and signed in
- To run from source: Node.js 18+

### Running from source

```bash
npm install
npm start
```

### Building the executable

```bash
npx electron-builder --win portable
```

The portable `Alya.exe` is written to `dist/`.

### Privacy

- No token, password or cookie is read or stored.
- Settings, history and balance stay on your computer.
- The Orbs balance is read from Discord's own API inside your session.

### Credits

Based on **OrbSniper** by synaps_ss (MIT), with parts adapted from **OrbMiner** by supertrio17. See [CREDITS.md](CREDITS.md), [NOTICE](NOTICE) and [LICENSE](LICENSE).

### Disclaimer

Not affiliated with Discord. Use automation at your own risk.
