# Counts heavy node jobs (jest, vitest, tsc, next build, playwright test) started in the last 3 hours on this laptop.
# Long-lived helpers (the Playwright MCP server) and hung jobs older than 3 hours do not count.
@(Get-CimInstance Win32_Process -Filter "Name='node.exe'" | Where-Object {
  $_.CommandLine -match 'jest|vitest|typescript.bin.tsc|tsc --noEmit|next build|playwright test' -and
  $_.CommandLine -notmatch 'playwright.mcp' -and
  $_.CreationDate -gt (Get-Date).AddHours(-3)
}).Count
