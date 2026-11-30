// Coral Bay: Underworld - Third-person chase camera
//
// The camera is described on the map: a focus point (x, y), the heading it looks along (yaw, a map
// angle like every other angle in the simulation), and how far behind and above the focus it sits
// (dist, height, in metres). The renderer turns this into the 3D view.

const NORTH = -Math.PI / 2;

function wrap(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function createCamera() {
  return {
    x: 1200,
    y: 800,
    yaw: NORTH,
    dist: 5.4,
    height: 2.9,
    lookHeight: 1.5,
    fov: 60,
    zoom: 1.0,
    shake: 0,
    shakeX: 0,
    shakeY: 0,

    // heading: the vehicle's angle when driving, null on foot. turn: -1..1, the on-foot look input.
    update(dt, targetX, targetY, speed = 0, heading = null, turn = 0) {
      const driving = heading !== null;
      const pace = Math.min(Math.abs(speed) / 18, 1);
      const ease = (rate) => Math.min(1, dt * rate);

      if (driving) {
        // Swing in behind the car; pull back and widen the lens with speed.
        this.yaw += wrap(heading - this.yaw) * ease(3.2);
        this.dist += (6.4 + pace * 2.4 - this.dist) * ease(3);
        this.height += (2.4 + pace * 0.4 - this.height) * ease(3);
        this.lookHeight += (1.2 - this.lookHeight) * ease(3);
        this.fov += (60 + pace * 16 - this.fov) * ease(3);
      } else {
        // On foot the camera stays over the shoulder; A/D turn the view.
        this.yaw += turn * 1.9 * dt;
        this.dist += (5.4 - this.dist) * ease(3);
        this.height += (2.9 - this.height) * ease(3);
        this.lookHeight += (1.5 - this.lookHeight) * ease(3);
        this.fov += (60 - this.fov) * ease(3);
      }
      this.yaw = wrap(this.yaw);
      this.zoom = 1;

      const follow = ease(driving ? 14 : 10);
      this.x += (targetX - this.x) * follow;
      this.y += (targetY - this.y) * follow;

      // Screen shake decay
      if (this.shake > 0) {
        this.shakeX = (Math.random() - 0.5) * this.shake * 2;
        this.shakeY = (Math.random() - 0.5) * this.shake * 2;
        this.shake = Math.max(0, this.shake - dt * 30);
      } else {
        this.shakeX = 0;
        this.shakeY = 0;
      }
    },

    addShake(amount) {
      this.shake = Math.min(25, this.shake + amount);
    },
  };
}
