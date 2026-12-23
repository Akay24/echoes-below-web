import type { AdResult, PlatformAdapter, PlatformPauseHandlers } from './PlatformAdapter';

/**
 * Minimal type declarations matching official GamePix SDK v3 documentation:
 * https://partners.gamepix.com/sdk/doc
 */
interface GamePixSDKv3 {
  lifecycle?: {
    loading?: (percentage: number) => void;
    loaded?: () => Promise<void> | void;
    gameStart?: () => void;
  };
  events?: {
    on?: (event: 'pause' | 'resume', callback: () => void) => (() => void) | void;
  };
  ads?: {
    interstitial?: () => Promise<{ success?: boolean }>;
    reward?: () => Promise<{ success?: boolean }>;
  };
  updateScore?: (score: number) => void;
  updateLevel?: (level: number) => void;
  happyMoment?: (type?: string) => void;
}

declare global {
  interface Window {
    GamePix?: GamePixSDKv3;
    GamePixConfig?: {
      lifecycle?: 'manual' | 'auto';
    };
  }
}

/**
 * Official GamePix SDK v3 adapter.
 * Gracefully degrades to safe no-ops when the SDK script is absent or blocked
 * (e.g., offline or local development).
 */
export class GamePixAdapter implements PlatformAdapter {
  public readonly name = 'gamepix';
  private unsubscribers: Array<() => void> = [];
  private loaded = false;
  private initialized = false;
  private adInFlight = false;

  private get sdk(): GamePixSDKv3 | undefined {
    return typeof window !== 'undefined' ? window.GamePix : undefined;
  }

  public get isAvailable(): boolean {
    return Boolean(this.sdk);
  }

  public init(handlers: PlatformPauseHandlers): void {
    if (this.initialized) return;
    this.initialized = true;

    const events = this.sdk?.events;
    if (typeof events?.on === 'function') {
      try {
        const unsubPause = events.on('pause', () => {
          handlers.onPause();
        });
        if (typeof unsubPause === 'function') this.unsubscribers.push(unsubPause);

        const unsubResume = events.on('resume', () => {
          handlers.onResume();
        });
        if (typeof unsubResume === 'function') this.unsubscribers.push(unsubResume);
      } catch {
        // Ignore SDK event wiring errors cleanly
      }
    }
  }

  public reportLoading(percent: number): void {
    const fn = this.sdk?.lifecycle?.loading;
    if (typeof fn !== 'function') return;
    try {
      const clamped = Math.max(0, Math.min(100, Math.round(percent)));
      fn(clamped);
    } catch {
      // Safe no-op
    }
  }

  public async reportLoaded(): Promise<void> {
    if (this.loaded) return;
    this.loaded = true;
    const fn = this.sdk?.lifecycle?.loaded;
    if (typeof fn !== 'function') return;
    try {
      await fn();
    } catch {
      // Safe no-op
    }
  }

  public reportGameStart(): void {
    if (!this.loaded) return;
    const fn = this.sdk?.lifecycle?.gameStart;
    if (typeof fn !== 'function') return;
    try {
      fn();
    } catch {
      // Safe no-op
    }
  }

  public reportScore(score: number): void {
    if (!Number.isFinite(score)) return;
    const fn = this.sdk?.updateScore;
    if (typeof fn !== 'function') return;
    try {
      fn(Math.max(0, Math.floor(score)));
    } catch {
      // Safe no-op
    }
  }

  public reportLevel(level: number): void {
    if (!Number.isFinite(level)) return;
    const fn = this.sdk?.updateLevel;
    if (typeof fn !== 'function') return;
    try {
      fn(Math.max(1, Math.floor(level)));
    } catch {
      // Safe no-op
    }
  }

  public reportHappyMoment(type: string): void {
    if (!this.loaded) return;
    const fn = this.sdk?.happyMoment;
    if (typeof fn !== 'function') return;
    try {
      fn(type);
    } catch {
      // Safe no-op
    }
  }

  public async showInterstitial(): Promise<AdResult> {
    if (!this.loaded || this.adInFlight) return { success: false };
    const fn = this.sdk?.ads?.interstitial;
    if (typeof fn !== 'function') return { success: false };

    this.adInFlight = true;
    try {
      const result = await fn();
      return { success: Boolean(result?.success) };
    } catch {
      return { success: false };
    } finally {
      this.adInFlight = false;
    }
  }

  public async showRewarded(): Promise<AdResult> {
    if (!this.loaded || this.adInFlight) return { success: false };
    const fn = this.sdk?.ads?.reward;
    if (typeof fn !== 'function') return { success: false };

    this.adInFlight = true;
    try {
      const result = await fn();
      return { success: Boolean(result?.success) };
    } catch {
      return { success: false };
    } finally {
      this.adInFlight = false;
    }
  }

  public destroy(): void {
    for (const unsub of this.unsubscribers) {
      try {
        unsub();
      } catch {
        // Ignore teardown errors
      }
    }
    this.unsubscribers = [];
    this.initialized = false;
  }
}
