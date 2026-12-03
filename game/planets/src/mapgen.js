/**
 * Seeded map generation: planets spread over a unit square, linked into a
 * connected, mostly planar graph. Starting planets sit on opposite ends of the
 * graph diameter.
 */

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function rand() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function orient(a, b, c) {
  return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
}

function segmentsCross(a, b, c, d) {
  const o1 = orient(a, b, c);
  const o2 = orient(a, b, d);
  const o3 = orient(c, d, a);
  const o4 = orient(c, d, b);
  return o1 * o2 < 0 && o3 * o4 < 0;
}

function bfs(adj, from) {
  const dist = new Int32Array(adj.length).fill(-1);
  const queue = [from];
  dist[from] = 0;
  for (let head = 0; head < queue.length; head++) {
    const u = queue[head];
    for (const v of adj[u]) {
      if (dist[v] === -1) {
        dist[v] = dist[u] + 1;
        queue.push(v);
      }
    }
  }
  return dist;
}

function farthest(adj, from) {
  const dist = bfs(adj, from);
  let best = from;
  for (let i = 0; i < dist.length; i++) if (dist[i] > dist[best]) best = i;
  return best;
}

export function generateMap(seed) {
  const rand = mulberry32(seed);
  const n = 18 + Math.floor(rand() * 13); // 18..30 planets -> 18..30 turns
  const points = [];

  // Poisson-ish placement inside a padded square.
  let minDist = 0.18;
  let guard = 0;
  while (points.length < n && guard < 40000) {
    guard += 1;
    const p = { x: 0.07 + rand() * 0.86, y: 0.07 + rand() * 0.86 };
    let ok = true;
    for (const q of points) {
      if (Math.hypot(q.x - p.x, q.y - p.y) < minDist) {
        ok = false;
        break;
      }
    }
    if (ok) points.push(p);
    else if (guard % 500 === 0) minDist *= 0.92;
  }
  while (points.length < n) {
    points.push({ x: 0.07 + rand() * 0.86, y: 0.07 + rand() * 0.86 });
  }

  const adj = Array.from({ length: n }, () => []);
  const edges = [];
  const deg = new Array(n).fill(0);
  const has = new Set();

  const key = (a, b) => (a < b ? a * 1000 + b : b * 1000 + a);

  const crosses = (a, b) => {
    for (const [c, d] of edges) {
      if (c === a || c === b || d === a || d === b) continue;
      if (segmentsCross(points[a], points[b], points[c], points[d])) return true;
    }
    return false;
  };

  const add = (a, b) => {
    adj[a].push(b);
    adj[b].push(a);
    edges.push([a, b]);
    deg[a] += 1;
    deg[b] += 1;
    has.add(key(a, b));
  };

  const pairs = [];
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      pairs.push([i, j, Math.hypot(points[i].x - points[j].x, points[i].y - points[j].y)]);
    }
  }
  pairs.sort((p, q) => p[2] - q[2]);

  // Short non-crossing edges first -> a tidy planar-looking web.
  for (const [i, j] of pairs) {
    if (deg[i] >= 4 || deg[j] >= 4) continue;
    if (crosses(i, j)) continue;
    add(i, j);
  }

  // Make sure the graph is connected.
  let comp = components(adj);
  let guard2 = 0;
  while (comp.count > 1 && guard2 < 500) {
    guard2 += 1;
    const { labels } = comp;
    let best = null;
    let bestD = Infinity;
    for (const [i, j, d] of pairs) {
      if (labels[i] === labels[j]) continue;
      if (d < bestD) {
        bestD = d;
        best = [i, j];
      }
    }
    if (!best) break;
    add(best[0], best[1]);
    comp = components(adj);
  }

  // A few extra links for alternate routes.
  const target = Math.min(200, Math.max(10, Math.round(n * 1.7)));
  let attempts = 0;
  while (edges.length < target && attempts < 4000) {
    attempts += 1;
    const i = Math.floor(rand() * n);
    const j = Math.floor(rand() * n);
    if (i === j || has.has(key(i, j))) continue;
    if (deg[i] >= 5 || deg[j] >= 5) continue;
    if (crosses(i, j)) continue;
    add(i, j);
  }

  const a = farthest(adj, 0);
  const b = farthest(adj, a);
  const start0 = a;
  const start1 = b;

  return { n, points, edges, adj, start0, start1 };
}

function components(adj) {
  const labels = new Int32Array(adj.length).fill(-1);
  let count = 0;
  for (let start = 0; start < adj.length; start++) {
    if (labels[start] !== -1) continue;
    const queue = [start];
    labels[start] = count;
    for (let head = 0; head < queue.length; head++) {
      const u = queue[head];
      for (const v of adj[u]) {
        if (labels[v] === -1) {
          labels[v] = count;
          queue.push(v);
        }
      }
    }
    count += 1;
  }
  return { labels, count };
}
