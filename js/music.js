// Bakgrundsmusik i menyerna ("lobbyn"): låten "Rolling Swedish Roads" (morjes) som spelas i en ändlös slinga.
// Låten avkodas med Web Audio och spelas som en loop utan glapp: tystnaden i början och slutet av filen hoppas över,
// så när låten tar slut börjar den direkt om. Musiken pausas under loppen och fortsätter där den var i menyerna.
// Startar efter första klick/tangent (webbläsarnas regel för ljud).
const SRC = new URL('../assets/audio/rolling_swedish_roads.mp3', import.meta.url).href;
const GAIN = 0.5; // låten är mixad stark: 100 % i inställningarna = halv förstärkning

class Music {
  constructor() { this.want = false; this.vol = 0.4; this.ac = null; this.buf = null; this.loading = null; this.src = null; this.pos = 0; this.t0 = 0; }
  init() {
    if (this.ac) return true;
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return false;
    try { const ac = this.ac = new AC(); this.master = ac.createGain(); this.master.gain.value = 0; this.master.connect(ac.destination); return true; }
    catch (e) { return false; }
  }
  // hämtar och avkodar låten en gång; loopens gränser = där ljudet börjar och slutar (hoppar över tystnad och kodarens utfyllnad)
  load() {
    return this.loading ||= fetch(SRC).then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.arrayBuffer(); })
      .then(ab => new Promise((res, rej) => { const p = this.ac.decodeAudioData(ab, res, rej); if (p && p.then) p.then(res, rej); }))
      .then(buf => { const th = 0.003, n = buf.length, ch = [...Array(buf.numberOfChannels)].map((_, c) => buf.getChannelData(c)), loud = i => ch.some(d => Math.abs(d[i]) > th);
        let a = 0, b = n - 1; while (a < n - 1 && !loud(a)) a++; while (b > a && !loud(b)) b--;
        this.buf = buf; this.loopA = Math.max(0, a / buf.sampleRate - 0.01); this.loopB = Math.min(buf.duration, b / buf.sampleRate + 0.02); this.pos = this.loopA; return buf; })
      .catch(e => { console.warn('Menymusiken kunde inte laddas:', e); this.loading = null; throw e; });
  }
  start() {
    if (this.src || !this.buf || !this.want || !this.vol || this.ac.state !== 'running') return;
    const s = this.src = this.ac.createBufferSource(); s.buffer = this.buf; s.loop = true; s.loopStart = this.loopA; s.loopEnd = this.loopB; s.connect(this.master);
    const off = this.pos >= this.loopA && this.pos < this.loopB ? this.pos : this.loopA; s.start(0, off); this.t0 = this.ac.currentTime - off;
    this.master.gain.cancelScheduledValues(this.ac.currentTime); this.master.gain.setTargetAtTime(this.vol * GAIN, this.ac.currentTime, 0.6);
  }
  // var i låten vi är just nu (för att fortsätta där den var efter ett lopp)
  where() { if (!this.src) return this.pos; const L = this.loopB - this.loopA, t = this.ac.currentTime - this.t0; return t < this.loopB ? t : this.loopA + ((t - this.loopA) % L); }
  setVol(v) { this.vol = Math.max(0, Math.min(1, v)); if (!this.vol) { this.halt(); return; } if (this.ac && this.src) this.master.gain.setTargetAtTime(this.vol * GAIN, this.ac.currentTime, 0.3); else if (this.want) this.play(); }
  play() {
    this.want = true; if (!this.vol) return;
    if (!this.init()) return;
    const go = () => { if (this.ac.state === 'running') { if (this.buf) this.start(); else this.load().then(() => this.start(), () => { }); } };
    if (this.ac.state === 'suspended') this.ac.resume().then(go, () => { }); else go();
  }
  // tona ut och stanna (läget sparas så att låten fortsätter därifrån nästa gång)
  halt() { if (!this.ac || !this.src) return; const s = this.src, now = this.ac.currentTime; this.pos = this.where(); this.src = null;
    this.master.gain.cancelScheduledValues(now); this.master.gain.setTargetAtTime(0, now, 0.2); try { s.stop(now + 0.9); } catch (e) { } }
  stop() { this.want = false; this.halt(); }
}

export const MUSIC = new Music();
// webbläsare tillåter ljud först efter användarens första klick/tangent
for (const ev of ['pointerdown', 'keydown', 'touchstart']) window.addEventListener(ev, () => { if (MUSIC.want) MUSIC.play(); }, { passive: true });
