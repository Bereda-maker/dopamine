import type { GetawayMap } from './types.js';

/**
 * Hand-authored maps. Each has exactly one winning 3-move plan once barriers are
 * considered (verified by test/solver). Coordinates: x grows east, y grows south.
 */
export const MAPS: readonly GetawayMap[] = [
  {
    id: 'harbor-loop',
    name: 'Harbor Loop',
    nodes: [
      { id: 'S', x: 0, y: 4 }, { id: 'A', x: 0, y: 2 }, { id: 'B', x: 3, y: 4 },
      { id: 'C', x: 3, y: 2 }, { id: 'D', x: 3, y: 0 }, { id: 'E', x: 0, y: 0 },
      { id: 'F', x: 5, y: 2 },
    ],
    edges: [
      { a: 'S', b: 'A' }, { a: 'S', b: 'B' }, { a: 'A', b: 'C' }, { a: 'A', b: 'E' },
      { a: 'B', b: 'C' }, { a: 'C', b: 'D' }, { a: 'E', b: 'D' }, { a: 'C', b: 'F' },
    ],
    barriers: [
      { a: 'B', b: 'C', closesAtTurn: 2 },
      { a: 'A', b: 'C', closesAtTurn: 2 },
    ],
    start: 'S',
    dock: 'D',
  },
  {
    id: 'old-town-grid',
    name: 'Old Town Grid',
    nodes: [
      { id: 'S', x: 0, y: 3 }, { id: 'A', x: 2, y: 3 }, { id: 'B', x: 2, y: 0 },
      { id: 'C', x: 5, y: 0 }, { id: 'X', x: 5, y: 3 }, { id: 'Y', x: 0, y: 0 },
    ],
    edges: [
      { a: 'S', b: 'A' }, { a: 'A', b: 'B' }, { a: 'B', b: 'C' }, { a: 'S', b: 'Y' },
      { a: 'Y', b: 'B' }, { a: 'A', b: 'X' }, { a: 'X', b: 'C' },
    ],
    barriers: [
      { a: 'A', b: 'B', closesAtTurn: 2 },
      { a: 'X', b: 'C', closesAtTurn: 3 },
    ],
    start: 'S',
    dock: 'C',
  },
  {
    id: 'museum-square',
    name: 'Museum Square',
    nodes: [
      { id: 'S', x: 0, y: 2 }, { id: 'A', x: 2, y: 2 }, { id: 'B', x: 4, y: 2 },
      { id: 'C', x: 4, y: 0 }, { id: 'D', x: 2, y: 0 }, { id: 'E', x: 0, y: 0 },
    ],
    edges: [
      { a: 'S', b: 'A' }, { a: 'A', b: 'B' }, { a: 'B', b: 'C' }, { a: 'S', b: 'E' },
      { a: 'E', b: 'D' }, { a: 'D', b: 'C' }, { a: 'A', b: 'D' },
    ],
    barriers: [
      { a: 'A', b: 'B', closesAtTurn: 2 },
      { a: 'E', b: 'D', closesAtTurn: 2 },
    ],
    start: 'S',
    dock: 'C',
  },
];
