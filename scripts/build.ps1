# Builds dist\Cachet.html, the whole application in a single file.
# With -Exe, also builds dist\Cachet.exe: the same page, plus the DNS of the computer (needs Rust).
param([switch]$Exe)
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

if ($Exe) {
	Push-Location "$root\app"
	try {
		# The compiler writes source paths into the program: strip the ones of this computer.
		# This variable replaces the flags of .cargo/config.toml, hence the first one.
		$cargoHome = if ($env:CARGO_HOME) { $env:CARGO_HOME } else { "$env:USERPROFILE\.cargo" }
		$rustupHome = if ($env:RUSTUP_HOME) { $env:RUSTUP_HOME } else { "$env:USERPROFILE\.rustup" }
		$env:CARGO_ENCODED_RUSTFLAGS = @(
			'-Ctarget-feature=+crt-static'
			"--remap-path-prefix=$cargoHome=cargo"
			"--remap-path-prefix=$rustupHome=rustup"
			"--remap-path-prefix=$root=cachet"
		) -join [char]0x1f
		cargo build --release --locked -j 4
		if ($LASTEXITCODE) { throw 'Compilation failed' }
	} finally {
		$env:CARGO_ENCODED_RUSTFLAGS = $null
		Pop-Location
	}
	Copy-Item "$root\app\target\release\cachet.exe" "$root\dist\Cachet.exe" -Force
	$size = [math]::Round((Get-Item "$root\dist\Cachet.exe").Length / 1MB, 1)
	Write-Host "dist\Cachet.exe: $size MB"
}
