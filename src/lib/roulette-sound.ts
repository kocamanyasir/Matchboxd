/**
 * Web Audio API ile harici ses dosyası gerektirmeden altıpatlar (revolver)
 * ateşleme ve boş şarjör tıklama sesleri üretir.
 */

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;

  if (!sharedAudioCtx || sharedAudioCtx.state === "closed") {
    sharedAudioCtx = new AudioCtx();
  }
  if (sharedAudioCtx.state === "suspended") {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

function createNoiseBuffer(ctx: AudioContext, durationSec: number): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const length = Math.max(1, Math.floor(sampleRate * durationSec));
  const buffer = ctx.createBuffer(1, length, sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  return buffer;
}

/**
 * Sinematik altıpatlar ateşleme sesi:
 * 1) Horoz / mekanizma tıkı (0-30ms)
 * 2) Patlama darbesi + bas vuruşu + yankı sönümü (30-380ms)
 */
export function playRevolverShotSound(): void {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime;

    // 1. Kısa metalik horoz tıkı
    const clickSource = ctx.createBufferSource();
    clickSource.buffer = createNoiseBuffer(ctx, 0.03);
    const clickFilter = ctx.createBiquadFilter();
    clickFilter.type = "bandpass";
    clickFilter.frequency.setValueAtTime(2800, now);
    clickFilter.Q.setValueAtTime(4, now);
    const clickGain = ctx.createGain();
    clickGain.gain.setValueAtTime(0.25, now);
    clickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.025);

    clickSource.connect(clickFilter);
    clickFilter.connect(clickGain);
    clickGain.connect(ctx.destination);
    clickSource.start(now);
    clickSource.stop(now + 0.03);

    // 2. Silah patlaması (gövdeli bas + filtrelenmiş gürültü)
    const shotStart = now + 0.028;

    const thumpOsc = ctx.createOscillator();
    thumpOsc.type = "triangle";
    thumpOsc.frequency.setValueAtTime(160, shotStart);
    thumpOsc.frequency.exponentialRampToValueAtTime(36, shotStart + 0.13);

    const thumpGain = ctx.createGain();
    thumpGain.gain.setValueAtTime(0.55, shotStart);
    thumpGain.gain.exponentialRampToValueAtTime(0.001, shotStart + 0.15);

    thumpOsc.connect(thumpGain);
    thumpGain.connect(ctx.destination);
    thumpOsc.start(shotStart);
    thumpOsc.stop(shotStart + 0.16);

    const blastSource = ctx.createBufferSource();
    blastSource.buffer = createNoiseBuffer(ctx, 0.36);

    const blastFilter = ctx.createBiquadFilter();
    blastFilter.type = "lowpass";
    blastFilter.frequency.setValueAtTime(4800, shotStart);
    blastFilter.frequency.exponentialRampToValueAtTime(320, shotStart + 0.32);

    const blastGain = ctx.createGain();
    blastGain.gain.setValueAtTime(0.6, shotStart);
    blastGain.gain.exponentialRampToValueAtTime(0.015, shotStart + 0.12);
    blastGain.gain.exponentialRampToValueAtTime(0.001, shotStart + 0.35);

    blastSource.connect(blastFilter);
    blastFilter.connect(blastGain);
    blastGain.connect(ctx.destination);
    blastSource.start(shotStart);
    blastSource.stop(shotStart + 0.36);
  } catch {
    // Ses çalma tarayıcı tarafından engellenirse sessizce yoksay
  }
}

/**
 * 6 mermi bittiğinde tetiğe basılırsa çıkan boş kovan "tık" sesi.
 */
export function playDryFireClickSound(): void {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const clickSource = ctx.createBufferSource();
    clickSource.buffer = createNoiseBuffer(ctx, 0.03);

    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(1900, now);
    filter.Q.setValueAtTime(6, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.28, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.025);

    clickSource.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    clickSource.start(now);
    clickSource.stop(now + 0.03);
  } catch {
    // ignore
  }
}
