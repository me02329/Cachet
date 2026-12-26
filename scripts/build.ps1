# Builds dist\Cachet.html: the whole application in a single file.
$ErrorActionPreference = 'Stop'
$root = (Get-Item (Split-Path $PSScriptRoot)).FullName
# Vite duplicates its modules when the drive letter is lowercase.
$root = $root.Substring(0, 1).ToUpper() + $root.Substring(1)

Push-Location "$root\web"
try {
	if (-not (Test-Path node_modules)) { npx npm@11 ci; if ($LASTEXITCODE) { throw 'npm ci failed' } }
	npm run build
	if ($LASTEXITCODE) { throw 'Build failed' }
} finally { Pop-Location }

New-Item -ItemType Directory -Force "$root\dist" | Out-Null
Copy-Item "$root\web\build\index.html" "$root\dist\Cachet.html" -Force
$size = [math]::Round((Get-Item "$root\dist\Cachet.html").Length / 1MB, 1)
Write-Host "dist\Cachet.html: $size MB"
