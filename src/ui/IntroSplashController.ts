interface IntroEmber {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  phase: number;
  isCrimson: boolean;
}

const TOTAL_DURATION_MS = 4000;

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function easeOutCubic(t: number): number {
  const k = 1 - clamp01(t);
  return 1 - k * k * k;
}

function easeInOutCubic(t: number): number {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

/**
 * Full-screen cinematic club intro splash for FC Lida matching the reference `fcsm` atmosphere:
 * - Deep nocturnal stadium obsidian canvas (#0b0a0c)
 * - Soft crimson & white stadium floodlight sweeps
 * - Expanding horizontal architectural axis line
 * - Floating crimson & silver-white sparks
 * - Crisp HD FC Lida emblem revealing directly on its own transparent silhouette
 *   with ZERO surrounding circle/oval frame and a glossy diagonal sheen clipped strictly to the crest!
 */
export class IntroSplashController {
  private readonly rootEl: HTMLElement;
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D | null;
  private readonly progressBar: HTMLElement | null;
  private readonly skipBtn: HTMLButtonElement | null;
  private readonly onComplete: () => void;

  private crestOffscreen: HTMLCanvasElement | null = null;
  private sheenScratch: HTMLCanvasElement | null = null;
  private embers: IntroEmber[] = [];
  private active = false;
  private startTime = 0;
  private rafId: number | null = null;
  private reducedMotion = false;
  private width = 1280;
  private height = 720;

  private boundResize: () => void;

  constructor(crestUrl: string, onComplete: () => void) {
    this.rootEl = document.getElementById('intro-splash')!;
    this.canvas = document.getElementById('intro-canvas') as HTMLCanvasElement;
    this.ctx = this.canvas.getContext('2d');
    this.progressBar = document.getElementById('intro-progress-bar');
    this.skipBtn = document.getElementById('btn-skip-intro') as HTMLButtonElement | null;
    this.onComplete = onComplete;

    this.loadCrest(crestUrl);

    this.boundResize = () => this.resize();
    window.addEventListener('resize', this.boundResize);

    this.skipBtn?.addEventListener('click', () => this.finish());
    window.addEventListener('keydown', (e) => {
      if (this.active && (e.key === 'Escape' || e.key === 'Enter')) {
        this.finish();
      }
    });
  }

  public loadCrest(url: string): void {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      // Pre-rasterize HD vector crest onto a razor-sharp 1600x1312 transparent offscreen buffer
      const bufW = 1600;
      const bufH = 1312;
      const off = document.createElement('canvas');
      off.width = bufW;
      off.height = bufH;
      const octx = off.getContext('2d');
      if (!octx) return;
      octx.clearRect(0, 0, bufW, bufH);
      octx.imageSmoothingEnabled = true;
      octx.imageSmoothingQuality = 'high';
      const scale = Math.min(
        (bufW - 36) / Math.max(img.naturalWidth, 1),
        (bufH - 36) / Math.max(img.naturalHeight, 1)
      );
      const dw = img.naturalWidth * scale;
      const dh = img.naturalHeight * scale;
      octx.drawImage(img, (bufW - dw) * 0.5, (bufH - dh) * 0.5, dw, dh);
      this.crestOffscreen = off;

      const scratch = document.createElement('canvas');
      scratch.width = bufW;
      scratch.height = bufH;
      this.sheenScratch = scratch;
    };
    img.src = url;
  }

  public setReducedMotion(reduced: boolean): void {
    this.reducedMotion = reduced;
  }

  private resize(): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.canvas.width = Math.round(this.width * dpr);
    this.canvas.height = Math.round(this.height * dpr);
    this.ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  private seedEmbers(): void {
    this.embers = [];
    for (let i = 0; i < 68; i++) {
      this.embers.push({
        x: Math.random() * this.width,
        y: Math.random() * this.height,
        vx: (Math.random() - 0.5) * 0.5,
        vy: -0.35 - Math.random() * 0.85,
        size: 1.1 + Math.random() * 2.2,
        alpha: 0.25 + Math.random() * 0.65,
        phase: Math.random() * Math.PI * 2,
        isCrimson: i % 2 === 0,
      });
    }
  }

  public play(): void {
    if (this.reducedMotion) {
      this.finish();
      return;
    }
    this.resize();
    this.seedEmbers();
    this.active = true;
    this.startTime = performance.now();
    this.rootEl.hidden = false;
    this.rootEl.classList.remove('is-exiting');
    this.rootEl.classList.add('is-active');
    document.body.classList.add('intro-active');
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    this.rafId = requestAnimationFrame(this.tick);
  }

  public finish(): void {
    if (!this.active) {
      this.rootEl.hidden = true;
      document.body.classList.remove('intro-active');
      this.onComplete();
      return;
    }
    this.active = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.rootEl.classList.add('is-exiting');
    window.setTimeout(() => {
      this.rootEl.classList.remove('is-active', 'is-exiting');
      this.rootEl.hidden = true;
      document.body.classList.remove('intro-active');
      this.onComplete();
    }, 520);
  }

  private tick = (now: number): void => {
    if (!this.active) return;
    const elapsed = now - this.startTime;
    const progress = clamp01(elapsed / TOTAL_DURATION_MS);

    if (this.progressBar) {
      this.progressBar.style.transform = `scaleX(${progress.toFixed(4)})`;
    }

    this.drawFrame(elapsed, progress);

    if (progress >= 1) {
      this.finish();
      return;
    }
    this.rafId = requestAnimationFrame(this.tick);
  };

  private drawFrame(elapsedMs: number, progress: number): void {
    const ctx = this.ctx;
    if (!ctx) return;

    const w = this.width;
    const h = this.height;
    const cx = w * 0.5;
    const cy = h * 0.42;
    const tSec = elapsedMs * 0.001;

    // 1. Deep nocturnal obsidian stadium studio backdrop (matches fcsm)
    ctx.fillStyle = '#0b0a0c';
    ctx.fillRect(0, 0, w, h);

    // 2. Soft stadium floodlight beams (white + FC Lida crimson)
    const beamIntro = easeOutCubic(elapsedMs / 1000);
    ctx.save();
    ctx.globalCompositeOperation = 'screen';

    const whiteBeamX = cx - w * 0.22 + Math.sin(tSec * 0.45) * 38;
    const whiteGrad = ctx.createRadialGradient(
      whiteBeamX,
      h * 0.08,
      10,
      cx,
      cy,
      Math.max(w, h) * 0.62
    );
    whiteGrad.addColorStop(0, `rgba(255, 255, 255, ${(0.085 * beamIntro).toFixed(4)})`);
    whiteGrad.addColorStop(0.45, `rgba(240, 232, 234, ${(0.03 * beamIntro).toFixed(4)})`);
    whiteGrad.addColorStop(1, 'rgba(11, 10, 12, 0)');
    ctx.fillStyle = whiteGrad;
    ctx.fillRect(0, 0, w, h);

    const redBeamX = cx + w * 0.2 - Math.cos(tSec * 0.38) * 34;
    const redGrad = ctx.createRadialGradient(
      redBeamX,
      h * 0.82,
      10,
      cx,
      cy,
      Math.max(w, h) * 0.56
    );
    redGrad.addColorStop(0, `rgba(227, 24, 55, ${(0.14 * beamIntro).toFixed(4)})`);
    redGrad.addColorStop(0.45, `rgba(145, 14, 34, ${(0.045 * beamIntro).toFixed(4)})`);
    redGrad.addColorStop(1, 'rgba(11, 10, 12, 0)');
    ctx.fillStyle = redGrad;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();

    // 3. Delicate horizontal architectural axis line drawing outward behind the crest
    const axisProgress = easeOutCubic((elapsedMs - 100) / 900);
    if (axisProgress > 0) {
      const lineSpan = Math.min(w * 0.42, 460) * axisProgress;
      const lineFade = 0.34 * (1 - clamp01((elapsedMs - 3200) / 800) * 0.5);
      ctx.save();
      const hLineGrad = ctx.createLinearGradient(cx - lineSpan, cy, cx + lineSpan, cy);
      hLineGrad.addColorStop(0, 'rgba(227, 24, 55, 0)');
      hLineGrad.addColorStop(0.32, `rgba(227, 24, 55, ${lineFade.toFixed(3)})`);
      hLineGrad.addColorStop(0.5, `rgba(255, 255, 255, ${(lineFade * 1.4).toFixed(3)})`);
      hLineGrad.addColorStop(0.68, `rgba(227, 24, 55, ${lineFade.toFixed(3)})`);
      hLineGrad.addColorStop(1, 'rgba(227, 24, 55, 0)');
      ctx.strokeStyle = hLineGrad;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(cx - lineSpan, cy);
      ctx.lineTo(cx + lineSpan, cy);
      ctx.stroke();
      ctx.restore();
    }

    // 4. Floating crimson & crisp white stadium dust embers
    const emberFadeIn = clamp01(elapsedMs / 800);
    for (const p of this.embers) {
      p.x += p.vx;
      p.y += p.vy;
      if (p.y < -12) {
        p.y = h + 12;
        p.x = Math.random() * w;
      }
      const twinkle = 0.6 + 0.4 * Math.sin(tSec * 2.4 + p.phase);
      const a = p.alpha * twinkle * emberFadeIn;
      ctx.fillStyle = p.isCrimson
        ? `rgba(227, 24, 55, ${(a * 0.85).toFixed(3)})`
        : `rgba(255, 255, 255, ${(a * 0.72).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }

    // 5. Crisp HD FC Lida Crest Reveal — ZERO circle/oval around it!
    const revealT = easeInOutCubic((elapsedMs - 260) / 1100);
    const scaleBoost = 0.88 + 0.12 * easeOutCubic((elapsedMs - 200) / 1400);
    if (revealT > 0 && this.crestOffscreen && this.sheenScratch) {
      const targetW = Math.min(w * 0.64, h * 0.48, 430) * scaleBoost;
      const targetH = targetW * (this.crestOffscreen.height / this.crestOffscreen.width);
      const drawX = cx - targetW * 0.5;
      const drawY = cy - targetH * 0.5;

      // Render crest + glossy sheen clipped strictly to the emblem's own alpha (zero circle!)
      const sctx = this.sheenScratch.getContext('2d');
      if (sctx) {
        const bw = this.sheenScratch.width;
        const bh = this.sheenScratch.height;
        sctx.clearRect(0, 0, bw, bh);
        sctx.globalCompositeOperation = 'source-over';
        sctx.drawImage(this.crestOffscreen, 0, 0);

        const sheenT = clamp01((elapsedMs - 1150) / 1150);
        if (sheenT > 0 && sheenT < 1) {
          sctx.save();
          sctx.globalCompositeOperation = 'source-atop';
          const sx = -bw * 0.6 + sheenT * bw * 2.2;
          sctx.translate(sx, bh * 0.5);
          sctx.rotate(-0.42);
          const sheenGrad = sctx.createLinearGradient(-bw * 0.24, 0, bw * 0.24, 0);
          sheenGrad.addColorStop(0, 'rgba(255, 255, 255, 0)');
          sheenGrad.addColorStop(0.45, 'rgba(255, 255, 255, 0.42)');
          sheenGrad.addColorStop(0.5, 'rgba(255, 255, 255, 0.72)');
          sheenGrad.addColorStop(0.55, 'rgba(255, 255, 255, 0.36)');
          sheenGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
          sctx.fillStyle = sheenGrad;
          sctx.fillRect(-bw * 0.24, -bh * 1.4, bw * 0.48, bh * 2.8);
          sctx.restore();
        }
      }

      // Soft crimson-white backlit aura strictly behind emblem
      const glow = ctx.createRadialGradient(cx, cy, 10, cx, cy, targetW * 0.68);
      glow.addColorStop(0, `rgba(227, 24, 55, ${(0.22 * revealT).toFixed(3)})`);
      glow.addColorStop(0.6, `rgba(255, 255, 255, ${(0.05 * revealT).toFixed(3)})`);
      glow.addColorStop(1, 'rgba(11, 10, 12, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(cx - targetW, cy - targetH, targetW * 2, targetH * 2);

      // Vertical curtain reveal of the crisp transparent crest
      const revealH = targetH * (0.14 + 0.86 * revealT);
      ctx.save();
      ctx.beginPath();
      ctx.rect(drawX - 8, drawY + (targetH - revealH) * 0.5, targetW + 16, revealH + 16);
      ctx.clip();
      ctx.globalAlpha = easeOutCubic(revealT) * (1 - clamp01((progress - 0.92) / 0.08));
      ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
      ctx.shadowBlur = 32;
      ctx.shadowOffsetY = 14;
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(this.sheenScratch, drawX, drawY, targetW, targetH);
      ctx.restore();
    }
  }

  public dispose(): void {
    this.active = false;
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.boundResize);
  }
}
