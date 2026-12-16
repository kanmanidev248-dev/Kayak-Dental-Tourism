# -------------------------------------------------------------
# Publishes the committed server/ folder to the backend repo:
#   https://github.com/kanmanidev248-dev/kayal-backend  (branch main)
#
#   powershell -ExecutionPolicy Bypass -File scripts\push-backend.ps1 [-Message "what changed"] [-DryRun]
#   (or: npm run push:backend)
#
# How it works: the backend repo has its own history, so this script keeps a
# clone of it in .backend-repo\ (ignored by git), replaces its files with the
# server/ folder as of the latest commit here, then commits and pushes there.
#   - Only COMMITTED code is published: commit your server/ changes first.
#   - Never published: .env files and patient/visitor form data
#     (data/appointments.json, data/feedbacks.json).
#   - -DryRun shows what would change without committing or pushing.
#   - .backend-repo\ is reset to the GitHub copy on every run; don't edit files there.
# -------------------------------------------------------------
param(
  [string]$Message = '',
  [switch]$DryRun
)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$repoUrl = 'https://github.com/kanmanidev248-dev/kayal-backend.git'
$work = Join-Path $root '.backend-repo'
$neverPublish = @('data/appointments.json', 'data/feedbacks.json')

function Invoke-Git {
  & git @args
  if ($LASTEXITCODE -ne 0) { throw "git $($args -join ' ') failed (exit $LASTEXITCODE)" }
}

# 1. Only committed server/ code is published
$dirty = git -C $root status --porcelain -- server
if ($dirty) {
  Write-Host "server/ has changes that are not committed yet:" -ForegroundColor Yellow
  $dirty | ForEach-Object { Write-Host "  $_" }
  if (-not $DryRun) { throw 'Commit (or undo) the changes in server/ first, then run this again.' }
  Write-Host "(Dry run: continuing with the last committed version.)" -ForegroundColor Yellow
}
$sha = (git -C $root rev-parse --short HEAD).Trim()

# 2. Get a fresh copy of the backend repo
if (Test-Path (Join-Path $work '.git')) {
  Write-Host ">> Updating .backend-repo from GitHub" -ForegroundColor Cyan
  Invoke-Git -C $work fetch -q origin
  Invoke-Git -C $work checkout -q main
  Invoke-Git -C $work reset -q --hard origin/main
} else {
  Write-Host ">> Cloning backend repo into .backend-repo" -ForegroundColor Cyan
  Invoke-Git clone -q $repoUrl $work
}

# 3. Replace its files with the committed server/ folder
Get-ChildItem -LiteralPath $work -Force | Where-Object { $_.Name -ne '.git' } | Remove-Item -Recurse -Force
$tar = Join-Path $env:TEMP "kayal-backend-$sha.tar"
Invoke-Git -C $root archive --format=tar -o $tar 'HEAD:server'
& tar.exe -x -f $tar -C $work
if ($LASTEXITCODE -ne 0) { throw "could not unpack $tar" }
Remove-Item $tar -Force
foreach ($f in $neverPublish) {
  $p = Join-Path $work $f
  if (Test-Path $p) { Remove-Item $p -Force }
}

# 4. Safety check: no secrets or form data in the backend repo
Invoke-Git -C $work add -A
$bad = git -C $work ls-files | Where-Object {
  (($_ -match '(^|/)\.env(\.|$)') -and ($_ -notmatch '\.env\.example$')) -or ($neverPublish -contains $_)
}
if ($bad) { throw "Refusing to publish: $($bad -join ', ')" }

# 5. Commit and push
$changes = git -C $work status --porcelain
if (-not $changes) {
  Write-Host "Backend repo is already up to date (website commit $sha)." -ForegroundColor Green
  return
}
Write-Host ">> Changes for the backend repo:" -ForegroundColor Cyan
$changes | ForEach-Object { Write-Host "  $_" }
if ($DryRun) {
  Invoke-Git -C $work reset -q --hard
  Write-Host "Dry run: nothing committed or pushed." -ForegroundColor Yellow
  return
}
if (-not $Message) { $Message = (git -C $root log -1 --format=%s -- server).Trim() }
Invoke-Git -C $work commit -q -m $Message -m "From website repo commit $sha"
Invoke-Git -C $work push -q origin main
$new = (git -C $work rev-parse --short HEAD).Trim()
Write-Host "OK pushed $new to $repoUrl (main)" -ForegroundColor Green
