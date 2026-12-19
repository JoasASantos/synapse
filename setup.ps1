# Synapse setup for Windows (run setup.bat, or: powershell -ExecutionPolicy Bypass -File setup.ps1)
#
# 1. Node.js: uses yours if it is new enough (>= 22.18), otherwise installs the latest stable release
#    (winget if available, else the official zip from nodejs.org into %LOCALAPPDATA%\Synapse\node —
#    no admin rights, checksum verified, added to your user PATH).
# 2. Gets Synapse when run outside a copy of it (git clone, or the latest release zip).
# 3. Installs the dependencies and builds the web app.
# 4. Optionally installs the Claude Code / Codex CLIs and starts Synapse.
#
# Options: -Dir <path> (default %USERPROFILE%\synapse) -Yes -Start -WithClis -NoNode -ForceNode
param(
  [string]$Dir = "$env:USERPROFILE\synapse",
  [switch]$Yes, [switch]$Start, [switch]$WithClis, [switch]$NoNode, [switch]$ForceNode
)
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'   # Invoke-WebRequest is far faster without the progress bar
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$Repo = 'JoasASantos/synapse'
$MinNode = [version]'22.18.0'
$NodeHome = if ($env:SYNAPSE_NODE_HOME) { $env:SYNAPSE_NODE_HOME } else { Join-Path $env:LOCALAPPDATA 'Synapse\node' }

function Step($t) { Write-Host "`n==> $t" -ForegroundColor White }
function Ok($t) { Write-Host "  + $t" -ForegroundColor Green }
function Warn($t) { Write-Host "  ! $t" -ForegroundColor Yellow }
function Die($t) { Write-Host "  x $t" -ForegroundColor Red; exit 1 }
function Ask($q, $def = 'n') {
  if ($Yes) { return $def -eq 'y' }
  $hint = if ($def -eq 'y') { 'Y/n' } else { 'y/N' }
  $a = Read-Host "  $q [$hint]"
  if (-not $a) { $a = $def }
  return $a -match '^[Yy]'
}
function Has($c) { [bool](Get-Command $c -ErrorAction SilentlyContinue) }
function NodeVersion { try { [version]((node -p "process.versions.node") 2>$null) } catch { $null } }
function RefreshPath {
  $env:Path = [Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' + [Environment]::GetEnvironmentVariable('Path', 'User')
  if (Test-Path "$NodeHome\node.exe") { $env:Path = "$NodeHome;$env:Path" }
}

$cpu = switch ($env:PROCESSOR_ARCHITECTURE) { 'ARM64' { 'arm64' } 'AMD64' { 'x64' } default { 'x86' } }
Write-Host "Synapse setup (windows $cpu)" -ForegroundColor White

# ---------------------------------------------------------------- 1. Node.js
Step 'Node.js'
RefreshPath
$cur = if (Has node) { NodeVersion } else { $null }

function Install-NodeZip {
  $base = 'https://nodejs.org/dist/latest'
  $sums = (Invoke-WebRequest "$base/SHASUMS256.txt" -UseBasicParsing).Content -split "`n"
  $line = $sums | Where-Object { $_ -match "node-v[\d.]+-win-$cpu\.zip$" } | Select-Object -First 1
  if (-not $line) { Die "No Node.js build for win-$cpu on nodejs.org" }
  $want, $file = ($line.Trim() -split '\s+')
  $tmp = Join-Path $env:TEMP "synapse-node-$([guid]::NewGuid())"
  New-Item -ItemType Directory $tmp | Out-Null
  Write-Host "  Downloading $file"
  Invoke-WebRequest "$base/$file" -OutFile "$tmp\$file" -UseBasicParsing
  # Check it against the official checksum before running anything from it.
  $got = (Get-FileHash "$tmp\$file" -Algorithm SHA256).Hash.ToLower()
  if ($got -ne $want.ToLower()) { Die "Checksum mismatch for $file - not installing it" }
  Expand-Archive "$tmp\$file" -DestinationPath $tmp -Force
  $src = Get-ChildItem $tmp -Directory | Where-Object { $_.Name -like 'node-v*' } | Select-Object -First 1
  if (Test-Path $NodeHome) { Remove-Item $NodeHome -Recurse -Force }
  New-Item -ItemType Directory (Split-Path $NodeHome) -Force | Out-Null
  Move-Item $src.FullName $NodeHome
  Remove-Item $tmp -Recurse -Force
  # On the user PATH for new terminals (no admin needed).
  $userPath = [Environment]::GetEnvironmentVariable('Path', 'User')
  if ($userPath -notlike "*$NodeHome*") { [Environment]::SetEnvironmentVariable('Path', "$NodeHome;$userPath", 'User') }
  RefreshPath
}

if (-not $ForceNode -and $cur -and $cur -ge $MinNode) {
  Ok "Node $cur ($((Get-Command node).Source))"
} elseif ($NoNode) {
  Die "Node $(if ($cur) { $cur } else { 'is not installed' }) - Synapse needs $MinNode or newer (-NoNode was given)"
} else {
  if ($cur) { Warn "Node $cur is too old (Synapse needs $MinNode+)" } else { Warn 'Node.js is not installed' }
  $done = $false
  if (-not $ForceNode -and (Has winget)) {
    Write-Host '  Installing the latest Node.js with winget'
    winget install --id OpenJS.NodeJS -e --silent --accept-source-agreements --accept-package-agreements | Out-Null
    RefreshPath
    $v = NodeVersion
    $done = $v -and $v -ge $MinNode
    if (-not $done) { Warn 'winget did not provide a new enough Node; using the official zip instead' }
  }
  if (-not $done) { Install-NodeZip }
  $cur = NodeVersion
  if (-not $cur -or $cur -lt $MinNode) { Die "Node $cur is still too old" }
  Ok "Node $cur ($((Get-Command node).Source))"
}
if (-not (Has npm)) { Die 'npm was not found next to node' }

# ---------------------------------------------------------------- 2. Synapse itself
Step 'Synapse'
function IsRepo($d) { (Test-Path "$d\package.json") -and (Test-Path "$d\server") -and (Test-Path "$d\web") -and ((Get-Content "$d\package.json" -Raw) -match '"workspaces"') }
$here = $PSScriptRoot
if ($here -and (IsRepo $here)) {
  $App = $here; Ok "Using this copy: $App"
} elseif (IsRepo $Dir) {
  $App = $Dir; Ok "Found Synapse in $App"
  if ((Test-Path "$App\.git") -and (Has git) -and (Ask 'Update it to the latest version (git pull)?' 'y')) { git -C $App pull --ff-only }
} else {
  $App = $Dir
  if ((Test-Path $App) -and (Get-ChildItem $App -Force | Select-Object -First 1)) { Die "$App exists and is not empty: pass -Dir <another folder>" }
  if (Has git) {
    Write-Host "  Cloning github.com/$Repo into $App"
    git clone --depth 1 "https://github.com/$Repo.git" $App
  } else {
    Write-Host "  Downloading the latest release into $App"
    $tag = (Invoke-RestMethod "https://api.github.com/repos/$Repo/releases/latest").tag_name
    $tmp = Join-Path $env:TEMP "synapse-src-$([guid]::NewGuid())"
    New-Item -ItemType Directory $tmp | Out-Null
    Invoke-WebRequest "https://github.com/$Repo/archive/refs/tags/$tag.zip" -OutFile "$tmp\src.zip" -UseBasicParsing
    Expand-Archive "$tmp\src.zip" -DestinationPath $tmp
    $src = Get-ChildItem $tmp -Directory | Select-Object -First 1
    Move-Item $src.FullName $App
    Remove-Item $tmp -Recurse -Force
  }
  Ok "Synapse is in $App"
}
Set-Location $App

# ---------------------------------------------------------------- 3. Dependencies and build
Step 'Dependencies'
if (Test-Path package-lock.json) { npm ci --no-audit --no-fund --loglevel=error } else { npm install --no-audit --no-fund --loglevel=error }
if ($LASTEXITCODE -ne 0) { Die 'npm install failed' }
Ok 'Installed'
Step 'Building the web app'
npm run build --silent | Out-Null
if ($LASTEXITCODE -ne 0) { Die 'The build failed' }
Ok 'Built (web\dist)'

# ---------------------------------------------------------------- 4. Optional extras
Step 'Optional'
$dockerOk = $false
if (Has docker) {
  # docker info can hang (a stuck daemon or CLI plugin): give it a few seconds at most.
  $p = Start-Process docker -ArgumentList 'info' -NoNewWindow -PassThru -RedirectStandardOutput "$env:TEMP\synapse-docker.txt" -RedirectStandardError "$env:TEMP\synapse-docker-err.txt"
  if ($p.WaitForExit(8000)) { $dockerOk = $p.ExitCode -eq 0 } else { $p.Kill() }
}
if ($dockerOk) { Ok 'Docker is running (used for project checks and run_command)' } else { Warn 'Docker is not running - optional: project checks and sandboxed commands need it (https://docs.docker.com/get-docker/)' }
foreach ($c in 'claude', 'codex') { if (Has $c) { Ok "$c CLI found" } }
if ($WithClis -or ((-not (Has claude) -or -not (Has codex)) -and (Ask 'Install the Claude Code and Codex CLIs (to use your subscriptions)?' 'n'))) {
  if (-not (Has claude)) { try { Invoke-RestMethod https://claude.ai/install.ps1 | Invoke-Expression; Ok 'Claude Code installed - sign in with: claude auth login' } catch { Warn "Claude Code install failed: $_" } }
  if (-not (Has codex)) { npm i -g @openai/codex --no-audit --no-fund --loglevel=error; if ($LASTEXITCODE -eq 0) { Ok 'Codex installed - sign in with: codex login' } else { Warn 'Codex install failed' } }
}

# ---------------------------------------------------------------- done
Step 'Ready'
Write-Host "  Start Synapse:   cd `"$App`"; npm start"
Write-Host '  Then open:       http://127.0.0.1:8787'
Write-Host '  The first start prints the admin email and password in this window.'
if ($Start -or (-not $Yes -and (Ask 'Start Synapse now?' 'y'))) {
  Start-Job { Start-Sleep 4; Start-Process 'http://127.0.0.1:8787' } | Out-Null
  npm start
}
