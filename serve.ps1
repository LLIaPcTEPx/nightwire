# NIGHTWIRE — запуск локального сервера игры, порт 8000.
# Использование: .\serve.ps1
# Cloudpub: cloudpub http 8000

$env:PORT = "8000"

if (Get-Command python -ErrorAction SilentlyContinue) {
    python server.py
} elseif (Get-Command node -ErrorAction SilentlyContinue) {
    node server.js
} else {
    Write-Host "Python или Node.js не найдены. Установите один из них и повторите."
    exit 1
}
