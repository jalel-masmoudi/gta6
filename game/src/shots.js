// Coral Bay: Underworld - Deterministic Screenshot Scenes & Autopilot Staging
//
// Every position here is on the map (see city.js): cars sit in a lane of a road, people on a road
// or a pavement, never inside a building's footprint.

const NORTH = -Math.PI / 2;
const SOUTH = Math.PI / 2;
const EAST = 0;

// Points the chase camera: `yaw` is the heading it looks along, from `dist` metres behind the
// focus (x, y) and `height` metres up.
function frameShot(camera, x, y, yaw, dist, height, fov = 60, lookHeight = 1.3) {
  Object.assign(camera, { x, y, yaw, dist, height, fov, lookHeight });
}

function person(id, x, y, angle, shirt, skin) {
  return { id, x, y, angle, spec: { shirt, skin, speed: 2 }, animStep: 0 };
}

export function stageShot(name, state) {
  const { player, fleet, combat, pedestrians, police, missions, camera } = state;

  if (name === '1-city-cruise' || name === 'start' || name === '1') {
    // Shot 1: Sunset cruise in the Venom GT down the Ocean Promenade
    player.cash = 32500;
    player.health = 100;
    player.armor = 100;

    // Spawn Venom GT on the ocean side of the road, overtaking, and place player in it
    const car = fleet.spawn('venom', 565, 1400, SOUTH, false);
    car.speed = 15.5;
    car.nitro = 75;
    player.enterCar(car);
    player.angle = SOUTH;

    // Behind the car, turned toward the sun going down over the ocean
    frameShot(camera, 565, 1400, SOUTH + 0.42, 7.6, 2.3, 62, 1.2);

    // The car being overtaken, and oncoming traffic further down the road
    const slower = fleet.spawn('stallion', 635, 1570, SOUTH, false);
    slower.speed = 8.0;
    const oncoming = fleet.spawn('vindicator', 565, 2080, NORTH, false);
    oncoming.speed = 12.0;

    // Pedestrians on the boardwalk and the pavement
    pedestrians.pedestrians.push(
      person('p1', 505, 1480, SOUTH, '#ff6b6b', '#f8d7da'),
      person('p2', 512, 1560, NORTH, '#48dbfb', '#ffeaa7'),
      person('p3', 682, 1520, NORTH, '#f368e0', '#fab1a0')
    );

    // Nitro flame at the exhausts
    for (let k = 0; k < 6; k++) combat.spawnParticle('nitro', 565, 1352 - k * 9, 1);

    // Mission setup
    missions.startMission(1); // High-Octane Repo
    missions.setDialogue('Rico Cruz', 'Floor it Jax, the highway is clear ahead! Deliver the Venom to the Marina!', 10);
  } else if (name === '2-foot-combat' || name === 'play' || name === '2') {
    // Shot 2: On-foot shootout on Neon Palms avenue
    player.x = 2990;
    player.y = 1010;
    player.angle = NORTH + 0.06;
    player.cash = 45200;
    player.health = 85;
    player.armor = 65;
    player.selectedWeaponIndex = 3; // Titan Assault Rifle
    player.isAttacking = true;
    player.attackTimer = 0.15;

    frameShot(camera, 2990, 1010, NORTH + 0.3, 6.0, 2.7, 58, 1.4);

    // Armed enemies up the street, caught mid-burst
    combat.spawnEnemy(2975, 800, 'rifle');
    combat.spawnEnemy(3045, 850, 'smg');
    combat.spawnEnemy(3015, 730, 'pistol');
    combat.enemies[0].angle = SOUTH;
    combat.enemies[1].angle = SOUTH + 0.3;
    combat.enemies[2].angle = SOUTH;
    combat.enemies[0].health = 38;
    for (const en of combat.enemies) en.shootTimer = 0.03;

    // Bullets & tracers in flight
    combat.spawnBullet({ x: 2992, y: 930, angle: NORTH + 0.02, speed: 38, damage: 48, range: 400, owner: 'player', color: '#ff453a' });
    combat.spawnBullet({ x: 3035, y: 905, angle: SOUTH + 0.25, speed: 26, damage: 18, range: 350, owner: 'enemy', color: '#ffd60a' });

    // Sparks & blood particles
    combat.spawnParticle('spark', 3050, 960, 8);
    combat.spawnParticle('blood', 2975, 800, 6);

    // Parked getaway car at the kerb
    fleet.spawn('vindicator', 3040, 960, NORTH, false);

    // Mission setup
    missions.startMission(2); // Warehouse Strike
    missions.setDialogue('Selena Vance', 'Keep your head down Jax! Take out those syndicate enforcers!', 10);
  } else if (name === '3-police-chase' || name === 'end' || name === '3') {
    // Shot 3: Intense 3-Star Police Pursuit
    player.cash = 68400;
    player.health = 90;
    player.armor = 80;

    // Player Muscle Car drifting
    const muscle = fleet.spawn('vindicator', 2225, 2200, SOUTH + 0.2, false);
    muscle.speed = 13.8;
    muscle.steerAngle = 0.03;
    muscle.isDrifting = true;
    player.enterCar(muscle);
    player.angle = muscle.angle;

    // Low, ahead of the car, looking back up the road at the pursuit
    frameShot(camera, 2225, 2200, NORTH + 0.42, 6.4, 1.5, 56, 1.0);

    // Police Cruisers flanking with sirens
    const cop1 = fleet.spawn('interceptor', 2180, 2030, SOUTH + 0.05, true);
    cop1.speed = 14.5;
    cop1.sirenOn = true;

    const cop2 = fleet.spawn('interceptor', 2245, 1930, SOUTH - 0.08, true);
    cop2.speed = 15.0;
    cop2.sirenOn = true;

    // Wanted Level 3 Stars
    police.setWantedLevel(3);

    // Particles: Skid marks & tire smoke
    for (let k = 1; k <= 6; k++) combat.spawnParticle('skid', 2225 + k * 5, 2200 - k * 26, 1);
    combat.spawnParticle('smoke', 2232, 2160, 4);

    missions.setDialogue('CBPD Dispatch', 'All units on Central Way, suspect is in a black muscle car! Box him in!', 10);
  } else if (name === '4-mission-heist' || name === '4') {
    // Shot 4: The Grand Marina Heist Escapade
    player.cash = 108500;
    player.health = 95;
    player.armor = 90;

    // Heavy Titan Cargo transport van, eastbound past the Yacht Club
    const cargo = fleet.spawn('cargo', 3440, 1935, EAST, false);
    cargo.speed = 10.5;
    cargo.nitro = 85;
    player.enterCar(cargo);
    player.angle = EAST;

    frameShot(camera, 3440, 1935, EAST + 0.2, 9.5, 3.2, 60, 1.6);

    // Police roadblock across the road ahead
    const block1 = fleet.spawn('interceptor', 3700, 1925, SOUTH - 0.35, true);
    block1.sirenOn = true;
    const block2 = fleet.spawn('interceptor', 3690, 1870, NORTH + 0.5, true);
    block2.sirenOn = true;

    // Loot spilling out behind the van
    pedestrians.cashPickups.push(
      { x: 3360, y: 1940, amount: 5000, timer: 0 },
      { x: 3330, y: 1915, amount: 5000, timer: 0 },
      { x: 3385, y: 1900, amount: 5000, timer: 0 }
    );

    // Particles
    for (let k = 0; k < 6; k++) combat.spawnParticle('nitro', 3385 - k * 9, 1935, 1);
    combat.spawnParticle('spark', 3670, 1900, 5);

    // The Grand Marina Heist, played forward to the getaway: vault reached, guards down
    missions.startMission(3);
    missions.update(0, { x: 3600, y: 1900 });
    for (const guard of combat.enemies) guard.isDead = true;
    missions.update(0, player);
    combat.enemies.length = 0;
    missions.setDialogue('Rico & Selena', 'You got the bearer bonds! CBPD has the bridge blocked, push through!', 10);
  }
}
