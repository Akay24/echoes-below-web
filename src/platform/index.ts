import { GameMonetizeAdapter } from './GameMonetizeAdapter';
import { GamePixAdapter } from './GamePixAdapter';
import { NoOpAdapter } from './NoOpAdapter';
import { PlaygamaAdapter } from './PlaygamaAdapter';
import { PokiAdapter } from './PokiAdapter';
import { Y8Adapter } from './Y8Adapter';
import type { PlatformAdapter } from './PlatformAdapter';

function createPlatformAdapter(): PlatformAdapter {
  const playgama = new PlaygamaAdapter();
  if (playgama.isAvailable) {
    return playgama;
  }
  const poki = new PokiAdapter();
  if (poki.isAvailable) {
    return poki;
  }
  const y8 = new Y8Adapter();
  if (y8.isAvailable) {
    return y8;
  }
  const gm = new GameMonetizeAdapter();
  if (gm.isAvailable) {
    return gm;
  }
  const gamePix = new GamePixAdapter();
  if (gamePix.isAvailable) {
    return gamePix;
  }
  return new NoOpAdapter();
}

export const platformAdapter: PlatformAdapter = createPlatformAdapter();
export type { AdResult, PlatformAdapter, PlatformPauseHandlers } from './PlatformAdapter';
