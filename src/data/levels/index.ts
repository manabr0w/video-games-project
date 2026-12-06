// Campaign levels 1–15 (GDD §10.1, worlds 1–3 after the scope cut, D-31).
// Every file is validated by parseLevel when this module loads.
import { parseLevel } from '../../core/LevelLoader';
import type { LevelData } from '../../core/types';
import level01 from './level01.json';
import level02 from './level02.json';
import level03 from './level03.json';
import level04 from './level04.json';
import level05 from './level05.json';
import level06 from './level06.json';
import level07 from './level07.json';
import level08 from './level08.json';
import level09 from './level09.json';
import level10 from './level10.json';
import level11 from './level11.json';
import level12 from './level12.json';
import level13 from './level13.json';
import level14 from './level14.json';
import level15 from './level15.json';

const RAW: ReadonlyArray<unknown> = [
  level01,
  level02,
  level03,
  level04,
  level05,
  level06,
  level07,
  level08,
  level09,
  level10,
  level11,
  level12,
  level13,
  level14,
  level15,
];

/** All campaign levels in order (index 0 = level 1). */
export const LEVELS: ReadonlyArray<LevelData> = RAW.map((raw) => parseLevel(raw));

/** The level with the given id. Throws for an id outside 1…LEVELS.length. */
export function getLevel(id: number): LevelData {
  const level = LEVELS[id - 1];
  if (!Number.isInteger(id) || !level) throw new RangeError(`Unknown level id: ${id}`);
  return level;
}
