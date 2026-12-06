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
        'lg:hidden fixed bottom-0 inset-x-0 z-30 min-h-[58px] pb-[var(--cb-safe-bottom)] rounded-none border-t border-slate-200 dark:border-white/10 bg-white/95 dark:bg-[#1B1A18]/95 backdrop-blur-xl shadow-[0_-6px_24px_rgba(0,0,0,0.28)] grid grid-cols-5 px-1',
      playCtaContainerClass:
        'lg:hidden fixed inset-x-3 bottom-[calc(68px+var(--cb-safe-bottom))] z-20 pointer-events-none',
      footerPaddingClass: hasFloatingPlayCta
        ? 'pb-[calc(140px+var(--cb-safe-bottom))] lg:pb-5'
        : 'pb-[calc(78px+var(--cb-safe-bottom))] lg:pb-5',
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

export function resolveAppShellRootClass(isImmersiveGame: boolean): string {
  const heightLockClass = isImmersiveGame ? 'h-[100dvh] overflow-hidden' : 'min-h-screen';
  return `${heightLockClass} flex bg-slate-50 text-slate-900 dark:bg-[#080E1A] dark:text-slate-100`;
}

/**
 * Computes top sticky header and immersive main container classes with unified safe-area
 * clearance (--cb-safe-top / --cb-safe-bottom) so Android edge-to-edge status bars and
 * gesture bars never overlap header icons, Sign-In buttons, or active game toolbars.
 */
export function resolveMobileTopHeaderClass(isImmersiveGame: boolean): string {
  const heightClass = isImmersiveGame
    ? 'min-h-[calc(3.5rem+var(--cb-safe-top))] md:min-h-[calc(2.5rem+var(--cb-safe-top))]'
    : 'min-h-[calc(3.5rem+var(--cb-safe-top))] lg:min-h-[calc(4rem+var(--cb-safe-top))]';

  return `shrink-0 sticky top-0 z-20 pt-[var(--cb-safe-top)] px-3 sm:px-6 flex items-center justify-between gap-2 sm:gap-4 border-b border-slate-200 dark:border-slate-800/80 bg-white/95 dark:bg-[#080E1A]/95 backdrop-blur-sm ${heightClass}`;
}

export function resolveImmersiveMainHeightClass(): string {
  return 'flex-1 min-h-0 w-full max-w-[1380px] mx-auto px-2.5 sm:px-5 pt-2 pb-[calc(0.5rem+var(--cb-safe-bottom))] md:pt-1 md:pb-[calc(0.25rem+var(--cb-safe-bottom))] overflow-hidden flex flex-col';
}
