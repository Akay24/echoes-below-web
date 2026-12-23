import type { AdResult, PlatformAdapter, PlatformPauseHandlers } from './PlatformAdapter';

/**
 * Minimal type declarations matching official Y8 Minimal SDK v2:
 * https://docs.y8.com/sdk/intro/
 */
interface Y8AdOptions {
  type: 'start' | 'pause' | 'next' | 'browse' | 'reward';
  name: string;
  beforeAd?: () => void;
  afterAd?: () => void;
  beforeReward?: (showAdFn: () => void) => void;
  adDismissed?: () => void;
  adViewed?: () => void;
  adBreakDone?: (info: { breakStatus?: string }) => void;
}

interface Y8SdkInstance {
  init: (
    appConfig: { appId: string; autoLogin?: boolean },
    adConfig?: { gameId: string; preloadAdBreaks?: 'on' | 'auto'; sound?: 'on' | 'off'; onReady?: () => void }
  ) => void;
  onAuth?: (cb: (user: unknown, error: unknown) => void) => void;
  showAd: (options: Y8AdOptions) => Promise<void>;
}

interface Y8Global {
  sdk: () => Y8SdkInstance;
  emitReadyEvent?: () => void;
}

declare global {
  interface Window {
    y8?: Y8Global;
    y8Sdk?: Y8SdkInstance;
    __Y8_CONFIG__?: {
      appId: string;
      gameId: string;
    };
    __Y8_READY__?: boolean;
  }
}

/**
 * Official Y8 Minimal SDK v2 adapter.
 * - Initializes using exact App ID & Game ID injected by build-y8.mjs.
 * - Pauses/mutes strictly inside beforeAd and resumes strictly inside afterAd.
 * - Single-player interstitials are triggered ONLY by button clicks (Game Over -> Play Again / Main Menu).
 */
export class Y8Adapter implements PlatformAdapter {
  public readonly name = 'y8';
  private initialized = false;
  private handlers: PlatformPauseHandlers | null = null;
  private adInFlight = false;

  public get isAvailable(): boolean {
    return typeof window !== 'undefined' && Boolean(window.__Y8_CONFIG__?.appId);
  }

  public init(handlers: PlatformPauseHandlers): void {
    if (this.initialized) return;
    this.initialized = true;
    this.handlers = handlers;

    const cfg = window.__Y8_CONFIG__;
    if (!cfg) return;

    const bootstrap = () => {
      if (window.y8Sdk || !window.y8?.sdk) return;
      try {
        const sdk = window.y8.sdk();
        window.y8Sdk = sdk;
        sdk.init(
          { appId: cfg.appId, autoLogin: true },
          {
            gameId: cfg.gameId,
            preloadAdBreaks: 'on',
            sound: 'on',
            onReady: () => {
              window.__Y8_READY__ = true;
            },
          }
        );
        sdk.onAuth?.(() => {});
      } catch {
        // Safe fallback if Y8 SDK fails to initialize
      }
    };

    if (window.y8?.sdk) {
      bootstrap();
    } else {
      window.addEventListener('y8sdk.ready', bootstrap, { once: true });
      if (window.y8?.emitReadyEvent) {
        window.y8.emitReadyEvent();
      }
    }
  }

  public reportLoading(_percent: number): void {}
  public async reportLoaded(): Promise<void> {}
  public reportGameStart(): void {}
  public reportScore(_score: number): void {}
  public reportLevel(_level: number): void {}
  public reportHappyMoment(_type: string): void {}

  public async showInterstitial(): Promise<AdResult> {
    if (!window.y8Sdk?.showAd || this.adInFlight) {
      return { success: false };
    }

    this.adInFlight = true;
    return new Promise<AdResult>((resolve) => {
      let settled = false;
      const finish = (success: boolean) => {
        if (settled) return;
        settled = true;
        this.adInFlight = false;
        resolve({ success });
      };

      const fallback = window.setTimeout(() => {
        if (!settled) {
          this.handlers?.onResume();
          finish(false);
        }
      }, 4000);

      try {
        void window.y8Sdk!
          .showAd({
            type: 'next',
            name: 'shift-over',
            beforeAd: () => {
              window.clearTimeout(fallback);
              this.handlers?.onPause();
            },
            afterAd: () => {
              this.handlers?.onResume();
            },
            adBreakDone: (info) => {
              window.clearTimeout(fallback);
              this.handlers?.onResume();
              finish(info?.breakStatus === 'viewed');
            },
          })
          .catch(() => {
            window.clearTimeout(fallback);
            this.handlers?.onResume();
            finish(false);
          });
      } catch {
        window.clearTimeout(fallback);
        this.handlers?.onResume();
        finish(false);
      }
    });
  }

  public async showRewarded(): Promise<AdResult> {
    return { success: false };
  }

  public destroy(): void {
    this.handlers = null;
    this.initialized = false;
    this.adInFlight = false;
  }
}
