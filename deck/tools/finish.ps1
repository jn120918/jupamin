# PowerPoint로 글꼴 포함 저장 + 장별 PNG 내보내기
param([string]$In, [string]$Out, [string]$PngDir = "", [int]$Width = 1600)
$ErrorActionPreference = "Stop"
$ppt = New-Object -ComObject PowerPoint.Application
try {
  $pres = $ppt.Presentations.Open($In, $false, $false, $false)
  $pres.SaveAs($Out, 24, -1)
  if ($PngDir -ne "") {
    if (Test-Path $PngDir) { Get-ChildItem $PngDir -Filter s*.png | ForEach-Object { [System.IO.File]::Delete($_.FullName) } }
    else { New-Item -ItemType Directory -Force $PngDir | Out-Null }
    $h = [int]($Width * 9 / 16); $i = 1
    foreach ($s in $pres.Slides) { $s.Export((Join-Path $PngDir ("s{0:D2}.png" -f $i)), "PNG", $Width, $h); $i++ }
  }
  $pres.Close()
} finally { if ($ppt.Presentations.Count -eq 0) { $ppt.Quit() }; [System.Runtime.InteropServices.Marshal]::ReleaseComObject($ppt) | Out-Null }
Write-Output "saved $Out"
