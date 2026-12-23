import type { AdResult, PlatformAdapter, PlatformPauseHandlers } from './PlatformAdapter';

/**
 * Minimal type declarations matching official Playgama Bridge SDK v2:
 * https://wiki.playgama.com/playgama/bridge-sdk.md
 */
interface PlaygamaBridgeV2 {
  initialize: () => Promise<void>;
  setGameLoadingProgress?: (progress: number) => void;
  platform: {
    id?: string;
    language?: string;
    isAudioEnabled?: boolean;
    sendMessage: (message: string) => Promise<void> | void;
    on?: (event: string, listener: (state: boolean) => void) => void;
    off?: (event: string, listener: (state: boolean) => void) => void;
  };
  game?: {
    on?: (event: string, listener: (state: string) => void) => void;
  };
  advertisement: {
    isInterstitialSupported?: boolean;
    isRewardedSupported?: boolean;
    showInterstitial?: (placement?: string) => Promise<void> | void;
    showRewarded?: (placement?: string) => Promise<void> | void;
    on?: (event: string, listener: (state: string) => void) => void;
  };
  storage?: {
    get?: (key: string | string[]) => Promise<unknown>;
    set?: (key: string | string[], value: unknown | unknown[]) => Promise<void>;
  };
  EVENT_NAME?: {
    AUDIO_STATE_CHANGED?: string;
    PAUSE_STATE_CHANGED?: string;
    INTERSTITIAL_STATE_CHANGED?: string;
    REWARDED_STATE_CHANGED?: string;
  };
}

declare global {
  interface Window {
    bridge?: PlaygamaBridgeV2;
    __PLAYGAMA_READY__?: boolean;
  }
}

/**
 * Official Playgama Bridge SDK v2 adapter.
 * Uses only documented Bridge v2 methods:
 * - bridge.initialize()
 * - bridge.platform.sendMessage('game_ready')
 * - AUDIO_STATE_CHANGED / PAUSE_STATE_CHANGED
 * - bridge.advertisement.showInterstitial()
 * - bridge.storage (get/set)
 */
export class PlaygamaAdapter implements PlatformAdapter {
  public readonly name = 'playgama';
  private initialized = false;
  private readySent = false;
  private audioListener: ((enabled: boolean) => void) | null = null;
  private pauseListener: ((paused: boolean) => void) | null = null;

  private get sdk(): PlaygamaBridgeV2 | undefined {
    return typeof window !== 'undefined' ? window.bridge : undefined;
  }

  public get isAvailable(): boolean {
    return Boolean(this.sdk && typeof this.sdk.initialize === 'function');
  }

  public init(handlers: PlatformPauseHandlers): void {
    if (this.initialized || !this.sdk) return;
    this.initialized = true;

    const attachListeners = () => {
      const platform = this.sdk?.platform;
      if (!platform) return;

      const audioEvent = this.sdk?.EVENT_NAME?.AUDIO_STATE_CHANGED ?? 'audio_state_changed';
      const pauseEvent = this.sdk?.EVENT_NAME?.PAUSE_STATE_CHANGED ?? 'pause_state_changed';

      // Apply initial audio enabled state from platform
      if (platform.isAudioEnabled === false) {
        handlers.onPause();
      }

      this.audioListener = (isAudioEnabled: boolean) => {
        if (!isAudioEnabled) {
          handlers.onPause();
        } else {
          handlers.onResume();
        }
      };

      this.pauseListener = (isPaused: boolean) => {
        if (isPaused) {
          handlers.onPause();
        } else {
          handlers.onResume();
        }
      };

      platform.on?.(audioEvent, this.audioListener);
      platform.on?.(pauseEvent, this.pauseListener);
    };

    if (window.__PLAYGAMA_READY__ && this.sdk.platform) {
      attachListeners();
    } else if (typeof this.sdk.initialize === 'function') {
      void this.sdk
        .initialize()
        .then(() => {
          window.__PLAYGAMA_READY__ = true;
          attachListeners();
        })
        .catch(() => {});
    }
  }

  public reportLoading(percent: number): void {
    try {
      const clamped = Math.max(0, Math.min(100, Math.round(percent)));
      this.sdk?.setGameLoadingProgress?.(clamped);
    } catch {
      // Safe no-op
    }
  }

  public async reportLoaded(): Promise<void> {
    if (this.readySent || !this.sdk) return;
    this.readySent = true;
    try {
      if (!window.__PLAYGAMA_READY__ && typeof this.sdk.initialize === 'function') {
        await this.sdk.initialize();
        window.__PLAYGAMA_READY__ = true;
      }
      await this.sdk.platform?.sendMessage?.('game_ready');
    } catch {
      // Safe no-op
    }
  }

  public reportGameStart(): void {}
  public reportScore(_score: number): void {}
  public reportLevel(_level: number): void {}
  public reportHappyMoment(_type: string): void {}

  public async showInterstitial(): Promise<AdResult> {
    if (!this.sdk?.advertisement?.showInterstitial) {
      return { success: false };
    }
    if (this.sdk.advertisement.isInterstitialSupported === false) {
      return { success: false };
    }
    try {
      await this.sdk.advertisement.showInterstitial('game_over');
      return { success: true };
    } catch {
      return { success: false };
    }
  }

  public async showRewarded(): Promise<AdResult> {
    return { success: false };
  }

  public async getStorageValue(key: string): Promise<string | null> {
    if (!this.sdk?.storage?.get) return null;
    try {
      const val = await this.sdk.storage.get(key);
      return typeof val === 'string' ? val : val != null ? JSON.stringify(val) : null;
    } catch {
      return null;
    }
  }

  public async setStorageValue(key: string, value: string): Promise<void> {
    if (!this.sdk?.storage?.set) return;
    try {
      await this.sdk.storage.set(key, value);
    } catch {
      // Safe no-op
    }
  }

  public destroy(): void {
    if (this.sdk?.platform) {
      const audioEvent = this.sdk.EVENT_NAME?.AUDIO_STATE_CHANGED ?? 'audio_state_changed';
      const pauseEvent = this.sdk.EVENT_NAME?.PAUSE_STATE_CHANGED ?? 'pause_state_changed';
      if (this.audioListener) this.sdk.platform.off?.(audioEvent, this.audioListener);
      if (this.pauseListener) this.sdk.platform.off?.(pauseEvent, this.pauseListener);
    }
    this.audioListener = null;
    this.pauseListener = null;
    this.initialized = false;
  }
}
