$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot

if (-not (Get-Command py -ErrorAction SilentlyContinue)) {
  throw "Python 3.10 or newer is required: https://www.python.org/downloads/"
}
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  throw "Node.js 22 or newer is required: https://nodejs.org/"
}

$nodeMajor = [int]((node -p "process.versions.node.split('.')[0]").Trim())
if ($nodeMajor -lt 22) {
  throw "Node.js 22 or newer is required."
}

if (Get-Command pnpm -ErrorAction SilentlyContinue) {
  $pnpmCommand = "pnpm"
  $pnpmPrefix = @()
} elseif (Get-Command corepack -ErrorAction SilentlyContinue) {
  $pnpmCommand = "corepack"
  $pnpmPrefix = @("pnpm")
} else {
  throw "pnpm is required. Install it with: npm install --global pnpm"
}

if (-not (Test-Path ".venv")) {
  py -m venv .venv
}
& .\.venv\Scripts\python.exe -m pip install --disable-pip-version-check -r requirements.txt
if ($LASTEXITCODE -ne 0) { throw "Python dependency installation failed." }
& $pnpmCommand @pnpmPrefix install --frozen-lockfile --prefer-offline
if ($LASTEXITCODE -ne 0) { throw "JavaScript dependency installation failed." }

$api = Start-Process -FilePath ".\.venv\Scripts\python.exe" -ArgumentList "-m", "uvicorn", "backend.app:app", "--host", "127.0.0.1", "--port", "8788" -PassThru -NoNewWindow
try {
  & $pnpmCommand @pnpmPrefix run dev
} finally {
  Stop-Process -Id $api.Id -ErrorAction SilentlyContinue
}
