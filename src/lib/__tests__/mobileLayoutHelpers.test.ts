import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MOBILE_BOTTOM_NAV_HEIGHT_PX,
  MOBILE_PLAY_CTA_GAP_PX,
  MOBILE_WEB_NAV_BOTTOM_OFFSET_PX,
  resolveMobileBottomLayout,
} from '../layout/mobileLayoutHelpers';

test('resolveMobileBottomLayout anchors native Android bottom nav flush to bottom-0 with safe-area padding', () => {
  const layout = resolveMobileBottomLayout({
    isNativePlatform: true,
    hasFloatingPlayCta: true,
  });

  assert.equal(layout.isNativePlatform, true);
  assert.match(layout.bottomNavClass, /\bbottom-0\b/);
  assert.match(layout.bottomNavClass, /\binset-x-0\b/);
  assert.match(layout.bottomNavClass, /env\(safe-area-inset-bottom\)/);
  assert.doesNotMatch(layout.bottomNavClass, /\bbottom-6\b/);

  // 58px navbar + 10px spacing = 68px + safe-area
  assert.equal(MOBILE_BOTTOM_NAV_HEIGHT_PX + MOBILE_PLAY_CTA_GAP_PX, 68);
  assert.match(layout.playCtaContainerClass, /bottom-\[calc\(68px\+env\(safe-area-inset-bottom\)\)\]/);

  // Footer clears both fixed Play CTA (~52px) + 68px navbar stack
  assert.match(layout.footerPaddingClass, /pb-\[calc\(140px\+env\(safe-area-inset-bottom\)\)\]/);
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
