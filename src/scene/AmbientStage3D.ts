import * as THREE from 'three';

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

interface EmberSeed {
  x: number;
  y: number;
  z: number;
  speedY: number;
  driftX: number;
  phase: number;
  scale: number;
}

/**
 * Full-bleed atmospheric red-and-white stadium particle canvas behind the portal.
 * Intentionally omits center 3D trophies and center hero logo per user specification,
 * avoids all DOM layout reads in the render loop, and paces cleanly on software WebGL.
 */
export class AmbientStage3D {
  private readonly container: HTMLElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera: THREE.PerspectiveCamera;
  private readonly isSoftwareGl = detectSoftwareWebGL();
  private readonly emberMesh: THREE.InstancedMesh;
  private readonly emberSeeds: EmberSeed[] = [];
  private readonly dummy = new THREE.Object3D();

  private pointerX = 0;
  private pointerY = 0;
  private desiredCamPos = new THREE.Vector3(0, 0, 6);
  private reducedMotion = false;
  private disposed = false;
  private rafId: number | null = null;
  private timerId: number | null = null;
  private lastTime = performance.now();
  private elapsed = 0;

  private boundResize: () => void;
  private boundPointerMove: (e: PointerEvent) => void;
  private boundContextLost: (e: Event) => void;
  private boundContextRestored: () => void;

  constructor(container: HTMLElement) {
    this.container = container;
    const width = Math.max(window.innerWidth, 320);
    const height = Math.max(window.innerHeight, 320);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      alpha: true,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 1.75)
    );
    this.renderer.setSize(width, height, false);
    this.container.appendChild(this.renderer.domElement);

    this.camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 40);
    this.camera.position.set(0, 0, 6);

    const count = 48;
    const geo = new THREE.OctahedronGeometry(0.036, 0);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    this.emberMesh = new THREE.InstancedMesh(geo, mat, count);
    this.emberMesh.frustumCulled = false;

    const palette = [
      new THREE.Color(0xc8102e),
      new THREE.Color(0xe31837),
      new THREE.Color(0xf4b6c2),
      new THREE.Color(0xffffff),
    ];

    for (let i = 0; i < count; i++) {
      this.emberSeeds.push({
        x: (Math.random() - 0.5) * 11.5,
        y: (Math.random() - 0.5) * 6.8,
        z: (Math.random() - 0.5) * 4.5 - 0.5,
        speedY: 0.14 + Math.random() * 0.26,
        driftX: (Math.random() - 0.5) * 0.24,
        phase: Math.random() * Math.PI * 2,
        scale: 0.55 + Math.random() * 1.15,
      });
      this.emberMesh.setColorAt(i, palette[i % palette.length]);
    }
    if (this.emberMesh.instanceColor) {
      this.emberMesh.instanceColor.needsUpdate = true;
    }
    this.scene.add(this.emberMesh);

    this.boundResize = () => {
      if (this.disposed) return;
      const w = Math.max(window.innerWidth, 320);
      const h = Math.max(window.innerHeight, 320);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h, false);
    };

    this.boundPointerMove = (e: PointerEvent) => {
      this.pointerX = (e.clientX / Math.max(window.innerWidth, 1)) * 2 - 1;
      this.pointerY = (e.clientY / Math.max(window.innerHeight, 1)) * 2 - 1;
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

    window.addEventListener('resize', this.boundResize);
    window.addEventListener('pointermove', this.boundPointerMove, {passive: true});
    this.renderer.domElement.addEventListener('webglcontextlost', this.boundContextLost);
    this.renderer.domElement.addEventListener(
      'webglcontextrestored',
      this.boundContextRestored
    );

    this.startLoop();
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
          this.timerId = window.setTimeout(poll, 10);
        } else {
          if (sync) gl.deleteSync(sync);
          this.timerId = window.setTimeout(cb, 90);
        }
      };
      this.timerId = window.setTimeout(poll, 10);
    } else {
      this.timerId = window.setTimeout(cb, 95);
    }
  }

  private startLoop(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.loop(performance.now());
    } else {
      this.rafId = requestAnimationFrame(this.loop);
    }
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
    const dt = Math.min(Math.max((now - this.lastTime) / 1000, 0.001), 0.12);
    this.lastTime = now;
    if (!this.reducedMotion) {
      this.elapsed += dt;
    }

    const damp = this.reducedMotion ? 1 : 1 - Math.exp(-3.5 * dt);
    this.desiredCamPos.set(
      this.reducedMotion ? 0 : this.pointerX * 0.28,
      this.reducedMotion ? 0 : -this.pointerY * 0.18,
      6
    );
    this.camera.position.lerp(this.desiredCamPos, damp);
    this.camera.lookAt(0, 0, 0);

    for (let i = 0; i < this.emberSeeds.length; i++) {
      const s = this.emberSeeds[i];
      if (!this.reducedMotion) {
        s.y += s.speedY * dt;
        s.x += Math.sin(this.elapsed * 0.7 + s.phase) * s.driftX * dt;
        if (s.y > 3.6) {
          s.y = -3.6;
          s.x = (Math.random() - 0.5) * 11.5;
        }
      }
      this.dummy.position.set(s.x, s.y, s.z);
      this.dummy.rotation.set(
        this.elapsed * 0.6 + s.phase,
        this.elapsed * 0.8 + s.phase,
        0
      );
      this.dummy.scale.setScalar(s.scale);
      this.dummy.updateMatrix();
      this.emberMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.emberMesh.instanceMatrix.needsUpdate = true;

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
    window.removeEventListener('resize', this.boundResize);
    window.removeEventListener('pointermove', this.boundPointerMove);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.boundContextLost);
    this.renderer.domElement.removeEventListener(
      'webglcontextrestored',
      this.boundContextRestored
    );
    this.emberMesh.geometry.dispose();
    (this.emberMesh.material as THREE.Material).dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
