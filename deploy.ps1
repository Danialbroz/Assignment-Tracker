# Publish the site to https://ledger-dan.pages.dev
# Only the files listed here go online. Add any new file the site needs.
$files = 'index.html', 'logo.svg', 'apple-touch-icon.png', 'sw.js', 'manifest.webmanifest'
$out = Join-Path $env:TEMP 'ledger-dan-site'
if (Test-Path $out) { Remove-Item -Recurse -Force $out }
New-Item -ItemType Directory $out | Out-Null
foreach ($f in $files) { Copy-Item (Join-Path $PSScriptRoot $f) $out }
# wrangler picks up the functions folder from the current directory
Push-Location $PSScriptRoot
npx --yes wrangler@4 pages deploy $out --project-name ledger-dan --branch main
# the notification check that runs every minute is a separate Worker
npx --yes wrangler@4 deploy -c worker/wrangler.toml
Pop-Location
