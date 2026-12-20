import { Capacitor } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import { StatusBar } from '@capacitor/status-bar';

class PlatformBridge {
  private initialized = false;

  public async init(handlers: {
    onBackground: () => void;
    onForeground: () => void;
    onBackButton: () => boolean;
  }): Promise<void> {
    if (this.initialized) return;
    this.initialized = true;

    if (Capacitor.isNativePlatform()) {
      try {
        await StatusBar.hide();
      } catch {
        // Ignore if unsupported
      }

      try {
        await CapApp.addListener('appStateChange', ({ isActive }) => {
          if (isActive) handlers.onForeground();
          else handlers.onBackground();
        });

        await CapApp.addListener('backButton', () => {
          handlers.onBackButton();
        });
      } catch {
        // Ignore listener setup error
      }
    } else if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) handlers.onBackground();
        else handlers.onForeground();
      });
    }
  }

  public async hapticLight(): Promise<void> {
    if (Capacitor.isNativePlatform()) {
      try {
        await Haptics.impact({ style: ImpactStyle.Light });
      } catch {
        // Ignore
      }
    } else if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      try {
        navigator.vibrate(14);
      } catch {
        // Ignore
      }
    }
  }

  public async hapticSuccess(): Promise<void> {
    if (Capacitor.isNativePlatform()) {
      try {
        await Haptics.impact({ style: ImpactStyle.Medium });
      } catch {
        // Ignore
      }
    } else if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      try {
        navigator.vibrate([18, 30, 26]);
      } catch {
        // Ignore
      }
    }
  }
}

export const platformBridge = new PlatformBridge();
