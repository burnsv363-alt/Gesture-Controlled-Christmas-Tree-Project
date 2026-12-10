import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { THEMES } from '../themes';
import type { HandTrackingFrame, ThemeConfig, ThemeId, TreeMode } from '../types';
import {
  createFloorGlowTexture,
  createGlowTexture,
  createPhotoPolaroidTexture,
  createSnowflakeTexture,
  createWishBannerTexture,
  createWishCardTexture,
} from './textures';

interface OrnamentItem {
  mesh: THREE.Mesh;
  treePos: THREE.Vector3;
  scatterPos: THREE.Vector3;
  phase: number;
  spinSpeed: number;
  kind: 'sphere' | 'crystal';
}

interface GiftBoxItem {
  group: THREE.Group;
  treePos: THREE.Vector3;
  scatterPos: THREE.Vector3;
  treeRotY: number;
  phase: number;
}

interface TreeTierItem {
  mesh: THREE.Mesh;
  wire: THREE.LineSegments;
  baseScale: number;
}

interface PhotoCardMesh {
  group: THREE.Group;
  title: string;
  subtitle: string;
  treePos: THREE.Vector3;
  treeRotY: number;
  scatterPos: THREE.Vector3;
  phase: number;
}

interface BurstParticle {
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  color: THREE.Color;
}

interface MeteorItem {
  line: THREE.Line;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
}

interface WishLanternItem {
  group: THREE.Group;
  angle: number;
  radius: number;
  baseY: number;
  speed: number;
}

const TREE_HEIGHT = 10.0;
const TREE_BASE_RADIUS = 3.95;
const TREE_Y_OFFSET = -4.65;
const PARTICLE_COUNT = 5200;
const SNOW_COUNT = 820;
const FIREFLY_COUNT = 160;
const BURST_POOL_SIZE = 520;

export class ChristmasTreeScene {
  private readonly canvas: HTMLCanvasElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly composer: EffectComposer;
  private readonly bloomPass: UnrealBloomPass;

  private readonly treeGroup = new THREE.Group();
  private readonly photoGroup = new THREE.Group();
  private readonly wishGroup = new THREE.Group();

  // Sky & floor atmosphere
  private skyMaterial!: THREE.ShaderMaterial;
  private floorMesh!: THREE.Mesh;
  private moonHalo!: THREE.Sprite;

  // Tree core structures
  private tiers: TreeTierItem[] = [];
  private trunkMesh!: THREE.Mesh;
  private giftBoxes: GiftBoxItem[] = [];
  private beadInstancedMesh!: THREE.InstancedMesh;
  private beadTreePositions: THREE.Vector3[] = [];
  private beadScatterPositions: THREE.Vector3[] = [];

  // Particle tree
  private particlePoints!: THREE.Points;
  private particleMaterial!: THREE.ShaderMaterial;
  private particleFoliageIndices: number[] = [];
  private particleLightIndices: number[] = [];

  // Topper & ribbons
  private starMesh!: THREE.Mesh;
  private starRingA!: THREE.Mesh;
  private starRingB!: THREE.Mesh;
  private starHalo!: THREE.Sprite;
  private ribbonMesh!: THREE.Mesh;
  private ornaments: OrnamentItem[] = [];
  private photoCards: PhotoCardMesh[] = [];

  // Atmospheric particles
  private snowPoints!: THREE.Points;
  private snowSpeeds = new Float32Array(SNOW_COUNT);
  private fireflyPoints!: THREE.Points;
  private fireflyPhases = new Float32Array(FIREFLY_COUNT);

  // Fireworks + Magic trail pool
  private burstPoints!: THREE.Points;
  private burstParticles: BurstParticle[] = [];
  private meteors: MeteorItem[] = [];
  private wishLanterns: WishLanternItem[] = [];

  private glowTex: THREE.CanvasTexture;
  private snowTex: THREE.CanvasTexture;
  private floorGlowTex: THREE.CanvasTexture;

  private mode: TreeMode = 'TREE';
  private theme: ThemeConfig = THEMES.classic;
  private morphValue = 0;
  private focusedCardIndex = 0;
  private blizzardEnabled = false;
  private beatEnergy = 0;
  private autoMeteorTimer = 2.5;

  // Rotation & zoom targets
  private targetYaw = 0;
  private currentYaw = 0;
  private targetPitch = 0.06;
  private currentPitch = 0.06;
  private targetZoom = 20.8;
  private currentZoom = 20.8;

  // Pointer drag state
  private isDragging = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private lastHandActiveTime = 0;

  private clock = new THREE.Clock();
  private animFrameId: number | null = null;
  private onFocusChange?: (title: string, subtitle: string, visible: boolean) => void;

  constructor(
    canvas: HTMLCanvasElement,
    onFocusChange?: (title: string, subtitle: string, visible: boolean) => void
  ) {
    this.canvas = canvas;
    this.onFocusChange = onFocusChange;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.02;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(this.theme.fogColor, 0.011);

    this.camera = new THREE.PerspectiveCamera(44, window.innerWidth / window.innerHeight, 0.1, 180);
    this.camera.position.set(0, 0.45, this.currentZoom);

    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(window.innerWidth, window.innerHeight),
      this.theme.bloomStrength,
      0.52,
      0.66
    );
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());

    this.glowTex = createGlowTexture(128);
    this.snowTex = createSnowflakeTexture(128);
    this.floorGlowTex = createFloorGlowTexture(512);

    this.setupLights();
    this.buildAuroraSkyDome();
    this.buildBackgroundStars();

    this.scene.add(this.treeGroup);
    this.treeGroup.add(this.photoGroup);
    this.treeGroup.add(this.wishGroup);

    this.buildFloorAndTrunk();
    this.buildSculptedTiers();
    this.buildGiftBoxes();
    this.buildParticleTree();
    this.buildTreeTopperStar();
    this.buildSpiralRibbon();
    this.buildBeadGarland();
    this.buildOrnaments();
    this.buildDefaultPhotoCards();
    this.buildSnowfall();
    this.buildFireflies();
    this.buildBurstPool();
    this.bindInputEvents();

    window.addEventListener('resize', this.handleResize);
    this.startLoop();
  }

  public setMode(nextMode: TreeMode): void {
    if (this.mode === nextMode && nextMode !== 'FOCUS') return;
    this.mode = nextMode;

    if (nextMode === 'FOCUS' && this.photoCards.length > 0) {
      const card = this.photoCards[this.focusedCardIndex % this.photoCards.length];
      this.onFocusChange?.(card.title, card.subtitle, true);
    } else {
      this.onFocusChange?.('', '', false);
    }
  }

  public getMode(): TreeMode {
    return this.mode;
  }

  public focusNextPhoto(): void {
    if (this.photoCards.length === 0) return;
    if (this.mode === 'FOCUS') {
      this.focusedCardIndex = (this.focusedCardIndex + 1) % this.photoCards.length;
    }
    this.setMode('FOCUS');
  }

  public setTheme(themeId: ThemeId): void {
    this.theme = THEMES[themeId];
    this.scene.fog = new THREE.FogExp2(this.theme.fogColor, 0.011);
    this.bloomPass.strength = this.theme.bloomStrength;
    this.updateSkyUniforms();
    this.recolorTreeElements();
    this.triggerFireworkBurst(new THREE.Vector3(0, 4.2, 0));
    this.triggerEnergyWave();
  }

  public getTheme(): ThemeConfig {
    return this.theme;
  }

  public toggleBlizzard(): boolean {
    this.blizzardEnabled = !this.blizzardEnabled;
    const snowMat = this.snowPoints.material as THREE.PointsMaterial;
    snowMat.size = this.blizzardEnabled ? 0.34 : 0.24;
    snowMat.opacity = this.blizzardEnabled ? 0.85 : 0.62;
    return this.blizzardEnabled;
  }

  public pulseBeat(intensity = 0.8): void {
    this.beatEnergy = Math.max(this.beatEnergy, intensity);
  }

  public triggerEnergyWave(): void {
    if (this.particleMaterial) {
      this.particleMaterial.uniforms.uWaveTime.value = this.clock.elapsedTime;
    }
  }

  public triggerFireworkBurst(origin = new THREE.Vector3(0, 3.6, 0)): void {
    const palette = [
      new THREE.Color(this.theme.starColor),
      new THREE.Color(this.theme.lightColors[0]),
      new THREE.Color(this.theme.lightColors[1]),
      new THREE.Color('#ffffff'),
    ];

    let spawned = 0;
    for (const p of this.burstParticles) {
      if (p.life <= 0 && spawned < 130) {
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.acos(2 * Math.random() - 1);
        const speed = 2.8 + Math.random() * 5.6;
        p.pos.copy(origin);
        p.vel.set(
          Math.sin(phi) * Math.cos(theta) * speed,
          Math.cos(phi) * speed + 1.5,
          Math.sin(phi) * Math.sin(theta) * speed
        );
        p.maxLife = 1.0 + Math.random() * 0.9;
        p.life = p.maxLife;
        p.color.copy(palette[spawned % palette.length]);
        spawned++;
      }
    }
  }

  public triggerMeteorShower(count = 4): void {
    for (let i = 0; i < count; i++) {
      this.spawnSingleMeteor(i * 0.15);
    }
    this.triggerEnergyWave();
  }

  public spawnMagicTrail(normX: number, normY: number): void {
    const ndc = new THREE.Vector3(normX * 2 - 1, -(normY * 2 - 1), 0.5);
    ndc.unproject(this.camera);
    const dir = ndc.sub(this.camera.position).normalize();
    const worldPos = this.camera.position.clone().addScaledVector(dir, 14.5);

    const palette = [
      new THREE.Color(this.theme.starColor),
      new THREE.Color(this.theme.auroraColorA),
      new THREE.Color('#ffffff'),
    ];

    let spawned = 0;
    for (const p of this.burstParticles) {
      if (p.life <= 0 && spawned < 7) {
        p.pos.copy(worldPos).add(
          new THREE.Vector3(
            (Math.random() - 0.5) * 0.45,
            (Math.random() - 0.5) * 0.45,
            (Math.random() - 0.5) * 0.45
          )
        );
        p.vel.set(
          (Math.random() - 0.5) * 1.1,
          0.3 + Math.random() * 0.9,
          (Math.random() - 0.5) * 1.1
        );
        p.maxLife = 0.65 + Math.random() * 0.5;
        p.life = p.maxLife;
        p.color.copy(palette[spawned % palette.length]);
        spawned++;
      }
    }
  }

  public addWishLantern(wishText: string): void {
    const clean = wishText.trim() || '圣诞快乐 · 万事顺遂';
    const tex = createWishBannerTexture(clean);
    const group = new THREE.Group();

    const spriteMat = new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
    });
    const banner = new THREE.Sprite(spriteMat);
    banner.scale.set(3.2, 1.0, 1);
    group.add(banner);

    const orbGeo = new THREE.SphereGeometry(0.14, 12, 12);
    const orbMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(this.theme.starColor) });
    const orb = new THREE.Mesh(orbGeo, orbMat);
    orb.position.set(0, 0.72, 0);
    group.add(orb);

    const angle = Math.random() * Math.PI * 2;
    const radius = 4.9 + Math.random() * 1.8;
    const baseY = -1.2 + Math.random() * 5.2;

    this.wishGroup.add(group);
    this.wishLanterns.push({
      group,
      angle,
      radius,
      baseY,
      speed: 0.25 + Math.random() * 0.16,
    });

    // Keep at most 8 active lanterns
    if (this.wishLanterns.length > 8) {
      const oldest = this.wishLanterns.shift();
      if (oldest) this.wishGroup.remove(oldest.group);
    }

    this.triggerMeteorShower(3);
    this.triggerFireworkBurst(new THREE.Vector3(Math.cos(angle) * 3.2, baseY + 1.5, Math.sin(angle) * 3.2));
  }

  public addUserPhoto(file: File): Promise<void> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          const cleanName = file.name.replace(/\.[^/.]+$/, '') || '珍藏瞬间';
          const tex = createPhotoPolaroidTexture(img, cleanName);
          this.appendPhotoCard(tex, cleanName, '你的专属圣诞记忆');
          this.focusedCardIndex = this.photoCards.length - 1;
          this.setMode('FOCUS');
          this.triggerFireworkBurst(new THREE.Vector3(0, 2.5, 0));
          resolve();
        };
        img.onerror = reject;
        img.src = reader.result as string;
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  public applyHandTracking(frame: HandTrackingFrame): void {
    if (!frame.detected) return;
    this.lastHandActiveTime = performance.now();

    const normalizedX = (frame.palmX - 0.5) * 2;
    const normalizedY = (frame.palmY - 0.5) * 2;
    this.targetYaw = normalizedX * Math.PI * 1.15;
    this.targetPitch = THREE.MathUtils.clamp(0.1 + normalizedY * 0.4, -0.32, 0.58);

    if (frame.handSize > 0.04) {
      const desiredZoom = THREE.MathUtils.clamp(24.0 - frame.handSize * 24, 12.5, 25.5);
      this.targetZoom = desiredZoom;
    }

    if (frame.gesture === 'POINTING') {
      this.spawnMagicTrail(frame.indexX, frame.indexY);
    }
  }

  public dispose(): void {
    if (this.animFrameId !== null) {
      cancelAnimationFrame(this.animFrameId);
    }
    window.removeEventListener('resize', this.handleResize);
    this.renderer.dispose();
  }

  private setupLights(): void {
    const hemi = new THREE.HemisphereLight(0xaad4ff, 0x263859, 0.85);
    this.scene.add(hemi);

    const warmKey = new THREE.PointLight(0xffdca0, 48, 38, 1.4);
    warmKey.position.set(5, 6.5, 7);
    this.scene.add(warmKey);

    const coolRim = new THREE.PointLight(0x74c6ff, 34, 42, 1.4);
    coolRim.position.set(-7, 4, -6);
    this.scene.add(coolRim);

    const topStarLight = new THREE.PointLight(0xffe699, 26, 22, 1.5);
    topStarLight.position.set(0, TREE_Y_OFFSET + TREE_HEIGHT + 0.9, 0);
    this.treeGroup.add(topStarLight);
  }

  private buildAuroraSkyDome(): void {
    const geo = new THREE.SphereGeometry(95, 48, 32);
    this.skyMaterial = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uSkyTop: { value: new THREE.Color(this.theme.skyTop) },
        uSkyMid: { value: new THREE.Color(this.theme.skyMid) },
        uSkyBottom: { value: new THREE.Color(this.theme.skyBottom) },
        uAuroraA: { value: new THREE.Color(this.theme.auroraColorA) },
        uAuroraB: { value: new THREE.Color(this.theme.auroraColorB) },
      },
      vertexShader: `
        varying vec3 vWorldDir;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldDir = normalize(position);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uSkyTop;
        uniform vec3 uSkyMid;
        uniform vec3 uSkyBottom;
        uniform vec3 uAuroraA;
        uniform vec3 uAuroraB;
        varying vec3 vWorldDir;

        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
        }

        float noise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          float a = hash(i);
          float b = hash(i + vec2(1.0, 0.0));
          float c = hash(i + vec2(0.0, 1.0));
          float d = hash(i + vec2(1.0, 1.0));
          return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
        }

        void main() {
          float h = clamp(vWorldDir.y * 0.5 + 0.5, 0.0, 1.0);
          vec3 sky = mix(uSkyBottom, uSkyMid, smoothstep(0.18, 0.55, h));
          sky = mix(sky, uSkyTop, smoothstep(0.52, 0.92, h));

          // Animated aurora curtain ribbons across upper sky
          float angle = atan(vWorldDir.z, vWorldDir.x);
          float bandHeight = smoothstep(0.42, 0.72, h) * (1.0 - smoothstep(0.75, 0.98, h));
          float wave1 = sin(angle * 3.0 + uTime * 0.28 + noise(vec2(angle * 2.0, uTime * 0.12)) * 3.0);
          float wave2 = cos(angle * 5.0 - uTime * 0.22 + vWorldDir.y * 4.0);
          float ribbon = smoothstep(0.15, 0.95, wave1 * 0.5 + 0.5) * 0.65 +
                         smoothstep(0.25, 0.95, wave2 * 0.5 + 0.5) * 0.45;
          float curtain = bandHeight * ribbon * 0.48;

          vec3 auroraCol = mix(uAuroraA, uAuroraB, 0.5 + 0.5 * sin(angle * 2.0 - uTime * 0.18));
          sky += auroraCol * curtain;

          // Warm horizon glow behind the tree
          float centerGlow = exp(-abs(vWorldDir.y + 0.08) * 6.0) * 0.16;
          sky += mix(uAuroraA, uAuroraB, 0.5) * centerGlow;

          gl_FragColor = vec4(sky, 1.0);
        }
      `,
    });

    const skyDome = new THREE.Mesh(geo, this.skyMaterial);
    this.scene.add(skyDome);

    // Glowing winter moon in upper right sky
    const moonGeo = new THREE.SphereGeometry(1.6, 24, 24);
    const moonMat = new THREE.MeshBasicMaterial({ color: 0xfff5db });
    const moon = new THREE.Mesh(moonGeo, moonMat);
    moon.position.set(18, 17, -46);
    this.scene.add(moon);

    const haloMat = new THREE.SpriteMaterial({
      map: this.glowTex,
      color: new THREE.Color('#ffecc2'),
      transparent: true,
      opacity: 0.48,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.moonHalo = new THREE.Sprite(haloMat);
    this.moonHalo.scale.set(11, 11, 1);
    moon.add(this.moonHalo);
  }

  private updateSkyUniforms(): void {
    if (!this.skyMaterial) return;
    this.skyMaterial.uniforms.uSkyTop.value.set(this.theme.skyTop);
    this.skyMaterial.uniforms.uSkyMid.value.set(this.theme.skyMid);
    this.skyMaterial.uniforms.uSkyBottom.value.set(this.theme.skyBottom);
    this.skyMaterial.uniforms.uAuroraA.value.set(this.theme.auroraColorA);
    this.skyMaterial.uniforms.uAuroraB.value.set(this.theme.auroraColorB);
    if (this.floorMesh) {
      (this.floorMesh.material as THREE.MeshBasicMaterial).color.set(this.theme.floorGlowColor);
    }
  }

  private buildBackgroundStars(): void {
    const starCount = 1100;
    const positions = new Float32Array(starCount * 3);
    const colors = new Float32Array(starCount * 3);

    for (let i = 0; i < starCount; i++) {
      const r = 34 + Math.random() * 48;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = r * Math.cos(phi);
      positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);

      const tint = 0.78 + Math.random() * 0.22;
      colors[i * 3] = tint;
      colors[i * 3 + 1] = tint * (0.94 + Math.random() * 0.06);
      colors[i * 3 + 2] = 1.0;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const mat = new THREE.PointsMaterial({
      size: 0.36,
      map: this.glowTex,
      vertexColors: true,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.scene.add(new THREE.Points(geo, mat));
  }

  private buildFloorAndTrunk(): void {
    const floorGeo = new THREE.CircleGeometry(7.8, 64);
    floorGeo.rotateX(-Math.PI / 2);
    const floorMat = new THREE.MeshBasicMaterial({
      map: this.floorGlowTex,
      color: new THREE.Color(this.theme.floorGlowColor),
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.floorMesh = new THREE.Mesh(floorGeo, floorMat);
    this.floorMesh.position.set(0, TREE_Y_OFFSET - 0.15, 0);
    this.treeGroup.add(this.floorMesh);

    // Golden-bronze tree trunk
    const trunkGeo = new THREE.CylinderGeometry(0.32, 0.52, 1.4, 16);
    const trunkMat = new THREE.MeshStandardMaterial({
      color: 0x5c3a21,
      metalness: 0.25,
      roughness: 0.72,
    });
    this.trunkMesh = new THREE.Mesh(trunkGeo, trunkMat);
    this.trunkMesh.position.set(0, TREE_Y_OFFSET + 0.55, 0);
    this.treeGroup.add(this.trunkMesh);
  }

  private buildSculptedTiers(): void {
    const tierCount = 7;
    for (let i = 0; i < tierCount; i++) {
      const norm = i / (tierCount - 1); // 0 bottom .. 1 top
      const radius = THREE.MathUtils.lerp(TREE_BASE_RADIUS * 0.94, 0.85, norm);
      const height = THREE.MathUtils.lerp(2.75, 1.75, norm);
      const y = TREE_Y_OFFSET + 1.35 + norm * (TREE_HEIGHT - 2.15);

      const coneGeo = new THREE.ConeGeometry(radius, height, 14, 1, true);
      const colorHex = this.theme.foliageColors[i % this.theme.foliageColors.length];
      const coneMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(colorHex),
        emissive: new THREE.Color(colorHex),
        emissiveIntensity: 0.14,
        metalness: 0.25,
        roughness: 0.55,
        transparent: true,
        opacity: 0.42,
        side: THREE.DoubleSide,
        depthWrite: false,
      });

      const coneMesh = new THREE.Mesh(coneGeo, coneMat);
      coneMesh.position.set(0, y, 0);
      coneMesh.rotation.y = i * 0.45;
      this.treeGroup.add(coneMesh);

      const edges = new THREE.EdgesGeometry(coneGeo);
      const wireMat = new THREE.LineBasicMaterial({
        color: new THREE.Color(this.theme.ribbonColor),
        transparent: true,
        opacity: 0.16,
      });
      const wire = new THREE.LineSegments(edges, wireMat);
      coneMesh.add(wire);

      this.tiers.push({ mesh: coneMesh, wire, baseScale: 1 });
    }
  }

  private buildGiftBoxes(): void {
    const configs = [
      { angle: 0.3, r: 2.35, w: 0.88, h: 0.72, d: 0.88, box: '#d93848', ribbon: '#ffd56b' },
      { angle: 1.4, r: 2.65, w: 0.74, h: 0.92, d: 0.74, box: '#237a57', ribbon: '#ffdf85' },
      { angle: 2.5, r: 2.25, w: 0.95, h: 0.62, d: 0.82, box: '#2e6eb5', ribbon: '#ffffff' },
      { angle: 3.7, r: 2.55, w: 0.78, h: 0.78, d: 0.78, box: '#c95175', ribbon: '#ffe29c' },
      { angle: 4.8, r: 2.15, w: 0.68, h: 0.65, d: 0.68, box: '#e09a3e', ribbon: '#d93848' },
      { angle: 5.7, r: 2.75, w: 0.84, h: 0.58, d: 0.84, box: '#6d44a8', ribbon: '#ffe28a' },
    ];

    configs.forEach((cfg, idx) => {
      const g = new THREE.Group();
      const boxGeo = new THREE.BoxGeometry(cfg.w, cfg.h, cfg.d);
      const boxMat = new THREE.MeshStandardMaterial({
        color: cfg.box,
        metalness: 0.25,
        roughness: 0.38,
      });
      g.add(new THREE.Mesh(boxGeo, boxMat));

      const ribMat = new THREE.MeshStandardMaterial({
        color: cfg.ribbon,
        emissive: cfg.ribbon,
        emissiveIntensity: 0.22,
        metalness: 0.7,
        roughness: 0.25,
      });
      const rib1 = new THREE.Mesh(
        new THREE.BoxGeometry(cfg.w + 0.03, cfg.h + 0.03, cfg.d * 0.18),
        ribMat
      );
      const rib2 = new THREE.Mesh(
        new THREE.BoxGeometry(cfg.w * 0.18, cfg.h + 0.03, cfg.d + 0.03),
        ribMat
      );
      g.add(rib1, rib2);

      const treePos = new THREE.Vector3(
        Math.cos(cfg.angle) * cfg.r,
        TREE_Y_OFFSET + cfg.h * 0.5 - 0.1,
        Math.sin(cfg.angle) * cfg.r
      );
      const scatterPos = new THREE.Vector3(
        Math.cos(cfg.angle) * (6.8 + (idx % 2) * 1.4),
        -3.2 + idx * 1.1,
        Math.sin(cfg.angle) * (6.8 + (idx % 2) * 1.4)
      );

      g.position.copy(treePos);
      g.rotation.y = cfg.angle + 0.4;
      this.treeGroup.add(g);

      this.giftBoxes.push({
        group: g,
        treePos,
        scatterPos,
        treeRotY: cfg.angle + 0.4,
        phase: idx * 0.9,
      });
    });
  }

  private buildParticleTree(): void {
    const treePositions = new Float32Array(PARTICLE_COUNT * 3);
    const scatterPositions = new Float32Array(PARTICLE_COUNT * 3);
    const colors = new Float32Array(PARTICLE_COUNT * 3);
    const sizes = new Float32Array(PARTICLE_COUNT);
    const phases = new Float32Array(PARTICLE_COUNT);

    this.particleFoliageIndices = [];
    this.particleLightIndices = [];

    const goldenAngle = Math.PI * (3 - Math.sqrt(5));

    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const t = i / PARTICLE_COUNT;
      const heightNorm = 1 - Math.pow(1 - t, 0.85);
      const y = TREE_Y_OFFSET + 0.45 + heightNorm * (TREE_HEIGHT - 0.45);

      const tierWave = 1 + 0.15 * Math.sin(heightNorm * Math.PI * 12.0);
      const maxR = (1 - heightNorm * 0.95) * TREE_BASE_RADIUS * tierWave;

      const isOuterLight = i % 4 === 0;
      const radialFraction = isOuterLight
        ? 0.88 + Math.random() * 0.16
        : 0.24 + Math.sqrt(Math.random()) * 0.74;
      const radius = maxR * radialFraction;
      const angle = i * goldenAngle + Math.random() * 0.32;

      treePositions[i * 3] = Math.cos(angle) * radius;
      treePositions[i * 3 + 1] = y + (Math.random() - 0.5) * 0.18;
      treePositions[i * 3 + 2] = Math.sin(angle) * radius;

      const scatterR = 4.5 + Math.pow(Math.random(), 0.72) * 10.5;
      const scatterTheta = angle * 0.68 + (Math.random() - 0.5) * 1.4;
      const scatterPhi = Math.acos(2 * Math.random() - 1);
      scatterPositions[i * 3] = scatterR * Math.sin(scatterPhi) * Math.cos(scatterTheta);
      scatterPositions[i * 3 + 1] = scatterR * Math.cos(scatterPhi) * 0.72 + 0.4;
      scatterPositions[i * 3 + 2] = scatterR * Math.sin(scatterPhi) * Math.sin(scatterTheta);

      if (isOuterLight) {
        this.particleLightIndices.push(i);
        sizes[i] = 10 + Math.random() * 9.5;
      } else {
        this.particleFoliageIndices.push(i);
        sizes[i] = 5.0 + Math.random() * 6.0;
      }
      phases[i] = Math.random() * Math.PI * 2;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(treePositions.slice(), 3));
    geo.setAttribute('aTreePos', new THREE.BufferAttribute(treePositions, 3));
    geo.setAttribute('aScatterPos', new THREE.BufferAttribute(scatterPositions, 3));
    geo.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));

    this.particleMaterial = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uMorph: { value: 0 },
        uBeat: { value: 0 },
        uWaveTime: { value: -10 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) },
        uTexture: { value: this.glowTex },
      },
      vertexShader: `
        attribute vec3 aTreePos;
        attribute vec3 aScatterPos;
        attribute vec3 aColor;
        attribute float aSize;
        attribute float aPhase;

        uniform float uTime;
        uniform float uMorph;
        uniform float uBeat;
        uniform float uWaveTime;
        uniform float uPixelRatio;

        varying vec3 vColor;
        varying float vAlpha;

        void main() {
          vec3 mixed = mix(aTreePos, aScatterPos, uMorph);

          float driftAmp = mix(0.032, 0.25, uMorph);
          mixed.x += sin(uTime * 1.15 + aPhase) * driftAmp;
          mixed.y += cos(uTime * 0.95 + aPhase * 1.3) * driftAmp;
          mixed.z += sin(uTime * 1.05 + aPhase * 0.7) * driftAmp;

          // Rising magic wave from base to star
          float waveAge = uTime - uWaveTime;
          float waveFront = -5.0 + waveAge * 11.5;
          float waveBoost = 0.0;
          if (waveAge > 0.0 && waveAge < 1.6) {
            float dist = abs(mixed.y - waveFront);
            waveBoost = exp(-dist * dist * 1.1);
          }

          vec4 mvPosition = modelViewMatrix * vec4(mixed, 1.0);
          gl_Position = projectionMatrix * mvPosition;

          float twinkle = 0.72 + 0.28 * sin(uTime * 2.8 + aPhase);
          float pulseSize = 1.0 + uBeat * 0.24 + waveBoost * 0.85;
          gl_PointSize = (aSize * twinkle * pulseSize * uPixelRatio) * (15.5 / max(-mvPosition.z, 2.5));

          vColor = mix(aColor, vec3(1.0, 0.96, 0.82), waveBoost * 0.7 + uBeat * 0.14);
          vAlpha = 0.34 + 0.24 * twinkle + waveBoost * 0.45;
        }
      `,
      fragmentShader: `
        uniform sampler2D uTexture;
        varying vec3 vColor;
        varying float vAlpha;

        void main() {
          vec4 tex = texture2D(uTexture, gl_PointCoord);
          if (tex.a < 0.06) discard;
          gl_FragColor = vec4(vColor * 0.78, tex.a * vAlpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.particlePoints = new THREE.Points(geo, this.particleMaterial);
    this.treeGroup.add(this.particlePoints);
    this.applyParticleThemeColors();
  }

  private applyParticleThemeColors(): void {
    const colorAttr = this.particlePoints.geometry.getAttribute('aColor') as THREE.BufferAttribute;
    const foliagePalette = this.theme.foliageColors.map((c) => new THREE.Color(c));
    const lightPalette = this.theme.lightColors.map((c) => new THREE.Color(c));

    for (const idx of this.particleFoliageIndices) {
      const c = foliagePalette[idx % foliagePalette.length];
      colorAttr.setXYZ(idx, c.r, c.g, c.b);
    }
    for (const idx of this.particleLightIndices) {
      const c = lightPalette[idx % lightPalette.length];
      colorAttr.setXYZ(idx, c.r, c.g, c.b);
    }
    colorAttr.needsUpdate = true;
  }

  private buildTreeTopperStar(): void {
    const shape = new THREE.Shape();
    const spikes = 5;
    const outerR = 0.78;
    const innerR = 0.34;
    for (let i = 0; i < spikes * 2; i++) {
      const r = i % 2 === 0 ? outerR : innerR;
      const angle = (i * Math.PI) / spikes - Math.PI / 2;
      const x = Math.cos(angle) * r;
      const y = Math.sin(angle) * r;
      if (i === 0) shape.moveTo(x, y);
      else shape.lineTo(x, y);
    }
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.18,
      bevelEnabled: true,
      bevelThickness: 0.07,
      bevelSize: 0.05,
      bevelSegments: 3,
    });
    geo.center();

    const mat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(this.theme.starColor),
      emissive: new THREE.Color(this.theme.starColor),
      emissiveIntensity: 1.55,
      metalness: 0.72,
      roughness: 0.16,
    });

    this.starMesh = new THREE.Mesh(geo, mat);
    this.starMesh.position.set(0, TREE_Y_OFFSET + TREE_HEIGHT + 0.58, 0);
    this.treeGroup.add(this.starMesh);

    // Armillary golden light rings orbiting the topper star
    const ringGeo = new THREE.TorusGeometry(1.06, 0.025, 10, 48);
    const ringMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(this.theme.starColor),
      emissive: new THREE.Color(this.theme.starColor),
      emissiveIntensity: 1.1,
      metalness: 0.85,
      roughness: 0.15,
    });
    this.starRingA = new THREE.Mesh(ringGeo, ringMat);
    this.starRingA.rotation.x = 0.55;
    this.starMesh.add(this.starRingA);

    this.starRingB = new THREE.Mesh(ringGeo, ringMat);
    this.starRingB.scale.setScalar(0.84);
    this.starRingB.rotation.y = 0.85;
    this.starMesh.add(this.starRingB);

    const haloMat = new THREE.SpriteMaterial({
      map: this.glowTex,
      color: new THREE.Color(this.theme.starColor),
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.starHalo = new THREE.Sprite(haloMat);
    this.starHalo.scale.set(3.8, 3.8, 1);
    this.starMesh.add(this.starHalo);
  }

  private buildSpiralRibbon(): void {
    const points: THREE.Vector3[] = [];
    const turns = 5.0;
    const steps = 180;

    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const y = TREE_Y_OFFSET + 0.5 + t * (TREE_HEIGHT - 0.65);
      const r = (1 - t * 0.93) * (TREE_BASE_RADIUS + 0.18);
      const angle = t * Math.PI * 2 * turns;
      points.push(new THREE.Vector3(Math.cos(angle) * r, y, Math.sin(angle) * r));
    }

    const curve = new THREE.CatmullRomCurve3(points);
    const geo = new THREE.TubeGeometry(curve, 200, 0.045, 8, false);
    const mat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(this.theme.ribbonColor),
      emissive: new THREE.Color(this.theme.ribbonColor),
      emissiveIntensity: 0.95,
      metalness: 0.85,
      roughness: 0.2,
      transparent: true,
      opacity: 0.92,
    });

    this.ribbonMesh = new THREE.Mesh(geo, mat);
    this.treeGroup.add(this.ribbonMesh);
  }

  private buildBeadGarland(): void {
    const beadCount = 150;
    const beadGeo = new THREE.SphereGeometry(0.065, 10, 10);
    const beadMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(this.theme.lightColors[0]),
      emissive: new THREE.Color(this.theme.lightColors[0]),
      emissiveIntensity: 1.2,
      metalness: 0.6,
      roughness: 0.2,
    });
    this.beadInstancedMesh = new THREE.InstancedMesh(beadGeo, beadMat, beadCount);
    const turns = 4.5;

    for (let i = 0; i < beadCount; i++) {
      const t = i / beadCount;
      const y = TREE_Y_OFFSET + 0.55 + t * (TREE_HEIGHT - 0.75);
      const r = (1 - t * 0.92) * (TREE_BASE_RADIUS + 0.24);
      const angle = -t * Math.PI * 2 * turns + Math.PI;
      const treePos = new THREE.Vector3(Math.cos(angle) * r, y, Math.sin(angle) * r);
      const scatterPos = new THREE.Vector3(
        Math.cos(angle) * (6.0 + Math.sin(i) * 2.5),
        (t - 0.5) * 9.0,
        Math.sin(angle) * (6.0 + Math.cos(i) * 2.5)
      );
      this.beadTreePositions.push(treePos);
      this.beadScatterPositions.push(scatterPos);
    }

    this.treeGroup.add(this.beadInstancedMesh);
  }

  private buildOrnaments(): void {
    const sphereGeo = new THREE.SphereGeometry(0.22, 20, 20);
    const crystalGeo = new THREE.OctahedronGeometry(0.25, 0);
    const total = 70;

    for (let i = 0; i < total; i++) {
      const t = 0.08 + (i / total) * 0.85;
      const y = TREE_Y_OFFSET + 0.4 + t * (TREE_HEIGHT - 0.4);
      const radius = (1 - t * 0.91) * (TREE_BASE_RADIUS - 0.04);
      const angle = i * 2.39996;

      const treePos = new THREE.Vector3(
        Math.cos(angle) * radius,
        y,
        Math.sin(angle) * radius
      );

      const sr = 5.4 + Math.random() * 7.6;
      const sTheta = angle + Math.random();
      const sPhi = Math.acos(2 * Math.random() - 1);
      const scatterPos = new THREE.Vector3(
        sr * Math.sin(sPhi) * Math.cos(sTheta),
        sr * Math.cos(sPhi) * 0.7 + 0.5,
        sr * Math.sin(sPhi) * Math.sin(sTheta)
      );

      const kind: OrnamentItem['kind'] = i % 3 === 0 ? 'crystal' : 'sphere';
      const colorHex = this.theme.ornamentColors[i % this.theme.ornamentColors.length];
      const mat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(colorHex),
        emissive: new THREE.Color(colorHex),
        emissiveIntensity: kind === 'crystal' ? 0.65 : 0.25,
        metalness: 0.82,
        roughness: 0.16,
      });

      const mesh = new THREE.Mesh(kind === 'crystal' ? crystalGeo : sphereGeo, mat);
      mesh.position.copy(treePos);
      const scale = 0.76 + (i % 4) * 0.14;
      mesh.scale.setScalar(scale);

      this.treeGroup.add(mesh);
      this.ornaments.push({
        mesh,
        treePos,
        scatterPos,
        phase: Math.random() * Math.PI * 2,
        spinSpeed: 0.4 + Math.random() * 0.9,
        kind,
      });
    }
  }

  private buildDefaultPhotoCards(): void {
    const defaults: Array<{
      title: string;
      subtitle: string;
      palette: [string, string];
      motif: 'tree' | 'star' | 'gift' | 'snow';
    }> = [
      {
        title: '星光圣诞夜',
        subtitle: 'May your holidays sparkle with joy',
        palette: ['#12382b', '#0a1f1c'],
        motif: 'tree',
      },
      {
        title: '冬日许愿星',
        subtitle: 'Make a wish under the northern star',
        palette: ['#182848', '#2c4875'],
        motif: 'star',
      },
      {
        title: '暖冬礼遇',
        subtitle: 'Peace, warmth & golden moments',
        palette: ['#4d1624', '#260b14'],
        motif: 'gift',
      },
      {
        title: '初雪降临',
        subtitle: 'Silent night, glowing snow',
        palette: ['#143d59', '#0a1f33'],
        motif: 'snow',
      },
      {
        title: '岁末欢聚',
        subtitle: 'Merry Christmas & Happy 2026',
        palette: ['#2e1d36', '#160d1c'],
        motif: 'tree',
      },
    ];

    defaults.forEach((d) => {
      const tex = createWishCardTexture(d.title, d.subtitle, d.palette, d.motif);
      this.appendPhotoCard(tex, d.title, d.subtitle);
    });
  }

  private appendPhotoCard(tex: THREE.CanvasTexture, title: string, subtitle: string): void {
    const idx = this.photoCards.length;
    const cardGroup = new THREE.Group();

    const frameGeo = new THREE.BoxGeometry(1.42, 1.66, 0.05);
    const frameMat = new THREE.MeshStandardMaterial({
      color: 0xd9cfbe,
      metalness: 0.08,
      roughness: 0.65,
    });
    cardGroup.add(new THREE.Mesh(frameGeo, frameMat));

    const faceGeo = new THREE.PlaneGeometry(1.36, 1.6);
    const faceMat = new THREE.MeshBasicMaterial({ map: tex, color: 0xe3e3e3 });
    const frontMesh = new THREE.Mesh(faceGeo, faceMat);
    frontMesh.position.z = 0.028;
    cardGroup.add(frontMesh);

    const backMesh = new THREE.Mesh(faceGeo, faceMat);
    backMesh.position.z = -0.028;
    backMesh.rotation.y = Math.PI;
    cardGroup.add(backMesh);

    const t = 0.22 + ((idx % 6) / 6) * 0.54;
    const y = TREE_Y_OFFSET + 0.5 + t * (TREE_HEIGHT - 0.5);
    const r = (1 - t * 0.88) * TREE_BASE_RADIUS + 0.64;
    const angle = idx * 1.25 + 0.4;

    const treePos = new THREE.Vector3(Math.cos(angle) * r, y, Math.sin(angle) * r);
    const scatterPos = new THREE.Vector3(
      Math.cos(angle) * (6.2 + (idx % 3) * 1.4),
      ((idx % 5) - 2) * 1.45,
      Math.sin(angle) * (6.2 + (idx % 3) * 1.4)
    );

    cardGroup.position.copy(treePos);
    cardGroup.userData.cardIndex = idx;

    this.photoGroup.add(cardGroup);
    this.photoCards.push({
      group: cardGroup,
      title,
      subtitle,
      treePos,
      treeRotY: -angle + Math.PI / 2,
      scatterPos,
      phase: idx * 1.1,
    });
  }

  private buildSnowfall(): void {
    const positions = new Float32Array(SNOW_COUNT * 3);
    for (let i = 0; i < SNOW_COUNT; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 38;
      positions[i * 3 + 1] = (Math.random() - 0.5) * 26;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 38;
      this.snowSpeeds[i] = 0.8 + Math.random() * 1.5;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    const mat = new THREE.PointsMaterial({
      size: 0.24,
      map: this.snowTex,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.snowPoints = new THREE.Points(geo, mat);
    this.scene.add(this.snowPoints);
  }

  private buildFireflies(): void {
    const positions = new Float32Array(FIREFLY_COUNT * 3);
    for (let i = 0; i < FIREFLY_COUNT; i++) {
      const r = 2.0 + Math.random() * 6.5;
      const a = Math.random() * Math.PI * 2;
      positions[i * 3] = Math.cos(a) * r;
      positions[i * 3 + 1] = -5 + Math.random() * 12;
      positions[i * 3 + 2] = Math.sin(a) * r;
      this.fireflyPhases[i] = Math.random() * Math.PI * 2;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    const mat = new THREE.PointsMaterial({
      size: 0.26,
      color: new THREE.Color(this.theme.starColor),
      map: this.glowTex,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.fireflyPoints = new THREE.Points(geo, mat);
    this.treeGroup.add(this.fireflyPoints);
  }

  private buildBurstPool(): void {
    const positions = new Float32Array(BURST_POOL_SIZE * 3);
    const colors = new Float32Array(BURST_POOL_SIZE * 3);

    for (let i = 0; i < BURST_POOL_SIZE; i++) {
      this.burstParticles.push({
        pos: new THREE.Vector3(0, -100, 0),
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: 1,
        color: new THREE.Color('#ffe49e'),
      });
      positions[i * 3 + 1] = -100;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const mat = new THREE.PointsMaterial({
      size: 0.42,
      map: this.glowTex,
      vertexColors: true,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.burstPoints = new THREE.Points(geo, mat);
    this.scene.add(this.burstPoints);
  }

  private spawnSingleMeteor(delay = 0): void {
    const startX = -18 + Math.random() * 24;
    const startY = 12 + Math.random() * 8;
    const startZ = -26 - Math.random() * 16;

    const pos = new THREE.Vector3(startX, startY, startZ);
    const vel = new THREE.Vector3(16 + Math.random() * 8, -(8 + Math.random() * 4), 2);

    const pts = [pos.clone(), pos.clone().addScaledVector(vel, -0.14)];
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const mat = new THREE.LineBasicMaterial({
      color: new THREE.Color(this.theme.starColor),
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
    });
    const line = new THREE.Line(geo, mat);
    this.scene.add(line);

    this.meteors.push({
      line,
      pos,
      vel,
      life: 1.1 + delay,
      maxLife: 1.1,
    });
  }

  private recolorTreeElements(): void {
    this.applyParticleThemeColors();

    const starMat = this.starMesh.material as THREE.MeshStandardMaterial;
    starMat.color.set(this.theme.starColor);
    starMat.emissive.set(this.theme.starColor);
    (this.starRingA.material as THREE.MeshStandardMaterial).color.set(this.theme.starColor);
    (this.starRingA.material as THREE.MeshStandardMaterial).emissive.set(this.theme.starColor);
    this.starHalo.material.color.set(this.theme.starColor);

    const ribbonMat = this.ribbonMesh.material as THREE.MeshStandardMaterial;
    ribbonMat.color.set(this.theme.ribbonColor);
    ribbonMat.emissive.set(this.theme.ribbonColor);

    const beadMat = this.beadInstancedMesh.material as THREE.MeshStandardMaterial;
    beadMat.color.set(this.theme.lightColors[0]);
    beadMat.emissive.set(this.theme.lightColors[0]);

    (this.fireflyPoints.material as THREE.PointsMaterial).color.set(this.theme.starColor);

    this.tiers.forEach((tier, i) => {
      const hex = this.theme.foliageColors[i % this.theme.foliageColors.length];
      const mat = tier.mesh.material as THREE.MeshStandardMaterial;
      mat.color.set(hex);
      mat.emissive.set(hex);
      (tier.wire.material as THREE.LineBasicMaterial).color.set(this.theme.ribbonColor);
    });

    this.ornaments.forEach((orn, i) => {
      const hex = this.theme.ornamentColors[i % this.theme.ornamentColors.length];
      const mat = orn.mesh.material as THREE.MeshStandardMaterial;
      mat.color.set(hex);
      mat.emissive.set(hex);
    });
  }

  private bindInputEvents(): void {
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downX = 0;
    let downY = 0;

    this.canvas.addEventListener('pointerdown', (e) => {
      this.isDragging = true;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      downX = e.clientX;
      downY = e.clientY;
    });

    window.addEventListener('pointermove', (e) => {
      // Shift+hover or dragging draws subtle stardust trail
      if (e.shiftKey) {
        this.spawnMagicTrail(e.clientX / window.innerWidth, e.clientY / window.innerHeight);
      }
      if (!this.isDragging) return;
      const dx = e.clientX - this.lastPointerX;
      const dy = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;

      this.targetYaw += dx * 0.008;
      this.targetPitch = THREE.MathUtils.clamp(this.targetPitch + dy * 0.005, -0.35, 0.62);
    });

    window.addEventListener('pointerup', (e) => {
      if (!this.isDragging) return;
      this.isDragging = false;

      const moveDist = Math.hypot(e.clientX - downX, e.clientY - downY);
      if (moveDist < 6) {
        const rect = this.canvas.getBoundingClientRect();
        pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(pointer, this.camera);
        const hits = raycaster.intersectObjects(this.photoGroup.children, true);
        if (hits.length > 0) {
          let obj: THREE.Object3D | null = hits[0].object;
          while (obj && obj.userData.cardIndex === undefined) {
            obj = obj.parent;
          }
          if (obj && typeof obj.userData.cardIndex === 'number') {
            this.focusedCardIndex = obj.userData.cardIndex;
            this.setMode('FOCUS');
            return;
          }
        }

        // Clicking elsewhere on the tree/sky sends a magic energy wave + sparkle burst!
        this.triggerEnergyWave();
        const clickWorld = new THREE.Vector3(pointer.x * 4.5, pointer.y * 4.5 + 0.5, 1.5);
        this.triggerFireworkBurst(clickWorld);
      }
    });

    this.canvas.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        this.targetZoom = THREE.MathUtils.clamp(this.targetZoom + e.deltaY * 0.01, 11.5, 26.5);
      },
      { passive: false }
    );
  }

  private handleResize = (): void => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.composer.setSize(w, h);
    this.bloomPass.resolution.set(w, h);
    if (this.particleMaterial) {
      this.particleMaterial.uniforms.uPixelRatio.value = Math.min(window.devicePixelRatio, 2);
    }
  };

  private startLoop(): void {
    const dummy = new THREE.Object3D();

    const tick = (): void => {
      this.animFrameId = requestAnimationFrame(tick);
      const dt = Math.min(this.clock.getDelta(), 0.05);
      const elapsed = this.clock.elapsedTime;

      this.beatEnergy = Math.max(0, this.beatEnergy - dt * 2.4);

      if (this.skyMaterial) {
        this.skyMaterial.uniforms.uTime.value = elapsed;
      }

      // Periodic ambient shooting star
      this.autoMeteorTimer -= dt;
      if (this.autoMeteorTimer <= 0) {
        this.spawnSingleMeteor();
        this.autoMeteorTimer = 4.5 + Math.random() * 5.0;
      }

      const handRecentlyActive = performance.now() - this.lastHandActiveTime < 750;
      if (!this.isDragging && !handRecentlyActive && this.mode !== 'FOCUS') {
        this.targetYaw += dt * 0.22;
      }

      this.currentYaw = THREE.MathUtils.lerp(this.currentYaw, this.targetYaw, 1 - Math.exp(-5.5 * dt));
      this.currentPitch = THREE.MathUtils.lerp(this.currentPitch, this.targetPitch, 1 - Math.exp(-5.5 * dt));
      this.currentZoom = THREE.MathUtils.lerp(this.currentZoom, this.targetZoom, 1 - Math.exp(-5.5 * dt));

      this.treeGroup.rotation.y = this.currentYaw;
      this.treeGroup.rotation.x = this.currentPitch;

      const desiredZoom = this.mode === 'FOCUS' ? 16.5 : this.currentZoom;
      this.camera.position.z = THREE.MathUtils.lerp(
        this.camera.position.z,
        desiredZoom,
        1 - Math.exp(-4.5 * dt)
      );

      const targetMorph = this.mode === 'SCATTER' ? 1.0 : this.mode === 'FOCUS' ? 0.55 : 0.0;
      this.morphValue = THREE.MathUtils.lerp(this.morphValue, targetMorph, 1 - Math.exp(-4.2 * dt));

      this.particleMaterial.uniforms.uTime.value = elapsed;
      this.particleMaterial.uniforms.uMorph.value = this.morphValue;
      this.particleMaterial.uniforms.uBeat.value = this.beatEnergy;

      // Sculpted pine tiers + trunk + pedestal fade smoothly during scatter
      const treeSolidFactor = Math.max(0.01, 1 - this.morphValue * 1.25);
      this.tiers.forEach((tier) => {
        tier.mesh.scale.setScalar(treeSolidFactor);
        tier.mesh.visible = treeSolidFactor > 0.04;
      });
      this.trunkMesh.scale.setScalar(treeSolidFactor);
      this.trunkMesh.visible = treeSolidFactor > 0.04;
      (this.floorMesh.material as THREE.MeshBasicMaterial).opacity = 0.85 * treeSolidFactor;

      // Gift boxes interpolation
      this.giftBoxes.forEach((gb) => {
        gb.group.position.lerpVectors(gb.treePos, gb.scatterPos, this.morphValue);
        gb.group.position.y += Math.sin(elapsed * 1.3 + gb.phase) * 0.1 * this.morphValue;
        gb.group.rotation.y = gb.treeRotY + this.morphValue * elapsed * 0.4;
      });

      // Topper star & armillary rings
      const starTargetScale = THREE.MathUtils.lerp(1.0, 0.42, this.morphValue);
      this.starMesh.scale.setScalar(
        starTargetScale * (1 + 0.06 * Math.sin(elapsed * 2.5) + this.beatEnergy * 0.14)
      );
      this.starMesh.rotation.y = elapsed * 0.85;
      this.starRingA.rotation.z = elapsed * 1.1;
      this.starRingB.rotation.x = -elapsed * 0.9;
      this.starHalo.material.opacity = THREE.MathUtils.lerp(0.88, 0.3, this.morphValue) + this.beatEnergy * 0.2;

      // Spiral ribbon
      const ribbonMat = this.ribbonMesh.material as THREE.MeshStandardMaterial;
      ribbonMat.opacity = Math.max(0, 0.92 * (1 - this.morphValue * 1.45));
      this.ribbonMesh.visible = ribbonMat.opacity > 0.02;

      // Bead garland instanced mesh
      for (let i = 0; i < this.beadTreePositions.length; i++) {
        dummy.position.lerpVectors(this.beadTreePositions[i], this.beadScatterPositions[i], this.morphValue);
        const s = 0.85 + 0.25 * Math.sin(elapsed * 3.0 + i * 0.4) + this.beatEnergy * 0.3;
        dummy.scale.setScalar(s);
        dummy.updateMatrix();
        this.beadInstancedMesh.setMatrixAt(i, dummy.matrix);
      }
      this.beadInstancedMesh.instanceMatrix.needsUpdate = true;

      // Ornaments
      for (const orn of this.ornaments) {
        orn.mesh.position.lerpVectors(orn.treePos, orn.scatterPos, this.morphValue);
        orn.mesh.position.y += Math.sin(elapsed * 1.4 + orn.phase) * 0.06 * (0.3 + this.morphValue);
        orn.mesh.rotation.y += dt * orn.spinSpeed;
      }

      // Wish lanterns orbiting gently
      this.wishLanterns.forEach((wl, idx) => {
        wl.angle += dt * wl.speed;
        wl.group.position.set(
          Math.cos(wl.angle) * wl.radius,
          wl.baseY + Math.sin(elapsed * 1.2 + idx) * 0.35,
          Math.sin(wl.angle) * wl.radius
        );
      });

      this.updatePhotoCards(elapsed, dt);
      this.updateSnowfall(elapsed, dt);
      this.updateFireflies(elapsed, dt);
      this.updateMeteors(dt);
      this.updateBursts(dt);

      this.composer.render();
    };
    tick();
  }

  private updatePhotoCards(elapsed: number, dt: number): void {
    const activeIndex = this.focusedCardIndex % Math.max(1, this.photoCards.length);
    const invTreeQuat = this.treeGroup.quaternion.clone().invert();

    this.photoCards.forEach((card, idx) => {
      const isFocused = this.mode === 'FOCUS' && idx === activeIndex;

      if (isFocused) {
        const worldTarget = new THREE.Vector3(0, 0.65, this.camera.position.z - 5.6);
        const localTarget = this.treeGroup.worldToLocal(worldTarget.clone());

        card.group.position.lerp(localTarget, 1 - Math.exp(-6.5 * dt));
        card.group.quaternion.slerp(invTreeQuat, 1 - Math.exp(-7.0 * dt));
        const pulseScale = 1.42 + Math.sin(elapsed * 1.8) * 0.02;
        card.group.scale.lerp(new THREE.Vector3(pulseScale, pulseScale, pulseScale), 1 - Math.exp(-6.5 * dt));
      } else {
        const basePos = new THREE.Vector3().lerpVectors(card.treePos, card.scatterPos, this.morphValue);
        basePos.y += Math.sin(elapsed * 1.2 + card.phase) * 0.08;
        card.group.position.lerp(basePos, 1 - Math.exp(-5.0 * dt));

        const targetQuat = new THREE.Quaternion().setFromEuler(
          new THREE.Euler(0, card.treeRotY + Math.sin(elapsed * 0.8 + card.phase) * 0.08, 0)
        );
        card.group.quaternion.slerp(targetQuat, 1 - Math.exp(-5.0 * dt));

        const restScale = this.mode === 'FOCUS' ? 0.56 : 0.72;
        card.group.scale.lerp(new THREE.Vector3(restScale, restScale, restScale), 1 - Math.exp(-5.0 * dt));
      }
    });
  }

  private updateSnowfall(elapsed: number, dt: number): void {
    const posAttr = this.snowPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
    const speedMult = this.blizzardEnabled ? 2.8 : 1.0;
    const windX = this.blizzardEnabled ? 1.8 : 0.25;

    for (let i = 0; i < SNOW_COUNT; i++) {
      let x = posAttr.getX(i);
      let y = posAttr.getY(i);
      let z = posAttr.getZ(i);

      y -= this.snowSpeeds[i] * speedMult * dt;
      x += (Math.sin(elapsed * 0.65 + i) * 0.28 + windX) * dt;

      if (y < -12) {
        y = 14;
        x = (Math.random() - 0.5) * 38;
        z = (Math.random() - 0.5) * 38;
      }
      if (x > 19) x = -19;
      posAttr.setXYZ(i, x, y, z);
    }
    posAttr.needsUpdate = true;
  }

  private updateFireflies(elapsed: number, dt: number): void {
    const posAttr = this.fireflyPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < FIREFLY_COUNT; i++) {
      let x = posAttr.getX(i);
      let y = posAttr.getY(i);
      let z = posAttr.getZ(i);

      y += dt * (0.35 + 0.15 * Math.sin(this.fireflyPhases[i]));
      x += Math.sin(elapsed * 1.1 + this.fireflyPhases[i]) * 0.3 * dt;
      z += Math.cos(elapsed * 0.9 + this.fireflyPhases[i]) * 0.3 * dt;

      if (y > 7.5) y = -5.0;
      posAttr.setXYZ(i, x, y, z);
    }
    posAttr.needsUpdate = true;
  }

  private updateMeteors(dt: number): void {
    for (let i = this.meteors.length - 1; i >= 0; i--) {
      const m = this.meteors[i];
      m.life -= dt;
      if (m.life <= 0) {
        this.scene.remove(m.line);
        m.line.geometry.dispose();
        this.meteors.splice(i, 1);
        continue;
      }
      if (m.life <= m.maxLife) {
        m.pos.addScaledVector(m.vel, dt);
        const tail = m.pos.clone().addScaledVector(m.vel, -0.18);
        m.line.geometry.setFromPoints([m.pos, tail]);
        (m.line.material as THREE.LineBasicMaterial).opacity = Math.min(1, m.life / m.maxLife);
      }
    }
  }

  private updateBursts(dt: number): void {
    const posAttr = this.burstPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
    const colAttr = this.burstPoints.geometry.getAttribute('color') as THREE.BufferAttribute;
    let dirty = false;

    for (let i = 0; i < BURST_POOL_SIZE; i++) {
      const p = this.burstParticles[i];
      if (p.life > 0) {
        dirty = true;
        p.life -= dt;
        p.vel.y -= 3.2 * dt;
        p.vel.multiplyScalar(0.985);
        p.pos.addScaledVector(p.vel, dt);

        const fade = Math.max(0, p.life / p.maxLife);
        posAttr.setXYZ(i, p.pos.x, p.pos.y, p.pos.z);
        colAttr.setXYZ(i, p.color.r * fade, p.color.g * fade, p.color.b * fade);
      } else if (posAttr.getY(i) > -90) {
        dirty = true;
        posAttr.setXYZ(i, 0, -100, 0);
      }
    }

    if (dirty) {
      posAttr.needsUpdate = true;
      colAttr.needsUpdate = true;
    }
  }
}
