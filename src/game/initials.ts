export const INITIALS_LENGTH = 3;
export const INITIALS_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
export const BACKSPACE_LABEL = 'DEL';

export const INITIALS_GRID_LABELS: readonly string[] = [
  'A',
  'B',
  'C',
  'D',
  'E',
  'F',
  'G',
  'H',
  'I',
  'J',
  'K',
  'L',
  'M',
  'N',
  'O',
  'P',
  'Q',
  'R',
  'S',
  'T',
  'U',
  'V',
  'W',
  'X',
  'Y',
  'Z',
  BACKSPACE_LABEL,
];

export interface InitialsPickerState {
  readonly letters: readonly (string | null)[];
  readonly activeSlot: number;
  readonly gridOpen: boolean;
}

export function createInitialsPickerState(): InitialsPickerState {
  const letters: (string | null)[] = [];
  for (let i = 0; i < INITIALS_LENGTH; i += 1) {
    letters.push(null);
  }
  return { letters, activeSlot: 0, gridOpen: true };
}

export function selectInitialsSlot(state: InitialsPickerState, slot: number): InitialsPickerState {
  if (!Number.isInteger(slot) || slot < 0 || slot >= INITIALS_LENGTH) {
    return state;
  }
  return {
    letters: state.letters,
    activeSlot: slot,
    gridOpen: true,
  };
}

export function pickInitialsLetter(state: InitialsPickerState, letter: string): InitialsPickerState {
  const normalized = letter.trim().toUpperCase();
  if (normalized.length !== 1 || !INITIALS_ALPHABET.includes(normalized)) {
    return state;
  }
  const letters: (string | null)[] = [];
  for (const existing of state.letters) {
    letters.push(existing);
  }
  letters[state.activeSlot] = normalized;
  const nextSlot = Math.min(state.activeSlot + 1, INITIALS_LENGTH - 1);
  const complete = letters.every((value) => value !== null);
  return {
    letters,
    activeSlot: nextSlot,
    gridOpen: !complete,
  };
}

export function backspaceInitials(state: InitialsPickerState): InitialsPickerState {
  const letters: (string | null)[] = [];
  for (const existing of state.letters) {
    letters.push(existing);
  }
  if (letters[state.activeSlot] !== null) {
    letters[state.activeSlot] = null;
    return {
      letters,
      activeSlot: state.activeSlot,
      gridOpen: true,
    };
  }
  if (state.activeSlot > 0) {
    const previous = state.activeSlot - 1;
    letters[previous] = null;
    return {
      letters,
      activeSlot: previous,
      gridOpen: true,
    };
  }
  return {
    letters,
    activeSlot: 0,
    gridOpen: true,
  };
}

export function initialsText(state: InitialsPickerState): string {
  let text = '';
  for (const letter of state.letters) {
    if (letter !== null) {
      text += letter;
    }
  }
  return text;
}

export function isInitialsComplete(state: InitialsPickerState): boolean {
  for (const letter of state.letters) {
    if (letter === null) {
      return false;
    }
  }
  return true;
}
