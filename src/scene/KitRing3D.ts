import * as THREE from 'three';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import type {StoreKitItem} from '../data/storeData.ts';
import {resolveKitThumbnail} from '../utils/clubAssets.ts';

export interface KitRing3DCallbacks {
  onSelect: (kit: StoreKitItem, index: number) => void;
}

interface KitSlotRig {
  kit: StoreKitItem;
  index: number;
  baseAngle: number;
  root: THREE.Group;
  garmentPivot: THREE.Group;
  tiltGroup: THREE.Group;
  frontMat: THREE.MeshStandardMaterial;
  backMat: THREE.MeshStandardMaterial;
  depthMats: THREE.MeshStandardMaterial[];
  hitboxMesh: THREE.Mesh;
  currentScale: number;
  currentLift: number;
}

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
 * Generates an anatomical curved 3D garment relief surface:
 * gently convex across chest & shoulders with soft vertical drape curvature
 * so the high-resolution transparent jersey cutout feels genuinely three-dimensional.
 */
function createContouredGarmentGeometry(width: number, height: number): THREE.PlaneGeometry {
  const geo = new THREE.PlaneGeometry(width, height, 36, 36);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const nx = x / (width * 0.5); // -1 .. +1
    const ny = y / (height * 0.5); // -1 .. +1
    const horizCurve = Math.max(0, 1 - nx * nx * 0.92) * 0.22;
    const chestBump =
      Math.exp(-Math.pow((ny - 0.22) / 0.55, 2)) * 0.065 * Math.max(0, 1 - nx * nx * 1.15);
    const hemContour = Math.cos(ny * Math.PI * 0.5) * 0.035;
    pos.setZ(i, horizCurve + chestBump + hemContour);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Interactive 3D orbital kit showcase for the FC Lida official store.
 * Renders the original photorealistic studio jerseys with transparent cutout
 * backgrounds on contoured 3D layered-relief garment meshes, floating cleanly
 * with zero rings or pedestals underneath.
 */
export class KitRing3D {
  private readonly container: HTMLElement;
  private readonly kits: StoreKitItem[];
  private readonly callbacks: KitRing3DCallbacks;
  private readonly isSoftwareGl = detectSoftwareWebGL();
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera: THREE.PerspectiveCamera;
  private readonly ringCenterGroup = new THREE.Group();
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerNdc = new THREE.Vector2();
  private readonly textureLoader = new THREE.TextureLoader();

  private envTarget: THREE.WebGLRenderTarget | null = null;
  private slots: KitSlotRig[] = [];
  private hitTargets: THREE.Object3D[] = [];
  private disposables: Array<{dispose: () => void}> = [];

  private selectedIndex = 0;
  private currentRingAngle = 0;
  private targetRingAngle = 0;
  private pointerDown = false;
  private pointerStartX = 0;
  private dragStartAngle = 0;
  private dragMoved = false;
  private hoverNdcX = 0;
  private hoverNdcY = 0;
  private isHovering = false;
  private reducedMotion = false;
  private disposed = false;
  private rafId: number | null = null;
  private timerId: number | null = null;
  private lastTime = performance.now();
  private elapsed = 0;

  private boundResize: () => void;
  private resizeObserver: ResizeObserver | null = null;
  private boundPointerDown: (e: PointerEvent) => void;
  private boundPointerMove: (e: PointerEvent) => void;
  private boundPointerUp: (e: PointerEvent) => void;
  private boundPointerLeave: () => void;

  constructor(
    container: HTMLElement,
    kits: StoreKitItem[],
    callbacks: KitRing3DCallbacks
  ) {
    this.container = container;
    this.kits = kits.length > 0 ? kits : [];
    this.callbacks = callbacks;

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 440);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.setPixelRatio(
      this.isSoftwareGl
        ? Math.min(Math.max(window.devicePixelRatio || 1.5, 1.5), 2)
        : Math.min(Math.max(window.devicePixelRatio || 2, 2), 3)
    );
    this.renderer.setSize(width, height, true);
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.display = 'block';
    this.container.appendChild(this.renderer.domElement);

    this.camera = new THREE.PerspectiveCamera(32, width / height, 0.1, 45);
    this.camera.position.set(0, 0.12, 7.2);
    this.camera.lookAt(0, 0, 0);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envTarget = pmrem.fromScene(new RoomEnvironment(), 0.05);
    this.scene.environment = this.envTarget.texture;
    pmrem.dispose();

    // Balanced studio lighting preserving crisp authentic jersey colors & fabric contrast
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x261a1e, 1.35));

    const key = new THREE.DirectionalLight(0xfffaf6, 1.35);
    key.position.set(3.2, 4.4, 5.4);
    this.scene.add(key);

    const fill = new THREE.DirectionalLight(0xeef4ff, 0.55);
    fill.position.set(-3.6, 2.0, 3.8);
    this.scene.add(fill);

    const crimsonRim = new THREE.DirectionalLight(0xe31837, 1.05);
    crimsonRim.position.set(-2.8, 1.6, -3.5);
    this.scene.add(crimsonRim);

    this.buildKitSlots();
    this.scene.add(this.ringCenterGroup);

    this.boundResize = () => {
      if (this.disposed) return;
      const w = Math.max(this.container.clientWidth, 320);
      const h = Math.max(this.container.clientHeight, 360);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h, true);
      this.renderer.domElement.style.width = '100%';
      this.renderer.domElement.style.height = '100%';
    };

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.boundResize());
      this.resizeObserver.observe(this.container);
    }

    this.boundPointerDown = (e: PointerEvent) => {
      this.pointerDown = true;
      this.dragMoved = false;
      this.pointerStartX = e.clientX;
      this.dragStartAngle = this.targetRingAngle;
    };

    this.boundPointerMove = (e: PointerEvent) => {
      const rect = this.renderer.domElement.getBoundingClientRect();
      this.isHovering = true;
      this.hoverNdcX = ((e.clientX - rect.left) / Math.max(rect.width, 1)) * 2 - 1;
      this.hoverNdcY = ((e.clientY - rect.top) / Math.max(rect.height, 1)) * 2 - 1;

      if (!this.pointerDown) return;
      const dx = e.clientX - this.pointerStartX;
      if (Math.abs(dx) > 6) this.dragMoved = true;
      this.targetRingAngle = this.dragStartAngle + dx * 0.0085;
    };

    this.boundPointerUp = (e: PointerEvent) => {
      if (!this.pointerDown) return;
      this.pointerDown = false;
      if (!this.dragMoved) {
        this.handleClickPick(e);
      } else if (this.kits.length > 0) {
        const step = (Math.PI * 2) / this.kits.length;
        const rawIdx = Math.round(-this.targetRingAngle / step);
        const normalized = ((rawIdx % this.kits.length) + this.kits.length) % this.kits.length;
        this.selectIndex(normalized, true);
      }
    };

    this.boundPointerLeave = () => {
      this.isHovering = false;
      this.hoverNdcX = 0;
      this.hoverNdcY = 0;
    };

    window.addEventListener('resize', this.boundResize);
    this.renderer.domElement.addEventListener('pointerdown', this.boundPointerDown);
    this.renderer.domElement.addEventListener('pointerleave', this.boundPointerLeave);
    window.addEventListener('pointermove', this.boundPointerMove, {passive: true});
    window.addEventListener('pointerup', this.boundPointerUp);

    this.startLoop();
  }

  private track<T extends {dispose: () => void}>(item: T): T {
    this.disposables.push(item);
    return item;
  }

  private buildKitSlots(): void {
    const total = Math.max(this.kits.length, 1);
    const radius = total <= 3 ? 1.72 : 1.98;

    // Clean centered garment framing with full collar, sleeves & hem visible inside the lens
    const baseHeight = 1.56;
    const garmentGeo = this.track(createContouredGarmentGeometry(baseHeight, baseHeight));
    const hitGeo = this.track(new THREE.BoxGeometry(1.45, 1.72, 0.55));
    const hitMat = this.track(new THREE.MeshBasicMaterial({visible: false}));

    this.kits.forEach((kit, index) => {
      const baseAngle = (index / total) * Math.PI * 2;
      const root = new THREE.Group();
      root.position.set(Math.sin(baseAngle) * radius, 0, Math.cos(baseAngle) * radius);

      const garmentPivot = new THREE.Group();
      const tiltGroup = new THREE.Group();

      // Wrapper preserving each jersey's exact natural width/height proportion
      const aspectGroup = new THREE.Group();
      aspectGroup.scale.set(0.81, 1, 1);

      // Subtle shaded 3D silhouette depth slices behind front garment for physical thickness
      const depthMats: THREE.MeshStandardMaterial[] = [];
      const sliceCount = 4;
      for (let i = 0; i < sliceCount; i++) {
        const zOff = -0.05 + (i / (sliceCount - 1)) * 0.044;
        const dm = this.track(
          new THREE.MeshStandardMaterial({
            color: 0x99959c,
            roughness: 0.78,
            metalness: 0.06,
            envMapIntensity: 0.25,
            transparent: true,
            alphaTest: 0.45,
            side: THREE.DoubleSide,
          })
        );
        depthMats.push(dm);
        const sliceMesh = new THREE.Mesh(garmentGeo, dm);
        sliceMesh.position.set(0, 0, zOff);
        sliceMesh.scale.setScalar(0.994);
        aspectGroup.add(sliceMesh);
      }

      // Ultra-sharp front studio jersey cutout (transparent background, smooth anti-aliased edge)
      const frontMat = this.track(
        new THREE.MeshStandardMaterial({
          color: 0xffffff,
          roughness: 0.68,
          metalness: 0.02,
          envMapIntensity: 0.35,
          transparent: true,
          alphaTest: 0.03,
        })
      );
      const frontMesh = new THREE.Mesh(garmentGeo, frontMat);
      frontMesh.position.set(0, 0, 0.008);
      aspectGroup.add(frontMesh);

      // Clean shaded back contour face so oblique angles never show hollow backside
      const backMat = this.track(
        new THREE.MeshStandardMaterial({
          color: 0xd0ccd4,
          roughness: 0.8,
          metalness: 0.02,
          envMapIntensity: 0.25,
          transparent: true,
          alphaTest: 0.03,
          side: THREE.BackSide,
        })
      );
      const backMesh = new THREE.Mesh(garmentGeo, backMat);
      backMesh.position.set(0, 0, -0.055);
      aspectGroup.add(backMesh);

      tiltGroup.add(aspectGroup);

      const resolvedSrc = resolveKitThumbnail(kit.kitType, kit.imageSrc);
      if (resolvedSrc) {
        this.textureLoader.load(resolvedSrc, (tex) => {
          if (this.disposed) {
            tex.dispose();
            return;
          }
          const img = tex.image as HTMLImageElement | undefined;
          if (img && img.naturalWidth > 0 && img.naturalHeight > 0) {
            const aspect = img.naturalWidth / img.naturalHeight;
            aspectGroup.scale.set(aspect, 1, 1);
          }
          tex.colorSpace = THREE.SRGBColorSpace;
          tex.generateMipmaps = true;
          tex.minFilter = THREE.LinearMipmapLinearFilter;
          tex.magFilter = THREE.LinearFilter;
          tex.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
          tex.needsUpdate = true;
          this.track(tex);

          frontMat.map = tex;
          frontMat.needsUpdate = true;
          backMat.map = tex;
          backMat.needsUpdate = true;
          for (const dm of depthMats) {
            dm.map = tex;
            dm.needsUpdate = true;
          }
        });
      }

      garmentPivot.add(tiltGroup);
      root.add(garmentPivot);

      const hitboxMesh = new THREE.Mesh(hitGeo, hitMat);
      hitboxMesh.userData = {kitIndex: index};
      root.add(hitboxMesh);
      this.hitTargets.push(hitboxMesh);

      this.ringCenterGroup.add(root);
      this.slots.push({
        kit,
        index,
        baseAngle,
        root,
        garmentPivot,
        tiltGroup,
        frontMat,
        backMat,
        depthMats,
        hitboxMesh,
        currentScale: index === 0 ? 1.0 : 0.72,
        currentLift: index === 0 ? 0.04 : 0,
      });
    });
  }

  private handleClickPick(e: PointerEvent): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNdc.x = ((e.clientX - rect.left) / Math.max(rect.width, 1)) * 2 - 1;
    this.pointerNdc.y = -((e.clientY - rect.top) / Math.max(rect.height, 1)) * 2 + 1;
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const hits = this.raycaster.intersectObjects(this.hitTargets, false);
    if (hits.length > 0) {
      const idx = hits[0].object.userData.kitIndex as number;
      if (typeof idx === 'number') {
        this.selectIndex(idx, true);
      }
    }
  }

  public selectIndex(index: number, notify = false): void {
    if (this.kits.length === 0) return;
    const next = ((index % this.kits.length) + this.kits.length) % this.kits.length;
    this.selectedIndex = next;
    const step = (Math.PI * 2) / this.kits.length;
    const desired = -next * step;
    let delta = desired - this.targetRingAngle;
    while (delta > Math.PI) delta -= Math.PI * 2;
    while (delta < -Math.PI) delta += Math.PI * 2;
    this.targetRingAngle += delta;

    if (notify) {
      this.callbacks.onSelect(this.kits[next], next);
    }
  }

  public step(dir: 1 | -1): void {
    this.selectIndex(this.selectedIndex + dir, true);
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
          this.timerId = window.setTimeout(cb, 75);
        }
      };
      this.timerId = window.setTimeout(poll, 8);
    } else {
      this.timerId = window.setTimeout(cb, 80);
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

    const damp = this.reducedMotion ? 1 : 1 - Math.exp(-7 * dt);
    this.currentRingAngle += (this.targetRingAngle - this.currentRingAngle) * damp;
    this.ringCenterGroup.rotation.y = this.currentRingAngle;

    for (const slot of this.slots) {
      const isSelected = slot.index === this.selectedIndex;
      const targetScale = isSelected ? 1.0 : 0.72;
      const targetLift = isSelected
        ? 0.04 + (this.reducedMotion ? 0 : Math.sin(this.elapsed * 2.0) * 0.026)
        : 0;
      slot.currentScale += (targetScale - slot.currentScale) * damp;
      slot.currentLift += (targetLift - slot.currentLift) * damp;

      slot.garmentPivot.scale.setScalar(slot.currentScale);
      slot.garmentPivot.position.y = slot.currentLift;

      // Keep jerseys facing the viewer cleanly while applying subtle 3D parallax sway & hover tilt
      slot.root.rotation.y = -this.currentRingAngle;

      const idleYaw = this.reducedMotion
        ? 0
        : Math.sin(this.elapsed * 1.15 + slot.index * 1.4) * (isSelected ? 0.22 : 0.1);
      const targetYaw = isSelected && this.isHovering ? this.hoverNdcX * 0.34 : idleYaw;
      const targetPitch = isSelected && this.isHovering ? this.hoverNdcY * 0.14 : 0.02;

      slot.tiltGroup.rotation.y += (targetYaw - slot.tiltGroup.rotation.y) * damp;
      slot.tiltGroup.rotation.x += (targetPitch - slot.tiltGroup.rotation.x) * damp;
    }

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
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    window.removeEventListener('resize', this.boundResize);
    this.renderer.domElement.removeEventListener('pointerdown', this.boundPointerDown);
    this.renderer.domElement.removeEventListener('pointerleave', this.boundPointerLeave);
    window.removeEventListener('pointermove', this.boundPointerMove);
    window.removeEventListener('pointerup', this.boundPointerUp);
    this.envTarget?.dispose();
    for (const d of this.disposables) d.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
