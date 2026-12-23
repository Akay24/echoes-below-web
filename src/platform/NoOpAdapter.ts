import type { AdResult, PlatformAdapter, PlatformPauseHandlers } from './PlatformAdapter';

/**
 * Default local/standalone adapter used when no portal SDK is active.
 */
export class NoOpAdapter implements PlatformAdapter {
  public readonly name = 'standalone';
  public readonly isAvailable = false;

  public init(_handlers: PlatformPauseHandlers): void {}
  public reportLoading(_percent: number): void {}
  public async reportLoaded(): Promise<void> {}
  public reportGameStart(): void {}
  public reportScore(_score: number): void {}
  public reportLevel(_level: number): void {}
  public reportHappyMoment(_type: string): void {}
  public async showInterstitial(): Promise<AdResult> {
    return { success: false };
  }
  public async showRewarded(): Promise<AdResult> {
    return { success: false };
  }
  public destroy(): void {}
}
