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

console.log('Android Bluetooth setup complete!');
