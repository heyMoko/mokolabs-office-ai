$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
Write-Host '사내 문서 데모를 시작합니다. 종료하려면 Ctrl+C를 누르세요.'
Write-Host '브라우저에서 http://127.0.0.1:8765 를 여세요.'
node server.cjs
