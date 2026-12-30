param([Parameter(Mandatory)][ValidateSet('base','head')][string]$Side)
$ErrorActionPreference = 'Stop'
$env:PAIR_SIDE = $Side
$files = $env:PAIR_FILES.Split('|')
$root = Join-Path $env:RUNNER_TEMP $Side
Set-Location -LiteralPath $root
$state = [ordered]@{
  side = $Side
  commit = (git rev-parse HEAD)
  tree = (git rev-parse 'HEAD^{tree}')
  runner = $env:ImageOS
  image = $env:ImageVersion
  os = [Environment]::OSVersion.VersionString
  arch = $env:RUNNER_ARCH
  node = (node -v)
  pnpm = (pnpm -v)
  bun = (bun -v)
  lock = (git rev-parse 'HEAD:pnpm-lock.yaml')
  autocrlf = (git config --get core.autocrlf)
  selection = $files
  workers = 2
  started = [DateTime]::UtcNow.ToString('o')
  stage = 'prepare'
  installExit = $null
  testExit = $null
}
function Write-PairStatus {
  $state | ConvertTo-Json -Depth 5 | Set-Content -LiteralPath "$env:PAIR_DIR/$Side-status.json" -Encoding utf8
}
Write-PairStatus
try {
  $tmp = Join-Path $env:RUNNER_TEMP "OrcaSplitVerification-$Side"
  New-Item -ItemType Directory -Path $tmp | Out-Null
  $canonical = node -p "require('node:fs').realpathSync.native(process.argv[1])" $tmp
  if (!$canonical -or $canonical.Contains('~')) { throw 'Invalid Windows temp path' }
  $env:TEMP = $env:TMP = $env:TMPDIR = $canonical
  $state.canonicalTemp = (node -p "require('node:os').tmpdir()") -eq $canonical
  if (!$state.canonicalTemp) { throw 'Temp location mismatch' }
  $state.stage = 'install'
  Write-PairStatus
  pnpm install --frozen-lockfile *> $null
  $state.installExit = $LASTEXITCODE
  if ($state.installExit -ne 0) { throw 'Install failed' }
  git diff --quiet HEAD --
  if ($LASTEXITCODE) { throw 'Candidate modified' }
  $state.stage = 'test'
  $state.testStarted = [DateTime]::UtcNow.ToString('o')
  Write-PairStatus
  pnpm test @files --maxWorkers=2 --reporter=../panel-pair.mjs *> $null
  $state.testExit = $LASTEXITCODE
  $state.stage = 'finished'
  Write-Host "$Side original exit code $($state.testExit)"
  if (!(Test-Path "$env:PAIR_DIR/$Side-cases.json")) { throw 'Structured report missing' }
  exit $state.testExit
} finally {
  $state.ended = [DateTime]::UtcNow.ToString('o')
  Write-PairStatus
}
