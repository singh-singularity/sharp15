'use client';

import { ALL_GAMES, getGame, type GameEvent, type GameModule } from '@sharp15/core';
import { PlayStep } from './PlayStep';

function SoloRunner({
  gameId,
  level,
  emit,
}: {
  gameId: string;
  level: number;
  emit: (event: GameEvent) => void;
}) {
  const game = getGame(gameId);
  return (
    <PlayStep
      game={game}
      startLevels={level}
      seed={`${gameId}-${level}-${Date.now()}`}
      onAttempt={(result) => {
        emit({
          type: 'result',
          t: Date.now(),
          level: result.level,
          extra: {
            accuracy: result.accuracy,
            reactionMs: result.reactionMs,
            durationS: result.durationS,
          },
        });
      }}
    />
  );
}

/** Every core game bound to the shared web renderer. */
export const webGames: GameModule[] = ALL_GAMES.map((game) => ({
  ...game,
  render: (level, emit) => (
    <SoloRunner key={`${game.id}-${level}`} gameId={game.id} level={level} emit={emit} />
  ),
}));

export const WEB_GAME_BY_ID: ReadonlyMap<string, GameModule> = new Map(
  webGames.map((game) => [game.id, game]),
);

export function webGameFor(id: string): GameModule {
  const game = WEB_GAME_BY_ID.get(id);
  if (!game) throw new Error(`Unknown game: ${id}`);
  return game;
}
