/**
 * Bộ tạo nhạc chờ "tút... tút..." (440Hz + 480Hz) bằng Web Audio API khi người bệnh đang chờ bác sĩ nghe máy.
 */
let audioCtx = null;
let ringbackTimer = null;
let unlocked = false;

function getCtx() {
  if (typeof window === 'undefined') return null;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  if (!audioCtx) audioCtx = new AC();
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().then(() => { unlocked = true; }).catch(() => {});
  } else {
    unlocked = true;
  }
  return audioCtx;
}

function playRingbackBurst() {
  const c = getCtx();
  if (!c || c.state !== 'running') return;
  const now = c.currentTime;
  const gain = c.createGain();
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(0.11, now + 0.03);
  gain.gain.setValueAtTime(0.11, now + 0.85);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.92);
  gain.connect(c.destination);

  for (const freq of [440, 480]) {
    const osc = c.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    osc.connect(gain);
    osc.start(now);
    osc.stop(now + 0.95);
  }
}

export function startRingbackTone() {
  stopRingbackTone();
  const unlock = () => {
    getCtx();
  };
  if (!unlocked) {
    window.addEventListener('pointerdown', unlock, { once: true, passive: true });
    window.addEventListener('touchstart', unlock, { once: true, passive: true });
  }
  playRingbackBurst();
  ringbackTimer = setInterval(playRingbackBurst, 3000);
}

export function stopRingbackTone() {
  if (ringbackTimer) {
    clearInterval(ringbackTimer);
    ringbackTimer = null;
  }
}

export function unlockRingbackAudio() {
  getCtx();
}
