import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export function validateGoogleServicesAlignment(
  googleServices,
  appletConfig,
  expectedPackageName = 'com.chessbangla.app'
) {
  const actualProjectId = googleServices?.project_info?.project_id ?? '';
  const expectedProjectId = appletConfig?.projectId ?? '';

  if (!expectedProjectId) {
    return { valid: false, reason: 'Missing projectId in firebase-applet-config.json.' };
  }
  if (!actualProjectId) {
    return { valid: false, reason: 'Missing project_info.project_id in google-services.json.' };
  }
  if (actualProjectId !== expectedProjectId) {
    return {
      valid: false,
      reason:
        `ANDROID_GOOGLE_SERVICES_JSON_BASE64 belongs to Firebase project "${actualProjectId}", ` +
        `but this app uses "${expectedProjectId}". Download google-services.json from Firebase Console ` +
        `project "${expectedProjectId}" and update the GitHub Secret.`,
    };
  }

  const clients = Array.isArray(googleServices?.client) ? googleServices.client : [];
  const hasPackage = clients.some(
    (c) => c?.client_info?.android_client_info?.package_name === expectedPackageName
  );
  if (!hasPackage) {
    return {
      valid: false,
      reason: `google-services.json does not contain an Android client for package "${expectedPackageName}".`,
    };
  }

  return { valid: true, projectId: actualProjectId, packageName: expectedPackageName };
}

const isMain =
  typeof process !== 'undefined' &&
  Array.isArray(process.argv) &&
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMain) {
  const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const googleServicesPath = path.join(projectRoot, 'android', 'app', 'google-services.json');
  const appletConfigPath = path.join(projectRoot, 'firebase-applet-config.json');

  if (!fs.existsSync(googleServicesPath)) {
    console.log('[verify-android-firebase-config] android/app/google-services.json not present; skipping.');
    process.exit(0);
  }
  if (!fs.existsSync(appletConfigPath)) {
    console.error('[verify-android-firebase-config] Missing firebase-applet-config.json');
    process.exit(1);
  }

  const googleServices = JSON.parse(fs.readFileSync(googleServicesPath, 'utf8'));
  const appletConfig = JSON.parse(fs.readFileSync(appletConfigPath, 'utf8'));
  const result = validateGoogleServicesAlignment(googleServices, appletConfig);

  if (!result.valid) {
    console.error(`[verify-android-firebase-config] ERROR: ${result.reason}`);
    process.exit(1);
  }

  console.log(
    `[verify-android-firebase-config] Verified google-services.json matches project "${result.projectId}" (${result.packageName}).`
  );
}
