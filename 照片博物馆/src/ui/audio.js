// Original ambient chords synthesized locally with Web Audio.
const chords = [[130.81, 196, 261.63, 329.63], [110, 164.81, 220, 261.63],
  [87.31, 130.81, 174.61, 220], [98, 146.83, 196, 246.94]];

export function initAudio(button) {
  let context;
  let master;
  let timer;
  let nextChord = 0;
  let enabled = localStorage.getItem('ze-lab-music') === 'true';

  function update() {
    button.textContent = enabled ? '音乐 · 开' : '音乐 · 关';
    button.setAttribute('aria-pressed', String(enabled));
  }

  function playChord() {
    const now = context.currentTime;
    for (const frequency of chords[nextChord]) {
      const tone = context.createOscillator();
      const envelope = context.createGain();
      tone.type = 'sine';
      tone.frequency.value = frequency;
      tone.connect(envelope).connect(master);
      envelope.gain.setValueAtTime(0, now);
      envelope.gain.linearRampToValueAtTime(0.045, now + 2.4);
      envelope.gain.setValueAtTime(0.045, now + 4);
      envelope.gain.linearRampToValueAtTime(0, now + 7);
      tone.start(now);
      tone.stop(now + 7);
    }
    nextChord = (nextChord + 1) % chords.length;
  }

  async function sync() {
    if (!enabled) {
      window.clearInterval(timer);
      timer = undefined;
      if (master) master.gain.setTargetAtTime(0, context.currentTime, 0.15);
      return;
    }
    if (!context) {
      context = new AudioContext();
      master = context.createGain();
      master.connect(context.destination);
    }
    await context.resume();
    if (!enabled || timer) return;
    master.gain.setTargetAtTime(0.4, context.currentTime, 0.2);
    playChord();
    timer = window.setInterval(playChord, 6200);
  }

  function applyAudio() {
    sync().catch(() => {
      enabled = false;
      localStorage.setItem('ze-lab-music', 'false');
      update();
    });
  }

  document.addEventListener('click', (event) => {
    if (event.target !== button && enabled) applyAudio();
  }, { once: true });
  button.addEventListener('click', () => {
    enabled = !enabled;
    localStorage.setItem('ze-lab-music', String(enabled));
    update();
    applyAudio();
  });
  update();
}
