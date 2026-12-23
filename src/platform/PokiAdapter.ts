import type { AdResult, PlatformAdapter, PlatformPauseHandlers } from './PlatformAdapter';

/**
 * Minimal type declarations matching official Poki SDK v2:
 * https://sdk.poki.com/html5.html
 */
interface PokiSDKv2 {
  init: () => Promise<void>;
  gameLoadingFinished?: () => void;
  gameplayStart?: () => void;
  gameplayStop?: () => void;
  commercialBreak?: (onStart?: () => void) => Promise<void>;
  rewardedBreak?: (onStart?: () => void) => Promise<boolean>;
}

declare global {
  interface Window {
    PokiSDK?: PokiSDKv2;
    __POKI_READY__?: boolean;
  }
}

/**
 * Official Poki SDK v2 adapter.
 * Uses only documented PokiSDK methods and falls back safely if blocked/offline.
 */
export class PokiAdapter implements PlatformAdapter {
  public readonly name = 'poki';
  private initialized = false;
  private loadingFinishedSent = false;
  private gameplayActive = false;
  private handlers: PlatformPauseHandlers | null = null;
  private adInFlight = false;

  private get sdk(): PokiSDKv2 | undefined {
    return typeof window !== 'undefined' ? window.PokiSDK : undefined;
  }

  public get isAvailable(): boolean {
    return Boolean(this.sdk && typeof this.sdk.init === 'function');
  }

  public init(handlers: PlatformPauseHandlers): void {
    if (this.initialized || !this.sdk) return;
    this.initialized = true;
    this.handlers = handlers;

    if (!window.__POKI_READY__) {
      void this.sdk
        .init()
        .then(() => {
          window.__POKI_READY__ = true;
        })
        .catch(() => {
          window.__POKI_READY__ = true;
        });
    }
  }

  public reportLoading(_percent: number): void {}

  public async reportLoaded(): Promise<void> {
    if (this.loadingFinishedSent || !this.sdk) return;
    this.loadingFinishedSent = true;
    try {
      this.sdk.gameLoadingFinished?.();
    } catch {
      // Safe no-op
    }
  }

  public reportGameStart(): void {
    if (this.gameplayActive || !this.sdk) return;
    this.gameplayActive = true;
    try {
      this.sdk.gameplayStart?.();
    } catch {
      // Safe no-op
    }
  }

  public reportScore(_score: number): void {}
  public reportLevel(_level: number): void {}
  public reportHappyMoment(_type: string): void {}

  public async showInterstitial(): Promise<AdResult> {
    if (!this.sdk?.commercialBreak || this.adInFlight) {
      return { success: false };
    }

    this.adInFlight = true;
    if (this.gameplayActive) {
      this.gameplayActive = false;
      try {
        this.sdk.gameplayStop?.();
      } catch {
        // Safe no-op
      }
    }

    try {
      this.handlers?.onPause();
      await this.sdk.commercialBreak(() => {
        this.handlers?.onPause();
      });
      this.handlers?.onResume();
      return { success: true };
    } catch {
      this.handlers?.onResume();
      return { success: false };
    } finally {
      this.adInFlight = false;
    }
  }

  public async showRewarded(): Promise<AdResult> {
    if (!this.sdk?.rewardedBreak || this.adInFlight) {
      return { success: false };
    }

    this.adInFlight = true;
    try {
      this.handlers?.onPause();
      const rewarded = await this.sdk.rewardedBreak(() => {
        this.handlers?.onPause();
      });
      this.handlers?.onResume();
      return { success: Boolean(rewarded) };
    } catch {
      this.handlers?.onResume();
      return { success: false };
    } finally {
      this.adInFlight = false;
    }
  }

  public destroy(): void {
    if (this.gameplayActive && this.sdk?.gameplayStop) {
      try {
        this.sdk.gameplayStop();
      } catch {
        // Safe no-op
      }
    }
    this.gameplayActive = false;
    this.handlers = null;
    this.initialized = false;
    this.adInFlight = false;
  }
}
