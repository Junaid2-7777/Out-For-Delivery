/** Every number a designer would touch. Nothing tunable is buried in logic. */
export const CFG = {
  sim: { hz: 120, maxFrame: 0.25 },

  scooter: {
    radius: 0.65,
    mass: 1,
    topSpeed: 18,
    nitroSpeed: 26,
    accel: 20,
    brake: 34,
    drag: 0.9,
    turn: 3.0,
    driftTurn: 4.3,
    grip: 9,
    driftGrip: 1.9,
    gripRecover: 0.25,
    slideBleed: 0.55, // forward speed lost per (sideways m/s) per second while sliding
    skidAt: 3,
    leanMax: 0.42,
    steerRamp: 0.08,
    steerFullAt: 6, // m/s at which steering reaches full authority
    wallBounce: 0.3,
    wallKeep: 0.86,
    dustGrip: 0.5,
    sandGrip: 0.42,
    sandDrag: 0.82,
    gravity: 24,
    hp: 3,
    heavyHit: 13.5, // closing speed that costs a segment
    invuln: 1.2,
  },

  camera: {
    fov: 34,
    pitch: 1.0, // radians below horizontal
    distance: 56,
    lookAhead: 0.62, // seconds of velocity
    smooth: 5.5,
    speedZoom: 7,
    threatPull: 0.14,
  },

  order: {
    pickupRadius: 5,
    dropRadius: 5,
    longArmRadius: 11,
    baseFare: 40,
    farePerMetre: 0.35,
    secondsPerMetre: 0.105,
    slack: 14,
    minTime: 22,
    nearAt: 90,
    cashStop: 1.2,
    cashSpeed: 1.2,
    maxFailures: 3,
  },

  score: {
    nearMiss: 0.1,
    nearMissDist: 1.5, // gap between hulls
    nearMissSpeed: 8,
    nearMissCooldown: 2.5,
    driftPerSecond: 0.15,
    driftMin: 0.6,
    wreck: 0.5,
    wreckByChaser: 1,
    wreckPay: 60,
    holdSeconds: 7,
    decayPerSecond: 0.25,
    max: 9.9,
  },

  heat: {
    perSecond: 0.011,
    delivery: 0.34,
    redLight: 0.3,
    vehicleHit: 0.08,
    horn: 0.03,
    vip: 0.6,
    wreck: 0.12,
    relax: 5,
  },

  upgrades: {
    nitroTime: 1.4,
    nitroRecharge: 9,
    nitroPerNearMiss: 0.25,
    itemRecharge: 14,
    hornRadius: 16,
    hornCooldown: 0.8,
  },

  feel: {
    hitStop: 0.07,
    nearMissSlow: 0.35, // time scale
    nearMissSlowTime: 0.18,
    traumaDecay: 1.5,
    shakeMax: 1.5,
    shakeRoll: 0.035,
  },
} as const;

export const COLOURS = {
  pink: 0xff3d7f, cream: 0xfff4e0, ink: 0x1e1b2e, asphalt: 0x3a3848, paint: 0xf2e9d8,
  sand: 0xd9b98a, peach: 0xf4b393, mint: 0xa8d5ba, sky: 0x9cc5e8, mustard: 0xe8c15a,
  terracotta: 0xc8644a, foliage: 0x4e9a6b, shadow: 0x2b2a4a, rival: 0xffd23f,
  khaki: 0xb7a57a, beacon: 0x3d7bff, offwhite: 0xf5f5f0, dog: 0xc9925a, danger: 0xe5383b,
  haze: 0xf6c9a0, sea: 0x3f9ea8,
} as const;
