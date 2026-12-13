<#
.SYNOPSIS
  Tiny local web server for developing Line Tower Idle (no Node/Python needed).

  Serves the project folder at http://localhost:8731/ so things that don't work from file://
  do work: the service worker / install-as-app (PWA), query flags like ?bots=1 and
  ?debug=path, and fetch() of sibling files.

  Also accepts POST /__save?name=<file> and writes the request body to tools\out\<file>, which
  browser-side tools (tools/compress-art.html) use to hand results back to disk.
  Only listens on localhost. Ctrl+C to stop.

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File tools\devserver.ps1
  powershell -ExecutionPolicy Bypass -File tools\devserver.ps1 -Port 9000   # default is 8731
#>
param([int] $Port = $(if ($env:PORT) { [int]$env:PORT } else { 8731 }))
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
$outDir = Join-Path $PSScriptRoot 'out'
$mime = @{
  '.html' = 'text/html; charset=utf-8'; '.js' = 'text/javascript; charset=utf-8'; '.css' = 'text/css'
  '.json' = 'application/json'; '.webmanifest' = 'application/manifest+json'; '.md' = 'text/plain; charset=utf-8'
  '.png' = 'image/png'; '.webp' = 'image/webp'; '.jpg' = 'image/jpeg'; '.svg' = 'image/svg+xml'; '.ico' = 'image/x-icon'
}
$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add("http://localhost:$Port/")
$listener.Start()
Write-Host "Serving $root at http://localhost:$Port/  (Ctrl+C to stop)"
try {
  while ($listener.IsListening) {
    $ctx = $listener.GetContext()
    $req = $ctx.Request; $res = $ctx.Response
    try {
      $path = [Uri]::UnescapeDataString($req.Url.AbsolutePath)
      if ($req.HttpMethod -eq 'POST' -and $path -eq '/__save') {
        $name = $req.QueryString['name']
        if ($name -notmatch '^[A-Za-z0-9._-]+$') { $res.StatusCode = 400; throw "bad name" }
        New-Item -ItemType Directory -Force $outDir | Out-Null
        $fs = [System.IO.File]::Create((Join-Path $outDir $name))
        $req.InputStream.CopyTo($fs); $fs.Close()
        Write-Host "saved tools\out\$name"
        $res.StatusCode = 204
      } else {
        if ($path -eq '/') { $path = '/linetd.html' }
        $file = [System.IO.Path]::GetFullPath((Join-Path $root $path.TrimStart('/')))
        if (-not $file.StartsWith($root, [StringComparison]::OrdinalIgnoreCase) -or -not (Test-Path $file -PathType Leaf)) {
          $res.StatusCode = 404
        } else {
          $ext = [System.IO.Path]::GetExtension($file).ToLower()
          $res.ContentType = if ($mime[$ext]) { $mime[$ext] } else { 'application/octet-stream' }
          $res.Headers.Add('Cache-Control', 'no-cache')
          $bytes = [System.IO.File]::ReadAllBytes($file)
          $res.ContentLength64 = $bytes.Length
          $res.OutputStream.Write($bytes, 0, $bytes.Length)
        }
      }
    } catch { if ($res.StatusCode -eq 200) { $res.StatusCode = 500 }; Write-Host "error: $_" }
    finally { $res.Close() }
  }
} finally { $listener.Stop() }
