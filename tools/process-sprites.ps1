<#
.SYNOPSIS
  Background-removes and resizes a folder of raw DALL-E sprite exports, then runs the hole check.

.EXAMPLE
  .\tools\process-sprites.ps1 -InputDir Assets\StatusIcons -Size 128
  .\tools\process-sprites.ps1 -InputDir Assets\Heroes -Filter '*Female.png' -Size 192
  .\tools\process-sprites.ps1 -InputDir Assets\Emblems -Size 128 -Emblem   # pads non-square art first

  Output goes to <InputDir>\Resized\ (same file names). Originals are never modified.
#>
param(
  [Parameter(Mandatory)] [string] $InputDir,
  [int] $Size = 128,
  [string] $Filter = '*.png',
  [switch] $Emblem,
  # Standard parameters every batch since v5.13 has used:
  [int] $FloodMin = 225, [int] $AlphaFloor = 190, [int] $AlphaCeil = 248,
  [int] $FloodMax = 30, [int] $AlphaFloorDark = 60, [int] $AlphaCeilDark = 20,
  [int] $Feather = 8
)
$ErrorActionPreference = 'Stop'
$here = $PSScriptRoot
Add-Type -AssemblyName System.Drawing
if (-not ('SpriteBgAuto' -as [type])) { Add-Type -ReferencedAssemblies System.Drawing -Path (Join-Path $here 'SpriteBgAuto.cs') }
if (-not ('HoleDiag' -as [type]))     { Add-Type -ReferencedAssemblies System.Drawing -Path (Join-Path $here 'HoleDiag.cs') }

$in = Resolve-Path $InputDir
$out = Join-Path $in 'Resized'
New-Item -ItemType Directory -Force $out | Out-Null

$rows = foreach ($f in Get-ChildItem $in -File -Filter $Filter) {
  $dst = Join-Path $out $f.Name
  $mode = if ($Emblem) {
    [SpriteBgAuto]::ProcessEmblemAuto($f.FullName, $dst, $Size, $FloodMin, $AlphaFloor, $AlphaCeil, $FloodMax, $AlphaFloorDark, $AlphaCeilDark, $Feather)
  } else {
    [SpriteBgAuto]::ProcessAuto($f.FullName, $dst, $Size, $FloodMin, $AlphaFloor, $AlphaCeil, $FloodMax, $AlphaFloorDark, $AlphaCeilDark, $Feather)
  }
  [pscustomobject]@{ File = $f.Name; Background = $mode; Holes = [HoleDiag]::CountEnclosedTransparent($dst) }
}
$rows | Format-Table -AutoSize
"{0} processed -> {1}. Holes over ~200 are worth a visual check." -f @($rows).Count, $out
