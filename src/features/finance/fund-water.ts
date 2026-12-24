/**
 * The balance of the fund as water in its card: the level follows the money, contributions drop in
 * as coins, spending leaves as a drop, and a sideways drag tilts it. Pure worklets, in points.
 */
export type Coin = { x: number; y: number; v: number; wait: number; hit: boolean; at: number; t: number; worth: number };
export type Water = {
  /** Share of the full level, 0 to 1, and its speed. */
  share: number;
  speed: number;
  tilt: number;
  turn: number;
  /** Height and phase of the ripples. */
  ripple: number;
  phase: number;
  /** The amount drawn now, the one it runs to, and the one once every coin has landed. */
  shown: number;
  goal: number;
  target: number;
  coins: Coin[];
  /** 0 to 1 while a drop falls out of the card, else -1. */
  drop: number;
};
export type Basin = { width: number; height: number; full: number };

export const COINS = 4;
const COIN_X = [0.32, 0.645, 0.457, 0.75];
const SINK_S = 0.75;

const limit = (value: number, low: number, high: number) => {
  "worklet";
  return Math.max(low, Math.min(high, value));
};

export function shareOf(amount: number, full: number) {
  "worklet";
  return full > 0 ? limit(amount / full, 0, 1) : 0;
}
/** An empty fund still shows a little water; a full one stops under the headline. */
export function surfaceY(share: number, height: number) {
  "worklet";
  return height - 16 - share * (height * 0.76 - 16);
}

export function stillWater(amount: number, full: number): Water {
  "worklet";
  return { share: shareOf(amount, full), speed: 0, tilt: 0, turn: 0, ripple: 0, phase: 0, shown: amount, goal: amount, target: amount, coins: [], drop: -1 };
}

/** The balance has changed: money in falls as coins, money out leaves as a drop. */
export function pourWater(water: Water, amount: number, width: number) {
  "worklet";
  const change = amount - water.target;
  if (!change) return;
  water.target = amount;
  // Coins still in the air are counted at once, so the amounts stay right.
  for (const coin of water.coins) if (!coin.hit) water.goal += coin.worth;
  water.coins = water.coins.filter((coin) => coin.hit);
  if (change > 0) {
    for (let i = 0; i < COINS; i += 1) water.coins.push({ x: COIN_X[i] * width, y: -16, v: 60, wait: i * 0.13, hit: false, at: 0, t: 0, worth: change / COINS });
    return;
  }
  water.goal = amount;
  water.drop = 0;
  water.turn += 70;
  water.ripple += 4;
}

/** Moves the water on by `dt` seconds; returns whether it is still moving. */
export function stepWater(water: Water, dt: number, { width, height, full }: Basin, pull: number) {
  "worklet";
  const goal = shareOf(water.goal, full);
  water.speed += ((goal - water.share) * 46 - water.speed * 8) * dt;
  water.share += water.speed * dt;
  water.turn += ((pull - water.tilt) * 60 - water.turn * 3.4) * dt;
  water.tilt = limit(water.tilt + water.turn * dt, -34, 34);
  // Rising water ripples a little as well.
  const stir = Math.max(Math.abs(water.turn) * 0.05, Math.abs(water.speed) * 6);
  water.ripple += (Math.min(11, stir) - water.ripple) * Math.min(1, dt * 2.2);
  water.phase += dt * 5.4;
  water.shown += (water.goal - water.shown) * Math.min(1, dt * 7);
  if (Math.abs(water.goal - water.shown) < 900) water.shown = water.goal;
  for (const coin of water.coins) {
    if (coin.wait > 0) coin.wait -= dt;
    else if (coin.hit) {
      coin.t += dt;
      coin.y += 46 * dt;
    } else {
      coin.v += 950 * dt;
      coin.y += coin.v * dt;
      const surface = surfaceY(water.share, height);
      if (coin.y >= surface) {
        coin.hit = true;
        coin.at = surface;
        water.ripple = Math.min(13, water.ripple + 5);
        water.turn += (coin.x - width / 2) * 0.55;
        water.goal += coin.worth;
        if (water.coins.every((other) => other.hit)) water.goal = water.target;
      }
    }
  }
  // Kept until all have sunk, so each coin keeps its place in the list.
  if (water.coins.every((coin) => coin.hit && coin.t >= SINK_S)) water.coins = [];
  if (water.drop >= 0) {
    water.drop += dt / 0.5;
    if (water.drop >= 1) water.drop = -1;
  }
  const moving =
    water.coins.length > 0 || water.drop >= 0 || water.shown !== water.target || water.ripple > 0.25 || pull !== 0 ||
    Math.abs(goal - water.share) > 0.002 || Math.abs(water.speed) > 0.004 || Math.abs(water.turn) > 0.6 || Math.abs(water.tilt) > 0.4;
  if (!moving) Object.assign(water, { share: goal, speed: 0, tilt: 0, turn: 0, ripple: 0 });
  return moving;
}

/** Closed shape of one layer of water: `lift` above the surface, ripples `pace` times as dense. */
export function wavePath(water: Water, { width, height }: Basin, lift: number, pace: number) {
  "worklet";
  if (!width || !height) return "M0 0";
  const top = surfaceY(water.share, height) - lift;
  let path = `M0 ${height}`;
  const steps = Math.ceil(width / 14);
  for (let i = 0; i <= steps; i += 1) {
    const x = (width * i) / steps;
    const y = top + water.tilt * ((2 * x) / width - 1) + Math.sin((x / 40) * pace + water.phase * pace) * water.ripple;
    path += `L${x.toFixed(1)} ${y.toFixed(1)}`;
  }
  return `${path}L${width} ${height}Z`;
}

/** Coin `index` in the card and the ring it leaves on the surface. */
export function coinPose(water: Water, index: number) {
  "worklet";
  const coin = water.coins[index];
  if (!coin || coin.wait > 0) return { x: 0, y: -60, opacity: 0, ring: 0, at: 0, ringOpacity: 0 };
  const sunk = coin.hit ? limit(coin.t / SINK_S, 0, 1) : 0;
  return { x: coin.x, y: coin.y, opacity: 1 - sunk, ring: coin.hit ? 10 + coin.t * 70 : 0, at: coin.at, ringOpacity: coin.hit ? 0.9 * (1 - sunk) : 0 };
}
