# 열려 있는 PowerPoint에서 이름이 맞는 발표 파일을 닫는다 — 저장 안 된 수정이 있으면 닫지 않고 멈춘다.
param([string[]]$Names)
$ErrorActionPreference = "Stop"
try { $ppt = [Runtime.InteropServices.Marshal]::GetActiveObject("PowerPoint.Application") } catch { Write-Output "PowerPoint 꺼져 있음"; exit 0 }
$dirty = @()
foreach ($p in @($ppt.Presentations)) {
  foreach ($n in $Names) {
    if ($p.Name -eq $n) {
      if ($p.Saved -eq 0) { $dirty += $p.Name } else { $p.Close(); Write-Output "닫음: $n" }
    }
  }
}
if ($dirty.Count -gt 0) { Write-Output ("저장 안 된 수정 있음: " + ($dirty -join ", ")); exit 3 }
