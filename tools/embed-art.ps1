<#
.SYNOPSIS
  Embeds image files into linetd.html under a given art block, replacing existing keys or adding new ones.

.EXAMPLE
  .\tools\embed-art.ps1 -Block STATUS_ICON_DATA -Map @{ slow = 'Assets\StatusIcons\Resized\Slow.png' }

  - An existing key (in the object literal or a later "BLOCK.key = ..." line) gets its data URI swapped in place.
  - A new key is added as "BLOCK.key = ...;" right before that block's loader loop
    ("for (const k in BLOCK) {"), so the multi-megabyte object literal is never edited.
  - Run tools\compress-art afterward to re-encode new PNGs as WebP at the block's target size.
#>
param(
  [Parameter(Mandatory)] [string] $Block,
  [Parameter(Mandatory)] [hashtable] $Map
)
$ErrorActionPreference = 'Stop'
. "$PSScriptRoot\art-common.ps1"

$doc = Read-GameLines
$entries = @(Get-ArtEntries $doc.Lines | Where-Object Block -eq $Block)
$loader = "for (const k in $Block) {"
$loaderIdx = $doc.Lines.FindIndex([Predicate[string]] { param($l) $l.StartsWith($loader) })
if ($loaderIdx -lt 0) { throw "No loader loop found for $Block — is the block name right?" }

$added = 0; $replaced = 0
foreach ($key in $Map.Keys) {
  $uri = ConvertTo-DataUri (Resolve-Path $Map[$key])
  $existing = $entries | Where-Object Key -eq $key | Select-Object -Last 1
  if ($existing) { Set-EntryDataUri $doc $existing $uri; $replaced++ }
  else { $doc.Lines.Insert($loaderIdx, "$Block.$key = `"$uri`";"); $loaderIdx++; $added++ }
}
Write-GameLines $doc
"{0}: {1} replaced, {2} added." -f $Block, $replaced, $added
