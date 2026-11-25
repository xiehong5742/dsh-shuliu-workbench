param([string]$RepositoryName = 'dsh-shuliu-workbench')
$ErrorActionPreference = 'Stop'
if ($RepositoryName -notmatch '^[A-Za-z0-9_.-]+$') { throw 'Invalid GitHub repository name' }
$root = Split-Path $PSScriptRoot -Parent
$workspace = Split-Path $root -Parent
$portableGh = Join-Path $workspace '.release-tools/github-cli/bin/gh.exe'
$gh = if (Test-Path $portableGh) { $portableGh } else { 'gh' }
function Invoke-Gh([string[]]$Arguments) {
  & $gh @Arguments
  if ($LASTEXITCODE -ne 0) { throw ('GitHub command failed: ' + ($Arguments -join ' ')) }
}
Push-Location $root
try {
  & $gh auth status
  if ($LASTEXITCODE -ne 0) { throw 'GitHub CLI is not authenticated. Restore GitHub network access, run gh auth login --web --scopes workflow, then retry. Never paste a token into chat.' }
  $owner = & $gh api user --jq '.login'
  if ($LASTEXITCODE -ne 0 -or $owner -notmatch '^[A-Za-z0-9-]+$') { throw 'Cannot verify GitHub account' }
  $repository = "$owner/$RepositoryName"
  $releaseDir = Join-Path $workspace 'release'
  $files = @('dsh-shuliu-workbench-0.1.2-portable.tgz', 'dsh-shuliu-workbench-0.1.2.tgz', 'SHA256SUMS.txt', 'release-manifest.json') | ForEach-Object { Join-Path $releaseDir $_ }
  foreach ($file in $files) { if (!(Test-Path $file -PathType Leaf)) { throw "Missing release file: $file" } }
  $line = Get-Content (Join-Path $releaseDir 'SHA256SUMS.txt') -TotalCount 1
  $hash = (Get-FileHash $files[0] -Algorithm SHA256).Hash.ToLowerInvariant()
  if (!$line.StartsWith($hash + '  ')) { throw 'Release archive checksum mismatch' }
  if ((git status --porcelain).Length -gt 0) { throw 'Commit reviewed release changes before publishing' }
  if ((git remote) -contains 'origin') { throw 'An origin remote already exists; review it before continuing' }
  git show-ref --verify --quiet refs/heads/main
  if ($LASTEXITCODE -ne 0) { throw 'Local main branch is missing' }
  $existing = & $gh repo view $repository --json nameWithOwner --jq '.nameWithOwner' 2>$null
  if ($LASTEXITCODE -eq 0) {
    throw "Repository already exists: $existing. Refusing to overwrite or push automatically; inspect it first."
  }
  Invoke-Gh -Arguments @('repo', 'create', $repository, '--public', '--description', 'Shuliu Workbench: local visual data workflows for DeepSeek Harness with a pinned portable release')
  # Only attach the newly created repository. Existing remotes are never replaced.
  git remote add origin "https://github.com/$repository.git"
  if ($LASTEXITCODE -ne 0) { throw 'Failed to add new remote' }
  Invoke-Gh -Arguments @('auth', 'setup-git')
  git push --set-upstream origin main
  if ($LASTEXITCODE -ne 0) { throw 'Git push failed; repository may exist but source is not yet published' }
  git push origin --tags
  if ($LASTEXITCODE -ne 0) { throw 'Tag push failed' }
  Invoke-Gh -Arguments (@('release', 'create', 'v0.1.2', '--repo', $repository, '--verify-tag', '--title', 'Shuliu Workbench 0.1.2 - portable release', '--notes-file', 'RELEASE-NOTES.md') + $files)
  Invoke-Gh -Arguments @('release', 'view', 'v0.1.2', '--repo', $repository, '--json', 'url,assets')
  Write-Output "Published https://github.com/$repository. Download the portable asset and re-check SHA256 before declaring external download verified."
} finally { Pop-Location }
