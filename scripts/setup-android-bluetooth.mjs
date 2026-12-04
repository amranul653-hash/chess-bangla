import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');

const androidMainDir = path.join(projectRoot, 'android', 'app', 'src', 'main');
const pluginSource = path.join(projectRoot, 'android-native', 'BluetoothChessPlugin.java');
const manifestPath = path.join(androidMainDir, 'AndroidManifest.xml');
const javaRoot = path.join(androidMainDir, 'java');

function fail(message) {
  console.error(`[setup-android-bluetooth] ${message}`);
  process.exit(1);
}

function stripBom(text) {
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
}

function writeUtf8NoBom(filePath, content) {
  fs.writeFileSync(filePath, stripBom(content), { encoding: 'utf8' });
}

function findFileRecursive(dir, targetName) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      const found = findFileRecursive(full, targetName);
      if (found) return found;
    } else if (entry.isFile() && entry.name === targetName) {
      return full;
    }
  }
  return null;
}

if (!fs.existsSync(androidMainDir)) {
  fail("android folder not found. Run 'npx cap add android' first.");
}
if (!fs.existsSync(pluginSource)) {
  fail('Missing android-native/BluetoothChessPlugin.java');
}
if (!fs.existsSync(javaRoot)) {
  fail('Missing android/app/src/main/java directory.');
}

const mainActivityPath = findFileRecursive(javaRoot, 'MainActivity.java');
if (!mainActivityPath) {
  fail('Could not locate MainActivity.java inside android/app/src/main/java');
}

let mainContent = stripBom(fs.readFileSync(mainActivityPath, 'utf8'));
const pkgMatch = mainContent.match(/package\s+([a-zA-Z0-9_.]+)\s*;/);
const packageName = pkgMatch ? pkgMatch[1] : 'com.chessbangla.app';

// 1. Copy BluetoothChessPlugin.java into MainActivity's package folder (UTF-8 without BOM)
const targetPluginPath = path.join(path.dirname(mainActivityPath), 'BluetoothChessPlugin.java');
let pluginContent = stripBom(fs.readFileSync(pluginSource, 'utf8'));
pluginContent = pluginContent.replace(
  /^package\s+[a-zA-Z0-9_.]+\s*;/,
  `package ${packageName};`
);
writeUtf8NoBom(targetPluginPath, pluginContent);
console.log(`Copied BluetoothChessPlugin.java to ${targetPluginPath}`);

// 2. Register BluetoothChessPlugin inside MainActivity.java if not already registered
if (!mainContent.includes('BluetoothChessPlugin')) {
  if (!/import\s+android\.os\.Bundle\s*;/.test(mainContent)) {
    mainContent = mainContent.replace(
      /(package\s+[a-zA-Z0-9_.]+\s*;)/,
      '$1\n\nimport android.os.Bundle;'
    );
  }
  if (/onCreate\s*\(\s*Bundle\s+/.test(mainContent)) {
    mainContent = mainContent.replace(
      /(super\.onCreate\s*\([^)]*\)\s*;)/,
      'registerPlugin(BluetoothChessPlugin.class);\n        $1'
    );
  } else {
    const onCreateBlock =
      '\n    @Override\n' +
      '    public void onCreate(Bundle savedInstanceState) {\n' +
      '        registerPlugin(BluetoothChessPlugin.class);\n' +
      '        super.onCreate(savedInstanceState);\n' +
      '    }\n';
    mainContent = mainContent.replace(/(\}\s*)$/, `${onCreateBlock}$1`);
  }
  writeUtf8NoBom(mainActivityPath, mainContent);
  console.log('Registered BluetoothChessPlugin in MainActivity.java');
} else {
  writeUtf8NoBom(mainActivityPath, mainContent);
  console.log('MainActivity.java already registers BluetoothChessPlugin');
}

// 3. Add Bluetooth permissions to AndroidManifest.xml if missing
let manifestContent = stripBom(fs.readFileSync(manifestPath, 'utf8'));
const permissionsToAdd = [
  '    <uses-permission android:name="android.permission.BLUETOOTH" android:maxSdkVersion="30" />',
  '    <uses-permission android:name="android.permission.BLUETOOTH_ADMIN" android:maxSdkVersion="30" />',
  '    <uses-permission android:name="android.permission.ACCESS_FINE_LOCATION" android:maxSdkVersion="30" />',
  '    <uses-permission android:name="android.permission.BLUETOOTH_SCAN" android:usesPermissionFlags="neverForLocation" />',
  '    <uses-permission android:name="android.permission.BLUETOOTH_CONNECT" />',
  '    <uses-permission android:name="android.permission.BLUETOOTH_ADVERTISE" />',
];

const missingPerms = permissionsToAdd.filter((perm) => {
  const match = perm.match(/android:name="([^"]+)"/);
  return match ? !manifestContent.includes(match[1]) : false;
});

if (missingPerms.length > 0) {
  const block = `${missingPerms.join('\n')}\n\n`;
  manifestContent = manifestContent.replace(/(<application\b)/, `${block}$1`);
  writeUtf8NoBom(manifestPath, manifestContent);
  console.log('Added Bluetooth permissions to AndroidManifest.xml');
} else {
  console.log('AndroidManifest.xml already contains Bluetooth permissions');
}

// 4. Ensure rgcfaIncludeGoogle = true in android/variables.gradle for native Google Sign-In
const variablesPath = path.join(projectRoot, 'android', 'variables.gradle');
if (fs.existsSync(variablesPath)) {
  let varsContent = stripBom(fs.readFileSync(variablesPath, 'utf8'));
  if (/rgcfaIncludeGoogle\s*=\s*false/.test(varsContent)) {
    varsContent = varsContent.replace(/rgcfaIncludeGoogle\s*=\s*false/, 'rgcfaIncludeGoogle = true');
    writeUtf8NoBom(variablesPath, varsContent);
    console.log('Updated rgcfaIncludeGoogle = true in android/variables.gradle');
  } else if (!varsContent.includes('rgcfaIncludeGoogle')) {
    varsContent = varsContent.replace(/(ext\s*\{)/, '$1\n    rgcfaIncludeGoogle = true');
    writeUtf8NoBom(variablesPath, varsContent);
    console.log('Added rgcfaIncludeGoogle = true to android/variables.gradle');
  } else {
    console.log('android/variables.gradle already enables rgcfaIncludeGoogle');
  }
}

// 5. Update versionCode & versionName in android/app/build.gradle when provided by CI
const buildGradlePath = path.join(projectRoot, 'android', 'app', 'build.gradle');
const rawVersionCode = (process.env.ANDROID_VERSION_CODE ?? '').trim();
const rawVersionName = (process.env.ANDROID_VERSION_NAME ?? '').trim();
if (fs.existsSync(buildGradlePath) && rawVersionCode && rawVersionName) {
  const parsedCode = Number.parseInt(rawVersionCode, 10);
  if (Number.isFinite(parsedCode) && parsedCode > 0) {
    let gradleContent = stripBom(fs.readFileSync(buildGradlePath, 'utf8'));
    gradleContent = gradleContent.replace(/versionCode\s+\d+/, `versionCode ${parsedCode}`);
    gradleContent = gradleContent.replace(
      /versionName\s+"[^"]*"/,
      `versionName "${rawVersionName.replace(/"/g, '')}"`
    );
    writeUtf8NoBom(buildGradlePath, gradleContent);
    console.log(`Updated Android versionCode=${parsedCode}, versionName=${rawVersionName}`);
  }
}

// 6. In CI builds (freshly generated android/), apply Chess Bangla launcher icon assets
if (process.env.CI === 'true') {
  const resDir = path.join(androidMainDir, 'res');
  const maskableSrc = path.join(projectRoot, 'public', 'pwa-maskable-512x512.png');
  const fallbackSrc = path.join(projectRoot, 'public', 'app-icon.png');
  const artSrc = fs.existsSync(maskableSrc) ? maskableSrc : fallbackSrc;

  if (fs.existsSync(resDir) && fs.existsSync(artSrc)) {
    const drawableNoDpiDir = path.join(resDir, 'drawable-nodpi');
    const valuesDir = path.join(resDir, 'values');
    const anyDpiDir = path.join(resDir, 'mipmap-anydpi-v26');
    const xxxhdpiDir = path.join(resDir, 'mipmap-xxxhdpi');

    fs.mkdirSync(drawableNoDpiDir, { recursive: true });
    fs.mkdirSync(valuesDir, { recursive: true });
    fs.mkdirSync(anyDpiDir, { recursive: true });
    fs.mkdirSync(xxxhdpiDir, { recursive: true });

    fs.copyFileSync(artSrc, path.join(drawableNoDpiDir, 'ic_launcher_art.png'));
    if (fs.existsSync(fallbackSrc)) {
      fs.copyFileSync(fallbackSrc, path.join(xxxhdpiDir, 'ic_launcher.png'));
      fs.copyFileSync(fallbackSrc, path.join(xxxhdpiDir, 'ic_launcher_round.png'));
    }

    writeUtf8NoBom(
      path.join(valuesDir, 'ic_launcher_background.xml'),
      '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#1F120A</color>\n</resources>\n'
    );

    const adaptiveXml =
      '<?xml version="1.0" encoding="utf-8"?>\n' +
      '<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">\n' +
      '    <background android:drawable="@color/ic_launcher_background" />\n' +
      '    <foreground>\n' +
      '        <inset android:drawable="@drawable/ic_launcher_art" android:inset="6%" />\n' +
      '    </foreground>\n' +
      '</adaptive-icon>\n';

    writeUtf8NoBom(path.join(anyDpiDir, 'ic_launcher.xml'), adaptiveXml);
    writeUtf8NoBom(path.join(anyDpiDir, 'ic_launcher_round.xml'), adaptiveXml);
    console.log('Applied Chess Bangla adaptive launcher icon in CI');
  }
}

console.log('Android Bluetooth & Google Sign-In setup complete!');
