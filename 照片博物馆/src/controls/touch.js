// Map screen coordinates back into the stage if the phone cannot rotate itself.
export function touchPoint(element, event, rotated) {
  const rect = element.getBoundingClientRect();
  const x = event.clientX - rect.left;
  const y = event.clientY - rect.top;
  return rotated ? { x: y, y: rect.width - x } : { x, y };
}

export function initJoystick(base, { rotated, onMove, onStart }) {
  let pointerId;
  const deadZone = 0.12;

  function setPosition(x, y) {
    base.style.setProperty('--stick-x', `${x}px`);
    base.style.setProperty('--stick-y', `${y}px`);
  }

  function move(event) {
    if (event.pointerId !== pointerId) return;
    const size = base.clientWidth;
    const radius = size * 0.31;
    const point = touchPoint(base, event, rotated());
    const x = (point.x - size / 2) / radius;
    const y = (point.y - size / 2) / radius;
    const length = Math.hypot(x, y);
    const visibleScale = length > 1 ? 1 / length : 1;
    setPosition(x * radius * visibleScale, y * radius * visibleScale);
    const speed = Math.max(0, (Math.min(length, 1) - deadZone) / (1 - deadZone));
    const scale = length ? speed / length : 0;
    onMove(x * scale, y * scale);
  }

  function reset() {
    const id = pointerId;
    pointerId = undefined;
    if (id !== undefined && base.hasPointerCapture(id)) base.releasePointerCapture(id);
    base.classList.remove('held');
    setPosition(0, 0);
    onMove(0, 0);
  }

  base.addEventListener('pointerdown', (event) => {
    if (pointerId !== undefined || event.button !== 0) return;
    pointerId = event.pointerId;
    base.setPointerCapture(pointerId);
    base.classList.add('held');
    onStart();
    move(event);
  });
  base.addEventListener('pointermove', move);
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    base.addEventListener(type, (event) => {
      if (event.pointerId === pointerId) reset();
    });
  }
  return reset;
}
