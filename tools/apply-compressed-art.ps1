<#
.SYNOPSIS
  Writes tools\out\compressed-art.json (produced by tools/compress-art.html) back into linetd.html.

  Every embedded image whose block+key appears in the JSON gets its data URI swapped in place;
  anything not in the JSON is left alone. Prints before/after sizes.

.EXAMPLE
  .\tools\apply-compressed-art.ps1
#>
param([string] $JsonPath = (Join-Path $PSScriptRoot 'out\compressed-art.json'))
$ErrorActionPreference = 'Stop'
. "$PSScriptRoot\art-common.ps1"

$before = (Get-Item $script:GamePath).Length
$art = Get-Content $JsonPath -Raw -Encoding UTF8 | ConvertFrom-Json
$doc = Read-GameLines
$swapped = 0; $missing = 0
foreach ($e in Get-ArtEntries $doc.Lines) {
  $blockObj = $art.($e.Block)
  $uri = if ($blockObj) { $blockObj.($e.Key) } else { $null }
  if ($uri) { Set-EntryDataUri $doc $e $uri; $swapped++ } else { $missing++ }
}
Write-GameLines $doc
$after = (Get-Item $script:GamePath).Length
"{0} images updated, {1} not in the JSON (left as-is). linetd.html: {2:N2} MB -> {3:N2} MB" -f $swapped, $missing, ($before/1MB), ($after/1MB)
