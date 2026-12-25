import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { soundEngine } from '../audio/soundEngine';
import { getPawnOffsetOnTile } from '../data/board';
import type { Player } from '../types/game';
import {
  createContactShadowTexture,
  createDiceFaceTexture,
  createGoldenDiceFaceTexture,
  createPawnBadgeTexture,
  createSnowflakeTexture,
  createTileFaceTexture,
  createTrailTexture,
  createWaterTexture,
  createWoodTexture,
} from './proceduralTextures';
import {
  TERRAIN_SIZE_X,
  TERRAIN_SIZE_Z,
  WATER_LEVEL,
  WORLD_D,
  WORLD_TILES,
  WORLD_W,
  groundHeightAt,
  riverCenterXAtZ,
  terrainColorAt,
} from './terrainMath';

export type DiceVisualMode = 'hidden' | 'ready' | 'rolling' | 'result';
export type DiceStyle = 'classic' | 'gold';
export type CameraMode = 'title' | 'lobby' | 'overview' | 'turn_focus' | 'roll' | 'follow_pawn' | 'victory';

interface PawnActor {
  playerId: string;
  group: THREE.Group;
  bodyMesh: THREE.Mesh;
  badgeMesh: THREE.Mesh;
  badgeMat: THREE.MeshStandardMaterial;
  haloMesh: THREE.Mesh;
  contactShadow: THREE.Mesh;
  currentX: number;
  currentY: number;
  currentZ: number;
  hopProgress: number;
  hopFrom: THREE.Vector3;
  hopTo: THREE.Vector3;
  hopDuration: number;
  squashVel: number;
  squashScale: number;
  clashTimer: number;
  lastInitials: string;
  lastHex: string;
}

interface BurstParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
}

// Reusable math scratch objects (zero per-frame GC)
const _v3 = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _qTarget = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _dummy = new THREE.Object3D();
const _color = new THREE.Color();
const _raycaster = new THREE.Raycaster();
const _pointer = new THREE.Vector2();

const FACE_TO_CAMERA_QUAT: Record<number, THREE.Quaternion> = {
  1: new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0)),
  2: new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -Math.PI / 2, 0)),
  3: new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, 0)),
  4: new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI, 0)),
  5: new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI / 2, 0)),
  6: new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0)),
};

function getInitials(name: string): string {
  const clean = name.trim();
  if (!clean) return '?';
  const parts = clean.split(/\s+/);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return clean.slice(0, 2).toUpperCase();
}

function detectSoftwareGl(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class ExpeditionScene3D {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private isSoftwareGl: boolean;
  private maxAnisotropy: number;
  private frameId = 0;
  private disposed = false;
  private lastTime = performance.now();
  private elapsed = 0;

  // Dynamic elements
  private waterTex!: THREE.CanvasTexture;
  private cloudGroup = new THREE.Group();
  private eagleGroup = new THREE.Group();
  private flagMesh!: THREE.Mesh;
  private grandTreeStar!: THREE.Mesh;
  private chimneySmoke: Array<{ mesh: THREE.Mesh; phase: number }> = [];
  private flameOuter!: THREE.Mesh;
  private flameInner!: THREE.Mesh;
  private campfireLight!: THREE.PointLight;
  private fairyLightsMat!: THREE.MeshStandardMaterial;
  private rowboatGroup!: THREE.Group;
  private goalHalo!: THREE.Mesh;
  private activeTileRing!: THREE.Mesh;
  private highlightTileRing!: THREE.Mesh;
  private embers: Array<{ mesh: THREE.Mesh; phase: number; speed: number; radius: number }> = [];
  private sleighGroup = new THREE.Group();
  private sleighTrail: Array<{ mesh: THREE.Mesh; lag: number }> = [];
  private sleighDeerLegs: Array<{ legs: THREE.Mesh[]; phase: number }> = [];
  private waterwheelGroup!: THREE.Group;
  private wheelSpray: Array<{ mesh: THREE.Mesh; phase: number; speed: number; spreadZ: number }> = [];
  private skaterGroup!: THREE.Group;
  private swayTrees: Array<{ obj: THREE.Object3D; phase: number; amp: number }> = [];
  private animatedSnowmen: Array<{ obj: THREE.Group; armL: THREE.Mesh; armR: THREE.Mesh; phase: number; baseRot: number }> = [];
  private deerActors: Array<{ head: THREE.Group; tail: THREE.Mesh; phase: number }> = [];

  // Falling 3D snowflakes + golden ambient magic dust
  private snowPoints!: THREE.Points;
  private snowPositions!: Float32Array;
  private snowSpeeds!: Float32Array;
  private snowCount = 960;
  private magicPoints!: THREE.Points;
  private magicPositions!: Float32Array;
  private magicCount = 140;
  private auroraMeshes: Array<{ mesh: THREE.Mesh; baseX: number[]; phase: number }> = [];
  private shockwaves: Array<{ mesh: THREE.Mesh; life: number; maxLife: number }> = [];
  private screenShake = 0;
  private skyLanterns: Array<{ group: THREE.Group; baseX: number; baseZ: number; baseY: number; phase: number; speed: number; driftR: number }> = [];
  private expressCars: Array<{ group: THREE.Group; offset: number }> = [];
  private expressSteam: Array<{ mesh: THREE.Mesh; phase: number }> = [];
  private winterBirds: Array<{ group: THREE.Group; wingL: THREE.Mesh; wingR: THREE.Mesh; radius: number; height: number; speed: number; phase: number; cx: number; cz: number }> = [];
  private frostPoints: THREE.Points | null = null;
  private frostBaseOpacity = 0.65;
  private readonly trainRx = 29.5;
  private readonly trainRz = 19.2;
  private trainTrackY = (angle: number) => groundHeightAt(Math.cos(angle) * 29.5, Math.sin(angle) * 19.2) + 0.42;
  private readonly tileTilt = 0.22;

  // Pawns
  private pawns = new Map<string, PawnActor>();
  private pawnGroup = new THREE.Group();
  private sharedContactShadowTex: THREE.CanvasTexture;
  private pawnLatheGeo: THREE.LatheGeometry;
  private pawnHeadGeo: THREE.SphereGeometry;
  private pawnCollarGeo: THREE.TorusGeometry;
  private pawnBadgeGeo: THREE.CircleGeometry;
  private pawnHaloGeo: THREE.RingGeometry;
  private activePlayerId = '';
  private targetPositions: Record<string, number> = {};

  // Particles
  private particles: BurstParticle[] = [];
  private particleGeo = new THREE.OctahedronGeometry(0.18, 0);

  // Hero 3D Dice Showcase (anchored in camera space when active)
  private diceStage = new THREE.Group();
  private dicePivot = new THREE.Group();
  private diceMeshGroup = new THREE.Group();
  private diceCoreMat!: THREE.MeshPhysicalMaterial;
  private diceFaceMats: Array<{ val: number; mat: THREE.MeshPhysicalMaterial }> = [];
  private diceClassicTex = new Map<number, THREE.CanvasTexture>();
  private diceGoldTex = new Map<number, THREE.CanvasTexture>();
  private diceStyle: DiceStyle = 'classic';
  private diceGoldAura = new THREE.Group();
  private diceGoldHaloOuter!: THREE.Mesh;
  private diceGoldHaloInner!: THREE.Mesh;
  private diceGoldOrbs: Array<{ mesh: THREE.Mesh; angle: number; radius: number; yOff: number }> = [];
  private diceGoldLight!: THREE.PointLight;
  private diceRing!: THREE.Mesh;
  private diceShadow!: THREE.Mesh;
  private diceMode: DiceVisualMode = 'hidden';
  private diceScale = 0;
  private diceTargetValue = 6;
  private diceRollTime = 0;
  private diceRollDuration = 1.65;
  private diceBounceFlags = [false, false, false];
  private diceFinalQuat = new THREE.Quaternion();
  private diceSpinAxis = new THREE.Vector3(1, 0.7, 0.35).normalize();
  private diceSpinVel = 16;
  private diceOnClick?: () => void;
  private diceHitMesh!: THREE.Mesh;
  private diceResultCallback?: () => void;
  private diceCallbackFired = false;
  private diceImpactRing!: THREE.Mesh;
  private diceImpactTimer = 99;
  private diceSparks: Array<{ mesh: THREE.Mesh; vel: THREE.Vector3; age: number; life: number }> = [];
  private diceSquash = 1.0;
  private diceSquashVel = 0;
  private paused = false;

  // Dramatic Santa Flyover Event (triggered every 5th roll!)
  private santaFlyoverActive = false;
  private santaFlyoverTime = 0;
  private santaFlyoverDuration = 3.35;
  private santaFlyoverCb?: () => void;
  private santaLastDropTime = 0;

  // Camera choreography
  private cameraMode: CameraMode = 'title';
  private desiredCamPos = new THREE.Vector3(0, 21, 27);
  private desiredTarget = new THREE.Vector3(0, 0.5, 0.2);
  private userDragging = false;
  private cameraOverrideTimer = 0;
  private focusPlayerId = '';
  private highlightTileIndex: number | null = null;
  private onContextLostCb?: () => void;

  constructor(
    container: HTMLElement,
    options?: { onDiceClick?: () => void; onContextLost?: () => void }
  ) {
    this.container = container;
    this.diceOnClick = options?.onDiceClick;
    this.onContextLostCb = options?.onContextLost;
    this.isSoftwareGl = detectSoftwareGl();

    // Crisp winter alpine sky & gentle far-horizon fog (zero frame, world stretches endlessly 360°!)
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#B5CFE2');
    this.scene.fog = new THREE.FogExp2('#C4D9E8', 0.0062);

    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);
    this.camera = new THREE.PerspectiveCamera(42, w / h, 0.2, 420);
    this.camera.position.set(0, 25, 34);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(w, h);
    this.maxAnisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());

    container.appendChild(this.renderer.domElement);

    this.renderer.domElement.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.onContextLostCb?.();
    });

    // Studio RoomEnvironment reflection map
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // OrbitControls for freely looking around the endless 360° snowy valley
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.07;
    this.controls.maxPolarAngle = Math.PI * 0.45;
    this.controls.minPolarAngle = Math.PI * 0.1;
    this.controls.minDistance = 14;
    this.controls.maxDistance = 72;
    this.controls.target.set(0, 0.8, 0.2);
    this.controls.addEventListener('start', () => {
      this.userDragging = true;
      this.cameraOverrideTimer = 6.5;
    });
    this.controls.addEventListener('end', () => {
      this.userDragging = false;
    });

    // Shared pawn geometries & contact shadow
    this.sharedContactShadowTex = createContactShadowTexture();
    const lathePts = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.49, 0.0),
      new THREE.Vector2(0.49, 0.1),
      new THREE.Vector2(0.4, 0.18),
      new THREE.Vector2(0.3, 0.42),
      new THREE.Vector2(0.2, 0.76),
      new THREE.Vector2(0.3, 0.92),
      new THREE.Vector2(0.18, 1.0),
      new THREE.Vector2(0.0, 1.02),
    ];
    this.pawnLatheGeo = new THREE.LatheGeometry(lathePts, 20);
    this.pawnHeadGeo = new THREE.SphereGeometry(0.28, 20, 16);
    this.pawnCollarGeo = new THREE.TorusGeometry(0.26, 0.048, 10, 20);
    this.pawnBadgeGeo = new THREE.CircleGeometry(0.31, 24);
    this.pawnHaloGeo = new THREE.RingGeometry(0.58, 0.76, 28);

    this.fairyLightsMat = new THREE.MeshStandardMaterial({
      color: '#FEF08A',
      emissive: '#F59E0B',
      emissiveIntensity: 1.65,
      roughness: 0.2,
    });

    // Build frameless endless Christmas wonderland with sky gradient, aurora, frozen pond & rich effects
    this.setupLighting();
    this.buildSkyDome();
    this.buildAurora();
    this.buildEndlessTerrain();
    this.buildRiverAndBridge();
    this.buildFrozenPond();
    this.buildTrailAndTiles();
    this.buildChristmasLandmarks();
    this.buildSummitArch();
    this.buildLushWinterPlants();
    this.buildTrailLanterns();
    this.buildSnowmenAndGifts();
    this.buildSleighAndWaterwheel();
    this.buildPondSkaterAndReindeer();
    this.buildLandscapeDetails();
    this.buildCloudsAndEagle();
    this.buildFallingSnow();
    this.buildMagicDust();
    this.buildChristmasWonders();
    this.buildParticlePool();
    this.buildHeroDice();

    this.scene.add(this.pawnGroup);
    this.scene.add(this.camera);
    this.camera.add(this.diceStage);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    window.addEventListener('resize', this.handleResize);
    this.renderer.domElement.addEventListener('pointerdown', this.handlePointerDown);

    this.lastTime = performance.now();
    this.scheduleNextFrame();
  }

  private setupLighting(): void {
    // Luminous winter sky bounce + cool alpine shadow fill
    const hemi = new THREE.HemisphereLight('#DCEEFF', '#8BA2B8', 1.08);
    hemi.position.set(0, 42, 0);
    this.scene.add(hemi);

    // Warm golden-amber low winter sun casting storybook shadows across the snow
    const sun = new THREE.DirectionalLight('#FFE4B8', 1.88);
    sun.position.set(28, 28, 26);
    sun.castShadow = !this.isSoftwareGl;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 6;
    sun.shadow.camera.far = 115;
    sun.shadow.camera.left = -36;
    sun.shadow.camera.right = 36;
    sun.shadow.camera.top = 28;
    sun.shadow.camera.bottom = -28;
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.03;
    this.scene.add(sun);

    // Cool crystalline cyan rear rim light for magical silhouettes
    const rim = new THREE.DirectionalLight('#93D5FF', 0.78);
    rim.position.set(-22, 14, -20);
    this.scene.add(rim);

    // Subtle warm village center glow so the heart of the diorama sparkles
    const heartGlow = new THREE.PointLight('#FFCF7D', 1.6, 36, 1.4);
    heartGlow.position.set(0, 6.5, 0);
    this.scene.add(heartGlow);
  }

  private buildEndlessTerrain(): void {
    const segX = 152;
    const segZ = 124;
    const geo = new THREE.PlaneGeometry(TERRAIN_SIZE_X, TERRAIN_SIZE_Z, segX, segZ);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const h = groundHeightAt(x, z);
      pos.setY(i, h);
      const [r, g, b] = terrainColorAt(x, z, h);
      colors[i * 3] = r;
      colors[i * 3 + 1] = g;
      colors[i * 3 + 2] = b;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.86,
      metalness: 0.02,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    mesh.castShadow = false;
    this.scene.add(mesh);

    // Full 360° distant mountain ring so the snowy world feels completely endless from every orbit angle
    const mtnRock = new THREE.MeshStandardMaterial({ color: '#6F8092', roughness: 0.92, flatShading: true });
    const mtnSnow = new THREE.MeshStandardMaterial({ color: '#F1F5F9', roughness: 0.72, flatShading: true });
    const ringCount = 42;
    for (let i = 0; i < ringCount; i++) {
      const ang = (i / ringCount) * Math.PI * 2;
      const isSouth = Math.sin(ang) > 0.35;
      const dist = isSouth ? 96 + (i % 3) * 14 : 68 + (i % 4) * 11;
      const px = Math.cos(ang) * dist * 1.24;
      const pz = Math.sin(ang) * dist * 1.02;
      const pr = 9.5 + (i % 4) * 3.4;
      const ph = (isSouth ? 15 : 18) + (i % 5) * 4.8;

      const g = new THREE.Group();
      const baseY = groundHeightAt(px, pz) - 2.4;
      const body = new THREE.Mesh(new THREE.ConeGeometry(pr, ph, 7), mtnRock);
      body.position.y = ph / 2;
      g.add(body);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(pr * 0.45, ph * 0.42, 7), mtnSnow);
      cap.position.y = ph - (ph * 0.42) / 2 + 0.08;
      g.add(cap);
      g.position.set(px, baseY, pz);
      g.rotation.y = i * 1.3;
      this.scene.add(g);
    }
  }

  private buildRiverAndBridge(): void {
    // Frosty sparkling brook extending seamlessly across the full valley into far north & south distance
    this.waterTex = createWaterTexture(this.maxAnisotropy);
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 68; i++) {
      const z = -44.0 + (i / 68) * 148.0;
      const x = riverCenterXAtZ(z);
      pts.push(new THREE.Vector3(x, WATER_LEVEL, z));
    }

    const width = 5.4;
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];

    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      positions.push(p.x - width / 2, p.y, p.z);
      positions.push(p.x + width / 2, p.y, p.z);
      uvs.push(0, i / 4);
      uvs.push(1, i / 4);
      if (i < pts.length - 1) {
        const a = i * 2;
        indices.push(a, a + 2, a + 1);
        indices.push(a + 1, a + 2, a + 3);
      }
    }
    const ribbonGeo = new THREE.BufferGeometry();
    ribbonGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    ribbonGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    ribbonGeo.setIndex(indices);
    ribbonGeo.computeVertexNormals();

    const waterMat = new THREE.MeshPhysicalMaterial({
      map: this.waterTex,
      color: '#38BDF8',
      roughness: 0.14,
      metalness: 0.1,
      clearcoat: 0.9,
      clearcoatRoughness: 0.1,
      transparent: true,
      opacity: 0.9,
    });
    const waterMesh = new THREE.Mesh(ribbonGeo, waterMat);
    waterMesh.receiveShadow = true;
    this.scene.add(waterMesh);

    // Subtle white ice floes edging the winter brook
    const iceMat = new THREE.MeshStandardMaterial({
      color: '#E0F2FE',
      roughness: 0.25,
      metalness: 0.08,
    });
    for (let i = 0; i < 16; i++) {
      const z = -2.5 + i * 2.1;
      if (Math.abs(z - 0.1) < 1.9) continue; // Keep bridge clear
      const side = i % 2 === 0 ? -1.45 : 1.45;
      const floe = new THREE.Mesh(new THREE.CylinderGeometry(0.45 + (i % 3) * 0.18, 0.5, 0.08, 6), iceMat);
      floe.position.set(riverCenterXAtZ(z) + side, WATER_LEVEL + 0.02, z);
      floe.rotation.y = i * 0.9;
      this.scene.add(floe);
    }

    // Wooden rowboat gently bobbing downstream
    this.rowboatGroup = new THREE.Group();
    const hullMat = new THREE.MeshStandardMaterial({ color: '#7D4924', roughness: 0.72 });
    const hull = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.24, 1.05, 10), hullMat);
    hull.rotation.z = Math.PI / 2;
    hull.scale.set(0.65, 1, 0.72);
    hull.position.y = 0.08;
    hull.castShadow = true;
    this.rowboatGroup.add(hull);
    const bench = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.05, 0.48),
      new THREE.MeshStandardMaterial({ color: '#D1A06B', roughness: 0.65 })
    );
    bench.position.set(0, 0.18, 0);
    this.rowboatGroup.add(bench);
    const boatZ = 3.8;
    this.rowboatGroup.position.set(riverCenterXAtZ(boatZ) - 0.1, WATER_LEVEL + 0.02, boatZ);
    this.rowboatGroup.rotation.y = 0.35;
    this.scene.add(this.rowboatGroup);

    // Festive Arched Timber Christmas Bridge carrying tiles 18, 19, 20 with garland & fairy lights!
    const bridgeGroup = new THREE.Group();
    const t18 = WORLD_TILES[18];
    const t19 = WORLD_TILES[19];
    const t20 = WORLD_TILES[20];
    const deckCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(t20.x - 1.25, t20.y - 0.34, t20.z + 0.2),
      new THREE.Vector3(t20.x, t20.y - 0.12, t20.z),
      new THREE.Vector3(t19.x, t19.y - 0.12, t19.z),
      new THREE.Vector3(t18.x, t18.y - 0.12, t18.z),
      new THREE.Vector3(t18.x + 1.25, t18.y - 0.34, t18.z + 0.2),
    ]);

    const woodMat = new THREE.MeshStandardMaterial({
      map: createWoodTexture(this.maxAnisotropy, '#9D6B40', '#5E391C'),
      roughness: 0.68,
    });
    const darkWoodMat = new THREE.MeshStandardMaterial({ color: '#4E2F1A', roughness: 0.78 });
    const stoneMat = new THREE.MeshStandardMaterial({ color: '#8C8B84', roughness: 0.92 });
    const garlandMat = new THREE.MeshStandardMaterial({ color: '#166534', roughness: 0.85 });

    const plankGeo = new THREE.BoxGeometry(0.5, 0.13, 2.05);
    const numPlanks = 24;
    for (let i = 0; i <= numPlanks; i++) {
      const u = i / numPlanks;
      const p = deckCurve.getPoint(u);
      const tan = deckCurve.getTangent(u);
      const plank = new THREE.Mesh(plankGeo, woodMat);
      plank.position.copy(p);
      plank.lookAt(p.x + tan.x, p.y + tan.y, p.z + tan.z);
      plank.rotateY(Math.PI / 2);
      plank.castShadow = true;
      plank.receiveShadow = true;
      bridgeGroup.add(plank);
    }

    const bulbGeo = new THREE.SphereGeometry(0.085, 8, 8);
    [-0.96, 0.96].forEach((sideZ) => {
      const railPts = deckCurve.getPoints(18).map((p) => new THREE.Vector3(p.x, p.y + 0.6, p.z + sideZ));
      const railCurve = new THREE.CatmullRomCurve3(railPts);
      const railMesh = new THREE.Mesh(new THREE.TubeGeometry(railCurve, 24, 0.07, 8, false), darkWoodMat);
      railMesh.castShadow = true;
      bridgeGroup.add(railMesh);

      // Evergreen Christmas garland draped along the railing
      const garlPts = deckCurve.getPoints(16).map((p, i) =>
        new THREE.Vector3(p.x, p.y + 0.44 + Math.sin(i * 1.1) * 0.08, p.z + sideZ * 1.04)
      );
      const garlMesh = new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3(garlPts), 22, 0.075, 7, false),
        garlandMat
      );
      bridgeGroup.add(garlMesh);

      // Glowing warm fairy bulbs along bridge garland
      for (let i = 0; i <= 10; i++) {
        const bp = railCurve.getPoint(i / 10);
        const bulb = new THREE.Mesh(bulbGeo, this.fairyLightsMat);
        bulb.position.set(bp.x, bp.y - 0.14 + (i % 2) * 0.06, bp.z * 1.02);
        bridgeGroup.add(bulb);
      }

      for (let i = 0; i <= 5; i++) {
        const p = deckCurve.getPoint(i / 5);
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.74, 0.15), darkWoodMat);
        post.position.set(p.x, p.y + 0.27, p.z + sideZ);
        post.castShadow = true;
        bridgeGroup.add(post);

        // Snow cap atop each bridge post
        const cap = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.06, 0.19), new THREE.MeshStandardMaterial({ color: '#F8FAFC', roughness: 0.7 }));
        cap.position.set(p.x, p.y + 0.67, p.z + sideZ);
        bridgeGroup.add(cap);
      }
    });

    [t20, t19, t18].forEach((t, idx) => {
      const pier = new THREE.Mesh(new THREE.BoxGeometry(1.05, 1.4, 2.15), stoneMat);
      pier.position.set(t.x, idx === 1 ? WATER_LEVEL + 0.08 : WATER_LEVEL - 0.04, t.z);
      pier.receiveShadow = true;
      pier.castShadow = true;
      bridgeGroup.add(pier);
    });

    this.scene.add(bridgeGroup);
  }

  private buildTrailAndTiles(): void {
    const pts = WORLD_TILES.map((wt) => new THREE.Vector3(wt.x, wt.y - 0.04, wt.z));
    const curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.45);
    const samples = 240;
    const roadWidth = 1.72;

    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];

    for (let i = 0; i <= samples; i++) {
      const u = i / samples;
      const p = curve.getPoint(u);
      const tan = curve.getTangent(u);
      const nx = -tan.z;
      const nz = tan.x;
      const len = Math.hypot(nx, nz) || 1;
      const px = (nx / len) * (roadWidth / 2);
      const pz = (nz / len) * (roadWidth / 2);
      // Lift trail cleanly above any local snow bump between tiles
      const safeY = Math.max(p.y, groundHeightAt(p.x, p.z) + 0.08);

      positions.push(p.x - px, safeY, p.z - pz);
      positions.push(p.x + px, safeY, p.z + pz);
      uvs.push(u * 32, 0);
      uvs.push(u * 32, 1);

      if (i < samples) {
        const a = i * 2;
        indices.push(a, a + 1, a + 2);
        indices.push(a + 1, a + 3, a + 2);
      }
    }

    const trailGeo = new THREE.BufferGeometry();
    trailGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    trailGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    trailGeo.setIndex(indices);
    trailGeo.computeVertexNormals();

    const trailMat = new THREE.MeshStandardMaterial({
      map: createTrailTexture(this.maxAnisotropy),
      roughness: 0.85,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const trailMesh = new THREE.Mesh(trailGeo, trailMat);
    trailMesh.receiveShadow = true;
    this.scene.add(trailMesh);

    const tileSideMat = new THREE.MeshStandardMaterial({
      color: '#F3EAD4',
      roughness: 0.36,
      metalness: 0.1,
    });
    const pedestalMat = new THREE.MeshStandardMaterial({
      color: '#7A6855',
      roughness: 0.78,
      metalness: 0.06,
    });
    const goalSideMat = new THREE.MeshStandardMaterial({
      color: '#E5A938',
      roughness: 0.22,
      metalness: 0.8,
    });

    WORLD_TILES.forEach((wt) => {
      const isGoal = wt.tile.type === 'goal';
      const isStart = wt.tile.type === 'start';
      const r = isGoal ? 1.46 : isStart ? 1.24 : 1.04;
      const h = isGoal ? 0.3 : 0.22;

      const tileGroup = new THREE.Group();
      tileGroup.position.set(wt.x, wt.y, wt.z);

      // Grounded stone/timber pedestal skirt extending deep below terrain so hills NEVER clip or bury tiles!
      const pedH = 1.65;
      const ped = new THREE.Mesh(
        new THREE.CylinderGeometry(r * 0.94, r * 1.12, pedH, 24),
        isGoal ? goalSideMat : pedestalMat
      );
      ped.position.y = -pedH / 2 + 0.08;
      ped.castShadow = !this.isSoftwareGl;
      ped.receiveShadow = true;
      tileGroup.add(ped);

      // Raised vibrant medallion disc tilted gently toward the TV camera so every icon & number is crystal clear!
      const discGeo = new THREE.CylinderGeometry(r, r * 1.06, h, 32);
      const topTex = createTileFaceTexture(wt.tile, this.maxAnisotropy);
      const topMat = new THREE.MeshStandardMaterial({
        map: topTex,
        roughness: isGoal ? 0.18 : 0.3,
        metalness: isGoal ? 0.32 : 0.05,
        emissive: '#FFFFFF',
        emissiveMap: topTex,
        emissiveIntensity: 0.14,
      });

      const disc = new THREE.Mesh(discGeo, [
        isGoal ? goalSideMat : tileSideMat,
        topMat,
        tileSideMat,
      ]);
      disc.position.y = h / 2 + 0.08;
      disc.rotation.x = this.tileTilt;
      disc.castShadow = true;
      disc.receiveShadow = true;
      tileGroup.add(disc);

      this.scene.add(tileGroup);
    });

    const goalTile = WORLD_TILES[35];
    const goalRingGeo = new THREE.TorusGeometry(1.68, 0.1, 12, 40);
    goalRingGeo.rotateX(Math.PI / 2);
    this.goalHalo = new THREE.Mesh(
      goalRingGeo,
      new THREE.MeshStandardMaterial({
        color: '#FCD34D',
        emissive: '#F59E0B',
        emissiveIntensity: 0.95,
        roughness: 0.18,
        metalness: 0.85,
      })
    );
    this.goalHalo.position.set(goalTile.x, goalTile.y + 0.42, goalTile.z);
    this.goalHalo.rotation.x = this.tileTilt;
    this.scene.add(this.goalHalo);

    const actGeo = new THREE.TorusGeometry(1.22, 0.095, 10, 36);
    actGeo.rotateX(Math.PI / 2);
    this.activeTileRing = new THREE.Mesh(
      actGeo,
      new THREE.MeshStandardMaterial({
        color: '#FEF08A',
        emissive: '#F59E0B',
        emissiveIntensity: 0.95,
        roughness: 0.25,
      })
    );
    this.activeTileRing.rotation.x = this.tileTilt;
    this.activeTileRing.visible = false;
    this.scene.add(this.activeTileRing);

    this.highlightTileRing = new THREE.Mesh(
      actGeo.clone(),
      new THREE.MeshStandardMaterial({
        color: '#FFFFFF',
        emissive: '#38BDF8',
        emissiveIntensity: 0.85,
        roughness: 0.2,
      })
    );
    this.highlightTileRing.rotation.x = this.tileTilt;
    this.highlightTileRing.visible = false;
    this.scene.add(this.highlightTileRing);
  }

  private buildChristmasLandmarks(): void {
    const snowMat = new THREE.MeshStandardMaterial({ color: '#F8FAFC', roughness: 0.72 });

    // 1. Cozy Snow-Covered Wooden Christmas Chalet beside Start Tile 0
    const startT = WORLD_TILES[0];
    const chalet = new THREE.Group();
    const cx = startT.x - 1.7;
    const cz = startT.z - 1.9;
    const cy = groundHeightAt(cx, cz);
    chalet.position.set(cx, cy, cz);
    chalet.rotation.y = 0.52;

    const logWall = new THREE.Mesh(
      new THREE.BoxGeometry(2.1, 1.35, 1.65),
      new THREE.MeshStandardMaterial({ color: '#784A27', roughness: 0.82 })
    );
    logWall.position.y = 0.67;
    logWall.castShadow = true;
    logWall.receiveShadow = true;
    chalet.add(logWall);

    // Pitched snowy roof
    const roof = new THREE.Mesh(
      new THREE.ConeGeometry(1.75, 1.1, 4),
      new THREE.MeshStandardMaterial({ color: '#B91C1C', roughness: 0.65 })
    );
    roof.rotation.y = Math.PI / 4;
    roof.scale.set(1.12, 1, 0.92);
    roof.position.y = 1.85;
    roof.castShadow = true;
    chalet.add(roof);

    const roofSnow = new THREE.Mesh(new THREE.ConeGeometry(1.7, 0.42, 4), snowMat);
    roofSnow.rotation.y = Math.PI / 4;
    roofSnow.scale.set(1.1, 1, 0.9);
    roofSnow.position.y = 2.25;
    chalet.add(roofSnow);

    // Glowing warm chalet windows & wooden door
    const winMat = new THREE.MeshStandardMaterial({
      color: '#FEF3C7',
      emissive: '#F59E0B',
      emissiveIntensity: 1.5,
    });
    const w1 = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 0.08), winMat);
    w1.position.set(-0.52, 0.72, 0.84);
    const w2 = w1.clone();
    w2.position.set(0.52, 0.72, 0.84);
    chalet.add(w1, w2);

    const door = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.78, 0.1),
      new THREE.MeshStandardMaterial({ color: '#451A03', roughness: 0.9 })
    );
    door.position.set(0, 0.39, 0.82);
    chalet.add(door);

    // Red wreath on door
    const wreath = new THREE.Mesh(
      new THREE.TorusGeometry(0.12, 0.035, 6, 12),
      new THREE.MeshStandardMaterial({ color: '#15803D', roughness: 0.8 })
    );
    wreath.position.set(0, 0.56, 0.89);
    chalet.add(wreath);

    // Brick chimney with rising soft smoke puffs
    const chimney = new THREE.Mesh(
      new THREE.BoxGeometry(0.36, 0.95, 0.36),
      new THREE.MeshStandardMaterial({ color: '#991B1B', roughness: 0.9 })
    );
    chimney.position.set(0.55, 1.98, -0.3);
    chalet.add(chimney);

    const smokeMat = new THREE.MeshBasicMaterial({ color: '#F8FAFC', transparent: true, opacity: 0.48 });
    for (let i = 0; i < 4; i++) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), smokeMat);
      puff.position.set(0.55, 2.55, -0.3);
      chalet.add(puff);
      this.chimneySmoke.push({ mesh: puff, phase: i * 0.8 });
    }

    const chaletLight = new THREE.PointLight('#FDBA74', 2.6, 8, 1.6);
    chaletLight.position.set(0, 0.9, 1.4);
    chalet.add(chaletLight);
    this.scene.add(chalet);

    // 2. Crackling Campfire in Snowy Forest Clearing
    const fx = 7.6;
    const fz = 2.8;
    const fy = groundHeightAt(fx, fz);
    const fireGroup = new THREE.Group();
    fireGroup.position.set(fx, fy, fz);

    const stoneMat = new THREE.MeshStandardMaterial({ color: '#78716C', roughness: 0.95 });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.18, 0), stoneMat);
      rock.position.set(Math.cos(a) * 0.5, 0.08, Math.sin(a) * 0.5);
      rock.scale.set(1.2, 0.7, 1);
      fireGroup.add(rock);
    }

    const logMat = new THREE.MeshStandardMaterial({ color: '#5C3D2E', roughness: 0.88 });
    [-0.5, 0.5, 1.5].forEach((ang) => {
      const log = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.07, 0.72, 8), logMat);
      log.rotation.z = Math.PI / 2;
      log.rotation.y = ang;
      log.position.y = 0.08;
      fireGroup.add(log);
    });

    this.flameOuter = new THREE.Mesh(
      new THREE.ConeGeometry(0.28, 0.78, 8),
      new THREE.MeshStandardMaterial({
        color: '#F97316',
        emissive: '#EA580C',
        emissiveIntensity: 1.5,
        roughness: 0.4,
      })
    );
    this.flameOuter.position.y = 0.4;
    fireGroup.add(this.flameOuter);

    this.flameInner = new THREE.Mesh(
      new THREE.ConeGeometry(0.15, 0.48, 8),
      new THREE.MeshStandardMaterial({
        color: '#FEF08A',
        emissive: '#FACC15',
        emissiveIntensity: 1.9,
        roughness: 0.3,
      })
    );
    this.flameInner.position.y = 0.3;
    fireGroup.add(this.flameInner);

    this.campfireLight = new THREE.PointLight('#FB923C', 3.0, 9, 1.5);
    this.campfireLight.position.set(0, 0.9, 0);
    fireGroup.add(this.campfireLight);

    const emberMat = new THREE.MeshBasicMaterial({ color: '#FDE047' });
    for (let i = 0; i < 8; i++) {
      const em = new THREE.Mesh(new THREE.SphereGeometry(0.04, 6, 6), emberMat);
      fireGroup.add(em);
      this.embers.push({
        mesh: em,
        phase: Math.random() * Math.PI * 2,
        speed: 0.7 + Math.random() * 0.7,
        radius: 0.1 + Math.random() * 0.25,
      });
    }
    this.scene.add(fireGroup);

    // 3. Dramatic Inner Alpine Snow Peaks (upper-left)
    const rockMat = new THREE.MeshStandardMaterial({ color: '#64748B', roughness: 0.92, flatShading: true });
    const peaks: Array<[number, number, number, number]> = [
      [-19.5, -10.8, 3.8, 6.2],
      [-14.8, -12.0, 3.2, 5.2],
      [-6.8, -12.2, 3.6, 5.6],
      [-2.5, -12.8, 2.7, 4.1],
      [-21.8, -6.0, 2.9, 4.4],
    ];
    peaks.forEach(([px, pz, pr, ph]) => {
      const g = new THREE.Group();
      const baseY = groundHeightAt(px, pz) - 0.5;
      const body = new THREE.Mesh(new THREE.ConeGeometry(pr, ph, 7), rockMat);
      body.position.y = ph / 2;
      body.castShadow = !this.isSoftwareGl;
      body.receiveShadow = true;
      g.add(body);

      const capH = ph * 0.42;
      const cap = new THREE.Mesh(new THREE.ConeGeometry(pr * 0.43, capH, 7), snowMat);
      cap.position.y = ph - capH / 2 + 0.03;
      g.add(cap);

      g.position.set(px, baseY, pz);
      g.rotation.y = px * 0.7;
      this.scene.add(g);
    });

    // 4. Grand Christmas Summit Pavilion & Towering Illuminated Christmas Tree beside Goal 35!
    const goalT = WORLD_TILES[35];
    const pavGroup = new THREE.Group();
    const px = goalT.x + 2.35;
    const pz = goalT.z - 0.75;
    const py = groundHeightAt(px, pz);
    pavGroup.position.set(px, py, pz);

    const pavStone = new THREE.Mesh(
      new THREE.CylinderGeometry(1.55, 1.68, 0.38, 8),
      new THREE.MeshStandardMaterial({ color: '#9CA3AF', roughness: 0.88 })
    );
    pavStone.position.y = 0.19;
    pavStone.receiveShadow = true;
    pavStone.castShadow = true;
    pavGroup.add(pavStone);

    const timberMat = new THREE.MeshStandardMaterial({ color: '#784A24', roughness: 0.72 });
    const postGeo = new THREE.CylinderGeometry(0.12, 0.13, 2.0, 8);
    [
      [-0.86, -0.86],
      [0.86, -0.86],
      [-0.86, 0.86],
      [0.86, 0.86],
    ].forEach(([ox, oz]) => {
      const post = new THREE.Mesh(postGeo, timberMat);
      post.position.set(ox, 1.32, oz);
      post.castShadow = true;
      pavGroup.add(post);
    });

    const pavilionRoof = new THREE.Mesh(
      new THREE.ConeGeometry(1.78, 1.35, 4),
      new THREE.MeshStandardMaterial({ color: '#B91C1C', roughness: 0.56 })
    );
    pavilionRoof.rotation.y = Math.PI / 4;
    pavilionRoof.position.y = 2.95;
    pavilionRoof.castShadow = true;
    pavGroup.add(pavilionRoof);

    const roofCap = new THREE.Mesh(new THREE.ConeGeometry(1.62, 0.42, 4), snowMat);
    roofCap.rotation.y = Math.PI / 4;
    roofCap.position.y = 3.45;
    pavGroup.add(roofCap);

    // Warm twinkling fairy lights around pavilion eaves
    const bulbGeo = new THREE.SphereGeometry(0.08, 8, 8);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const bulb = new THREE.Mesh(bulbGeo, this.fairyLightsMat);
      bulb.position.set(Math.cos(a) * 1.24, 2.34, Math.sin(a) * 1.24);
      pavGroup.add(bulb);
    }

    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.045, 0.055, 1.35, 8),
      new THREE.MeshStandardMaterial({ color: '#D4A84F', metalness: 0.9, roughness: 0.22 })
    );
    pole.position.y = 4.05;
    pavGroup.add(pole);

    const flagGeo = new THREE.PlaneGeometry(1.15, 0.56, 6, 1);
    flagGeo.translate(0.57, 0, 0);
    this.flagMesh = new THREE.Mesh(
      flagGeo,
      new THREE.MeshStandardMaterial({
        color: '#DC2626',
        emissive: '#991B1B',
        emissiveIntensity: 0.22,
        roughness: 0.6,
        side: THREE.DoubleSide,
      })
    );
    this.flagMesh.position.set(0.05, 4.18, 0);
    pavGroup.add(this.flagMesh);

    const pavLight = new THREE.PointLight('#FDE68A', 3.4, 12, 1.5);
    pavLight.position.set(0, 2.2, 0);
    pavGroup.add(pavLight);
    this.scene.add(pavGroup);

    // Towering Grand Christmas Tree beside Goal Plaza
    const tx = goalT.x - 1.95;
    const tz = goalT.z - 1.75;
    const grandTree = this.createDecoratedChristmasTree(1.75);
    grandTree.position.set(tx, groundHeightAt(tx, tz), tz);
    this.grandTreeStar = grandTree.userData.star as THREE.Mesh;
    this.swayTrees.push({ obj: grandTree, phase: 0.4, amp: 0.018 });
    this.scene.add(grandTree);
  }

  private createDecoratedChristmasTree(scale = 1): THREE.Group {
    const g = new THREE.Group();
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.24, 0.72, 8),
      new THREE.MeshStandardMaterial({ color: '#5D3E2B', roughness: 0.9 })
    );
    trunk.position.y = 0.36;
    g.add(trunk);

    const pineMat = new THREE.MeshStandardMaterial({ color: '#14532D', roughness: 0.78 });
    const snowMat = new THREE.MeshStandardMaterial({ color: '#F8FAFC', roughness: 0.72 });
    const tiers = [
      { r: 1.05, h: 1.35, y: 1.2 },
      { r: 0.82, h: 1.15, y: 1.98 },
      { r: 0.56, h: 0.95, y: 2.66 },
    ];
    tiers.forEach((t) => {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(t.r, t.h, 8), pineMat);
      cone.position.y = t.y;
      cone.castShadow = !this.isSoftwareGl;
      cone.receiveShadow = true;
      g.add(cone);

      const frost = new THREE.Mesh(new THREE.ConeGeometry(t.r * 0.45, t.h * 0.32, 8), snowMat);
      frost.position.y = t.y + t.h * 0.36;
      g.add(frost);
    });

    // Colorful shiny Christmas baubles
    const baubleColors = ['#DC2626', '#FACC15', '#3B82F6', '#F97316'];
    const bGeo = new THREE.SphereGeometry(0.095, 8, 8);
    for (let i = 0; i < 14; i++) {
      const tier = tiers[i % 3];
      const a = i * 1.9;
      const mat = new THREE.MeshStandardMaterial({
        color: baubleColors[i % baubleColors.length],
        emissive: baubleColors[i % baubleColors.length],
        emissiveIntensity: 0.35,
        metalness: 0.72,
        roughness: 0.18,
      });
      const b = new THREE.Mesh(bGeo, mat);
      const ry = tier.y - tier.h * 0.25 + ((i * 3) % 5) * 0.08;
      const rad = tier.r * 0.72;
      b.position.set(Math.cos(a) * rad, ry, Math.sin(a) * rad);
      g.add(b);
    }

    // Glowing golden topper star
    const star = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.24, 0),
      new THREE.MeshStandardMaterial({
        color: '#FEF08A',
        emissive: '#F59E0B',
        emissiveIntensity: 1.6,
        metalness: 0.88,
        roughness: 0.15,
      })
    );
    star.position.y = 3.3;
    g.add(star);
    g.userData.star = star;

    g.scale.setScalar(scale);
    return g;
  }

  private buildLushWinterPlants(): void {
    const isClear = (x: number, z: number, minTileDist = 2.25): boolean => {
      if (z > -46 && Math.abs(x - riverCenterXAtZ(z)) < 3.4) return false;
      for (const wt of WORLD_TILES) {
        if (Math.hypot(x - wt.x, z - wt.z) < minTileDist) return false;
      }
      // Keep only the immediate southern tile sightline clear; frame the outer south slopes richly for 360° orbit!
      if (z > 13.5 && z < 21.5 && Math.abs(x) < 16) return false;
      return true;
    };

    let seed = 8831;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    // 1. Massive 360° endless forest of snow-dusted spruces & pines (~920 trees densely filling ALL 4 directions!)
    const pineTransforms: Array<{ x: number; y: number; z: number; s: number; rot: number; tint: number }> = [];
    for (let i = 0; i < 3600 && pineTransforms.length < 920; i++) {
      const inner = i < 420;
      const mid = i >= 420 && i < 1650;
      const x = inner
        ? -29 + rand() * 58
        : mid
          ? -74 + rand() * 148
          : -132 + rand() * 264;
      const z = inner
        ? -17 + rand() * 34
        : mid
          ? -58 + rand() * 116
          : -115 + rand() * 225;
      if (!isClear(x, z, inner ? 2.4 : 3.1)) continue;
      if (Math.hypot(x - 7.6, z - 2.8) < 2.6) continue; // campfire clearing
      const edgeScale = inner ? 0.82 + rand() * 0.62 : 1.1 + rand() * 1.15;
      pineTransforms.push({
        x,
        y: groundHeightAt(x, z),
        z,
        s: edgeScale,
        rot: rand() * Math.PI * 2,
        tint: rand(),
      });
    }

    const pineCount = pineTransforms.length;
    if (pineCount > 0) {
      const trunkGeo = new THREE.CylinderGeometry(0.11, 0.16, 0.72, 6);
      const c1Geo = new THREE.ConeGeometry(0.76, 1.2, 7);
      const c2Geo = new THREE.ConeGeometry(0.58, 1.05, 7);
      const c3Geo = new THREE.ConeGeometry(0.4, 0.88, 7);
      const capGeo = new THREE.ConeGeometry(0.28, 0.36, 7);

      const trunkMat = new THREE.MeshStandardMaterial({ color: '#5D3E2B', roughness: 0.9 });
      const foliageMat = new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.78 });
      const snowCapMat = new THREE.MeshStandardMaterial({ color: '#F8FAFC', roughness: 0.68 });

      const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, pineCount);
      const tier1 = new THREE.InstancedMesh(c1Geo, foliageMat, pineCount);
      const tier2 = new THREE.InstancedMesh(c2Geo, foliageMat, pineCount);
      const tier3 = new THREE.InstancedMesh(c3Geo, foliageMat, pineCount);
      const caps = new THREE.InstancedMesh(capGeo, snowCapMat, pineCount);

      [trunks, tier1, tier2, tier3].forEach((m) => {
        m.castShadow = !this.isSoftwareGl;
        m.receiveShadow = true;
      });

      pineTransforms.forEach((t, i) => {
        _dummy.position.set(t.x, t.y + 0.34 * t.s, t.z);
        _dummy.rotation.set(0, t.rot, 0);
        _dummy.scale.setScalar(t.s);
        _dummy.updateMatrix();
        trunks.setMatrixAt(i, _dummy.matrix);

        _dummy.position.set(t.x, t.y + 0.96 * t.s, t.z);
        _dummy.updateMatrix();
        tier1.setMatrixAt(i, _dummy.matrix);

        _dummy.position.set(t.x, t.y + 1.54 * t.s, t.z);
        _dummy.updateMatrix();
        tier2.setMatrixAt(i, _dummy.matrix);

        _dummy.position.set(t.x, t.y + 2.04 * t.s, t.z);
        _dummy.updateMatrix();
        tier3.setMatrixAt(i, _dummy.matrix);

        _dummy.position.set(t.x, t.y + 2.34 * t.s, t.z);
        _dummy.updateMatrix();
        caps.setMatrixAt(i, _dummy.matrix);

        // Varied evergreen, deep pine, and frosty blue-spruce tones
        const hue = 0.36 + t.tint * 0.1;
        tier1.setColorAt(i, _color.setHSL(hue, 0.44, 0.2 + t.tint * 0.08));
        tier2.setColorAt(i, _color.setHSL(hue, 0.42, 0.25 + t.tint * 0.08));
        tier3.setColorAt(i, _color.setHSL(hue, 0.4, 0.31 + t.tint * 0.08));
      });

      [trunks, tier1, tier2, tier3, caps].forEach((m) => {
        m.instanceMatrix.needsUpdate = true;
        if (m.instanceColor) m.instanceColor.needsUpdate = true;
        m.computeBoundingSphere();
        this.scene.add(m);
      });
    }

    // 2. Decorated Hero Christmas Trees placed outside trail bends AND across outer hills!
    const heroTreeCoords: Array<[number, number, number]> = [
      [-17.8, 7.6, 1.15],
      [-7.2, 11.4, 1.05],
      [9.6, 10.6, 1.18],
      [19.2, 6.6, 1.12],
      [16.8, -2.4, 1.1],
      [-10.8, 2.8, 1.0],
      [-19.2, -1.6, 1.05],
      [2.6, -7.2, 1.2],
      [11.8, -6.8, 1.12],
      // Outer hillside decorated Christmas trees
      [-31.5, -14.2, 1.45],
      [-38.2, 3.8, 1.5],
      [-28.8, 18.4, 1.38],
      [-14.5, -24.5, 1.55],
      [8.2, -26.8, 1.6],
      [28.5, -18.2, 1.48],
      [35.4, -2.5, 1.42],
      [32.0, 14.8, 1.45],
      [44.5, -12.0, 1.65],
      [-45.0, -8.5, 1.58],
    ];
    heroTreeCoords.forEach(([tx, tz, sc], idx) => {
      if (!isClear(tx, tz, 2.15)) return;
      const tree = this.createDecoratedChristmasTree(sc);
      tree.position.set(tx, groundHeightAt(tx, tz), tz);
      this.swayTrees.push({ obj: tree, phase: idx * 1.15, amp: 0.026 });
      this.scene.add(tree);
    });

    // 3. Abundant Frosted Evergreen Bushes & Red Holly Berries (~220 clusters across inner valley & far outer hills!)
    const bushTransforms: Array<{ x: number; y: number; z: number; s: number; hasBerries: boolean }> = [];
    for (let i = 0; i < 820 && bushTransforms.length < 220; i++) {
      const inner = i < 280;
      const x = inner ? -34 + rand() * 68 : -112 + rand() * 224;
      const z = inner ? -22 + rand() * 44 : -92 + rand() * 184;
      if (!isClear(x, z, 1.85)) continue;
      bushTransforms.push({
        x,
        y: groundHeightAt(x, z),
        z,
        s: (inner ? 0.48 : 0.68) + rand() * 0.52,
        hasBerries: rand() > 0.3,
      });
    }
    if (bushTransforms.length > 0) {
      const bushMesh = new THREE.InstancedMesh(
        new THREE.IcosahedronGeometry(0.65, 1),
        new THREE.MeshStandardMaterial({ color: '#166534', roughness: 0.8 }),
        bushTransforms.length
      );
      const bushSnow = new THREE.InstancedMesh(
        new THREE.SphereGeometry(0.45, 7, 6),
        new THREE.MeshStandardMaterial({ color: '#F1F5F9', roughness: 0.7 }),
        bushTransforms.length
      );
      const berryCount = bushTransforms.filter((b) => b.hasBerries).length * 3;
      const berries = new THREE.InstancedMesh(
        new THREE.SphereGeometry(0.065, 6, 6),
        new THREE.MeshStandardMaterial({ color: '#DC2626', emissive: '#991B1B', emissiveIntensity: 0.3, roughness: 0.3 }),
        Math.max(1, berryCount)
      );

      let bIdx = 0;
      bushTransforms.forEach((b, i) => {
        _dummy.position.set(b.x, b.y + 0.28 * b.s, b.z);
        _dummy.rotation.set(0, rand() * 3, 0);
        _dummy.scale.set(b.s * 1.2, b.s * 0.75, b.s * 1.1);
        _dummy.updateMatrix();
        bushMesh.setMatrixAt(i, _dummy.matrix);

        _dummy.position.set(b.x, b.y + 0.48 * b.s, b.z);
        _dummy.scale.set(b.s * 0.85, b.s * 0.42, b.s * 0.85);
        _dummy.updateMatrix();
        bushSnow.setMatrixAt(i, _dummy.matrix);

        if (b.hasBerries) {
          for (let k = 0; k < 3; k++) {
            const a = k * 2.1 + i;
            _dummy.position.set(
              b.x + Math.cos(a) * 0.42 * b.s,
              b.y + 0.34 * b.s + (k % 2) * 0.08,
              b.z + Math.sin(a) * 0.42 * b.s
            );
            _dummy.scale.setScalar(1);
            _dummy.updateMatrix();
            berries.setMatrixAt(bIdx++, _dummy.matrix);
          }
        }
      });
      bushMesh.instanceMatrix.needsUpdate = true;
      bushSnow.instanceMatrix.needsUpdate = true;
      berries.instanceMatrix.needsUpdate = true;
      bushMesh.computeBoundingSphere();
      bushSnow.computeBoundingSphere();
      berries.computeBoundingSphere();
      this.scene.add(bushMesh, bushSnow, berries);
    }

    // 4. Frosted Winter Birch / Snow Oaks framing inner valley & distant outer slopes (~120 trees)
    const oakTransforms: Array<{ x: number; y: number; z: number; s: number }> = [];
    for (let i = 0; i < 620 && oakTransforms.length < 120; i++) {
      const inner = i < 180;
      const x = inner ? -42 + rand() * 84 : -118 + rand() * 236;
      const z = inner ? -28 + rand() * 56 : -98 + rand() * 196;
      if (!isClear(x, z, 2.3)) continue;
      oakTransforms.push({
        x,
        y: groundHeightAt(x, z),
        z,
        s: (inner ? 0.85 : 1.1) + rand() * 0.72,
      });
    }
    if (oakTransforms.length > 0) {
      const trunks = new THREE.InstancedMesh(
        new THREE.CylinderGeometry(0.11, 0.16, 1.05, 7),
        new THREE.MeshStandardMaterial({ color: '#D6D3D1', roughness: 0.85 }),
        oakTransforms.length
      );
      const crowns = new THREE.InstancedMesh(
        new THREE.IcosahedronGeometry(0.82, 1),
        new THREE.MeshStandardMaterial({ color: '#E2E8F0', roughness: 0.76 }),
        oakTransforms.length
      );
      oakTransforms.forEach((o, i) => {
        _dummy.position.set(o.x, o.y + 0.48 * o.s, o.z);
        _dummy.rotation.set(0, rand() * 3, 0);
        _dummy.scale.setScalar(o.s);
        _dummy.updateMatrix();
        trunks.setMatrixAt(i, _dummy.matrix);

        _dummy.position.set(o.x, o.y + 1.32 * o.s, o.z);
        _dummy.scale.set(o.s * 1.15, o.s * 0.88, o.s * 1.05);
        _dummy.updateMatrix();
        crowns.setMatrixAt(i, _dummy.matrix);
      });
      trunks.instanceMatrix.needsUpdate = true;
      crowns.instanceMatrix.needsUpdate = true;
      trunks.computeBoundingSphere();
      crowns.computeBoundingSphere();
      this.scene.add(trunks, crowns);
    }

    // 5. Scattered smooth boulders across alpine slopes & outer mountain ridges (~135 rocks)
    const rockTransforms: Array<{ x: number; y: number; z: number; s: number }> = [];
    for (let i = 0; i < 480 && rockTransforms.length < 135; i++) {
      const x = -124 + rand() * 248;
      const z = -104 + rand() * 208;
      if (!isClear(x, z, 1.85)) continue;
      rockTransforms.push({ x, y: groundHeightAt(x, z), z, s: 0.3 + rand() * 0.68 });
    }
    if (rockTransforms.length > 0) {
      const rMesh = new THREE.InstancedMesh(
        new THREE.DodecahedronGeometry(1, 0),
        new THREE.MeshStandardMaterial({ color: '#64748B', roughness: 0.94, flatShading: true }),
        rockTransforms.length
      );
      rockTransforms.forEach((r, i) => {
        _dummy.position.set(r.x, r.y + r.s * 0.32, r.z);
        _dummy.rotation.set(rand(), rand(), rand());
        _dummy.scale.set(r.s * 1.3, r.s * 0.72, r.s);
        _dummy.updateMatrix();
        rMesh.setMatrixAt(i, _dummy.matrix);
      });
      rMesh.instanceMatrix.needsUpdate = true;
      rMesh.computeBoundingSphere();
      this.scene.add(rMesh);
    }
  }

  private buildTrailLanterns(): void {
    const postMat = new THREE.MeshStandardMaterial({ color: '#3E2723', roughness: 0.8 });
    const lanternIndices = [1, 5, 9, 13, 17, 21, 25, 29, 33];
    lanternIndices.forEach((idx) => {
      const wt = WORLD_TILES[idx];
      // Place lanterns neatly behind (-Z) the tiles so they NEVER block tile icons/numbers from the front camera!
      const lx = wt.x;
      const lz = wt.z - 1.55;
      const ly = groundHeightAt(lx, lz);

      const post = new THREE.Group();
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.065, 1.15, 6), postMat);
      stem.position.y = 0.57;
      stem.castShadow = !this.isSoftwareGl;
      post.add(stem);

      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.24, 0.2), this.fairyLightsMat);
      lamp.position.y = 1.22;
      post.add(lamp);

      const hat = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.16, 4), postMat);
      hat.rotation.y = Math.PI / 4;
      hat.position.y = 1.4;
      post.add(hat);

      post.position.set(lx, ly, lz);
      this.scene.add(post);
    });
  }

  private buildSnowmenAndGifts(): void {
    const snowMat = new THREE.MeshStandardMaterial({ color: '#F8FAFC', roughness: 0.72 });
    const scarfMat = new THREE.MeshStandardMaterial({ color: '#DC2626', roughness: 0.8 });
    const carrotMat = new THREE.MeshStandardMaterial({ color: '#F97316', roughness: 0.6 });
    const coalMat = new THREE.MeshStandardMaterial({ color: '#1C1917', roughness: 0.9 });

    const spots: Array<[number, number, number]> = [
      [-12.2, 8.8, 0.35],
      [11.4, 5.4, -0.55],
      [-5.8, 2.2, 0.2],
      [12.8, -6.2, -0.8],
      // Outer snowy clearings waving snowmen
      [-28.5, -6.5, 0.65],
      [29.4, -9.2, -0.75],
      [-26.2, 16.5, 0.45],
      [26.8, 12.2, -0.6],
      [-8.5, -21.0, 0.1],
      [14.2, -23.5, -0.25],
    ];
    const stickMat = new THREE.MeshStandardMaterial({ color: '#5D3E2B', roughness: 0.9 });
    spots.forEach(([sx, sz, rot], idx) => {
      const sy = groundHeightAt(sx, sz);
      const sm = new THREE.Group();
      const b1 = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 10), snowMat);
      b1.position.y = 0.36;
      b1.castShadow = !this.isSoftwareGl;
      const b2 = new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 10), snowMat);
      b2.position.y = 0.92;
      const b3 = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), snowMat);
      b3.position.y = 1.34;
      const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.055, 8, 16), scarfMat);
      scarf.rotation.x = Math.PI / 2;
      scarf.position.y = 1.15;
      const nose = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.24, 8), carrotMat);
      nose.rotation.x = Math.PI / 2;
      nose.position.set(0, 1.34, 0.24);
      const hat = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.17, 0.24, 10), coalMat);
      hat.position.y = 1.58;
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.04, 12), coalMat);
      brim.position.y = 1.48;
      const armGeo = new THREE.CylinderGeometry(0.025, 0.032, 0.48, 6);
      armGeo.translate(0, 0.22, 0);
      const armL = new THREE.Mesh(armGeo, stickMat);
      armL.position.set(-0.24, 0.94, 0);
      armL.rotation.z = 1.05;
      const armR = new THREE.Mesh(armGeo, stickMat);
      armR.position.set(0.24, 0.94, 0);
      armR.rotation.z = -1.05;
      const mittenGeo = new THREE.SphereGeometry(0.06, 8, 8);
      const mitL = new THREE.Mesh(mittenGeo, scarfMat);
      mitL.position.y = 0.44;
      armL.add(mitL);
      const mitR = new THREE.Mesh(mittenGeo, scarfMat);
      mitR.position.y = 0.44;
      armR.add(mitR);

      sm.add(b1, b2, b3, scarf, nose, hat, brim, armL, armR);
      sm.position.set(sx, sy, sz);
      sm.rotation.y = rot;
      this.animatedSnowmen.push({ obj: sm, armL, armR, phase: idx * 1.6, baseRot: rot });
      this.scene.add(sm);
    });

    // Wrapped Christmas gift boxes near Start Chalet & Summit Goal Tree
    const goalT = WORLD_TILES[35];
    const startT = WORLD_TILES[0];
    const gifts: Array<[number, number, string, string, number]> = [
      [startT.x - 0.5, startT.z - 1.15, '#DC2626', '#FACC15', 0.42],
      [startT.x - 1.0, startT.z - 0.85, '#16A34A', '#FFFFFF', 0.34],
      [goalT.x - 1.45, goalT.z - 1.2, '#DC2626', '#FDE047', 0.52],
      [goalT.x - 2.35, goalT.z - 1.25, '#2563EB', '#F8FAFC', 0.44],
      [goalT.x - 1.85, goalT.z - 0.9, '#16A34A', '#FDE047', 0.36],
    ];
    gifts.forEach(([gx, gz, boxHex, ribHex, s]) => {
      const gg = new THREE.Group();
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(s, s * 0.85, s),
        new THREE.MeshStandardMaterial({ color: boxHex, roughness: 0.45 })
      );
      box.position.y = (s * 0.85) / 2;
      const rib1 = new THREE.Mesh(
        new THREE.BoxGeometry(s * 1.04, s * 0.88, s * 0.2),
        new THREE.MeshStandardMaterial({ color: ribHex, metalness: 0.45, roughness: 0.3 })
      );
      rib1.position.y = (s * 0.85) / 2;
      const rib2 = rib1.clone();
      rib2.rotation.y = Math.PI / 2;
      gg.add(box, rib1, rib2);
      gg.position.set(gx, groundHeightAt(gx, gz), gz);
      gg.rotation.y = gx * 0.8;
      this.scene.add(gg);
    });
  }

  private buildSleighAndWaterwheel(): void {
    // 1. Flying Santa's Sleigh + 2 Galloping Reindeer sweeping across the aurora sky!
    const goldMat = new THREE.MeshStandardMaterial({
      color: '#FACC15',
      emissive: '#D97706',
      emissiveIntensity: 0.45,
      metalness: 0.85,
      roughness: 0.2,
    });
    const redMat = new THREE.MeshStandardMaterial({
      color: '#DC2626',
      emissive: '#7F1D1D',
      emissiveIntensity: 0.28,
      roughness: 0.38,
    });
    const furMat = new THREE.MeshStandardMaterial({ color: '#F8FAFC', roughness: 0.85 });
    const deerMat = new THREE.MeshStandardMaterial({ color: '#8B5A2B', roughness: 0.78 });
    const antlerMat = new THREE.MeshStandardMaterial({ color: '#D6C7B2', roughness: 0.8 });

    const sleigh = new THREE.Group();
    const hull = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.55, 2.05), redMat);
    hull.position.y = 0.48;
    const back = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.72, 0.24), redMat);
    back.position.set(0, 0.85, -0.92);
    const runnerGeo = new THREE.BoxGeometry(0.09, 0.09, 2.75);
    [-0.58, 0.58].forEach((rx) => {
      const runner = new THREE.Mesh(runnerGeo, goldMat);
      runner.position.set(rx, 0.06, 0.12);
      const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.36, 6), goldMat);
      strut.position.set(rx, 0.24, -0.4);
      const strut2 = strut.clone();
      strut2.position.z = 0.5;
      sleigh.add(runner, strut, strut2);
    });
    // Gift sack + Santa silhouette
    const sack = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.48, 0),
      new THREE.MeshStandardMaterial({ color: '#92400E', roughness: 0.85 })
    );
    sack.position.set(-0.22, 0.92, -0.35);
    const santaBody = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), redMat);
    santaBody.position.set(0.18, 0.95, 0.2);
    const santaHead = new THREE.Mesh(
      new THREE.SphereGeometry(0.19, 10, 8),
      new THREE.MeshStandardMaterial({ color: '#FDE68A', roughness: 0.65 })
    );
    santaHead.position.set(0.18, 1.32, 0.22);
    const santaHat = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.34, 8), redMat);
    santaHat.position.set(0.18, 1.56, 0.18);
    santaHat.rotation.x = -0.25;
    const pom = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), furMat);
    pom.position.set(0.18, 1.7, 0.08);
    sleigh.add(hull, back, sack, santaBody, santaHead, santaHat, pom);
    this.sleighGroup.add(sleigh);

    // 2 Reindeer pulling ahead along +Z
    const legGeo = new THREE.BoxGeometry(0.1, 0.44, 0.1);
    legGeo.translate(0, -0.22, 0);
    [2.65, 4.65].forEach((dz, idx) => {
      const deer = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.42, 0.95), deerMat);
      body.position.y = 0.62;
      const neck = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.48, 0.24), deerMat);
      neck.position.set(0, 0.96, 0.42);
      neck.rotation.x = 0.32;
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.24, 0.46), deerMat);
      head.position.set(0, 1.18, 0.64);
      [-0.14, 0.14].forEach((ax) => {
        const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.035, 0.45, 5), antlerMat);
        ant.position.set(ax, 1.44, 0.56);
        ant.rotation.z = ax < 0 ? 0.38 : -0.38;
        ant.rotation.x = -0.2;
        deer.add(ant);
      });
      // Lead reindeer gets Rudolph's glowing red nose!
      if (idx === 1) {
        const nose = new THREE.Mesh(
          new THREE.SphereGeometry(0.085, 8, 8),
          new THREE.MeshStandardMaterial({
            color: '#EF4444',
            emissive: '#FF2020',
            emissiveIntensity: 3.0,
          })
        );
        nose.position.set(0, 1.16, 0.9);
        deer.add(nose);
      }
      const legs: THREE.Mesh[] = [];
      [
        [-0.16, 0.45, 0.3],
        [0.16, 0.45, 0.3],
        [-0.16, 0.45, -0.3],
        [0.16, 0.45, -0.3],
      ].forEach(([lx, ly, lz]) => {
        const leg = new THREE.Mesh(legGeo, deerMat);
        leg.position.set(lx, ly, lz);
        deer.add(leg);
        legs.push(leg);
      });
      // Golden harness rein linking back to sleigh
      const rein = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 1.6, 5), goldMat);
      rein.rotation.x = Math.PI / 2;
      rein.position.set(0, 0.68, -1.05);
      deer.add(body, neck, head, rein);
      deer.position.set(0, 0, dz);
      this.sleighDeerLegs.push({ legs, phase: idx * 1.4 });
      this.sleighGroup.add(deer);
    });
    this.sleighGroup.scale.setScalar(0.92);
    this.scene.add(this.sleighGroup);

    // Golden sparkling wake trail behind the flying sleigh
    const starGeo = new THREE.OctahedronGeometry(0.22, 0);
    for (let i = 0; i < 16; i++) {
      const m = new THREE.Mesh(
        starGeo,
        new THREE.MeshBasicMaterial({
          color: i % 2 === 0 ? '#FEF08A' : '#FFFFFF',
          transparent: true,
          opacity: 0.78,
        })
      );
      this.scene.add(m);
      this.sleighTrail.push({ mesh: m, lag: (i + 1) * 0.045 });
    }

    // 2. Spinning Festive Wooden Waterwheel beside the icy brook (placed on a clear bank!)
    const candidates = [-11.0, -9.2, 8.6, 10.8, 12.6, -7.2];
    let wz = 10.8;
    for (const cz of candidates) {
      const cx = riverCenterXAtZ(cz) + 2.05;
      const clearOfTiles = WORLD_TILES.every((t) => Math.hypot(t.x - cx, t.z - cz) >= 2.75);
      if (clearOfTiles) {
        wz = cz;
        break;
      }
    }
    const riverX = riverCenterXAtZ(wz);
    const millGroup = new THREE.Group();
    const millWood = new THREE.MeshStandardMaterial({ color: '#6E472B', roughness: 0.78 });
    const darkWood = new THREE.MeshStandardMaterial({ color: '#3E2723', roughness: 0.85 });
    const snowMat = new THREE.MeshStandardMaterial({ color: '#F8FAFC', roughness: 0.72 });

    // Cozy timber mill hut on the right bank
    const hut = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.5, 2.2), millWood);
    hut.position.set(2.9, 0.9, 0);
    hut.castShadow = !this.isSoftwareGl;
    hut.receiveShadow = true;
    const roof = new THREE.Mesh(new THREE.ConeGeometry(1.88, 1.15, 4), snowMat);
    roof.rotation.y = Math.PI / 4;
    roof.position.set(2.9, 2.2, 0);
    const win = new THREE.Mesh(
      new THREE.PlaneGeometry(0.55, 0.55),
      new THREE.MeshBasicMaterial({ color: '#FDE68A' })
    );
    win.position.set(2.9, 1.0, 1.12);
    millGroup.add(hut, roof, win);

    // Wheel axle + spinning timber paddle wheel dipping right into the stream!
    this.waterwheelGroup = new THREE.Group();
    this.waterwheelGroup.position.set(1.55, 0.85, 0);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(1.18, 0.1, 8, 18), darkWood);
    rim.rotation.y = Math.PI / 2;
    const rim2 = rim.clone();
    rim2.position.x = -0.34;
    const rim1 = rim.clone();
    rim1.position.x = 0.08;
    const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 1.25, 8), darkWood);
    axle.rotation.z = Math.PI / 2;
    this.waterwheelGroup.add(rim1, rim2, axle);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.36, 0.08), millWood);
      spoke.position.x = -0.13;
      spoke.rotation.x = a;
      const paddle = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.07, 0.34), millWood);
      paddle.position.set(-0.13, Math.sin(a) * 1.18, Math.cos(a) * 1.18);
      paddle.rotation.x = -a;
      this.waterwheelGroup.add(spoke, paddle);
    }
    millGroup.add(this.waterwheelGroup);

    // Sparkling water spray droplets falling off the spinning wheel
    const dropGeo = new THREE.SphereGeometry(0.08, 6, 6);
    const dropMat = new THREE.MeshBasicMaterial({ color: '#E0F2FE', transparent: true, opacity: 0.85 });
    for (let i = 0; i < 10; i++) {
      const d = new THREE.Mesh(dropGeo, dropMat);
      millGroup.add(d);
      this.wheelSpray.push({
        mesh: d,
        phase: (i / 10) * 1.2,
        speed: 0.9 + (i % 3) * 0.25,
        spreadZ: (i % 2 === 0 ? 1 : -1) * (0.1 + (i % 4) * 0.12),
      });
    }

    millGroup.position.set(riverX, WATER_LEVEL - 0.05, wz);
    this.scene.add(millGroup);
  }

  private buildPondSkaterAndReindeer(): void {
    // 1. Cheerful Ice Skater gliding in a smooth figure-8 on the frozen pond (-14.2, 12.6)
    const px = -14.2;
    const pz = 12.6;
    const py = groundHeightAt(px, pz) + 0.06;

    this.skaterGroup = new THREE.Group();
    const coat = new THREE.Mesh(
      new THREE.ConeGeometry(0.24, 0.62, 10),
      new THREE.MeshStandardMaterial({ color: '#DC2626', roughness: 0.55 })
    );
    coat.position.y = 0.42;
    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.15, 10, 8),
      new THREE.MeshStandardMaterial({ color: '#FDE68A', roughness: 0.6 })
    );
    head.position.y = 0.84;
    const beanie = new THREE.Mesh(
      new THREE.SphereGeometry(0.16, 10, 8),
      new THREE.MeshStandardMaterial({ color: '#2563EB', roughness: 0.7 })
    );
    beanie.scale.set(1, 0.7, 1);
    beanie.position.y = 0.94;
    const scarf = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.07, 0.42),
      new THREE.MeshStandardMaterial({ color: '#FACC15', roughness: 0.7 })
    );
    scarf.position.set(0, 0.7, -0.22);
    scarf.rotation.x = 0.25;
    this.skaterGroup.add(coat, head, beanie, scarf);
    this.skaterGroup.position.set(px, py, pz);
    this.scene.add(this.skaterGroup);

    // 2. Cozy animated winter reindeer standing in scenic snowy clearings
    const deerMat = new THREE.MeshStandardMaterial({ color: '#8D5B34', roughness: 0.82 });
    const bellyMat = new THREE.MeshStandardMaterial({ color: '#D6C3AE', roughness: 0.85 });
    const antlerMat = new THREE.MeshStandardMaterial({ color: '#E5D5C0', roughness: 0.78 });
    const spots: Array<[number, number, number]> = [
      [15.4, 8.6, -2.2],
      [-16.2, -3.4, 0.95],
      [6.2, -11.4, -0.45],
    ];
    spots.forEach(([dx, dz, rot], idx) => {
      const clear = WORLD_TILES.every((t) => Math.hypot(t.x - dx, t.z - dz) >= 2.2);
      if (!clear) return;
      const g = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.44, 0.98), deerMat);
      body.position.y = 0.74;
      body.castShadow = !this.isSoftwareGl;
      const belly = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.12, 0.88), bellyMat);
      belly.position.y = 0.56;
      [
        [-0.15, 0.28, 0.34],
        [0.15, 0.28, 0.34],
        [-0.15, 0.28, -0.34],
        [0.15, 0.28, -0.34],
      ].forEach(([lx, ly, lz]) => {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.04, 0.56, 6), deerMat);
        leg.position.set(lx, ly, lz);
        g.add(leg);
      });
      const tail = new THREE.Mesh(new THREE.SphereGeometry(0.09, 6, 6), bellyMat);
      tail.position.set(0, 0.86, -0.52);

      // Articulated neck + head + antlers pivot for natural grazing & looking around
      const headPivot = new THREE.Group();
      headPivot.position.set(0, 0.86, 0.38);
      const neck = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.46, 0.24), deerMat);
      neck.position.set(0, 0.22, 0.12);
      neck.rotation.x = 0.35;
      const snout = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 0.44), deerMat);
      snout.position.set(0, 0.44, 0.34);
      [-0.12, 0.12].forEach((ax) => {
        const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.03, 0.42, 5), antlerMat);
        ant.position.set(ax, 0.68, 0.2);
        ant.rotation.z = ax < 0 ? 0.42 : -0.42;
        headPivot.add(ant);
      });
      headPivot.add(neck, snout);
      g.add(body, belly, tail, headPivot);
      g.position.set(dx, groundHeightAt(dx, dz), dz);
      g.rotation.y = rot;
      this.deerActors.push({ head: headPivot, tail, phase: idx * 2.1 });
      this.scene.add(g);
    });
  }

  private buildLandscapeDetails(): void {
    const isClearOfTrail = (x: number, z: number, minDist = 2.6): boolean => {
      if (z > -46 && Math.abs(x - riverCenterXAtZ(z)) < 3.6) return false;
      return WORLD_TILES.every((t) => Math.hypot(t.x - x, t.z - z) >= minDist);
    };

    const snowMat = new THREE.MeshStandardMaterial({ color: '#F8FAFC', roughness: 0.74 });
    const woodMat = new THREE.MeshStandardMaterial({ color: '#784C2C', roughness: 0.82 });
    const darkWoodMat = new THREE.MeshStandardMaterial({ color: '#452A18', roughness: 0.88 });
    const redMat = new THREE.MeshStandardMaterial({ color: '#B91C1C', roughness: 0.55 });
    const greenMat = new THREE.MeshStandardMaterial({ color: '#14532D', roughness: 0.82 });
    const stoneMat = new THREE.MeshStandardMaterial({ color: '#64748B', roughness: 0.92 });
    const warmWinMat = new THREE.MeshStandardMaterial({
      color: '#FEF3C7',
      emissive: '#F59E0B',
      emissiveIntensity: 1.5,
      roughness: 0.25,
    });

    // 1. Cozy Nordic Alpine Village Cottages tucked across inner AND outer snowy slopes
    const cottageSpots: Array<[number, number, number, number, string]> = [
      [-17.8, -8.5, 0.55, 1.05, '#991B1B'],
      [18.8, 3.2, -0.85, 0.95, '#1E3A8A'],
      [15.6, -11.4, -0.35, 1.12, '#78350F'],
      // Outer village cottages expanding the world seamlessly in ALL 360° directions!
      [-33.5, -16.8, 0.45, 1.25, '#14532D'],
      [-36.8, 7.4, 1.15, 1.2, '#7F1D1D'],
      [-18.4, -27.5, 0.2, 1.32, '#1E3A8A'],
      [25.2, -25.4, -0.38, 1.28, '#991B1B'],
      [34.6, -8.8, -0.92, 1.22, '#78350F'],
      [30.5, 11.2, -1.25, 1.18, '#14532D'],
      // South, South-West, South-East & Far 360° ring for gorgeous title-screen orbit angles
      [-26.5, 24.5, 2.35, 1.22, '#991B1B'],
      [-12.0, 29.8, 2.95, 1.28, '#1E3A8A'],
      [11.5, 29.2, -2.75, 1.25, '#14532D'],
      [26.0, 24.2, -2.25, 1.22, '#78350F'],
      [39.5, 1.5, -1.55, 1.3, '#7F1D1D'],
      [-40.5, -4.5, 1.55, 1.28, '#1E3A8A'],
      [3.5, -31.5, 0.05, 1.35, '#991B1B'],
      [-31.0, -30.5, 0.72, 1.34, '#78350F'],
      [34.5, -28.0, -0.68, 1.32, '#14532D'],
      [-4.5, 34.8, 3.05, 1.24, '#7F1D1D'],
    ];
    cottageSpots.forEach(([cx, cz, rot, sc, wallHex]) => {
      if (!isClearOfTrail(cx, cz, 2.9)) return;
      const g = new THREE.Group();
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(2.3, 1.45, 1.9),
        new THREE.MeshStandardMaterial({ color: wallHex, roughness: 0.78 })
      );
      body.position.y = 0.72;
      body.castShadow = !this.isSoftwareGl;
      body.receiveShadow = true;

      // Snow-covered pitched roof
      const roof = new THREE.Mesh(new THREE.ConeGeometry(2.0, 1.25, 4), snowMat);
      roof.position.y = 2.02;
      roof.rotation.y = Math.PI / 4;
      roof.scale.set(1.18, 1.0, 1.0);
      roof.castShadow = !this.isSoftwareGl;

      // Stone chimney
      const chim = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.85, 0.36), stoneMat);
      chim.position.set(0.65, 2.15, -0.35);

      // Door + festive holly wreath + warm glowing windows on ALL 4 sides (360° orbit!)
      const door = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.78, 0.08), darkWoodMat);
      door.position.set(0, 0.39, 0.96);
      const wreath = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.04, 6, 12), greenMat);
      wreath.position.set(0, 0.54, 1.02);
      const winL = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.38, 0.08), warmWinMat);
      winL.position.set(-0.68, 0.82, 0.96);
      const winR = winL.clone();
      winR.position.x = 0.68;
      const winBackL = winL.clone();
      winBackL.position.set(-0.55, 0.82, -0.96);
      const winBackR = winL.clone();
      winBackR.position.set(0.55, 0.82, -0.96);
      const winSide = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.38, 0.42), warmWinMat);
      winSide.position.set(1.16, 0.82, 0);
      const winSideL = winSide.clone();
      winSideL.position.x = -1.16;

      // Warm porch lamp sphere
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 8), this.fairyLightsMat);
      lamp.position.set(0, 0.95, 1.08);

      // Mini firewood stack beside wall
      for (let r = 0; r < 2; r++) {
        for (let c = 0; c < 3; c++) {
          const log = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.36, 6), woodMat);
          log.rotation.x = Math.PI / 2;
          log.position.set(-0.85 + c * 0.16, 0.1 + r * 0.14, -1.12);
          g.add(log);
        }
      }

      g.add(body, roof, chim, door, wreath, winL, winR, winBackL, winBackR, winSide, winSideL, lamp);
      g.position.set(cx, groundHeightAt(cx, cz), cz);
      g.rotation.y = rot;
      g.scale.setScalar(sc);
      this.scene.add(g);
    });

    // 1b. Distant 360° snow-capped alpine mountain ring so EVERY camera angle has a majestic horizon!
    const peakCount = 28;
    const mtnRockMat = new THREE.MeshStandardMaterial({ color: '#7D91A6', roughness: 0.92, flatShading: true });
    for (let i = 0; i < peakCount; i++) {
      const a = (i / peakCount) * Math.PI * 2 + ((i % 3) - 1) * 0.04;
      const dist = 84 + (i % 4) * 10 + ((i * 7) % 11);
      const px = Math.cos(a) * dist;
      const pz = Math.sin(a) * dist;
      const py = groundHeightAt(px, pz) - 1.5;
      const peakH = 18 + (i % 5) * 6.5;
      const peakR = 12 + (i % 4) * 3.8;
      const peakGrp = new THREE.Group();
      const base = new THREE.Mesh(new THREE.ConeGeometry(peakR, peakH, 7), mtnRockMat);
      base.position.y = peakH * 0.5;
      const cap = new THREE.Mesh(new THREE.ConeGeometry(peakR * 0.46, peakH * 0.42, 7), snowMat);
      cap.position.y = peakH * 0.8;
      peakGrp.add(base, cap);
      peakGrp.position.set(px, py, pz);
      peakGrp.rotation.y = i * 1.1;
      this.scene.add(peakGrp);
    }

    // 2. Snow-dusted wooden picket fence segments near meadow, skating pond & outer cottages
    const fenceRuns: Array<{ x1: number; z1: number; x2: number; z2: number; posts: number }> = [
      { x1: -20.5, z1: 11.4, x2: -17.8, z2: 14.5, posts: 5 },
      { x1: 12.2, z1: 11.4, x2: 16.5, z2: 11.8, posts: 6 },
      { x1: -7.5, z1: -10.8, x2: -3.2, z2: -11.4, posts: 6 },
      // Outer village fence runs
      { x1: -36.5, z1: -13.8, x2: -30.5, z2: -14.8, posts: 6 },
      { x1: -34.2, z1: 10.6, x2: -28.8, z2: 11.8, posts: 6 },
      { x1: 28.0, z1: -22.4, x2: 33.8, z2: -21.2, posts: 6 },
      { x1: 31.8, z1: -5.4, x2: 37.2, z2: -5.8, posts: 6 },
      { x1: -16.0, z1: 26.8, x2: -9.5, z2: 27.6, posts: 6 },
      { x1: 9.0, z1: 26.5, x2: 15.5, z2: 25.8, posts: 6 },
    ];
    // Warm glowing outer garden lantern posts encircling ALL 360° village paths
    const outerLanterns: Array<[number, number]> = [
      [-31.8, -14.6], [-34.6, 8.8], [-16.2, -25.2], [23.2, -23.0],
      [32.2, -7.2], [28.4, 9.8], [-25.5, -2.5], [27.0, 2.5],
      [-23.5, 22.8], [-10.0, 27.2], [9.5, 26.8], [23.5, 22.2],
      [37.2, 2.0], [-38.0, -3.5], [3.5, -28.8], [-4.0, 31.8],
    ];
    outerLanterns.forEach(([lx, lz]) => {
      if (!isClearOfTrail(lx, lz, 2.4)) return;
      const ly = groundHeightAt(lx, lz);
      const lPost = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 1.85, 6), darkWoodMat);
      lPost.position.set(lx, ly + 0.92, lz);
      const lBulb = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), this.fairyLightsMat);
      lBulb.position.set(lx, ly + 1.92, lz);
      const lCap = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.16, 6), darkWoodMat);
      lCap.position.set(lx, ly + 2.1, lz);
      this.scene.add(lPost, lBulb, lCap);
    });
    fenceRuns.forEach(({ x1, z1, x2, z2, posts }) => {
      for (let i = 0; i < posts; i++) {
        const u = i / Math.max(1, posts - 1);
        const fx = THREE.MathUtils.lerp(x1, x2, u);
        const fz = THREE.MathUtils.lerp(z1, z2, u);
        if (!isClearOfTrail(fx, fz, 1.85)) continue;
        const fy = groundHeightAt(fx, fz);
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.68, 0.12), woodMat);
        post.position.set(fx, fy + 0.34, fz);
        const cap = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.06, 0.16), snowMat);
        cap.position.set(fx, fy + 0.7, fz);
        this.scene.add(post, cap);

        if (i < posts - 1) {
          const nu = (i + 1) / Math.max(1, posts - 1);
          const nx = THREE.MathUtils.lerp(x1, x2, nu);
          const nz = THREE.MathUtils.lerp(z1, z2, nu);
          const ny = groundHeightAt(nx, nz);
          const len = Math.hypot(nx - fx, nz - fz);
          const ang = Math.atan2(nx - fx, nz - fz);
          [0.24, 0.48].forEach((rh) => {
            const rail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.08, len), woodMat);
            rail.position.set((fx + nx) / 2, (fy + ny) / 2 + rh, (fz + nz) / 2);
            rail.rotation.y = ang;
            this.scene.add(rail);
          });
        }
      }
    });

    // 3. Festive Candy-Cane Poles framing key trail junctions (non-blocking)
    const whiteMat = new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.4 });
    const candySpots: Array<[number, number]> = [
      [WORLD_TILES[0].x - 1.5, WORLD_TILES[0].z - 0.8],
      [WORLD_TILES[12].x + 1.35, WORLD_TILES[12].z - 1.25],
      [WORLD_TILES[28].x - 1.25, WORLD_TILES[28].z - 1.3],
      [WORLD_TILES[35].x + 1.5, WORLD_TILES[35].z - 1.35],
    ];
    candySpots.forEach(([px, pz]) => {
      const py = groundHeightAt(px, pz);
      const cg = new THREE.Group();
      for (let s = 0; s < 5; s++) {
        const seg = new THREE.Mesh(
          new THREE.CylinderGeometry(0.085, 0.085, 0.24, 8),
          s % 2 === 0 ? redMat : whiteMat
        );
        seg.position.y = 0.12 + s * 0.24;
        cg.add(seg);
      }
      const crook = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.085, 8, 12, Math.PI), redMat);
      crook.position.set(0.22, 1.2, 0);
      cg.add(crook);
      cg.position.set(px, py, pz);
      this.scene.add(cg);
    });

    // 4. Wooden Alpine Signpost pointing toward the golden Summit!
    const sx = 2.4;
    const sz = -2.2;
    if (isClearOfTrail(sx, sz, 1.9)) {
      const sy = groundHeightAt(sx, sz);
      const signG = new THREE.Group();
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.09, 1.65, 7), darkWoodMat);
      post.position.y = 0.82;
      const board1 = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.28, 0.08), woodMat);
      board1.position.set(0.35, 1.36, 0);
      board1.rotation.y = 0.35;
      const board2 = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.24, 0.08), redMat);
      board2.position.set(-0.28, 1.04, 0);
      board2.rotation.y = -0.45;
      const snowCap = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.06, 0.12), snowMat);
      snowCap.position.set(0.35, 1.52, 0);
      snowCap.rotation.y = 0.35;
      signG.add(post, board1, board2, snowCap);
      signG.position.set(sx, sy, sz);
      this.scene.add(signG);
    }

    // 5. Glittering icicles hanging along the arched bridge stone piers
    const icicleMat = new THREE.MeshPhysicalMaterial({
      color: '#E0F2FE',
      roughness: 0.06,
      metalness: 0.1,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.85,
    });
    const bridgeCenter = WORLD_TILES[19];
    for (let i = -3; i <= 3; i++) {
      const ic = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.34 + (Math.abs(i) % 2) * 0.16, 6), icicleMat);
      ic.rotation.x = Math.PI;
      ic.position.set(bridgeCenter.x + i * 0.38, bridgeCenter.y - 0.36, bridgeCenter.z + 1.02);
      this.scene.add(ic);
    }

    // 6. Subtle sparkling starfield high in the upper winter twilight sky
    const starCount = 260;
    const starPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = 0.18 + Math.random() * 0.85;
      const r = 175 + Math.random() * 18;
      starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPos[i * 3 + 1] = 28 + Math.abs(r * Math.cos(phi)) * 0.72;
      starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    const starMat = new THREE.PointsMaterial({
      map: createSnowflakeTexture(),
      size: 1.35,
      color: '#FFFBEB',
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      fog: false,
    });
    this.scene.add(new THREE.Points(starGeo, starMat));
  }

  private buildCloudsAndEagle(): void {
    const cloudMat = new THREE.MeshStandardMaterial({
      color: '#FFFFFF',
      roughness: 0.95,
      transparent: true,
      opacity: 0.86,
    });
    const puffGeo = new THREE.SphereGeometry(1, 12, 10);

    [
      { x: -18, y: 11.5, z: -18, s: 2.1 },
      { x: 5, y: 12.8, z: -20, s: 1.85 },
      { x: 22, y: 11.2, z: -16, s: 1.75 },
    ].forEach((c) => {
      const cg = new THREE.Group();
      [
        [-1.0, -0.1, 0, 0.8],
        [0, 0.25, 0, 1.15],
        [1.1, -0.05, 0.1, 0.85],
        [0.45, -0.2, -0.45, 0.72],
      ].forEach(([ox, oy, oz, r]) => {
        const puff = new THREE.Mesh(puffGeo, cloudMat);
        puff.position.set(ox, oy, oz);
        puff.scale.set(r * 1.15, r * 0.75, r * 0.85);
        cg.add(puff);
      });
      cg.position.set(c.x, c.y, c.z);
      cg.scale.setScalar(c.s);
      this.cloudGroup.add(cg);
    });
    this.scene.add(this.cloudGroup);

    const wingMat = new THREE.MeshStandardMaterial({ color: '#3F2D21', roughness: 0.82 });
    const leftWing = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.06, 0.3), wingMat);
    leftWing.position.x = -0.48;
    leftWing.rotation.z = 0.14;
    const rightWing = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.06, 0.3), wingMat);
    rightWing.position.x = 0.48;
    rightWing.rotation.z = -0.14;
    this.eagleGroup.add(leftWing, rightWing);
    this.scene.add(this.eagleGroup);
  }

  private buildFallingSnow(): void {
    const geo = new THREE.BufferGeometry();
    this.snowPositions = new Float32Array(this.snowCount * 3);
    this.snowSpeeds = new Float32Array(this.snowCount);

    for (let i = 0; i < this.snowCount; i++) {
      this.snowPositions[i * 3] = (Math.random() - 0.5) * 112;
      this.snowPositions[i * 3 + 1] = Math.random() * 28;
      this.snowPositions[i * 3 + 2] = (Math.random() - 0.5) * 86;
      this.snowSpeeds[i] = 1.15 + Math.random() * 1.45;
    }

    geo.setAttribute('position', new THREE.BufferAttribute(this.snowPositions, 3));
    const mat = new THREE.PointsMaterial({
      map: createSnowflakeTexture(),
      size: 0.42,
      transparent: true,
      opacity: 0.86,
      depthWrite: false,
      color: '#FFFFFF',
    });
    this.snowPoints = new THREE.Points(geo, mat);
    this.scene.add(this.snowPoints);
  }

  private buildSkyDome(): void {
    const geo = new THREE.SphereGeometry(210, 28, 18);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);
    const cZenith = new THREE.Color('#3D6FA8');
    const cMid = new THREE.Color('#8FB8DC');
    const cHorizon = new THREE.Color('#FCD8B8');
    const cGlow = new THREE.Color('#F8B99D');
    const tmp = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const y = THREE.MathUtils.clamp((pos.getY(i) + 20) / 180, 0, 1);
      if (y < 0.14) {
        tmp.lerpColors(cGlow, cHorizon, y / 0.14);
      } else if (y < 0.42) {
        tmp.lerpColors(cHorizon, cMid, (y - 0.14) / 0.28);
      } else {
        tmp.lerpColors(cMid, cZenith, (y - 0.42) / 0.58);
      }
      colors[i * 3] = tmp.r;
      colors[i * 3 + 1] = tmp.g;
      colors[i * 3 + 2] = tmp.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const mat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    });
    this.scene.add(new THREE.Mesh(geo, mat));
  }

  private buildAurora(): void {
    const ribbons: Array<{ z: number; y: number; colorA: string; colorB: string; width: number; phase: number; opacity: number }> = [
      { z: -76, y: 33, colorA: '#34D399', colorB: '#38BDF8', width: 152, phase: 0, opacity: 0.3 },
      { z: -94, y: 40, colorA: '#A78BFA', colorB: '#2DD4BF', width: 170, phase: 2.1, opacity: 0.26 },
      { z: -112, y: 47, colorA: '#F472B6', colorB: '#60A5FA', width: 185, phase: 4.3, opacity: 0.2 },
    ];
    ribbons.forEach((rb) => {
      const geo = new THREE.PlaneGeometry(rb.width, 22, 32, 2);
      const pos = geo.attributes.position as THREE.BufferAttribute;
      const colors = new Float32Array(pos.count * 3);
      const baseX: number[] = [];
      const cA = new THREE.Color(rb.colorA);
      const cB = new THREE.Color(rb.colorB);
      const tmp = new THREE.Color();

      for (let i = 0; i < pos.count; i++) {
        baseX.push(pos.getX(i));
        const u = (pos.getX(i) + rb.width / 2) / rb.width;
        tmp.lerpColors(cA, cB, u);
        colors[i * 3] = tmp.r;
        colors[i * 3 + 1] = tmp.g;
        colors[i * 3 + 2] = tmp.b;
      }
      geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

      const mat = new THREE.MeshBasicMaterial({
        vertexColors: true,
        transparent: true,
        opacity: rb.opacity,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(0, rb.y, rb.z);
      this.scene.add(mesh);
      this.auroraMeshes.push({ mesh, baseX, phase: rb.phase });
    });
  }

  private buildFrozenPond(): void {
    const px = -14.2;
    const pz = 12.6;
    const py = groundHeightAt(px, pz) + 0.04;

    const pondGroup = new THREE.Group();
    pondGroup.position.set(px, py, pz);

    const iceMat = new THREE.MeshPhysicalMaterial({
      color: '#BAE6FD',
      roughness: 0.08,
      metalness: 0.14,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      transparent: true,
      opacity: 0.92,
    });
    const pond = new THREE.Mesh(new THREE.CircleGeometry(3.4, 28), iceMat);
    pond.rotation.x = -Math.PI / 2;
    pond.scale.set(1.28, 0.78, 1);
    pond.receiveShadow = true;
    pondGroup.add(pond);

    // Subtle snowbank rim & tiny frosted boulders around the skating pond
    const snowMat = new THREE.MeshStandardMaterial({ color: '#F1F5F9', roughness: 0.78 });
    const rockMat = new THREE.MeshStandardMaterial({ color: '#64748B', roughness: 0.9 });
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const rx = Math.cos(a) * 4.35;
      const rz = Math.sin(a) * 2.65;
      const mound = new THREE.Mesh(new THREE.DodecahedronGeometry(0.45 + (i % 3) * 0.14, 0), i % 3 === 0 ? rockMat : snowMat);
      mound.position.set(rx, 0.08, rz);
      mound.scale.set(1.3, 0.55, 1.0);
      pondGroup.add(mound);
    }

    this.scene.add(pondGroup);
  }

  private buildSummitArch(): void {
    const t34 = WORLD_TILES[34];
    const t35 = WORLD_TILES[35];
    const ax = (t34.x + t35.x) / 2;
    const az = (t34.z + t35.z) / 2;
    const ay = (t34.y + t35.y) / 2;

    const arch = new THREE.Group();
    arch.position.set(ax, ay - 0.1, az);
    arch.rotation.y = Math.atan2(t35.x - t34.x, t35.z - t34.z) + Math.PI / 2;

    const woodMat = new THREE.MeshStandardMaterial({ color: '#6D4226', roughness: 0.78 });
    const garlMat = new THREE.MeshStandardMaterial({ color: '#166534', roughness: 0.85 });

    [-1.45, 1.45].forEach((ox) => {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 2.75, 8), woodMat);
      post.position.set(ox, 1.38, 0);
      post.castShadow = !this.isSoftwareGl;
      arch.add(post);
    });

    const archCurve = new THREE.TorusGeometry(1.45, 0.14, 8, 24, Math.PI);
    const beam = new THREE.Mesh(archCurve, garlMat);
    beam.position.y = 2.68;
    arch.add(beam);

    const bulbGeo = new THREE.SphereGeometry(0.085, 8, 8);
    for (let i = 0; i <= 8; i++) {
      const a = (i / 8) * Math.PI;
      const bulb = new THREE.Mesh(bulbGeo, this.fairyLightsMat);
      bulb.position.set(Math.cos(a) * 1.45, 2.68 + Math.sin(a) * 1.45, 0.12);
      arch.add(bulb);
    }

    this.scene.add(arch);
  }

  private buildMagicDust(): void {
    const geo = new THREE.BufferGeometry();
    this.magicPositions = new Float32Array(this.magicCount * 3);
    for (let i = 0; i < this.magicCount; i++) {
      this.magicPositions[i * 3] = (Math.random() - 0.5) * 62;
      this.magicPositions[i * 3 + 1] = 0.8 + Math.random() * 8.5;
      this.magicPositions[i * 3 + 2] = (Math.random() - 0.5) * 38;
    }
    geo.setAttribute('position', new THREE.BufferAttribute(this.magicPositions, 3));
    const mat = new THREE.PointsMaterial({
      map: createSnowflakeTexture(),
      size: 0.58,
      color: '#FDE68A',
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.magicPoints = new THREE.Points(geo, mat);
    this.scene.add(this.magicPoints);
  }

  private buildParticlePool(): void {
    for (let i = 0; i < 64; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: '#FDE047', transparent: true, opacity: 0 });
      const mesh = new THREE.Mesh(this.particleGeo, mat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.particles.push({ mesh, vel: new THREE.Vector3(), life: 0, maxLife: 0.6 });
    }

    // Expanding luminous shockwave rings on pawn landings & VS duel clashes
    const swGeo = new THREE.RingGeometry(0.45, 0.62, 28);
    swGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < 12; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: '#FDE047',
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(swGeo, mat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.shockwaves.push({ mesh, life: 0, maxLife: 0.65 });
    }
  }

  private emitShockwave(x: number, y: number, z: number, colorHex = '#FDE047'): void {
    const sw = this.shockwaves.find((s) => s.life <= 0);
    if (!sw) return;
    sw.maxLife = 0.62;
    sw.life = sw.maxLife;
    sw.mesh.position.set(x, y + 0.12, z);
    sw.mesh.scale.setScalar(0.8);
    (sw.mesh.material as THREE.MeshBasicMaterial).color.set(colorHex);
    (sw.mesh.material as THREE.MeshBasicMaterial).opacity = 0.9;
    sw.mesh.visible = true;
  }

  private emitBurst(x: number, y: number, z: number, colorHex = '#FDE047', count = 10): void {
    let spawned = 0;
    for (const p of this.particles) {
      if (p.life > 0) continue;
      const a = Math.random() * Math.PI * 2;
      const spd = 1.8 + Math.random() * 3.4;
      p.vel.set(Math.cos(a) * spd, 2.6 + Math.random() * 3.1, Math.sin(a) * spd);
      p.maxLife = 0.48 + Math.random() * 0.3;
      p.life = p.maxLife;
      p.mesh.position.set(x, y + 0.22, z);
      p.mesh.scale.setScalar(0.95);
      (p.mesh.material as THREE.MeshBasicMaterial).color.set(colorHex);
      (p.mesh.material as THREE.MeshBasicMaterial).opacity = 1;
      p.mesh.visible = true;
      spawned += 1;
      if (spawned >= count) break;
    }
  }

  public triggerBurstAtTile(tileIndex: number, colorHex = '#FDE047', count = 20): void {
    const wt = WORLD_TILES[Math.max(0, Math.min(35, tileIndex))];
    if (!wt) return;
    this.emitBurst(wt.x, wt.y + 0.35, wt.z, colorHex, Math.ceil(count * 0.65));
    this.emitBurst(wt.x, wt.y + 0.35, wt.z, '#FFFFFF', Math.floor(count * 0.35));
    this.emitShockwave(wt.x, wt.y + 0.25, wt.z, colorHex);
  }

  public triggerTileClash(tileIndex: number, challengerId: string, opponentId: string): void {
    const wt = WORLD_TILES[Math.max(0, Math.min(35, tileIndex))];
    if (!wt) return;
    this.emitShockwave(wt.x, wt.y + 0.28, wt.z, '#FDE047');
    this.emitShockwave(wt.x, wt.y + 0.52, wt.z, '#F97316');
    this.emitShockwave(wt.x, wt.y + 0.78, wt.z, '#FFFFFF');
    this.emitBurst(wt.x, wt.y + 0.65, wt.z, '#FDE047', 18);
    this.emitBurst(wt.x, wt.y + 0.65, wt.z, '#FB7185', 14);
    this.emitBurst(wt.x, wt.y + 0.65, wt.z, '#FFFFFF', 10);
    this.screenShake = 0.72;
    const c = this.pawns.get(challengerId);
    const o = this.pawns.get(opponentId);
    if (c) {
      c.clashTimer = 1.5;
      c.squashScale = 1.35;
    }
    if (o) {
      o.clashTimer = 1.5;
      o.squashScale = 1.35;
    }
  }

  private buildChristmasWonders(): void {
    // 1. Floating warm glowing sky lanterns gently rising over the snowy village
    const lanternColors = ['#FDE68A', '#FDBA74', '#FCA5A5', '#FEF08A'];
    const lanternBodyGeo = new THREE.CylinderGeometry(0.24, 0.16, 0.42, 8);
    const lanternTopGeo = new THREE.SphereGeometry(0.24, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.5);
    const lanternFlameGeo = new THREE.SphereGeometry(0.08, 6, 6);
    const flameMat = new THREE.MeshBasicMaterial({ color: '#FFFFFF' });

    for (let i = 0; i < 18; i++) {
      const g = new THREE.Group();
      const col = lanternColors[i % lanternColors.length];
      const bodyMat = new THREE.MeshBasicMaterial({
        color: col,
        transparent: true,
        opacity: 0.9,
      });
      const body = new THREE.Mesh(lanternBodyGeo, bodyMat);
      g.add(body);
      const top = new THREE.Mesh(lanternTopGeo, bodyMat);
      top.position.y = 0.21;
      g.add(top);
      const flame = new THREE.Mesh(lanternFlameGeo, flameMat);
      flame.position.y = -0.14;
      g.add(flame);

      const angle = (i / 18) * Math.PI * 2 + (i % 3) * 0.25;
      const dist = 16 + (i % 5) * 6.5;
      const bx = Math.cos(angle) * dist;
      const bz = Math.sin(angle) * (dist * 0.72) - 4;
      const by = 5.5 + (i % 4) * 3.8;
      g.position.set(bx, by, bz);
      this.scene.add(g);
      this.skyLanterns.push({
        group: g,
        baseX: bx,
        baseZ: bz,
        baseY: by,
        phase: i * 1.13,
        speed: 0.35 + (i % 4) * 0.08,
        driftR: 1.2 + (i % 3) * 0.6,
      });
    }

    // 2. Animated miniature Christmas Express Train orbiting the outer snowy meadow!
    const railMat = new THREE.MeshStandardMaterial({ color: '#94A3B8', metalness: 0.75, roughness: 0.28 });
    const tieMat = new THREE.MeshStandardMaterial({ color: '#5C3A21', roughness: 0.88 });
    const pillarMat = new THREE.MeshStandardMaterial({ color: '#4A2F1B', roughness: 0.9 });
    const trackSegs = 96;
    const sleeperGeo = new THREE.BoxGeometry(0.18, 0.08, 1.35);
    const sleeperInst = new THREE.InstancedMesh(sleeperGeo, tieMat, trackSegs);
    const pillarGeo = new THREE.CylinderGeometry(0.12, 0.16, 1, 6);
    const pillarPositions: Array<{ x: number; y: number; z: number; h: number }> = [];

    const railOuterPts: THREE.Vector3[] = [];
    const railInnerPts: THREE.Vector3[] = [];
    const rawHeights: number[] = [];
    for (let i = 0; i < trackSegs; i++) {
      const a = (i / trackSegs) * Math.PI * 2;
      const x = Math.cos(a) * this.trainRx;
      const z = Math.sin(a) * this.trainRz;
      rawHeights.push(Math.max(WATER_LEVEL + 1.05, groundHeightAt(x, z) + 0.42));
    }
    // Smooth track height slightly for silky carriage movement
    const smoothHeights: number[] = rawHeights.map((_, i) => {
      let sum = 0;
      for (let k = -2; k <= 2; k++) {
        sum += rawHeights[(i + k + trackSegs) % trackSegs];
      }
      return sum / 5;
    });
    this.trainTrackY = (angle: number) => {
      const norm = ((angle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
      const f = (norm / (Math.PI * 2)) * trackSegs;
      const i0 = Math.floor(f) % trackSegs;
      const i1 = (i0 + 1) % trackSegs;
      const t = f - Math.floor(f);
      return THREE.MathUtils.lerp(smoothHeights[i0], smoothHeights[i1], t);
    };

    for (let i = 0; i < trackSegs; i++) {
      const a = (i / trackSegs) * Math.PI * 2;
      const cx = Math.cos(a) * this.trainRx;
      const cz = Math.sin(a) * this.trainRz;
      const cy = smoothHeights[i];
      const tx = -Math.sin(a) * this.trainRx;
      const tz = Math.cos(a) * this.trainRz;
      const tLen = Math.hypot(tx, tz) || 1;
      const nx = tz / tLen;
      const nz = -tx / tLen;

      railOuterPts.push(new THREE.Vector3(cx + nx * 0.42, cy + 0.06, cz + nz * 0.42));
      railInnerPts.push(new THREE.Vector3(cx - nx * 0.42, cy + 0.06, cz - nz * 0.42));

      _dummy.position.set(cx, cy, cz);
      _dummy.rotation.set(0, -Math.atan2(tz, tx), 0);
      _dummy.scale.setScalar(1);
      _dummy.updateMatrix();
      sleeperInst.setMatrixAt(i, _dummy.matrix);

      const gY = Math.min(WATER_LEVEL - 0.1, groundHeightAt(cx, cz));
      if (i % 4 === 0 && cy - gY > 0.3) {
        pillarPositions.push({ x: cx, y: gY + (cy - gY) * 0.5, z: cz, h: cy - gY });
      }
    }
    sleeperInst.instanceMatrix.needsUpdate = true;
    this.scene.add(sleeperInst);

    const outerCurve = new THREE.CatmullRomCurve3(railOuterPts, true);
    const innerCurve = new THREE.CatmullRomCurve3(railInnerPts, true);
    this.scene.add(new THREE.Mesh(new THREE.TubeGeometry(outerCurve, 128, 0.055, 6, true), railMat));
    this.scene.add(new THREE.Mesh(new THREE.TubeGeometry(innerCurve, 128, 0.055, 6, true), railMat));

    if (pillarPositions.length > 0) {
      const pillarInst = new THREE.InstancedMesh(pillarGeo, pillarMat, pillarPositions.length);
      pillarPositions.forEach((pp, idx) => {
        _dummy.position.set(pp.x, pp.y, pp.z);
        _dummy.rotation.set(0, 0, 0);
        _dummy.scale.set(1, pp.h, 1);
        _dummy.updateMatrix();
        pillarInst.setMatrixAt(idx, _dummy.matrix);
      });
      pillarInst.instanceMatrix.needsUpdate = true;
      this.scene.add(pillarInst);
    }

    // Build Locomotive + 3 festive warmly lit carriages
    const loco = new THREE.Group();
    const redMat = new THREE.MeshStandardMaterial({ color: '#B91C1C', roughness: 0.35, metalness: 0.18 });
    const greenMat = new THREE.MeshStandardMaterial({ color: '#14532D', roughness: 0.38, metalness: 0.15 });
    const goldMat = new THREE.MeshStandardMaterial({ color: '#F59E0B', roughness: 0.28, metalness: 0.65 });
    const darkMat = new THREE.MeshStandardMaterial({ color: '#1F2937', roughness: 0.55, metalness: 0.35 });
    const winMat = new THREE.MeshBasicMaterial({ color: '#FEF08A' });

    const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.26, 2.35), darkMat);
    chassis.position.y = 0.34;
    loco.add(chassis);
    const boiler = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 1.45, 12), redMat);
    boiler.rotation.x = Math.PI / 2;
    boiler.position.set(0, 0.82, 0.35);
    loco.add(boiler);
    const cab = new THREE.Mesh(new THREE.BoxGeometry(1.05, 1.05, 0.95), greenMat);
    cab.position.set(0, 0.95, -0.68);
    loco.add(cab);
    const cabRoof = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.12, 1.15), goldMat);
    cabRoof.position.set(0, 1.52, -0.68);
    loco.add(cabRoof);
    const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.12, 0.52, 8), darkMat);
    stack.position.set(0, 1.38, 0.82);
    loco.add(stack);
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), winMat);
    lamp.position.set(0, 0.92, 1.12);
    loco.add(lamp);
    const cabWinL = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.38, 0.46), winMat);
    cabWinL.position.set(0.53, 1.08, -0.68);
    loco.add(cabWinL);
    const cabWinR = cabWinL.clone();
    cabWinR.position.x = -0.53;
    loco.add(cabWinR);
    // Puffing steam spheres mounted to locomotive
    const steamMat = new THREE.MeshBasicMaterial({ color: '#FFFFFF', transparent: true, opacity: 0.72 });
    const steamGeo = new THREE.SphereGeometry(0.18, 7, 7);
    for (let s = 0; s < 5; s++) {
      const puff = new THREE.Mesh(steamGeo, steamMat.clone());
      loco.add(puff);
      this.expressSteam.push({ mesh: puff, phase: s * 0.6 });
    }
    this.scene.add(loco);
    this.expressCars.push({ group: loco, offset: 0 });

    const carColors = ['#1D4ED8', '#991B1B', '#047857'];
    carColors.forEach((hex, idx) => {
      const car = new THREE.Group();
      const base = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.22, 1.95), darkMat);
      base.position.y = 0.32;
      car.add(base);
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(0.98, 0.88, 1.85),
        new THREE.MeshStandardMaterial({ color: hex, roughness: 0.38, metalness: 0.14 })
      );
      body.position.y = 0.86;
      car.add(body);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.12, 2.02), goldMat);
      roof.position.y = 1.35;
      car.add(roof);
      for (let w = -1; w <= 1; w++) {
        const wl = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.34, 0.36), winMat);
        wl.position.set(0.5, 0.94, w * 0.56);
        car.add(wl);
        const wr = wl.clone();
        wr.position.x = -0.5;
        car.add(wr);
      }
      this.scene.add(car);
      this.expressCars.push({ group: car, offset: -(idx + 1) * 0.095 });
    });

    // 3. Gliding flapping snowy owls / winter birds above the village
    const birdBodyMat = new THREE.MeshStandardMaterial({ color: '#F8FAFC', roughness: 0.55 });
    const birdWingMat = new THREE.MeshStandardMaterial({ color: '#E2E8F0', roughness: 0.6 });
    const wingGeo = new THREE.BoxGeometry(0.68, 0.05, 0.28);
    wingGeo.translate(0.34, 0, 0);
    for (let i = 0; i < 5; i++) {
      const bg = new THREE.Group();
      const bBody = new THREE.Mesh(new THREE.SphereGeometry(0.18, 7, 7), birdBodyMat);
      bBody.scale.set(0.85, 0.75, 1.45);
      bg.add(bBody);
      const wingL = new THREE.Mesh(wingGeo, birdWingMat);
      wingL.position.set(0.08, 0.02, 0);
      bg.add(wingL);
      const wingR = new THREE.Mesh(wingGeo, birdWingMat);
      wingR.position.set(-0.08, 0.02, 0);
      wingR.rotation.y = Math.PI;
      bg.add(wingR);
      this.scene.add(bg);
      this.winterBirds.push({
        group: bg,
        wingL,
        wingR,
        radius: 9 + i * 3.4,
        height: 8.5 + (i % 3) * 2.5,
        speed: 0.28 + (i % 3) * 0.07,
        phase: i * 1.3,
        cx: i % 2 === 0 ? -4 : 6,
        cz: i % 2 === 0 ? -3 : 4,
      });
    }

    // 4. Shimmering ground frost sparkles twinkling over the snowy meadows
    const frostCount = 220;
    const frostPos = new Float32Array(frostCount * 3);
    const frostCols = new Float32Array(frostCount * 3);
    const cWhite = new THREE.Color('#FFFFFF');
    const cIce = new THREE.Color('#BAE6FD');
    const cGold = new THREE.Color('#FEF08A');
    for (let i = 0; i < frostCount; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 4 + Math.random() * 30;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * (r * 0.72);
      frostPos[i * 3] = x;
      frostPos[i * 3 + 1] = groundHeightAt(x, z) + 0.14;
      frostPos[i * 3 + 2] = z;
      const pick = i % 5 === 0 ? cGold : i % 2 === 0 ? cIce : cWhite;
      frostCols[i * 3] = pick.r;
      frostCols[i * 3 + 1] = pick.g;
      frostCols[i * 3 + 2] = pick.b;
    }
    const frostGeo = new THREE.BufferGeometry();
    frostGeo.setAttribute('position', new THREE.BufferAttribute(frostPos, 3));
    frostGeo.setAttribute('color', new THREE.BufferAttribute(frostCols, 3));
    const frostMat = new THREE.PointsMaterial({
      size: 0.42,
      vertexColors: true,
      transparent: true,
      opacity: this.frostBaseOpacity,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.frostPoints = new THREE.Points(frostGeo, frostMat);
    this.scene.add(this.frostPoints);
  }

  private buildHeroDice(): void {
    this.diceStage.position.set(0, -0.35, -8.8);
    this.diceStage.visible = false;
    this.dicePivot.position.set(0, 0, 0);
    this.diceStage.add(this.dicePivot);

    const coreGeo = new RoundedBoxGeometry(1.9, 1.9, 1.9, 5, 0.24);
    this.diceCoreMat = new THREE.MeshPhysicalMaterial({
      color: '#F5EBDA',
      roughness: 0.16,
      metalness: 0.04,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
    });
    this.diceMeshGroup.add(new THREE.Mesh(coreGeo, this.diceCoreMat));

    const faceConfigs: Array<{ val: number; pos: [number, number, number]; rot: [number, number, number] }> = [
      { val: 3, pos: [0, 0, 0.955], rot: [0, 0, 0] },
      { val: 4, pos: [0, 0, -0.955], rot: [0, Math.PI, 0] },
      { val: 2, pos: [0.955, 0, 0], rot: [0, Math.PI / 2, 0] },
      { val: 5, pos: [-0.955, 0, 0], rot: [0, -Math.PI / 2, 0] },
      { val: 1, pos: [0, 0.955, 0], rot: [-Math.PI / 2, 0, 0] },
      { val: 6, pos: [0, -0.955, 0], rot: [Math.PI / 2, 0, 0] },
    ];
    const faceGeo = new THREE.PlaneGeometry(1.56, 1.56);
    faceConfigs.forEach(({ val, pos, rot }) => {
      const classicTex = createDiceFaceTexture(val, this.maxAnisotropy);
      const goldTex = createGoldenDiceFaceTexture(val, this.maxAnisotropy);
      this.diceClassicTex.set(val, classicTex);
      this.diceGoldTex.set(val, goldTex);

      const mat = new THREE.MeshPhysicalMaterial({
        map: classicTex,
        roughness: 0.14,
        metalness: 0.02,
        clearcoat: 0.9,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      });
      this.diceFaceMats.push({ val, mat });
      const plate = new THREE.Mesh(faceGeo, mat);
      plate.position.set(pos[0], pos[1], pos[2]);
      plate.rotation.set(rot[0], rot[1], rot[2]);
      this.diceMeshGroup.add(plate);
    });

    this.diceHitMesh = new THREE.Mesh(
      new THREE.BoxGeometry(2.3, 2.3, 2.3),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
    );
    this.diceMeshGroup.add(this.diceHitMesh);
    this.dicePivot.add(this.diceMeshGroup);

    // Extra radiant VFX aura shown ONLY when rolling Santa's Golden Die (4–6)!
    const goldRingMat = new THREE.MeshStandardMaterial({
      color: '#FEF08A',
      emissive: '#F59E0B',
      emissiveIntensity: 1.85,
      metalness: 0.92,
      roughness: 0.12,
      transparent: true,
      opacity: 0.92,
    });
    this.diceGoldHaloOuter = new THREE.Mesh(new THREE.TorusGeometry(2.05, 0.055, 10, 48), goldRingMat);
    this.diceGoldHaloInner = new THREE.Mesh(new THREE.TorusGeometry(1.75, 0.04, 10, 40), goldRingMat.clone());
    this.diceGoldAura.add(this.diceGoldHaloOuter, this.diceGoldHaloInner);

    const gemGeo = new THREE.OctahedronGeometry(0.14, 0);
    const gemMat = new THREE.MeshBasicMaterial({ color: '#FEF08A' });
    const gemRubyMat = new THREE.MeshBasicMaterial({ color: '#FDE047' });
    for (let i = 0; i < 10; i++) {
      const m = new THREE.Mesh(gemGeo, i % 2 === 0 ? gemMat : gemRubyMat);
      this.diceGoldAura.add(m);
      this.diceGoldOrbs.push({
        mesh: m,
        angle: (i / 10) * Math.PI * 2,
        radius: 1.95 + (i % 2) * 0.35,
        yOff: ((i % 3) - 1) * 0.55,
      });
    }
    this.diceGoldLight = new THREE.PointLight('#FDE047', 6.5, 14, 1.4);
    this.diceGoldLight.position.set(0, 0.6, 1.8);
    this.diceGoldAura.add(this.diceGoldLight);
    this.diceGoldAura.visible = false;
    this.dicePivot.add(this.diceGoldAura);

    const ringGeo = new THREE.TorusGeometry(1.55, 0.065, 12, 48);
    ringGeo.rotateX(Math.PI / 2);
    this.diceRing = new THREE.Mesh(
      ringGeo,
      new THREE.MeshStandardMaterial({
        color: '#FEF08A',
        emissive: '#F59E0B',
        emissiveIntensity: 0.95,
        roughness: 0.18,
        metalness: 0.78,
        transparent: true,
        opacity: 0.9,
      })
    );
    this.diceRing.position.set(0, -1.45, 0);
    this.diceStage.add(this.diceRing);

    this.diceShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(3.2, 3.2),
      new THREE.MeshBasicMaterial({
        map: this.sharedContactShadowTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.55,
      })
    );
    this.diceShadow.rotation.x = -Math.PI / 2;
    this.diceShadow.position.set(0, -1.48, 0);
    this.diceStage.add(this.diceShadow);

    this.diceImpactRing = new THREE.Mesh(
      new THREE.RingGeometry(0.95, 1.25, 36),
      new THREE.MeshBasicMaterial({
        color: '#FEF08A',
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.diceImpactRing.position.set(0, 0.1, -0.25);
    this.diceStage.add(this.diceImpactRing);

    const sparkGeo = new THREE.OctahedronGeometry(0.11, 0);
    const sparkPal = ['#FFFFFF', '#FEF08A', '#7DD3FC', '#FDE047', '#BAE6FD', '#F59E0B'];
    for (let i = 0; i < 24; i++) {
      const m = new THREE.Mesh(
        sparkGeo,
        new THREE.MeshBasicMaterial({
          color: sparkPal[i % sparkPal.length],
          transparent: true,
          opacity: 0,
        })
      );
      m.visible = false;
      this.diceStage.add(m);
      this.diceSparks.push({ mesh: m, vel: new THREE.Vector3(), age: 99, life: 0.65 });
    }
  }

  public setPaused(p: boolean): void {
    if (this.paused === p || this.disposed) return;
    this.paused = p;
    if (p) {
      cancelAnimationFrame(this.frameId);
      window.clearTimeout(this.frameId);
    } else {
      this.lastTime = performance.now();
      this.scheduleNextFrame();
    }
  }

  private fireDiceImpactFX(): void {
    const isGold = this.diceStyle === 'gold';
    this.diceImpactTimer = 0;
    (this.diceImpactRing.material as THREE.MeshBasicMaterial).color.set(isGold ? '#FACC15' : '#7DD3FC');
    (this.diceImpactRing.material as THREE.MeshBasicMaterial).opacity = 0.95;
    this.diceImpactRing.scale.setScalar(0.85);
    const sparkPal = isGold ? ['#FEF08A', '#F59E0B', '#FFFFFF'] : ['#FFFFFF', '#7DD3FC', '#FEF08A', '#BAE6FD'];
    this.diceSparks.forEach((sp, i) => {
      const ang = (i / this.diceSparks.length) * Math.PI * 2 + (Math.random() - 0.5) * 0.25;
      const spd = (isGold ? 5.2 : 4.2) + Math.random() * 2.5;
      sp.mesh.position.set(0, 0.1, 0.15);
      sp.vel.set(Math.cos(ang) * spd, Math.sin(ang) * spd + 0.8, (Math.random() - 0.3) * 1.5);
      sp.age = 0;
      sp.life = 0.48 + Math.random() * 0.34;
      sp.mesh.visible = true;
      (sp.mesh.material as THREE.MeshBasicMaterial).color.set(sparkPal[i % sparkPal.length]);
      (sp.mesh.material as THREE.MeshBasicMaterial).opacity = 1;
    });
  }

  public syncPlayers(players: Player[], positions: Record<string, number>, activeId: string): void {
    this.activePlayerId = activeId;
    this.targetPositions = positions;

    const validIds = new Set(players.map((p) => p.id));
    for (const [id, actor] of this.pawns.entries()) {
      if (!validIds.has(id)) {
        this.pawnGroup.remove(actor.group);
        this.pawns.delete(id);
      }
    }

    const grouped = new Map<number, Player[]>();
    players.forEach((p) => {
      const idx = Math.max(0, Math.min(35, positions[p.id] ?? p.position));
      const arr = grouped.get(idx) ?? [];
      arr.push(p);
      grouped.set(idx, arr);
    });

    players.forEach((p) => {
      const idx = Math.max(0, Math.min(35, positions[p.id] ?? p.position));
      const wt = WORLD_TILES[idx];
      const sameTile = grouped.get(idx) ?? [p];
      const slot = sameTile.findIndex((s) => s.id === p.id);
      const { dx, dy } = getPawnOffsetOnTile(slot, sameTile.length);
      const wx = wt.x + dx * 0.03;
      const wz = wt.z + (dy + 5) * 0.03;
      const wy = wt.y + (wt.tile.type === 'goal' ? 0.38 : 0.3);

      const initials = getInitials(p.name);
      let actor = this.pawns.get(p.id);
      if (!actor) {
        const g = new THREE.Group();
        const bodyMat = new THREE.MeshStandardMaterial({
          color: p.colorTheme.hex,
          roughness: 0.34,
          metalness: 0.08,
        });
        const bodyMesh = new THREE.Mesh(this.pawnLatheGeo, bodyMat);
        bodyMesh.castShadow = true;
        bodyMesh.receiveShadow = true;
        g.add(bodyMesh);

        const collar = new THREE.Mesh(
          this.pawnCollarGeo,
          new THREE.MeshStandardMaterial({
            color: '#F5D07E',
            metalness: 0.88,
            roughness: 0.22,
          })
        );
        collar.rotation.x = Math.PI / 2;
        collar.position.y = 0.88;
        g.add(collar);

        const head = new THREE.Mesh(this.pawnHeadGeo, bodyMat);
        head.position.y = 1.18;
        head.castShadow = true;
        g.add(head);

        const badgeTex = createPawnBadgeTexture(initials, p.colorTheme.hex, p.colorTheme.darkHex, this.maxAnisotropy);
        const badgeMat = new THREE.MeshStandardMaterial({
          map: badgeTex,
          roughness: 0.28,
          side: THREE.DoubleSide,
        });
        const badgeMesh = new THREE.Mesh(this.pawnBadgeGeo, badgeMat);
        badgeMesh.position.set(0, 1.68, 0);
        g.add(badgeMesh);

        const haloMesh = new THREE.Mesh(
          this.pawnHaloGeo,
          new THREE.MeshBasicMaterial({
            color: '#FEF08A',
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.88,
          })
        );
        haloMesh.rotation.x = -Math.PI / 2;
        haloMesh.position.y = 0.04;
        g.add(haloMesh);

        const contactShadow = new THREE.Mesh(
          new THREE.PlaneGeometry(1.25, 1.25),
          new THREE.MeshBasicMaterial({
            map: this.sharedContactShadowTex,
            transparent: true,
            depthWrite: false,
            opacity: 0.52,
          })
        );
        contactShadow.rotation.x = -Math.PI / 2;
        contactShadow.position.y = 0.02;
        g.add(contactShadow);

        g.position.set(wx, wy, wz);
        this.pawnGroup.add(g);

        actor = {
          playerId: p.id,
          group: g,
          bodyMesh,
          badgeMesh,
          badgeMat,
          haloMesh,
          contactShadow,
          currentX: wx,
          currentY: wy,
          currentZ: wz,
          hopProgress: 1,
          hopFrom: new THREE.Vector3(wx, wy, wz),
          hopTo: new THREE.Vector3(wx, wy, wz),
          hopDuration: 0.34,
          squashVel: 0,
          squashScale: 1,
          clashTimer: 0,
          lastInitials: initials,
          lastHex: p.colorTheme.hex,
        };
        this.pawns.set(p.id, actor);
      } else {
        if (actor.lastHex !== p.colorTheme.hex || actor.lastInitials !== initials) {
          (actor.bodyMesh.material as THREE.MeshStandardMaterial).color.set(p.colorTheme.hex);
          const nextTex = createPawnBadgeTexture(initials, p.colorTheme.hex, p.colorTheme.darkHex, this.maxAnisotropy);
          actor.badgeMat.map?.dispose();
          actor.badgeMat.map = nextTex;
          actor.badgeMat.needsUpdate = true;
          actor.lastHex = p.colorTheme.hex;
          actor.lastInitials = initials;
        }

        const dist = Math.hypot(wx - actor.hopTo.x, wz - actor.hopTo.z);
        if (dist > 0.06) {
          actor.hopFrom.set(actor.currentX, actor.currentY, actor.currentZ);
          actor.hopTo.set(wx, wy, wz);
          actor.hopProgress = 0;
          actor.hopDuration = dist > 4 ? 0.55 : 0.28;
        }
      }
      actor.haloMesh.visible =
        p.id === activeId && this.cameraMode !== 'lobby' && this.cameraMode !== 'title';
    });
  }

  public setHighlightTile(index: number | null): void {
    this.highlightTileIndex = index;
    if (index === null) {
      this.highlightTileRing.visible = false;
    } else {
      const wt = WORLD_TILES[Math.max(0, Math.min(35, index))];
      this.highlightTileRing.position.set(wt.x, wt.y + 0.34, wt.z);
      this.highlightTileRing.visible = true;
    }
  }

  public setCameraMode(mode: CameraMode, focusPlayerId = ''): void {
    this.cameraMode = mode;
    this.focusPlayerId = focusPlayerId;
    if (mode !== 'overview') this.cameraOverrideTimer = 0;
  }

  public resetCamera(): void {
    this.cameraOverrideTimer = 0;
    this.setCameraMode('overview');
  }

  public setDiceStyle(style: DiceStyle): void {
    if (this.diceStyle === style) return;
    this.diceStyle = style;
    const isGold = style === 'gold';

    if (this.diceCoreMat) {
      this.diceCoreMat.color.set(isGold ? '#F59E0B' : '#F5EBDA');
      this.diceCoreMat.metalness = isGold ? 0.92 : 0.04;
      this.diceCoreMat.roughness = isGold ? 0.14 : 0.16;
      this.diceCoreMat.emissive.set(isGold ? '#B45309' : '#000000');
      this.diceCoreMat.emissiveIntensity = isGold ? 0.35 : 0;
      this.diceCoreMat.needsUpdate = true;
    }

    this.diceFaceMats.forEach(({ val, mat }) => {
      const nextMap = isGold ? this.diceGoldTex.get(val) : this.diceClassicTex.get(val);
      if (nextMap) mat.map = nextMap;
      mat.metalness = isGold ? 0.78 : 0.02;
      mat.roughness = isGold ? 0.16 : 0.14;
      mat.emissive.set(isGold ? '#92400E' : '#000000');
      mat.emissiveIntensity = isGold ? 0.25 : 0;
      mat.needsUpdate = true;
    });

    if (this.diceGoldAura) {
      this.diceGoldAura.visible = isGold;
    }
    if (this.diceRing) {
      const rm = this.diceRing.material as THREE.MeshStandardMaterial;
      rm.emissiveIntensity = isGold ? 2.2 : 0.95;
      rm.color.set(isGold ? '#FFFBEB' : '#FEF08A');
    }
  }

  public triggerSantaFlyover(onComplete?: () => void): void {
    this.santaFlyoverActive = true;
    this.santaFlyoverTime = 0;
    this.santaLastDropTime = 0;
    this.santaFlyoverCb = onComplete;
  }

  public setDiceMode(mode: DiceVisualMode): void {
    this.diceMode = mode;
    if (mode === 'hidden') {
      this.diceResultCallback = undefined;
    } else if (mode === 'ready') {
      this.diceStage.visible = true;
      this.dicePivot.position.set(0, 0.1, 0);
      this.diceRing.visible = true;
      this.diceShadow.visible = true;
    }
  }

  public rollDiceTo(resultValue: number, onSettled?: () => void): void {
    this.diceMode = 'rolling';
    this.diceTargetValue = Math.max(1, Math.min(6, resultValue));
    this.diceRollTime = 0;
    const rnd = () => {
      if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
        const a = new Uint32Array(1);
        crypto.getRandomValues(a);
        return a[0] / 4294967296;
      }
      return Math.random();
    };
    this.diceRollDuration =
      this.diceStyle === 'gold' ? 1.65 + rnd() * 0.85 : 1.35 + rnd() * 0.8;
    this.diceBounceFlags = [false, false, false];
    this.diceFinalQuat.copy(FACE_TO_CAMERA_QUAT[this.diceTargetValue] ?? FACE_TO_CAMERA_QUAT[6]);
    const sx = rnd() < 0.5 ? -1 : 1;
    const sy = rnd() < 0.5 ? -1 : 1;
    const sz = rnd() < 0.5 ? -1 : 1;
    this.diceSpinAxis
      .set(sx * (0.55 + rnd() * 0.9), sy * (0.45 + rnd() * 0.95), sz * (0.3 + rnd() * 0.75))
      .normalize();
    this.diceSpinVel =
      this.diceStyle === 'gold' ? 18 + rnd() * 10 : 14 + rnd() * 10;
    this.diceResultCallback = onSettled;
    this.diceCallbackFired = false;
    this.diceStage.visible = true;
    this.diceRing.visible = true;
    this.diceShadow.visible = true;
  }

  private handlePointerDown = (e: PointerEvent): void => {
    if (this.diceMode !== 'ready' || !this.diceOnClick) return;
    const rect = this.renderer.domElement.getBoundingClientRect();
    _pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    _pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    _raycaster.setFromCamera(_pointer, this.camera);
    if (_raycaster.intersectObject(this.diceHitMesh, false).length > 0) {
      this.diceOnClick();
    }
  };

  private handleResize = (): void => {
    if (this.disposed) return;
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private updateCamera(dt: number): void {
    if (this.cameraOverrideTimer > 0) {
      this.cameraOverrideTimer -= dt;
      if (this.userDragging) return;
    }

    if (this.cameraMode === 'title') {
      // Smooth slow 360-degree panoramic orbit around the entire winter map (~57s per full loop)
      const angle = Math.PI * 0.5 + this.elapsed * 0.11;
      const radius = 38.5;
      const height = 23.5 + Math.sin(this.elapsed * 0.24) * 2.2;
      this.desiredCamPos.set(Math.cos(angle) * radius, height, Math.sin(angle) * radius);
      this.desiredTarget.set(0, 1.0, 0);
    } else if (this.cameraMode === 'lobby') {
      const sway = Math.sin(this.elapsed * 0.2) * 5.2;
      this.desiredCamPos.set(sway, 23.5, 33.5);
      this.desiredTarget.set(0, 0.85, 0.2);
    } else if (this.cameraMode === 'victory') {
      const ang = this.elapsed * 0.3;
      const g = WORLD_TILES[35];
      this.desiredCamPos.set(g.x + Math.cos(ang) * 14, g.y + 10.2, g.z + Math.sin(ang) * 14);
      this.desiredTarget.set(g.x, g.y + 1.2, g.z);
    } else if (this.cameraMode === 'turn_focus' || this.cameraMode === 'follow_pawn') {
      const actor = this.pawns.get(this.focusPlayerId || this.activePlayerId);
      if (actor) {
        const zoomOut = this.cameraMode === 'turn_focus' ? 1.0 : 0.9;
        this.desiredCamPos.set(
          THREE.MathUtils.clamp(actor.currentX * 0.72, -16, 16),
          16.5 * zoomOut + 1.8,
          actor.currentZ * 0.58 + 19.5 * zoomOut
        );
        this.desiredTarget.set(actor.currentX * 0.76, actor.currentY + 0.6, actor.currentZ * 0.7);
      }
    } else if (this.cameraMode === 'roll') {
      const actor = this.pawns.get(this.activePlayerId);
      const ax = actor ? actor.currentX * 0.3 : 0;
      const az = actor ? actor.currentZ * 0.26 : 0;
      this.desiredCamPos.set(ax, 22.0, 31.0 + az * 0.3);
      this.desiredTarget.set(ax * 0.5, 0.85, az * 0.4);
    } else {
      this.desiredCamPos.set(0, 25.0, 34.5);
      this.desiredTarget.set(0, 0.8, 0.2);
    }

    if (this.cameraOverrideTimer <= 0) {
      const dampLambda =
        this.cameraMode === 'turn_focus' ? 3.2 : this.cameraMode === 'title' ? 1.8 : 2.5;
      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, this.desiredCamPos.x, dampLambda, dt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, this.desiredCamPos.y, dampLambda, dt);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, this.desiredCamPos.z, dampLambda, dt);
      this.controls.target.x = THREE.MathUtils.damp(this.controls.target.x, this.desiredTarget.x, dampLambda, dt);
      this.controls.target.y = THREE.MathUtils.damp(this.controls.target.y, this.desiredTarget.y, dampLambda, dt);
      this.controls.target.z = THREE.MathUtils.damp(this.controls.target.z, this.desiredTarget.z, dampLambda, dt);
    }
    this.controls.update();
    if (this.screenShake > 0.005) {
      this.camera.position.x += (Math.random() - 0.5) * this.screenShake * 0.9;
      this.camera.position.y += (Math.random() - 0.5) * this.screenShake * 0.7;
      this.screenShake = Math.max(0, this.screenShake - dt * 1.45);
    }
  }

  private updateDice(dt: number): void {
    const targetScale = this.diceMode === 'hidden' ? 0 : this.diceMode === 'ready' ? 1.05 : 1.0;
    this.diceScale = THREE.MathUtils.damp(this.diceScale, targetScale, 10, dt);

    if (this.diceScale < 0.01 && this.diceMode === 'hidden') {
      this.diceStage.visible = false;
      return;
    }

    this.diceStage.visible = true;
    const isGold = this.diceStyle === 'gold';

    // Update impact shockwave ring & frost/gold sparkle burst!
    if (this.diceImpactTimer < 0.58) {
      this.diceImpactTimer += dt;
      const u = Math.min(1, this.diceImpactTimer / 0.58);
      this.diceImpactRing.scale.setScalar(0.85 + u * (isGold ? 2.75 : 2.25));
      (this.diceImpactRing.material as THREE.MeshBasicMaterial).opacity = (1 - u) * (1 - u) * 0.92;
    } else {
      (this.diceImpactRing.material as THREE.MeshBasicMaterial).opacity = 0;
    }
    for (let i = 0; i < this.diceSparks.length; i++) {
      const sp = this.diceSparks[i];
      if (sp.age >= sp.life) {
        sp.mesh.visible = false;
        continue;
      }
      sp.age += dt;
      sp.vel.y -= 5.8 * dt;
      sp.mesh.position.addScaledVector(sp.vel, dt);
      sp.mesh.rotation.x += dt * 8;
      sp.mesh.rotation.y += dt * 10;
      const fade = Math.max(0, 1 - sp.age / sp.life);
      sp.mesh.scale.setScalar(fade * (isGold ? 1.28 : 1.0));
      (sp.mesh.material as THREE.MeshBasicMaterial).opacity = fade;
    }

    // Spring squash & stretch recovery
    const sqForce = (1.0 - this.diceSquash) * 175;
    this.diceSquashVel = (this.diceSquashVel + sqForce * dt) * Math.pow(0.05, dt);
    this.diceSquash = THREE.MathUtils.clamp(this.diceSquash + this.diceSquashVel * dt, 0.72, 1.3);
    const invXZ = 1 / Math.sqrt(Math.max(0.6, this.diceSquash));

    if (this.diceMode !== 'rolling') {
      const baseSc = this.diceScale * (isGold ? 1.12 : 1.0);
      this.dicePivot.scale.set(baseSc * invXZ, baseSc * this.diceSquash, baseSc * invXZ);
    }

    if (isGold && this.diceGoldAura.visible) {
      const spinMult = this.diceMode === 'rolling' ? 4.2 : 1.3;
      this.diceGoldHaloOuter.rotation.x = Math.PI * 0.32 + this.elapsed * 1.4 * spinMult;
      this.diceGoldHaloOuter.rotation.y = this.elapsed * 1.1 * spinMult;
      this.diceGoldHaloInner.rotation.x = -Math.PI * 0.25 + this.elapsed * 1.9 * spinMult;
      this.diceGoldHaloInner.rotation.z = this.elapsed * 1.6 * spinMult;
      this.diceGoldLight.intensity = 6.2 + Math.sin(this.elapsed * 8.5) * 2.2;
      this.diceGoldOrbs.forEach((orb, idx) => {
        const a = orb.angle + this.elapsed * (1.8 * spinMult);
        const rad = orb.radius + Math.sin(this.elapsed * 4.5 + idx) * 0.16;
        orb.mesh.position.set(
          Math.cos(a) * rad,
          orb.yOff + Math.sin(this.elapsed * 3.8 + idx * 1.3) * 0.35,
          Math.sin(a) * rad
        );
        orb.mesh.rotation.y = this.elapsed * 4 + idx;
        orb.mesh.scale.setScalar(0.85 + Math.sin(this.elapsed * 7 + idx) * 0.28);
      });
    }

    if (this.diceMode === 'ready') {
      const bob = Math.sin(this.elapsed * 2.6) * 0.22;
      this.dicePivot.position.set(0, 0.28 + bob, 0);
      this.diceMeshGroup.rotation.y += dt * (isGold ? 1.35 : 0.9);
      this.diceMeshGroup.rotation.x = Math.sin(this.elapsed * 1.4) * 0.25 + 0.35;
      this.diceMeshGroup.rotation.z = Math.cos(this.elapsed * 1.1) * 0.14;
      this.diceRing.scale.setScalar((isGold ? 1.2 : 1.0) + Math.sin(this.elapsed * 3.1) * 0.08);
      (this.diceRing.material as THREE.MeshStandardMaterial).opacity = 0.72 + Math.sin(this.elapsed * 3.1) * 0.22;
      (this.diceShadow.material as THREE.MeshBasicMaterial).opacity = 0.42 - bob * 0.35;
    } else if (this.diceMode === 'rolling') {
      this.diceRollTime += dt;
      const t = Math.min(1, this.diceRollTime / this.diceRollDuration);

      let y = 0;
      let zoomPop = 1.0;
      if (t < 0.42) {
        const u = t / 0.42;
        y = Math.sin(u * Math.PI) * (isGold ? 3.1 : 2.7);
        zoomPop = 1.0 + Math.sin(u * Math.PI) * 0.34;
      } else if (t < 0.68) {
        if (!this.diceBounceFlags[0]) {
          this.diceBounceFlags[0] = true;
          this.diceSquash = 0.78;
          soundEngine.playDiceRollTick();
        }
        const u = (t - 0.42) / 0.26;
        y = Math.sin(u * Math.PI) * 1.22;
        zoomPop = 1.0 + Math.sin(u * Math.PI) * 0.16;
      } else if (t < 0.86) {
        if (!this.diceBounceFlags[1]) {
          this.diceBounceFlags[1] = true;
          this.diceSquash = 0.85;
          soundEngine.playDiceRollTick();
        }
        const u = (t - 0.68) / 0.18;
        y = Math.sin(u * Math.PI) * 0.46;
        zoomPop = 1.0 + (1 - u) * 0.08;
      } else {
        if (!this.diceBounceFlags[2]) {
          this.diceBounceFlags[2] = true;
          this.diceSquash = 0.76;
          this.fireDiceImpactFX();
          if (isGold) {
            soundEngine.playGoldenDiceLand();
          } else {
            soundEngine.playDiceLand();
          }
        }
        const u = (t - 0.86) / 0.14;
        zoomPop = 1.0 + Math.sin(u * Math.PI) * 0.22;
        y = 0;
      }

      const baseSc = this.diceScale * (isGold ? 1.14 : 1.0) * zoomPop;
      this.dicePivot.scale.set(baseSc * invXZ, baseSc * this.diceSquash, baseSc * invXZ);
      const swayX = Math.sin(t * Math.PI * 2.5) * (1 - t) * (isGold ? 1.15 : 0.92);
      this.dicePivot.position.set(swayX, y, Math.sin(t * Math.PI) * (isGold ? 0.95 : 0.72));

      if (t < 0.68) {
        _q.setFromAxisAngle(this.diceSpinAxis, this.diceSpinVel * dt * (1 - t * 0.35));
        this.diceMeshGroup.quaternion.premultiply(_q);
        if (Math.random() < dt * 9.0) soundEngine.playDiceRollTick();
      } else {
        const settleU = THREE.MathUtils.smoothstep((t - 0.68) / 0.32, 0, 1);
        this.diceMeshGroup.quaternion.slerp(this.diceFinalQuat, Math.min(1, settleU * 0.5 + dt * 13));
      }

      const shScale = Math.max(0.45, 1.0 - y * 0.22);
      this.diceShadow.scale.setScalar(shScale);
      (this.diceShadow.material as THREE.MeshBasicMaterial).opacity = 0.55 * shScale;
      this.diceRing.scale.setScalar((isGold ? 1.25 : 1.0) + (1 - t) * 0.35);

      if (t >= 1) {
        this.diceMeshGroup.quaternion.copy(this.diceFinalQuat);
        this.dicePivot.position.set(0, 0.06, 0);
        this.diceMode = 'result';
        if (!this.diceCallbackFired) {
          this.diceCallbackFired = true;
          this.diceResultCallback?.();
        }
      }
    } else if (this.diceMode === 'result') {
      const gentleBob = Math.sin(this.elapsed * 3.8) * 0.08;
      this.dicePivot.position.set(0, 0.14 + gentleBob, 0.28);
      const rSc = this.diceScale * (isGold ? 1.18 : 1.06) * (1 + Math.sin(this.elapsed * 4.2) * 0.025);
      this.dicePivot.scale.set(rSc * invXZ, rSc * this.diceSquash, rSc * invXZ);
      _euler.set(Math.sin(this.elapsed * 2.2) * 0.04, Math.cos(this.elapsed * 1.8) * 0.06, 0);
      _qTarget.setFromEuler(_euler).premultiply(this.diceFinalQuat);
      this.diceMeshGroup.quaternion.slerp(_qTarget, 0.2);
      this.diceRing.scale.setScalar((isGold ? 1.32 : 1.18) + Math.sin(this.elapsed * 5) * 0.1);
    }
  }

  private tick = (now: number): void => {
    if (this.disposed || this.paused) return;
    const dt = Math.min((now - this.lastTime) / 1000, 0.05);
    this.lastTime = now;
    this.elapsed += dt;

    // Animated frosty brook ripples
    if (this.waterTex) {
      this.waterTex.offset.y -= dt * 0.2;
      this.waterTex.offset.x = Math.sin(this.elapsed * 0.45) * 0.035;
    }

    // Gentle twinkle on warm Christmas fairy lights
    if (this.fairyLightsMat) {
      this.fairyLightsMat.emissiveIntensity = 1.45 + Math.sin(this.elapsed * 3.6) * 0.42;
    }

    // Rotating & softly twinkling golden star atop Grand Christmas Tree
    if (this.grandTreeStar) {
      this.grandTreeStar.rotation.y = this.elapsed * 1.1;
      const starMat = this.grandTreeStar.material as THREE.MeshStandardMaterial;
      starMat.emissiveIntensity = 1.4 + Math.sin(this.elapsed * 3.1) * 0.55;
    }

    // Gentle winter breeze swaying decorated Christmas trees
    this.swayTrees.forEach((tr) => {
      tr.obj.rotation.z = Math.sin(this.elapsed * 1.15 + tr.phase) * tr.amp;
      tr.obj.rotation.x = Math.cos(this.elapsed * 0.85 + tr.phase) * tr.amp * 0.6;
    });

    // Cheerful waving snowmen rocking side-to-side
    this.animatedSnowmen.forEach((sm) => {
      sm.obj.rotation.z = Math.sin(this.elapsed * 1.9 + sm.phase) * 0.045;
      sm.obj.rotation.y = sm.baseRot + Math.sin(this.elapsed * 0.9 + sm.phase) * 0.14;
      sm.armL.rotation.z = 1.05 + Math.sin(this.elapsed * 3.2 + sm.phase) * 0.24;
      sm.armR.rotation.z = -1.05 - Math.cos(this.elapsed * 3.0 + sm.phase) * 0.24;
    });

    // Flying Santa's Sleigh: majestic distant orbit OR dramatic low flyover every 5th roll!
    if (this.santaFlyoverActive) {
      this.santaFlyoverTime += dt;
      const u = Math.min(1, this.santaFlyoverTime / this.santaFlyoverDuration);
      const flyPos = (p: number) => ({
        x: THREE.MathUtils.lerp(-38, 38, p),
        y: 8.4 + Math.sin(p * Math.PI) * 1.8 - Math.cos(p * Math.PI * 2) * 0.7,
        z: -4.0 + Math.sin(p * Math.PI) * 12.5,
      });
      const fp = flyPos(u);
      const fpNext = flyPos(Math.min(1.02, u + 0.025));
      this.sleighGroup.position.set(fp.x, fp.y, fp.z);
      this.sleighGroup.lookAt(fpNext.x, fpNext.y, fpNext.z);
      this.sleighGroup.scale.setScalar(1.48);

      // Shower gleaming golden magic stardust over the snowy landscape!
      if (this.santaFlyoverTime - this.santaLastDropTime >= 0.16) {
        this.santaLastDropTime = this.santaFlyoverTime;
        this.emitBurst(fp.x, fp.y - 0.5, fp.z, '#FDE047', 6);
      }

      this.sleighDeerLegs.forEach((d) => {
        const gallop = Math.sin(this.elapsed * 18 + d.phase);
        d.legs[0].rotation.x = gallop * 0.68;
        d.legs[1].rotation.x = -gallop * 0.58;
        d.legs[2].rotation.x = -gallop * 0.68;
        d.legs[3].rotation.x = gallop * 0.58;
      });
      this.sleighTrail.forEach((tr, i) => {
        const tp = flyPos(Math.max(0, u - (i + 1) * 0.018));
        tr.mesh.position.set(
          tp.x + Math.sin(this.elapsed * 6 + i) * 0.35,
          tp.y + Math.cos(this.elapsed * 5 + i) * 0.3,
          tp.z
        );
        tr.mesh.scale.setScalar(Math.max(0.2, (1 - i / this.sleighTrail.length) * 1.45));
        tr.mesh.rotation.y = this.elapsed * 4 + i;
      });

      if (u >= 1) {
        this.santaFlyoverActive = false;
        this.sleighGroup.scale.setScalar(0.92);
        const cb = this.santaFlyoverCb;
        this.santaFlyoverCb = undefined;
        cb?.();
      }
    } else {
      const slT = this.elapsed * 0.22;
      const sleighPos = (t: number) => ({
        x: Math.sin(t) * 34,
        y: 12.2 + Math.sin(t * 2) * 2.1,
        z: -16 + Math.cos(t) * 14,
      });
      const sp = sleighPos(slT);
      const spNext = sleighPos(slT + 0.04);
      this.sleighGroup.position.set(sp.x, sp.y, sp.z);
      this.sleighGroup.lookAt(spNext.x, spNext.y, spNext.z);
      this.sleighGroup.scale.setScalar(0.92);
      this.sleighDeerLegs.forEach((d) => {
        const gallop = Math.sin(this.elapsed * 11 + d.phase);
        d.legs[0].rotation.x = gallop * 0.55;
        d.legs[1].rotation.x = -gallop * 0.45;
        d.legs[2].rotation.x = -gallop * 0.55;
        d.legs[3].rotation.x = gallop * 0.45;
      });
      this.sleighTrail.forEach((tr, i) => {
        const tp = sleighPos(slT - tr.lag);
        tr.mesh.position.set(
          tp.x + Math.sin(this.elapsed * 3 + i) * 0.25,
          tp.y + Math.cos(this.elapsed * 2.6 + i) * 0.22,
          tp.z
        );
        const pulse = Math.max(0.15, (1 - i / this.sleighTrail.length) * (0.85 + Math.sin(this.elapsed * 6 + i) * 0.2));
        tr.mesh.scale.setScalar(pulse);
        tr.mesh.rotation.y = this.elapsed * 2.5 + i;
      });
    }

    // Spinning frosty brook waterwheel + sparkling falling spray droplets
    if (this.waterwheelGroup) {
      this.waterwheelGroup.rotation.x -= dt * 1.45;
      this.wheelSpray.forEach((sp) => {
        const cyc = (this.elapsed * sp.speed + sp.phase) % 1.0;
        sp.mesh.position.set(
          1.42,
          0.95 - cyc * 1.05 + Math.sin(cyc * Math.PI) * 0.22,
          1.05 + cyc * 0.65 + sp.spreadZ * 0.4
        );
        sp.mesh.scale.setScalar(Math.max(0.15, Math.sin(cyc * Math.PI) * 1.15));
      });
    }

    // Ice skater gliding smoothly in a joyful figure-8 across the frozen pond
    if (this.skaterGroup) {
      const skT = this.elapsed * 0.85;
      const sx = -14.2 + Math.sin(skT) * 2.85;
      const sz = 12.6 + Math.sin(skT * 2) * 1.15;
      const nx = -14.2 + Math.sin(skT + 0.05) * 2.85;
      const nz = 12.6 + Math.sin((skT + 0.05) * 2) * 1.15;
      this.skaterGroup.position.set(sx, groundHeightAt(-14.2, 12.6) + 0.06, sz);
      this.skaterGroup.lookAt(nx, this.skaterGroup.position.y, nz);
      this.skaterGroup.rotation.z = Math.cos(skT * 2) * 0.16;
    }

    // Grazing & gently nodding meadow reindeer
    this.deerActors.forEach((d) => {
      const cycle = Math.sin(this.elapsed * 0.75 + d.phase);
      d.head.rotation.x = 0.28 + Math.max(0, cycle) * 0.58;
      d.head.rotation.y = Math.sin(this.elapsed * 0.5 + d.phase) * 0.28;
      d.tail.rotation.z = Math.sin(this.elapsed * 5.2 + d.phase) * 0.25;
    });

    // Rising chalet chimney smoke wisps
    this.chimneySmoke.forEach((s) => {
      const cyc = (this.elapsed * 0.55 + s.phase) % 3.2;
      s.mesh.position.set(
        0.55 + Math.sin(this.elapsed * 1.4 + s.phase) * 0.18 + cyc * 0.16,
        2.55 + cyc * 0.65,
        -0.3 + Math.cos(this.elapsed + s.phase) * 0.1
      );
      s.mesh.scale.setScalar(0.8 + cyc * 0.52);
    });

    // Gentle aurora borealis wave shimmer
    this.auroraMeshes.forEach((au) => {
      const pos = au.mesh.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        const bx = au.baseX[i];
        pos.setZ(i, Math.sin(bx * 0.045 + this.elapsed * 0.6 + au.phase) * 7.5);
      }
      pos.needsUpdate = true;
      (au.mesh.material as THREE.MeshBasicMaterial).opacity =
        0.22 + Math.sin(this.elapsed * 0.8 + au.phase) * 0.08;
    });

    // Floating warm sky lanterns gently swaying over the village
    this.skyLanterns.forEach((ln) => {
      const bob = Math.sin(this.elapsed * ln.speed + ln.phase);
      ln.group.position.set(
        ln.baseX + Math.cos(this.elapsed * ln.speed * 0.7 + ln.phase) * ln.driftR,
        ln.baseY + bob * 1.4,
        ln.baseZ + Math.sin(this.elapsed * ln.speed * 0.6 + ln.phase) * ln.driftR
      );
      ln.group.rotation.z = Math.sin(this.elapsed * 1.1 + ln.phase) * 0.08;
    });

    // Animated miniature Christmas Express Train looping smoothly around the snowy meadow
    if (this.expressCars.length > 0) {
      const baseAngle = this.elapsed * 0.14;
      this.expressCars.forEach((car) => {
        const ang = baseAngle + car.offset;
        const nx = Math.cos(ang) * this.trainRx;
        const nz = Math.sin(ang) * this.trainRz;
        const ny = this.trainTrackY(ang);
        const ax = Math.cos(ang + 0.03) * this.trainRx;
        const az = Math.sin(ang + 0.03) * this.trainRz;
        const ay = this.trainTrackY(ang + 0.03);
        car.group.position.set(nx, ny, nz);
        car.group.lookAt(ax, ay, az);
      });
      this.expressSteam.forEach((st) => {
        const cyc = (this.elapsed * 1.3 + st.phase) % 2.4;
        st.mesh.position.set(
          Math.sin(this.elapsed * 3.1 + st.phase) * 0.12,
          1.62 + cyc * 0.65,
          0.82 - cyc * 0.55
        );
        st.mesh.scale.setScalar(0.6 + cyc * 0.8);
        (st.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.72 * (1 - cyc / 2.4));
      });
    }

    // Gliding flapping snowy owls circling above the village
    this.winterBirds.forEach((b) => {
      const a = this.elapsed * b.speed + b.phase;
      const x = b.cx + Math.cos(a) * b.radius;
      const z = b.cz + Math.sin(a) * (b.radius * 0.68);
      const y = b.height + Math.sin(a * 2.2) * 0.55;
      const nx = b.cx + Math.cos(a + 0.06) * b.radius;
      const nz = b.cz + Math.sin(a + 0.06) * (b.radius * 0.68);
      b.group.position.set(x, y, z);
      b.group.lookAt(nx, y, nz);
      const flap = Math.sin(this.elapsed * 6.5 + b.phase) * 0.52;
      b.wingL.rotation.z = flap;
      b.wingR.rotation.z = -flap;
    });

    // Shimmering ground frost sparkles
    if (this.frostPoints) {
      const fm = this.frostPoints.material as THREE.PointsMaterial;
      fm.opacity = 0.45 + Math.sin(this.elapsed * 3.4) * 0.22;
    }

    // Falling 3D snowflakes drifting gracefully in gentle winter breeze
    for (let i = 0; i < this.snowCount; i++) {
      const i3 = i * 3;
      this.snowPositions[i3] += Math.sin(this.elapsed * 0.6 + i) * 0.42 * dt;
      this.snowPositions[i3 + 1] -= this.snowSpeeds[i] * dt;
      if (this.snowPositions[i3 + 1] < -1) {
        this.snowPositions[i3 + 1] = 26 + Math.random() * 4;
      }
    }
    (this.snowPoints.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;

    // Floating warm golden ambient magic dust motes
    if (this.magicPoints) {
      for (let i = 0; i < this.magicCount; i++) {
        const i3 = i * 3;
        this.magicPositions[i3] += Math.sin(this.elapsed * 0.5 + i * 0.7) * 0.25 * dt;
        this.magicPositions[i3 + 1] += Math.sin(this.elapsed * 0.9 + i) * 0.22 * dt;
      }
      (this.magicPoints.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    }

    if (this.rowboatGroup) {
      this.rowboatGroup.position.y = WATER_LEVEL + 0.02 + Math.sin(this.elapsed * 1.8) * 0.04;
      this.rowboatGroup.rotation.z = Math.sin(this.elapsed * 1.3) * 0.05;
    }

    if (this.flameOuter && this.flameInner && this.campfireLight) {
      const f = Math.sin(this.elapsed * 14) * 0.1 + Math.cos(this.elapsed * 23) * 0.06;
      this.flameOuter.scale.set(1 + f * 0.4, 1 + f * 1.2, 1 + f * 0.4);
      this.flameInner.scale.set(1 - f * 0.3, 1 + f * 0.9, 1 - f * 0.3);
      this.campfireLight.intensity = 2.8 + f * 2.2;
      this.embers.forEach((em) => {
        const cyc = (this.elapsed * em.speed + em.phase) % 1.4;
        em.mesh.position.set(
          Math.cos(this.elapsed * 2.5 + em.phase) * em.radius,
          0.35 + cyc * 1.1,
          Math.sin(this.elapsed * 2.1 + em.phase) * em.radius
        );
        em.mesh.scale.setScalar(Math.max(0.2, 1 - cyc / 1.4));
      });
    }

    if (this.flagMesh) {
      const pos = this.flagMesh.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        pos.setZ(i, Math.sin(x * 5 - this.elapsed * 5.2) * 0.12 * x);
      }
      pos.needsUpdate = true;
    }

    this.cloudGroup.position.x = Math.sin(this.elapsed * 0.14) * 2.2;
    const ea = this.elapsed * 0.35;
    this.eagleGroup.position.set(-8.5 + Math.cos(ea) * 5.2, 6.2 + Math.sin(ea * 2) * 0.4, -6.2 + Math.sin(ea) * 3.2);
    this.eagleGroup.rotation.y = -ea;

    this.goalHalo.scale.setScalar(1 + Math.sin(this.elapsed * 2.8) * 0.06);
    this.goalHalo.position.y = WORLD_TILES[35].y + 0.46 + Math.sin(this.elapsed * 2.6) * 0.1;

    if (this.activePlayerId && this.cameraMode !== 'lobby' && this.cameraMode !== 'title') {
      const pIdx = Math.max(0, Math.min(35, this.targetPositions[this.activePlayerId] ?? 0));
      const wt = WORLD_TILES[pIdx];
      this.activeTileRing.visible = true;
      this.activeTileRing.position.set(wt.x, wt.y + 0.34, wt.z);
      this.activeTileRing.scale.setScalar(1 + Math.sin(this.elapsed * 3.8) * 0.1);
    } else {
      this.activeTileRing.visible = false;
    }
    if (this.highlightTileIndex !== null) {
      this.highlightTileRing.scale.setScalar(1.06 + Math.sin(this.elapsed * 4.4) * 0.08);
    }

    for (const actor of this.pawns.values()) {
      if (actor.hopProgress < 1) {
        actor.hopProgress = Math.min(1, actor.hopProgress + dt / actor.hopDuration);
        const u = actor.hopProgress;
        actor.currentX = THREE.MathUtils.lerp(actor.hopFrom.x, actor.hopTo.x, u);
        actor.currentZ = THREE.MathUtils.lerp(actor.hopFrom.z, actor.hopTo.z, u);
        const baseH = THREE.MathUtils.lerp(actor.hopFrom.y, actor.hopTo.y, u);
        actor.currentY = baseH + Math.sin(u * Math.PI) * 1.45;
        if (actor.hopProgress >= 1) {
          actor.squashScale = 0.78;
          this.emitBurst(actor.currentX, actor.currentY, actor.currentZ, '#FFFFFF', 10);
          this.emitShockwave(actor.currentX, actor.currentY, actor.currentZ, '#FEF08A');
        }
      } else {
        actor.currentX = actor.hopTo.x;
        actor.currentY = actor.hopTo.y;
        actor.currentZ = actor.hopTo.z;
      }

      const force = (1 - actor.squashScale) * 120;
      actor.squashVel = (actor.squashVel + force * dt) * Math.pow(0.06, dt);
      actor.squashScale += actor.squashVel * dt;

      const isActive =
        actor.playerId === this.activePlayerId &&
        this.cameraMode !== 'lobby' &&
        this.cameraMode !== 'title';
      const breathe = isActive && actor.hopProgress >= 1 ? Math.sin(this.elapsed * 4.2) * 0.09 : 0;

      let clashJump = 0;
      let clashSpin = 0;
      if (actor.clashTimer > 0) {
        actor.clashTimer = Math.max(0, actor.clashTimer - dt);
        const phase = actor.clashTimer;
        clashJump = Math.abs(Math.sin(phase * 11)) * 1.15 * Math.min(1, phase);
        clashSpin = Math.sin(phase * 18) * 0.72 * Math.min(1, phase);
      }

      actor.group.position.set(actor.currentX, actor.currentY + breathe + clashJump, actor.currentZ);
      actor.group.rotation.y = clashSpin;
      const sxz = 1 / Math.sqrt(Math.max(0.65, actor.squashScale));
      actor.group.scale.set(sxz, actor.squashScale, sxz);

      _v3.copy(this.camera.position);
      actor.badgeMesh.lookAt(_v3);

      actor.contactShadow.position.y = -Math.max(0, actor.currentY - actor.hopTo.y) + 0.03;
      actor.contactShadow.scale.setScalar(Math.max(0.5, 1 - Math.max(0, actor.currentY - actor.hopTo.y) * 0.25));
    }

    for (const sw of this.shockwaves) {
      if (sw.life <= 0) continue;
      sw.life -= dt;
      if (sw.life <= 0) {
        sw.mesh.visible = false;
        continue;
      }
      const u = 1 - sw.life / sw.maxLife;
      sw.mesh.scale.setScalar(0.8 + u * 3.1);
      (sw.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - u) * 0.85;
    }

    for (const p of this.particles) {
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.mesh.visible = false;
        continue;
      }
      p.vel.y -= 9.5 * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.rotation.x += dt * 5;
      p.mesh.rotation.y += dt * 4;
      const alpha = p.life / p.maxLife;
      (p.mesh.material as THREE.MeshBasicMaterial).opacity = alpha;
      p.mesh.scale.setScalar(alpha * 0.9);
    }

    this.updateCamera(dt);
    this.updateDice(dt);

    this.renderer.render(this.scene, this.camera);
    this.scheduleNextFrame();
  };

  private scheduleNextFrame(): void {
    if (this.disposed || this.paused) return;
    if (this.isSoftwareGl) {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.disposed || this.paused) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(() => this.tick(performance.now()), 80);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    window.removeEventListener('resize', this.handleResize);
    this.renderer.domElement.removeEventListener('pointerdown', this.handlePointerDown);
    this.controls.dispose();
    this.scene.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        m.geometry?.dispose();
        if (Array.isArray(m.material)) {
          m.material.forEach((mat) => mat.dispose());
        } else {
          m.material?.dispose();
        }
      }
    });
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
