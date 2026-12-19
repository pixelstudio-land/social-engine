@echo off
cd /d "C:\Projetos\Pixel\Social-Engine"
echo [%date% %time%] Gerando posts diarios...
node src\generate.mjs
if errorlevel 1 (
  echo Erro na geracao.
  exit /b 1
)
if "%1"=="--publish" (
  node src\publish.mjs --publish
) else (
  node src\publish.mjs --dry-run
)
echo Concluido! Abra output\latest.html para visualizar os cards e copiar legendas.
