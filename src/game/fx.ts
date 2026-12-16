import { isReducedMotion } from '../engine/motion';
import type { Rng } from '../engine/rng';

const TAU = Math.PI * 2;
const PARTICLE_POOL_SIZE = 192;
const RING_POOL_SIZE = 32;
const MARKER_POOL_SIZE = 8;
const RING_LIFETIME_S = 0.2;
const MILESTONE_RING_LIFETIME_S = 0.34;
const MARKER_LIFETIME_S = 0.35;
const PARTICLE_LIFETIME_MIN_S = 0.15;
const PARTICLE_LIFETIME_MAX_S = 0.25;
const SHAKE_DECAY = 11;
const SHAKE_MAX_PX = 6;
const NORMAL_SPARK_COLORS: readonly string[] = ['#ffffff', '#bae6fd', '#7dd3fc', '#38bdf8'];
const MILESTONE_SPARK_COLORS: readonly string[] = ['#ffffff', '#fef3c7', '#fde68a', '#7dd3fc'];

interface SparkParticle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
}

interface BurstRing {
  active: boolean;
  x: number;
  y: number;
  startRadius: number;
  endRadius: number;
  life: number;
  maxLife: number;
  lineWidth: number;
  color: string;
}

interface MissMarker {
  active: boolean;
  x: number;
  y: number;
  life: number;
  maxLife: number;
  size: number;
}

export interface FxSystem {
  update(dtSeconds: number): void;
  render(context: CanvasRenderingContext2D): void;
  burst(x: number, y: number, radiusPx: number, rng: Rng, milestone: boolean): void;
  missMarker(x: number, y: number, sizePx: number): void;
  addShake(amountPx: number): void;
  shakeX(): number;
  shakeY(): number;
  shakeMagnitude(): number;
  activeParticles(): number;
  clear(): void;
}

function createParticle(): SparkParticle {
  return {
    active: false,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    life: 0,
    maxLife: 1,
    size: 1,
    color: '#ffffff',
  };
}

function createRing(): BurstRing {
  return {
    active: false,
    x: 0,
    y: 0,
    startRadius: 0,
    endRadius: 1,
    life: 0,
    maxLife: 1,
    lineWidth: 1,
    color: '#ffffff',
  };
}

function createMarker(): MissMarker {
  return {
    active: false,
    x: 0,
    y: 0,
    life: 0,
    maxLife: 1,
    size: 10,
  };
}

export function createFx(): FxSystem {
  const particles: SparkParticle[] = [];
  for (let i = 0; i < PARTICLE_POOL_SIZE; i += 1) {
    particles.push(createParticle());
  }
  const rings: BurstRing[] = [];
  for (let i = 0; i < RING_POOL_SIZE; i += 1) {
    rings.push(createRing());
  }
  const markers: MissMarker[] = [];
  for (let i = 0; i < MARKER_POOL_SIZE; i += 1) {
    markers.push(createMarker());
  }
  let particleCursor = 0;
  let ringCursor = 0;
  let markerCursor = 0;
  let shakeAmount = 0;
  let shakeTime = 0;

  const nextParticle = (): SparkParticle => {
    const particle = particles[particleCursor];
    particleCursor = (particleCursor + 1) % PARTICLE_POOL_SIZE;
    if (particle === undefined) {
      return createParticle();
    }
    return particle;
  };

  const nextRing = (): BurstRing => {
    const ring = rings[ringCursor];
    ringCursor = (ringCursor + 1) % RING_POOL_SIZE;
    if (ring === undefined) {
      return createRing();
    }
    return ring;
  };

  const nextMarker = (): MissMarker => {
    const marker = markers[markerCursor];
    markerCursor = (markerCursor + 1) % MARKER_POOL_SIZE;
    if (marker === undefined) {
      return createMarker();
    }
    return marker;
  };

  return {
    update(dtSeconds) {
      const drag = Math.exp(-dtSeconds * 2.4);
      for (const particle of particles) {
        if (!particle.active) {
          continue;
        }
        particle.life -= dtSeconds;
        if (particle.life <= 0) {
          particle.active = false;
          continue;
        }
        particle.x += particle.vx * dtSeconds;
        particle.y += particle.vy * dtSeconds;
        particle.vx *= drag;
        particle.vy *= drag;
      }
      for (const ring of rings) {
        if (!ring.active) {
          continue;
        }
        ring.life -= dtSeconds;
        if (ring.life <= 0) {
          ring.active = false;
        }
      }
      for (const marker of markers) {
        if (!marker.active) {
          continue;
        }
        marker.life -= dtSeconds;
        if (marker.life <= 0) {
          marker.active = false;
        }
      }
      if (shakeAmount > 0) {
        shakeTime += dtSeconds;
        shakeAmount *= Math.exp(-dtSeconds * SHAKE_DECAY);
        if (shakeAmount < 0.05) {
          shakeAmount = 0;
        }
      }
    },

    render(context) {
      context.save();
      context.globalCompositeOperation = 'lighter';
      for (const ring of rings) {
        if (!ring.active) {
          continue;
        }
        const progress = 1 - ring.life / ring.maxLife;
        const eased = 1 - (1 - progress) * (1 - progress);
        const radius = ring.startRadius + (ring.endRadius - ring.startRadius) * eased;
        context.globalAlpha = 1 - progress;
        context.strokeStyle = ring.color;
        context.lineWidth = Math.max(1, ring.lineWidth * (1 - progress * 0.6));
        context.beginPath();
        context.arc(ring.x, ring.y, Math.max(0.5, radius), 0, TAU);
        context.stroke();
      }
      for (const particle of particles) {
        if (!particle.active) {
          continue;
        }
        const alpha = Math.max(0, particle.life / particle.maxLife);
        context.globalAlpha = alpha;
        context.fillStyle = particle.color;
        context.beginPath();
        context.arc(particle.x, particle.y, Math.max(0.5, particle.size * (0.4 + 0.6 * alpha)), 0, TAU);
        context.fill();
      }
      context.globalCompositeOperation = 'source-over';
      context.lineCap = 'round';
      for (const marker of markers) {
        if (!marker.active) {
          continue;
        }
        const progress = 1 - marker.life / marker.maxLife;
        const alpha = 1 - progress;
        const arm = marker.size * (0.8 + 0.4 * progress);
        context.globalAlpha = alpha;
        context.strokeStyle = '#fdba74';
        context.lineWidth = Math.max(2, marker.size * 0.28);
        context.beginPath();
        context.moveTo(marker.x - arm, marker.y - arm);
        context.lineTo(marker.x + arm, marker.y + arm);
        context.moveTo(marker.x + arm, marker.y - arm);
        context.lineTo(marker.x - arm, marker.y + arm);
        context.stroke();
        context.globalAlpha = alpha * 0.5;
        context.beginPath();
        context.arc(marker.x, marker.y, marker.size * (1.2 + progress * 1.1), 0, TAU);
        context.stroke();
      }
      context.restore();
    },

    burst(x, y, radiusPx, rng, milestone) {
      const ring = nextRing();
      ring.active = true;
      ring.x = x;
      ring.y = y;
      ring.startRadius = radiusPx * 0.65;
      ring.endRadius = radiusPx * (milestone ? 3.1 : 2.2);
      ring.maxLife = milestone ? MILESTONE_RING_LIFETIME_S : RING_LIFETIME_S;
      ring.life = ring.maxLife;
      ring.lineWidth = Math.max(2, radiusPx * (milestone ? 0.16 : 0.12));
      ring.color = milestone ? '#fef3c7' : '#bae6fd';

      if (milestone) {
        const inner = nextRing();
        inner.active = true;
        inner.x = x;
        inner.y = y;
        inner.startRadius = radiusPx * 0.45;
        inner.endRadius = radiusPx * 1.9;
        inner.maxLife = RING_LIFETIME_S * 1.2;
        inner.life = inner.maxLife;
        inner.lineWidth = Math.max(2, radiusPx * 0.1);
        inner.color = '#ffffff';
      }

      const count = milestone ? 12 + rng.int(0, 5) : 6 + rng.int(0, 5);
      const palette = milestone ? MILESTONE_SPARK_COLORS : NORMAL_SPARK_COLORS;
      for (let i = 0; i < count; i += 1) {
        const particle = nextParticle();
        const angle = (i / count) * TAU + rng.range(-0.35, 0.35);
        const speed = radiusPx * rng.range(3.5, 8.5);
        particle.active = true;
        particle.x = x;
        particle.y = y;
        particle.vx = Math.cos(angle) * speed;
        particle.vy = Math.sin(angle) * speed;
        particle.maxLife = rng.range(PARTICLE_LIFETIME_MIN_S, PARTICLE_LIFETIME_MAX_S);
        particle.life = particle.maxLife;
        particle.size = Math.max(1.5, radiusPx * rng.range(0.09, 0.18));
        particle.color = rng.pick(palette);
      }
    },

    missMarker(x, y, sizePx) {
      const marker = nextMarker();
      marker.active = true;
      marker.x = x;
      marker.y = y;
      marker.maxLife = MARKER_LIFETIME_S;
      marker.life = MARKER_LIFETIME_S;
      marker.size = Math.max(6, sizePx);
    },

    addShake(amountPx) {
      shakeAmount = Math.min(SHAKE_MAX_PX, Math.max(shakeAmount, amountPx));
    },

    shakeX() {
      if (shakeAmount <= 0 || isReducedMotion()) {
        return 0;
      }
      return Math.cos(shakeTime * 130) * shakeAmount;
    },

    shakeY() {
      if (shakeAmount <= 0 || isReducedMotion()) {
        return 0;
      }
      return Math.sin(shakeTime * 173) * shakeAmount;
    },

    shakeMagnitude() {
      return shakeAmount;
    },

    activeParticles() {
      let count = 0;
      for (const particle of particles) {
        if (particle.active) {
          count += 1;
        }
      }
      return count;
    },

    clear() {
      for (const particle of particles) {
        particle.active = false;
      }
      for (const ring of rings) {
        ring.active = false;
      }
      for (const marker of markers) {
        marker.active = false;
      }
      particleCursor = 0;
      ringCursor = 0;
      markerCursor = 0;
      shakeAmount = 0;
      shakeTime = 0;
    },
  };
}
