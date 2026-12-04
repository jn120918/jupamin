# 발표자료 PPTX -> PDF 저장 + 장마다 노트를 글 파일로 뽑기(PowerPoint COM).
# 쓰는 법(PowerShell): & deck\tools\export_pdf.ps1 -src <pptx 전체 경로> -pdf <pdf 전체 경로> -notes <노트 글 파일 경로>
# 원래 열려 있던 발표 파일은 닫지 않음. 시작 전에 아무것도 안 열려 있었을 때만 PowerPoint 를 끔.
# RPC 오류(0x800706BE)가 나면 PowerPoint 를 억지로 끄지 말고 한 번 더 돌린다.
param([string]$src, [string]$pdf, [string]$notes)
$ErrorActionPreference = "Stop"
$ppt = New-Object -ComObject PowerPoint.Application
$before = $ppt.Presentations.Count
$pres = $ppt.Presentations.Open($src, -1, 0, 0)
# ppSaveAsPDF = 32
$pres.SaveAs($pdf, 32)
$n = $pres.Slides.Count
$out = @()
for ($i = 1; $i -le $n; $i++) {
  $t = ""
  try { $t = $pres.Slides.Item($i).NotesPage.Shapes.Placeholders.Item(2).TextFrame.TextRange.Text } catch {}
  $out += "=== $i ===`n$t"
}
$out -join "`n" | Out-File -Encoding utf8 $notes
$pres.Close()
if ($before -eq 0 -and $ppt.Presentations.Count -eq 0) { $ppt.Quit() }
"pdf saved, $n slides"
