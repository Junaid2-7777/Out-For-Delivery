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
    turn: [[6, 2.1], [18, 1.5], [26, 1.3]], // rad/s of plain steering by speed: wide, calm bends that open up the faster it goes
    driftTurn: 4.3, // sharp corners belong to the drift
    spinGuard: [1.0, 1.5, 0.75], // radians the nose may lead the slide before it is held back, where that is strongest, and by how much
    driftEase: 0.18, // seconds the nose takes to calm down once the drift is let go
    grip: 9,
    driftGrip: 2.6,
    gripRecover: 0.25,
    slideBleed: [0.35, 0.55], // forward speed lost per (sideways m/s) per second while sliding: straight bars, full lock
    skidAt: 3,
    leanMax: 0.42,
    steerRamp: 0.14, // seconds to full lock: a tap is a nudge
    driftRamp: 0.07, // a drift bites at once
    steerRelease: 0.05, // letting go or reversing is quicker than leaning in
    pivot: 0.57, // least steering authority: enough to turn away from a wall at a standstill
    steerFullAt: 6, // m/s at which steering reaches full authority
    wallBounce: 0.3,
    wallKeep: 0.9,
    wallTurn: 7, // rad/s at which the nose is led along a wall it points into
    wallCarry: 0.4, // share of a head-on hit that becomes speed along the wall
    dustGrip: 0.5,
    sandGrip: 0.42,
    sandDrag: 0.82,
    gravity: 24,
    floatGravity: 15, // off a kicker
    softLanding: 0.5,
    kickMin: 2.6, // least and most upward speed a kicker gives
    kickMax: 7.4,
    hp: 3,
    boostAt: [0.22, 0.6], // seconds of slide that charge each tier
    boostAdd: [4, 6.5],
    boostTime: [0.45, 0.7],
    heavyHit: 18.5, // closing speed that costs a segment against walls: only a boosted, square hit
    heavyTraffic: 21.5, // and against vehicles: only a near head-on
    invuln: 1.2,
  },

  camera: {
    fov: 34,
    pitch: 1.0, // radians below horizontal
    distance: 50,
    lookAhead: 0.62, // seconds of velocity
    lookSide: 0.22, // sideways it barely leans: the picture is already turning
    lookSouth: 0.78, // riding down the screen, where the frame is shorter
    southBias: 1.5, // metres
    turnCalm: 3.6, // how briskly the picture answers small corrections
    turnRate: 8.5, // and a real corner, to keep the way ahead at the top
    turnMax: 5.5, // rad/s it never turns faster than, however hard the rider is spun
    lookSmooth: 3.2,
    smooth: 5.5,
    speedZoom: 5,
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
    fragile: 1.6, // times the damage
    thread: 20, // condition left by the knock that would have ruined it, once per order
    bite: 3, hurt: 8, knock: 0.8, // condition per m/s over 6
    first: { time: 1.35, damage: 0.55, carry: 30 }, // somebody's first ever shift: more time, a tougher bag, longer to catch the thief
  },

  score: {
    nearMiss: 0.1,
    nearMissDist: 1.5, // gap between hulls
    nearMissSpeed: 8,
    nearMissCooldown: 2.5,
    driftPerSecond: 0.15,
    driftMin: 0.35,
    airPerSecond: 0.4,
    wreck: 0.5,
    wreckByChaser: 1,
    wreckPay: 60,
    recover: 0.5, // taking the bag back from the rival
    tatkal: 0.3, // a red light, with the pass
    holdSeconds: 7,
    decayPerSecond: 0.25,
    max: 9.9,
    bankAt: [2, 3, 5],
    bankPay: 50,
  },

  heat: {
    perSecond: 0.03,
    delivery: 0.42,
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
    slowCooldown: 4,
    traumaDecay: 1.5,
    shakeMax: 0.4,
    shakeRoll: 0, // the horizon never tips: a turning picture is motion enough
  },
} as const;

/** The inks. Keep this list short: a new colour has to earn its place. */
export const COLOURS = {
  pink: 0xff2e74, cream: 0xfff1d8, ink: 0x2a2050, asphalt: 0x8577a6, asphaltDark: 0x75679a, paint: 0xfff1d8,
  sand: 0xf0cf98, dust: 0xe9b983, pavement: 0xd9c3bd, peach: 0xffb98f, mint: 0x9fd8b8, sky: 0x8fc4e6, mustard: 0xf2c14e, lilac: 0xc3a6e0,
  terracotta: 0xe2603f, foliage: 0x2f9b72, foliageDark: 0x1f7a63, shadow: 0x2a2050, marigold: 0xffae1f, rival: 0xffd21f,
  khaki: 0xc9a86a, beacon: 0x2f6bff, offwhite: 0xfdf6ea, dog: 0xd98a4b, danger: 0xe8342f,
  haze: 0xf6c9a0, sea: 0x1fa3a3, seaLight: 0x7fd6c8, concrete: 0xcfc4d6,
} as const;
