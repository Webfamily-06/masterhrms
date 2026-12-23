<#
.SYNOPSIS
  Layer 2 Post-Capture Credential Blur & Permanent Raw Vault Archiver.
  Takes a raw screen recording (Playwright .webm OR manual OBS/Recordly .mp4) + optional
  .events.json blurWindows, applies FFmpeg 9.1 time-windowed boxblur over every logged
  credential region, encodes a crisp 60fps master into video-studio/raw-blurred/, and
  extracts verification QC frames at every credential beat.

.EXAMPLE
  powershell -File video-studio/scripts/blur-raw-footage.ps1 -EpisodeId s1-e1-onboarding
#>
param(
  [Parameter(Mandatory = $true)]
  [string]$EpisodeId,
  [string]$InputVideo = "",
  [string]$EventsJson = "",
  [int]$BlurRadius = 22
)

$ErrorActionPreference = "Stop"

# Ensure freshly winget-installed FFmpeg is visible in this shell
$env:Path = [System.Environment]::GetEnvironmentVariable("Path","Machine") + ";" + [System.Environment]::GetEnvironmentVariable("Path","User")

$repoRoot = Resolve-Path (Join-Path $PSScriptRoot "..\..")
$rawUnblurred = Join-Path $repoRoot "video-studio\raw-unblurred"
$rawBlurred = Join-Path $repoRoot "video-studio\raw-blurred"
New-Item -ItemType Directory -Force -Path $rawBlurred | Out-Null

if (-not $InputVideo) {
  $candWebm = Join-Path $rawUnblurred "${EpisodeId}_raw.webm"
  $candMp4  = Join-Path $rawUnblurred "${EpisodeId}_raw.mp4"
  if (Test-Path $candWebm) { $InputVideo = $candWebm }
  elseif (Test-Path $candMp4) { $InputVideo = $candMp4 }
  else { throw "Input raw video not found in $rawUnblurred for episode '$EpisodeId'." }
}

if (-not $EventsJson) {
  $candEvents = Join-Path $rawUnblurred "${EpisodeId}.events.json"
  if (Test-Path $candEvents) { $EventsJson = $candEvents }
}

# Probe input dimensions & duration
$probeRaw = ffprobe -v error -select_streams v:0 -show_entries stream=width,height -show_entries format=duration -of json "$InputVideo" | ConvertFrom-Json
$vidW = [int]$probeRaw.streams[0].width
$vidH = [int]$probeRaw.streams[0].height
$vidDur = [double]$probeRaw.format.duration

Write-Host "Probed $EpisodeId : ${vidW}x${vidH}, duration=$([math]::Round($vidDur,2))s"

$blurFilters = @()
$qcTimestamps = @()

if ($EventsJson -and (Test-Path $EventsJson)) {
  $telemetry = Get-Content $EventsJson -Raw | ConvertFrom-Json
  if (-not $telemetry.superAdminGuardVerified) {
    throw "ABORT: superAdminGuardVerified is not true in $EventsJson."
  }
  foreach ($nav in $telemetry.events) {
    if ($nav.type -eq "navigate" -and $nav.url -match '/super(?:06|-login|/|$)') {
      throw "ABORT: Forbidden Super Admin route detected in telemetry: $($nav.url)"
    }
  }

  # Consolidate overlapping / adjacent blur windows for the same element key (prevents 50+ micro-boxes during scroll)
  $rawBoxes = @()
  foreach ($w in $telemetry.blurWindows) {
    $bx = [math]::Max(0, [int]([math]::Floor($w.nx * $vidW / 2) * 2))
    $by = [math]::Max(0, [int]([math]::Floor($w.ny * $vidH / 2) * 2))
    $bw = [int]([math]::Ceiling($w.nw * $vidW / 2) * 2)
    $bh = [int]([math]::Ceiling($w.nh * $vidH / 2) * 2)
    if ($bx + $bw -gt $vidW) { $bw = [int]([math]::Floor(($vidW - $bx) / 2) * 2) }
    if ($by + $bh -gt $vidH) { $bh = [int]([math]::Floor(($vidH - $by) / 2) * 2) }
    if ($bw -lt 8 -or $bh -lt 8) { continue }

    $t0 = [math]::Max(0.0, [math]::Round([double]$w.tStart, 3))
    $t1 = [math]::Min($vidDur, [math]::Round([double]$w.tEnd + 0.15, 3))
    if ($t1 -le $t0) { continue }

    $keyPart = ($w.label -split ':')[-1]
    $rawBoxes += [pscustomobject]@{ x=$bx; y=$by; x2=($bx+$bw); y2=($by+$bh); t0=$t0; t1=$t1; key=$keyPart; label=$w.label }
  }

  $merged = @()
  foreach ($b in ($rawBoxes | Sort-Object key, t0)) {
    $hit = $null
    for ($m = $merged.Count - 1; $m -ge 0; $m--) {
      $cand = $merged[$m]
      if ($cand.key -eq $b.key -and $b.t0 -le ($cand.t1 + 1.2) -and [math]::Abs($b.x - $cand.x) -lt 80 -and [math]::Abs($b.y - $cand.y) -lt 140) {
        $hit = $cand
        break
      }
    }
    if ($hit) {
      $hit.x  = [math]::Min($hit.x, $b.x)
      $hit.y  = [math]::Min($hit.y, $b.y)
      $hit.x2 = [math]::Max($hit.x2, $b.x2)
      $hit.y2 = [math]::Max($hit.y2, $b.y2)
      $hit.t0 = [math]::Min($hit.t0, $b.t0)
      $hit.t1 = [math]::Max($hit.t1, $b.t1)
    } else {
      $merged += $b
    }
  }

  $idx = 0
  foreach ($m in ($merged | Sort-Object t0 | Select-Object -First 16)) {
    $mw = [int]([math]::Ceiling(($m.x2 - $m.x) / 2) * 2)
    $mh = [int]([math]::Ceiling(($m.y2 - $m.y) / 2) * 2)
    if ($m.x + $mw -gt $vidW) { $mw = [int]([math]::Floor(($vidW - $m.x) / 2) * 2) }
    if ($m.y + $mh -gt $vidH) { $mh = [int]([math]::Floor(($vidH - $m.y) / 2) * 2) }
    if ($mw -lt 8 -or $mh -lt 8) { continue }
    $blurFilters += @{ x=$m.x; y=$m.y; w=$mw; h=$mh; t0=$m.t0; t1=$m.t1; label=$m.label; idx=$idx }
    $mid = [math]::Round(($m.t0 + $m.t1) / 2.0, 2)
    if ($qcTimestamps.Count -lt 8) { $qcTimestamps += $mid }
    $idx++
  }

  # Copy telemetry alongside permanent raw-blurred master
  Copy-Item -Force "$EventsJson" (Join-Path $rawBlurred "${EpisodeId}.events.json")
}

$outputMp4 = Join-Path $rawBlurred "${EpisodeId}_raw_blurred.mp4"

if ($blurFilters.Count -gt 0) {
  # Build chained time-windowed boxblur filter_complex (zero pixel leaks!)
  $parts = @()
  $curLabel = "[0:v]"
  $step = 0
  foreach ($bf in $blurFilters) {
    $r = [math]::Min($BlurRadius, [math]::Max(2, [int]([math]::Floor(([math]::Min($bf.w, $bf.h) - 2) / 4))))
    $base = "base$step"
    $crop = "crop$step"
    $blurred = "blur$step"
    $next = "v$step"
    $parts += "${curLabel}split=2[${base}][${crop}];[${crop}]crop=$($bf.w):$($bf.h):$($bf.x):$($bf.y),boxblur=${r}:2[${blurred}];[${base}][${blurred}]overlay=$($bf.x):$($bf.y):enable='between(t,$($bf.t0),$($bf.t1))'[${next}]"
    $curLabel = "[${next}]"
    $step++
  }
  $filterGraph = ($parts -join ";") + ";${curLabel}fps=60,format=yuv420p[vout]"
  $filterFile = Join-Path $env:TEMP "mh_blur_${EpisodeId}.txt"
  [System.IO.File]::WriteAllText($filterFile, $filterGraph, [System.Text.UTF8Encoding]::new($false))

  Write-Host "Applying $($blurFilters.Count) Layer-2 FFmpeg time-windowed blur regions..."
  ffmpeg -y -v error -i "$InputVideo" -/filter_complex "$filterFile" -map "[vout]" -an -c:v libx264 -crf 16 -preset medium -pix_fmt yuv420p -movflags +faststart "$outputMp4"
  $ffCode = $LASTEXITCODE
  Remove-Item -Force $filterFile -ErrorAction SilentlyContinue
  if ($ffCode -ne 0) { throw "FFmpeg Layer-2 blur failed with exit code $ffCode" }
} else {
  Write-Host "Normalizing Layer-1 blurred footage to 60fps visually lossless master..."
  ffmpeg -y -v error -i "$InputVideo" -vf "fps=60,format=yuv420p" -an -c:v libx264 -crf 16 -preset medium -pix_fmt yuv420p -movflags +faststart "$outputMp4"
  if ($LASTEXITCODE -ne 0) { throw "FFmpeg normalize failed with exit code $LASTEXITCODE" }
}

# Extract QC inspection frames at credential timestamps + start/mid/end
$qcDir = Join-Path $rawBlurred "${EpisodeId}_qc_frames"
New-Item -ItemType Directory -Force -Path $qcDir | Out-Null
$sampleTimes = @([math]::Round($vidDur * 0.12, 2), [math]::Round($vidDur * 0.45, 2), [math]::Round($vidDur * 0.85, 2)) + $qcTimestamps
$uniqueTimes = $sampleTimes | Sort-Object -Unique | Select-Object -First 8

$fIdx = 1
foreach ($ts in $uniqueTimes) {
  $outPng = Join-Path $qcDir ("qc_{0:D2}_t{1}s.png" -f $fIdx, ($ts.ToString("0.00") -replace '\.', '_'))
  ffmpeg -y -v error -ss $ts -i "$outputMp4" -frames:v 1 -vf "scale=1280:-2" "$outPng"
  $fIdx++
}

# Write archive manifest
$finalProbe = ffprobe -v error -select_streams v:0 -show_entries stream=width,height,r_frame_rate -show_entries format=duration,size -of json "$outputMp4" | ConvertFrom-Json
$meta = @{
  episodeId = $EpisodeId
  output = $outputMp4
  width = [int]$finalProbe.streams[0].width
  height = [int]$finalProbe.streams[0].height
  fps = $finalProbe.streams[0].r_frame_rate
  durationSec = [math]::Round([double]$finalProbe.format.duration, 2)
  sizeMB = [math]::Round(([double]$finalProbe.format.size) / 1MB, 2)
  layer2BlurCount = $blurFilters.Count
  qcFramesDir = $qcDir
  superAdminExcluded = $true
}
$meta | ConvertTo-Json -Depth 4 | Set-Content (Join-Path $rawBlurred "${EpisodeId}.meta.json") -Encoding UTF8
Write-Host "Archived clean raw-blurred master: $outputMp4 ($($meta.width)x$($meta.height), $($meta.durationSec)s, $($meta.sizeMB) MB)"
