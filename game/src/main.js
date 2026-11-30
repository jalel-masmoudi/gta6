// Coral Bay: Underworld - Main Game Loop, Boot & State Machine
import { GAME_TITLE, STEP, MAX_FRAME } from './config.js';
import { createCamera } from './camera.js';
import { createCity } from './city.js';
import { createFleet } from './vehicles.js';
import { createPlayer } from './player.js';
import { createTraffic } from './traffic.js';
import { createPedestrians } from './pedestrians.js';
import { createPolice } from './police.js';
import { createCombat } from './combat.js';
import { createMissionManager } from './missions.js';
import { createAudio } from './audio.js';
import { createHUD } from './hud.js';
import { createSaveSystem } from './save.js';
import { createInput } from './input.js';
import { createRenderer } from './renderer.js';
import { stageShot } from './shots.js';

const SCREEN_TITLE = 'title';
const SCREEN_PLAY = 'play';
const SCREEN_PAUSED = 'paused';
const GAME_VERSION = '1.0.0';

// The 3D world is drawn on #game; the HUD, menus and overlays on #hud above it.
const canvas = document.getElementById('game');
const hudCanvas = document.getElementById('hud');
const hudCtx = hudCanvas.getContext('2d');
const statusElem = document.getElementById('status');

// Check Query Parameters for Deterministic Screenshots (?shot=...)
const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');

// Setup Canvas Size (the renderer sizes the 3D canvas to match)
function resizeCanvas() {
  hudCanvas.width = window.innerWidth || 1280;
  hudCanvas.height = window.innerHeight || 720;
}
window.addEventListener('resize', resizeCanvas);
resizeCanvas();

// Instantiate Engine Subsystems
const camera = createCamera();
const city = createCity();
const fleet = createFleet();
const player = createPlayer(620, 850);
const traffic = createTraffic(fleet, city);
const pedestrians = createPedestrians(city);
const police = createPolice(fleet, city);
const combat = createCombat();
const missions = createMissionManager(combat, fleet, police);
const audio = createAudio();
const hud = createHUD();
const saveSystem = createSaveSystem();
const renderer = startRenderer();
const input = createInput(canvas, camera, renderer.pick);

// The world is drawn with WebGL. Where the browser has none, say so instead of showing a blank page.
function startRenderer() {
  try {
    return createRenderer(canvas, { still: Boolean(shotName) });
  } catch (error) {
    hudCtx.fillStyle = '#0b0f17';
    hudCtx.fillRect(0, 0, hudCanvas.width, hudCanvas.height);
    hudCtx.textAlign = 'center';
    hudCtx.fillStyle = '#ffffff';
    hudCtx.font = 'bold 24px sans-serif';
    hudCtx.fillText('Coral Bay needs 3D graphics (WebGL 2)', hudCanvas.width / 2, hudCanvas.height / 2 - 12);
    hudCtx.fillStyle = '#94a3b8';
    hudCtx.font = '16px sans-serif';
    hudCtx.fillText('Turn on hardware acceleration in your browser settings, or try another browser.', hudCanvas.width / 2, hudCanvas.height / 2 + 20);
    if (statusElem) statusElem.textContent = 'This game needs WebGL 2, which this browser does not provide.';
    throw error;
  }
}

const gameState = {
  player,
  city,
  fleet,
  combat,
  pedestrians,
  police,
  missions,
  audio,
  camera,
};

function paint() {
  renderer.render(gameState, camera, hudCanvas.width, hudCanvas.height);
  hudCtx.clearRect(0, 0, hudCanvas.width, hudCanvas.height);
  hud.render(hudCtx, hudCanvas.width, hudCanvas.height, gameState);
}

function runScreenshotMode(name) {
  stageShot(name, gameState);

  let frameCount = 0;
  function paintShot() {
    paint();
    frameCount++;
    if (frameCount < 3) {
      requestAnimationFrame(paintShot);
    } else {
      window.__shotReady = true;
    }
  }
  requestAnimationFrame(paintShot);
}

function runInteractiveGame() {
  let screen = SCREEN_TITLE;
  let accumulator = 0;
  let lastTime = performance.now();
  let titlePanTimer = 0;

  // Try loading save data
  const savedData = saveSystem.load();
  if (savedData) {
    missions.loadProgress(savedData.missions?.completedMissions);
  }

  function startNewGame() {
    audio.init();
    screen = SCREEN_PLAY;
    input.holdAttack();
    // Cut from the aerial view to the player; the camera then swoops down behind them.
    camera.x = player.x;
    camera.y = player.y;
    camera.yaw = -Math.PI / 2; // Looking north, up the promenade
    player.angle = camera.yaw;
    missions.startMission(0);
    announce('Welcome to Coral Bay. Move with WASD, attack with Click/Space, enter cars with E.');
  }

  function announce(msg) {
    if (statusElem) statusElem.textContent = msg;
  }

  function updateGame(dt, currentInput) {
    // If Busted or Wasted, handle timers
    if (police.isBusted) {
      if (currentInput.attack || currentInput.enterVehicle) {
        police.clearBusted();
        player.respawn(640, 850);
        police.setWantedLevel(0);
        input.holdAttack();
      }
      return;
    }

    if (player.isDead) {
      if (currentInput.attack || currentInput.enterVehicle) {
        player.respawn(640, 850);
        police.setWantedLevel(0);
        input.holdAttack();
      }
      return;
    }

    // Toggle radio
    if (currentInput.radio && player.inVehicle) {
      const station = audio.cycleRadio();
      missions.setDialogue('RADIO', `Tuned to ${station.name} (${station.genre})`, 3.0);
    }

    // Player Update
    player.update(
      dt,
      currentInput,
      city,
      fleet,
      (bullet) => {
        combat.spawnBullet(bullet);
        if (bullet.owner === 'player' && Math.random() < 0.25) {
          police.addCrime(25); // Discharging firearms alerts police
        }
      },
      (p) => combat.handleMelee(p, pedestrians, combat.enemies, fleet, audio.playSound),
      audio.playSound
    );

    // Fleet Vehicles Update
    for (let i = fleet.vehicles.length - 1; i >= 0; i--) {
      const veh = fleet.vehicles[i];
      if (veh.isPlayerVehicle) {
        veh.update(dt, currentInput, city, fleet.vehicles, combat.spawnParticle, audio.playSound);
      }
    }

    // Traffic Simulation Update
    traffic.update(dt, player, combat.spawnParticle, audio.playSound);

    // Pedestrians Update
    pedestrians.update(dt, player, fleet, audio.playSound, combat.spawnParticle);

    // Police & Wanted System Update
    police.update(dt, player, combat.spawnBullet, combat.spawnParticle, audio.playSound);

    // Combat & Projectiles Update
    combat.update(dt, player, city, fleet, pedestrians, police, audio.playSound, camera);

    // Story Missions Update
    missions.update(dt, player, audio.playSound);

    // Chase camera: behind the car when driving, over the shoulder on foot
    const driving = player.inVehicle && player.vehicle;
    const targetX = driving ? player.vehicle.x : player.x;
    const targetY = driving ? player.vehicle.y : player.y;
    const speed = driving ? Math.abs(player.vehicle.speed) : player.speed;
    camera.update(dt, targetX, targetY, speed, driving ? player.vehicle.angle : null, currentInput.turn);

    // Audio Continuous Synths
    if (driving) {
      audio.updateEngine(player.vehicle.speed, player.vehicle.spec.maxSpeed, true);
      audio.updateRadio(dt, true);
    } else {
      audio.updateEngine(0, 10, false);
    }
    audio.updateSirens(police.policeVehicles.length);
  }

  function renderTitleScreen(ctx, width, height) {
    // Slow aerial orbit around the skyline, starting out over the ocean
    titlePanTimer += 0.0012;
    camera.x = 2300;
    camera.y = 2300;
    camera.yaw = titlePanTimer - 0.35;
    camera.dist = 150;
    camera.height = 58;
    camera.lookHeight = 22;
    camera.fov = 48;

    renderer.render(gameState, camera, width, height);

    // Dim the skyline, most of all behind the lettering, so the text reads over it
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = 'rgba(8, 10, 20, 0.3)';
    ctx.fillRect(0, 0, width, height);
    const band = ctx.createLinearGradient(0, height / 2 - 230, 0, height / 2 + 230);
    band.addColorStop(0, 'rgba(8, 10, 20, 0)');
    band.addColorStop(0.3, 'rgba(8, 10, 20, 0.62)');
    band.addColorStop(0.78, 'rgba(8, 10, 20, 0.62)');
    band.addColorStop(1, 'rgba(8, 10, 20, 0)');
    ctx.fillStyle = band;
    ctx.fillRect(0, height / 2 - 230, width, 460);

    // Stylized Logo
    ctx.save();
    ctx.textAlign = 'center';
    ctx.font = '900 68px sans-serif';
    ctx.fillStyle = '#ff7b54';
    ctx.shadowColor = '#ea0599';
    ctx.shadowBlur = 25;
    ctx.fillText('CORAL BAY', width / 2, height / 2 - 80);

    ctx.font = 'bold 36px sans-serif';
    ctx.fillStyle = '#00f5d4';
    ctx.shadowColor = '#00f5d4';
    ctx.shadowBlur = 15;
    ctx.fillText('UNDERWORLD', width / 2, height / 2 - 25);
    ctx.restore();

    // Start Button Prompt
    const pulse = 0.75 + Math.sin(Date.now() * 0.006) * 0.25;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.font = 'bold 22px sans-serif';
    ctx.fillStyle = `rgba(255, 255, 255, ${pulse})`;
    ctx.fillText('PRESS SPACE OR CLICK TO PLAY', width / 2, height / 2 + 55);

    // Controls summary
    ctx.font = '14px sans-serif';
    ctx.fillStyle = '#cbd5e1';
    ctx.fillText('W/S: Walk / Drive  |  A/D: Turn / Steer  |  Mouse: Aim  |  Click: Shoot/Punch  |  Shift: Sprint / Nitro  |  E/F: Steal Car  |  1-4: Weapons', width / 2, height / 2 + 105);
    ctx.fillText('City of Coral Bay • Open World • Missions • Police Pursuits • 100% Offline', width / 2, height / 2 + 130);
    ctx.restore();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - lastTime) / 1000, MAX_FRAME);
    lastTime = now;
    const width = hudCanvas.width;
    const height = hudCanvas.height;

    if (screen === SCREEN_TITLE) {
      const menuInput = input.poll(player, width, height);
      input.takePause();
      // Time spent on the title screen is not owed to the simulation: without this the game
      // would fast-forward through it on the first frame of play.
      accumulator = 0;
      if (!(menuInput.attack || menuInput.enterVehicle || menuInput.throttle)) {
        renderTitleScreen(hudCtx, width, height);
        return;
      }
      startNewGame();
    }

    if (input.takePause()) {
      screen = screen === SCREEN_PLAY ? SCREEN_PAUSED : SCREEN_PLAY;
    }

    if (screen === SCREEN_PLAY) {
      // Input is read once per simulation step, so a key press acts exactly once
      // whether a frame runs several steps or none.
      while (accumulator >= STEP) {
        updateGame(STEP, input.poll(player, width, height));
        accumulator -= STEP;
      }
    } else {
      // Paused: time does not pile up, and keys pressed meanwhile are dropped
      accumulator = 0;
      input.poll(player, width, height);
    }

    // Render 3D World & HUD
    paint();

    if (screen === SCREEN_PAUSED) {
      const ctx = hudCtx;
      ctx.fillStyle = 'rgba(0, 0, 0, 0.65)';
      ctx.fillRect(0, 0, width, height);
      ctx.font = 'bold 48px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffffff';
      ctx.fillText('GAME PAUSED', width / 2, height / 2 - 20);
      ctx.font = '18px sans-serif';
      ctx.fillStyle = '#94a3b8';
      ctx.fillText('Press ESC or TAB to Resume', width / 2, height / 2 + 25);
    }
  }

  requestAnimationFrame(frame);
}

if (shotName) {
  runScreenshotMode(shotName);
} else {
  runInteractiveGame();
}
