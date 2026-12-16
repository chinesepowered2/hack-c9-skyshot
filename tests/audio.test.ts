import { describe, expect, it } from 'vitest';
import {
  HIT_DURATION_MS,
  MASTER_GAIN,
  createAudioEngine,
  endChordTones,
  envelopeShapeFor,
  envelopeValueAt,
  hitTone,
  milestoneTones,
  missTone,
} from '../src/engine/audio';

describe('audio envelopes', () => {
  it('starts at zero, peaks at the attack time and decays to zero', () => {
    const shape = { attackMs: 4, decayMs: 96, peak: 0.5 };
    expect(envelopeValueAt(-5, shape)).toBe(0);
    expect(envelopeValueAt(0, shape)).toBe(0);
    expect(envelopeValueAt(2, shape)).toBeCloseTo(0.25, 6);
    expect(envelopeValueAt(4, shape)).toBeCloseTo(0.5, 6);
    expect(envelopeValueAt(100, shape)).toBe(0);
    expect(envelopeValueAt(150, shape)).toBe(0);
    let previous = envelopeValueAt(4, shape);
    for (let t = 8; t <= 100; t += 4) {
      const value = envelopeValueAt(t, shape);
      expect(value).toBeLessThanOrEqual(previous);
      expect(value).toBeGreaterThanOrEqual(0);
      previous = value;
    }
  });

  it('derives a click-free shape for a tone duration', () => {
    const shape = envelopeShapeFor(140, 0.3);
    expect(shape.attackMs).toBeGreaterThan(0);
    expect(shape.attackMs + shape.decayMs).toBeCloseTo(140, 6);
    expect(envelopeValueAt(0, shape)).toBe(0);
    expect(envelopeValueAt(140, shape)).toBe(0);
    expect(envelopeValueAt(shape.attackMs, shape)).toBeCloseTo(0.3, 6);
  });
});

describe('audio tone design', () => {
  it('keeps the master gain at the configured level', () => {
    expect(MASTER_GAIN).toBe(0.5);
  });

  it('rises hit pitch with streak and keeps hit and miss short', () => {
    expect(hitTone(4).frequencyStart).toBeGreaterThan(hitTone(1).frequencyStart);
    expect(hitTone(99).frequencyStart).toBe(hitTone(12).frequencyStart);
    expect(hitTone(3).durationMs).toBeLessThanOrEqual(HIT_DURATION_MS);
    expect(missTone().frequencyStart).toBeLessThan(hitTone(1).frequencyStart);
    expect(missTone().durationMs).toBeLessThan(200);
  });

  it('uses a short two-note chirp for milestones and a longer resolving chord at the end', () => {
    const chirp = milestoneTones();
    expect(chirp.length).toBe(2);
    const first = chirp[0];
    const second = chirp[1];
    if (first === undefined || second === undefined) {
      throw new Error('missing milestone tone');
    }
    expect(second.frequencyStart).toBeGreaterThan(first.frequencyStart);
    expect(second.delayMs + second.durationMs).toBeLessThanOrEqual(200);

    const chord = endChordTones();
    expect(chord.length).toBeGreaterThan(2);
    for (const tone of chord) {
      expect(tone.durationMs).toBeGreaterThan(200);
    }
  });

  it('guards browser audio APIs when no AudioContext exists', () => {
    const engine = createAudioEngine();
    expect(engine.isUnlocked()).toBe(false);
    expect(engine.isMuted()).toBe(false);
    expect(() => {
      engine.unlock();
    }).not.toThrow();
    expect(() => {
      engine.hit(2);
    }).not.toThrow();
    expect(() => {
      engine.miss();
    }).not.toThrow();
    expect(() => {
      engine.milestone();
    }).not.toThrow();
    expect(() => {
      engine.drillEnd();
    }).not.toThrow();
    engine.mute();
    expect(engine.isMuted()).toBe(true);
    engine.unmute();
    expect(engine.isMuted()).toBe(false);
    expect(() => {
      engine.stopAll();
    }).not.toThrow();
    expect(() => {
      engine.dispose();
    }).not.toThrow();
  });
});
