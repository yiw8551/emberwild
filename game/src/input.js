// Emberwild — keyboard + mouse input. Tracks held keys and mouse position
// in world coordinates; the game loop reads this, it never acts on its own.
export function createInput(canvas) {
  const input = {
    keys: new Set(),
    mouseX: 640, mouseY: 400, mouseWorldX: 0, mouseWorldY: 0,
    clicked: false, clickX: 0, clickY: 0,
    pressed: new Set(), // keys pressed since last consume
  };

  window.addEventListener('keydown', (e) => {
    if (e.repeat) return;
    input.keys.add(e.key.toLowerCase());
    input.pressed.add(e.key.toLowerCase());
    if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(e.key.toLowerCase())) e.preventDefault();
  });
  window.addEventListener('keyup', (e) => input.keys.delete(e.key.toLowerCase()));
  canvas.addEventListener('mousemove', (e) => {
    const r = canvas.getBoundingClientRect();
    input.mouseX = e.clientX - r.left;
    input.mouseY = e.clientY - r.top;
  });
  canvas.addEventListener('mousedown', (e) => {
    const r = canvas.getBoundingClientRect();
    input.clicked = true;
    input.clickX = e.clientX - r.left;
    input.clickY = e.clientY - r.top;
    input.mouseX = input.clickX;
    input.mouseY = input.clickY;
  });
  window.addEventListener('blur', () => { input.keys.clear(); });

  input.consumePressed = (key) => {
    const k = key.toLowerCase();
    if (input.pressed.has(k)) { input.pressed.delete(k); return true; }
    return false;
  };
  input.consumeClick = () => {
    if (input.clicked) { input.clicked = false; return { x: input.clickX, y: input.clickY }; }
    return null;
  };
  input.clearTransient = () => { input.pressed.clear(); input.clicked = false; };
  return input;
}

export function moveVector(input) {
  let x = 0, y = 0;
  if (input.keys.has('a') || input.keys.has('arrowleft')) x -= 1;
  if (input.keys.has('d') || input.keys.has('arrowright')) x += 1;
  if (input.keys.has('w') || input.keys.has('arrowup')) y -= 1;
  if (input.keys.has('s') || input.keys.has('arrowdown')) y += 1;
  if (x && y) { x *= 0.7071; y *= 0.7071; }
  return { x, y };
}
