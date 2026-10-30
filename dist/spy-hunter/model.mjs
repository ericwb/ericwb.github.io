export const W = 1200,
  H = 800,
  PY = 594;
export const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
export function road(z, water = false) {
  return {
    x: 600 + Math.sin(z * 0.0009) * 84 + Math.sin(z * 0.0021) * 38,
    width: water ? 530 : 628 + Math.sin(z * 0.0005) * 28,
  };
}
function rand(g) {
  g.seed = (Math.imul(g.seed, 1664525) + 1013904223) >>> 0;
  return g.seed / 4294967296;
}
const config = {
  practice: { density: 3.1, damage: 0.65, attack: 1.4 },
  normal: { density: 2.45, damage: 1, attack: 1 },
  hard: { density: 1.9, damage: 1.2, attack: 0.8 },
};
export function branch(g, z) {
  if (g.route === "water" || z < g.gateZ - 700 || z > g.gateZ + 100)
    return null;
  const u = clamp((z - (g.gateZ - 700)) / 700, 0, 1),
    from = road(g.gateZ - 700),
    to = road(g.gateZ);
  return {
    x:
      from.x +
      from.width / 2 -
      55 +
      (to.x + to.width / 2 + 105 - (from.x + from.width / 2 - 55)) *
        (u * u * (3 - 2 * u)),
    width: 178,
  };
}
export function onRoute(g, x, z) {
  const r = road(z, g.route === "water"),
    b = branch(g, z);
  return (
    Math.abs(x - r.x) < r.width / 2 - 13 ||
    (!!b && Math.abs(x - b.x) < b.width / 2 - 12)
  );
}
export function createGame({ seed = 1983, difficulty = "normal" } = {}) {
  const r = road(0);
  return {
    seed: seed >>> 0,
    difficulty,
    config: config[difficulty] ?? config.normal,
    state: "playing",
    resumeState: "playing",
    time: 0,
    distance: 0,
    score: 0,
    scoreFloat: 0,
    scoreLock: 0,
    grace: 90,
    lives: 3,
    extraAt: 10000,
    route: "road",
    waterUntil: 0,
    gateZ: 6500,
    level: 1,
    player: {
      x: r.x + 78,
      vx: 0,
      a: 0,
      speed: 320,
      health: 100,
      invulnerable: 2,
      hitFlash: 0,
      stun: 0,
      oil: 3,
      smoke: 3,
      missiles: 2,
    },
    vehicles: [],
    shots: [],
    hazards: [],
    bombs: [],
    particles: [],
    skids: [],
    helicopter: null,
    van: null,
    spawnIn: 2.6,
    heliIn: 18,
    vanAuto: 11,
    callIn: 0,
    fireIn: 0,
    specialIn: 0,
    held: {},
    events: [],
    notice: "INTERCEPTOR ONLINE · BLUE VEHICLES ARE HOSTILE",
    noticeTime: 4,
    shake: 0,
    kills: 0,
    civilians: 0,
    id: 0,
  };
}
function notice(g, text, time = 2.5) {
  g.notice = text;
  g.noticeTime = time;
}
function award(g, points) {
  if (g.scoreLock > 0) return;
  g.score += points;
  if (g.score >= g.extraAt) {
    g.lives++;
    g.extraAt += 20000;
    notice(g, "EXTRA INTERCEPTOR IN RESERVE");
    g.events.push("extra");
  }
}
function burst(g, x, z, color = "#ffd19a", count = 20, power = 170) {
  for (let i = 0; i < count; i++) {
    const a = rand(g) * Math.PI * 2,
      v = power * (0.2 + rand(g) * 0.8);
    g.particles.push({
      x,
      z,
      vx: Math.cos(a) * v,
      vz: Math.sin(a) * v,
      life: 0.4 + rand(g) * 0.7,
      size: 2 + rand(g) * 5,
      color,
    });
  }
}
export function wreckVehicle(g, v, byPlayer = true) {
  if (v.dead) return;
  v.dead = true;
  burst(g, v.x, v.z, v.enemy ? "#efa17a" : "#dfd1a9", 28, 210);
  g.events.push("explosion");
  if (!byPlayer) return;
  if (v.enemy) {
    g.kills++;
    award(g, v.kind === "bully" ? 200 : v.kind === "enforcer" ? 250 : 100);
  } else {
    g.civilians++;
    g.score = Math.max(0, g.score - 150);
    g.scoreLock = 5;
    notice(g, "CIVILIAN HIT · SCORING SUSPENDED 5s", 5);
    g.events.push("civilian");
  }
}
export function damage(g, amount) {
  const p = g.player;
  if (g.state !== "playing" || p.invulnerable > 0) return;
  p.health = Math.max(0, p.health - amount * g.config.damage);
  p.hitFlash = 0.35;
  p.invulnerable = 0.42;
  g.shake = 0.45;
  g.events.push("hit");
  if (p.health <= 0) {
    g.state = "crashing";
    g.crashTime = 2.1;
    g.shake = 1;
    burst(g, p.x, g.distance, "#ffbf82", 65, 300);
    g.events.push("crash");
    if (g.grace <= 0) g.lives--;
    notice(
      g,
      g.grace > 0
        ? "INTERCEPTOR LOST · FREE REPLACEMENT"
        : g.lives > 0
          ? "INTERCEPTOR LOST · DEPLOYING RESERVE"
          : "SIGNAL LOST · NO RESERVES",
      3,
    );
  }
}
export function callVan(g) {
  if (g.state !== "playing" || g.route === "water" || g.van || g.callIn > 0)
    return false;
  const z = g.distance + 540;
  g.van = { x: road(z).x + 76, z, speed: 260, status: "approach", age: 0 };
  g.callIn = 32;
  notice(g, "WEAPONS TRUCK AHEAD · ALIGN WITH ITS REAR RAMP", 4);
  g.events.push("truck");
  return true;
}
export function useWeapon(g, weapon) {
  const p = g.player;
  if (g.state !== "playing" || g.specialIn > 0) return false;
  if (weapon === "missile") {
    const h = g.helicopter;
    if (p.missiles <= 0 || !h || h.dead) {
      notice(
        g,
        !h ? "NO AIR TARGET · SAVE YOUR MISSILES" : "MISSILE RACK EMPTY",
        1.4,
      );
      return false;
    }
    p.missiles--;
    g.shots.push({
      kind: "missile",
      x: p.x,
      z: g.distance + 55,
      vx: 0,
      vz: 700,
      life: 3,
    });
    g.events.push("missile");
  } else {
    if (p[weapon] <= 0) {
      notice(g, "EMPTY · CALL THE WEAPONS TRUCK", 1.5);
      return false;
    }
    p[weapon]--;
    const kind =
      weapon === "oil" ? (g.route === "water" ? "flame" : "oil") : "smoke";
    g.hazards.push({
      kind,
      x: p.x,
      z: g.distance - 65,
      age: 0,
      life: kind === "smoke" ? 5 : kind === "flame" ? 1.2 : 8,
      id: ++g.id,
    });
    g.events.push(kind);
  }
  g.specialIn = 0.35;
  return true;
}
export function spawnVehicle(g, kind, options = {}) {
  const water = g.route === "water",
    enemy = !["sedan", "wagon", "bike"].includes(kind),
    behind = options.behind ?? (enemy && rand(g) < 0.35),
    z = options.z ?? g.distance + (behind ? -280 : 700),
    lane = options.lane ?? [-1.5, -0.5, 0.5, 1.5][Math.floor(rand(g) * 4)],
    r = road(z, water);
  const v = {
    id: ++g.id,
    kind,
    enemy,
    x: options.x ?? r.x + (lane * r.width) / 4,
    z,
    lane,
    speed: enemy ? 350 : kind === "bike" ? 260 : 220 + rand(g) * 55,
    vx: 0,
    width: kind === "bike" ? 20 : kind === "bully" ? 47 : 40,
    length:
      kind === "enforcer"
        ? 108
        : kind === "bike"
          ? 55
          : kind === "wagon"
            ? 91
            : 82,
    hp: kind === "bully" ? 99 : kind === "enforcer" ? 4 : 2,
    age: 0,
    a: 0,
    fireIn: 2 + rand(g) * 2,
    charge: 0,
    confused: 0,
    rammed: 0,
    contact: 0,
    phase: rand(g) * 6,
    dead: false,
    oncoming: false,
  };
  if (!enemy && g.time > 10 && lane < 0 && rand(g) < 0.4) {
    v.oncoming = true;
    v.speed = -140;
  }
  Object.assign(v, options);
  g.vehicles.push(v);
  if (v.enemy && v.z < g.distance && g.noticeTime < 1)
    notice(g, "HOSTILE CLOSING FROM BEHIND · Z OIL / X SMOKE", 3);
  return v;
}
function traffic(g) {
  if (g.vehicles.filter((v) => !v.dead).length >= 10) return;
  const water = g.route === "water",
    roll = rand(g);
  let kind = water
    ? roll < 0.5
      ? "barrel"
      : "torpedo"
    : g.time < 7 || roll < 0.43
      ? ["sedan", "wagon", "bike"][Math.floor(rand(g) * 3)]
      : roll < 0.66
        ? "switchblade"
        : roll < 0.84
          ? "enforcer"
          : "bully";
  let lane = [-1.5, -0.5, 0.5, 1.5][Math.floor(rand(g) * 4)];
  const z = g.distance + 690;
  for (let i = 0; i < 4; i++) {
    const x = road(z, water).x + (lane * road(z, water).width) / 4;
    if (
      !g.vehicles.some((v) => Math.abs(v.z - z) < 170 && Math.abs(v.x - x) < 80)
    )
      break;
    lane = [-1.5, -0.5, 0.5, 1.5][i];
  }
  spawnVehicle(g, kind, { lane });
}
function transform(g, water) {
  g.state = "transforming";
  g.transform = {
    age: 0,
    fromX: g.player.x,
    toX: road(g.distance, true).x + 70,
  };
  g.route = water ? "water" : "road";
  g.vehicles = [];
  g.bombs = [];
  g.shots = [];
  g.hazards = [];
  g.van = null;
  g.helicopter = null;
  g.player.invulnerable = 3;
  notice(
    g,
    water
      ? "BOATHOUSE · INTERCEPTOR → SPEEDBOAT"
      : "DOCKSIDE · SPEEDBOAT → INTERCEPTOR",
    3,
  );
  g.events.push("transform");
}
function hitSegment(s, x0, z0, x, z, rx, rz) {
  const dx = s.x - x0,
    dz = s.z - z0;
  let lo = 0,
    hi = 1;
  for (const [at, d, target, r] of [
    [x0, dx, x, rx],
    [z0, dz, z, rz],
  ]) {
    if (Math.abs(d) < 0.00001) {
      if (Math.abs(at - target) > r) return false;
    } else {
      const a = (target - r - at) / d,
        b = (target + r - at) / d;
      lo = Math.max(lo, Math.min(a, b));
      hi = Math.min(hi, Math.max(a, b));
      if (lo > hi) return false;
    }
  }
  return true;
}
function updateEffects(g, dt) {
  for (const p of g.particles) {
    p.life -= dt;
    p.x += p.vx * dt;
    p.z += p.vz * dt;
    p.vx *= Math.exp(-dt * 2);
    p.vz *= Math.exp(-dt * 2);
  }
  g.particles = g.particles.filter((p) => p.life > 0);
  g.skids = g.skids.filter((s) => g.distance - s.z < 900);
  g.shake = Math.max(0, g.shake - dt * 2);
}
function updateVan(g, dt, oldZ) {
  const v = g.van;
  if (!v) return;
  const oldVanZ = v.z;
  v.age += dt;
  v.z += v.speed * dt;
  v.x += (road(v.z).x + 76 - v.x) * Math.min(1, dt * 3);
  if (v.status === "departing") {
    v.speed = 550;
    if (v.z - g.distance > 1000) g.van = null;
    return;
  }
  if (g.state === "servicing") {
    const t = clamp(g.serviceTime / 2.6, 0, 1);
    g.player.x = v.x;
    g.distance = v.z - 24 - 110 * Math.max(0, (0.35 - t) / 0.35);
    g.serviceTime -= dt;
    if (g.serviceTime <= 0) {
      g.player.x = v.x;
      g.distance = v.z - 155;
      g.player.speed = 270;
      g.player.health = 100;
      g.player.oil = 6;
      g.player.smoke = 5;
      g.player.missiles = 4;
      g.player.invulnerable = 2;
      g.state = "playing";
      v.status = "departing";
      award(g, 250);
      notice(g, "REARMED · OIL 6 · SMOKE 5 · MISSILES 4", 3);
      g.events.push("rearmed");
    }
    return;
  }
  const rear = v.z - 79,
    oldRear = oldVanZ - 79,
    front = g.distance + 42,
    oldFront = oldZ + 42;
  if (
    Math.abs(g.player.x - v.x) < 24 &&
    oldFront <= oldRear + 2 &&
    front >= rear &&
    g.player.speed > v.speed + 5
  ) {
    g.state = "servicing";
    g.serviceTime = 2.6;
    g.shots = [];
    g.bombs = [];
    g.vehicles = g.vehicles.filter((n) => Math.abs(n.z - g.distance) > 400);
    notice(g, "WEAPONS TRUCK · REARMING", 3);
    g.events.push("dock");
    return;
  }
  if (Math.abs(g.player.x - v.x) < 56 && Math.abs(g.distance - v.z) < 115) {
    g.player.x += Math.sign(g.player.x - v.x || 1) * 9;
    g.player.speed = Math.min(g.player.speed, v.speed * 0.9);
    damage(g, 8);
  }
  if (g.distance - v.z > 350) g.van = null;
}
export function step(g, dt, input = {}) {
  g.events = [];
  if (g.state === "paused" || g.state === "over") return;
  dt = clamp(dt, 0, 0.035);
  g.time += dt;
  g.grace = Math.max(0, g.grace - dt);
  updateEffects(g, dt);
  g.noticeTime = Math.max(0, g.noticeTime - dt);
  g.scoreLock = Math.max(0, g.scoreLock - dt);
  g.callIn = Math.max(0, g.callIn - dt);
  g.fireIn -= dt;
  g.specialIn = Math.max(0, g.specialIn - dt);
  const p = g.player;
  p.invulnerable = Math.max(0, p.invulnerable - dt);
  p.hitFlash = Math.max(0, p.hitFlash - dt);
  p.stun = Math.max(0, p.stun - dt);
  if (g.state === "crashing") {
    p.speed *= Math.exp(-dt * 1.5);
    g.distance += p.speed * dt;
    g.crashTime -= dt;
    if (g.crashTime <= 0) {
      if (g.grace <= 0 && g.lives <= 0) {
        g.state = "over";
        g.events.push("over");
      } else {
        p.x = road(g.distance, g.route === "water").x + 70;
        p.vx = 0;
        p.speed = 240;
        p.health = 100;
        p.invulnerable = 3;
        p.stun = 0;
        g.vehicles = [];
        g.bombs = [];
        g.helicopter = null;
        g.van = null;
        g.hazards = [];
        g.shots = [];
        g.spawnIn = 3;
        g.heliIn = 14;
        g.state = "playing";
      }
    }
    return;
  }
  if (g.state === "transforming") {
    g.distance += 260 * dt;
    g.transform.age += dt;
    const t = clamp(g.transform.age / 1.25, 0, 1);
    p.x =
      g.transform.fromX +
      (g.transform.toX - g.transform.fromX) * (t * t * (3 - 2 * t));
    if (t >= 1) {
      g.state = "playing";
      g.spawnIn = 2.8;
      g.heliIn = 12;
    }
    return;
  }
  const oldZ = g.distance;
  if (g.state === "servicing") {
    updateVan(g, dt, oldZ);
    return;
  }
  const throttle = clamp(input.throttle || 0, -1, 1),
    target = throttle > 0 ? 505 : throttle < 0 ? 185 : 340;
  p.speed +=
    (target - p.speed) * (1 - Math.exp(-dt * (throttle < 0 ? 5.5 : 2.5)));
  const steer = clamp(input.steer || 0, -1, 1);
  p.vx += ((p.stun > 0 ? 0 : steer * 370) - p.vx) * (1 - Math.exp(-dt * 12));
  p.x = clamp(p.x + p.vx * dt, 35, W - 35);
  p.a = clamp(p.vx / 850, -0.35, 0.35);
  g.distance += p.speed * dt;
  g.level = 1 + Math.floor(g.distance / 6000);
  if (!onRoute(g, p.x, g.distance)) {
    p.speed += (165 - p.speed) * dt * 4;
    damage(g, 19);
    if (Math.floor(g.time * 20) !== Math.floor((g.time - dt) * 20))
      burst(g, p.x, g.distance - 30, "#c8b99d", 2, 70);
  }
  if (
    Math.abs(steer) > 0.5 &&
    p.speed > 360 &&
    Math.floor(g.time * 20) !== Math.floor((g.time - dt) * 20)
  ) {
    g.skids.push(
      { x: p.x - 18, z: g.distance - 34, a: p.a },
      { x: p.x + 18, z: g.distance - 34, a: p.a },
    );
  }
  if (input.fire && g.fireIn <= 0) {
    g.fireIn = 0.13;
    for (const x of [-12, 12])
      g.shots.push({
        kind: "gun",
        x: p.x + x,
        z: g.distance + 48,
        vx: p.vx * 0.12,
        vz: p.speed + 1050,
        life: 0.95,
        enemy: false,
      });
    g.events.push("shot");
  }
  for (const weapon of ["oil", "smoke", "missile"]) {
    if (input[weapon] && !g.held[weapon]) useWeapon(g, weapon);
    g.held[weapon] = !!input[weapon];
  }
  if (input.call && !g.held.call) callVan(g);
  g.held.call = !!input.call;
  if (g.route === "road") {
    g.vanAuto -= dt;
    if (g.vanAuto <= 0 && !g.van && g.callIn <= 0) {
      callVan(g);
      g.vanAuto = 38;
    }
  }
  updateVan(g, dt, oldZ);
  if (g.state !== "playing") return;
  if (g.route === "road") {
    if (g.distance > g.gateZ + 450) g.gateZ += 18000;
    if (
      g.distance > g.gateZ - 1050 &&
      g.distance < g.gateZ - 700 &&
      g.noticeTime <= 0
    )
      notice(g, "RIGHT BRANCH AHEAD · BOATHOUSE → WATER ROUTE", 3);
    if (oldZ < g.gateZ && g.distance >= g.gateZ) {
      const b = branch(g, g.gateZ);
      if (b && Math.abs(p.x - b.x) < 75) {
        g.waterUntil = g.gateZ + 4400;
        g.gateZ += 18000;
        transform(g, true);
        return;
      }
    }
  } else if (g.distance >= g.waterUntil) {
    transform(g, false);
    return;
  }
  if (p.speed > 210 && onRoute(g, p.x, g.distance) && g.scoreLock <= 0) {
    g.scoreFloat += dt * (12 + p.speed * 0.025);
    while (g.scoreFloat >= 1) {
      award(g, 1);
      g.scoreFloat--;
    }
  }
  g.spawnIn -= dt;
  if (g.spawnIn <= 0) {
    traffic(g);
    g.spawnIn =
      Math.max(1.25, g.config.density - 0.07 * Math.min(g.level, 8)) +
      rand(g) * 1.15;
  }
  g.heliIn -= dt;
  if (g.heliIn <= 0 && !g.helicopter) {
    g.helicopter = {
      x: road(g.distance + 430).x,
      z: g.distance + 430,
      age: 0,
      phase: rand(g) * 6,
      fireIn: 2.2,
      charge: 0,
      dead: false,
    };
    g.heliIn = 24 + rand(g) * 8;
    notice(g, "AIR CONTACT · C / MISSILE TO INTERCEPT", 3);
    g.events.push("warning");
  }
  for (const v of g.vehicles) {
    if (v.dead) continue;
    v.age += dt;
    v.contact = Math.max(0, v.contact - dt);
    v.confused = Math.max(0, v.confused - dt);
    v.rammed = Math.max(0, v.rammed - dt);
    if (v.spinning) {
      v.spinAge += dt;
      v.x += v.vx * dt;
      v.z += v.speed * dt;
      v.a += dt * 7;
      v.speed *= Math.exp(-dt * 1.2);
      if (v.spinAge > 0.85) wreckVehicle(g, v, true);
      continue;
    }
    const delta = v.z - g.distance,
      r = road(v.z, g.route === "water");
    let tx = r.x + (v.lane * r.width) / 4;
    if (v.enemy && v.age < 13 && !v.confused) {
      v.speed +=
        (p.speed + (delta < -70 ? 75 : delta > 170 ? -55 : 0) - v.speed) *
        dt *
        1.4;
      if (Math.abs(delta) < 190 && ["switchblade", "bully"].includes(v.kind))
        tx =
          p.x +
          Math.sign(v.x - p.x || 1) * (v.kind === "switchblade" ? 52 : 18);
    } else if (v.enemy) v.speed += (480 - v.speed) * dt;
    if (
      g.van &&
      Math.abs(v.z - g.van.z) < 240 &&
      Math.abs(v.x - g.van.x) < 95
    ) {
      tx = r.x + ((v.x < g.van.x ? -0.5 : 1.5) * r.width) / 4;
    }
    if (v.confused) v.speed += (110 - v.speed) * dt * 2;
    if (!v.rammed) {
      const desired = clamp((tx - v.x) * 2, -145, 145);
      v.vx += (desired - v.vx) * Math.min(1, dt * 5);
    }
    v.x += v.vx * dt;
    v.z += v.speed * dt;
    if (
      g.van &&
      Math.abs(v.z - g.van.z) < v.length / 2 + 79 &&
      Math.abs(v.x - g.van.x) < v.width / 2 + 35
    ) {
      const side = Math.sign(v.x - g.van.x || v.id % 2 || -1);
      v.x = g.van.x + side * (v.width / 2 + 36);
      v.vx = side * 80;
      v.rammed = 0.3;
    }
    v.a = clamp(v.vx / 650, -0.3, 0.3);
    if (Math.abs(v.x - r.x) > r.width / 2 + 12) {
      wreckVehicle(g, v, v.lastPlayer ?? false);
      continue;
    }
    v.fireIn -= dt;
    if (v.enemy && !v.confused && Math.abs(delta) < 650) {
      if (
        v.kind === "enforcer" &&
        Math.abs(delta) < 155 &&
        Math.abs(v.x - p.x) > 50
      ) {
        if (v.fireIn <= 0 && v.charge <= 0) v.charge = 0.55;
      }
      if (v.kind === "torpedo" && delta > 130 && delta < 650 && v.fireIn <= 0) {
        g.shots.push({
          kind: "torpedo",
          x: v.x,
          z: v.z - 45,
          vx: clamp((p.x - v.x) * 0.4, -90, 90),
          vz: p.speed - 170,
          life: 4,
          enemy: true,
        });
        v.fireIn = 3 * g.config.attack;
        g.events.push("enemyShot");
      }
      if (v.kind === "barrel" && delta > 130 && delta < 650 && v.fireIn <= 0) {
        g.hazards.push({
          kind: "barrel",
          x: v.x,
          z: v.z - 60,
          age: 0,
          life: 10,
          id: ++g.id,
        });
        v.fireIn = 3.4 * g.config.attack;
      }
    }
    if (v.charge > 0) {
      v.charge -= dt;
      if (v.charge <= 0) {
        const dx = p.x - v.x,
          dz = g.distance - v.z,
          len = Math.hypot(dx, dz) || 1;
        for (const spread of [-0.14, 0, 0.14])
          g.shots.push({
            kind: "pellet",
            x: v.x,
            z: v.z,
            vx: (dx / len) * 280 + spread * 160,
            vz: v.speed + (dz / len) * 280,
            life: 1.2,
            enemy: true,
          });
        v.fireIn = 3.2 * g.config.attack;
        g.events.push("enemyShot");
      }
    }
    v.blades = v.kind === "switchblade" && Math.abs(delta) < 140 && v.age > 1;
    if (
      Math.abs(v.x - p.x) < v.width / 2 + 21 + (v.blades ? 17 : 0) &&
      Math.abs(delta) < v.length / 2 + 40 &&
      v.contact <= 0
    ) {
      v.contact = 0.85;
      const side = Math.sign(v.x - p.x || p.vx || 1),
        impact = Math.abs(v.speed - p.speed);
      v.lastPlayer = true;
      v.x += side * 18;
      v.vx = side * 230;
      v.rammed = 1.05;
      p.x -= side * 8;
      p.speed = Math.max(175, p.speed - 55);
      damage(g, v.blades ? 58 : 12 + Math.min(16, impact * 0.07));
      if (v.blades) p.stun = 0.65;
      if (v.kind !== "bully" && impact > 95) {
        v.hp -= 2;
        if (v.hp <= 0) wreckVehicle(g, v, true);
      }
      g.events.push("ram");
    }
  }
  // Keep traffic from interpenetrating into an immovable pile.
  for (let i = 0; i < g.vehicles.length; i++)
    for (let j = i + 1; j < g.vehicles.length; j++) {
      const a = g.vehicles[i],
        b = g.vehicles[j];
      if (a.dead || b.dead || a.spinning || b.spinning) continue;
      if (
        Math.abs(a.z - b.z) < (a.length + b.length) * 0.45 &&
        Math.abs(a.x - b.x) < (a.width + b.width) * 0.55
      ) {
        const d = Math.sign(a.x - b.x || a.id - b.id);
        a.x += d * 35 * dt;
        b.x -= d * 35 * dt;
      }
    }
  const h = g.helicopter;
  if (h && !h.dead) {
    h.age += dt;
    if (h.age < 11) {
      h.z = g.distance + 385 + Math.sin(h.age * 0.7) * 85;
      h.x = road(h.z).x + Math.sin(h.age * 1.1 + h.phase) * 180;
      h.fireIn -= dt;
      if (h.fireIn <= 0 && h.charge <= 0) {
        h.charge = 0.85;
        h.targetX = p.x;
        h.targetZ = g.distance + p.speed * 2.35;
      }
      if (h.charge > 0) {
        h.charge -= dt;
        if (h.charge <= 0) {
          g.bombs.push({ x: h.targetX, z: h.targetZ, age: 0, fall: 1.55 });
          h.fireIn = 3.8 * g.config.attack;
          g.events.push("bomb");
        }
      }
    } else {
      h.z += 680 * dt;
      if (h.z - g.distance > 1000) g.helicopter = null;
    }
  }
  for (const s of g.shots) {
    const x0 = s.x,
      z0 = s.z;
    s.life -= dt;
    if (s.kind === "missile" && g.helicopter && !g.helicopter.dead) {
      const h = g.helicopter,
        dx = h.x - s.x,
        dz = h.z - s.z,
        len = Math.hypot(dx, dz) || 1;
      s.vx = (dx / len) * 850;
      s.vz = p.speed + (dz / len) * 850;
    }
    s.x += s.vx * dt;
    s.z += s.vz * dt;
    if (s.life <= 0) continue;
    if (
      s.kind !== "missile" &&
      g.van &&
      hitSegment(s, x0, z0, g.van.x, g.van.z, 35, 79)
    ) {
      s.life = 0;
      burst(g, s.x, s.z, "#e5d5ad", 3, 55);
      continue;
    }
    if (s.enemy) {
      if (hitSegment(s, x0, z0, p.x, g.distance, 23, 43)) {
        s.life = 0;
        damage(g, s.kind === "torpedo" ? 36 : 22);
      }
      continue;
    }
    if (s.kind === "missile") {
      const h = g.helicopter;
      if (h && !h.dead && hitSegment(s, x0, z0, h.x, h.z, 55, 55)) {
        h.dead = true;
        s.life = 0;
        g.kills++;
        award(g, 500);
        burst(g, h.x, h.z, "#ffc88a", 48, 280);
        g.events.push("explosion");
        g.helicopter = null;
      }
      continue;
    }
    for (const v of g.vehicles) {
      if (v.dead || v.spinning) continue;
      if (hitSegment(s, x0, z0, v.x, v.z, v.width / 2 + 3, v.length / 2 + 3)) {
        s.life = 0;
        burst(g, s.x, s.z, "#f4daa0", 3, 65);
        if (v.kind !== "bully") {
          v.hp--;
          if (v.hp <= 0) wreckVehicle(g, v, true);
        } else if (g.noticeTime <= 0)
          notice(g, "ARMORED CAR · RAM IT OFF THE ROAD", 2);
        break;
      }
    }
    if (s.life > 0)
      for (const hazard of g.hazards)
        if (
          hazard.kind === "barrel" &&
          Math.abs(s.x - hazard.x) < 21 &&
          Math.abs(s.z - hazard.z) < 28
        ) {
          s.life = 0;
          hazard.life = 0;
          burst(g, hazard.x, hazard.z, "#ffca88", 20, 160);
          award(g, 25);
          g.events.push("explosion");
          break;
        }
  }
  for (const b of g.bombs) {
    b.age += dt;
    if (b.age >= b.fall) {
      burst(g, b.x, b.z, "#ffbf8a", 40, 240);
      g.events.push("explosion");
      if (Math.hypot(p.x - b.x, g.distance - b.z) < 78) damage(g, 72);
      for (const v of g.vehicles)
        if (!v.dead && Math.hypot(v.x - b.x, v.z - b.z) < 85)
          wreckVehicle(g, v, false);
      if (g.route === "road")
        g.hazards.push({
          kind: "crater",
          x: b.x,
          z: b.z,
          age: 0,
          life: 16,
          id: ++g.id,
        });
      b.dead = true;
    }
  }
  for (const hazard of g.hazards) {
    hazard.age += dt;
    hazard.life -= dt;
    if (hazard.kind === "crater" || hazard.kind === "barrel") {
      if (
        Math.abs(hazard.x - p.x) < (hazard.kind === "crater" ? 39 : 31) &&
        Math.abs(hazard.z - g.distance) < 43
      )
        damage(g, hazard.kind === "barrel" ? 58 : 45);
      continue;
    }
    for (const v of g.vehicles) {
      if (
        v.dead ||
        v.spinning ||
        Math.abs(v.x - hazard.x) > 58 ||
        Math.abs(v.z - hazard.z) > (hazard.kind === "smoke" ? 130 : 70)
      )
        continue;
      if (hazard.kind === "smoke") {
        v.confused = 3;
        v.charge = 0;
      } else {
        v.spinning = true;
        v.spinAge = 0;
        v.vx = (rand(g) - 0.5) * 180;
        v.lastPlayer = true;
      }
    }
  }
  g.shots = g.shots.filter(
    (s) => s.life > 0 && Math.abs(s.z - g.distance) < 1500,
  );
  g.vehicles = g.vehicles.filter(
    (v) => !v.dead && v.z - g.distance > -350 && v.z - g.distance < 1200,
  );
  g.hazards = g.hazards.filter((h) => h.life > 0 && h.z - g.distance > -350);
  g.bombs = g.bombs.filter((b) => !b.dead);
}
