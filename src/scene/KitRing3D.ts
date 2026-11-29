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
  pedestalMat: THREE.MeshStandardMaterial;
  pedestalRingMat: THREE.MeshStandardMaterial;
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
    // Convex chest fullness + subtle shoulder-to-hem athletic contour
    const horizCurve = Math.max(0, 1 - nx * nx * 0.92) * 0.22;
    const chestBump = Math.exp(-Math.pow((ny - 0.22) / 0.55, 2)) * 0.065 * Math.max(0, 1 - nx * nx * 1.15);
    const hemContour = Math.cos(ny * Math.PI * 0.5) * 0.035;
    pos.setZ(i, horizCurve + chestBump + hemContour);
  }
  geo.computeVertexNormals();
  return geo;
}

function createSoftShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const g = ctx.createRadialGradient(128, 128, 12, 128, 128, 118);
    g.addColorStop(0, 'rgba(0,0,0,0.68)');
    g.addColorStop(0.55, 'rgba(0,0,0,0.26)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Interactive 3D orbital kit showcase ring for the FC Lida official store.
 * Renders the original photorealistic studio jerseys with cleanly removed transparent
 * backgrounds on contoured 3D layered-relief garment meshes, high-DPI MSAA sharpness,
 * subtle 3D depth thickness, and responsive hover tilt above dark obsidian pedestals.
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
  private softShadowTex: THREE.CanvasTexture;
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
    this.renderer.setSize(width, height, false);
    this.container.appendChild(this.renderer.domElement);

    this.camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 45);
    this.camera.position.set(0, 0.38, 6.35);
    this.camera.lookAt(0, -0.04, 0);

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

    this.softShadowTex = this.track(createSoftShadowTexture());

    this.buildStudioTrack();
    this.buildKitSlots();
    this.scene.add(this.ringCenterGroup);

    this.boundResize = () => {
      if (this.disposed) return;
      const w = Math.max(this.container.clientWidth, 320);
      const h = Math.max(this.container.clientHeight, 440);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h, false);
    };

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

  private buildStudioTrack(): void {
    const trackGeo = this.track(new THREE.RingGeometry(1.66, 2.34, 72));
    const trackMat = this.track(
      new THREE.MeshStandardMaterial({
        color: 0x161317,
        roughness: 0.36,
        metalness: 0.45,
        side: THREE.DoubleSide,
      })
    );
    const trackMesh = new THREE.Mesh(trackGeo, trackMat);
    trackMesh.rotation.x = -Math.PI / 2;
    trackMesh.position.y = -1.16;
    this.ringCenterGroup.add(trackMesh);

    const accentRingGeo = this.track(new THREE.TorusGeometry(2.0, 0.016, 12, 84));
    const accentRingMat = this.track(
      new THREE.MeshStandardMaterial({
        color: 0xe31837,
        emissive: 0x4a0510,
        metalness: 0.6,
        roughness: 0.22,
      })
    );
    const accentRing = new THREE.Mesh(accentRingGeo, accentRingMat);
    accentRing.rotation.x = Math.PI / 2;
    accentRing.position.y = -1.14;
    this.ringCenterGroup.add(accentRing);
  }

  private buildKitSlots(): void {
    const total = Math.max(this.kits.length, 1);
    const radius = total <= 3 ? 1.92 : 2.18;

    // Balanced studio garment height (1.58 units) with width normalized dynamically per texture aspect ratio
    const baseHeight = 1.58;
    const garmentGeo = this.track(createContouredGarmentGeometry(baseHeight, baseHeight));
    const pedGeo = this.track(new THREE.CylinderGeometry(0.58, 0.68, 0.13, 40));
    const pedRingGeo = this.track(new THREE.TorusGeometry(0.595, 0.014, 10, 48));
    const shadowGeo = this.track(new THREE.PlaneGeometry(1.12, 1.12));
    const shadowMat = this.track(
      new THREE.MeshBasicMaterial({
        map: this.softShadowTex,
        transparent: true,
        depthWrite: false,
      })
    );
    const hitGeo = this.track(new THREE.BoxGeometry(1.5, 1.75, 0.55));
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
      aspectGroup.position.y = 0.08;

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

      // Sleek Dark Obsidian Podium Pedestal + Illuminated Crimson Rim Ring
      const pedestalMat = this.track(
        new THREE.MeshStandardMaterial({
          color: index === 0 ? 0x261218 : 0x1a171c,
          roughness: 0.3,
          metalness: 0.55,
        })
      );
      const pedestal = new THREE.Mesh(pedGeo, pedestalMat);
      pedestal.position.y = -1.09;
      root.add(pedestal);

      const pedestalRingMat = this.track(
        new THREE.MeshStandardMaterial({
          color: index === 0 ? 0xe31837 : 0x453d44,
          emissive: index === 0 ? 0x6b0817 : 0x000000,
          roughness: 0.25,
          metalness: 0.7,
        })
      );
      const pedRing = new THREE.Mesh(pedRingGeo, pedestalRingMat);
      pedRing.rotation.x = Math.PI / 2;
      pedRing.position.y = -1.02;
      root.add(pedRing);

      // Soft Contact Shadow on Podium Surface
      const shadowPlane = new THREE.Mesh(shadowGeo, shadowMat);
      shadowPlane.rotation.x = -Math.PI / 2;
      shadowPlane.position.y = -1.018;
      root.add(shadowPlane);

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
        pedestalMat,
        pedestalRingMat,
        hitboxMesh,
        currentScale: index === 0 ? 1.05 : 0.76,
        currentLift: index === 0 ? 0.08 : 0,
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
      const targetScale = isSelected ? 1.05 : 0.76;
      const targetLift = isSelected
        ? 0.08 + (this.reducedMotion ? 0 : Math.sin(this.elapsed * 2.0) * 0.028)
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

      slot.pedestalMat.color.setHex(isSelected ? 0x261218 : 0x1a171c);
      slot.pedestalRingMat.color.setHex(isSelected ? 0xe31837 : 0x453d44);
      slot.pedestalRingMat.emissive.setHex(isSelected ? 0x6b0817 : 0x000000);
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
