# Self-hosted runner (Windows) + CI mais rápido

## O que mudou no CI

- **Antes:** 18 jobs e2e em paralelo (cada um faz `npm ci` + baixa o Chromium) → fila longa no plano gratuito.
- **Agora:** 3 lotes e2e + cache do Playwright → bem menos espera na nuvem.
- O **Deploy GitHub Pages** continua nos runners da GitHub (~2 min) e não depende do seu PC.

## Usar sua máquina (self-hosted)

1. Instale **Git for Windows** e **Node 22+** (e **Java 21** se for rodar o job `firebase` localmente).
2. No GitHub (dono do repo):  
   [Settings → Actions → Runners → New self-hosted runner](https://github.com/thiagod11lopes-ops/perfect/settings/actions/runners/new)  
   Escolha **Windows x64** e copie o **token**.
3. No PC, na pasta do projeto:

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\setup-github-actions-runner.ps1
```

4. Crie a variável do repositório:
   - **Settings → Secrets and variables → Actions → Variables → New**
   - Name: `PERFECT_RUNNER`
   - Value: `self-hosted`

5. Deixe o PC ligado (o script instala um serviço Windows). Sem o runner online, o CI fica esperando.

Para voltar à nuvem: apague a variável `PERFECT_RUNNER`.

Para parar o serviço:

```powershell
cd $env:USERPROFILE\actions-runner-perfect
.\svc.cmd stop
```
