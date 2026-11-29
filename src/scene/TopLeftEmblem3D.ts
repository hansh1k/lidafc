import * as THREE from 'three';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';

function detectSoftwareWebGL(): boolean {
  const probe = document.createElement('canvas');
  const gl = probe.getContext('webgl2');
  if (!gl) return true;
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
  const gpu = String(gl.getParameter(param) || '');
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
}

/**
 * Interactive HD 3D Club Emblem mounted in the top-left header corner.
 * Renders the crisp transparent FC Lida emblem at 1024px resolution with layered 3D relief
 * (zero surrounding disc/circle crop), RoomEnvironment clearcoat sheen, smooth hover enlargement,
 * and responsive 3D tilt.
 */
export class TopLeftEmblem3D {
  private readonly container: HTMLElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera: THREE.PerspectiveCamera;
  private readonly emblemGroup = new THREE.Group();
  private readonly isSoftwareGl = detectSoftwareWebGL();
  private readonly disposables: Array<{dispose: () => void}> = [];

  private envTarget: THREE.WebGLRenderTarget | null = null;
  private frontMat!: THREE.MeshPhysicalMaterial;
  private backMat!: THREE.MeshPhysicalMaterial;
  private depthMats: THREE.MeshStandardMaterial[] = [];
  private currentTexture: THREE.Texture | null = null;

  private pointerHoverX = 0;
  private pointerHoverY = 0;
  private isHovered = false;
  private reducedMotion = false;
  private disposed = false;
  private rafId: number | null = null;
  private timerId: number | null = null;
  private lastTime = performance.now();
  private elapsed = 0;

  private boundPointerMove: (e: PointerEvent) => void;
  private boundPointerLeave: () => void;
  private boundContextLost: (e: Event) => void;
  private boundContextRestored: () => void;

  constructor(container: HTMLElement, initialCrestUrl: string) {
    this.container = container;
    // Generous 124x104 CSS stage centered inside the topbar slot so hover enlargement
    // scales natively inside 3D WebGL at 4x supersampled resolution (zero CSS pixel blur!)
    const width = 124;
    const height = 104;

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.setPixelRatio(
      Math.min(Math.max(window.devicePixelRatio || 2, 2.5), 4)
    );
    this.renderer.setSize(width, height, false);
    this.renderer.domElement.className = 'brand-crest-canvas';
    this.container.appendChild(this.renderer.domElement);

    this.camera = new THREE.PerspectiveCamera(30, width / height, 0.1, 30);
    this.camera.position.set(0, 0, 4.15);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envTarget = pmrem.fromScene(new RoomEnvironment(), 0.06);
    this.scene.environment = this.envTarget.texture;
    pmrem.dispose();

    const hemi = new THREE.HemisphereLight(0xffffff, 0x30161c, 1.35);
    this.scene.add(hemi);

    const key = new THREE.DirectionalLight(0xffffff, 1.45);
    key.position.set(2.0, 2.6, 5.0);
    this.scene.add(key);

    const rim = new THREE.DirectionalLight(0xe31837, 0.9);
    rim.position.set(-2.4, -0.8, -2.0);
    this.scene.add(rim);

    this.buildLayeredReliefEmblem();
    this.emblemGroup.scale.setScalar(0.68);
    this.scene.add(this.emblemGroup);
    this.setCrestTexture(initialCrestUrl);

    const hoverTarget = container.closest('.brand-link') ?? container;
    this.boundPointerMove = (e: PointerEvent) => {
      const rect = hoverTarget.getBoundingClientRect();
      this.isHovered = true;
      this.pointerHoverX = ((e.clientX - rect.left) / Math.max(rect.width, 1)) * 2 - 1;
      this.pointerHoverY = ((e.clientY - rect.top) / Math.max(rect.height, 1)) * 2 - 1;
    };
    this.boundPointerLeave = () => {
      this.isHovered = false;
      this.pointerHoverX = 0;
      this.pointerHoverY = 0;
    };
    this.boundContextLost = (e: Event) => {
      e.preventDefault();
      this.stopLoop();
    };
    this.boundContextRestored = () => {
      if (!this.disposed) {
        this.lastTime = performance.now();
        this.startLoop();
      }
    };

    hoverTarget.addEventListener('pointermove', this.boundPointerMove as EventListener, {
      passive: true,
    });
    hoverTarget.addEventListener('pointerleave', this.boundPointerLeave);
    this.renderer.domElement.addEventListener('webglcontextlost', this.boundContextLost);
    this.renderer.domElement.addEventListener(
      'webglcontextrestored',
      this.boundContextRestored
    );

    this.startLoop();
  }

  private track<T extends {dispose: () => void}>(item: T): T {
    this.disposables.push(item);
    return item;
  }

  private buildLayeredReliefEmblem(): void {
    // Aspect ratio matching 1000x820 official FC Lida crest
    const geo = this.track(new THREE.PlaneGeometry(2.04, 1.67, 1, 1));

    // Slim metallic silver-white extruded backing slices for genuine 3D relief depth without jagged edges
    const sliceCount = 4;
    for (let i = 0; i < sliceCount; i++) {
      const z = -0.046 + (i / (sliceCount - 1)) * 0.092;
      const sliceMat = this.track(
        new THREE.MeshStandardMaterial({
          color: 0xd8dce3,
          metalness: 0.65,
          roughness: 0.28,
          alphaTest: 0.55,
          transparent: true,
          side: THREE.DoubleSide,
        })
      );
      this.depthMats.push(sliceMat);
      const sliceMesh = new THREE.Mesh(geo, sliceMat);
      sliceMesh.position.z = z;
      sliceMesh.scale.setScalar(0.992);
      this.emblemGroup.add(sliceMesh);
    }

    // Front razor-sharp glazed enamel crest face (vivid un-washed colors + smooth anti-aliased edges)
    this.frontMat = this.track(
      new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        metalness: 0.03,
        roughness: 0.34,
        clearcoat: 0.42,
        clearcoatRoughness: 0.16,
        envMapIntensity: 0.45,
        alphaTest: 0.02,
        transparent: true,
      })
    );
    const frontMesh = new THREE.Mesh(geo, this.frontMat);
    frontMesh.position.z = 0.056;
    this.emblemGroup.add(frontMesh);

    // Back crisp emblem face
    this.backMat = this.track(
      new THREE.MeshPhysicalMaterial({
        color: 0xf4f6f9,
        metalness: 0.12,
        roughness: 0.36,
        clearcoat: 0.32,
        envMapIntensity: 0.45,
        alphaTest: 0.02,
        transparent: true,
      })
    );
    const backMesh = new THREE.Mesh(geo, this.backMat);
    backMesh.position.z = -0.056;
    backMesh.rotation.y = Math.PI;
    this.emblemGroup.add(backMesh);
  }

  public setCrestTexture(url: string): void {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (this.disposed) return;
      // 2048x1680 ultra-HD offscreen rasterization of the vector crest for razor-sharp mipmaps
      const canvas = document.createElement('canvas');
      canvas.width = 2048;
      canvas.height = 1680;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      const pad = 24;
      const scale = Math.min(
        (canvas.width - pad * 2) / Math.max(img.naturalWidth, 1),
        (canvas.height - pad * 2) / Math.max(img.naturalHeight, 1)
      );
      const dw = img.naturalWidth * scale;
      const dh = img.naturalHeight * scale;
      ctx.drawImage(img, (canvas.width - dw) * 0.5, (canvas.height - dh) * 0.5, dw, dh);

      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.generateMipmaps = true;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
      tex.needsUpdate = true;

      this.currentTexture?.dispose();
      this.currentTexture = tex;

      this.frontMat.map = tex;
      this.frontMat.needsUpdate = true;
      this.backMat.map = tex;
      this.backMat.needsUpdate = true;
      for (const m of this.depthMats) {
        m.map = tex;
        m.needsUpdate = true;
      }
    };
    img.src = url;
  }

  public setReducedMotion(reduced: boolean): void {
    this.reducedMotion = reduced;
  }

  private scheduleAfterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (state === gl.UNSIGNALED) {
          this.timerId = window.setTimeout(poll, 8);
        } else {
          if (sync) gl.deleteSync(sync);
          this.timerId = window.setTimeout(cb, 80);
        }
      };
      this.timerId = window.setTimeout(poll, 8);
    } else {
      this.timerId = window.setTimeout(cb, 85);
    }
  }

  private startLoop(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) this.loop(performance.now());
    else this.rafId = requestAnimationFrame(this.loop);
  }

  private stopLoop(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.timerId !== null) {
      clearTimeout(this.timerId);
      this.timerId = null;
    }
  }

  private loop = (now: number): void => {
    if (this.disposed) return;
    const dt = Math.min(Math.max((now - this.lastTime) / 1000, 0.001), 0.1);
    this.lastTime = now;
    this.elapsed += dt;

    const damp = this.reducedMotion ? 1 : 1 - Math.exp(-8 * dt);
    const idleYaw = this.reducedMotion ? 0 : Math.sin(this.elapsed * 0.9) * 0.28;
    const targetRotY = this.isHovered ? this.pointerHoverX * 0.45 : idleYaw;
    const targetRotX = this.isHovered
      ? this.pointerHoverY * 0.24
      : this.reducedMotion
        ? 0
        : Math.cos(this.elapsed * 0.65) * 0.05;
    // Native crisp 3D enlargement from 0.68 at rest to 1.02 on hover (+50% larger, zero pixel stretch!)
    const targetScale = this.isHovered ? 1.02 : 0.68;

    this.emblemGroup.rotation.y += (targetRotY - this.emblemGroup.rotation.y) * damp;
    this.emblemGroup.rotation.x += (targetRotX - this.emblemGroup.rotation.x) * damp;
    this.emblemGroup.position.y = this.reducedMotion
      ? 0
      : Math.sin(this.elapsed * 1.45) * 0.025;
    const s = this.emblemGroup.scale.x + (targetScale - this.emblemGroup.scale.x) * damp;
    this.emblemGroup.scale.setScalar(s);

    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) {
      this.scheduleAfterDraw(() => {
        if (!this.disposed) this.loop(performance.now());
      });
    } else {
      this.rafId = requestAnimationFrame(this.loop);
    }
  };

  public dispose(): void {
    this.disposed = true;
    this.stopLoop();
    const hoverTarget = this.container.closest('.brand-link') ?? this.container;
    hoverTarget.removeEventListener('pointermove', this.boundPointerMove as EventListener);
    hoverTarget.removeEventListener('pointerleave', this.boundPointerLeave);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.boundContextLost);
    this.renderer.domElement.removeEventListener(
      'webglcontextrestored',
      this.boundContextRestored
    );
    this.currentTexture?.dispose();
    this.envTarget?.dispose();
    for (const d of this.disposables) d.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
