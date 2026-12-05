import { Capacitor } from '@capacitor/core';

export const MOBILE_BOTTOM_NAV_HEIGHT_PX = 58;
export const MOBILE_WEB_NAV_BOTTOM_OFFSET_PX = 24;
export const MOBILE_PLAY_CTA_GAP_PX = 10;

export interface MobileBottomLayoutClasses {
  isNativePlatform: boolean;
  bottomNavClass: string;
  playCtaContainerClass: string;
  footerPaddingClass: string;
}

export function detectNativeCapacitorPlatform(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

/**
 * Computes mobile bottom navigation bar, floating Play CTA, and footer scroll padding classes.
 * Returns complete static Tailwind class strings so Tailwind v4 JIT includes every utility.
 */
export function resolveMobileBottomLayout(options: {
  isNativePlatform: boolean;
  hasFloatingPlayCta: boolean;
}): MobileBottomLayoutClasses {
  const { isNativePlatform, hasFloatingPlayCta } = options;

  if (isNativePlatform) {
    return {
      isNativePlatform: true,
      bottomNavClass:
        'lg:hidden fixed bottom-0 inset-x-0 z-30 min-h-[58px] pb-[env(safe-area-inset-bottom)] rounded-none border-t border-slate-200 dark:border-white/10 bg-white/95 dark:bg-[#1B1A18]/95 backdrop-blur-xl shadow-[0_-6px_24px_rgba(0,0,0,0.28)] grid grid-cols-5 px-1',
      playCtaContainerClass:
        'lg:hidden fixed inset-x-3 bottom-[calc(68px+env(safe-area-inset-bottom))] z-20 pointer-events-none',
      footerPaddingClass: hasFloatingPlayCta
        ? 'pb-[calc(140px+env(safe-area-inset-bottom))] lg:pb-5'
        : 'pb-[calc(78px+env(safe-area-inset-bottom))] lg:pb-5',
    };
  }

  return {
    isNativePlatform: false,
    bottomNavClass:
      'lg:hidden fixed bottom-6 inset-x-3 z-30 h-[58px] rounded-2xl border border-slate-200 dark:border-white/10 bg-white/95 dark:bg-[#1B1A18]/95 backdrop-blur-xl shadow-[0_8px_28px_rgba(0,0,0,0.32)] grid grid-cols-5 px-1',
    playCtaContainerClass: 'lg:hidden fixed inset-x-3 bottom-[92px] z-20 pointer-events-none',
    footerPaddingClass: hasFloatingPlayCta ? 'pb-[160px] lg:pb-5' : 'pb-[100px] lg:pb-5',
  };
}
