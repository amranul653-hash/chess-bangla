import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MOBILE_BOTTOM_NAV_HEIGHT_PX,
  MOBILE_PLAY_CTA_GAP_PX,
  MOBILE_WEB_NAV_BOTTOM_OFFSET_PX,
  resolveAppShellRootClass,
  resolveImmersiveMainHeightClass,
  resolveMobileBottomLayout,
  resolveMobileTopHeaderClass,
} from '../layout/mobileLayoutHelpers';
import { validateGoogleServicesAlignment } from '../../../scripts/verify-android-firebase-config.mjs';

test('resolveMobileBottomLayout anchors native Android bottom nav flush to bottom-0 with safe-area padding', () => {
  const layout = resolveMobileBottomLayout({
    isNativePlatform: true,
    hasFloatingPlayCta: true,
  });

  assert.equal(layout.isNativePlatform, true);
  assert.match(layout.bottomNavClass, /\bbottom-0\b/);
  assert.match(layout.bottomNavClass, /\binset-x-0\b/);
  assert.match(layout.bottomNavClass, /pb-\[var\(--cb-safe-bottom\)\]/);
  assert.doesNotMatch(layout.bottomNavClass, /\bbottom-6\b/);

  // 58px navbar + 10px spacing = 68px + safe-area
  assert.equal(MOBILE_BOTTOM_NAV_HEIGHT_PX + MOBILE_PLAY_CTA_GAP_PX, 68);
  assert.match(layout.playCtaContainerClass, /bottom-\[calc\(68px\+var\(--cb-safe-bottom\)\)\]/);

  // Footer clears both fixed Play CTA (~52px) + 68px navbar stack
  assert.match(layout.footerPaddingClass, /pb-\[calc\(140px\+var\(--cb-safe-bottom\)\)\]/);
});

test('resolveMobileBottomLayout aligns web floating Play CTA 10px above bottom-6 navbar and adjusts footer padding per route', () => {
  const homeWeb = resolveMobileBottomLayout({
    isNativePlatform: false,
    hasFloatingPlayCta: true,
  });

  assert.equal(homeWeb.isNativePlatform, false);
  assert.match(homeWeb.bottomNavClass, /\bbottom-6\b/);
  assert.equal(
    MOBILE_WEB_NAV_BOTTOM_OFFSET_PX + MOBILE_BOTTOM_NAV_HEIGHT_PX + MOBILE_PLAY_CTA_GAP_PX,
    92
  );
  assert.match(homeWeb.playCtaContainerClass, /bottom-\[92px\]/);
  assert.match(homeWeb.footerPaddingClass, /pb-\[160px\]/);

  const nonHomeWeb = resolveMobileBottomLayout({
    isNativePlatform: false,
    hasFloatingPlayCta: false,
  });
  assert.match(nonHomeWeb.footerPaddingClass, /pb-\[100px\]/);
});

test('resolveAppShellRootClass, resolveMobileTopHeaderClass, and resolveImmersiveMainHeightClass clear top and bottom safe areas', () => {
  assert.match(resolveAppShellRootClass(false), /\bmin-h-screen\b/);
  assert.match(resolveAppShellRootClass(true), /(?:^|\s)h-\[100dvh\](?:\s|$)/);
  assert.match(resolveAppShellRootClass(true), /\boverflow-hidden\b/);

  const normalHeader = resolveMobileTopHeaderClass(false);
  assert.match(normalHeader, /\bshrink-0\b/);
  assert.match(normalHeader, /pt-\[var\(--cb-safe-top\)\]/);
  assert.match(normalHeader, /min-h-\[calc\(3\.5rem\+var\(--cb-safe-top\)\)\]/);

  const immersiveHeader = resolveMobileTopHeaderClass(true);
  assert.match(immersiveHeader, /\bshrink-0\b/);
  assert.match(immersiveHeader, /pt-\[var\(--cb-safe-top\)\]/);
  assert.match(immersiveHeader, /md:min-h-\[calc\(2\.5rem\+var\(--cb-safe-top\)\)\]/);

  const immersiveMain = resolveImmersiveMainHeightClass();
  assert.match(immersiveMain, /\bflex-1\b/);
  assert.match(immersiveMain, /\bmin-h-0\b/);
  assert.match(immersiveMain, /pb-\[calc\(0\.5rem\+var\(--cb-safe-bottom\)\)\]/);
});

test('validateGoogleServicesAlignment rejects mismatched Firebase projects and accepts matching config', () => {
  const appletCfg = { projectId: 'gen-lang-client-0116260145' };

  const wrong = validateGoogleServicesAlignment(
    {
      project_info: { project_id: 'chessbangla-77a0c' },
      client: [{ client_info: { android_client_info: { package_name: 'com.chessbangla.app' } } }],
    },
    appletCfg
  );
  assert.equal(wrong.valid, false);
  assert.match(wrong.reason ?? '', /chessbangla-77a0c/);
  assert.match(wrong.reason ?? '', /gen-lang-client-0116260145/);

  const right = validateGoogleServicesAlignment(
    {
      project_info: { project_id: 'gen-lang-client-0116260145' },
      client: [{ client_info: { android_client_info: { package_name: 'com.chessbangla.app' } } }],
    },
    appletCfg
  );
  assert.equal(right.valid, true);
});
