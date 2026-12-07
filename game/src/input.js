// Golden Boot FC — input.js
// Keyboard and mouse state, kept separate from the game so the match
// logic never reads the DOM directly. WASD or arrows move, Space passes,
// X (or K) shoots — hold it to charge power — Shift sprints, Q switches
// the controlled player, and the mouse drives every menu.

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.pressed = new Set(); // keys pressed since the last frame
    this.mouse = { x: 0, y: 0, clicked: false, down: false };
    this.shootHeldSeconds = 0;
    this.shootCharging = false;

    window.addEventListener('keydown', (event) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' ', 'Tab'].includes(event.key)) {
        event.preventDefault();
      }
      if (!event.repeat) this.pressed.add(event.key.toLowerCase());
      this.keys.add(event.key.toLowerCase());
    });
    window.addEventListener('keyup', (event) => {
      this.keys.delete(event.key.toLowerCase());
    });
    canvas.addEventListener('mousemove', (event) => {
      const rect = canvas.getBoundingClientRect();
      this.mouse.x = (event.clientX - rect.left) * (canvas.width / rect.width);
      this.mouse.y = (event.clientY - rect.top) * (canvas.height / rect.height);
    });
    canvas.addEventListener('mousedown', (event) => {
      this.mouse.down = true;
      this.mouse.clicked = true;
      const rect = canvas.getBoundingClientRect();
      this.mouse.x = (event.clientX - rect.left) * (canvas.width / rect.width);
      this.mouse.y = (event.clientY - rect.top) * (canvas.height / rect.height);
      event.preventDefault();
    });
    window.addEventListener('mouseup', () => {
      this.mouse.down = false;
    });
    window.addEventListener('blur', () => {
      this.keys.clear();
      this.pressed.clear();
      this.shootCharging = false;
      this.shootHeldSeconds = 0;
    });
  }

  isDown(...keys) {
    return keys.some((k) => this.keys.has(k));
  }

  wasPressed(...keys) {
    return keys.some((k) => this.pressed.has(k));
  }

  // Movement vector from WASD or the arrow keys, normalised.
  moveVector() {
    let x = 0;
    let y = 0;
    if (this.isDown('a', 'arrowleft')) x -= 1;
    if (this.isDown('d', 'arrowright')) x += 1;
    if (this.isDown('w', 'arrowup')) y -= 1;
    if (this.isDown('s', 'arrowdown')) y += 1;
    if (x !== 0 && y !== 0) {
      const inv = 1 / Math.sqrt(2);
      x *= inv;
      y *= inv;
    }
    return { x, y };
  }

  get sprinting() {
    return this.isDown('shift');
  }

  get passPressed() {
    return this.wasPressed(' ');
  }

  get shootKeyDown() {
    return this.isDown('x', 'k');
  }

  get switchPressed() {
    return this.wasPressed('q', 'tab');
  }

  // Call once per frame after the game has read the inputs.
  endFrame(dt) {
    if (this.shootKeyDown) {
      if (!this.shootCharging) {
        this.shootCharging = true;
        this.shootHeldSeconds = 0;
      }
      this.shootHeldSeconds = Math.min(this.shootHeldSeconds + dt, 1);
    } else if (this.shootCharging) {
      // Released this frame: the game reads shootPower before endFrame
      // clears it, so keep the value until the next frame starts.
      this.shootCharging = false;
      this.shootJustReleased = true;
      this.shootReleasedPower = Math.max(0.25, this.shootHeldSeconds);
    } else {
      this.shootJustReleased = false;
    }
    this.pressed.clear();
    this.mouse.clicked = false;
  }

  consumeShootRelease() {
    if (this.shootJustReleased) {
      this.shootJustReleased = false;
      return this.shootReleasedPower;
    }
    return null;
  }
}
