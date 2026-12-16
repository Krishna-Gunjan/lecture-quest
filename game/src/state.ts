// The lecture being played and the player's progress, shared by every scene.
import { gameFor, type GameKind } from './logic';
import type { GameSpec, Level } from './spec';
import { loadProgress, saveProgress, type Progress } from './progress';

export interface Session {
  spec: GameSpec;
  progress: Progress;
  video: string;
  debug: boolean;
  /** Levels the player switched to their other game, this visit. */
  swapped: Record<string, boolean>;
  /** Every level won this visit as 'levelId:game' (read by the ?debug=1 checks). */
  wins: string[];
  /** Where the games return to: the escape rooms, or the classic map. */
  home: 'room' | 'overworld';
  /** The room the player is in and where they stand, kept while they play a puzzle. */
  roomState?: { room: number; x: number; y: number };
  /** Rooms where Pip has already had its chance to speak this visit. */
  pipRooms: number[];
}

let current: Session | null = null;

export function startSession(spec: GameSpec, video: string, debug: boolean, home: Session['home'] = 'room'): Session {
  current = { spec, progress: loadProgress(spec.lecture.id), video, debug, swapped: {}, wins: [], home, pipRooms: [] };
  return current;
}

export function session(): Session {
  if (!current) throw new Error('no lecture loaded');
  return current;
}

export function save(): void {
  if (current) saveProgress(current.spec.lecture.id, current.progress);
}

export function concept(id: string) {
  return session().spec.concepts.find(c => c.id === id);
}

/** The game a level plays now: its default for its place on the map, or the other one if switched. */
export function gameOf(level: Level): GameKind {
  const s = session();
  return gameFor(level.data.mechanic, s.spec.levels.indexOf(level), s.swapped[level.id] ?? false);
}
