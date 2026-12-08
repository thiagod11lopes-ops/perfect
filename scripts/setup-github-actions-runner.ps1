# Instala um self-hosted runner do GitHub Actions neste Windows.
# Pré-requisitos: Node 22+, Git for Windows (bash), Java 21 (job firebase), conta dona do repo.
#
# 1) Abra no navegador (logado como dono do repo):
#    https://github.com/thiagod11lopes-ops/perfect/settings/actions/runners/new
# 2) Em "Runner image" escolha Windows x64 — copie o token (válido por ~1 h).
# 3) Rode este script na pasta do projeto:
#    powershell -ExecutionPolicy Bypass -File .\scripts\setup-github-actions-runner.ps1
# 4) No repo: Settings → Secrets and variables → Actions → Variables
#    Name: PERFECT_RUNNER   Value: self-hosted
# 5) Deixe o runner ligado (serviço Windows) para o CI usar sua máquina.

param(
  [string]$RepoUrl = 'https://github.com/thiagod11lopes-ops/perfect',
  [string]$RunnerDir = "$env:USERPROFILE\actions-runner-perfect",
  [string]$Token = ''
)

$ErrorActionPreference = 'Stop'

Write-Host ''
Write-Host '=== Self-hosted runner · perfect ===' -ForegroundColor Cyan
Write-Host "Pasta: $RunnerDir"
Write-Host "Repo:  $RepoUrl"
Write-Host ''

if (-not $Token) {
  Write-Host 'Abra este link, escolha Windows x64 e copie o token:' -ForegroundColor Yellow
  Write-Host '  https://github.com/thiagod11lopes-ops/perfect/settings/actions/runners/new'
  Write-Host ''
  $Token = Read-Host 'Cole o token do runner aqui'
}
if (-not $Token) { throw 'Token obrigatório.' }

if (-not (Get-Command git -ErrorAction SilentlyContinue)) {
  throw 'Instale o Git for Windows (precisa do bash): https://git-scm.com/download/win'
}
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  throw 'Instale o Node.js 22+ (LTS): https://nodejs.org/'
}

New-Item -ItemType Directory -Force -Path $RunnerDir | Out-Null
Set-Location $RunnerDir

$version = '2.338.2'
try {
  $release = Invoke-RestMethod -Uri 'https://api.github.com/repos/actions/runner/releases/latest' -Headers @{ 'User-Agent' = 'perfect-setup' }
  if ($release.tag_name -match '^v(.+)$') { $version = $Matches[1] }
} catch {
  Write-Host "Não consegui consultar a versão mais nova; usando $version." -ForegroundColor Yellow
}
$zip = "actions-runner-win-x64-$version.zip"
$url = "https://github.com/actions/runner/releases/download/v$version/$zip"

if (-not (Test-Path '.\config.cmd')) {
  Write-Host "Baixando runner $version ..."
  Invoke-WebRequest -Uri $url -OutFile $zip
  Expand-Archive -Path $zip -DestinationPath . -Force
  Remove-Item $zip -Force
}

Write-Host 'Configurando (labels: self-hosted, windows, perfect) ...'
& .\config.cmd --url $RepoUrl --token $Token --name "perfect-$env:COMPUTERNAME" --labels "self-hosted,windows,perfect" --work "_work" --unattended --replace

Write-Host 'Instalando como serviço Windows (sobe com o PC) ...'
& .\svc.cmd install
& .\svc.cmd start

Write-Host ''
Write-Host 'Runner instalado e em execução.' -ForegroundColor Green
Write-Host ''
Write-Host 'Próximo passo no GitHub (variável do repositório):' -ForegroundColor Yellow
Write-Host '  Settings → Secrets and variables → Actions → Variables → New repository variable'
Write-Host '  Name:  PERFECT_RUNNER'
Write-Host '  Value: self-hosted'
Write-Host ''
Write-Host 'Para voltar aos runners da nuvem, apague a variável PERFECT_RUNNER.'
Write-Host 'Para parar o serviço:  cd "' + $RunnerDir + '"; .\svc.cmd stop'
Write-Host ''
