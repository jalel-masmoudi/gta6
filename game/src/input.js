// Coral Bay: Underworld - Input Controller & Keyboard/Mouse Mapper

// pick(screenX, screenY, viewW, viewH) returns where the mouse ray meets the street, on the map.
export function createInput(canvas, camera, pick) {
  const keys = {};
  let mouseScreenX = 0;
  let mouseScreenY = 0;
  let mouseDown = false;
  let rightMouseDown = false;
  let attackOnHold = false;
  let enterVehiclePressed = false;
  let nextWeaponPressed = false;
  let radioPressed = false;
  let pausePressed = false;
  let selectedWeaponIndex = undefined;

  window.addEventListener('keydown', (e) => {
    keys[e.code] = true;

    if (e.code === 'KeyE' || e.code === 'KeyF' || e.code === 'Enter') {
      enterVehiclePressed = true;
    }
    if (e.code === 'KeyQ') {
      nextWeaponPressed = true;
    }
    if (e.code === 'KeyR') {
      radioPressed = true;
    }
    if (e.code === 'Escape' || e.code === 'Tab') {
      pausePressed = true;
      e.preventDefault();
    }
    if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
    if (e.code === 'Digit1') selectedWeaponIndex = 0;
    if (e.code === 'Digit2') selectedWeaponIndex = 1;
    if (e.code === 'Digit3') selectedWeaponIndex = 2;
    if (e.code === 'Digit4') selectedWeaponIndex = 3;
  });

  window.addEventListener('keyup', (e) => {
    keys[e.code] = false;
  });

  // Keys held when the window loses focus never get their keyup.
  window.addEventListener('blur', () => {
    for (const code of Object.keys(keys)) keys[code] = false;
    mouseDown = false;
    rightMouseDown = false;
  });

  function trackMouse(e) {
    const rect = canvas.getBoundingClientRect();
    mouseScreenX = e.clientX - rect.left;
    mouseScreenY = e.clientY - rect.top;
  }

  canvas.addEventListener('mousemove', trackMouse);

  canvas.addEventListener('mousedown', (e) => {
    trackMouse(e);
    if (e.button === 0) mouseDown = true;
    if (e.button === 2) rightMouseDown = true;
  });

  window.addEventListener('mouseup', (e) => {
    if (e.button === 0) mouseDown = false;
    if (e.button === 2) rightMouseDown = false;
  });

  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  // Reads the controls and clears the one-press triggers; call it once per simulation step.
  function poll(player, viewW, viewH) {
    const forward = (keys['KeyW'] || keys['ArrowUp'] ? 1 : 0) - (keys['KeyS'] || keys['ArrowDown'] ? 1 : 0);
    const turn = (keys['KeyD'] || keys['ArrowRight'] ? 1 : 0) - (keys['KeyA'] || keys['ArrowLeft'] ? 1 : 0);

    // On foot: W/S walk along the camera's heading, A/D turn the view.
    const moveX = Math.cos(camera.yaw) * forward;
    const moveY = Math.sin(camera.yaw) * forward;

    // While a mouse button is held the player turns to the spot on the street under the cursor.
    // Otherwise they face the way they walk or, standing still, stay as they are.
    let aimAngle = forward === 0 ? player.angle : Math.atan2(moveY, moveX);
    if ((mouseDown || rightMouseDown) && pick) {
      const hit = pick(mouseScreenX, mouseScreenY, viewW, viewH);
      if (hit) {
        aimAngle = hit.x === null ? Math.atan2(hit.dirY, hit.dirX) : Math.atan2(hit.y - player.y, hit.x - player.x);
      }
    }

    // Vehicle Driving Controls
    const throttle = forward;
    const steer = turn;
    const handbrake = Boolean(keys['Space']);

    const sprint = keys['ShiftLeft'] || keys['ShiftRight'] || false;
    const nitro = sprint; // In vehicle, Shift activates nitro!
    const attackDown = mouseDown || Boolean(keys['Space']);
    if (!attackDown) attackOnHold = false;
    const attack = !attackOnHold && (mouseDown || (Boolean(keys['Space']) && !player.inVehicle));
    const aiming = rightMouseDown;

    const result = {
      moveX,
      moveY,
      turn,
      aimAngle,
      aiming,
      sprint,
      attack,
      throttle,
      steer,
      handbrake,
      nitro,
      enterVehicle: enterVehiclePressed,
      nextWeapon: nextWeaponPressed,
      weaponIndex: selectedWeaponIndex,
      radio: radioPressed,
    };

    // Reset single-press triggers
    enterVehiclePressed = false;
    nextWeaponPressed = false;
    radioPressed = false;
    selectedWeaponIndex = undefined;

    return result;
  }

  // Whether pause was pressed since the last call; read once per frame, also while paused.
  function takePause() {
    const pressed = pausePressed;
    pausePressed = false;
    return pressed;
  }

  // The press that just started the game or a new life must not also fire the weapon:
  // attack stays off until that key or button is let go.
  function holdAttack() {
    attackOnHold = true;
  }

  return {
    poll,
    takePause,
    holdAttack,
  };
}
