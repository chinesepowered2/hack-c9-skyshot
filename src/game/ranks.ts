export type RankTitle =
  | 'Haze'
  | 'Mist'
  | 'Cirrus'
  | 'Stratus'
  | 'Cumulus'
  | 'Nimbus'
  | 'Storm'
  | 'Tempest'
  | 'Cloud 9';

export const RANK_TITLES: readonly RankTitle[] = [
  'Haze',
  'Mist',
  'Cirrus',
  'Stratus',
  'Cumulus',
  'Nimbus',
  'Storm',
  'Tempest',
  'Cloud 9',
];

export interface RankThreshold {
  readonly title: RankTitle;
  readonly minScore: number;
}

/**
 * Booth score scale (total run score).
 *
 * With track scored on a coverage curve (up to 2500 for a near-perfect hold),
 * a first-timer who lands a few hits reaches Mist or Cirrus (400 to 1600).
 * A solid casual run (about 12 flick hits, a handful of reaction hits and
 * half track coverage) lands around 3500 to 4500, which is Cumulus to
 * Nimbus. A strong booth regular reaches Storm or Tempest around 5000 to
 * 9000. Cloud 9 needs 10000: fast flicks with long streaks, quick reactions
 * on nearly every trial and near-full track coverage.
 */
export const RANK_THRESHOLDS: readonly RankThreshold[] = [
  { title: 'Haze', minScore: 0 },
  { title: 'Mist', minScore: 400 },
  { title: 'Cirrus', minScore: 900 },
  { title: 'Stratus', minScore: 1600 },
  { title: 'Cumulus', minScore: 2500 },
  { title: 'Nimbus', minScore: 3600 },
  { title: 'Storm', minScore: 5000 },
  { title: 'Tempest', minScore: 7000 },
  { title: 'Cloud 9', minScore: 10000 },
];

export function rankIndexForScore(score: number): number {
  if (!Number.isFinite(score)) {
    return 0;
  }
  let index = 0;
  for (let i = 0; i < RANK_THRESHOLDS.length; i += 1) {
    const threshold = RANK_THRESHOLDS[i];
    if (threshold !== undefined && score >= threshold.minScore) {
      index = i;
    }
  }
  return index;
}

export function rankForScore(score: number): RankTitle {
  const threshold = RANK_THRESHOLDS[rankIndexForScore(score)];
  return threshold === undefined ? 'Haze' : threshold.title;
}

export function rankMinScore(index: number): number {
  const threshold = RANK_THRESHOLDS[index];
  return threshold === undefined ? 0 : threshold.minScore;
}

export function nextRankMinScore(score: number): number | null {
  const next = RANK_THRESHOLDS[rankIndexForScore(score) + 1];
  return next === undefined ? null : next.minScore;
}
