import { describe, expect, it } from 'vitest';
import { createIdleTimer } from '../src/game/idle';
import {
  BACKSPACE_LABEL,
  backspaceInitials,
  createInitialsPickerState,
  INITIALS_GRID_LABELS,
  initialsText,
  isInitialsComplete,
  pickInitialsLetter,
  selectInitialsSlot,
} from '../src/game/initials';
import { BLOCKED_INITIALS, isBlockedInitials } from '../src/game/profanity';

describe('initials picker state machine', () => {
  it('starts empty with the grid open on slot zero', () => {
    const state = createInitialsPickerState();
    expect(state.letters).toEqual([null, null, null]);
    expect(state.activeSlot).toBe(0);
    expect(state.gridOpen).toBe(true);
    expect(initialsText(state)).toBe('');
    expect(isInitialsComplete(state)).toBe(false);
    expect(INITIALS_GRID_LABELS).toHaveLength(27);
    expect(INITIALS_GRID_LABELS[26]).toBe(BACKSPACE_LABEL);
  });

  it('picks letters, auto-advances, and closes the grid when complete', () => {
    let state = createInitialsPickerState();
    state = pickInitialsLetter(state, 's');
    expect(state.letters).toEqual(['S', null, null]);
    expect(state.activeSlot).toBe(1);
    expect(state.gridOpen).toBe(true);
    state = pickInitialsLetter(state, 'k');
    expect(state.letters).toEqual(['S', 'K', null]);
    expect(state.activeSlot).toBe(2);
    state = pickInitialsLetter(state, 'y');
    expect(state.letters).toEqual(['S', 'K', 'Y']);
    expect(state.activeSlot).toBe(2);
    expect(state.gridOpen).toBe(false);
    expect(initialsText(state)).toBe('SKY');
    expect(isInitialsComplete(state)).toBe(true);
  });

  it('ignores invalid letters and out-of-range slots', () => {
    const state = createInitialsPickerState();
    expect(pickInitialsLetter(state, '')).toBe(state);
    expect(pickInitialsLetter(state, 'ab')).toBe(state);
    expect(pickInitialsLetter(state, '!')).toBe(state);
    expect(selectInitialsSlot(state, -1)).toBe(state);
    expect(selectInitialsSlot(state, 3)).toBe(state);
  });

  it('selects a slot to edit and replaces its letter', () => {
    let state = createInitialsPickerState();
    state = pickInitialsLetter(state, 'A');
    state = pickInitialsLetter(state, 'B');
    state = pickInitialsLetter(state, 'C');
    expect(state.gridOpen).toBe(false);
    state = selectInitialsSlot(state, 1);
    expect(state.activeSlot).toBe(1);
    expect(state.gridOpen).toBe(true);
    state = pickInitialsLetter(state, 'Z');
    expect(initialsText(state)).toBe('AZC');
    expect(state.gridOpen).toBe(false);
  });

  it('backspaces the active letter, then steps back and clears previous letters', () => {
    let state = createInitialsPickerState();
    state = pickInitialsLetter(state, 'A');
    state = pickInitialsLetter(state, 'B');
    state = pickInitialsLetter(state, 'C');
    state = backspaceInitials(state);
    expect(state.letters).toEqual(['A', 'B', null]);
    expect(state.activeSlot).toBe(2);
    expect(state.gridOpen).toBe(true);
    state = backspaceInitials(state);
    expect(state.letters).toEqual(['A', null, null]);
    expect(state.activeSlot).toBe(1);
    state = backspaceInitials(state);
    expect(state.letters).toEqual([null, null, null]);
    expect(state.activeSlot).toBe(0);
    const unchanged = backspaceInitials(state);
    expect(unchanged.letters).toEqual([null, null, null]);
    expect(unchanged.activeSlot).toBe(0);
  });
});

describe('profanity blocklist', () => {
  it('blocks every listed combo regardless of case or padding', () => {
    for (const entry of BLOCKED_INITIALS) {
      expect(isBlockedInitials(entry)).toBe(true);
      expect(isBlockedInitials(entry.toLowerCase())).toBe(true);
      expect(isBlockedInitials(` ${entry} `)).toBe(true);
    }
  });

  it('allows ordinary initials', () => {
    expect(isBlockedInitials('SKY')).toBe(false);
    expect(isBlockedInitials('GGG')).toBe(false);
    expect(isBlockedInitials('ACE')).toBe(false);
    expect(isBlockedInitials('')).toBe(false);
  });
});

describe('idle timer', () => {
  it('accumulates time and expires at the limit', () => {
    const timer = createIdleTimer();
    expect(timer.elapsed()).toBe(0);
    timer.update(5);
    expect(timer.elapsed()).toBe(5);
    expect(timer.expired(15)).toBe(false);
    timer.update(10);
    expect(timer.expired(15)).toBe(true);
  });

  it('resets on pointer input and ignores invalid deltas', () => {
    const timer = createIdleTimer();
    timer.update(14);
    timer.reset();
    expect(timer.elapsed()).toBe(0);
    timer.update(14);
    expect(timer.expired(15)).toBe(false);
    timer.update(-10);
    timer.update(Number.NaN);
    expect(timer.elapsed()).toBe(14);
    expect(timer.expired(0)).toBe(false);
  });
});
