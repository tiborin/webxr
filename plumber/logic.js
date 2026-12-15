// Logika Plumbera bez grafiky – prepis games/plumber/pieces.py, board.py a game.py do JavaScriptu.
// Musí sa správať rovnako ako Python (test porovnáva simuláciu vody s výsledkami z Pythonu).
//
// Bunka = [x, y, z], smer (port) = [dx, dy, dz]: 6 osí + 4 vodorovné uhlopriečky.
// Kľúč bunky/smeru pre Map je reťazec "x,y,z" (key()).
import { LEVELS } from './levels.js';
export { LEVELS };

// ------------------------------------------------------------------ nastavenia vody (settings.py)
export const STEP_TIME = 0.30;         // s, kým voda prejde jednu bunku
export const TANK_FILL_TIME = 2.5;     // s, kým sa nádrž naplní
export const FAIL_SHOW_TIME = 3.0;     // ako dlho strieka únik, kým kolo zlyhá
export const TANK_HEIGHT_CELLS = 2;
export const SOURCE_LEFT = 0.45;       // koľko vody ostane v zásobníku po úspešnom kole
export const HEADROOM_CELLS = 2;       // nad najvyššou prekážkou sú vždy 2 voľné vrstvy
export const EQUIP_FILL_STEPS = 6.0;   // zariadenie sa plní toľko krokov, potom tečie ďalej

// ------------------------------------------------------------------ dielce (pieces.py)
export const AXIS = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
export const DIAG = [[1, 0, 1], [1, 0, -1], [-1, 0, 1], [-1, 0, -1]];
export const DIRS = AXIS.concat(DIAG);

export const STRAIGHT = 'rura', ELBOW = 'koleno', BEND = 'ohyb', TEE = 'tkus', VALVE = 'ventil';
export const CROSS = 'kriz', CHECK = 'klapka', CAP = 'zaslepka', REDUCER = 'redukcia';
export const STRAIGHT_S = 'rura_t', ELBOW_S = 'koleno_t';
export const PUMP = 'cerpadlo', TANK = 'nadrz', CPUMP = 'cerpadlo_o', SOURCE = 'zasobnik';

export const KINDS = [STRAIGHT, ELBOW, BEND, TEE, CROSS, VALVE, CHECK, CAP, REDUCER, STRAIGHT_S, ELBOW_S];
export const NAMES = {
  [STRAIGHT]: 'Rúra', [ELBOW]: 'Koleno 90°', [BEND]: 'Ohyb 45°', [TEE]: 'T-kus', [CROSS]: 'Kríž',
  [VALVE]: 'Ventil', [CHECK]: 'Spätná klapka', [CAP]: 'Záslepka', [REDUCER]: 'Redukcia',
  [STRAIGHT_S]: 'Tenká rúra', [ELBOW_S]: 'Tenké koleno', [PUMP]: 'Čerpadlo', [TANK]: 'Nádrž',
  [CPUMP]: 'Čerpadlo', [SOURCE]: 'Zásobník',
};

const X = [1, 0, 0], NX = [-1, 0, 0], Z = [0, 0, 1], NZ = [0, 0, -1];
const BASE = {
  [STRAIGHT]: [[X, 'L'], [NX, 'L']],
  [ELBOW]: [[X, 'L'], [Z, 'L']],
  [BEND]: [[NX, 'L'], [[1, 0, 1], 'L']],
  [TEE]: [[X, 'L'], [NX, 'L'], [Z, 'L']],
  [CROSS]: [[X, 'L'], [NX, 'L'], [Z, 'L'], [NZ, 'L']],
  [VALVE]: [[X, 'L'], [NX, 'L']],
  [CHECK]: [[NX, 'in'], [X, 'out']],
  [CAP]: [[X, 'L']],
  [REDUCER]: [[X, 'L'], [NX, 'S']],
  [STRAIGHT_S]: [[X, 'S'], [NX, 'S']],
  [ELBOW_S]: [[X, 'S'], [Z, 'S']],
};
const BASE_PORTS = Object.fromEntries(Object.entries(BASE).map(([k, v]) => [k, v.map(e => e[0])]));
export const TAGS = Object.fromEntries(Object.entries(BASE).map(([k, v]) => [k, v.map(e => e[1])]));

export const key = c => c.join(',');
export const sizeOf = tag => (tag === 'S' ? 'S' : 'L');
export const neg = d => [-d[0], -d[1], -d[2]];
export const add = (c, d) => [c[0] + d[0], c[1] + d[1], c[2] + d[2]];
export const length = d => Math.sqrt(d[0] * d[0] + d[1] * d[1] + d[2] * d[2]);
const same = (a, b) => a[0] === b[0] && a[1] === b[1] && a[2] === b[2];
const indexOfDir = (list, d) => list.findIndex(p => same(p, d));

const TILTS = 6;

function tiltDir(d, tilt) {
  let [x, y, z] = d;
  if (tilt < 4) {
    for (let i = 0; i < tilt; i++) [x, y, z] = [x, -z, y];
  } else if (tilt === 4) [x, y, z] = [-y, x, z];
  else [x, y, z] = [y, -x, z];
  return [x, y, z];
}

function rotateDir(d, tilt, yaw) {
  let [x, y, z] = tiltDir(d, tilt);
  const a = yaw * Math.PI / 4;
  const c = Math.cos(a), s = Math.sin(a);
  [x, z] = [x * c + z * s, -x * s + z * c];
  const n = Math.sqrt(x * x + y * y + z * z);
  let best = null, bestDot = 0.999;
  for (const cand of DIRS) {
    const dot = (x * cand[0] + y * cand[1] + z * cand[2]) / (n * length(cand));
    if (dot > bestDot) { best = cand; bestDot = dot; }
  }
  return best;
}

export function portsFor(kind, tilt, yaw) {
  const out = [];
  for (const d of BASE_PORTS[kind]) {
    const r = rotateDir(d, tilt, yaw);
    if (r === null) return null;
    out.push(r);
  }
  return out;
}

export function signature(ports, tags) {
  return ports.map((p, i) => `${key(p)}:${tags[i]}`).sort().join('|');
}

export function orientations(kind) {
  const seen = new Map();
  for (let tilt = 0; tilt < TILTS; tilt++) {
    for (let yaw = 0; yaw < 8; yaw++) {
      const p = portsFor(kind, tilt, yaw);
      if (p !== null) {
        const sig = signature(p, TAGS[kind]);
        if (!seen.has(sig)) seen.set(sig, [tilt, yaw]);
      }
    }
  }
  return seen;
}

export class Orientation {
  constructor(kind) { this.kind = kind; this.tilt = 0; this.yaw = 0; }
  get ports() { return portsFor(this.kind, this.tilt, this.yaw); }
  sig(ports) { return signature(ports || this.ports, TAGS[this.kind]); }
  stepYaw(step) {
    const before = this.sig();
    for (let i = 0; i < 8; i++) {
      this.yaw = ((this.yaw + step) % 8 + 8) % 8;
      if (this.ports && this.sig() !== before) return;
    }
  }
  stepTilt(step) {
    const before = this.sig();
    for (let i = 0; i < TILTS; i++) {
      this.tilt = ((this.tilt + step) % TILTS + TILTS) % TILTS;
      for (const off of [0, 1, -1, 2, -2, 3, -3, 4]) {
        const p = portsFor(this.kind, this.tilt, ((this.yaw + off) % 8 + 8) % 8);
        if (p && this.sig(p) !== before) { this.yaw = ((this.yaw + off) % 8 + 8) % 8; return; }
      }
    }
  }
}

export class Piece {
  constructor(kind, ports, tags = null, fixed = false, open = true) {
    this.kind = kind;
    this.ports = ports;
    this.tags = tags && tags.length ? tags : (TAGS[kind] || ports.map(() => 'L'));
    this.fixed = fixed;
    this.open = open;
  }
  size(port) { return sizeOf(this.tags[indexOfDir(this.ports, port)]); }
  hasPort(port) { return indexOfDir(this.ports, port) >= 0; }
  exits(cameFrom) {
    if (this.kind === VALVE && !this.open) return [];
    if (this.kind === CAP || this.kind === TANK) return [];
    if (this.kind === SOURCE) return cameFrom === null ? [...this.ports] : [];
    if (this.kind === CPUMP) return cameFrom && same(cameFrom, this.ports[0]) ? [this.ports[1]] : [];
    if (this.kind === CHECK) {
      const inlet = this.ports[this.tags.indexOf('in')];
      return cameFrom && same(cameFrom, inlet) ? [this.ports[this.tags.indexOf('out')]] : [];
    }
    return this.ports.filter(p => !cameFrom || !same(p, cameFrom));
  }
}

// ------------------------------------------------------------------ plocha a voda (board.py)
const IN = 'in';

function endpoint(spec) {            // [cell, port] alebo [cell, port, size]
  return [spec[0], spec[1], spec[2] || 'L'];
}

export class Board {
  constructor(level) {
    this.level = level;
    this.size = [...level.size];
    this.blocked = new Set();                      // kľúče zablokovaných buniek
    this.pieces = new Map();                       // kľúč bunky -> Piece
    this.cellOf = new Map();                       // kľúč -> bunka [x,y,z]
    for (const c of level.obstacles || []) this.block(c);
    const pumps = level.pumps || (level.pump ? [level.pump] : []);
    this.pumps = [];
    for (const spec of pumps) {
      const [cell, port, size] = endpoint(spec);
      this.pumps.push(cell);
      this.put(cell, new Piece(PUMP, [port], [size], true));
    }
    this.tanks = [];
    for (const spec of level.tanks || []) {
      const [cell, port, size] = endpoint(spec);
      this.tanks.push(cell);
      this.put(cell, new Piece(TANK, [port], [size], true));
      for (let h = 1; h < TANK_HEIGHT_CELLS; h++) this.block([cell[0], cell[1] + h, cell[2]]);
    }
    this.sources = [];
    for (const spec of level.sources || []) {
      const [cell, port, size] = endpoint(spec);
      this.sources.push(cell);
      this.put(cell, new Piece(SOURCE, [port], [size], true));
      for (let h = 1; h < TANK_HEIGHT_CELLS; h++) this.block([cell[0], cell[1] + h, cell[2]]);
    }
    this.cpumps = [];
    for (const [cell, suction, discharge] of level.centrifugal || []) {
      this.cpumps.push(cell);
      this.put(cell, new Piece(CPUMP, [suction, discharge], ['in', 'out'], true));
    }
    this.equipment = [];
    this.equipAt = new Map();                      // kľúč bunky -> index zariadenia
    this.nozzleAt = new Map();                     // "bunka|port" -> [i, j]
    (level.equipment || []).forEach((spec, i) => {
      const eq = { kind: spec.kind, origin: spec.origin, size: spec.size,
                   nozzles: spec.nozzles.map(([cell, port, size, role]) => ({ cell, port, size, role })) };
      eq.cells = [];
      const [ox, oy, oz] = eq.origin, [w, h, d] = eq.size;
      for (let x = 0; x < w; x++) for (let y = 0; y < h; y++) for (let z = 0; z < d; z++) eq.cells.push([ox + x, oy + y, oz + z]);
      eq.nozzles.forEach((n, j) => this.nozzleAt.set(key(n.cell) + '|' + key(n.port), [i, j]));
      for (const c of eq.cells) { this.equipAt.set(key(c), i); this.block(c); }
      this.equipment.push(eq);
    });
    for (const [cell, kind, ports, ...rest] of level.fixed || []) {
      this.put(cell, new Piece(kind, ports, TAGS[kind], true, rest.length ? rest[0] : true));
    }
    this.inventory = { ...level.parts };
    let top = 0;
    for (const k of [...this.blocked, ...this.pieces.keys()]) top = Math.max(top, Number(k.split(',')[1]));
    this.size[1] = Math.max(this.size[1], top + 1 + HEADROOM_CELLS);
  }
  put(cell, piece) { this.pieces.set(key(cell), piece); this.cellOf.set(key(cell), cell); }
  block(cell) { this.blocked.add(key(cell)); this.cellOf.set(key(cell), cell); }
  inBounds(cell) { return cell.every((c, i) => c >= 0 && c < this.size[i]); }
  free(cell) { return this.inBounds(cell) && !this.blocked.has(key(cell)) && !this.pieces.has(key(cell)); }
  canPlace(cell, kind) { return this.free(cell) && (this.inventory[kind] || 0) > 0; }
  place(cell, kind, ports, open = true) {
    if (!this.canPlace(cell, kind)) return false;
    this.put(cell, new Piece(kind, ports, TAGS[kind], false, open));
    this.inventory[kind]--;
    return true;
  }
  remove(cell) {
    const piece = this.pieces.get(key(cell));
    if (!piece || piece.fixed) return null;
    this.pieces.delete(key(cell));
    this.inventory[piece.kind] = (this.inventory[piece.kind] || 0) + 1;
    return piece;
  }
  toggleValve(cell) {
    const piece = this.pieces.get(key(cell));
    if (!piece || piece.kind !== VALVE) return null;
    piece.open = !piece.open;
    return piece.open;
  }
}

// výsledok pustenia vody; vzdialenosti sú v dĺžkach buniek od najbližšieho čerpadla
export class Flow {
  constructor() {
    this.arrival = new Map();      // kľúč bunky -> vzdialenosť
    this.leaks = [];               // [bunka, port, vzdialenosť, 'open' | 'size']
    this.tanks = new Map();        // kľúč nádrže -> vzdialenosť
    this.backflows = [];           // [bunka čerpadla, vzdialenosť]
    this.equipStart = new Map();   // index zariadenia -> voda doň prvýkrát vtečie
    this.equipFull = new Map();    // index -> plné, výstupy začnú tiecť
    this.inlets = new Map();       // index -> Set napojených prívodov
    this.unpumpedTanks = new Map();
    this.dryPumps = [];
  }
  unfedInlets(board) {
    const out = [];
    board.equipment.forEach((eq, i) => eq.nozzles.forEach((n, j) => {
      if (n.role === IN && !(this.inlets.get(i) || new Set()).has(j)) out.push([i, j]);
    }));
    return out;
  }
  success(board) {
    return !this.leaks.length && !this.backflows.length && this.tanks.size === board.tanks.length &&
      board.tanks.every(t => this.tanks.has(key(t))) && this.equipFull.size === board.equipment.length &&
      !this.unfedInlets(board).length && !this.dryPumps.length;
  }
}

// prioritný front podľa (vzdialenosť, poradie) – ako heapq s počítadlom v Pythone
class Heap {
  constructor() { this.a = []; }
  get size() { return this.a.length; }
  less(i, j) { const x = this.a[i], y = this.a[j]; return x[0] < y[0] || (x[0] === y[0] && x[1] < y[1]); }
  push(item) {
    const a = this.a;
    a.push(item);
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (!this.less(i, p)) break;
      [a[i], a[p]] = [a[p], a[i]];
      i = p;
    }
  }
  pop() {
    const a = this.a, top = a[0], last = a.pop();
    if (a.length) {
      a[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1, r = l + 1;
        let m = i;
        if (l < a.length && this.less(l, m)) m = l;
        if (r < a.length && this.less(r, m)) m = r;
        if (m === i) break;
        [a[i], a[m]] = [a[m], a[i]];
        i = m;
      }
    }
    return top;
  }
}

function spread(board, sources, stopped = new Set()) {
  const flow = new Flow();
  const hitPumps = new Map();
  const fedPumps = new Set();
  let tie = 0;
  const sourceCells = new Set(sources.map(([c]) => key(c)));
  const queue = new Heap();
  for (const [cell, pumped] of sources) queue.push([0.0, tie++, cell, null, pumped]);

  function expand(cell, port, size, dist, pumped) {
    const nxt = add(cell, port);
    const nk = key(nxt);
    const reach = dist + length(port);
    if (board.equipAt.has(nk)) {
      const found = board.nozzleAt.get(nk + '|' + key(neg(port)));
      if (!found) { flow.leaks.push([cell, port, dist + length(port) / 2, 'open']); return; }
      const [i, j] = found;
      const nozzle = board.equipment[i].nozzles[j];
      if (nozzle.size !== size) { flow.leaks.push([cell, port, dist + length(port) / 2, 'size']); return; }
      if (nozzle.role === IN) {
        if (!flow.inlets.has(i)) flow.inlets.set(i, new Set());
        flow.inlets.get(i).add(j);
        const start = dist + length(port) / 2;
        if (start < (flow.equipStart.has(i) ? flow.equipStart.get(i) : Infinity)) flow.equipStart.set(i, start);
        queue.push([start + EQUIP_FILL_STEPS, tie++, ['eq', i], null, pumped]);
      }
      return;
    }
    const other = board.pieces.get(nk);
    if (!other || !other.hasPort(neg(port))) { flow.leaks.push([cell, port, dist + length(port) / 2, 'open']); return; }
    if (other.size(neg(port)) !== size) { flow.leaks.push([cell, port, dist + length(port) / 2, 'size']); return; }
    if (other.kind === PUMP && !sourceCells.has(nk)) { if (!hitPumps.has(nk)) hitPumps.set(nk, reach); return; }
    if (other.kind === CPUMP && same(neg(port), other.ports[1])) {
      if (stopped.has(nk) && !hitPumps.has(nk)) hitPumps.set(nk, reach);
      return;
    }
    if (other.kind === CHECK && other.tags[indexOfDir(other.ports, neg(port))] === 'out') return;
    if (!flow.arrival.has(nk)) queue.push([reach, tie++, nxt, neg(port), pumped]);
  }

  while (queue.size) {
    let [dist, , node, cameFrom, pumped] = queue.pop();
    if (node[0] === 'eq') {
      const i = node[1];
      if (flow.equipFull.has(i)) continue;
      flow.equipFull.set(i, dist);
      for (const n of board.equipment[i].nozzles) {
        if (n.role !== IN) expand(n.cell, n.port, n.size, dist - length(n.port) / 2, pumped);
      }
      continue;
    }
    const nk = key(node);
    if (flow.arrival.has(nk)) continue;
    const piece = board.pieces.get(nk);
    if (piece.kind === CPUMP) {
      if (stopped.has(nk)) continue;
      fedPumps.add(nk);
      pumped = true;
    }
    flow.arrival.set(nk, dist);
    if (piece.kind === TANK) {
      (pumped ? flow.tanks : flow.unpumpedTanks).set(nk, dist);
      continue;
    }
    for (const port of piece.exits(cameFrom)) expand(node, port, piece.size(port), dist, pumped);
  }
  flow.dryPumps = board.cpumps.filter(p => !fedPumps.has(key(p)) && !stopped.has(key(p)));
  return [flow, hitPumps];
}

export function simulate(board) {
  const sources = board.pumps.map(p => [p, true]).concat(board.sources.map(s => [s, false]));
  const [flow] = spread(board, sources);
  if (board.pumps.length > 1) {
    for (const pump of board.pumps) {
      const [, hit] = spread(board, board.pumps.filter(p => p !== pump).map(p => [p, true]));
      if (hit.has(key(pump))) flow.backflows.push([pump, hit.get(key(pump))]);
    }
  }
  if (board.cpumps.length > 1) {
    for (const pump of board.cpumps) {
      const [, hit] = spread(board, sources, new Set([key(pump)]));
      if (hit.has(key(pump))) flow.backflows.push([pump, hit.get(key(pump))]);
    }
  }
  return flow;
}

// ------------------------------------------------------------------ pravidlá jednej úrovne (game.py)
export const BUILD = 'build', FLOWING = 'flowing', WON = 'won';

export class Game {
  constructor(levelIndex) {
    this.levelIndex = levelIndex;
    this.level = LEVELS[levelIndex];
    this.board = new Board(this.level);
    this.orient = Object.fromEntries(KINDS.map(k => [k, new Orientation(k)]));
    const available = KINDS.filter(k => (this.board.inventory[k] || 0) > 0);
    this.kind = available.length ? available[0] : KINDS[0];
    this.state = BUILD;
    this.flow = null;
    this.time = 0;
    this.endTime = 0;
    this.events = [];                 // [meno, detail] pre zvuky a vibrácie
    this.changed = true;              // dielce alebo voda sa zmenili -> prestavať plochu
    this.message = this.level.hint;
  }

  get ports() { return this.orient[this.kind].ports; }
  get tags() { return TAGS[this.kind]; }
  kindsInLevel() { return KINDS.filter(k => k in this.board.inventory); }

  cycleKind(step) {
    const kinds = this.kindsInLevel();
    if (!kinds.length) return;
    const i = kinds.includes(this.kind) ? kinds.indexOf(this.kind) : 0;
    this.kind = kinds[((i + step) % kinds.length + kinds.length) % kinds.length];
    this.events.push(['select', null]);
  }

  rotate(yaw = 0, tilt = 0) {
    const o = this.orient[this.kind];
    if (yaw) o.stepYaw(yaw);
    if (tilt) o.stepTilt(tilt);
    this.events.push(['rotate', null]);
  }

  editing() {
    if (this.state === WON) return false;
    if (this.state === FLOWING) this.stopWater();
    return true;
  }

  // 'place' | 'edit' | 'fixed' | 'blocked' | 'empty_hand' | 'out'
  cellStatus(cell) {
    const b = this.board;
    if (!b.inBounds(cell)) return 'out';
    const piece = b.pieces.get(key(cell));
    if (piece) return piece.kind === VALVE || !piece.fixed ? 'edit' : 'fixed';
    if (b.blocked.has(key(cell))) return 'blocked';
    return (b.inventory[this.kind] || 0) > 0 ? 'place' : 'empty_hand';
  }

  use(cell) {
    if (!this.editing()) return;
    const b = this.board;
    const piece = b.pieces.get(key(cell));
    if (piece && piece.kind === VALVE) {
      const opened = b.toggleValve(cell);
      this.say(opened ? 'Ventil otvorený.' : 'Ventil zatvorený.');
      this.events.push(['valve', opened]);
      this.changed = true;
      return;
    }
    if (b.place(cell, this.kind, this.ports)) {
      this.events.push(['place', this.kind]);
      this.changed = true;
      if (b.inventory[this.kind] === 0) this.say(`${NAMES[this.kind]}: posledný kus použitý.`);
    } else {
      this.say(!b.free(cell) ? 'Sem sa nedá nič dať.' : `Už nemáš žiadny diel: ${NAMES[this.kind]}.`);
      this.events.push(['fail', null]);
    }
  }

  take(cell) {
    if (!this.editing()) return;
    const piece = this.board.remove(cell);
    if (!piece) { this.events.push(['fail', null]); return; }
    this.kind = piece.kind;
    this.events.push(['remove', piece.kind]);
    this.changed = true;
  }

  toggleWater() {
    if (this.state === FLOWING) { this.stopWater(); this.say('Voda zastavená.'); }
    else if (this.state === BUILD) this.startWater();
  }

  startWater() {
    this.flow = simulate(this.board);
    this.state = FLOWING;
    this.time = 0;
    const f = this.flow;
    const problems = f.leaks.map(l => l[2]).concat(f.backflows.map(b => b[1]));
    const goals = [...f.tanks.values(), ...f.equipFull.values()];
    const times = [...f.arrival.values(), ...problems, ...goals];
    const last = times.length ? Math.max(...times) * STEP_TIME : 0;
    if (problems.length) this.endTime = Math.min(...problems) * STEP_TIME + FAIL_SHOW_TIME;
    else if (f.success(this.board)) this.endTime = Math.max(...goals) * STEP_TIME + TANK_FILL_TIME;
    else this.endTime = last + 1.5;
    this.reportedLeaks = new Set();
    this.reportedTanks = new Set();
    this.say('Voda tečie…');
    this.events.push(['water_start', null]);
    this.changed = true;
  }

  stopWater() {
    this.state = BUILD;
    this.flow = null;
    this.time = 0;
    this.events.push(['water_stop', null]);
    this.changed = true;
  }

  wetCells() {
    if (!this.flow) return new Set();
    const t = this.time / STEP_TIME;
    return new Set([...this.flow.arrival].filter(([, d]) => d <= t).map(([k]) => k));
  }

  // [[bunka, port]] čo práve strieka; voda vtlačená späť do čerpadla strieka z jeho vrchu
  activeLeaks() {
    if (!this.flow) return [];
    const t = this.time / STEP_TIME;
    const out = this.flow.leaks.filter(l => l[2] <= t).map(l => [l[0], l[1]]);
    for (const [c, d] of this.flow.backflows) if (d <= t) out.push([c, [0, 1, 0]]);
    return out;
  }

  problemText() {
    const f = this.flow;
    if (f.backflows.length) return 'Voda tečie späť do čerpadla! Chýba spätná klapka (alebo je otočená).';
    if (f.leaks.some(l => l[3] === 'size')) return 'Únik vody! Nesedí priemer rúr – spoj ich redukciou.';
    if (f.leaks.length) return 'Únik vody! Uzavri alebo napoj všetky voľné konce.';
    return '';
  }

  equipFill(i) {
    if (this.state === WON) return 1;
    if (!this.flow || !this.flow.equipStart.has(i)) return 0;
    const start = this.flow.equipStart.get(i) * STEP_TIME;
    return Math.max(0, Math.min(1, (this.time - start) / (EQUIP_FILL_STEPS * STEP_TIME)));
  }

  sourceFill() {
    if (this.state === WON) return SOURCE_LEFT;
    if (!this.flow || !this.endTime) return 1;
    return 1 - (1 - SOURCE_LEFT) * Math.max(0, Math.min(1, this.time / this.endTime));
  }

  tankFill(cell) {
    if (this.state === WON) return 1;
    if (!this.flow || !this.flow.tanks.has(key(cell))) return 0;
    return Math.max(0, Math.min(1, (this.time - this.flow.tanks.get(key(cell)) * STEP_TIME) / TANK_FILL_TIME));
  }

  update(dt) {
    if (this.state !== FLOWING) return;
    const before = this.wetCells().size;
    this.time += dt;
    if (this.wetCells().size !== before) this.changed = true;
    for (const [c, p] of this.activeLeaks()) {
      const k = key(c) + '|' + key(p);
      if (!this.reportedLeaks.has(k)) {
        this.reportedLeaks.add(k);
        this.say(this.problemText());
        this.events.push(['leak', [c, p]]);
      }
    }
    for (const tk of this.flow.tanks.keys()) {
      const cell = tk.split(',').map(Number);
      if (!this.reportedTanks.has(tk) && this.tankFill(cell) > 0) {
        this.reportedTanks.add(tk);
        this.events.push(['tank', cell]);
      }
    }
    for (const i of this.flow.equipStart.keys()) {
      if (!this.reportedTanks.has('eq' + i) && this.equipFill(i) > 0) {
        this.reportedTanks.add('eq' + i);
        this.events.push(['tank', i]);
      }
    }
    if (this.time >= this.endTime) {
      if (this.flow.success(this.board)) {
        this.state = WON;
        this.say('Hotovo! Všetky nádrže sú plné.');
        this.events.push(['won', null]);
      } else {
        const f = this.flow;
        const missing = this.board.tanks.length - f.tanks.size;
        if (f.leaks.length || f.backflows.length) this.say(this.problemText());
        else if (f.dryPumps.length) this.say('Čerpadlo beží nasucho! Jeho nasávanie (modré) napoj na spodné hrdlo zásobníka.');
        else if (f.unpumpedTanks.size) this.say('Hore voda sama nevytečie – musí ísť cez čerpadlo (do modrého, von zeleným).');
        else if (f.unfedInlets(this.board).length) this.say('Prívod zariadenia (modré hrdlo) nie je napojený.');
        else if (missing) this.say(`Voda nedotiekla do ${missing} nádrž${missing === 1 ? 'e' : 'í'}.`);
        else this.say('Voda nedotiekla do všetkých zariadení.');
        this.events.push(['failed', null]);
        this.stopWater();
      }
    }
  }

  say(text) { this.message = text; }
  partsLeft() { return this.kindsInLevel().map(k => [k, this.board.inventory[k]]); }
}
