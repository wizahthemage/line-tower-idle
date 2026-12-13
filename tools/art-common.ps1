# Shared helpers for the art scripts. Dot-source it:  . "$PSScriptRoot\art-common.ps1"
#
# linetd.html embeds every image as a base64 data URI, one per line, in one of two shapes:
#   const HERO_SPRITE_DATA = {            <- object literal, closed by a line starting with "};"
#     novice: "data:image/png;base64,...",
#   HERO_SPRITE_DATA_FEMALE.novice = "data:image/png;base64,...";   <- property assignment
# Lines holding art can be hundreds of KB long, so everything here is line-based and never
# runs a regex across the whole file.

$script:GamePath = Join-Path (Split-Path $PSScriptRoot -Parent) 'linetd.html'
$script:Utf8NoBom = New-Object System.Text.UTF8Encoding($false)
$script:DataUriRx = [regex] 'data:image/[a-z]+;base64,[A-Za-z0-9+/=]+'

function Read-GameLines {
  $text = [System.IO.File]::ReadAllText($script:GamePath, $script:Utf8NoBom)
  $nl = if ($text.Contains("`r`n")) { "`r`n" } else { "`n" }
  [pscustomobject]@{ Lines = [System.Collections.Generic.List[string]]($text -split "\r?\n"); NewLine = $nl }
}

function Write-GameLines($doc) {
  [System.IO.File]::WriteAllText($script:GamePath, ($doc.Lines -join $doc.NewLine), $script:Utf8NoBom)
}

# Every embedded image: Block (e.g. HERO_SPRITE_DATA), Key (e.g. novice), Index (line number, 0-based)
function Get-ArtEntries($lines) {
  $block = $null
  for ($i = 0; $i -lt $lines.Count; $i++) {
    $l = $lines[$i]
    if ($l.Length -lt 400) {
      if ($l -match '^const (\w+_DATA(?:_\w+)?) = \{\s*$') { $block = $matches[1]; continue }
      if ($block -and $l -match '^\};') { $block = $null; continue }
    }
    if ($block -and $l -match '^\s+(\w+): "data:image/') {
      [pscustomobject]@{ Block = $block; Key = $matches[1]; Index = $i }
    } elseif ($l -match '^(\w+_DATA(?:_\w+)?)\.(\w+) = "data:image/') {
      [pscustomobject]@{ Block = $matches[1]; Key = $matches[2]; Index = $i }
    }
  }
}

function ConvertTo-DataUri([string] $file) {
  $mime = switch ([System.IO.Path]::GetExtension($file).ToLower()) {
    '.png' { 'image/png' } '.webp' { 'image/webp' } '.jpg' { 'image/jpeg' } '.jpeg' { 'image/jpeg' }
    default { throw "unsupported image type: $file" }
  }
  "data:$mime;base64," + [Convert]::ToBase64String([System.IO.File]::ReadAllBytes($file))
}

function Set-EntryDataUri($doc, $entry, [string] $uri) {
  $doc.Lines[$entry.Index] = $script:DataUriRx.Replace($doc.Lines[$entry.Index], $uri, 1)
}
