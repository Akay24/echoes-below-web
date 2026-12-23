import type { AdResult, PlatformAdapter, PlatformPauseHandlers } from './PlatformAdapter';

/**
 * Minimal type declarations matching official GameMonetize HTML5 SDK:
 * https://gamemonetize.com/sdk
 */
interface GameMonetizeSDK {
  showBanner?: () => void;
}

interface GameMonetizeEvent {
  name?: 'SDK_GAME_PAUSE' | 'SDK_GAME_START' | 'SDK_READY' | string;
}

interface GameMonetizeOptions {
  gameId: string;
  onEvent?: (event: GameMonetizeEvent) => void;
}

declare global {
  interface Window {
    SDK_OPTIONS?: GameMonetizeOptions;
    sdk?: GameMonetizeSDK;
    __GM_EVENT_BRIDGE__?: (event: GameMonetizeEvent) => void;
    __GM_EVENT_QUEUE__?: GameMonetizeEvent[];
    __GM_LOAD_ERROR__?: boolean;
  }
}

/**
 * Official GameMonetize HTML5 SDK adapter.
 * Uses only documented SDK_OPTIONS events (SDK_GAME_PAUSE, SDK_GAME_START, SDK_READY)
 * and sdk.showBanner() at natural game transitions.
 */
export class GameMonetizeAdapter implements PlatformAdapter {
  public readonly name = 'gamemonetize';
  private initialized = false;
  private ready = false;
  private adActive = false;
  private adResolver: ((result: AdResult) => void) | null = null;
  private adTimeout: number | null = null;
  private handlers: PlatformPauseHandlers | null = null;

  public get isAvailable(): boolean {
    return typeof window !== 'undefined' && Boolean(window.SDK_OPTIONS?.gameId);
  }

  public get isSdkReady(): boolean {
    return this.ready;
  }

  public init(handlers: PlatformPauseHandlers): void {
    if (this.initialized) return;
    this.initialized = true;
    this.handlers = handlers;

    const handleEvent = (event: GameMonetizeEvent) => {
      switch (event?.name) {
        case 'SDK_READY':
          this.ready = true;
          break;
        case 'SDK_GAME_PAUSE':
          // An ad is now actively playing: cancel the no-fill fallback timer
          // so the scene transition waits until SDK_GAME_START fires.
          this.adActive = true;
          this.clearAdTimeout();
          this.handlers?.onPause();
          break;
        case 'SDK_GAME_START':
          this.adActive = false;
          this.handlers?.onResume();
          this.resolvePendingAd(true);
          break;
      }
    };

    window.__GM_EVENT_BRIDGE__ = handleEvent;

    // Replay any early events fired before Phaser finished mounting
    if (Array.isArray(window.__GM_EVENT_QUEUE__) && window.__GM_EVENT_QUEUE__.length > 0) {
      const queued = window.__GM_EVENT_QUEUE__.splice(0);
      for (const evt of queued) {
        handleEvent(evt);
      }
    }
  }

  private clearAdTimeout(): void {
    if (this.adTimeout !== null) {
      window.clearTimeout(this.adTimeout);
      this.adTimeout = null;
    }
  }

  private resolvePendingAd(success: boolean): void {
    this.clearAdTimeout();
    if (this.adResolver) {
      const done = this.adResolver;
      this.adResolver = null;
      done({ success });
    }
  }

  public reportLoading(_percent: number): void {}
  public async reportLoaded(): Promise<void> {}
  public reportGameStart(): void {}
  public reportScore(_score: number): void {}
  public reportLevel(_level: number): void {}
  public reportHappyMoment(_type: string): void {}

  public async showInterstitial(): Promise<AdResult> {
    if (
      typeof window === 'undefined' ||
      window.__GM_LOAD_ERROR__ ||
      typeof window.sdk?.showBanner !== 'function'
    ) {
      return { success: false };
    }

    if (this.adResolver || this.adActive) {
      return { success: false };
    }

    return new Promise<AdResult>((resolve) => {
      this.adResolver = resolve;
      // Only resolves early if SDK_GAME_PAUSE never arrives (e.g. blocked / no-fill / frequency cap).
      // Once SDK_GAME_PAUSE fires, clearAdTimeout() cancels this so the full ad finishes cleanly.
      this.adTimeout = window.setTimeout(() => {
        if (!this.adActive) {
          this.resolvePendingAd(false);
        }
      }, 2500);

      try {
        window.sdk!.showBanner!();
      } catch {
        this.resolvePendingAd(false);
      }
    });
  }

  public async showRewarded(): Promise<AdResult> {
    return { success: false };
  }

  public destroy(): void {
    this.resolvePendingAd(false);
    this.adActive = false;
    this.handlers = null;
    if (typeof window !== 'undefined') {
      delete window.__GM_EVENT_BRIDGE__;
    }
    this.initialized = false;
  }
}
