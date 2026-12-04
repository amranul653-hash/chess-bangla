$ErrorActionPreference = "Stop"

$projectRoot = Split-Path -Parent $PSScriptRoot
$androidMainDir = Join-Path $projectRoot "android\app\src\main"
$pluginSource = Join-Path $projectRoot "android-native\BluetoothChessPlugin.java"
$manifestPath = Join-Path $androidMainDir "AndroidManifest.xml"
$javaRoot = Join-Path $androidMainDir "java"

if (!(Test-Path $androidMainDir)) {
  Write-Error "android folder not found. Run 'npx cap add android' first."
  exit 1
}

if (!(Test-Path $pluginSource)) {
  Write-Error "Missing android-native\BluetoothChessPlugin.java"
  exit 1
}

$mainActivity = Get-ChildItem -Path $javaRoot -Filter "MainActivity.java" -Recurse | Select-Object -First 1
if (-not $mainActivity) {
  Write-Error "Could not locate MainActivity.java inside android\app\src\main\java"
  exit 1
}

$mainContent = Get-Content -Path $mainActivity.FullName -Raw
$pkgMatch = [regex]::Match($mainContent, 'package\s+([a-zA-Z0-9_.]+)\s*;')
$packageName = if ($pkgMatch.Success) { $pkgMatch.Groups[1].Value } else { "com.chessbangla.app" }

function Write-Utf8NoBom([string]$Path, [string]$Content) {
  $clean = $Content.TrimStart([char]0xFEFF)
  $utf8NoBom = New-Object System.Text.UTF8Encoding($false)
  [System.IO.File]::WriteAllText($Path, $clean, $utf8NoBom)
}

# 1. Copy BluetoothChessPlugin.java into MainActivity's package folder (without UTF-8 BOM)
$targetPluginPath = Join-Path $mainActivity.DirectoryName "BluetoothChessPlugin.java"
$pluginContent = (Get-Content -Path $pluginSource -Raw).TrimStart([char]0xFEFF)
$pluginContent = $pluginContent -replace '^package\s+[a-zA-Z0-9_.]+\s*;', "package $packageName;"
Write-Utf8NoBom -Path $targetPluginPath -Content $pluginContent
Write-Host "Copied BluetoothChessPlugin.java to $targetPluginPath"

# 2. Register BluetoothChessPlugin inside MainActivity.java if not already registered
if ($mainContent -notmatch 'BluetoothChessPlugin') {
  if ($mainContent -notmatch 'import android\.os\.Bundle;') {
    $mainContent = $mainContent -replace '(package\s+[a-zA-Z0-9_.]+\s*;)', "`$1`r`n`r`nimport android.os.Bundle;"
  }
  if ($mainContent -match 'onCreate\s*\(\s*Bundle\s+') {
    $mainContent = $mainContent -replace '(super\.onCreate\s*\([^\)]*\)\s*;)', "registerPlugin(BluetoothChessPlugin.class);`r`n        `$1"
  } else {
    $onCreateBlock = "`r`n    @Override`r`n    public void onCreate(Bundle savedInstanceState) {`r`n        registerPlugin(BluetoothChessPlugin.class);`r`n        super.onCreate(savedInstanceState);`r`n    }`r`n"
    $mainContent = $mainContent -replace '(\}\s*)$', "$onCreateBlock`$1"
  }
  Write-Utf8NoBom -Path $mainActivity.FullName -Content $mainContent
  Write-Host "Registered BluetoothChessPlugin in MainActivity.java"
} else {
  Write-Host "MainActivity.java already registers BluetoothChessPlugin"
}

# 3. Add Bluetooth permissions to AndroidManifest.xml if missing
$manifestContent = Get-Content -Path $manifestPath -Raw
$permissionsToAdd = @(
  '    <uses-permission android:name="android.permission.BLUETOOTH" android:maxSdkVersion="30" />',
  '    <uses-permission android:name="android.permission.BLUETOOTH_ADMIN" android:maxSdkVersion="30" />',
  '    <uses-permission android:name="android.permission.ACCESS_FINE_LOCATION" android:maxSdkVersion="30" />',
  '    <uses-permission android:name="android.permission.BLUETOOTH_SCAN" android:usesPermissionFlags="neverForLocation" />',
  '    <uses-permission android:name="android.permission.BLUETOOTH_CONNECT" />',
  '    <uses-permission android:name="android.permission.BLUETOOTH_ADVERTISE" />'
)

$missingPerms = @()
foreach ($perm in $permissionsToAdd) {
  $nameMatch = [regex]::Match($perm, 'android:name="([^"]+)"')
  if ($nameMatch.Success -and $manifestContent -notmatch [regex]::Escape($nameMatch.Groups[1].Value)) {
    $missingPerms += $perm
  }
}

if ($missingPerms.Count -gt 0) {
  $block = ($missingPerms -join "`r`n") + "`r`n"
  $manifestContent = $manifestContent -replace '(<application\b)', "$block`r`n`$1"
  Write-Utf8NoBom -Path $manifestPath -Content $manifestContent
  Write-Host "Added Bluetooth permissions to AndroidManifest.xml"
} else {
  Write-Host "AndroidManifest.xml already contains Bluetooth permissions"
}

# 4. Ensure rgcfaIncludeGoogle = true in android/variables.gradle for native Google Sign-In
$variablesPath = Join-Path $projectRoot "android\variables.gradle"
if (Test-Path $variablesPath) {
  $varsContent = Get-Content -Path $variablesPath -Raw
  if ($varsContent -match 'rgcfaIncludeGoogle\s*=\s*false') {
    $varsContent = $varsContent -replace 'rgcfaIncludeGoogle\s*=\s*false', 'rgcfaIncludeGoogle = true'
    Write-Utf8NoBom -Path $variablesPath -Content $varsContent
    Write-Host "Updated rgcfaIncludeGoogle = true in android/variables.gradle"
  } elseif ($varsContent -notmatch 'rgcfaIncludeGoogle') {
    $varsContent = $varsContent -replace '(ext\s*\{)', "`$1`r`n    rgcfaIncludeGoogle = true"
    Write-Utf8NoBom -Path $variablesPath -Content $varsContent
    Write-Host "Added rgcfaIncludeGoogle = true to android/variables.gradle"
  } else {
    Write-Host "android/variables.gradle already enables rgcfaIncludeGoogle"
  }
}

Write-Host "Android Bluetooth & Google Sign-In setup complete! Now run 'npm run build', 'npx cap sync android', and build APK."
