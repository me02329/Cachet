# Fabrique dist\Cachet.exe : interface, puis exécutable autonome qui l'embarque.
$ErrorActionPreference = 'Stop'
$root = (Get-Item (Split-Path $PSScriptRoot)).FullName
# Vite duplique ses modules si la lettre de lecteur est en minuscule.
$root = $root.Substring(0, 1).ToUpper() + $root.Substring(1)

Push-Location "$root\web"
try {
	if (-not (Test-Path node_modules)) { npx npm@11 ci; if ($LASTEXITCODE) { throw 'npm ci a échoué' } }
	npm run build
	if ($LASTEXITCODE) { throw "La construction de l'interface a échoué" }
} finally { Pop-Location }

Push-Location "$root\app"
try {
	cargo build --release --locked -j 2
	if ($LASTEXITCODE) { throw 'La compilation a échoué' }
} finally { Pop-Location }

New-Item -ItemType Directory -Force "$root\dist" | Out-Null
Copy-Item "$root\app\target\release\cachet.exe" "$root\dist\Cachet.exe" -Force
$size = [math]::Round((Get-Item "$root\dist\Cachet.exe").Length / 1MB, 1)
Write-Host "dist\Cachet.exe : $size Mo"
