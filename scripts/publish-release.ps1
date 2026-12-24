param(
    [Parameter(Mandatory=$true)][string]$ApplicationRoot,
    [string]$StagePath=$PSScriptRoot,
    [string]$TaskName='Lingwutai',
    [int]$Port=26667
)
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path -LiteralPath $ApplicationRoot).Path
$stage = (Resolve-Path -LiteralPath $StagePath).Path
$release = Get-Content -LiteralPath (Join-Path $stage 'release.json') -Raw | ConvertFrom-Json
$database = Join-Path $root 'data\lingwutai.sqlite'
$node = Join-Path $root 'node.exe'
$local = "http://127.0.0.1:$Port"
$version = [int]$release.version
$previous = [int]$release.previous
if ($previous -le 0 -or $version -le $previous) { throw 'Unexpected release versions' }
$oldPage = Invoke-WebRequest "$local/" -UseBasicParsing -TimeoutSec 8
if (!$oldPage.Content.Contains("/assets/app.js?v=$previous" + [char]34)) { throw 'Unexpected server version' }
$code = @()
$migrationFiles = @()
$backup = Join-Path $root ('release-backups\' + $version + '-' + (Get-Date -Format 'yyyyMMdd-HHmmss'))
New-Item -ItemType Directory -Path $backup | Out-Null
foreach ($entry in $release.files) {
    $path = [string]$entry.path
    if ($path -notmatch '^(dist/server/(index|assets)\.js|scripts/production\.mjs|drizzle/\d{4}_[\w-]+\.sql)$') {
        throw "Unexpected release path: $path"
    }
    $source = Join-Path $stage $path
    $target = Join-Path $root $path
    if ((Get-FileHash -LiteralPath $source).Hash -ne $entry.sha256) { throw "File checksum mismatch: $path" }
    $record = [pscustomobject]@{ Source=$source; Target=$target; Leaf=(Split-Path $path -Leaf) }
    if ($path.StartsWith('drizzle/')) {
        if (Test-Path -LiteralPath $target) {
            if ((Get-FileHash -LiteralPath $target).Hash -ne $entry.sha256) { throw "Installed migration differs: $path" }
        } else { $migrationFiles += $record }
    } else {
        Copy-Item -LiteralPath $target -Destination (Join-Path $backup $record.Leaf)
        $code += $record
    }
}
if ($code.Count -ne 3) { throw 'Expected three application files' }

function Stop-ServiceTask {
    Stop-ScheduledTask -TaskName $TaskName
    for ($attempt=0; $attempt -lt 15; $attempt++) {
        if (-not (Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue)) { return }
        Start-Sleep -Seconds 1
    }
    throw 'Application did not stop'
}
function Wait-Healthy([int]$expected) {
    for ($attempt=0; $attempt -lt 24; $attempt++) {
        try {
            $page = Invoke-WebRequest "$local/" -UseBasicParsing -TimeoutSec 2
            $session = Invoke-WebRequest "$local/api/session" -UseBasicParsing -TimeoutSec 2
            if ($page.Content.Contains("/assets/app.js?v=$expected" + [char]34) -and $session.StatusCode -eq 200) { return }
        } catch {}
        Start-Sleep -Seconds 1
    }
    throw "Release $expected failed its health check"
}

$operateDatabase = @'
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { basename } from "node:path";
const [action,path,...inputs]=process.argv.slice(2);
const db=new DatabaseSync(path,{fileMustExist:true});
db.exec("PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000");
assert.equal(db.prepare("PRAGMA quick_check").get().quick_check,"ok");
if(action==="backup"){
  assert.equal(db.prepare("PRAGMA wal_checkpoint(TRUNCATE)").get().busy,0);
  db.prepare("VACUUM INTO ?").run(inputs[0]);
  assert.equal(db.prepare("PRAGMA journal_mode=DELETE").get().journal_mode,"delete");
}else{
  db.exec("BEGIN IMMEDIATE");
  try {
    const ledger=()=>db.prepare("SELECT warehouse_id,item_id,quantity FROM warehouse_inventory ORDER BY warehouse_id,item_id").all();
    const ledgerSafeMigrations=["0028_warehouse_scoped_catalog.sql","0029_toolkit_test_invite.sql","0030_dingtalk_todos.sql",
      "0031_toolkit_request_snapshot.sql","0032_toolkit_auto_push.sql","0033_regional_directory.sql","0034_optional_category_qr.sql","0035_toolkit_proxy.sql","0036_stock_accounting.sql"];
    const preserveLedger=inputs.length>0 && inputs.every(file=>ledgerSafeMigrations.includes(basename(file)));
    const balances=preserveLedger?ledger():null;
    const counts=()=>db.prepare(`SELECT (SELECT count(*) FROM claims) claims,
      (SELECT count(*) FROM desktop_claim_requests) requests,(SELECT count(*) FROM items) items`).get();
    const previousCounts=preserveLedger?counts():null;
    for(const file of inputs){
      const name=basename(file);
      if(db.prepare("SELECT 1 FROM local_schema_migrations WHERE name=?").get(name)) continue;
      db.exec(readFileSync(file,"utf8"));
      db.prepare("INSERT INTO local_schema_migrations(name) VALUES (?)").run(name);
    }
    assert.equal(db.prepare("PRAGMA foreign_key_check").all().length,0);
    if (preserveLedger) assert.deepEqual(ledger(),balances,"Catalog migration changed stock quantities");
    if (preserveLedger) assert.deepEqual(counts(),previousCounts,"Migration changed item or claim counts");
    db.exec("COMMIT");
  }catch(error){db.exec("ROLLBACK");throw error;}
}
db.close();
'@

$snapshot = Join-Path $backup 'before.sqlite'
$candidate = Join-Path $backup 'candidate.sqlite'
$replaced = Join-Path $backup 'original.sqlite'
$installed = @()
$swapped = $false
$branches = @()
try {
    Stop-ServiceTask
    $operateDatabase | & $node --no-warnings --input-type=module - backup $database $snapshot
    if ($LASTEXITCODE -ne 0) { throw 'Database backup failed' }
    Copy-Item -LiteralPath $snapshot -Destination $candidate
    $staged = @($migrationFiles | Sort-Object Leaf | ForEach-Object { $_.Source })
    $operateDatabase | & $node --no-warnings --input-type=module - migrate $candidate @staged
    if ($LASTEXITCODE -ne 0) { throw 'Migration failed on the candidate database' }
    foreach ($city in @('chengdu','beijing')) {
        $dbFile = Join-Path $root ("data\$city.sqlite")
        if (!(Test-Path -LiteralPath $dbFile)) { throw "Missing ledger $city" }
        $copy = Join-Path $backup "$city-before.sqlite"
        $next = Join-Path $backup "$city-candidate.sqlite"
        $old = Join-Path $backup "$city-original.sqlite"
        $operateDatabase | & $node --no-warnings --input-type=module - backup $dbFile $copy
        if ($LASTEXITCODE -ne 0) { throw "Backup failed for $city" }
        Copy-Item -LiteralPath $copy -Destination $next
        $operateDatabase | & $node --no-warnings --input-type=module - migrate $next @staged
        if ($LASTEXITCODE -ne 0) { throw "Migration failed for $city" }
        $branches += [pscustomobject]@{ City=$city; Live=$dbFile; Candidate=$next; Original=$old }
    }
    foreach ($migration in $migrationFiles) {
        $installed += $migration
        Copy-Item -LiteralPath $migration.Source -Destination $migration.Target
    }
    foreach ($file in $code) { Copy-Item -LiteralPath $file.Source -Destination $file.Target -Force }
    [IO.File]::Replace($candidate,$database,$replaced,$false)
    $swapped = $true
    foreach ($branch in $branches) {
        [IO.File]::Replace($branch.Candidate,$branch.Live,$branch.Original,$false)
    }
    Start-ScheduledTask -TaskName $TaskName
    Wait-Healthy $version
    Write-Output "Release $version healthy; backup at $backup"
} catch {
    $failure = $_
    if ($swapped) {
        Stop-ServiceTask
        $operateDatabase | & $node --no-warnings --input-type=module - backup $database (Join-Path $backup 'failed-snapshot.sqlite')
        if ($LASTEXITCODE -ne 0) { throw 'Could not checkpoint failed release' }
        foreach ($branch in $branches) {
            if (Test-Path -LiteralPath $branch.Original) {
                $operateDatabase | & $node --no-warnings --input-type=module - backup $branch.Live (Join-Path $backup ($branch.City+'-failed.sqlite'))
                if ($LASTEXITCODE -ne 0) { throw 'Rollback checkpoint failed' }
                [IO.File]::Replace($branch.Original,$branch.Live,(Join-Path $backup ($branch.City+'-failed-original.sqlite')),$false)
            }
        }
        [IO.File]::Replace($replaced,$database,(Join-Path $backup 'failed-original.sqlite'),$false)
    }
    foreach ($file in $code) { Copy-Item -LiteralPath (Join-Path $backup $file.Leaf) -Destination $file.Target -Force }
    foreach ($migration in $installed) {
        if (Test-Path -LiteralPath $migration.Target) {
            Move-Item -LiteralPath $migration.Target -Destination (Join-Path $backup $migration.Leaf)
        }
    }
    Start-ScheduledTask -TaskName $TaskName
    Wait-Healthy $previous
    throw $failure
}
