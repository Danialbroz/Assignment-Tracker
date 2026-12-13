# Publish the site to https://assignment-tracker-dan.pages.dev
# Only the files listed here go online. Add any new file the site needs.
$files = 'index.html', 'logo.svg', 'favicon-64.png', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png', 'sw.js', 'manifest.webmanifest'
$out = Join-Path $env:TEMP 'assignment-tracker-dan-site'
if (Test-Path $out) { Remove-Item -Recurse -Force $out }
New-Item -ItemType Directory $out | Out-Null
foreach ($f in $files) { Copy-Item (Join-Path $PSScriptRoot $f) $out }
Push-Location $PSScriptRoot
# the worker goes first: it holds the PIN lock's Guard class, which the site is bound to.
# It also runs the notification check every minute.
npx --yes wrangler@4 deploy -c worker/wrangler.toml
# wrangler picks up the functions folder from the current directory
npx --yes wrangler@4 pages deploy $out --project-name assignment-tracker-dan --branch main
Pop-Location
