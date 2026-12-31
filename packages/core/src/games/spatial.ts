import { scoreTrials, presetFor } from '../scoring';
import { loc } from '../types';
import type { GameDefinition, Localized, Rng } from '../types';
import { option } from './util';

export interface GridRound {
  kind: 'grid';
  source: string;
  options: string[];
  correctIndex: number;
  prompt: Localized;
}

function mirrorH(grid: string): string {
  const out = Array.from({ length: 9 }, () => '0');
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      if (grid[r * 3 + c] === '1') out[r * 3 + (2 - c)] = '1';
    }
  }
  return out.join('');
}

function mirrorV(grid: string): string {
  const out = Array.from({ length: 9 }, () => '0');
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      if (grid[r * 3 + c] === '1') out[(2 - r) * 3 + c] = '1';
    }
  }
  return out.join('');
}

function transpose(grid: string): string {
  const out = Array.from({ length: 9 }, () => '0');
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      if (grid[r * 3 + c] === '1') out[c * 3 + r] = '1';
    }
  }
  return out.join('');
}

function rot90(grid: string): string {
  return mirrorH(transpose(grid));
}

/** Build a mirror-image round. The correct answer is the left–right flip of the source. */
export function buildGridRound(level: number, rng: Rng): GridRound {
  const count = Math.min(5, 2 + Math.floor(level / 5));
  for (let attempt = 0; attempt < 60; attempt++) {
    const cells = rng.sample([0, 1, 2, 3, 4, 5, 6, 7, 8], count);
    const source = Array.from({ length: 9 }, (_, i) => (cells.includes(i) ? '1' : '0')).join('');
    const correct = mirrorH(source);
    if (correct === source) continue;
    const candidates = [correct, source, mirrorV(source), mirrorH(mirrorV(source)), transpose(source), rot90(source)];
    const unique: string[] = [];
    for (const c of candidates) {
      if (!unique.includes(c)) unique.push(c);
    }
    if (unique.length < 4) continue;
    const picked = rng.shuffle(unique.slice(0, 4));
    return {
      kind: 'grid',
      source,
      options: picked,
      correctIndex: picked.indexOf(correct),
      prompt: loc(
        'Which picture is the left-right flip of this picture?',
        'इस तस्वीर का बाएँ-दाएँ पलटा कौन-सा है?',
      ),
    };
  }
  // Deterministic fallback (never symmetric, four distinct variants).
  const source = '110000100';
  const correct = mirrorH(source);
  const options = [correct, source, mirrorV(source), transpose(source)];
  return {
    kind: 'grid',
    source,
    options,
    correctIndex: 0,
    prompt: loc('Which picture is the left-right flip of this picture?', 'इस तस्वीर का बाएँ-दाएँ पलटा कौन-सा है?'),
  };
}

export const mirrorImage: GameDefinition<GridRound> = {
  id: 'mirror-image',
  domain: 'spatial',
  inputs: ['touch'],
  levels: [1, 20],
  rounds: 6,
  title: loc('Mirror Image', 'दर्पण जैसी तस्वीर'),
  instructions: loc(
    'Look at the picture on the left. Choose the picture that is its left-right mirror image.',
    'बाईं तस्वीर देखिए। जो तस्वीर उसका बाएँ-दाएँ पलटा है, उसे चुनिए।',
  ),
  createRound(level, rng) {
    return buildGridRound(level, rng);
  },
  score: (events, meta) => scoreTrials(events, meta.level, { preset: presetFor(meta.level) }),
};

export interface MapLandmark {
  emoji: string;
  label: Localized;
  row: number;
  col: number;
}

export interface RouteRound {
  kind: 'route';
  map: MapLandmark[];
  path: number[];
  askPosition: number;
  options: Array<{ emoji: string; label: Localized }>;
  correctIndex: number;
  showMs: number;
  prompt: Localized;
  lookPrompt: Localized;
}

const ORDINAL_HI = ['पहला', 'दूसरा', 'तीसरा', 'चौथा', 'पाँचवाँ', 'छठा'];

const LANDMARKS: Array<{ emoji: string; label: Localized }> = [
  { emoji: '🏠', label: loc('Home', 'घर') },
  { emoji: '🏥', label: loc('Clinic', 'दवाखाना') },
  { emoji: '🏪', label: loc('Shop', 'दुकान') },
  { emoji: '🌳', label: loc('Park', 'बाग़') },
  { emoji: '🏫', label: loc('School', 'स्कूल') },
  { emoji: '🛕', label: loc('Temple', 'मंदिर') },
];

export const routeRecall: GameDefinition<RouteRound> = {
  id: 'route-recall',
  domain: 'spatial',
  inputs: ['touch'],
  levels: [1, 20],
  rounds: 4,
  title: loc('Route Recall', 'रास्ता याद कीजिए'),
  instructions: loc(
    'A small map shows a path with numbered stops. Watch the path. Then say which stop came at the asked number.',
    'छोटे नक़्शे पर नंबर वाले पड़ावों का रास्ता दिखता है। रास्ता देखिए। फिर बताइए कि उस नंबर पर कौन-सा पड़ाव था।',
  ),
  createRound(level, rng) {
    const cells = rng
      .sample([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24], 6)
      .sort((a, b) => a - b);
    const defs = rng.shuffle(LANDMARKS);
    const map: MapLandmark[] = defs.map((d, i) => ({
      ...d,
      row: Math.floor((cells[i] as number) / 5),
      col: (cells[i] as number) % 5,
    }));
    const length = Math.min(6, 3 + Math.floor((level - 1) / 5));
    const path = rng.sample([0, 1, 2, 3, 4, 5], length);
    const askPosition = rng.int(0, length - 1);
    const correctIdx = path[askPosition] as number;
    const others = rng.sample(
      [0, 1, 2, 3, 4, 5].filter((i) => i !== correctIdx),
      3,
    );
    const shuffled = rng.shuffle([correctIdx, ...others]);
    const options = shuffled.map((i) => ({ emoji: map[i]!.emoji, label: map[i]!.label }));
    return {
      kind: 'route',
      map,
      path,
      askPosition,
      options,
      correctIndex: shuffled.indexOf(correctIdx),
      showMs: Math.max(1800, 5200 - level * 160),
      prompt: loc(
        `Which stop was number ${askPosition + 1}?`,
        `${ORDINAL_HI[askPosition] ?? String(askPosition + 1)} पड़ाव कौन-सा था?`,
      ),
      lookPrompt: loc('Watch the path from 1 to the end.', 'पहले पड़ाव से आख़िरी तक रास्ता देखिए।'),
    };
  },
  asChoice(round) {
    return {
      kind: 'choice',
      prompt: round.prompt,
      options: round.options.map((o) => option(o.label, o.emoji)),
      correctIndex: round.correctIndex,
    };
  },
  score: (events, meta) => scoreTrials(events, meta.level, { preset: presetFor(meta.level) }),
};

export function gridToCells(grid: string): boolean[] {
  return grid.split('').map((ch) => ch === '1');
}
