param(
  [string]$Changelog = "",
  [string]$UpdateServiceDir = "",
  [string]$ReleaseExe = "",
  [string]$DataDir = "",
  [string]$KeyPath = "",
  [string]$PubKeyPath = "",
  [string]$PublicUrl = "https://update.srelm.cn",
  [string]$AppId = "bili-live-toolkit",
  [string]$DisplayName = "B站直播全功能脚本",
  [string]$Summary = "在 B 站直播间显示主播签约/繁星/公会状态、实时数据栏与星光下单面板",
  [string]$FallbackUrl = "https://raw.githubusercontent.com/Hello-Moeka/bili-live-toolkit.user/master/bili-live-toolkit.user.js",
  [string]$Server = "root@101.132.177.207",
  [string]$RemoteDataDir = "/www/wwwroot/update.srelm.cn/data",
  [string]$Owner = "www:www",
  [string]$ReloadUrl = "",
  [string]$MetricsToken = $env:UPDATE_METRICS_TOKEN,
  [switch]$SkipTests,
  [switch]$SkipDeploy,
  [switch]$DryRun
)

$ErrorActionPreference = "Stop"
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

$RootDir = Split-Path -Parent $PSScriptRoot
$ScriptPath = Join-Path $RootDir "bili-live-toolkit.user.js"
$ReadmePath = Join-Path $RootDir "README.md"
$TestPath = Join-Path $RootDir "tests\live-page-info.test.cjs"
$Utf8NoBom = New-Object System.Text.UTF8Encoding($false)

if (-not (Test-Path -LiteralPath $ScriptPath)) {
  throw "未找到用户脚本文件: $ScriptPath"
}

$ScriptContent = [System.IO.File]::ReadAllText($ScriptPath, $Utf8NoBom)
$HeaderMatch = [regex]::Match($ScriptContent, '(?ms)^// ==UserScript==\r?\n(.*?)\r?\n// ==/UserScript==')
if (-not $HeaderMatch.Success) {
  throw "bili-live-toolkit.user.js 缺少合法的 // ==UserScript== 元数据块"
}
$HeaderBlock = $HeaderMatch.Groups[1].Value

$VersionMatch = [regex]::Match($HeaderBlock, '(?m)^//\s*@version\s+([^\r\n]+)')
if (-not $VersionMatch.Success) {
  throw "bili-live-toolkit.user.js 元数据块缺少 @version"
}
$Version = $VersionMatch.Groups[1].Value.Trim()

if ($HeaderBlock -notmatch '(?m)^//\s*@updateURL\s+https?://') {
  throw "bili-live-toolkit.user.js 元数据块缺少 @updateURL"
}
if ($HeaderBlock -notmatch '(?m)^//\s*@downloadURL\s+https?://') {
  throw "bili-live-toolkit.user.js 元数据块缺少 @downloadURL"
}

if ([string]::IsNullOrWhiteSpace($Changelog)) {
  if (Test-Path -LiteralPath $ReadmePath) {
    $ReadmeLines = [System.IO.File]::ReadAllLines($ReadmePath, $Utf8NoBom)
    $Pattern = '^\|\s*' + [regex]::Escape($Version) + '\s*\|\s*(.+?)\s*\|$'
    foreach ($Line in $ReadmeLines) {
      $RowMatch = [regex]::Match($Line.Trim(), $Pattern)
      if ($RowMatch.Success) {
        $Changelog = $RowMatch.Groups[1].Value.Trim()
        break
      }
    }
  }
  if ([string]::IsNullOrWhiteSpace($Changelog)) {
    $Changelog = "常规优化与修复"
  }
}

if ([string]::IsNullOrWhiteSpace($UpdateServiceDir)) {
  if (-not [string]::IsNullOrWhiteSpace($env:SRELM_UPDATE_SERVICE_DIR)) {
    $UpdateServiceDir = $env:SRELM_UPDATE_SERVICE_DIR
  } else {
    $UpdateServiceDir = Join-Path (Split-Path -Parent $RootDir) "上海Aliyun在线更新服务"
  }
}

if ([string]::IsNullOrWhiteSpace($ReleaseExe)) {
  if (-not [string]::IsNullOrWhiteSpace($env:SRELM_RELEASE_EXE)) {
    $ReleaseExe = $env:SRELM_RELEASE_EXE
  } else {
    $CandidateExe = Join-Path $UpdateServiceDir "bin\srelm-release.exe"
    if (Test-Path -LiteralPath $CandidateExe) {
      $ReleaseExe = $CandidateExe
    } else {
      $CmdExe = Get-Command "srelm-release" -ErrorAction SilentlyContinue
      if ($CmdExe) {
        $ReleaseExe = $CmdExe.Source
      }
    }
  }
}

if ([string]::IsNullOrWhiteSpace($DataDir)) {
  if (-not [string]::IsNullOrWhiteSpace($env:SRELM_UPDATE_DATA_DIR)) {
    $DataDir = $env:SRELM_UPDATE_DATA_DIR
  } else {
    $DataDir = Join-Path $UpdateServiceDir "local-data"
  }
}

if ([string]::IsNullOrWhiteSpace($KeyPath)) {
  if (-not [string]::IsNullOrWhiteSpace($env:SRELM_RELEASE_KEY)) {
    $KeyPath = $env:SRELM_RELEASE_KEY
  } else {
    $DefaultKey = Join-Path $UpdateServiceDir "keys\srelm-ed25519-2026-01.private.json"
    if (Test-Path -LiteralPath $DefaultKey) {
      $KeyPath = $DefaultKey
    } else {
      $KeysDir = Join-Path $UpdateServiceDir "keys"
      if (Test-Path -LiteralPath $KeysDir) {
        $FirstKey = Get-ChildItem -LiteralPath $KeysDir -Filter "*.private.json" -File | Sort-Object Name | Select-Object -First 1
        if ($FirstKey) {
          $KeyPath = $FirstKey.FullName
        }
      }
    }
  }
}

if ([string]::IsNullOrWhiteSpace($PubKeyPath)) {
  if (-not [string]::IsNullOrWhiteSpace($env:SRELM_RELEASE_PUBKEY)) {
    $PubKeyPath = $env:SRELM_RELEASE_PUBKEY
  } elseif (-not [string]::IsNullOrWhiteSpace($KeyPath) -and $KeyPath.EndsWith(".private.json")) {
    $CandidatePub = $KeyPath.Substring(0, $KeyPath.Length - ".private.json".Length) + ".public.json"
    if (Test-Path -LiteralPath $CandidatePub) {
      $PubKeyPath = $CandidatePub
    }
  }
}

if (-not $DryRun) {
  if ([string]::IsNullOrWhiteSpace($ReleaseExe) -or -not (Test-Path -LiteralPath $ReleaseExe)) {
    throw "未找到 srelm-release.exe。请先在 `"$UpdateServiceDir`" 运行 .\scripts\build.ps1，或通过 -ReleaseExe / `$env:SRELM_RELEASE_EXE 指定路径。"
  }
  if ([string]::IsNullOrWhiteSpace($KeyPath) -or -not (Test-Path -LiteralPath $KeyPath)) {
    throw "未找到 Ed25519 私钥 JSON。请先在 `"$UpdateServiceDir`" 运行 .\bin\srelm-release.exe keygen --key-id srelm-ed25519-2026-01 --out-dir keys，或通过 -KeyPath / `$env:SRELM_RELEASE_KEY 指定私钥路径。"
  }
}

$PublishArgs = @(
  "publish-userscript",
  "--data-dir", $DataDir,
  "--key", $KeyPath,
  "--public-url", $PublicUrl,
  "--app-id", $AppId,
  "--display-name", $DisplayName,
  "--summary", $Summary,
  "--script", $ScriptPath,
  "--changelog", $Changelog
)
if (-not [string]::IsNullOrWhiteSpace($FallbackUrl)) {
  $PublishArgs += @("--fallback-url", $FallbackUrl)
}

$VerifyArgs = @(
  "verify",
  "--data-dir", $DataDir,
  "--app-id", $AppId
)
if (-not [string]::IsNullOrWhiteSpace($PubKeyPath)) {
  $VerifyArgs += @("--pubkey", $PubKeyPath)
}

$DeployArgs = @(
  "deploy",
  "--data-dir", $DataDir,
  "--server", $Server,
  "--remote-data-dir", $RemoteDataDir,
  "--owner", $Owner
)
if (-not [string]::IsNullOrWhiteSpace($ReloadUrl)) {
  $DeployArgs += @("--reload-url", $ReloadUrl)
}
if (-not [string]::IsNullOrWhiteSpace($MetricsToken)) {
  $DeployArgs += @("--metrics-token", $MetricsToken)
}

function Format-CliArgs([string[]]$Items) {
  $Formatted = foreach ($Item in $Items) {
    if ($Item -match '[\s"]') {
      '"' + ($Item -replace '"', '\"') + '"'
    } else {
      $Item
    }
  }
  return ($Formatted -join " ")
}

$BaseUrlTrimmed = $PublicUrl.TrimEnd("/")
$MetaUrl = "$BaseUrlTrimmed/v1/scripts/$AppId/bili-live-toolkit.meta.js"
$DownloadUrl = "$BaseUrlTrimmed/v1/scripts/$AppId/bili-live-toolkit.user.js"

if ($DryRun) {
  Write-Host "=== DryRun 发版预览 ===" -ForegroundColor Cyan
  Write-Host "脚本版本:   v$Version"
  Write-Host "更新日志:   $Changelog"
  Write-Host "发布工具:   $(if ($ReleaseExe) { $ReleaseExe } else { '<未找到>' })"
  Write-Host "数据目录:   $DataDir"
  Write-Host "私钥路径:   $(if ($KeyPath) { $KeyPath } else { '<未找到>' })"
  Write-Host "公钥路径:   $(if ($PubKeyPath) { $PubKeyPath } else { '<未使用>' })"
  Write-Host "Meta URL:   $MetaUrl"
  Write-Host "Script URL: $DownloadUrl"
  Write-Host ""
  $ExeDisplay = if ($ReleaseExe) { $ReleaseExe } else { "srelm-release.exe" }
  Write-Host "将执行命令:" -ForegroundColor Yellow
  if (-not $SkipTests) {
    Write-Host "  node --test `"$TestPath`""
  }
  Write-Host "  `"$ExeDisplay`" $(Format-CliArgs $PublishArgs)"
  Write-Host "  `"$ExeDisplay`" $(Format-CliArgs $VerifyArgs)"
  if (-not $SkipDeploy) {
    $DisplayDeployArgs = @()
    for ($i = 0; $i -lt $DeployArgs.Count; $i++) {
      if ($DeployArgs[$i] -eq "--metrics-token" -and ($i + 1) -lt $DeployArgs.Count) {
        $DisplayDeployArgs += @("--metrics-token", "***")
        $i++
      } else {
        $DisplayDeployArgs += $DeployArgs[$i]
      }
    }
    Write-Host "  `"$ExeDisplay`" $(Format-CliArgs $DisplayDeployArgs)"
  }
  exit 0
}

if (-not $SkipTests) {
  Write-Host "[1/4] 运行单元测试..." -ForegroundColor Cyan
  & node --test $TestPath
  if ($LASTEXITCODE -ne 0) {
    throw "单元测试失败 (退出码: $LASTEXITCODE)"
  }
} else {
  Write-Host "[1/4] 已跳过单元测试 (-SkipTests)" -ForegroundColor Yellow
}

Write-Host "[2/4] 调用 srelm-release publish-userscript (v$Version)..." -ForegroundColor Cyan
& $ReleaseExe @publishArgs
if ($LASTEXITCODE -ne 0) {
  throw "publish-userscript 失败 (退出码: $LASTEXITCODE)"
}

Write-Host "[3/4] 校验签名与脚本资产..." -ForegroundColor Cyan
& $ReleaseExe @verifyArgs
if ($LASTEXITCODE -ne 0) {
  throw "verify 校验失败 (退出码: $LASTEXITCODE)"
}

if (-not $SkipDeploy) {
  Write-Host "[4/4] 部署到上海阿里云 ($Server)..." -ForegroundColor Cyan
  & $ReleaseExe @deployArgs
  if ($LASTEXITCODE -ne 0) {
    throw "deploy 部署失败 (退出码: $LASTEXITCODE)"
  }
} else {
  Write-Host "[4/4] 已跳过远端部署 (-SkipDeploy)" -ForegroundColor Yellow
}

Write-Host ""
Write-Host "发版完成！脚本 v$Version 更新地址：" -ForegroundColor Green
Write-Host "  @updateURL   : $MetaUrl"
Write-Host "  @downloadURL : $DownloadUrl"
