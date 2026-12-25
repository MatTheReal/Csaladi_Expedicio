import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { TILE_META } from '../data/board';
import { SILVESTER_SURFACE, SILVESTER_TILES } from '../data/silvesterBoard';
import type { Player } from '../types/game';
import type { CameraMode, DiceStyle, DiceVisualMode } from './ExpeditionScene3D';
import {
  createContactShadowTexture,
  createDiceFaceTexture,
  createGoldenDiceFaceTexture,
  createPawnBadgeTexture,
} from './proceduralTextures';
import {
  createAsphaltTexture,
  createAwningTexture,
  createBillboardTexture,
  createBuildingFacadeTexture,
  createCentralPlazaTexture,
  createCityBlockGroundTexture,
  createHelipadTexture,
  createNeonBladeTexture,
  createPlazaPavingTexture,
  createSidewalkTexture,
  createTileDiscTexture,
  createTwilightSkyTexture,
} from './silvesterTextures';
import { soundEngine } from '../audio/soundEngine';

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
    return false;
  }
}

interface PawnActor {
  playerId: string;
  group: THREE.Group;
  bodyMesh: THREE.Mesh;
  haloMesh: THREE.Mesh;
  badgeMesh: THREE.Mesh;
  currentX: number;
  currentY: number;
  currentZ: number;
  hopFrom: THREE.Vector3;
  hopTo: THREE.Vector3;
  hopProgress: number;
  hopDuration: number;
  squashScale: number;
  squashVel: number;
  clashTimer: number;
  colorHex: string;
}

interface Particle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  age: number;
  life: number;
  gravity: number;
  baseScale: number;
}

interface ActiveRocket {
  mesh: THREE.Group;
  start: THREE.Vector3;
  end: THREE.Vector3;
  peakHeight: number;
  elapsed: number;
  duration: number;
  colorHex: string;
  exploded: boolean;
  isFinale: boolean;
  warningRing?: THREE.Mesh;
  onExplode?: () => void;
}

interface MovingCar {
  group: THREE.Group;
  axis: 'x' | 'z';
  min: number;
  max: number;
  pos: number;
  speed: number;
  dir: 1 | -1;
}

interface CrowdMember {
  x: number;
  y: number;
  z: number;
  baseX: number;
  baseZ: number;
  walkAxis?: 'x' | 'z';
  walkAmp?: number;
  walkSpeed?: number;
  phase: number;
  scale: number;
  rotY: number;
  hasHat: boolean;
  hasSparkler: boolean;
}

const FIREWORK_COLORS = ['#FACC15', '#38BDF8', '#F43F5E', '#A855F7', '#2DD4BF', '#FB923C', '#FFFFFF'];
const NEON_PALETTE = ['#FDE047', '#38BDF8', '#E879F9', '#F43F5E', '#2DD4BF', '#FB923C'];
const COAT_COLORS = [
  '#DC2626',
  '#2563EB',
  '#EAB308',
  '#10B981',
  '#9333EA',
  '#F97316',
  '#EC4899',
  '#06B6D4',
  '#E2E8F0',
  '#6366F1',
];

const _v3 = new THREE.Vector3();
const _v3b = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _scale = new THREE.Vector3();
const _color = new THREE.Color();

const PED_H = SILVESTER_SURFACE.PEDESTAL_HEIGHT;
const DISC_Y = SILVESTER_SURFACE.DISC_OFFSET_Y;
const PAWN_Y = SILVESTER_SURFACE.PAWN_OFFSET_Y;
const PLAZA_TOP_Y = SILVESTER_SURFACE.PLAZA_DECK_Y;
const STREET_TOP_Y = SILVESTER_SURFACE.STREET_DECK_Y;

export class SilvesterScene3D {
  private container: HTMLElement;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private renderer: THREE.WebGLRenderer;
  private controls: OrbitControls;
  private isSoftwareGl: boolean;
  private disposed = false;
  private paused = false;
  private frameId = 0;
  private clock = new THREE.Clock();
  private elapsed = 0;
  private maxAniso = 4;

  private pawns = new Map<string, PawnActor>();
  private targetPositions: Record<string, number> = {};
  private activePlayerId = '';
  private focusPlayerId = '';
  private highlightTileIndex: number | null = null;
  private cameraMode: CameraMode = 'title';
  private desiredCamPos = new THREE.Vector3(0, 26, 46);
  private desiredTarget = new THREE.Vector3(0, 5.0, 0);
  private userDragging = false;
  private cameraOverrideTimer = 0;
  private onContextLostCb?: () => void;
  private onDiceClickCb?: () => void;

  private sharedPawnBodyGeo: THREE.LatheGeometry;
  private sharedContactShadowTex: THREE.CanvasTexture;
  private disposables: Array<{ dispose: () => void }> = [];

  private activeTileRing: THREE.Mesh;
  private highlightTileRing: THREE.Mesh;
  private goalHalo: THREE.Mesh;
  private starPoints?: THREE.Points;
  private confettiPoints?: THREE.Points;
  private beaconMeshes: THREE.Mesh[] = [];
  private fountainRings: THREE.Mesh[] = [];
  private spotlightBeams: THREE.Mesh[] = [];
  private garlandBulbs?: THREE.InstancedMesh;
  private movingCars: MovingCar[] = [];

  // Instanced animated crowd spectators
  private crowdData: CrowdMember[] = [];
  private crowdBodies?: THREE.InstancedMesh;
  private crowdHeads?: THREE.InstancedMesh;
  private crowdHats?: THREE.InstancedMesh;
  private crowdSparklers?: THREE.InstancedMesh;
  private crowdExcitement = 0;

  // Particle & Fireworks Rocket System
  private particleGeo = new THREE.SphereGeometry(0.15, 6, 6);
  private particleMatCache = new Map<string, THREE.MeshBasicMaterial>();
  private particles: Particle[] = [];
  private rockets: ActiveRocket[] = [];
  private launchPads: THREE.Vector3[] = [];
  private screenShake = 0;
  private salvoTimers: number[] = [];
  private shockwaves: Array<{ mesh: THREE.Mesh; life: number; maxLife: number }> = [];
  private ferrisWheelRotor?: THREE.Group;
  private ferrisGondolas: THREE.Group[] = [];
  private partyBlimp?: THREE.Group;
  private blimpNavLights: THREE.Mesh[] = [];
  private balloonClusters: Array<{ group: THREE.Group; baseY: number; phase: number; speed: number }> = [];
  private ambientFwTimer = 1.8;

  // Camera-space Hero 3D Dice
  private diceStage: THREE.Group;
  private dicePivot: THREE.Group;
  private diceCube: THREE.Group;
  private diceCoreMat!: THREE.MeshPhysicalMaterial;
  private diceFaceMats: Array<{ val: number; mat: THREE.MeshPhysicalMaterial }> = [];
  private diceGoldAura: THREE.Group;
  private diceGoldHaloOuter!: THREE.Mesh;
  private diceGoldHaloInner!: THREE.Mesh;
  private diceGoldLight!: THREE.PointLight;
  private diceGoldOrbs: Array<{ mesh: THREE.Mesh; angle: number; r: number }> = [];
  private diceMode: DiceVisualMode = 'hidden';
  private diceStyle: DiceStyle = 'classic';
  private diceScale = 0;
  private diceRollTimer = 0;
  private diceRollDuration = 1.15;
  private diceTargetQuat = new THREE.Quaternion();
  private diceResultCb?: () => void;
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();

  // Cached procedural textures & shared building materials (slashes startup lag!)
  private facadeTex: THREE.CanvasTexture[] = [];
  private sharedFacadeMats: THREE.MeshStandardMaterial[] = [];
  private sharedRoofMat?: THREE.MeshStandardMaterial;
  private sharedCorniceMat?: THREE.MeshStandardMaterial;
  private sharedMansardMat?: THREE.MeshStandardMaterial;
  private sharedGoldTrimMat?: THREE.MeshBasicMaterial;
  private sharedShopGlowMat?: THREE.MeshBasicMaterial;
  private sharedNeonMats: THREE.MeshBasicMaterial[] = [];
  private sharedAwningMats: THREE.MeshStandardMaterial[] = [];
  private asphaltTex!: THREE.CanvasTexture;
  private sidewalkTex!: THREE.CanvasTexture;
  private centralPlazaTex!: THREE.CanvasTexture;
  private cityGroundTex!: THREE.CanvasTexture;
  private plazaPavingTex!: THREE.CanvasTexture;
  private helipadTex!: THREE.CanvasTexture;
  private awningTex: THREE.CanvasTexture[] = [];
  private billboardTex: THREE.CanvasTexture[] = [];
  private neonBladeTex: THREE.CanvasTexture[] = [];

  // Camera-space dice throw FX (shockwave ring + sparkle burst + squash/stretch!)
  private diceImpactRing!: THREE.Mesh;
  private diceImpactTimer = 99;
  private diceSparks: Array<{ mesh: THREE.Mesh; vel: THREE.Vector3; age: number; life: number }> = [];
  private diceBounceFlags = [false, false, false];
  private diceSpinAxis = new THREE.Vector3(0.8, 0.9, 0.4).normalize();
  private diceSquash = 1.0;
  private diceSquashVel = 0;

  // Exclusion zones so NO building, tree, stall, or prop can clip a playable tile or bridge!
  private streetFootprints: Array<{ x: number; z: number; hw: number; hd: number }> = [];

  constructor(
    container: HTMLElement,
    options?: { onDiceClick?: () => void; onContextLost?: () => void }
  ) {
    this.container = container;
    this.onDiceClickCb = options?.onDiceClick;
    this.onContextLostCb = options?.onContextLost;
    this.isSoftwareGl = detectSoftwareGl();

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#131432');
    this.scene.fog = new THREE.FogExp2('#1C173E', 0.0033);

    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);
    this.camera = new THREE.PerspectiveCamera(44, w / h, 0.2, 680);
    this.camera.position.set(6, 28, 52);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.24;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(w, h);
    container.appendChild(this.renderer.domElement);
    this.maxAniso = this.renderer.capabilities.getMaxAnisotropy();

    this.renderer.domElement.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.onContextLostCb?.();
    });

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.07;
    this.controls.maxPolarAngle = Math.PI * 0.47;
    this.controls.minPolarAngle = Math.PI * 0.08;
    this.controls.minDistance = 12;
    this.controls.maxDistance = 120;
    this.controls.target.set(0, 5.0, 0);
    this.controls.addEventListener('start', () => {
      this.userDragging = true;
      this.cameraOverrideTimer = 6.5;
    });
    this.controls.addEventListener('end', () => {
      this.userDragging = false;
    });

    this.sharedContactShadowTex = createContactShadowTexture();
    this.disposables.push(this.sharedContactShadowTex);
    for (let i = 0; i < 6; i++) {
      const t = createBuildingFacadeTexture(i, this.maxAniso);
      this.facadeTex.push(t);
      this.disposables.push(t);
    }
    this.asphaltTex = createAsphaltTexture(this.maxAniso);
    this.sidewalkTex = createSidewalkTexture(this.maxAniso);
    this.centralPlazaTex = createCentralPlazaTexture(this.maxAniso);
    this.cityGroundTex = createCityBlockGroundTexture(this.maxAniso);
    this.plazaPavingTex = createPlazaPavingTexture(this.maxAniso);
    this.helipadTex = createHelipadTexture(this.maxAniso);
    this.disposables.push(
      this.asphaltTex,
      this.sidewalkTex,
      this.centralPlazaTex,
      this.cityGroundTex,
      this.plazaPavingTex,
      this.helipadTex
    );

    this.awningTex = [
      createAwningTexture('#DC2626', '#FFF7ED', this.maxAniso),
      createAwningTexture('#7E22CE', '#FDE047', this.maxAniso),
      createAwningTexture('#0284C7', '#F0F9FF', this.maxAniso),
      createAwningTexture('#0F766E', '#FEF3C7', this.maxAniso),
    ];
    this.billboardTex = [
      createBillboardTexture('BUÉK!', 'BOLDOG ÚJ ÉVET', '#4C1D95', '#BE185D', '#FDE047', this.maxAniso),
      createBillboardTexture('00:00', 'ÉJFÉLI TŰZIJÁTÉK', '#0F172A', '#1E3A8A', '#38BDF8', this.maxAniso),
      createBillboardTexture('SZILVESZTER', 'CSALÁDI EXPEDÍCIÓ', '#7F1D1D', '#B45309', '#FEF08A', this.maxAniso),
      createBillboardTexture('DISZKÓ', 'TETŐTERASZ PARTY', '#312E81', '#0E7490', '#E879F9', this.maxAniso),
      createBillboardTexture('FORRALTBOR', 'TÉLI PIAC', '#451A03', '#7C2D12', '#FDBA74', this.maxAniso),
    ];
    this.neonBladeTex = [
      createNeonBladeTexture('BÁR', '#F43F5E', '#1F0A18', this.maxAniso),
      createNeonBladeTexture('BUÉK', '#FACC15', '#1C1404', this.maxAniso),
      createNeonBladeTexture('KÁVÉ', '#38BDF8', '#081826', this.maxAniso),
      createNeonBladeTexture('DISZKÓ', '#E879F9', '#1D0A2B', this.maxAniso),
      createNeonBladeTexture('PIAC', '#FB923C', '#241205', this.maxAniso),
      createNeonBladeTexture('PARTY', '#2DD4BF', '#06201D', this.maxAniso),
      createNeonBladeTexture('ÉJFÉL', '#A855F7', '#170B2A', this.maxAniso),
      createNeonBladeTexture('SÖR', '#FDE047', '#201805', this.maxAniso),
    ];
    this.disposables.push(...this.awningTex, ...this.billboardTex, ...this.neonBladeTex);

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
    this.sharedPawnBodyGeo = new THREE.LatheGeometry(lathePts, 20);
    this.disposables.push(this.sharedPawnBodyGeo);

    // Balanced warm-vs-cool New Year's Eve city lighting rig
    const hemi = new THREE.HemisphereLight('#A5B4FC', '#2A1B3D', 1.12);
    this.scene.add(hemi);

    const moonKey = new THREE.DirectionalLight('#E0F2FE', 1.5);
    moonKey.position.set(-32, 54, 36);
    moonKey.castShadow = !this.isSoftwareGl;
    moonKey.shadow.mapSize.set(1024, 1024);
    moonKey.shadow.camera.near = 10;
    moonKey.shadow.camera.far = 160;
    moonKey.shadow.camera.left = -45;
    moonKey.shadow.camera.right = 45;
    moonKey.shadow.camera.top = 45;
    moonKey.shadow.camera.bottom = -45;
    moonKey.shadow.bias = -0.0005;
    moonKey.shadow.normalBias = 0.02;
    this.scene.add(moonKey);

    const rimBack = new THREE.DirectionalLight('#E879F9', 0.52);
    rimBack.position.set(28, 22, -42);
    this.scene.add(rimBack);

    const districtLights: Array<[string, number, number, number, number, number]> = [
      ['#FDE047', 92, 66, -2.0, 17.0, -10.5], // Ünnepi tér golden festival light
      ['#FDBA74', 72, 46, 15.5, 6.5, 16.0], // Stage 1 East Street Canyon warm glow
      ['#38BDF8', 66, 44, -6.0, 6.8, 11.2], // Stage 1 West Neon Alley cyan glow
      ['#E879F9', 62, 44, 11.0, 13.0, 1.0], // Stage 2 Rooftop DJ Sky Lounge
      ['#2DD4BF', 54, 38, -19.2, 6.8, 4.0], // Glass Sky-Lift Tower beacon
    ];
    districtLights.forEach(([col, inten, dist, lx, ly, lz]) => {
      const pl = new THREE.PointLight(col, inten, dist, 1.4);
      pl.position.set(lx, ly, lz);
      this.scene.add(pl);
    });

    // Build cleanly layered 3-District Metropolis (ZERO overlapping roads, ZERO buried paths!)
    this.buildSkyDomeAndStars();
    this.buildNonOverlappingCityGround();
    this.buildStage1StreetCanyonHouses();
    this.buildStage2RooftopTowers();
    this.buildStage3FestivalPlaza();
    this.buildCleanPathwaysAndTiles();
    this.buildOuterSkyline360();
    this.buildGarlandsAndTraffic();
    this.buildAnimatedCrowd();
    this.buildAmbientConfetti();
    this.buildSilvesterWonders();

    // Active tile & highlight rings cleanly elevated ABOVE disc surfaces
    this.activeTileRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.24, 0.105, 10, 32).rotateX(Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: '#FDE047', transparent: true, opacity: 0.95 })
    );
    this.activeTileRing.visible = false;
    this.scene.add(this.activeTileRing);

    this.highlightTileRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.42, 0.115, 10, 32).rotateX(Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: '#38BDF8', transparent: true, opacity: 0.96 })
    );
    this.highlightTileRing.visible = false;
    this.scene.add(this.highlightTileRing);

    const goal = SILVESTER_TILES[35];
    this.goalHalo = new THREE.Mesh(
      new THREE.TorusGeometry(1.88, 0.14, 12, 36).rotateX(Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: '#FACC15', transparent: true, opacity: 0.9 })
    );
    this.goalHalo.position.set(goal.x, goal.y + DISC_Y + 0.04, goal.z);
    this.scene.add(this.goalHalo);

    // Camera-space Hero 3D Dice + explosive impact shockwave & sparkles!
    this.diceStage = new THREE.Group();
    this.dicePivot = new THREE.Group();
    this.diceGoldAura = this.buildGoldAura();
    this.diceCube = this.buildHeroDie();
    this.dicePivot.add(this.diceCube);
    this.dicePivot.add(this.diceGoldAura);
    this.diceStage.add(this.dicePivot);

    this.diceImpactRing = new THREE.Mesh(
      new THREE.RingGeometry(0.75, 1.0, 36),
      new THREE.MeshBasicMaterial({
        color: '#FDE047',
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.diceImpactRing.position.set(0, 0, -0.15);
    this.diceStage.add(this.diceImpactRing);

    const sparkGeo = new THREE.OctahedronGeometry(0.085, 0);
    for (let i = 0; i < 24; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: FIREWORK_COLORS[i % FIREWORK_COLORS.length],
        transparent: true,
        opacity: 0,
      });
      const m = new THREE.Mesh(sparkGeo, mat);
      m.visible = false;
      this.diceStage.add(m);
      this.diceSparks.push({ mesh: m, vel: new THREE.Vector3(), age: 99, life: 0.65 });
    }

    this.diceStage.visible = false;
    this.camera.add(this.diceStage);
    this.scene.add(this.camera);

    window.addEventListener('resize', this.handleResize);
    this.renderer.domElement.addEventListener('pointerdown', this.handlePointerDown);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.tick();
  }

  private buildSkyDomeAndStars(): void {
    const skyTex = createTwilightSkyTexture();
    this.disposables.push(skyTex);
    const skyDome = new THREE.Mesh(
      new THREE.SphereGeometry(260, 24, 18),
      new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false })
    );
    this.scene.add(skyDome);

    const moon = new THREE.Mesh(
      new THREE.SphereGeometry(6.4, 18, 18),
      new THREE.MeshBasicMaterial({ color: '#FEF9C3', fog: false })
    );
    moon.position.set(55, 68, -142);
    this.scene.add(moon);

    const count = 820;
    const pos = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const pal = [
      new THREE.Color('#FFFFFF'),
      new THREE.Color('#FEF08A'),
      new THREE.Color('#BAE6FD'),
      new THREE.Color('#FBCFE8'),
      new THREE.Color('#C4B5FD'),
    ];
    for (let i = 0; i < count; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(0.14 + Math.random() * 0.86);
      const r = 172 + Math.random() * 72;
      pos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      pos[i * 3 + 1] = Math.abs(r * Math.cos(phi)) + 16;
      pos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
      const c = pal[i % pal.length];
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    this.starPoints = new THREE.Points(
      geo,
      new THREE.PointsMaterial({ size: 1.55, vertexColors: true, transparent: true, opacity: 0.92, fog: false })
    );
    this.scene.add(this.starPoints);
  }

  /**
   * Build strictly NON-overlapping asphalt road rectangles + raised outer sidewalks!
   * Zero coplanar crossings = ZERO Z-fighting anywhere on the map!
   */
  private buildNonOverlappingCityGround(): void {
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(560, 560),
      new THREE.MeshStandardMaterial({
        map: this.cityGroundTex,
        roughness: 0.78,
        metalness: 0.16,
      })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.scene.add(ground);

    const roadMat = new THREE.MeshStandardMaterial({
      map: this.asphaltTex,
      roughness: 0.3,
      metalness: 0.42,
    });
    const swMat = new THREE.MeshStandardMaterial({
      map: this.sidewalkTex,
      roughness: 0.66,
      metalness: 0.14,
    });
    const centralPlazaMat = new THREE.MeshStandardMaterial({
      map: this.centralPlazaTex,
      roughness: 0.44,
      metalness: 0.24,
    });
    const cobbleMat = new THREE.MeshStandardMaterial({
      map: this.plazaPavingTex,
      roughness: 0.46,
      metalness: 0.22,
    });
    const dashMat = new THREE.MeshBasicMaterial({ color: '#FDE047' });
    const zebraMat = new THREE.MeshBasicMaterial({ color: '#F1F5F9' });

    const addRoadRect = (cx: number, cz: number, w: number, d: number, dashesAxis?: 'x' | 'z') => {
      // Single clean slab with top EXACTLY at STREET_TOP_Y (0.08)!
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, STREET_TOP_Y, d), roadMat);
      m.position.set(cx, STREET_TOP_Y * 0.5, cz);
      m.receiveShadow = true;
      this.scene.add(m);
      this.streetFootprints.push({ x: cx, z: cz, hw: w * 0.5, hd: d * 0.5 });

      if (dashesAxis === 'x') {
        for (let dx = -w * 0.42; dx <= w * 0.42; dx += 2.8) {
          const dash = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.012, 0.16), dashMat);
          dash.position.set(cx + dx, STREET_TOP_Y + 0.008, cz);
          this.scene.add(dash);
        }
      } else if (dashesAxis === 'z') {
        for (let dz = -d * 0.42; dz <= d * 0.42; dz += 2.8) {
          const dash = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.012, 1.15), dashMat);
          dash.position.set(cx, STREET_TOP_Y + 0.008, cz + dz);
          this.scene.add(dash);
        }
      }
    };

    const addSidewalk = (cx: number, cz: number, w: number, d: number) => {
      // Sidewalks sit STRICTLY outside asphalt, top = 0.16
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.16, d), swMat);
      m.position.set(cx, 0.08, cz);
      m.receiveShadow = true;
      this.scene.add(m);
      this.streetFootprints.push({ x: cx, z: cz, hw: w * 0.5, hd: d * 0.5 });
    };

    const addPlazaPad = (cx: number, cz: number, w: number, d: number, useStarMosaic = true) => {
      // Decorative cobblestone plaza surface (top = 0.10, cleanly between asphalt 0.08 & sidewalk 0.16!)
      const m = new THREE.Mesh(
        new THREE.BoxGeometry(w, 0.1, d),
        useStarMosaic ? centralPlazaMat : cobbleMat
      );
      m.position.set(cx, 0.05, cz);
      m.receiveShadow = true;
      this.scene.add(m);
      this.streetFootprints.push({ x: cx, z: cz, hw: w * 0.5, hd: d * 0.5 });
    };

    const addZebra = (x: number, z: number, vertical: boolean) => {
      for (let i = -2; i <= 2; i++) {
        const s = new THREE.Mesh(
          new THREE.BoxGeometry(vertical ? 0.34 : 1.45, 0.014, vertical ? 1.45 : 0.34),
          zebraMat
        );
        s.position.set(vertical ? x + i * 0.68 : x, STREET_TOP_Y + 0.01, vertical ? z : z + i * 0.68);
        this.scene.add(s);
      }
    };

    // === STAGE 1 PLAYABLE CITY STREETS (Mirrored East → West, ZERO overlap at every corner!) ===
    // 1. East Market Square (Start, Tile 0) — ornate star-mosaic Platzfläche!
    addPlazaPad(24.4, 16.0, 9.2, 8.8, true);

    // 2. Main Street Canyon (x = 7.4 to 19.8, z = 16.0, width 5.2)
    addRoadRect(13.6, 16.0, 12.4, 5.2, 'x');
    // 3. Central 4-Way Crossroads Plaza box (x = 2.2 to 7.4, z = 13.4 to 18.6)
    const centerInlay = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.08, 5.2), centralPlazaMat);
    centerInlay.position.set(4.8, 0.04, 16.0);
    centerInlay.receiveShadow = true;
    this.scene.add(centerInlay);
    this.streetFootprints.push({ x: 4.8, z: 16.0, hw: 2.6, hd: 2.6 });

    // 4. Short North turn up Neon Passage (x = 4.8, z = 8.6 to 13.4 — stops cleanly at intersection!)
    addRoadRect(4.8, 11.0, 5.2, 4.8);
    // 5. Cross-street stub south (visual avenue continuation!)
    addRoadRect(4.8, 24.4, 5.2, 11.6, 'z');
    // 6. Cross-street stub west from Crossroads (visual avenue continuation!)
    addRoadRect(-10.0, 16.0, 24.4, 5.2, 'x');
    // 7. West Neon Shopping Alley (x = -16.6 to 2.2, z = 11.2, width 5.0)
    addRoadRect(-7.2, 11.2, 18.8, 5.0, 'x');
    // 8. West Corner Intersection (x = -21.8 to -16.6, z = 8.7 to 13.7)
    addRoadRect(-19.2, 11.2, 5.2, 5.0);
    // 9. West Avenue heading North to Glass Sky-Lift (x = -19.2, z = 3.8 to 8.7)
    addRoadRect(-19.2, 6.25, 5.2, 4.9);

    // Side-branch festive plazas (kleine Abzweigungen!) with distinct cobblestone & mosaic paving!
    addPlazaPad(18.0, 26.8, 18.2, 5.0, false); // South Café Promenade (East branch!)
    addPlazaPad(-15.4, 26.8, 19.6, 5.0, true); // West Party Side-Plaza (West branch!)
    addPlazaPad(-26.8, 20.6, 6.0, 7.6, false); // West Sky-Lift Courtyard spur

    // 10. Asymmetric European Metropolis Street Network (strictly NON-overlapping slabs!)
    // Continuous primary North-South avenues at intentionally asymmetric X positions
    const nsMain: Array<{ x: number; w: number; z0: number; z1: number }> = [
      { x: -88.0, w: 5.4, z0: -80.7, z1: 74.7 }, // Outer West Parkway
      { x: -62.0, w: 5.0, z0: -80.7, z1: 74.7 }, // West Midtown Blvd
      { x: -36.5, w: 4.8, z0: -54.6, z1: 51.5 }, // Inner West Avenue (stops in midtown!)
      { x: 33.5, w: 4.8, z0: -80.7, z1: 74.7 }, // Inner East Avenue
      { x: 56.0, w: 5.2, z0: -80.7, z1: 74.7 }, // East Financial Blvd
      { x: 79.0, w: 5.4, z0: -80.7, z1: 74.7 }, // East Harbor Avenue
      { x: 105.0, w: 5.6, z0: -54.6, z1: 51.5 }, // Far East Harbor Extension
    ];
    nsMain.forEach((a) => {
      addRoadRect(a.x, (a.z0 + a.z1) * 0.5, a.w, a.z1 - a.z0, 'z');
    });

    // Helper: emit East-West street segments strictly BETWEEN intersecting N-S avenue edges (ZERO overlap!)
    const addSplitEW = (z: number, d: number, xStart: number, xEnd: number) => {
      const cuts = nsMain
        .filter((a) => z >= a.z0 - d * 0.5 && z <= a.z1 + d * 0.5 && a.x > xStart && a.x < xEnd)
        .sort((p, q) => p.x - q.x);
      let cursor = xStart;
      cuts.forEach((c) => {
        const rightEdge = c.x - c.w * 0.5;
        if (rightEdge - cursor > 1.0) {
          addRoadRect((cursor + rightEdge) * 0.5, z, rightEdge - cursor, d, 'x');
        }
        cursor = c.x + c.w * 0.5;
      });
      if (xEnd - cursor > 1.0) {
        addRoadRect((cursor + xEnd) * 0.5, z, xEnd - cursor, d, 'x');
      }
    };

    // Asymmetric East-West avenues & cross-streets (offset West vs East, North vs South!)
    addSplitEW(-78.0, 5.4, -85.3, 76.3); // Far North Ridge Ave
    addSplitEW(-52.0, 5.2, -85.3, 102.2); // North Uptown Blvd
    addSplitEW(-29.5, 4.8, -85.3, 102.2); // Inner North Avenue
    addSplitEW(31.5, 4.8, -85.3, 102.2); // Inner South Avenue
    addSplitEW(49.0, 5.0, -85.3, 102.2); // South Old-Town Street
    addSplitEW(72.0, 5.4, -85.3, 76.3); // Far South Ring Road

    // Asymmetric internal cross-streets (breaking big blocks irregularly — NOT symmetrical!)
    addSplitEW(6.0, 4.6, -85.3, -38.9); // West Midtown Cross-street
    addSplitEW(-14.0, 4.6, -59.5, -38.9); // NW Alley Connector
    addSplitEW(14.5, 4.6, 35.9, 76.3); // East Avenue Cross-street
    addSplitEW(-8.5, 4.6, 35.9, 102.2); // East Harbor Cross-street
    addSplitEW(11.0, 4.6, 81.7, 102.2); // Far East Pier Street

    // Asymmetric North & South T-junction feeder streets (strictly clipped to E-W edges!)
    addRoadRect(-12.0, -40.75, 4.6, 17.7, 'z'); // NW Financial Ave (-49.4..-31.9)
    addRoadRect(-12.0, -64.95, 4.6, 20.7, 'z'); // NW Financial Ave north (-75.3..-54.6)
    addRoadRect(14.5, -40.75, 4.6, 17.7, 'z'); // NE Cultural Street (-49.4..-31.9)
    addRoadRect(-19.5, 40.2, 4.6, 12.6, 'z'); // SW Market Lane (33.9..46.5)
    addRoadRect(8.0, 40.2, 4.6, 12.6, 'z'); // SE Café Lane (33.9..46.5)
    addRoadRect(8.0, 60.4, 4.6, 17.8, 'z'); // SE Café Lane south (51.5..69.3)
    addRoadRect(44.5, 60.4, 4.6, 17.8, 'z'); // SE Old Harbor Way (51.5..69.3)

    // Asymmetric outward highway approach stubs dissolving naturally into horizon fog!
    addRoadRect(-121.0, 6.0, 60.6, 5.2, 'x'); // West Expressway exit
    addRoadRect(-62.0, -115.0, 5.2, 68.6, 'z'); // NW Highway
    addRoadRect(56.0, -116.0, 5.2, 70.6, 'z'); // NE Highway
    addRoadRect(134.0, -8.5, 52.4, 5.2, 'x'); // East Harbor Parkway
    addRoadRect(8.0, 108.0, 5.0, 66.6, 'z'); // SE Boulevard exit
    addRoadRect(-62.0, 106.0, 5.2, 62.6, 'z'); // SW Avenue exit

    // Clean raised Gehwegplatten sidewalks flanking EVERY playable street & plaza (ZERO intersection overlap!)
    addSidewalk(13.6, 12.75, 12.4, 1.3); // North of Main St
    addSidewalk(13.6, 19.25, 12.4, 1.3); // South of Main St
    addSidewalk(-7.2, 8.05, 18.8, 1.3); // North of Neon Alley
    addSidewalk(-7.2, 14.35, 18.8, 1.3); // South of Neon Alley (between two streets!)
    addSidewalk(-22.45, 6.25, 1.3, 4.9); // West of Sky-Lift approach
    addSidewalk(-10.0, 19.25, 24.4, 1.3); // South of West stub avenue
    addSidewalk(1.4, 24.4, 1.4, 11.6); // West rim of South cross-street
    addSidewalk(8.1, 24.4, 1.4, 11.6); // East rim of South cross-street
    addSidewalk(24.4, 21.0, 9.2, 1.2); // South rim of East Market Square
    addSidewalk(24.4, 11.0, 9.2, 1.2); // North rim of East Market Square

    // Crisp zebra crosswalks at the Central Plaza & West corner!
    addZebra(7.0, 16.0, false);
    addZebra(2.6, 16.0, false);
    addZebra(4.8, 13.9, true);
    addZebra(4.8, 18.2, true);
    addZebra(-17.0, 11.2, false);
    addZebra(-19.2, 8.9, true);
    addZebra(4.8, 22.8, true);

    // Ornate instanced European boulevard lanterns lining the asymmetric avenues (4 draw calls total!)
    const lampCoords: Array<[number, number]> = [];
    const pushLineLamps = (
      axis: 'x' | 'z',
      fixed: number,
      from: number,
      to: number,
      step: number
    ) => {
      for (let v = from; v <= to; v += step) {
        const lx = axis === 'x' ? v : fixed;
        const lz = axis === 'z' ? v : fixed;
        if (!this.isFootprintBlocked(lx, lz, 0.55)) {
          lampCoords.push([lx, lz]);
        }
      }
    };
    pushLineLamps('x', 34.4, -80, 96, 11);
    pushLineLamps('x', -32.4, -80, 96, 11);
    pushLineLamps('x', 46.0, -80, 96, 14);
    pushLineLamps('x', -48.9, -80, 96, 14);
    pushLineLamps('x', 68.8, -80, 72, 16);
    pushLineLamps('x', -74.8, -80, 72, 16);
    pushLineLamps('z', -39.4, -46, 44, 12);
    pushLineLamps('z', 36.4, -70, 66, 12);
    pushLineLamps('z', -59.0, -70, 66, 15);
    pushLineLamps('z', 59.1, -70, 66, 15);
    pushLineLamps('z', -84.8, -70, 66, 18);
    pushLineLamps('z', 82.2, -70, 66, 18);

    const blPostMat = new THREE.MeshStandardMaterial({ color: '#1F2937', metalness: 0.78, roughness: 0.28 });
    const blBrassMat = new THREE.MeshStandardMaterial({ color: '#CA8A04', metalness: 0.82, roughness: 0.24 });
    const blBulbMat = new THREE.MeshBasicMaterial({ color: '#FEF08A' });

    const blBases = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.18, 0.28, 0.7, 6), blPostMat, lampCoords.length);
    const blPosts = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.08, 0.13, 3.6, 6), blPostMat, lampCoords.length);
    const blLanterns = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.32, 0.2, 0.56, 6), blBulbMat, lampCoords.length);
    const blCaps = new THREE.InstancedMesh(new THREE.ConeGeometry(0.4, 0.36, 6), blBrassMat, lampCoords.length);
    lampCoords.forEach(([lx, lz], i) => {
      _mat4.makeTranslation(lx, 0.35, lz);
      blBases.setMatrixAt(i, _mat4);
      _mat4.makeTranslation(lx, 2.2, lz);
      blPosts.setMatrixAt(i, _mat4);
      _mat4.makeTranslation(lx, 4.18, lz);
      blLanterns.setMatrixAt(i, _mat4);
      _mat4.makeTranslation(lx, 4.62, lz);
      blCaps.setMatrixAt(i, _mat4);
    });
    blBases.instanceMatrix.needsUpdate = true;
    blPosts.instanceMatrix.needsUpdate = true;
    blLanterns.instanceMatrix.needsUpdate = true;
    blCaps.instanceMatrix.needsUpdate = true;
    this.scene.add(blBases, blPosts, blLanterns, blCaps);

    // Ground confetti scatter across ALL playable streets, plazas & festival decks (1 draw call!)
    this.buildGroundConfettiScatter();
  }

  private buildGroundConfettiScatter(): void {
    const spots: Array<{ x: number; y: number; z: number; rx: number; rz: number; count: number }> = [
      // East Market Square & Main Street Canyon
      { x: 24.4, y: 0.115, z: 16.0, rx: 4.1, rz: 3.8, count: 65 },
      { x: 13.6, y: 0.095, z: 16.0, rx: 5.8, rz: 2.1, count: 70 },
      { x: 13.6, y: 0.175, z: 12.75, rx: 5.8, rz: 0.45, count: 28 },
      { x: 13.6, y: 0.175, z: 19.25, rx: 5.8, rz: 0.45, count: 28 },
      // Central Plaza (Központi tér)
      { x: 4.8, y: 0.095, z: 16.0, rx: 2.3, rz: 2.3, count: 48 },
      // West Neon Shopping Alley
      { x: -7.2, y: 0.095, z: 11.2, rx: 8.6, rz: 2.0, count: 78 },
      { x: -19.2, y: 0.095, z: 8.6, rx: 2.1, rz: 4.2, count: 38 },
      // Side-branch plazas (South Café Promenade & West Party Side-Plaza)
      { x: 18.0, y: 0.115, z: 26.8, rx: 8.4, rz: 2.0, count: 55 },
      { x: -15.4, y: 0.115, z: 26.8, rx: 9.0, rz: 2.0, count: 60 },
      // Ünnepi tér Festival Square (Stage 3)!
      { x: -3.4, y: PLAZA_TOP_Y + 0.02, z: -10.8, rx: 12.8, rz: 6.8, count: 180 },
    ];
    let total = 0;
    spots.forEach((s) => (total += s.count));

    const geo = new THREE.PlaneGeometry(0.24, 0.14);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({ color: '#FFFFFF', side: THREE.DoubleSide });
    const mesh = new THREE.InstancedMesh(geo, mat, total);
    let idx = 0;
    let seed = 918273;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    spots.forEach((s) => {
      for (let i = 0; i < s.count; i++) {
        const px = s.x + (rand() - 0.5) * 2 * s.rx;
        const pz = s.z + (rand() - 0.5) * 2 * s.rz;
        const ry = rand() * Math.PI * 2;
        const sc = 0.75 + rand() * 0.95;
        _euler.set(0, ry, 0);
        _quat.setFromEuler(_euler);
        _v3.set(px, s.y + (idx % 3) * 0.002, pz);
        _scale.setScalar(sc);
        _mat4.compose(_v3, _quat, _scale);
        mesh.setMatrixAt(idx, _mat4);
        _color.set(FIREWORK_COLORS[idx % FIREWORK_COLORS.length]);
        mesh.setColorAt(idx, _color);
        idx++;
      }
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.frustumCulled = false;
    this.scene.add(mesh);
  }

  private addBuildingBlock(
    x: number,
    z: number,
    w: number,
    d: number,
    h: number,
    styleIdx: number,
    archType: number,
    awningSide?: 'south' | 'north' | 'east' | 'west'
  ): void {
    if (this.sharedFacadeMats.length === 0) {
      this.sharedFacadeMats = this.facadeTex.map((tex, idx) => {
        const m = new THREE.MeshStandardMaterial({
          map: tex,
          emissiveMap: tex,
          emissive: new THREE.Color('#FFFFFF'),
          emissiveIntensity: 0.56,
          roughness: idx === 0 ? 0.28 : 0.52,
          metalness: idx === 0 ? 0.5 : 0.26,
        });
        this.disposables.push(m);
        return m;
      });
      this.sharedRoofMat = new THREE.MeshStandardMaterial({ color: '#1E243C', roughness: 0.68, metalness: 0.28 });
      this.sharedCorniceMat = new THREE.MeshStandardMaterial({ color: '#CA8A04', metalness: 0.52, roughness: 0.36 });
      this.sharedMansardMat = new THREE.MeshStandardMaterial({ color: '#2B233D', roughness: 0.65 });
      this.sharedGoldTrimMat = new THREE.MeshBasicMaterial({ color: '#FACC15' });
      this.sharedShopGlowMat = new THREE.MeshBasicMaterial({ color: '#FDE68A' });
      this.sharedNeonMats = NEON_PALETTE.map((hex) => {
        const m = new THREE.MeshBasicMaterial({ color: hex });
        this.disposables.push(m);
        return m;
      });
      this.sharedAwningMats = this.awningTex.map((tex) => {
        const m = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 });
        this.disposables.push(m);
        return m;
      });
      this.disposables.push(
        this.sharedRoofMat,
        this.sharedCorniceMat,
        this.sharedMansardMat,
        this.sharedGoldTrimMat,
        this.sharedShopGlowMat
      );
    }

    const mat = this.sharedFacadeMats[styleIdx % this.sharedFacadeMats.length];
    const grp = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    body.position.y = h * 0.5;
    body.castShadow = !this.isSoftwareGl;
    body.receiveShadow = true;
    grp.add(body);

    const roofMat = this.sharedRoofMat!;
    if (archType === 0) {
      const cornice = new THREE.Mesh(new THREE.BoxGeometry(w + 0.28, 0.28, d + 0.28), this.sharedCorniceMat!);
      cornice.position.y = h + 0.1;
      const roof = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.38, w * 0.68, 1.35, 4), this.sharedMansardMat!);
      roof.rotation.y = Math.PI * 0.25;
      roof.scale.set(1, 1, d / w);
      roof.position.y = h + 0.85;
      grp.add(cornice, roof);
    } else if (archType === 1) {
      const cap = new THREE.Mesh(new THREE.BoxGeometry(w * 0.78, 1.1, d * 0.78), mat);
      cap.position.y = h + 0.55;
      const trim = new THREE.Mesh(new THREE.BoxGeometry(w + 0.2, 0.18, d + 0.2), this.sharedGoldTrimMat!);
      trim.position.y = h - 0.12;
      grp.add(cap, trim);
    } else if (archType === 2) {
      const cap = new THREE.Mesh(new THREE.BoxGeometry(w + 0.16, 0.24, d + 0.16), roofMat);
      cap.position.y = h + 0.12;
      const neon = new THREE.Mesh(
        new THREE.BoxGeometry(w + 0.22, 0.16, d + 0.22),
        this.sharedNeonMats[styleIdx % this.sharedNeonMats.length]
      );
      neon.position.y = h - 0.18;
      grp.add(cap, neon);
    } else {
      const cap = new THREE.Mesh(new THREE.BoxGeometry(w + 0.18, 0.28, d + 0.18), roofMat);
      cap.position.y = h + 0.14;
      grp.add(cap);
    }

    if (awningSide) {
      const awLen = awningSide === 'south' || awningSide === 'north' ? w * 0.86 : d * 0.86;
      const aw = new THREE.Mesh(
        new THREE.BoxGeometry(
          awningSide === 'south' || awningSide === 'north' ? awLen : 1.05,
          0.12,
          awningSide === 'south' || awningSide === 'north' ? 1.05 : awLen
        ),
        this.sharedAwningMats[styleIdx % this.sharedAwningMats.length]
      );
      if (awningSide === 'south') {
        aw.position.set(0, 1.85, d * 0.5 + 0.45);
        aw.rotation.x = 0.24;
      } else if (awningSide === 'north') {
        aw.position.set(0, 1.85, -d * 0.5 - 0.45);
        aw.rotation.x = -0.24;
      } else if (awningSide === 'east') {
        aw.position.set(w * 0.5 + 0.45, 1.85, 0);
        aw.rotation.z = -0.24;
      } else {
        aw.position.set(-w * 0.5 - 0.45, 1.85, 0);
        aw.rotation.z = 0.24;
      }
      const shopGlow = new THREE.Mesh(
        new THREE.BoxGeometry(
          awningSide === 'south' || awningSide === 'north' ? awLen * 0.82 : 0.1,
          1.35,
          awningSide === 'south' || awningSide === 'north' ? 0.1 : awLen * 0.82
        ),
        this.sharedShopGlowMat!
      );
      shopGlow.position.set(
        awningSide === 'east' ? w * 0.5 + 0.04 : awningSide === 'west' ? -w * 0.5 - 0.04 : 0,
        0.95,
        awningSide === 'south' ? d * 0.5 + 0.04 : awningSide === 'north' ? -d * 0.5 - 0.04 : 0
      );
      grp.add(aw, shopGlow);
    }

    grp.position.set(x, 0, z);
    this.scene.add(grp);
    this.streetFootprints.push({ x, z, hw: w * 0.5 + 0.4, hd: d * 0.5 + 0.4 });
  }

  /**
   * STAGE 1 SIGNATURE: Walk literally BETWEEN glowing city houses in the street canyon!
   * South-side houses are cozy 2-story cafés/shops (so the TV camera always sees pawns clearly),
   * while North-side & West-flank buildings rise higher to frame an unmistakable urban street canyon!
   */
  private buildStage1StreetCanyonHouses(): void {
    // 1. North wall of Main Street Canyon (right behind tiles 1–3, facing South!)
    this.addBuildingBlock(20.4, 9.5, 4.4, 4.2, 6.2, 1, 0, 'south'); // European café
    this.addBuildingBlock(15.5, 9.5, 4.6, 4.4, 7.6, 3, 1, 'south'); // Brick loft bakery
    this.addBuildingBlock(10.5, 9.5, 4.5, 4.2, 6.8, 1, 0, 'south'); // Sandstone townhouse

    // 2. South wall of Main Street Canyon (cozy low 2-story shops right in front so view stays clear!)
    this.addBuildingBlock(18.6, 22.0, 4.6, 3.8, 3.5, 3, 0, 'north');
    this.addBuildingBlock(13.6, 22.0, 4.6, 3.8, 3.2, 1, 2, 'north');
    this.addBuildingBlock(9.0, 22.0, 3.6, 3.6, 3.6, 5, 0, 'north');

    // 3. East backdrop framing the Start Market Square (Tile 0)
    this.addBuildingBlock(30.6, 16.0, 3.8, 8.8, 7.8, 1, 0, 'west');
    this.addBuildingBlock(26.4, 9.6, 4.6, 4.2, 6.5, 3, 1, 'south');

    // 4. Mid-City South buildings facing West Crossroads stub & Neon Alley
    this.addBuildingBlock(-1.4, 21.8, 4.6, 4.2, 3.8, 1, 0, 'north');
    this.addBuildingBlock(-6.6, 21.8, 4.6, 4.0, 3.6, 4, 2, 'north');
    this.addBuildingBlock(-11.8, 21.8, 4.6, 4.2, 3.9, 5, 1, 'north');
    this.addBuildingBlock(-17.2, 21.8, 4.8, 4.2, 4.2, 0, 2, 'north');
    // Flanking West of Sky-Lift Avenue
    this.addBuildingBlock(-25.4, 11.2, 4.4, 6.8, 7.4, 0, 1, 'east');
    this.addBuildingBlock(-25.4, 4.0, 4.2, 5.2, 8.6, 4, 2, 'east');

    // 5. Ornate European Cast-Iron Candelabra Streetlamps strictly along sidewalks!
    const poleMat = new THREE.MeshStandardMaterial({ color: '#1E293B', metalness: 0.78, roughness: 0.28 });
    const brassMat = new THREE.MeshStandardMaterial({ color: '#D97706', metalness: 0.85, roughness: 0.22 });
    const bulbMat = new THREE.MeshBasicMaterial({ color: '#FEF08A' });
    const warmMat = new THREE.MeshBasicMaterial({ color: '#FDE68A' });
    const addStreetlamp = (x: number, z: number, rotY = 0) => {
      const grp = new THREE.Group();
      // Stepped plinth base & brass collar
      const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, 0.56, 8), poleMat);
      plinth.position.y = 0.28;
      const collar = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.04, 6, 12).rotateX(Math.PI / 2), brassMat);
      collar.position.y = 0.58;
      // Fluted tapered column
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.11, 3.25, 8), poleMat);
      post.position.y = 1.98;
      const topCollar = collar.clone();
      topCollar.scale.setScalar(0.75);
      topCollar.position.y = 3.2;
      // Twin curved cross-arm bracket
      const arm = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.085, 0.085), poleMat);
      arm.position.y = 3.44;
      const braceL = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.055, 0.055), brassMat);
      braceL.position.set(-0.28, 3.26, 0);
      braceL.rotation.z = 0.55;
      const braceR = braceL.clone();
      braceR.position.x = 0.28;
      braceR.rotation.z = -0.55;
      // Three hexagonal Victorian lantern globes with pointed brass finials!
      const makeLantern = (lx: number, ly: number, sc = 1.0) => {
        const lg = new THREE.Group();
        const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.08, 0.12, 6), poleMat);
        cup.position.y = -0.18;
        const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.15, 0.34, 6), bulbMat);
        const core = new THREE.Mesh(new THREE.SphereGeometry(0.09, 6, 6), warmMat);
        const hat = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.22, 6), brassMat);
        hat.position.y = 0.26;
        const tip = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 6), brassMat);
        tip.position.y = 0.39;
        lg.add(cup, glass, core, hat, tip);
        lg.scale.setScalar(sc);
        lg.position.set(lx, ly, 0);
        return lg;
      };
      const pool = new THREE.Mesh(
        new THREE.CircleGeometry(1.95, 16),
        new THREE.MeshBasicMaterial({ color: '#FEF08A', transparent: true, opacity: 0.14, depthWrite: false })
      );
      pool.rotation.x = -Math.PI / 2;
      pool.position.y = 0.015;
      grp.add(
        plinth,
        collar,
        post,
        topCollar,
        arm,
        braceL,
        braceR,
        makeLantern(-0.62, 3.68, 0.88),
        makeLantern(0.62, 3.68, 0.88),
        makeLantern(0, 3.92, 1.02),
        pool
      );
      grp.position.set(x, 0.16, z);
      grp.rotation.y = rotY;
      this.scene.add(grp);
    };

    [18.0, 13.6, 9.2].forEach((lx) => {
      addStreetlamp(lx, 12.75, 0);
      addStreetlamp(lx, 19.25, 0);
    });
    [1.0, -4.2, -9.6, -14.8].forEach((lx) => {
      addStreetlamp(lx, 14.35, 0);
    });
    addStreetlamp(-22.45, 7.6, -Math.PI * 0.5);
    // Extra ornate candelabra lamps on Market Square, Central Plaza & Side Promenades!
    addStreetlamp(28.4, 12.8, -Math.PI * 0.5);
    addStreetlamp(28.4, 19.2, -Math.PI * 0.5);
    addStreetlamp(14.0, 24.8, 0);
    addStreetlamp(22.0, 24.8, 0);
    addStreetlamp(-10.0, 24.8, 0);
    addStreetlamp(-21.0, 24.8, 0);
    addStreetlamp(1.4, 21.8, -Math.PI * 0.5);
    addStreetlamp(8.1, 26.8, -Math.PI * 0.5);

    // Rich European Urban Props: Trash bins (Mülltonnen), dumpsters, hydrants, traffic lights,
    // mailboxes, Litfaßsäulen, info kiosks & parked curbside cars!
    this.buildUrbanStreetDetails();

    // 6. Cozy Market Stalls at East Market Square & West Crossroads
    this.addMarketStall(26.8, 0.08, 12.6, 0, -0.28);
    this.addMarketStall(24.4, 0.08, 20.6, 1, Math.PI);
    this.addMarketStall(20.4, 0.08, 20.6, 2, Math.PI);
    this.addMarketStall(-2.8, 0.08, 14.35, 3, 0);
    this.addMarketStall(-12.2, 0.08, 14.35, 0, 0);

    // 7. Crowd Safety Barriers tucked strictly along the sidewalks
    this.addBarrier(16.0, 0.16, 19.0, 2.8, 0);
    this.addBarrier(11.4, 0.16, 19.0, 2.8, 0);
    this.addBarrier(-7.2, 0.16, 14.1, 3.0, 0);
    this.addBarrier(-21.9, 0.16, 6.2, 2.8, -Math.PI * 0.5);

    // 8. Illuminated street trees & balloons at square corners
    [
      [28.0, 19.6, 0.95],
      [21.2, 12.5, 0.85],
      [7.8, 12.6, 0.85],
      [1.4, 19.0, 0.92],
      [-15.8, 14.35, 0.82],
      [-22.6, 14.2, 0.95],
    ].forEach(([tx, tz, sc], idx) =>
      this.addIlluminatedTree(tx, 0.08, tz, sc, idx % 2 === 0 ? '#15803D' : '#0F766E')
    );

    this.addBalloonCluster(21.8, 0.08, 18.8);
    this.addBalloonCluster(2.2, 0.08, 18.6);
    this.addBalloonCluster(-16.2, 0.08, 8.6);

    // 9. Welcome Street Arch framing the entrance to Stage 1's canyon!
    const archMat = new THREE.MeshStandardMaterial({
      color: '#38BDF8',
      emissive: '#0284C7',
      emissiveIntensity: 0.72,
      metalness: 0.7,
      roughness: 0.25,
    });
    const entryArch = new THREE.Mesh(new THREE.TorusGeometry(2.6, 0.18, 10, 28, Math.PI), archMat);
    entryArch.position.set(21.6, 0.1, 16.0);
    entryArch.rotation.y = Math.PI * 0.5;
    this.scene.add(entryArch);

    // 10. Glowing Vertical Neon Sign Blades (Leuchtreklamen) solidly bracketed INTO each building wall!
    const bracketMat = new THREE.MeshStandardMaterial({ color: '#334155', metalness: 0.82, roughness: 0.3 });
    const addNeonBlade = (
      x: number,
      y: number,
      z: number,
      texIdx: number,
      rotY = 0,
      mountDepth = 0.75
    ) => {
      const grp = new THREE.Group();
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(0.75, 2.25, 0.16),
        new THREE.MeshBasicMaterial({ map: this.neonBladeTex[texIdx % this.neonBladeTex.length] })
      );
      // Twin solid rear mounting struts running from the sign directly back INTO the wall (-z local)
      const strutTop = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, mountDepth), bracketMat);
      strutTop.position.set(0, 0.72, -mountDepth * 0.5 - 0.04);
      const strutBot = strutTop.clone();
      strutBot.position.y = -0.72;
      const flange = new THREE.Mesh(new THREE.BoxGeometry(0.38, 1.85, 0.1), bracketMat);
      flange.position.set(0, 0, -mountDepth - 0.04);
      grp.add(box, strutTop, strutBot, flange);
      grp.position.set(x, y, z);
      grp.rotation.y = rotY;
      this.scene.add(grp);
    };
    // North canyon facades (facing South +z)
    addNeonBlade(20.4, 4.3, 12.15, 0, 0, 0.6); // BÁR -> wall z=11.6
    addNeonBlade(15.5, 4.9, 12.25, 1, 0, 0.6); // BUÉK -> wall z=11.7
    addNeonBlade(10.5, 4.4, 12.15, 2, 0, 0.6); // KÁVÉ -> wall z=11.6
    addNeonBlade(26.4, 4.6, 12.25, 4, 0, 0.6); // PIAC -> wall z=11.7
    // East backdrop facade (facing West -x)
    addNeonBlade(28.15, 4.9, 16.0, 5, -Math.PI * 0.5, 0.6); // PARTY -> wall x=28.7
    // South mid-city facades (facing North -z)
    addNeonBlade(-1.4, 2.7, 19.15, 7, Math.PI, 0.6); // SÖR -> wall z=19.7
    addNeonBlade(-6.6, 2.8, 19.25, 3, Math.PI, 0.6); // DISZKÓ -> wall z=19.8
    addNeonBlade(-11.8, 2.8, 19.15, 6, Math.PI, 0.6); // ÉJFÉL -> wall z=19.7
    // West Sky-Lift facades (facing East +x)
    addNeonBlade(-22.65, 4.8, 11.2, 3, Math.PI * 0.5, 0.6); // DISZKÓ -> wall x=-23.2
    addNeonBlade(-22.75, 5.2, 4.5, 6, Math.PI * 0.5, 0.6); // ÉJFÉL -> wall x=-23.3

    // 11. Central Crossroads Plaza Countdown Monument & Side-Branch Attractions!
    const clockGrp = new THREE.Group();
    const plinth = new THREE.Mesh(
      new THREE.CylinderGeometry(0.75, 0.92, 1.0, 8),
      new THREE.MeshStandardMaterial({ color: '#1E293B', roughness: 0.4, metalness: 0.55 })
    );
    plinth.position.y = 0.5;
    const pillar = new THREE.Mesh(
      new THREE.BoxGeometry(0.65, 2.8, 0.65),
      new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.36, metalness: 0.62 })
    );
    pillar.position.y = 2.2;
    const clockRing = new THREE.Mesh(
      new THREE.CylinderGeometry(0.6, 0.6, 0.24, 20).rotateX(Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: '#FACC15', emissive: '#F59E0B', emissiveIntensity: 0.7 })
    );
    clockRing.position.y = 3.9;
    const clockFace = new THREE.Mesh(
      new THREE.CircleGeometry(0.5, 20),
      new THREE.MeshBasicMaterial({ color: '#FEF9C3', side: THREE.DoubleSide })
    );
    clockFace.position.set(0, 3.9, 0.14);
    const clockSpire = new THREE.Mesh(
      new THREE.ConeGeometry(0.28, 0.95, 8),
      new THREE.MeshStandardMaterial({ color: '#FACC15', metalness: 0.85, roughness: 0.18 })
    );
    clockSpire.position.y = 4.95;
    clockGrp.add(plinth, pillar, clockRing, clockFace, clockSpire);
    clockGrp.position.set(8.2, 0.16, 20.6); // Corner courtyard of Central Plaza (completely clear!)
    this.scene.add(clockGrp);

    // Side-branch Market Stalls, Trees, Benches & Outdoor Café Promenade!
    this.addMarketStall(12.2, 0.1, 27.6, 1, Math.PI); // South Café Promenade stalls
    this.addMarketStall(23.8, 0.1, 27.6, 3, Math.PI);
    this.addMarketStall(-12.2, 0.1, 27.6, 0, Math.PI); // West Party Side-Plaza stalls
    this.addMarketStall(-21.6, 0.1, 27.6, 2, Math.PI);
    this.addMarketStall(-26.8, 0.1, 22.8, 1, Math.PI * 0.5); // West Sky-Lift courtyard kiosk

    // DJ Kiosk booth on the West Party Side-Plaza!
    const djBooth = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, 1.05, 1.1),
      new THREE.MeshStandardMaterial({ color: '#1E1B4B', emissive: '#38BDF8', emissiveIntensity: 0.65 })
    );
    djBooth.position.set(-16.8, 0.62, 27.2);
    this.scene.add(djBooth);
    const djArch = new THREE.Mesh(
      new THREE.TorusGeometry(1.75, 0.13, 8, 22, Math.PI),
      new THREE.MeshBasicMaterial({ color: '#E879F9' })
    );
    djArch.position.set(-16.8, 0.1, 27.4);
    this.scene.add(djArch);

    // Illuminated trees & balloon bouquets along the new side-branch plazas
    [
      [10.2, 25.4, 0.88],
      [25.8, 25.2, 0.92],
      [-7.8, 25.2, 0.92],
      [-23.8, 25.0, 0.88],
      [29.0, 12.2, 0.84],
      [-26.2, 17.6, 0.84],
    ].forEach(([tx, tz, sc], idx) =>
      this.addIlluminatedTree(tx, 0.1, tz, sc, idx % 2 === 0 ? '#15803D' : '#0F766E')
    );
    this.addBalloonCluster(15.2, 0.1, 27.2);
    this.addBalloonCluster(-14.0, 0.1, 27.4);
    this.addBalloonCluster(8.4, 0.16, 19.2);

    // Park benches along Central Plaza, Side Promenades & Ünnepi tér!
    const addBench = (x: number, y: number, z: number, rotY = 0) => {
      const grp = new THREE.Group();
      const wood = new THREE.MeshStandardMaterial({ color: '#78350F', roughness: 0.8 });
      const iron = new THREE.MeshStandardMaterial({ color: '#1E293B', metalness: 0.72 });
      const seat = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.09, 0.45), wood);
      seat.position.y = 0.42;
      const back = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.42, 0.08), wood);
      back.position.set(0, 0.65, -0.2);
      const l1 = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.42, 0.42), iron);
      l1.position.set(-0.55, 0.21, 0);
      const l2 = l1.clone();
      l2.position.x = 0.55;
      grp.add(seat, back, l1, l2);
      grp.position.set(x, y, z);
      grp.rotation.y = rotY;
      this.scene.add(grp);
    };
    addBench(18.0, 0.1, 25.2, 0);
    addBench(21.2, 0.1, 25.2, 0);
    addBench(-11.0, 0.1, 25.2, 0);
    addBench(28.2, 0.1, 18.8, -Math.PI * 0.5);
    addBench(1.2, 0.16, 22.8, Math.PI * 0.5);
    addBench(8.2, 0.16, 22.8, -Math.PI * 0.5);
    addBench(-12.2, PLAZA_TOP_Y, -9.8, Math.PI * 0.5);
    addBench(8.2, PLAZA_TOP_Y, -7.2, -Math.PI * 0.5);

    // Instanced glowing café bistro tables on South Café Promenade & West Party Side-Plaza!
    const tableSpots: Array<[number, number]> = [
      [15.2, 25.8], [16.8, 25.8], [19.4, 26.2], [21.0, 26.2],
      [16.0, 27.6], [19.8, 27.6], [-8.8, 26.4], [-10.4, 27.2],
      [-18.8, 25.8], [-20.2, 26.6],
    ];
    const tblTops = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.46, 0.46, 0.08, 12),
      new THREE.MeshStandardMaterial({ color: '#E2E8F0', roughness: 0.35 }),
      tableSpots.length
    );
    const tblLegs = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.06, 0.14, 0.72, 8),
      new THREE.MeshStandardMaterial({ color: '#1E293B', metalness: 0.7 }),
      tableSpots.length
    );
    const tblCandles = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.08, 6, 6),
      new THREE.MeshBasicMaterial({ color: '#FEF08A' }),
      tableSpots.length
    );
    tableSpots.forEach(([tx, tz], i) => {
      _mat4.makeTranslation(tx, 0.82, tz);
      tblTops.setMatrixAt(i, _mat4);
      _mat4.makeTranslation(tx, 0.46, tz);
      tblLegs.setMatrixAt(i, _mat4);
      _mat4.makeTranslation(tx, 0.94, tz);
      tblCandles.setMatrixAt(i, _mat4);
    });
    tblTops.instanceMatrix.needsUpdate = true;
    tblLegs.instanceMatrix.needsUpdate = true;
    tblCandles.instanceMatrix.needsUpdate = true;
    this.scene.add(tblTops, tblLegs, tblCandles);

    // Instanced illuminated bollards framing Central Plaza & Market Square corners!
    const bollardCoords: Array<[number, number]> = [
      [20.2, 19.2], [20.2, 12.8], [7.8, 13.0], [7.8, 19.0],
      [1.8, 13.0], [1.8, 19.0], [-16.6, 13.9], [-21.8, 8.8],
      [10.0, 28.9], [16.0, 28.9], [22.0, 28.9], [-10.0, 28.9], [-16.0, 28.9], [-22.0, 28.9],
    ];
    const bPosts = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.11, 0.13, 0.78, 8),
      new THREE.MeshStandardMaterial({ color: '#334155', metalness: 0.75, roughness: 0.3 }),
      bollardCoords.length
    );
    const bCaps = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.115, 0.115, 0.14, 8),
      new THREE.MeshBasicMaterial({ color: '#38BDF8' }),
      bollardCoords.length
    );
    bollardCoords.forEach(([bx, bz], i) => {
      _mat4.makeTranslation(bx, 0.49, bz);
      bPosts.setMatrixAt(i, _mat4);
      _mat4.makeTranslation(bx, 0.92, bz);
      bCaps.setMatrixAt(i, _mat4);
    });
    bPosts.instanceMatrix.needsUpdate = true;
    bCaps.instanceMatrix.needsUpdate = true;
    this.scene.add(bPosts, bCaps);
  }

  /**
   * STAGE 2 SIGNATURE: Soaring Glass Escalator Ascent + 12 distinct skyscraper towers!
   * Every rooftop prop sits on a side wing or corner so it NEVER clips the tile disc or pawns.
   */
  private buildStage2RooftopTowers(): void {
    // 1. Proper illuminated Glass Sky-Lift / Escalator Ramp connecting Tile 11 -> Tile 12!
    const a = SILVESTER_TILES[11];
    const b = SILVESTER_TILES[12];
    const startV = new THREE.Vector3(a.x, a.y + 0.12, a.z);
    const endV = new THREE.Vector3(b.x, b.y + 0.05, b.z);
    const dir = endV.clone().sub(startV);
    const len = dir.length();
    const mid = startV.clone().add(endV).multiplyScalar(0.5);

    const trussMat = new THREE.MeshStandardMaterial({
      color: '#38BDF8',
      emissive: '#0284C7',
      emissiveIntensity: 0.65,
      metalness: 0.75,
      roughness: 0.22,
    });
    const ramp = new THREE.Mesh(
      new THREE.BoxGeometry(1.75, 0.22, len),
      new THREE.MeshStandardMaterial({ color: '#1E293B', roughness: 0.35, metalness: 0.6 })
    );
    ramp.position.copy(mid);
    ramp.lookAt(endV);
    const railL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.55, len), trussMat);
    railL.position.set(-0.88, 0.35, 0);
    const railR = railL.clone();
    railR.position.x = 0.88;
    ramp.add(railL, railR);
    this.scene.add(ramp);

    // Tall vertical illuminated elevator tower supporting the escalator landing!
    const liftTower = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, b.y + 1.2, 2.6),
      new THREE.MeshStandardMaterial({
        color: '#0EA5E9',
        emissive: '#0369A1',
        emissiveIntensity: 0.5,
        transparent: true,
        opacity: 0.42,
        roughness: 0.14,
      })
    );
    liftTower.position.set(b.x, (b.y + 1.2) * 0.5, b.z + 2.75);
    this.scene.add(liftTower);
    const portalArch = new THREE.Mesh(
      new THREE.TorusGeometry(1.55, 0.15, 10, 26, Math.PI),
      new THREE.MeshStandardMaterial({ color: '#C084FC', emissive: '#9333EA', emissiveIntensity: 0.85 })
    );
    portalArch.position.set(b.x, b.y + 0.05, b.z + 1.35);
    this.scene.add(portalArch);

    // 2. All 12 Rooftop Skyscraper Towers (tiles 12–23)
    const rooftopTiles = SILVESTER_TILES.slice(12, 24);
    rooftopTiles.forEach((t, idx) => {
      const tex = this.facadeTex[(idx + 1) % this.facadeTex.length];
      const towerMat = new THREE.MeshStandardMaterial({
        map: tex,
        emissiveMap: tex,
        emissive: new THREE.Color('#FFFFFF'),
        emissiveIntensity: 0.62,
        roughness: 0.4,
        metalness: 0.38,
      });
      const bw = 3.6 + (idx % 3) * 0.45;
      const bd = 3.5 + ((idx + 1) % 3) * 0.42;

      // Ground lobby podium
      const podium = new THREE.Mesh(
        new THREE.BoxGeometry(bw + 0.7, 1.4, bd + 0.7),
        new THREE.MeshStandardMaterial({ color: '#1E293B', roughness: 0.52, metalness: 0.32 })
      );
      podium.position.set(t.x, 0.7, t.z);
      podium.receiveShadow = true;
      this.scene.add(podium);

      // Main skyscraper shaft (top EXACTLY at t.y - 0.14, roof deck slab fills [t.y - 0.14, t.y]!)
      const shaftH = t.y - 0.14;
      const shaft = new THREE.Mesh(new THREE.BoxGeometry(bw, shaftH, bd), towerMat);
      shaft.position.set(t.x, shaftH * 0.5, t.z);
      shaft.castShadow = !this.isSoftwareGl;
      shaft.receiveShadow = true;
      this.scene.add(shaft);

      // Crisp dark slate roof deck slab (top EXACTLY at t.y!)
      const deck = new THREE.Mesh(
        new THREE.BoxGeometry(bw + 0.24, 0.14, bd + 0.24),
        new THREE.MeshStandardMaterial({ color: '#222842', roughness: 0.58, metalness: 0.32 })
      );
      deck.position.set(t.x, t.y - 0.07, t.z);
      deck.receiveShadow = true;
      this.scene.add(deck);

      // Glowing purple/cyan rooftop neon edge trim (sits just BELOW deck top!)
      const trimCol = idx % 2 === 0 ? '#C084FC' : '#38BDF8';
      const trim = new THREE.Mesh(
        new THREE.BoxGeometry(bw + 0.32, 0.14, bd + 0.32),
        new THREE.MeshBasicMaterial({ color: trimCol })
      );
      trim.position.set(t.x, t.y - 0.2, t.z);
      this.scene.add(trim);

      this.streetFootprints.push({ x: t.x, z: t.z, hw: bw * 0.5 + 0.6, hd: bd * 0.5 + 0.6 });

      // Unique rooftop side landmarks (always offset cleanly OUTSIDE the tile disc radius!)
      if (t.index === 15) {
        // Extended Helipad wing directly north of Tower 15 so the full 'H' is clearly visible!
        const wing = new THREE.Mesh(
          new THREE.BoxGeometry(3.2, 0.22, 3.0),
          new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.55 })
        );
        wing.position.set(t.x, t.y - 0.12, t.z - 3.15);
        this.scene.add(wing);
        const heli = new THREE.Mesh(
          new THREE.PlaneGeometry(2.7, 2.7),
          new THREE.MeshBasicMaterial({ map: this.helipadTex })
        );
        heli.rotation.x = -Math.PI / 2;
        heli.position.set(t.x, t.y + 0.01, t.z - 3.15);
        this.scene.add(heli);
      } else if (t.index === 16) {
        // Rooftop Garden perimeter trees on north-west & north-east corners
        this.addIlluminatedTree(t.x - 1.45, t.y, t.z - 1.45, 0.62, '#10B981');
        this.addIlluminatedTree(t.x + 1.45, t.y, t.z - 1.45, 0.58, '#059669');
      } else if (t.index === 18) {
        // Dedicated South DJ Sky Lounge balcony wing!
        const loungeDeck = new THREE.Mesh(
          new THREE.BoxGeometry(3.8, 0.22, 2.6),
          new THREE.MeshStandardMaterial({ color: '#312E81', roughness: 0.4, metalness: 0.4 })
        );
        loungeDeck.position.set(t.x, t.y - 0.12, t.z + 2.9);
        this.scene.add(loungeDeck);
        const booth = new THREE.Mesh(
          new THREE.BoxGeometry(1.5, 0.68, 0.65),
          new THREE.MeshStandardMaterial({ color: '#1E1B4B', emissive: '#E879F9', emissiveIntensity: 0.72 })
        );
        booth.position.set(t.x, t.y + 0.34, t.z + 3.6);
        this.scene.add(booth);
        this.addCrowdCluster(t.x, t.y, t.z + 2.5, 6, 1.15);
      } else if (t.index === 19) {
        // Wooden Water Tower perched on an exterior corner frame!
        const wt = new THREE.Group();
        const lMat = new THREE.MeshStandardMaterial({ color: '#475569', metalness: 0.6, roughness: 0.45 });
        for (let lx = -0.32; lx <= 0.32; lx += 0.64) {
          for (let lz = -0.32; lz <= 0.32; lz += 0.64) {
            const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.9, 6), lMat);
            leg.position.set(lx, 0.45, lz);
            wt.add(leg);
          }
        }
        const tank = new THREE.Mesh(
          new THREE.CylinderGeometry(0.52, 0.52, 0.95, 12),
          new THREE.MeshStandardMaterial({ color: '#78350F', roughness: 0.85 })
        );
        tank.position.y = 1.32;
        const cone = new THREE.Mesh(
          new THREE.ConeGeometry(0.6, 0.48, 12),
          new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.6 })
        );
        cone.position.y = 2.02;
        wt.add(tank, cone);
        wt.position.set(t.x + 1.5, t.y, t.z + 1.45);
        this.scene.add(wt);
      } else if (t.index === 21) {
        // Giant Rooftop LED Billboard ("BUÉK!") firmly bolted on the East edge of Tower 21's roof!
        this.addBillboard(t.x + 1.55, t.y + 1.45, t.z, 3.8, 1.55, 0, -Math.PI * 0.5, t.y);
      } else if (idx % 3 === 1) {
        // Aviation antenna + blinking red beacon on outer corner
        const ant = new THREE.Mesh(
          new THREE.CylinderGeometry(0.045, 0.075, 2.3, 6),
          new THREE.MeshStandardMaterial({ color: '#94A3B8', metalness: 0.72, roughness: 0.3 })
        );
        ant.position.set(t.x + bw * 0.4, t.y + 1.15, t.z - bd * 0.4);
        const beacon = new THREE.Mesh(
          new THREE.SphereGeometry(0.16, 8, 8),
          new THREE.MeshBasicMaterial({ color: '#F43F5E' })
        );
        beacon.position.set(t.x + bw * 0.4, t.y + 2.34, t.z - bd * 0.4);
        this.beaconMeshes.push(beacon);
        this.scene.add(ant, beacon);
      }
    });
  }

  /**
   * STAGE 3 SIGNATURE: Grand Elevated Festive Plaza („Ünnepi tér“).
   * Single clean deck top strictly at PLAZA_TOP_Y (9.40) so zero strips or tiles get buried!
   */
  private buildStage3FestivalPlaza(): void {
    const plazaW = 28.0;
    const plazaD = 15.6;
    const centerX = -3.4;
    const centerZ = -10.8;

    const base = new THREE.Mesh(
      new THREE.BoxGeometry(plazaW, PLAZA_TOP_Y - 0.24, plazaD),
      new THREE.MeshStandardMaterial({
        map: this.facadeTex[2],
        emissiveMap: this.facadeTex[2],
        emissive: new THREE.Color('#FDE68A'),
        emissiveIntensity: 0.48,
        roughness: 0.42,
        metalness: 0.34,
      })
    );
    base.position.set(centerX, (PLAZA_TOP_Y - 0.24) * 0.5, centerZ);
    base.castShadow = !this.isSoftwareGl;
    base.receiveShadow = true;
    this.scene.add(base);

    // Top deck slab fills [PLAZA_TOP_Y - 0.24, PLAZA_TOP_Y] — exact top = 9.40!
    const deck = new THREE.Mesh(
      new THREE.BoxGeometry(plazaW + 0.6, 0.24, plazaD + 0.6),
      new THREE.MeshStandardMaterial({
        map: this.plazaPavingTex,
        roughness: 0.38,
        metalness: 0.34,
      })
    );
    deck.position.set(centerX, PLAZA_TOP_Y - 0.12, centerZ);
    deck.receiveShadow = true;
    this.scene.add(deck);

    this.streetFootprints.push({ x: centerX, z: centerZ, hw: plazaW * 0.5 + 1.2, hd: plazaD * 0.5 + 1.2 });

    // Golden balustrade rim around plaza perimeter
    const rimMat = new THREE.MeshStandardMaterial({
      color: '#FACC15',
      emissive: '#F59E0B',
      emissiveIntensity: 0.9,
      metalness: 0.65,
      roughness: 0.24,
    });
    const rimN = new THREE.Mesh(new THREE.BoxGeometry(plazaW + 0.8, 0.26, 0.26), rimMat);
    rimN.position.set(centerX, PLAZA_TOP_Y + 0.13, centerZ - plazaD * 0.5 - 0.22);
    const rimS = rimN.clone();
    rimS.position.z = centerZ + plazaD * 0.5 + 0.22;
    const rimE = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.26, plazaD + 0.8), rimMat);
    rimE.position.set(centerX + plazaW * 0.5 + 0.22, PLAZA_TOP_Y + 0.13, centerZ);
    const rimW = rimE.clone();
    rimW.position.x = centerX - plazaW * 0.5 - 0.22;
    this.scene.add(rimN, rimS, rimE, rimW);

    // Plaza East Welcome Arch over Tile 24 ("TÉR")!
    const t24 = SILVESTER_TILES[24];
    const wArch = new THREE.Mesh(new THREE.TorusGeometry(2.1, 0.18, 10, 28, Math.PI), rimMat);
    wArch.position.set(t24.x + 1.9, PLAZA_TOP_Y + 0.04, t24.z);
    wArch.rotation.y = Math.PI * 0.5;
    this.scene.add(wArch);

    // Red-carpet grand staircase leading from Tile 33 (9.40) -> 34 (9.90) -> 35 Main Stage (10.40)!
    const stepMat = new THREE.MeshStandardMaterial({ color: '#DC2626', roughness: 0.68 });
    const stageMat = new THREE.MeshStandardMaterial({
      color: '#4C1D95',
      emissive: '#6D28D9',
      emissiveIntensity: 0.35,
      metalness: 0.52,
      roughness: 0.32,
    });
    const t34 = SILVESTER_TILES[34];
    const t35 = SILVESTER_TILES[35];

    const stepLanding = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.5, 2.7), stageMat);
    stepLanding.position.set(t34.x, PLAZA_TOP_Y + 0.25, t34.z);
    const carpet34 = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.04, 2.6), stepMat);
    carpet34.position.set(t34.x, SILVESTER_SURFACE.STAGE_STEP_Y + 0.02, t34.z);
    this.scene.add(stepLanding, carpet34);

    const stagePodium = new THREE.Mesh(new THREE.CylinderGeometry(2.9, 3.2, 1.0, 28), stageMat);
    stagePodium.position.set(t35.x, PLAZA_TOP_Y + 0.5, t35.z);
    this.scene.add(stagePodium);

    // Giant Golden Countdown Arch directly behind Tile 35!
    const mainArch = new THREE.Mesh(new THREE.TorusGeometry(3.4, 0.3, 12, 36, Math.PI), rimMat);
    mainArch.position.set(t35.x, SILVESTER_SURFACE.STAGE_TOP_Y + 0.15, t35.z - 2.15);
    this.scene.add(mainArch);
    const crownSign = new THREE.Mesh(
      new THREE.PlaneGeometry(4.2, 1.45),
      new THREE.MeshBasicMaterial({ map: this.billboardTex[1], side: THREE.DoubleSide })
    );
    crownSign.position.set(t35.x, SILVESTER_SURFACE.STAGE_TOP_Y + 4.0, t35.z - 2.15);
    // Solid golden support struts bolting the crownSign down into the arch!
    const strutL = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 1.25, 8), rimMat);
    strutL.position.set(t35.x - 1.5, SILVESTER_SURFACE.STAGE_TOP_Y + 3.05, t35.z - 2.15);
    const strutR = strutL.clone();
    strutR.position.x = t35.x + 1.5;
    this.scene.add(crownSign, strutL, strutR);

    // Musical Illuminated Fountain cleanly in the wide open center (-5.4, 9.40, -10.8)!
    const fBase = new THREE.Mesh(
      new THREE.CylinderGeometry(2.05, 2.25, 0.5, 24),
      new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.3, metalness: 0.55 })
    );
    fBase.position.set(-5.4, PLAZA_TOP_Y + 0.25, -10.8);
    const fCore = new THREE.Mesh(
      new THREE.CylinderGeometry(0.4, 0.62, 1.3, 14),
      new THREE.MeshStandardMaterial({ color: '#FACC15', metalness: 0.85, roughness: 0.18 })
    );
    fCore.position.set(-5.4, PLAZA_TOP_Y + 0.95, -10.8);
    const fRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.4, 0.085, 8, 28).rotateX(Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: '#38BDF8', transparent: true, opacity: 0.92 })
    );
    fRing.position.set(-5.4, PLAZA_TOP_Y + 0.56, -10.8);
    this.fountainRings.push(fRing);
    this.scene.add(fBase, fCore, fRing);

    // 4 Sweeping Volumetric Party Spotlights
    const beamColors = ['#FDE047', '#38BDF8', '#E879F9', '#2DD4BF'];
    [
      [9.2, -17.2],
      [-15.8, -17.2],
      [8.5, -4.4],
      [-15.6, -4.4],
    ].forEach(([bx, bz], idx) => {
      const geo = new THREE.ConeGeometry(1.8, 28, 16, 1, true);
      geo.translate(0, 14, 0);
      const beam = new THREE.Mesh(
        geo,
        new THREE.MeshBasicMaterial({
          color: beamColors[idx % beamColors.length],
          transparent: true,
          opacity: 0.16,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      beam.position.set(bx, PLAZA_TOP_Y + 0.1, bz);
      this.spotlightBeams.push(beam);
      this.scene.add(beam);
    });

    // 6 Rocket Launch Racks cleanly placed around the plaza rim!
    const rackCoords: Array<[number, number]> = [
      [8.6, -17.6],
      [3.4, -18.0],
      [-1.8, -18.0],
      [-7.4, -17.8],
      [-12.8, -16.8],
      [-16.2, -12.6],
    ];
    const rackMat = new THREE.MeshStandardMaterial({ color: '#DC2626', roughness: 0.36, metalness: 0.45 });
    const tipMat = new THREE.MeshStandardMaterial({ color: '#FDE047', emissive: '#F59E0B', emissiveIntensity: 0.85 });

    rackCoords.forEach(([rx, rz]) => {
      const rack = new THREE.Group();
      const rb = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.36, 0.9), rackMat);
      rb.position.y = 0.18;
      rack.add(rb);
      for (let i = -1; i <= 1; i++) {
        const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 1.2, 8), rackMat);
        tube.position.set(i * 0.4, 0.76, 0);
        const tip = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.44, 8), tipMat);
        tip.position.set(i * 0.4, 1.54, 0);
        rack.add(tube, tip);
      }
      rack.position.set(rx, PLAZA_TOP_Y, rz);
      this.scene.add(rack);
      this.launchPads.push(new THREE.Vector3(rx, PLAZA_TOP_Y + 1.65, rz));
    });

    // Perimeter festive stalls, trees & balloon clusters cleanly clear of tiles!
    this.addMarketStall(8.6, PLAZA_TOP_Y, -9.8, 0, -Math.PI * 0.5);
    this.addMarketStall(-16.0, PLAZA_TOP_Y, -7.2, 2, Math.PI * 0.5);
    this.addIlluminatedTree(9.0, PLAZA_TOP_Y, -5.6, 0.88, '#10B981');
    this.addIlluminatedTree(-15.6, PLAZA_TOP_Y, -4.6, 0.88, '#059669');
    this.addIlluminatedTree(6.8, PLAZA_TOP_Y, -17.2, 0.85, '#10B981');
    this.addBalloonCluster(t35.x + 3.6, PLAZA_TOP_Y, t35.z + 0.6);
    this.addBalloonCluster(t35.x - 3.4, PLAZA_TOP_Y, t35.z + 0.6);
    this.addBalloonCluster(-10.0, PLAZA_TOP_Y, -9.8);
  }

  /**
   * Single unified pass for ALL 35 connecting paths/skybridges + ALL 36 playable tiles!
   * Strictly elevated ABOVE decks so ZERO strips or pedestals ever clip or disappear.
   */
  private buildCleanPathwaysAndTiles(): void {
    // 1. Connecting path strips / skybridges (skip 11->12 since Stage 2 builds the glass escalator!)
    for (let i = 0; i < SILVESTER_TILES.length - 1; i++) {
      if (i === 11) continue;
      const a = SILVESTER_TILES[i];
      const b = SILVESTER_TILES[i + 1];

      // Sit strictly 0.08 ABOVE deck top on streets & plaza so zero Z-fighting!
      const ay = a.stage === 'rooftops' ? a.y + 0.06 : a.y + 0.08;
      const by = b.stage === 'rooftops' ? b.y + 0.06 : b.y + 0.08;
      const startV = new THREE.Vector3(a.x, ay, a.z);
      const endV = new THREE.Vector3(b.x, by, b.z);
      const len = Math.max(0.2, startV.distanceTo(endV) - 1.5);
      const mid = startV.clone().add(endV).multiplyScalar(0.5);

      const stripCol =
        b.stage === 'streets'
          ? '#38BDF8'
          : b.stage === 'rooftops'
            ? '#C084FC'
            : '#FACC15';

      const isBridge = b.stage === 'rooftops' || (a.stage === 'rooftops' && b.stage === 'plaza');
      const deck = new THREE.Mesh(
        new THREE.BoxGeometry(isBridge ? 1.15 : 0.78, isBridge ? 0.14 : 0.07, len),
        new THREE.MeshStandardMaterial({
          color: '#1E293B',
          emissive: stripCol,
          emissiveIntensity: i === 23 ? 0.92 : isBridge ? 0.56 : 0.68,
          roughness: 0.32,
          metalness: 0.5,
        })
      );
      deck.position.copy(mid);
      deck.lookAt(endV);
      this.scene.add(deck);

      if (isBridge) {
        const railMat = new THREE.MeshBasicMaterial({
          color: stripCol,
          transparent: true,
          opacity: 0.72,
        });
        const rL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.42, len), railMat);
        rL.position.set(-0.56, 0.25, 0);
        const rR = rL.clone();
        rR.position.x = 0.56;
        deck.add(rL, rR);
      }
    }

    // 2. All 36 Playable Disc Tiles flush on their exact surface y!
    SILVESTER_TILES.forEach((t) => {
      const meta = TILE_META[t.type];
      const discLabel =
        t.label ?? (t.index === 0 ? 'RAJT' : t.index === 35 ? '00:00' : String(t.index));
      const discTex = createTileDiscTexture(discLabel, meta.fill, meta.text, this.maxAniso);
      this.disposables.push(discTex);
      const radius = t.type === 'start' || t.type === 'goal' ? 1.48 : 1.06;

      const pedestal = new THREE.Mesh(
        new THREE.CylinderGeometry(radius, radius * 1.06, PED_H, 24),
        new THREE.MeshStandardMaterial({
          color: t.stage === 'plaza' ? '#F59E0B' : t.stage === 'rooftops' ? '#9333EA' : '#0284C7',
          roughness: 0.3,
          metalness: 0.56,
        })
      );
      pedestal.position.set(t.x, t.y + PED_H * 0.5, t.z);
      pedestal.castShadow = !this.isSoftwareGl;
      pedestal.receiveShadow = true;
      this.scene.add(pedestal);

      const top = new THREE.Mesh(
        new THREE.CircleGeometry(radius * 0.92, 24),
        new THREE.MeshStandardMaterial({
          map: discTex,
          roughness: 0.36,
          emissive: meta.ring,
          emissiveIntensity: t.type === 'goal' ? 0.5 : 0.18,
        })
      );
      top.rotation.x = -Math.PI / 2;
      top.position.set(t.x, t.y + DISC_Y, t.z);
      this.scene.add(top);

      // Highlight stage-start medallions (0, 12, 24)
      if (t.index === 0 || t.index === 12 || t.index === 24) {
        const sRing = new THREE.Mesh(
          new THREE.TorusGeometry(radius + 0.22, 0.095, 8, 28).rotateX(Math.PI / 2),
          new THREE.MeshBasicMaterial({
            color: t.index === 0 ? '#38BDF8' : t.index === 12 ? '#C084FC' : '#FACC15',
          })
        );
        sRing.position.set(t.x, t.y + 0.16, t.z);
        this.scene.add(sRing);
      }
    });
  }

  private isFootprintBlocked(x: number, z: number, pad: number): boolean {
    for (const f of this.streetFootprints) {
      if (Math.abs(x - f.x) < f.hw + pad && Math.abs(z - f.z) < f.hd + pad) return true;
    }
    return false;
  }

  private buildUrbanStreetDetails(): void {
    // 1. Instanced European Street Trash Bins (Mülltonnen) along sidewalks, plazas & Ünnepi tér!
    const binSpots: Array<[number, number, number]> = [
      // Main Street Canyon & Market Square
      [20.8, 0.16, 12.8], [16.8, 0.16, 12.8], [11.2, 0.16, 12.8],
      [19.2, 0.16, 19.3], [14.8, 0.16, 19.3], [10.4, 0.16, 19.3],
      [27.6, 0.1, 13.6], [27.6, 0.1, 19.8], [22.2, 0.16, 21.0],
      // Central Crossroads & West Neon Alley
      [8.2, 0.16, 18.8], [1.4, 0.16, 18.8], [1.4, 0.16, 25.4], [8.2, 0.16, 25.4],
      [-0.8, 0.16, 14.35], [-5.6, 0.16, 14.35], [-10.8, 0.16, 14.35], [-15.8, 0.16, 14.35],
      [-1.8, 0.16, 8.05], [-7.4, 0.16, 8.05], [-13.0, 0.16, 8.05], [-22.45, 0.16, 8.6],
      // Side-branch Promenades (South Café & West Party)
      [12.0, 0.1, 25.2], [17.2, 0.1, 24.8], [22.8, 0.1, 25.2],
      [-9.4, 0.1, 25.0], [-14.2, 0.1, 24.8], [-22.6, 0.1, 25.0], [-25.4, 0.1, 21.6],
      // Ünnepi tér Festival Square trash bins!
      [-9.6, PLAZA_TOP_Y, -6.2], [-15.2, PLAZA_TOP_Y, -10.8], [7.8, PLAZA_TOP_Y, -11.4],
      [5.4, PLAZA_TOP_Y, -16.8], [-11.8, PLAZA_TOP_Y, -16.8], [8.8, PLAZA_TOP_Y, -6.2],
    ];
    const binBody = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.2, 0.17, 0.64, 8),
      new THREE.MeshStandardMaterial({ color: '#065F46', roughness: 0.48, metalness: 0.32 }),
      binSpots.length
    );
    const binLid = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.21, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.5),
      new THREE.MeshStandardMaterial({ color: '#1E293B', roughness: 0.38, metalness: 0.65 }),
      binSpots.length
    );
    binSpots.forEach(([bx, by, bz], i) => {
      _mat4.makeTranslation(bx, by + 0.32, bz);
      binBody.setMatrixAt(i, _mat4);
      _mat4.makeTranslation(bx, by + 0.64, bz);
      binLid.setMatrixAt(i, _mat4);
    });
    binBody.instanceMatrix.needsUpdate = true;
    binLid.instanceMatrix.needsUpdate = true;
    this.scene.add(binBody, binLid);

    // 2. Large Rolling Alley Dumpsters (Großmüllcontainer) tucked neatly beside building alleys!
    const dumpMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.55, metalness: 0.45 });
    const dumpLidMat = new THREE.MeshStandardMaterial({ color: '#15803D', roughness: 0.48 });
    [
      [29.2, 0.08, 10.6, 0],
      [24.0, 0.08, 22.8, Math.PI * 0.5],
      [-23.6, 0.08, 14.6, Math.PI * 0.5],
      [-27.8, 0.08, 8.6, 0],
      [1.2, 0.08, 28.6, 0],
    ].forEach(([dx, dy, dz, rot]) => {
      const dGrp = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.78, 0.72), dumpMat);
      body.position.y = 0.46;
      const lid = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.14, 0.76), dumpLidMat);
      lid.position.y = 0.89;
      dGrp.add(body, lid);
      dGrp.position.set(dx, dy, dz);
      dGrp.rotation.y = rot;
      this.scene.add(dGrp);
    });

    // 3. Instanced Red Fire Hydrants along curbs!
    const hydrantSpots: Array<[number, number]> = [
      [19.6, 13.0], [11.6, 19.0], [2.0, 14.2], [-4.8, 14.2],
      [-14.2, 14.2], [-22.2, 10.4], [8.2, 19.2], [20.6, 21.0],
      [-16.2, 19.2], [-8.0, 19.2],
    ];
    const hMat = new THREE.MeshStandardMaterial({ color: '#DC2626', roughness: 0.34, metalness: 0.42 });
    const hMeshes = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.11, 0.15, 0.62, 8), hMat, hydrantSpots.length);
    hydrantSpots.forEach(([hx, hz], i) => {
      _mat4.makeTranslation(hx, 0.47, hz);
      hMeshes.setMatrixAt(i, _mat4);
    });
    hMeshes.instanceMatrix.needsUpdate = true;
    this.scene.add(hMeshes);

    // 4. Glowing Traffic Lights (Ampeln) at Crossroads & Inner Ring Corners!
    const addTrafficLight = (x: number, z: number, rotY = 0) => {
      const grp = new THREE.Group();
      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.065, 0.085, 3.6, 6),
        new THREE.MeshStandardMaterial({ color: '#1F2937', metalness: 0.75 })
      );
      pole.position.y = 1.8;
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(0.32, 0.96, 0.28),
        new THREE.MeshStandardMaterial({ color: '#0F172A', roughness: 0.4 })
      );
      box.position.y = 3.2;
      const r = new THREE.Mesh(new THREE.CircleGeometry(0.1, 10), new THREE.MeshBasicMaterial({ color: '#EF4444' }));
      r.position.set(0, 3.48, 0.15);
      const y = new THREE.Mesh(new THREE.CircleGeometry(0.1, 10), new THREE.MeshBasicMaterial({ color: '#FACC15' }));
      y.position.set(0, 3.2, 0.15);
      const g = new THREE.Mesh(new THREE.CircleGeometry(0.1, 10), new THREE.MeshBasicMaterial({ color: '#22C55E' }));
      g.position.set(0, 2.92, 0.15);
      grp.add(pole, box, r, y, g);
      grp.position.set(x, 0.16, z);
      grp.rotation.y = rotY;
      this.scene.add(grp);
    };
    addTrafficLight(7.6, 13.1, 0);
    addTrafficLight(1.9, 18.9, Math.PI);
    addTrafficLight(-16.4, 14.0, Math.PI * 0.5);
    addTrafficLight(-22.2, 8.6, 0);
    addTrafficLight(10.8, 28.9, 0);
    addTrafficLight(-16.8, 28.9, 0);

    // 5. Classic Postboxes (Briefkästen), Litfaßsäulen & Illuminated Info Kiosks!
    const postMat = new THREE.MeshStandardMaterial({ color: '#EAB308', roughness: 0.35, metalness: 0.28 });
    [
      [22.6, 0.16, 11.2],
      [12.4, 0.16, 12.8],
      [-6.0, 0.16, 19.2],
      [16.4, 0.1, 24.8],
    ].forEach(([px, py, pz]) => {
      const mb = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.72, 0.36), postMat);
      mb.position.set(px, py + 0.9, pz);
      const stand = new THREE.Mesh(
        new THREE.CylinderGeometry(0.05, 0.06, 0.65, 6),
        new THREE.MeshStandardMaterial({ color: '#1E293B', metalness: 0.7 })
      );
      stand.position.set(px, py + 0.32, pz);
      this.scene.add(mb, stand);
    });

    // Cylindrical Advertising Columns (Litfaßsäulen) with colorful glowing neon bands!
    const addAdColumn = (x: number, y: number, z: number, colHex: string) => {
      const grp = new THREE.Group();
      const base = new THREE.Mesh(
        new THREE.CylinderGeometry(0.54, 0.58, 0.24, 14),
        new THREE.MeshStandardMaterial({ color: '#1E293B', metalness: 0.6 })
      );
      base.position.y = 0.12;
      const body = new THREE.Mesh(
        new THREE.CylinderGeometry(0.46, 0.46, 2.0, 14),
        new THREE.MeshStandardMaterial({ color: '#334155', emissive: colHex, emissiveIntensity: 0.45 })
      );
      body.position.y = 1.2;
      const cap = new THREE.Mesh(
        new THREE.CylinderGeometry(0.6, 0.56, 0.26, 14),
        new THREE.MeshStandardMaterial({ color: '#0F172A', metalness: 0.7 })
      );
      cap.position.y = 2.3;
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.47, 0.04, 6, 16).rotateX(Math.PI / 2),
        new THREE.MeshBasicMaterial({ color: '#FEF08A' })
      );
      ring.position.y = 1.7;
      grp.add(base, body, cap, ring);
      grp.position.set(x, y, z);
      this.scene.add(grp);
    };
    addAdColumn(27.8, 0.1, 15.8, '#E879F9');
    addAdColumn(1.4, 0.16, 20.6, '#38BDF8');
    addAdColumn(-23.6, 0.1, 24.4, '#F43F5E');
    addAdColumn(19.6, 0.1, 24.8, '#FACC15');
    addAdColumn(-12.6, PLAZA_TOP_Y, -14.8, '#2DD4BF');

    // Illuminated Info / Phone Booth Kiosks!
    [
      [25.6, 0.16, 11.2, 0],
      [-18.6, 0.16, 19.25, 0],
      [-26.2, 0.1, 19.4, Math.PI * 0.5],
      [9.4, PLAZA_TOP_Y, -13.8, -Math.PI * 0.5],
    ].forEach(([kx, ky, kz, rot]) => {
      const grp = new THREE.Group();
      const frame = new THREE.Mesh(
        new THREE.BoxGeometry(0.95, 2.25, 0.95),
        new THREE.MeshStandardMaterial({ color: '#0284C7', roughness: 0.25, metalness: 0.6 })
      );
      frame.position.y = 1.12;
      const pane = new THREE.Mesh(
        new THREE.BoxGeometry(0.76, 1.55, 1.0),
        new THREE.MeshBasicMaterial({ color: '#BAE6FD' })
      );
      pane.position.y = 1.2;
      grp.add(frame, pane);
      grp.position.set(kx, ky, kz);
      grp.rotation.y = rot;
      this.scene.add(grp);
    });

    // 6. Parked Curbside Cars tucked neatly along the NON-playable West stub & South stub!
    const pMatWheel = new THREE.MeshStandardMaterial({ color: '#0F172A', roughness: 0.85 });
    const pMatGlass = new THREE.MeshStandardMaterial({ color: '#BAE6FD', roughness: 0.15, metalness: 0.65 });
    const addParkedCar = (x: number, z: number, colorHex: string, rotY: number) => {
      const car = new THREE.Group();
      const b = new THREE.Mesh(
        new THREE.BoxGeometry(1.95, 0.58, 0.98),
        new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.3, metalness: 0.5 })
      );
      b.position.y = 0.42;
      const c = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.44, 0.84), pMatGlass);
      c.position.set(-0.08, 0.88, 0);
      [[-0.6, -0.48], [0.6, -0.48], [-0.6, 0.48], [0.6, 0.48]].forEach(([wx, wz]) => {
        const w = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.14, 8).rotateX(Math.PI / 2), pMatWheel);
        w.position.set(wx, 0.22, wz);
        car.add(w);
      });
      car.add(b, c);
      car.position.set(x, STREET_TOP_Y, z);
      car.rotation.y = rotY;
      this.scene.add(car);
    };
    addParkedCar(-4.2, 17.6, '#F43F5E', 0);
    addParkedCar(-9.6, 17.6, '#38BDF8', 0);
    addParkedCar(-14.8, 17.6, '#FACC15', Math.PI);
    addParkedCar(-19.8, 17.6, '#A855F7', 0);
    addParkedCar(-6.8, 14.4, '#10B981', Math.PI);
    addParkedCar(-13.2, 14.4, '#FB923C', Math.PI);
    addParkedCar(3.2, 26.8, '#E2E8F0', Math.PI * 0.5);
    addParkedCar(6.4, 26.8, '#FACC15', -Math.PI * 0.5);
  }

  private buildOuterSkyline360(): void {
    let seed = 442911;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    type DistrictKind = 'financial' | 'cultural' | 'modern' | 'oldtown' | 'outer';
    interface BlockLot {
      x0: number;
      x1: number;
      z0: number;
      z1: number;
      district: DistrictKind;
      detailed: boolean;
      courtyardTrees?: boolean;
      landmarkCenter?: boolean;
    }

    interface PlacedBuilding {
      x: number;
      z: number;
      w: number;
      d: number;
      h: number;
      style: number;
      arch: number;
      awningSide?: 'south' | 'north' | 'east' | 'west';
      detailed: boolean;
    }

    const swBlockMat = new THREE.MeshStandardMaterial({
      map: this.sidewalkTex,
      roughness: 0.7,
      metalness: 0.12,
    });
    const parkGrassMat = new THREE.MeshStandardMaterial({
      color: '#143326',
      roughness: 0.9,
      metalness: 0.05,
    });
    const parkPathMat = new THREE.MeshStandardMaterial({
      map: this.plazaPavingTex,
      roughness: 0.55,
      metalness: 0.18,
    });

    const allBuildings: PlacedBuilding[] = [];

    const addSidewalkSlab = (x0: number, x1: number, z0: number, z1: number) => {
      const w = x1 - x0;
      const d = z1 - z0;
      if (w < 4 || d < 4) return;
      const slab = new THREE.Mesh(new THREE.BoxGeometry(w, 0.12, d), swBlockMat);
      slab.position.set((x0 + x1) * 0.5, 0.06, (z0 + z1) * 0.5);
      slab.receiveShadow = true;
      this.scene.add(slab);
    };

    const heightFor = (district: DistrictKind): number => {
      switch (district) {
        case 'financial':
          return 24 + rand() * 36;
        case 'cultural':
          return 11 + rand() * 14;
        case 'modern':
          return 10 + rand() * 18;
        case 'oldtown':
          return 4.8 + rand() * 4.2;
        default:
          return 12 + rand() * 24;
      }
    };

    const styleFor = (district: DistrictKind, idx: number): number => {
      if (district === 'financial') return idx % 3 === 0 ? 4 : idx % 2 === 0 ? 0 : 2;
      if (district === 'cultural') return idx % 3 === 0 ? 3 : idx % 2 === 0 ? 1 : 5;
      if (district === 'oldtown') return idx % 2 === 0 ? 1 : 3;
      if (district === 'modern') return idx % 3 === 0 ? 0 : idx % 2 === 0 ? 4 : 2;
      return idx % 6;
    };

    const archFor = (district: DistrictKind, idx: number): number => {
      if (district === 'cultural' || district === 'oldtown') return idx % 3 === 0 ? 1 : 0;
      if (district === 'financial') return idx % 2 === 0 ? 1 : 2;
      return idx % 4;
    };

    const tryPushBldg = (b: PlacedBuilding): boolean => {
      const pad = 0.25;
      if (this.isFootprintBlocked(b.x, b.z, Math.max(b.w, b.d) * 0.5 + pad)) return false;
      if (
        allBuildings.some(
          (o) =>
            Math.abs(o.x - b.x) < (o.w + b.w) * 0.5 + 0.35 &&
            Math.abs(o.z - b.z) < (o.d + b.d) * 0.5 + 0.35
        )
      ) {
        return false;
      }
      allBuildings.push(b);
      return true;
    };

    /**
     * Pack a rectangular city block strictly along its street-facing perimeter (European Blockrandbebauung)
     * with clean sidewalk curbs, small alleys, optional courtyard trees, or a central Downtown tower!
     */
    const packPerimeterBlock = (lot: BlockLot) => {
      const bw = lot.x1 - lot.x0;
      const bd = lot.z1 - lot.z0;
      if (bw < 6.5 || bd < 6.5) return;

      if (lot.detailed) {
        addSidewalkSlab(lot.x0 - 0.15, lot.x1 + 0.15, lot.z0 - 0.15, lot.z1 + 0.15);
      }

      const inset = 0.9;
      const x0 = lot.x0 + inset;
      const x1 = lot.x1 - inset;
      const z0 = lot.z0 + inset;
      const z1 = lot.z1 - inset;
      const innerW = x1 - x0;
      const innerD = z1 - z0;
      if (innerW < 4.5 || innerD < 4.5) return;

      // Determine row depth proportional to block size
      const depthNS = Math.min(5.2, Math.max(3.4, innerD * 0.28));
      const depthEW = Math.min(5.2, Math.max(3.4, innerW * 0.28));
      const gap = 0.55;
      let countLocal = 0;

      // South & North street-facing rows (always flush to the sidewalk edge!)
      const fillHRow = (rz: number, rowDepth: number, awningSide: 'south' | 'north') => {
        let cx = x0;
        while (cx + 3.6 <= x1) {
          const remaining = x1 - cx;
          let segW = 4.2 + rand() * 2.8;
          if (remaining < segW + 2.8) segW = remaining;
          if (segW < 3.2) break;
          // Occasional narrow alley break for visual rhythm
          const h = heightFor(lot.district);
          const idx = allBuildings.length + countLocal++;
          tryPushBldg({
            x: cx + segW * 0.5,
            z: rz,
            w: segW - 0.2,
            d: rowDepth,
            h,
            style: styleFor(lot.district, idx),
            arch: archFor(lot.district, idx),
            awningSide: lot.detailed && h < 16 && rand() < 0.55 ? awningSide : undefined,
            detailed: lot.detailed,
          });
          cx += segW + gap * (0.6 + rand() * 0.8);
        }
      };

      fillHRow(z0 + depthNS * 0.5, depthNS, 'north');
      if (innerD > depthNS * 2.25) {
        fillHRow(z1 - depthNS * 0.5, depthNS, 'south');
      }

      // West & East street-facing rows tucked cleanly BETWEEN the North & South rows
      const sideZ0 = z0 + depthNS + gap;
      const sideZ1 = innerD > depthNS * 2.25 ? z1 - depthNS - gap : z1;
      const fillVRow = (rx: number, rowDepth: number, awningSide: 'east' | 'west') => {
        let cz = sideZ0;
        while (cz + 3.4 <= sideZ1) {
          const remaining = sideZ1 - cz;
          let segD = 4.2 + rand() * 2.8;
          if (remaining < segD + 2.6) segD = remaining;
          if (segD < 3.2) break;
          const h = heightFor(lot.district);
          const idx = allBuildings.length + countLocal++;
          tryPushBldg({
            x: rx,
            z: cz + segD * 0.5,
            w: rowDepth,
            d: segD - 0.2,
            h,
            style: styleFor(lot.district, idx),
            arch: archFor(lot.district, idx),
            awningSide: lot.detailed && h < 16 && rand() < 0.5 ? awningSide : undefined,
            detailed: lot.detailed,
          });
          cz += segD + gap * (0.6 + rand() * 0.8);
        }
      };

      if (sideZ1 - sideZ0 >= 3.6) {
        fillVRow(x0 + depthEW * 0.5, depthEW, 'west');
        if (innerW > depthEW * 2.3) {
          fillVRow(x1 - depthEW * 0.5, depthEW, 'east');
        }
      }

      // Central Downtown Landmark Tower OR tree-lined courtyard inside larger blocks!
      const coreX0 = x0 + depthEW + 1.2;
      const coreX1 = x1 - depthEW - 1.2;
      const coreZ0 = z0 + depthNS + 1.2;
      const coreZ1 = z1 - depthNS - 1.2;
      const cw = coreX1 - coreX0;
      const cd = coreZ1 - coreZ0;
      if (lot.landmarkCenter && cw >= 5.2 && cd >= 5.2) {
        const tw = Math.min(cw - 0.6, 8.2);
        const td = Math.min(cd - 0.6, 8.2);
        const th = lot.district === 'financial' ? 46 + rand() * 22 : 28 + rand() * 16;
        tryPushBldg({
          x: (coreX0 + coreX1) * 0.5,
          z: (coreZ0 + coreZ1) * 0.5,
          w: tw,
          d: td,
          h: th,
          style: 0,
          arch: 1,
          detailed: true,
        });
      } else if (lot.courtyardTrees && cw >= 4.0 && cd >= 4.0) {
        const cx = (coreX0 + coreX1) * 0.5;
        const cz = (coreZ0 + coreZ1) * 0.5;
        this.addIlluminatedTree(cx - cw * 0.22, 0.12, cz, 0.9, '#15803D');
        this.addIlluminatedTree(cx + cw * 0.22, 0.12, cz, 0.85, '#0F766E');
      }
    };

    // === 1. SOUTHWEST CITY PARK BLOCK (Asymmetric green oasis breaking up the urban grid!) ===
    {
      const px0 = -85.1;
      const px1 = -64.7;
      const pz0 = 34.1;
      const pz1 = 46.3;
      const pw = px1 - px0;
      const pd = pz1 - pz0;
      const pcx = (px0 + px1) * 0.5;
      const pcz = (pz0 + pz1) * 0.5;
      const lawn = new THREE.Mesh(new THREE.BoxGeometry(pw, 0.12, pd), parkGrassMat);
      lawn.position.set(pcx, 0.06, pcz);
      lawn.receiveShadow = true;
      this.scene.add(lawn);
      // Crisp stone cross-path & central gazebo plaza
      const pathX = new THREE.Mesh(new THREE.BoxGeometry(pw - 1.2, 0.03, 1.8), parkPathMat);
      pathX.position.set(pcx, 0.135, pcz);
      const pathZ = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.03, pd - 1.2), parkPathMat);
      pathZ.position.set(pcx, 0.135, pcz);
      const plazaDisc = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.6, 0.04, 18), parkPathMat);
      plazaDisc.position.set(pcx, 0.14, pcz);
      const gazeboBase = new THREE.Mesh(
        new THREE.CylinderGeometry(1.15, 1.3, 0.35, 8),
        new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.5 })
      );
      gazeboBase.position.set(pcx, 0.32, pcz);
      const gazeboRoof = new THREE.Mesh(
        new THREE.ConeGeometry(1.6, 1.15, 8),
        new THREE.MeshStandardMaterial({ color: '#CA8A04', metalness: 0.65, roughness: 0.28 })
      );
      gazeboRoof.position.set(pcx, 2.45, pcz);
      for (let k = 0; k < 4; k++) {
        const a = (k / 4) * Math.PI * 2 + Math.PI * 0.25;
        const col = new THREE.Mesh(
          new THREE.CylinderGeometry(0.08, 0.08, 1.65, 6),
          new THREE.MeshStandardMaterial({ color: '#FDE68A', emissive: '#F59E0B', emissiveIntensity: 0.45 })
        );
        col.position.set(pcx + Math.cos(a) * 0.9, 1.18, pcz + Math.sin(a) * 0.9);
        this.scene.add(col);
      }
      this.scene.add(pathX, pathZ, plazaDisc, gazeboBase, gazeboRoof);
      [
        [-81.8, 36.8], [-78.2, 36.4], [-71.0, 36.5], [-67.6, 37.2],
        [-82.0, 43.4], [-77.4, 43.8], [-70.5, 43.5], [-67.4, 42.8],
      ].forEach(([tx, tz], ti) =>
        this.addIlluminatedTree(tx, 0.12, tz, 0.95 + (ti % 3) * 0.18, ti % 2 === 0 ? '#15803D' : '#0F766E')
      );
      this.streetFootprints.push({ x: pcx, z: pcz, hw: pw * 0.5 + 0.5, hd: pd * 0.5 + 0.5 });
    }

    // === 2. EAST HARBOR WATERFRONT PLAZA (Asymmetric open landmark square with twin mega-towers!) ===
    {
      const hx0 = 81.9;
      const hx1 = 102.0;
      const hz0 = -6.0;
      const hz1 = 8.5;
      const hcx = (hx0 + hx1) * 0.5;
      const hcz = (hz0 + hz1) * 0.5;
      const deck = new THREE.Mesh(
        new THREE.BoxGeometry(hx1 - hx0, 0.14, hz1 - hz0),
        new THREE.MeshStandardMaterial({ map: this.centralPlazaTex, roughness: 0.48, metalness: 0.25 })
      );
      deck.position.set(hcx, 0.07, hcz);
      deck.receiveShadow = true;
      this.scene.add(deck);
      this.streetFootprints.push({ x: hcx, z: hcz, hw: (hx1 - hx0) * 0.5, hd: (hz1 - hz0) * 0.5 });
      tryPushBldg({ x: 87.2, z: -0.8, w: 6.4, d: 6.4, h: 52, style: 0, arch: 1, detailed: true });
      tryPushBldg({ x: 96.4, z: 3.4, w: 6.8, d: 5.8, h: 62, style: 4, arch: 2, detailed: true });
      this.addIlluminatedTree(84.4, 0.14, 6.2, 1.15, '#0F766E');
      this.addIlluminatedTree(99.2, 0.14, -3.5, 1.1, '#15803D');
    }

    // === 3. ALL REAL CITY BLOCK LOTS strictly bounded by our asymmetric street grid ===
    const lots: BlockLot[] = [
      // NORTH — Northwest Financial Skyscraper Core vs Northeast Cultural Courtyards!
      { x0: -85.1, x1: -64.7, z0: -49.2, z1: -32.1, district: 'financial', detailed: true, landmarkCenter: true },
      { x0: -59.3, x1: -39.1, z0: -49.2, z1: -32.1, district: 'financial', detailed: true, landmarkCenter: true },
      { x0: -33.9, x1: -14.5, z0: -49.2, z1: -32.1, district: 'financial', detailed: true, landmarkCenter: true },
      { x0: -9.5, x1: 12.0, z0: -49.2, z1: -32.1, district: 'cultural', detailed: true, courtyardTrees: true },
      { x0: 17.0, x1: 30.9, z0: -49.2, z1: -32.1, district: 'cultural', detailed: true },
      { x0: 36.1, x1: 53.2, z0: -49.2, z1: -32.1, district: 'cultural', detailed: true, courtyardTrees: true },
      { x0: 58.8, x1: 76.1, z0: -49.2, z1: -32.1, district: 'modern', detailed: true },
      { x0: 81.9, x1: 102.0, z0: -49.2, z1: -32.1, district: 'modern', detailed: false },

      // FAR NORTH ROW (between z = -78 and z = -52)
      { x0: -85.1, x1: -64.7, z0: -75.1, z1: -54.8, district: 'financial', detailed: false, landmarkCenter: true },
      { x0: -59.3, x1: -14.5, z0: -75.1, z1: -54.8, district: 'financial', detailed: false, landmarkCenter: true },
      { x0: -9.5, x1: 30.9, z0: -75.1, z1: -54.8, district: 'cultural', detailed: false },
      { x0: 36.1, x1: 53.2, z0: -75.1, z1: -54.8, district: 'outer', detailed: false },
      { x0: 58.8, x1: 76.1, z0: -75.1, z1: -54.8, district: 'outer', detailed: false, landmarkCenter: true },

      // WEST BAND (between x = -88..-36.5, split asymmetrically at z = -14 & z = 6)
      { x0: -59.3, x1: -39.1, z0: -26.9, z1: -16.5, district: 'financial', detailed: true },
      { x0: -59.3, x1: -39.1, z0: -11.5, z1: 3.5, district: 'modern', detailed: true, courtyardTrees: true },
      { x0: -59.3, x1: -39.1, z0: 8.5, z1: 28.9, district: 'modern', detailed: true, courtyardTrees: true },
      { x0: -85.1, x1: -64.7, z0: -26.9, z1: 3.5, district: 'modern', detailed: false, landmarkCenter: true },
      { x0: -85.1, x1: -64.7, z0: 8.5, z1: 28.9, district: 'cultural', detailed: false },

      // EAST BAND (between x = 33.5..105, split asymmetrically at z = -8.5, 11, 14.5)
      { x0: 36.1, x1: 53.2, z0: -26.9, z1: -11.0, district: 'cultural', detailed: true },
      { x0: 36.1, x1: 53.2, z0: -6.0, z1: 12.0, district: 'modern', detailed: true, courtyardTrees: true },
      { x0: 36.1, x1: 53.2, z0: 17.0, z1: 28.9, district: 'cultural', detailed: true },
      { x0: 58.8, x1: 76.1, z0: -26.9, z1: -11.0, district: 'modern', detailed: false },
      { x0: 58.8, x1: 76.1, z0: -6.0, z1: 12.0, district: 'financial', detailed: false, landmarkCenter: true },
      { x0: 58.8, x1: 76.1, z0: 17.0, z1: 28.9, district: 'cultural', detailed: false },
      { x0: 81.9, x1: 102.0, z0: -26.9, z1: -11.0, district: 'modern', detailed: false },
      { x0: 81.9, x1: 102.0, z0: 13.5, z1: 28.9, district: 'cultural', detailed: false },

      // SOUTH OLD TOWN (low front sightline across the playable Stage 1!)
      { x0: -59.3, x1: -39.1, z0: 34.1, z1: 46.3, district: 'cultural', detailed: true },
      { x0: -33.9, x1: -22.0, z0: 34.1, z1: 46.3, district: 'oldtown', detailed: true },
      { x0: -17.0, x1: 5.5, z0: 34.1, z1: 46.3, district: 'oldtown', detailed: true },
      { x0: 10.5, x1: 30.9, z0: 34.1, z1: 46.3, district: 'oldtown', detailed: true },
      { x0: 36.1, x1: 53.2, z0: 34.1, z1: 46.3, district: 'cultural', detailed: true },
      { x0: 58.8, x1: 76.1, z0: 34.1, z1: 46.3, district: 'cultural', detailed: false },
      { x0: 81.9, x1: 102.0, z0: 34.1, z1: 46.3, district: 'modern', detailed: false },

      // FAR SOUTH ROW (between z = 49 and z = 72)
      { x0: -85.1, x1: -64.7, z0: 51.7, z1: 69.1, district: 'cultural', detailed: false },
      { x0: -59.3, x1: -22.0, z0: 51.7, z1: 69.1, district: 'cultural', detailed: false },
      { x0: -17.0, x1: 5.5, z0: 51.7, z1: 69.1, district: 'oldtown', detailed: false },
      { x0: 10.5, x1: 42.0, z0: 51.7, z1: 69.1, district: 'cultural', detailed: false },
      { x0: 47.0, x1: 76.1, z0: 51.7, z1: 69.1, district: 'modern', detailed: false, landmarkCenter: true },

      // OUTER ALIGNED HORIZON BLOCKS (structured orthogonal neighborhoods extending out into fog!)
      // West outer neighborhoods
      { x0: -116, x1: -93, z0: -76, z1: -48, district: 'financial', detailed: false },
      { x0: -116, x1: -93, z0: -42, z1: -10, district: 'outer', detailed: false },
      { x0: -116, x1: -93, z0: -4, z1: 3, district: 'modern', detailed: false },
      { x0: -116, x1: -93, z0: 10, z1: 44, district: 'cultural', detailed: false },
      { x0: -116, x1: -93, z0: 50, z1: 74, district: 'cultural', detailed: false },
      { x0: -146, x1: -122, z0: -60, z1: -20, district: 'outer', detailed: false },
      { x0: -146, x1: -122, z0: 10, z1: 48, district: 'outer', detailed: false },
      // North outer skyline wall (asymmetric tall cluster NW, lower NE!)
      { x0: -86, x1: -66, z0: -108, z1: -83, district: 'financial', detailed: false, landmarkCenter: true },
      { x0: -58, x1: -28, z0: -108, z1: -83, district: 'financial', detailed: false, landmarkCenter: true },
      { x0: -22, x1: 8, z0: -108, z1: -83, district: 'modern', detailed: false },
      { x0: 14, x1: 52, z0: -108, z1: -83, district: 'outer', detailed: false },
      { x0: 60, x1: 96, z0: -108, z1: -83, district: 'outer', detailed: false },
      { x0: -60, x1: -18, z0: -142, z1: -114, district: 'financial', detailed: false },
      { x0: 10, x1: 48, z0: -142, z1: -114, district: 'outer', detailed: false },
      // East outer skyline
      { x0: 110, x1: 136, z0: -52, z1: -14, district: 'outer', detailed: false },
      { x0: 110, x1: 136, z0: -2, z1: 30, district: 'financial', detailed: false, landmarkCenter: true },
      { x0: 110, x1: 136, z0: 36, z1: 68, district: 'cultural', detailed: false },
      { x0: 142, x1: 168, z0: -38, z1: -14, district: 'outer', detailed: false },
      { x0: 142, x1: 168, z0: -2, z1: 36, district: 'outer', detailed: false },
      // South outer neighborhoods (kept modest right in front, taller on flanks!)
      { x0: -92, x1: -66, z0: 78, z1: 104, district: 'cultural', detailed: false },
      { x0: -58, x1: -24, z0: 78, z1: 104, district: 'cultural', detailed: false },
      { x0: -18, x1: 4, z0: 78, z1: 104, district: 'oldtown', detailed: false },
      { x0: 12, x1: 46, z0: 78, z1: 104, district: 'cultural', detailed: false },
      { x0: 52, x1: 86, z0: 78, z1: 104, district: 'modern', detailed: false },
    ];

    lots.forEach((lot) => packPerimeterBlock(lot));

    // Render detailed inner-city & landmark buildings (with roofs, awnings, spires & beacons!)
    const instanced: PlacedBuilding[] = [];
    allBuildings.forEach((b, idx) => {
      if (b.detailed) {
        this.addBuildingBlock(b.x, b.z, b.w, b.d, b.h, b.style, b.arch, b.awningSide);
        if (b.h > 22 && idx % 3 === 0) {
          const spire = new THREE.Mesh(
            new THREE.CylinderGeometry(0.07, 0.26, 6.0, 6),
            new THREE.MeshStandardMaterial({ color: '#94A3B8', metalness: 0.78, roughness: 0.25 })
          );
          spire.position.set(b.x, b.h + 3.0, b.z);
          const beacon = new THREE.Mesh(
            new THREE.SphereGeometry(0.28, 8, 8),
            new THREE.MeshBasicMaterial({ color: idx % 6 === 0 ? '#38BDF8' : idx % 9 === 0 ? '#FACC15' : '#F43F5E' })
          );
          beacon.position.set(b.x, b.h + 6.05, b.z);
          this.beaconMeshes.push(beacon);
          this.scene.add(spire, beacon);
        }
      } else {
        instanced.push(b);
      }
    });

    // Render mid/outer aligned city blocks in crisp InstancedMesh batches (only ~8 draw calls!)
    if (instanced.length > 0) {
      const unitBox = new THREE.BoxGeometry(1, 1, 1);
      const roofs = new THREE.InstancedMesh(
        unitBox,
        new THREE.MeshStandardMaterial({ color: '#1E243C', roughness: 0.65, metalness: 0.28 }),
        instanced.length
      );
      const crownCandidates = instanced.filter((e, i) => e.h > 14 && i % 2 === 0);
      const crowns = new THREE.InstancedMesh(
        unitBox,
        new THREE.MeshBasicMaterial({ color: '#FFFFFF' }),
        Math.max(1, crownCandidates.length)
      );
      for (let s = 0; s < 6; s++) {
        const subset = instanced.filter((e) => e.style === s);
        if (subset.length === 0) continue;
        const tex = this.facadeTex[s];
        const im = new THREE.InstancedMesh(
          unitBox,
          new THREE.MeshStandardMaterial({
            map: tex,
            emissiveMap: tex,
            emissive: new THREE.Color('#FFFFFF'),
            emissiveIntensity: 0.56,
            roughness: s === 0 ? 0.28 : 0.5,
            metalness: s === 0 ? 0.48 : 0.26,
          }),
          subset.length
        );
        subset.forEach((p, idx) => {
          _v3.set(p.x, p.h * 0.5, p.z);
          _quat.identity();
          _scale.set(p.w, p.h, p.d);
          _mat4.compose(_v3, _quat, _scale);
          im.setMatrixAt(idx, _mat4);
        });
        im.instanceMatrix.needsUpdate = true;
        this.scene.add(im);
      }
      instanced.forEach((p, idx) => {
        _v3.set(p.x, p.h + 0.14, p.z);
        _quat.identity();
        _scale.set(p.w + 0.2, 0.28, p.d + 0.2);
        _mat4.compose(_v3, _quat, _scale);
        roofs.setMatrixAt(idx, _mat4);
      });
      crownCandidates.forEach((p, idx) => {
        _v3.set(p.x, p.h - 0.16, p.z);
        _quat.identity();
        _scale.set(p.w + 0.34, 0.22, p.d + 0.34);
        _mat4.compose(_v3, _quat, _scale);
        crowns.setMatrixAt(idx, _mat4);
        _color.set(NEON_PALETTE[idx % NEON_PALETTE.length]);
        crowns.setColorAt(idx, _color);
      });
      roofs.instanceMatrix.needsUpdate = true;
      crowns.instanceMatrix.needsUpdate = true;
      if (crowns.instanceColor) crowns.instanceColor.needsUpdate = true;
      this.scene.add(roofs, crowns);
    }

    // Iconic city billboards — foreground signs moved behind Start & West buildings so ZERO signs block camera pans!
    this.addBillboard(26.4, 9.8, 9.6, 4.6, 1.85, 0, 0, 6.5); // Behind Start on North building roof!
    this.addBillboard(-25.4, 11.4, 11.2, 4.6, 1.85, 1, Math.PI * 0.5, 7.4); // On West building roof!
    this.addBillboard(-28.5, 11.8, -1.0, 5.2, 2.0, 3, Math.PI * 0.5, 0);
    this.addBillboard(-3.5, 15.6, -21.2, 6.2, 2.3, 2, 0, 0);
    this.addBillboard(28.6, 17.0, -24.5, 6.4, 2.4, 0, -Math.PI * 0.22, 0);
    this.addBillboard(-31.5, 18.0, -24.0, 6.4, 2.4, 4, Math.PI * 0.22, 0);
    this.addBillboard(91.8, 21.5, 7.2, 7.2, 2.8, 2, -Math.PI * 0.15, 0.14);
    this.addBillboard(91.6, 23.0, -4.6, 7.2, 2.8, 3, -Math.PI * 0.85, 0.14);
    this.addBillboard(-66.0, 21.0, 35.2, 7.4, 2.8, 1, Math.PI * 0.12, 0.12);
  }

  private addBillboard(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    texIdx: number,
    rotY = 0,
    groundY = 0
  ): void {
    const grp = new THREE.Group();
    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(w + 0.28, h + 0.28, 0.26),
      new THREE.MeshStandardMaterial({ color: '#0F172A', roughness: 0.4, metalness: 0.7 })
    );
    const mat = new THREE.MeshBasicMaterial({
      map: this.billboardTex[texIdx % this.billboardTex.length],
    });
    const screenF = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    screenF.position.z = 0.15;
    const screenB = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    screenB.rotation.y = Math.PI;
    screenB.position.z = -0.15;

    // Full-height steel support legs reaching STRICTLY down to groundY (zero floating billboards!)
    const bottomOfSignY = y - h * 0.5;
    const legH = Math.max(0.4, bottomOfSignY - groundY + 0.14);
    const pMat = new THREE.MeshStandardMaterial({ color: '#334155', metalness: 0.78, roughness: 0.32 });
    const legGeo = new THREE.CylinderGeometry(0.11, 0.16, legH, 6);
    const legL = new THREE.Mesh(legGeo, pMat);
    legL.position.set(-w * 0.34, -h * 0.5 - legH * 0.5 + 0.08, 0);
    const legR = legL.clone();
    legR.position.x = w * 0.34;
    // Heavy bolted base footing plates flush on groundY
    const footGeo = new THREE.BoxGeometry(0.68, 0.2, 0.68);
    const footL = new THREE.Mesh(footGeo, pMat);
    footL.position.set(-w * 0.34, groundY - y + 0.1, 0);
    const footR = footL.clone();
    footR.position.x = w * 0.34;

    grp.add(frame, screenF, screenB, legL, legR, footL, footR);
    grp.position.set(x, y, z);
    grp.rotation.y = rotY;
    this.scene.add(grp);
  }

  private addMarketStall(x: number, y: number, z: number, styleIdx: number, rotY = 0): void {
    const grp = new THREE.Group();
    const woodMat = new THREE.MeshStandardMaterial({ color: '#6D4830', roughness: 0.82 });
    const glowMat = new THREE.MeshBasicMaterial({ color: '#FEF08A' });

    const counter = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.84, 1.15), woodMat);
    counter.position.y = 0.42;
    const back = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.62, 0.14), woodMat);
    back.position.set(0, 0.81, -0.52);
    const lantern = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.4, 0.36), glowMat);
    lantern.position.set(0, 1.2, -0.22);

    const postGeo = new THREE.CylinderGeometry(0.055, 0.055, 1.82, 6);
    const p1 = new THREE.Mesh(postGeo, woodMat);
    p1.position.set(-0.96, 0.91, 0.52);
    const p2 = p1.clone();
    p2.position.x = 0.96;

    const awning = new THREE.Mesh(
      new THREE.BoxGeometry(2.45, 0.13, 1.72),
      new THREE.MeshStandardMaterial({
        map: this.awningTex[styleIdx % this.awningTex.length],
        roughness: 0.6,
      })
    );
    awning.position.set(0, 1.92, 0.06);
    awning.rotation.x = 0.18;

    grp.add(counter, back, lantern, p1, p2, awning);
    grp.position.set(x, y, z);
    grp.rotation.y = rotY;
    this.scene.add(grp);
  }

  private addIlluminatedTree(x: number, y: number, z: number, scale = 1.0, hex = '#15803D'): void {
    const grp = new THREE.Group();
    const planter = new THREE.Mesh(
      new THREE.BoxGeometry(0.92, 0.42, 0.92),
      new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.5, metalness: 0.3 })
    );
    planter.position.y = 0.21;
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.1, 0.13, 0.82, 6),
      new THREE.MeshStandardMaterial({ color: '#5C3A21', roughness: 0.9 })
    );
    trunk.position.y = 0.64;
    const fMat = new THREE.MeshStandardMaterial({ color: hex, roughness: 0.8 });
    const c1 = new THREE.Mesh(new THREE.ConeGeometry(0.84, 1.32, 8), fMat);
    c1.position.y = 1.42;
    const c2 = new THREE.Mesh(new THREE.ConeGeometry(0.62, 1.1, 8), fMat);
    c2.position.y = 2.08;
    const c3 = new THREE.Mesh(new THREE.ConeGeometry(0.4, 0.86, 8), fMat);
    c3.position.y = 2.66;
    const star = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.15, 0),
      new THREE.MeshBasicMaterial({ color: '#FEF08A' })
    );
    star.position.y = 3.16;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const b = new THREE.Mesh(
        new THREE.SphereGeometry(0.06, 6, 6),
        new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? '#FEF08A' : '#38BDF8' })
      );
      const r = i % 2 === 0 ? 0.62 : 0.42;
      b.position.set(Math.cos(a) * r, i % 2 === 0 ? 1.32 : 2.04, Math.sin(a) * r);
      grp.add(b);
    }
    grp.add(planter, trunk, c1, c2, c3, star);
    grp.scale.setScalar(scale);
    grp.position.set(x, y, z);
    this.scene.add(grp);
  }

  private addBalloonCluster(x: number, y: number, z: number): void {
    const grp = new THREE.Group();
    const cols = ['#FACC15', '#38BDF8', '#E879F9', '#F43F5E'];
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.26, 0.14, 8),
      new THREE.MeshStandardMaterial({ color: '#F59E0B', metalness: 0.7, roughness: 0.3 })
    );
    base.position.y = 0.07;
    grp.add(base);
    cols.forEach((c, i) => {
      const a = (i / 4) * Math.PI * 2;
      const b = new THREE.Mesh(
        new THREE.SphereGeometry(0.26, 10, 10),
        new THREE.MeshStandardMaterial({ color: c, roughness: 0.18, metalness: 0.45 })
      );
      b.position.set(Math.cos(a) * 0.3, 1.45 + (i % 2) * 0.35, Math.sin(a) * 0.3);
      const stem = new THREE.Mesh(
        new THREE.CylinderGeometry(0.015, 0.015, 1.4, 4),
        new THREE.MeshBasicMaterial({ color: '#E2E8F0' })
      );
      stem.position.set(Math.cos(a) * 0.15, 0.75, Math.sin(a) * 0.15);
      grp.add(b, stem);
    });
    grp.position.set(x, y, z);
    this.scene.add(grp);
  }

  private addBarrier(x: number, y: number, z: number, len: number, rotY = 0): void {
    const grp = new THREE.Group();
    const barMat = new THREE.MeshStandardMaterial({ color: '#CBD5E1', metalness: 0.72, roughness: 0.35 });
    const stripeMat = new THREE.MeshBasicMaterial({ color: '#F43F5E' });
    const rail = new THREE.Mesh(new THREE.BoxGeometry(len, 0.11, 0.08), barMat);
    rail.position.y = 0.68;
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(len * 0.88, 0.11, 0.095), stripeMat);
    stripe.position.y = 0.44;
    const legL = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.048, 0.72, 6), barMat);
    legL.position.set(-len * 0.42, 0.36, 0);
    const legR = legL.clone();
    legR.position.x = len * 0.42;
    grp.add(rail, stripe, legL, legR);
    grp.position.set(x, y, z);
    grp.rotation.y = rotY;
    this.scene.add(grp);
  }

  private buildGarlandsAndTraffic(): void {
    // Festive overhead string lights & colorful pennant bunting spanning ALL streets & plazas!
    const spans: Array<[THREE.Vector3, THREE.Vector3, number]> = [
      // East Street Canyon canopy
      [new THREE.Vector3(21.2, 3.6, 12.75), new THREE.Vector3(21.2, 3.6, 19.25), 0.72],
      [new THREE.Vector3(18.0, 3.6, 12.75), new THREE.Vector3(18.0, 3.6, 19.25), 0.72],
      [new THREE.Vector3(13.6, 3.6, 12.75), new THREE.Vector3(13.6, 3.6, 19.25), 0.72],
      [new THREE.Vector3(9.2, 3.6, 12.75), new THREE.Vector3(9.2, 3.6, 19.25), 0.72],
      // X-canopy over the Central Crossroads Plaza (Központi tér)!
      [new THREE.Vector3(1.8, 3.8, 13.0), new THREE.Vector3(7.8, 3.8, 19.0), 0.78],
      [new THREE.Vector3(7.8, 3.8, 13.0), new THREE.Vector3(1.8, 3.8, 19.0), 0.78],
      // West Neon Shopping Alley string lights!
      [new THREE.Vector3(0.8, 3.5, 8.2), new THREE.Vector3(0.8, 3.5, 14.3), 0.68],
      [new THREE.Vector3(-4.2, 3.5, 8.2), new THREE.Vector3(-4.2, 3.5, 14.3), 0.68],
      [new THREE.Vector3(-9.6, 3.5, 8.2), new THREE.Vector3(-9.6, 3.5, 14.3), 0.68],
      [new THREE.Vector3(-14.8, 3.5, 8.2), new THREE.Vector3(-14.8, 3.5, 14.3), 0.68],
      // Side-branch South Café Promenade & West Party Side-Plaza!
      [new THREE.Vector3(10.2, 3.2, 25.0), new THREE.Vector3(25.6, 3.2, 27.6), 0.85],
      [new THREE.Vector3(-8.2, 3.2, 25.0), new THREE.Vector3(-23.2, 3.2, 27.6), 0.85],
      // Overhead lights crisscrossing the mirrored Ünnepi tér!
      [new THREE.Vector3(9.0, 12.6, -17.2), new THREE.Vector3(-5.4, 12.2, -10.8), 1.0],
      [new THREE.Vector3(-15.6, 12.6, -17.0), new THREE.Vector3(-5.4, 12.2, -10.8), 1.0],
      [new THREE.Vector3(8.4, 12.6, -4.6), new THREE.Vector3(-5.4, 12.2, -10.8), 1.0],
      [new THREE.Vector3(-15.4, 12.6, -4.6), new THREE.Vector3(-5.4, 12.2, -10.8), 1.0],
      [new THREE.Vector3(2.6, 13.8, -12.2), new THREE.Vector3(-5.4, 12.2, -10.8), 0.85],
      [new THREE.Vector3(2.6, 13.8, -12.2), new THREE.Vector3(9.0, 12.6, -17.2), 0.9],
    ];

    const bulbPositions: THREE.Vector3[] = [];
    const flagPositions: Array<{ pos: THREE.Vector3; rotY: number }> = [];
    const wireMat = new THREE.LineBasicMaterial({ color: '#475569' });
    spans.forEach(([a, b, sag]) => {
      const pts: THREE.Vector3[] = [];
      const segs = 12;
      const yaw = Math.atan2(b.x - a.x, b.z - a.z);
      for (let i = 0; i <= segs; i++) {
        const u = i / segs;
        const p = new THREE.Vector3().lerpVectors(a, b, u);
        p.y -= Math.sin(u * Math.PI) * sag;
        pts.push(p);
        if (i > 0 && i < segs) {
          bulbPositions.push(p.clone());
          if (i % 2 === 1) flagPositions.push({ pos: p.clone(), rotY: yaw });
        }
      }
      this.scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), wireMat));
    });

    const bulbGeo = new THREE.SphereGeometry(0.11, 6, 6);
    const bulbMat = new THREE.MeshBasicMaterial({ color: '#FFFFFF' });
    this.garlandBulbs = new THREE.InstancedMesh(bulbGeo, bulbMat, bulbPositions.length);
    const pal = ['#FEF08A', '#38BDF8', '#E879F9', '#FDBA74', '#2DD4BF', '#F43F5E'];
    bulbPositions.forEach((bp, i) => {
      _mat4.makeTranslation(bp.x, bp.y - 0.08, bp.z);
      this.garlandBulbs!.setMatrixAt(i, _mat4);
      _color.set(pal[i % pal.length]);
      this.garlandBulbs!.setColorAt(i, _color);
    });
    this.garlandBulbs.instanceMatrix.needsUpdate = true;
    if (this.garlandBulbs.instanceColor) this.garlandBulbs.instanceColor.needsUpdate = true;
    this.garlandBulbs.computeBoundingSphere();
    this.scene.add(this.garlandBulbs);

    // Colorful hanging triangle bunting flags (Girlanden) along the overhead wires!
    if (flagPositions.length > 0) {
      const flagGeo = new THREE.ConeGeometry(0.16, 0.34, 3);
      flagGeo.rotateX(Math.PI);
      const flags = new THREE.InstancedMesh(
        flagGeo,
        new THREE.MeshBasicMaterial({ color: '#FFFFFF' }),
        flagPositions.length
      );
      flagPositions.forEach((fp, i) => {
        _euler.set(0, fp.rotY, 0);
        _quat.setFromEuler(_euler);
        _v3.set(fp.pos.x, fp.pos.y - 0.24, fp.pos.z);
        _scale.set(1, 1, 0.32);
        _mat4.compose(_v3, _quat, _scale);
        flags.setMatrixAt(i, _mat4);
        _color.set(FIREWORK_COLORS[i % FIREWORK_COLORS.length]);
        flags.setColorAt(i, _color);
      });
      flags.instanceMatrix.needsUpdate = true;
      if (flags.instanceColor) flags.instanceColor.needsUpdate = true;
      flags.frustumCulled = false;
      this.scene.add(flags);
    }

    // Moving glowing city taxis, cars & party buses across BOTH outer ring boulevards!
    const bulbM = new THREE.MeshBasicMaterial({ color: '#FEF08A' });
    const tailM = new THREE.MeshBasicMaterial({ color: '#F43F5E' });
    const wheelMat = new THREE.MeshStandardMaterial({ color: '#0F172A', roughness: 0.85 });
    const glassMat = new THREE.MeshStandardMaterial({ color: '#BAE6FD', roughness: 0.15, metalness: 0.65 });

    const makeVehicle = (colorHex: string, isBus = false) => {
      const car = new THREE.Group();
      const len = isBus ? 3.5 : 2.05;
      const bodyH = isBus ? 1.15 : 0.6;
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(len, bodyH, isBus ? 1.24 : 1.02),
        new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.28, metalness: 0.52 })
      );
      body.position.y = isBus ? 0.72 : 0.44;
      const cabin = new THREE.Mesh(
        new THREE.BoxGeometry(isBus ? 2.95 : 1.1, isBus ? 0.42 : 0.46, isBus ? 1.28 : 0.86),
        isBus ? bulbM : glassMat
      );
      cabin.position.set(isBus ? 0 : -0.08, isBus ? 0.96 : 0.92, 0);
      const wxOff = isBus ? 1.18 : 0.66;
      const wzOff = isBus ? 0.62 : 0.5;
      [
        [-wxOff, -wzOff],
        [wxOff, -wzOff],
        [-wxOff, wzOff],
        [wxOff, wzOff],
      ].forEach(([wx, wz]) => {
        const wh = new THREE.Mesh(
          new THREE.CylinderGeometry(0.24, 0.24, 0.15, 8).rotateX(Math.PI / 2),
          wheelMat
        );
        wh.position.set(wx, 0.24, wz);
        car.add(wh);
      });
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.17, isBus ? 0.92 : 0.68), bulbM);
      hl.position.set(len * 0.5 + 0.02, 0.45, 0);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.15, isBus ? 0.92 : 0.68), tailM);
      tl.position.set(-len * 0.5 - 0.02, 0.45, 0);
      car.add(body, cabin, hl, tl);
      return car;
    };

    const defs: Array<{
      axis: 'x' | 'z';
      fixed: number;
      min: number;
      max: number;
      speed: number;
      dir: 1 | -1;
      color: string;
      start: number;
      isBus?: boolean;
    }> = [
      // Inner Asymmetric Avenues (bidirectional busy nightlife traffic!)
      { axis: 'x', fixed: 30.6, min: -84, max: 100, speed: 6.4, dir: 1, color: '#FACC15', start: -24 },
      { axis: 'x', fixed: 30.6, min: -84, max: 100, speed: 6.4, dir: 1, color: '#F97316', start: 18 },
      { axis: 'x', fixed: 30.6, min: -84, max: 100, speed: 6.4, dir: 1, color: '#38BDF8', start: -62 },
      { axis: 'x', fixed: 32.4, min: -84, max: 100, speed: 5.5, dir: -1, color: '#38BDF8', start: 14 },
      { axis: 'x', fixed: 32.4, min: -84, max: 100, speed: 5.5, dir: -1, color: '#E2E8F0', start: -14, isBus: true },
      { axis: 'x', fixed: 32.4, min: -84, max: 100, speed: 5.5, dir: -1, color: '#F43F5E', start: 64 },
      { axis: 'x', fixed: -28.6, min: -84, max: 100, speed: 6.0, dir: 1, color: '#F43F5E', start: -16 },
      { axis: 'x', fixed: -28.6, min: -84, max: 100, speed: 6.0, dir: 1, color: '#FACC15', start: 28 },
      { axis: 'x', fixed: -30.4, min: -84, max: 100, speed: 5.3, dir: -1, color: '#E879F9', start: 10 },
      { axis: 'x', fixed: -30.4, min: -84, max: 100, speed: 5.3, dir: -1, color: '#2DD4BF', start: -48 },
      { axis: 'z', fixed: 32.6, min: -76, max: 70, speed: 6.2, dir: -1, color: '#10B981', start: 14 },
      { axis: 'z', fixed: 34.4, min: -76, max: 70, speed: 5.6, dir: 1, color: '#FACC15', start: -12 },
      { axis: 'z', fixed: -35.6, min: -48, max: 46, speed: 5.8, dir: 1, color: '#FB923C', start: -10 },
      { axis: 'z', fixed: -37.4, min: -48, max: 46, speed: 5.2, dir: -1, color: '#6366F1', start: 18, isBus: true },
      // Asymmetric Midtown Boulevards (z = 49, -52; x = -62, 56)
      { axis: 'x', fixed: 48.0, min: -84, max: 100, speed: 7.4, dir: 1, color: '#38BDF8', start: -50 },
      { axis: 'x', fixed: 48.0, min: -84, max: 100, speed: 7.4, dir: 1, color: '#FACC15', start: -4 },
      { axis: 'x', fixed: 48.0, min: -84, max: 100, speed: 7.4, dir: 1, color: '#EC4899', start: 52, isBus: true },
      { axis: 'x', fixed: 50.0, min: -84, max: 100, speed: 6.6, dir: -1, color: '#F43F5E', start: 44 },
      { axis: 'x', fixed: 50.0, min: -84, max: 100, speed: 6.6, dir: -1, color: '#10B981', start: -12 },
      { axis: 'x', fixed: 50.0, min: -84, max: 100, speed: 6.6, dir: -1, color: '#FACC15', start: -62 },
      { axis: 'x', fixed: -51.0, min: -84, max: 100, speed: 7.2, dir: 1, color: '#A855F7', start: -38 },
      { axis: 'x', fixed: -51.0, min: -84, max: 100, speed: 7.2, dir: 1, color: '#FACC15', start: 22 },
      { axis: 'x', fixed: -53.0, min: -84, max: 100, speed: 6.4, dir: -1, color: '#38BDF8', start: 48 },
      { axis: 'x', fixed: -53.0, min: -84, max: 100, speed: 6.4, dir: -1, color: '#F97316', start: -24, isBus: true },
      { axis: 'z', fixed: 55.0, min: -76, max: 70, speed: 7.0, dir: -1, color: '#E879F9', start: 24 },
      { axis: 'z', fixed: 57.0, min: -76, max: 70, speed: 6.5, dir: 1, color: '#2DD4BF', start: -20 },
      { axis: 'z', fixed: -61.0, min: -76, max: 70, speed: 7.0, dir: 1, color: '#FACC15', start: -28 },
      { axis: 'z', fixed: -63.0, min: -76, max: 70, speed: 6.3, dir: -1, color: '#F43F5E', start: 22 },
      // Outer Asymmetric Expressways & Cross-Streets
      { axis: 'x', fixed: 70.9, min: -84, max: 74, speed: 9.2, dir: 1, color: '#FACC15', start: -60 },
      { axis: 'x', fixed: 70.9, min: -84, max: 74, speed: 9.2, dir: 1, color: '#38BDF8', start: -8 },
      { axis: 'x', fixed: 70.9, min: -84, max: 74, speed: 9.2, dir: 1, color: '#F43F5E', start: 38, isBus: true },
      { axis: 'x', fixed: 73.1, min: -84, max: 74, speed: 8.4, dir: -1, color: '#E879F9', start: 54 },
      { axis: 'x', fixed: 73.1, min: -84, max: 74, speed: 8.4, dir: -1, color: '#10B981', start: 10 },
      { axis: 'x', fixed: 73.1, min: -84, max: 74, speed: 8.4, dir: -1, color: '#FACC15', start: -42 },
      { axis: 'x', fixed: -76.9, min: -84, max: 74, speed: 9.0, dir: 1, color: '#FB923C', start: -52 },
      { axis: 'x', fixed: -76.9, min: -84, max: 74, speed: 9.0, dir: 1, color: '#38BDF8', start: 4 },
      { axis: 'x', fixed: -76.9, min: -84, max: 74, speed: 9.0, dir: 1, color: '#E2E8F0', start: 48, isBus: true },
      { axis: 'x', fixed: -79.1, min: -84, max: 74, speed: 8.2, dir: -1, color: '#F43F5E', start: 56 },
      { axis: 'x', fixed: -79.1, min: -84, max: 74, speed: 8.2, dir: -1, color: '#A855F7', start: -6 },
      { axis: 'x', fixed: -79.1, min: -84, max: 74, speed: 8.2, dir: -1, color: '#FACC15', start: -58 },
      { axis: 'z', fixed: 77.9, min: -76, max: 70, speed: 8.8, dir: -1, color: '#FACC15', start: 40 },
      { axis: 'z', fixed: 80.1, min: -76, max: 70, speed: 8.2, dir: 1, color: '#38BDF8', start: -36 },
      { axis: 'z', fixed: 80.1, min: -76, max: 70, speed: 8.2, dir: 1, color: '#EC4899', start: 18, isBus: true },
      { axis: 'z', fixed: -86.9, min: -76, max: 70, speed: 8.8, dir: 1, color: '#2DD4BF', start: -42 },
      { axis: 'z', fixed: -89.1, min: -76, max: 70, speed: 8.0, dir: -1, color: '#F43F5E', start: 32 },
      { axis: 'z', fixed: -89.1, min: -76, max: 70, speed: 8.0, dir: -1, color: '#FACC15', start: -18, isBus: true },
      // Local cross-street movement
      { axis: 'x', fixed: 6.0, min: -84, max: -40, speed: 5.0, dir: 1, color: '#FACC15', start: -68 },
      { axis: 'x', fixed: -8.5, min: 36, max: 100, speed: 5.4, dir: -1, color: '#38BDF8', start: 72 },
      { axis: 'x', fixed: 14.5, min: 36, max: 75, speed: 4.8, dir: 1, color: '#F43F5E', start: 46 },
    ];
    defs.forEach((td) => {
      const grp = makeVehicle(td.color, td.isBus);
      if (td.axis === 'x') {
        grp.position.set(td.start, STREET_TOP_Y, td.fixed);
        grp.rotation.y = td.dir === 1 ? 0 : Math.PI;
      } else {
        grp.position.set(td.fixed, STREET_TOP_Y, td.start);
        grp.rotation.y = td.dir === 1 ? -Math.PI * 0.5 : Math.PI * 0.5;
      }
      this.scene.add(grp);
      this.movingCars.push({
        group: grp,
        axis: td.axis,
        min: td.min,
        max: td.max,
        pos: td.start,
        speed: td.speed,
        dir: td.dir,
      });
    });
  }

  private addCrowdCluster(cx: number, y: number, cz: number, count: number, radius: number): void {
    for (let i = 0; i < count; i++) {
      const ang = (i / Math.max(1, count)) * Math.PI * 2 + (Math.random() - 0.5) * 0.5;
      const r = radius * (0.35 + Math.random() * 0.65);
      const px = cx + Math.cos(ang) * r;
      const pz = cz + Math.sin(ang) * r;
      this.crowdData.push({
        x: px,
        y,
        z: pz,
        baseX: px,
        baseZ: pz,
        phase: Math.random() * Math.PI * 2,
        scale: 0.88 + Math.random() * 0.22,
        rotY: Math.random() * Math.PI * 2,
        hasHat: Math.random() < 0.45,
        hasSparkler: Math.random() < 0.28,
      });
    }
  }

  private addWalkingCrowdLine(
    cx: number,
    y: number,
    cz: number,
    count: number,
    axis: 'x' | 'z',
    span: number
  ): void {
    for (let i = 0; i < count; i++) {
      const u = count > 1 ? i / (count - 1) - 0.5 : 0;
      const px = axis === 'x' ? cx + u * span : cx;
      const pz = axis === 'z' ? cz + u * span : cz;
      this.crowdData.push({
        x: px,
        y,
        z: pz,
        baseX: px,
        baseZ: pz,
        walkAxis: axis,
        walkAmp: 1.8 + Math.random() * 2.2,
        walkSpeed: 0.45 + Math.random() * 0.35,
        phase: Math.random() * Math.PI * 2,
        scale: 0.88 + Math.random() * 0.2,
        rotY: axis === 'x' ? Math.PI * 0.5 : 0,
        hasHat: Math.random() < 0.35,
        hasSparkler: Math.random() < 0.2,
      });
    }
  }

  private buildAnimatedCrowd(): void {
    // Strictly placed on sidewalks, squares, balconies & Ünnepi tér — NEVER on playable tiles!
    // Mirrored East Market Square & Street Canyon
    this.addCrowdCluster(25.8, 0.08, 19.6, 14, 1.9);
    this.addCrowdCluster(25.0, 0.08, 12.6, 12, 1.6);
    this.addCrowdCluster(16.0, 0.16, 19.5, 13, 1.5); // Main St South sidewalk
    this.addCrowdCluster(11.4, 0.16, 19.5, 11, 1.4);
    this.addCrowdCluster(13.6, 0.16, 12.75, 10, 1.3); // Main St North sidewalk
    this.addCrowdCluster(1.2, 0.16, 19.0, 10, 1.5); // Crossroads corner crowd
    this.addCrowdCluster(-2.8, 0.16, 14.35, 13, 1.6); // Neon Alley café crowd
    this.addCrowdCluster(-12.2, 0.16, 14.35, 12, 1.6);
    this.addCrowdCluster(-22.45, 0.16, 6.2, 10, 1.1); // Glass Sky-Lift queue spectators

    // Outer background plaza & side-branch promenade spectators so the city bursts with life!
    this.addCrowdCluster(28.5, 0.08, 26.2, 14, 2.2);
    this.addCrowdCluster(-28.5, 0.08, 26.2, 14, 2.2);
    this.addCrowdCluster(-28.5, 0.08, -22.5, 16, 2.4);
    this.addCrowdCluster(28.5, 0.08, -22.5, 16, 2.4);
    // South Café Promenade guests & West Party Side-Plaza dancers!
    this.addCrowdCluster(17.8, 0.1, 26.4, 18, 2.8);
    this.addCrowdCluster(22.4, 0.1, 26.6, 12, 1.9);
    this.addCrowdCluster(-16.8, 0.1, 25.8, 20, 2.2);
    this.addCrowdCluster(-11.4, 0.1, 26.6, 14, 2.0);
    this.addCrowdCluster(-26.8, 0.1, 20.4, 12, 1.8);
    // Central Plaza Clock Monument crowd
    this.addCrowdCluster(8.2, 0.16, 20.6, 14, 1.7);

    // Strolling background pedestrians strictly along clear sidewalks, park & promenades!
    this.addWalkingCrowdLine(-14.5, 0.1, 28.4, 10, 'x', 24);
    this.addWalkingCrowdLine(19.0, 0.1, 28.4, 9, 'x', 18);
    this.addWalkingCrowdLine(-2.0, 0.08, -26.0, 16, 'x', 50);
    this.addWalkingCrowdLine(-32.8, 0.08, -4.0, 10, 'z', 24);
    this.addWalkingCrowdLine(30.4, 0.08, -6.0, 10, 'z', 26);
    this.addCrowdCluster(-74.9, 0.14, 40.2, 16, 2.8); // SW City Park visitors!
    this.addCrowdCluster(92.0, 0.14, 4.2, 14, 2.6); // East Harbor Plaza crowd!

    // Mirrored Ünnepi tér festival crowd gathered around the fountain, stalls & 00:00 Stage!
    this.addCrowdCluster(-5.4, PLAZA_TOP_Y, -10.8, 34, 3.5);
    this.addCrowdCluster(5.4, PLAZA_TOP_Y, -9.8, 20, 1.9);
    this.addCrowdCluster(-0.8, PLAZA_TOP_Y, -12.6, 18, 1.8);
    this.addCrowdCluster(-10.8, PLAZA_TOP_Y, -9.8, 18, 1.9);
    this.addCrowdCluster(2.6, PLAZA_TOP_Y, -6.0, 16, 1.5); // Cheering at foot of 00:00 red carpet!

    const n = this.crowdData.length;
    if (n === 0) return;

    const bodyGeo = new THREE.CapsuleGeometry(0.16, 0.34, 4, 8);
    this.crowdBodies = new THREE.InstancedMesh(
      bodyGeo,
      new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.72, metalness: 0.08 }),
      n
    );
    this.crowdHeads = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.135, 8, 8),
      new THREE.MeshStandardMaterial({ color: '#FDE2C4', roughness: 0.65 }),
      n
    );
    const hatIndices = this.crowdData.map((d, i) => (d.hasHat ? i : -1)).filter((i) => i >= 0);
    this.crowdHats = new THREE.InstancedMesh(
      new THREE.ConeGeometry(0.125, 0.28, 7),
      new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.4, metalness: 0.3 }),
      Math.max(1, hatIndices.length)
    );
    const spkIndices = this.crowdData.map((d, i) => (d.hasSparkler ? i : -1)).filter((i) => i >= 0);
    this.crowdSparklers = new THREE.InstancedMesh(
      new THREE.OctahedronGeometry(0.085, 0),
      new THREE.MeshBasicMaterial({ color: '#FEF08A' }),
      Math.max(1, spkIndices.length)
    );

    this.crowdData.forEach((_, i) => {
      _color.set(COAT_COLORS[i % COAT_COLORS.length]);
      this.crowdBodies!.setColorAt(i, _color);
    });
    hatIndices.forEach((origIdx, hi) => {
      _color.set(NEON_PALETTE[origIdx % NEON_PALETTE.length]);
      this.crowdHats!.setColorAt(hi, _color);
    });
    if (this.crowdBodies.instanceColor) this.crowdBodies.instanceColor.needsUpdate = true;
    if (this.crowdHats.instanceColor) this.crowdHats.instanceColor.needsUpdate = true;

    this.crowdBodies.frustumCulled = false;
    this.crowdHeads.frustumCulled = false;
    this.crowdHats.frustumCulled = false;
    this.crowdSparklers.frustumCulled = false;
    this.scene.add(this.crowdBodies, this.crowdHeads, this.crowdHats, this.crowdSparklers);
    this.updateCrowdTransforms();
  }

  private updateCrowdTransforms(): void {
    if (!this.crowdBodies || !this.crowdHeads || !this.crowdHats || !this.crowdSparklers) return;
    const speed = 3.2 + this.crowdExcitement * 7.5;
    const amp = 0.05 + this.crowdExcitement * 0.22;
    let hi = 0;
    let si = 0;
    for (let i = 0; i < this.crowdData.length; i++) {
      const d = this.crowdData[i];
      if (d.walkAxis && d.walkAmp && d.walkSpeed) {
        const offset = Math.sin(this.elapsed * d.walkSpeed + d.phase) * d.walkAmp;
        d.x = d.walkAxis === 'x' ? d.baseX + offset : d.baseX;
        d.z = d.walkAxis === 'z' ? d.baseZ + offset : d.baseZ;
      }
      const bounce = Math.abs(Math.sin(this.elapsed * speed + d.phase)) * amp;
      const sway = Math.sin(this.elapsed * 2.1 + d.phase) * 0.07;
      _euler.set(0, d.rotY, sway);
      _quat.setFromEuler(_euler);
      _scale.setScalar(d.scale);

      _v3.set(d.x, d.y + 0.34 * d.scale + bounce, d.z);
      _mat4.compose(_v3, _quat, _scale);
      this.crowdBodies.setMatrixAt(i, _mat4);

      _v3.set(d.x, d.y + 0.72 * d.scale + bounce, d.z);
      _mat4.compose(_v3, _quat, _scale);
      this.crowdHeads.setMatrixAt(i, _mat4);

      if (d.hasHat) {
        _v3.set(d.x, d.y + 0.94 * d.scale + bounce, d.z);
        _mat4.compose(_v3, _quat, _scale);
        this.crowdHats.setMatrixAt(hi++, _mat4);
      }
      if (d.hasSparkler) {
        const flicker = 0.65 + Math.abs(Math.sin(this.elapsed * 16 + d.phase * 3)) * 0.95;
        _scale.setScalar(d.scale * flicker);
        _v3.set(
          d.x + Math.cos(d.phase) * 0.22,
          d.y + 0.78 * d.scale + bounce,
          d.z + Math.sin(d.phase) * 0.22
        );
        _mat4.compose(_v3, _quat, _scale);
        this.crowdSparklers.setMatrixAt(si++, _mat4);
      }
    }
    this.crowdBodies.instanceMatrix.needsUpdate = true;
    this.crowdHeads.instanceMatrix.needsUpdate = true;
    this.crowdHats.instanceMatrix.needsUpdate = true;
    this.crowdSparklers.instanceMatrix.needsUpdate = true;
  }

  private buildAmbientConfetti(): void {
    const count = 160;
    const pos = new Float32Array(count * 3);
    const cols = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 62;
      pos[i * 3 + 1] = 2 + Math.random() * 26;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 52;
      _color.set(FIREWORK_COLORS[i % FIREWORK_COLORS.length]);
      cols[i * 3] = _color.r;
      cols[i * 3 + 1] = _color.g;
      cols[i * 3 + 2] = _color.b;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    this.confettiPoints = new THREE.Points(
      geo,
      new THREE.PointsMaterial({ size: 0.34, vertexColors: true, transparent: true, opacity: 0.8 })
    );
    this.scene.add(this.confettiPoints);
  }

  private buildGoldAura(): THREE.Group {
    const grp = new THREE.Group();
    this.diceGoldHaloOuter = new THREE.Mesh(
      new THREE.TorusGeometry(1.18, 0.045, 8, 36),
      new THREE.MeshBasicMaterial({ color: '#FDE047', transparent: true, opacity: 0.72 })
    );
    this.diceGoldHaloInner = new THREE.Mesh(
      new THREE.TorusGeometry(0.96, 0.035, 8, 30),
      new THREE.MeshBasicMaterial({ color: '#FFFFFF', transparent: true, opacity: 0.78 })
    );
    this.diceGoldLight = new THREE.PointLight('#FDE047', 6, 8);
    grp.add(this.diceGoldHaloOuter, this.diceGoldHaloInner, this.diceGoldLight);
    for (let i = 0; i < 6; i++) {
      const m = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.09, 0),
        new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? '#FEF08A' : '#FFFFFF' })
      );
      grp.add(m);
      this.diceGoldOrbs.push({ mesh: m, angle: (i / 6) * Math.PI * 2, r: 1.08 });
    }
    grp.visible = false;
    return grp;
  }

  private buildHeroDie(): THREE.Group {
    const grp = new THREE.Group();
    const size = 1.24;
    const half = size * 0.5 + 0.004;
    const coreGeo = new RoundedBoxGeometry(size, size, size, 4, 0.16);
    this.diceCoreMat = new THREE.MeshPhysicalMaterial({
      color: '#F8FAFC',
      roughness: 0.18,
      metalness: 0.06,
      clearcoat: 0.85,
      clearcoatRoughness: 0.1,
    });
    grp.add(new THREE.Mesh(coreGeo, this.diceCoreMat));

    // Exact oriented face plates matching FACE_TO_CAMERA_QUAT below (opposite faces sum to 7!)
    const faceConfigs: Array<{ val: number; pos: [number, number, number]; rot: [number, number, number] }> = [
      { val: 3, pos: [0, 0, half], rot: [0, 0, 0] }, // +Z
      { val: 4, pos: [0, 0, -half], rot: [0, Math.PI, 0] }, // -Z
      { val: 2, pos: [half, 0, 0], rot: [0, Math.PI / 2, 0] }, // +X
      { val: 5, pos: [-half, 0, 0], rot: [0, -Math.PI / 2, 0] }, // -X
      { val: 1, pos: [0, half, 0], rot: [-Math.PI / 2, 0, 0] }, // +Y
      { val: 6, pos: [0, -half, 0], rot: [Math.PI / 2, 0, 0] }, // -Y
    ];
    const plateGeo = new THREE.PlaneGeometry(size * 0.82, size * 0.82);
    this.diceFaceMats = [];
    faceConfigs.forEach(({ val, pos, rot }) => {
      const tex = createDiceFaceTexture(val, this.maxAniso);
      this.disposables.push(tex);
      const mat = new THREE.MeshPhysicalMaterial({
        map: tex,
        roughness: 0.16,
        metalness: 0.04,
        clearcoat: 0.85,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      });
      this.diceFaceMats.push({ val, mat });
      const plate = new THREE.Mesh(plateGeo, mat);
      plate.position.set(pos[0], pos[1], pos[2]);
      plate.rotation.set(rot[0], rot[1], rot[2]);
      grp.add(plate);
    });
    return grp;
  }

  public setDiceStyle(style: DiceStyle): void {
    if (this.diceStyle === style) return;
    this.diceStyle = style;
    const isGold = style === 'gold';
    this.diceCoreMat.color.set(isGold ? '#F59E0B' : '#F8FAFC');
    this.diceCoreMat.metalness = isGold ? 0.78 : 0.06;
    this.diceCoreMat.roughness = isGold ? 0.18 : 0.18;
    this.diceCoreMat.emissive.set(isGold ? '#78350F' : '#000000');
    this.diceCoreMat.emissiveIntensity = isGold ? 0.35 : 0;
    this.diceCoreMat.needsUpdate = true;

    this.diceFaceMats.forEach(({ val, mat }) => {
      mat.map?.dispose();
      const tex = isGold
        ? createGoldenDiceFaceTexture(val, this.maxAniso)
        : createDiceFaceTexture(val, this.maxAniso);
      this.disposables.push(tex);
      mat.map = tex;
      mat.metalness = isGold ? 0.62 : 0.04;
      mat.roughness = isGold ? 0.18 : 0.16;
      mat.needsUpdate = true;
    });
    this.diceGoldAura.visible = isGold;
  }

  public setDiceMode(mode: DiceVisualMode): void {
    this.diceMode = mode;
    if (mode === 'hidden') {
      this.diceScale = 0;
      this.diceStage.visible = false;
    } else {
      this.diceStage.visible = true;
    }
  }

  public rollDiceTo(resultValue: number, onSettled?: () => void): void {
    this.diceMode = 'rolling';
    this.diceRollTimer = 0;
    const rnd = () => {
      if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
        const a = new Uint32Array(1);
        crypto.getRandomValues(a);
        return a[0] / 4294967296;
      }
      return Math.random();
    };
    this.diceRollDuration =
      this.diceStyle === 'gold' ? 1.45 + rnd() * 0.85 : 1.18 + rnd() * 0.78;
    this.diceResultCb = onSettled;
    this.diceBounceFlags = [false, false, false];
    this.diceSquash = 1.0;
    this.diceSquashVel = 0;
    const sx = rnd() < 0.5 ? -1 : 1;
    const sy = rnd() < 0.5 ? -1 : 1;
    const sz = rnd() < 0.5 ? -1 : 1;
    this.diceSpinAxis
      .set(sx * (0.55 + rnd() * 0.9), sy * (0.5 + rnd() * 0.95), sz * (0.3 + rnd() * 0.75))
      .normalize();
    // Exact rotations bringing each face plate directly to +Z (facing the camera!)
    const eMap: Record<number, [number, number, number]> = {
      1: [Math.PI / 2, 0, 0], // +Y -> +Z
      2: [0, -Math.PI / 2, 0], // +X -> +Z
      3: [0, 0, 0], // +Z -> +Z
      4: [0, Math.PI, 0], // -Z -> +Z
      5: [0, Math.PI / 2, 0], // -X -> +Z
      6: [-Math.PI / 2, 0, 0], // -Y -> +Z
    };
    const [rx, ry, rz] = eMap[Math.max(1, Math.min(6, resultValue))] ?? [0, 0, 0];
    this.diceTargetQuat.setFromEuler(new THREE.Euler(rx, ry, rz));
  }

  private fireDiceImpactFX(): void {
    const isGold = this.diceStyle === 'gold';
    this.diceImpactTimer = 0;
    (this.diceImpactRing.material as THREE.MeshBasicMaterial).color.set(isGold ? '#FACC15' : '#38BDF8');
    (this.diceImpactRing.material as THREE.MeshBasicMaterial).opacity = 0.95;
    this.diceImpactRing.scale.setScalar(0.85);
    this.diceSparks.forEach((sp, i) => {
      const ang = (i / this.diceSparks.length) * Math.PI * 2 + (Math.random() - 0.5) * 0.25;
      const spd = (isGold ? 4.4 : 3.6) + Math.random() * 2.4;
      sp.mesh.position.set(0, 0, 0.1);
      sp.vel.set(Math.cos(ang) * spd, Math.sin(ang) * spd + 0.6, (Math.random() - 0.3) * 1.4);
      sp.age = 0;
      sp.life = 0.45 + Math.random() * 0.32;
      sp.mesh.visible = true;
      (sp.mesh.material as THREE.MeshBasicMaterial).color.set(
        isGold
          ? i % 2 === 0
            ? '#FEF08A'
            : '#F59E0B'
          : FIREWORK_COLORS[i % FIREWORK_COLORS.length]
      );
      (sp.mesh.material as THREE.MeshBasicMaterial).opacity = 1;
    });
  }

  public setPaused(p: boolean): void {
    if (this.paused === p || this.disposed) return;
    this.paused = p;
    if (p) {
      cancelAnimationFrame(this.frameId);
      window.clearTimeout(this.frameId);
    } else {
      this.clock.getDelta();
      this.tick();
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

  public setHighlightTile(index: number | null): void {
    this.highlightTileIndex = index;
    if (index === null) {
      this.highlightTileRing.visible = false;
    } else {
      const t = SILVESTER_TILES[Math.max(0, Math.min(35, index))];
      this.highlightTileRing.position.set(t.x, t.y + DISC_Y + 0.05, t.z);
      this.highlightTileRing.visible = true;
    }
  }

  public syncPlayers(players: Player[], positions: Record<string, number>, activeId: string): void {
    this.activePlayerId = activeId;
    this.targetPositions = { ...positions };

    const keepIds = new Set(players.map((p) => p.id));
    for (const [id, actor] of this.pawns.entries()) {
      if (!keepIds.has(id)) {
        this.scene.remove(actor.group);
        this.pawns.delete(id);
      }
    }

    const tileBuckets = new Map<number, string[]>();
    players.forEach((p) => {
      const idx = Math.max(0, Math.min(35, positions[p.id] ?? p.position ?? 0));
      const arr = tileBuckets.get(idx) ?? [];
      arr.push(p.id);
      tileBuckets.set(idx, arr);
    });

    players.forEach((p) => {
      let actor = this.pawns.get(p.id);
      if (!actor) {
        actor = this.createPawnActor(p);
        this.pawns.set(p.id, actor);
        this.scene.add(actor.group);
      }
      const idx = Math.max(0, Math.min(35, positions[p.id] ?? p.position ?? 0));
      const t = SILVESTER_TILES[idx];
      const bucket = tileBuckets.get(idx) ?? [p.id];
      const slot = bucket.indexOf(p.id);
      const count = bucket.length;
      const spread = count > 1 ? 0.5 : 0;
      const ang = (slot / Math.max(1, count)) * Math.PI * 2;
      const wx = t.x + Math.cos(ang) * spread;
      const wz = t.z + Math.sin(ang) * spread;
      const wy = t.y + PAWN_Y;

      if (actor.hopProgress >= 1) {
        const dist = Math.hypot(wx - actor.currentX, wz - actor.currentZ);
        if (dist > 0.08) {
          actor.hopFrom.set(actor.currentX, actor.currentY, actor.currentZ);
          actor.hopTo.set(wx, wy, wz);
          actor.hopProgress = 0;
          actor.hopDuration = dist > 5 ? 0.55 : 0.28;
        }
      }
      actor.haloMesh.visible =
        p.id === activeId && this.cameraMode !== 'lobby' && this.cameraMode !== 'title';
    });
  }

  private createPawnActor(p: Player): PawnActor {
    const group = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({
      color: p.colorTheme.hex,
      roughness: 0.28,
      metalness: 0.22,
    });
    const bodyMesh = new THREE.Mesh(this.sharedPawnBodyGeo, mat);
    bodyMesh.castShadow = !this.isSoftwareGl;
    bodyMesh.scale.setScalar(1.05);
    group.add(bodyMesh);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.3, 14, 14), mat);
    head.position.y = 1.24;
    group.add(head);

    const shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(1.15, 1.15),
      new THREE.MeshBasicMaterial({
        map: this.sharedContactShadowTex,
        transparent: true,
        opacity: 0.48,
        depthWrite: false,
      })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.02;
    group.add(shadow);

    const haloMesh = new THREE.Mesh(
      new THREE.TorusGeometry(0.65, 0.08, 8, 24).rotateX(Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: '#FEF08A' })
    );
    haloMesh.position.y = 0.1;
    haloMesh.visible = false;
    group.add(haloMesh);

    const initials = (p.name.trim().slice(0, 2) || '?').toUpperCase();
    const badgeTex = createPawnBadgeTexture(initials, p.colorTheme.hex, p.colorTheme.darkHex, this.maxAniso);
    this.disposables.push(badgeTex);
    const badgeMesh = new THREE.Mesh(
      new THREE.CircleGeometry(0.34, 24),
      new THREE.MeshBasicMaterial({ map: badgeTex, side: THREE.DoubleSide })
    );
    badgeMesh.position.y = 1.92;
    group.add(badgeMesh);

    const t0 = SILVESTER_TILES[0];
    group.position.set(t0.x, t0.y + PAWN_Y, t0.z);

    return {
      playerId: p.id,
      group,
      bodyMesh,
      haloMesh,
      badgeMesh,
      currentX: t0.x,
      currentY: t0.y + PAWN_Y,
      currentZ: t0.z,
      hopFrom: new THREE.Vector3(t0.x, t0.y + PAWN_Y, t0.z),
      hopTo: new THREE.Vector3(t0.x, t0.y + PAWN_Y, t0.z),
      hopProgress: 1,
      hopDuration: 0.28,
      squashScale: 1,
      squashVel: 0,
      clashTimer: 0,
      colorHex: p.colorTheme.hex,
    };
  }

  private getParticleMaterial(colorHex: string): THREE.MeshBasicMaterial {
    let mat = this.particleMatCache.get(colorHex);
    if (!mat) {
      mat = new THREE.MeshBasicMaterial({ color: colorHex });
      this.particleMatCache.set(colorHex, mat);
    }
    return mat;
  }

  private emitBurst(x: number, y: number, z: number, colorHex: string, count = 24, speed = 7.5): void {
    const mat = this.getParticleMaterial(colorHex);
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(this.particleGeo, mat);
      mesh.position.set(x, y, z);
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const spd = speed * (0.45 + Math.random() * 0.72);
      const vel = new THREE.Vector3(
        Math.sin(phi) * Math.cos(theta) * spd,
        Math.cos(phi) * spd + 1.2,
        Math.sin(phi) * Math.sin(theta) * spd
      );
      this.scene.add(mesh);
      this.particles.push({
        mesh,
        vel,
        age: 0,
        life: 0.75 + Math.random() * 0.65,
        gravity: 9.2,
        baseScale: 0.8 + Math.random() * 0.95,
      });
    }
  }

  private makeRocketMesh(colorHex: string): THREE.Group {
    const grp = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.2, 1.0, 8),
      new THREE.MeshStandardMaterial({ color: '#FFFFFF', emissive: colorHex, emissiveIntensity: 0.5 })
    );
    const nose = new THREE.Mesh(
      new THREE.ConeGeometry(0.24, 0.52, 8),
      new THREE.MeshStandardMaterial({ color: colorHex, emissive: colorHex, emissiveIntensity: 0.9 })
    );
    nose.position.y = 0.74;
    const glow = new THREE.Mesh(
      new THREE.SphereGeometry(0.26, 8, 8),
      new THREE.MeshBasicMaterial({ color: '#FEF08A' })
    );
    glow.position.y = -0.56;
    grp.add(body, nose, glow);
    return grp;
  }

  private emitShockwave(x: number, y: number, z: number, colorHex: string): void {
    for (const sw of this.shockwaves) {
      if (sw.life > 0) continue;
      sw.life = sw.maxLife;
      sw.mesh.position.set(x, y, z);
      sw.mesh.scale.setScalar(0.5);
      (sw.mesh.material as THREE.MeshBasicMaterial).color.set(colorHex);
      (sw.mesh.material as THREE.MeshBasicMaterial).opacity = 0.96;
      sw.mesh.visible = true;
      break;
    }
  }

  public triggerBurstAtTile(tileIndex: number, colorHex = '#FACC15', count = 26): void {
    const t = SILVESTER_TILES[Math.max(0, Math.min(35, tileIndex))];
    this.emitBurst(t.x, t.y + 0.85, t.z, colorHex, count, 6.4);
    this.emitShockwave(t.x, t.y + DISC_Y + 0.08, t.z, colorHex);
  }

  public triggerTileClash(tileIndex: number, challengerId: string, opponentId: string): void {
    const t = SILVESTER_TILES[Math.max(0, Math.min(35, tileIndex))];
    this.emitShockwave(t.x, t.y + DISC_Y + 0.1, t.z, '#FDE047');
    this.emitShockwave(t.x, t.y + DISC_Y + 0.42, t.z, '#F43F5E');
    this.emitShockwave(t.x, t.y + DISC_Y + 0.78, t.z, '#38BDF8');
    this.emitBurst(t.x, t.y + 1.0, t.z, '#FDE047', 22, 7.6);
    this.emitBurst(t.x, t.y + 1.0, t.z, '#F43F5E', 18, 7.2);
    this.emitBurst(t.x, t.y + 1.0, t.z, '#38BDF8', 14, 6.8);
    this.screenShake = 0.85;
    this.crowdExcitement = 1.2;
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

  private buildSilvesterWonders(): void {
    // 1. Shockwave expanding ring pool for landings & clashes
    const swGeo = new THREE.TorusGeometry(1.15, 0.11, 8, 32).rotateX(Math.PI / 2);
    for (let i = 0; i < 10; i++) {
      const m = new THREE.Mesh(
        swGeo,
        new THREE.MeshBasicMaterial({ color: '#FDE047', transparent: true, opacity: 0, depthWrite: false })
      );
      m.visible = false;
      this.scene.add(m);
      this.shockwaves.push({ mesh: m, life: 0, maxLife: 0.72 });
    }

    // 2. Towering illuminated New Year's Ferris Wheel on the East/North-East festival horizon
    const fwGroup = new THREE.Group();
    fwGroup.position.set(54, 0, -34);
    fwGroup.rotation.y = -0.58;
    const fwR = 16.5;
    const hubY = 20.5;
    const steelMat = new THREE.MeshStandardMaterial({ color: '#334155', metalness: 0.65, roughness: 0.35 });
    const legGeo = new THREE.CylinderGeometry(0.42, 0.62, 23.5, 8);
    const legPositions: Array<[number, number, number]> = [
      [-6.5, 10.5, 2.2],
      [6.5, 10.5, 2.2],
      [-6.5, 10.5, -2.2],
      [6.5, 10.5, -2.2],
    ];
    legPositions.forEach(([lx, ly, lz]) => {
      const leg = new THREE.Mesh(legGeo, steelMat);
      leg.position.set(lx, ly, lz);
      leg.rotation.z = lx > 0 ? 0.28 : -0.28;
      fwGroup.add(leg);
    });
    const baseDeck = new THREE.Mesh(new THREE.BoxGeometry(19, 1.2, 8.5), steelMat);
    baseDeck.position.y = 0.6;
    fwGroup.add(baseDeck);

    const rotor = new THREE.Group();
    rotor.position.set(0, hubY, 0);
    const rimMatGold = new THREE.MeshBasicMaterial({ color: '#FDE047' });
    const rimMatCyan = new THREE.MeshBasicMaterial({ color: '#38BDF8' });
    const rimF = new THREE.Mesh(new THREE.TorusGeometry(fwR, 0.34, 8, 40), rimMatGold);
    rimF.position.z = 1.4;
    const rimB = new THREE.Mesh(new THREE.TorusGeometry(fwR, 0.34, 8, 40), rimMatCyan);
    rimB.position.z = -1.4;
    const innerRim = new THREE.Mesh(new THREE.TorusGeometry(fwR * 0.66, 0.16, 6, 32), new THREE.MeshBasicMaterial({ color: '#F43F5E' }));
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.4, 3.8, 12).rotateX(Math.PI / 2), rimMatGold);
    rotor.add(rimF, rimB, innerRim, hub);

    const numGondolas = 16;
    const spokeGeo = new THREE.CylinderGeometry(0.11, 0.11, fwR * 2, 6);
    const gondolaGeo = new THREE.BoxGeometry(1.85, 1.65, 2.2);
    for (let i = 0; i < numGondolas; i++) {
      const a = (i / numGondolas) * Math.PI * 2;
      if (i < numGondolas / 2) {
        const spoke = new THREE.Mesh(spokeGeo, steelMat);
        spoke.rotation.z = a;
        rotor.add(spoke);
      }
      const gx = Math.cos(a) * fwR;
      const gy = Math.sin(a) * fwR;
      const gPivot = new THREE.Group();
      gPivot.position.set(gx, gy, 0);
      const col = NEON_PALETTE[i % NEON_PALETTE.length];
      const cabin = new THREE.Mesh(
        gondolaGeo,
        new THREE.MeshBasicMaterial({ color: col })
      );
      cabin.position.y = -1.05;
      const roof = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.25, 2.4), steelMat);
      roof.position.y = -0.15;
      gPivot.add(cabin, roof);
      rotor.add(gPivot);
      this.ferrisGondolas.push(gPivot);
    }
    fwGroup.add(rotor);
    this.ferrisWheelRotor = rotor;
    this.scene.add(fwGroup);

    // 3. Drifting illuminated party blimp / zeppelin with glowing BUÉK sign
    const blimp = new THREE.Group();
    const hull = new THREE.Mesh(
      new THREE.SphereGeometry(3.2, 20, 14),
      new THREE.MeshStandardMaterial({ color: '#1E293B', metalness: 0.55, roughness: 0.28, emissive: '#312E81', emissiveIntensity: 0.45 })
    );
    hull.scale.set(2.45, 0.92, 0.92);
    blimp.add(hull);
    const band = new THREE.Mesh(
      new THREE.TorusGeometry(2.96, 0.14, 8, 28).rotateY(Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: '#FDE047' })
    );
    blimp.add(band);
    const gondola = new THREE.Mesh(
      new THREE.BoxGeometry(3.6, 1.0, 1.15),
      new THREE.MeshStandardMaterial({ color: '#0F172A', emissive: '#FDE047', emissiveIntensity: 0.4 })
    );
    gondola.position.y = -3.35;
    blimp.add(gondola);
    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(7.2, 24, 16, 1, true),
      new THREE.MeshBasicMaterial({
        color: '#FEF08A',
        transparent: true,
        opacity: 0.08,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    cone.position.y = -15.4;
    blimp.add(cone);

    // Canvas banner reading "BUÉK!" on both sides of the blimp
    const bCanvas = document.createElement('canvas');
    bCanvas.width = 256;
    bCanvas.height = 64;
    const bCtx = bCanvas.getContext('2d');
    if (bCtx) {
      bCtx.fillStyle = '#0F172A';
      bCtx.fillRect(0, 0, 256, 64);
      bCtx.strokeStyle = '#FDE047';
      bCtx.lineWidth = 4;
      bCtx.strokeRect(4, 4, 248, 56);
      bCtx.fillStyle = '#FDE047';
      bCtx.font = 'bold 40px sans-serif';
      bCtx.textAlign = 'center';
      bCtx.textBaseline = 'middle';
      bCtx.fillText('BUÉK!', 128, 34);
    }
    const signTex = new THREE.CanvasTexture(bCanvas);
    signTex.colorSpace = THREE.SRGBColorSpace;
    this.disposables.push(signTex);
    const signMat = new THREE.MeshBasicMaterial({ map: signTex });
    const signF = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 1.8), signMat);
    signF.position.set(0, 0.1, 3.05);
    const signB = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 1.8), signMat);
    signB.position.set(0, 0.1, -3.05);
    signB.rotation.y = Math.PI;
    blimp.add(signF, signB);

    const navGeo = new THREE.SphereGeometry(0.32, 8, 8);
    const navLeft = new THREE.Mesh(navGeo, new THREE.MeshBasicMaterial({ color: '#F43F5E' }));
    navLeft.position.set(-7.6, 0, 0);
    const navRight = new THREE.Mesh(navGeo, new THREE.MeshBasicMaterial({ color: '#2DD4BF' }));
    navRight.position.set(7.6, 0, 0);
    blimp.add(navLeft, navRight);
    this.blimpNavLights.push(navLeft, navRight);

    this.partyBlimp = blimp;
    this.scene.add(blimp);

    // 4. Bobbing colorful festive party balloon clusters around outer city skyline
    const balGeo = new THREE.SphereGeometry(0.75, 10, 10);
    const balSpots: Array<[number, number, number]> = [
      [-32, 7.5, -18],
      [-22, 9.2, 22],
      [26, 8.8, 20],
      [34, 10.5, -16],
      [-6, 13.5, -34],
      [18, 12.2, -32],
    ];
    balSpots.forEach(([bx, by, bz], idx) => {
      const bg = new THREE.Group();
      for (let k = 0; k < 4; k++) {
        const m = new THREE.Mesh(
          balGeo,
          new THREE.MeshBasicMaterial({ color: NEON_PALETTE[(idx + k) % NEON_PALETTE.length] })
        );
        m.position.set(
          Math.cos(k * 1.57) * 0.95,
          (k % 2) * 0.85,
          Math.sin(k * 1.57) * 0.95
        );
        m.scale.set(0.95, 1.15, 0.95);
        bg.add(m);
      }
      bg.position.set(bx, by, bz);
      this.scene.add(bg);
      this.balloonClusters.push({
        group: bg,
        baseY: by,
        phase: idx * 1.35,
        speed: 1.05 + (idx % 3) * 0.22,
      });
    });
  }

  public triggerRocketSalvo(targetTileIndices: number[], onComplete?: () => void): void {
    this.setCameraMode('overview');
    this.crowdExcitement = 1.0;
    const uniqueTargets = targetTileIndices.slice(0, 4);
    let completed = 0;

    uniqueTargets.forEach((tileIdx, i) => {
      const tid = window.setTimeout(() => {
        if (this.disposed) return;
        const pad = this.launchPads[i % this.launchPads.length] ?? new THREE.Vector3(0, 11.1, -18);
        const t = SILVESTER_TILES[Math.max(0, Math.min(35, tileIdx))];
        const colorHex = FIREWORK_COLORS[i % FIREWORK_COLORS.length];

        const warnRing = new THREE.Mesh(
          new THREE.TorusGeometry(1.5, 0.14, 10, 32).rotateX(Math.PI / 2),
          new THREE.MeshBasicMaterial({ color: '#F43F5E', transparent: true, opacity: 0.96 })
        );
        warnRing.position.set(t.x, t.y + DISC_Y + 0.08, t.z);
        this.scene.add(warnRing);

        soundEngine.playRocketLaunch(i * 60);
        const mesh = this.makeRocketMesh(colorHex);
        mesh.position.copy(pad);
        this.scene.add(mesh);

        this.rockets.push({
          mesh,
          start: pad.clone(),
          end: new THREE.Vector3(t.x, t.y + 0.85, t.z),
          peakHeight: 22 + i * 2.4,
          elapsed: 0,
          duration: 1.45,
          colorHex,
          exploded: false,
          isFinale: false,
          warningRing: warnRing,
          onExplode: () => {
            this.screenShake = Math.max(this.screenShake, 0.6);
            soundEngine.playFireworkBoom(1.0);
            this.emitBurst(t.x, t.y + 1.05, t.z, colorHex, 38, 9.2);
            this.emitBurst(t.x, t.y + 1.25, t.z, '#FEF08A', 24, 6.6);
            completed += 1;
            if (completed >= uniqueTargets.length) {
              const doneId = window.setTimeout(() => {
                this.crowdExcitement = 0.25;
                if (!this.disposed) onComplete?.();
              }, 850);
              this.salvoTimers.push(doneId);
            }
          },
        });
      }, 450 + i * 520);
      this.salvoTimers.push(tid);
    });
  }

  public triggerVictoryFireworks(onComplete?: () => void): void {
    this.setCameraMode('victory');
    this.crowdExcitement = 1.3;
    const totalRockets = 15;
    for (let i = 0; i < totalRockets; i++) {
      const tid = window.setTimeout(() => {
        if (this.disposed) return;
        const pad = this.launchPads[i % this.launchPads.length] ?? new THREE.Vector3(0, 11.1, -18);
        const colorHex = FIREWORK_COLORS[i % FIREWORK_COLORS.length];
        const dest = new THREE.Vector3(
          pad.x + (Math.random() - 0.5) * 22,
          21 + Math.random() * 14,
          pad.z + (Math.random() - 0.5) * 14
        );
        soundEngine.playRocketLaunch((i % 5) * 75 - 100);
        const mesh = this.makeRocketMesh(colorHex);
        mesh.position.copy(pad);
        this.scene.add(mesh);
        this.rockets.push({
          mesh,
          start: pad.clone(),
          end: dest,
          peakHeight: dest.y + 2,
          elapsed: 0,
          duration: 0.92 + Math.random() * 0.45,
          colorHex,
          exploded: false,
          isFinale: true,
          onExplode: () => {
            this.screenShake = Math.max(this.screenShake, 0.28);
            soundEngine.playFireworkBoom(0.88);
            this.emitBurst(dest.x, dest.y, dest.z, colorHex, 44, 10.8);
            this.emitBurst(
              dest.x,
              dest.y,
              dest.z,
              FIREWORK_COLORS[(i + 2) % FIREWORK_COLORS.length],
              28,
              7.5
            );
          },
        });
      }, 140 + i * 290);
      this.salvoTimers.push(tid);
    }

    const doneId = window.setTimeout(() => {
      if (!this.disposed) onComplete?.();
    }, 5400);
    this.salvoTimers.push(doneId);
  }

  private handlePointerDown = (e: PointerEvent): void => {
    if (this.diceMode !== 'ready') return;
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.camera);
    if (this.raycaster.intersectObject(this.diceCube, true).length > 0) {
      this.onDiceClickCb?.();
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
      const angle = Math.PI * 0.42 + this.elapsed * 0.1;
      const radius = 53.0;
      const height = 26.0 + Math.sin(this.elapsed * 0.22) * 3.0;
      this.desiredCamPos.set(Math.cos(angle) * radius, height, Math.sin(angle) * radius);
      this.desiredTarget.set(0, 5.6, -1.0);
    } else if (this.cameraMode === 'lobby') {
      const sway = Math.sin(this.elapsed * 0.22) * 7.0;
      this.desiredCamPos.set(sway, 27.5, 49.0);
      this.desiredTarget.set(0, 5.4, -0.5);
    } else if (this.cameraMode === 'victory') {
      const sway = Math.sin(this.elapsed * 0.35) * 8.5;
      this.desiredCamPos.set(2.6 + sway, 18.0, 25.0);
      this.desiredTarget.set(2.6, 17.5, -13.5);
    } else if (this.cameraMode === 'turn_focus' || this.cameraMode === 'follow_pawn') {
      const actor = this.pawns.get(this.focusPlayerId || this.activePlayerId);
      if (actor) {
        // Stage-aware camera tuned for unobstructed street-canyon & skyline sightlines!
        const isStreetLevel = actor.currentY < 2.0;
        const isRooftop = !isStreetLevel && actor.currentZ > -4.5;
        if (isStreetLevel) {
          if (actor.currentX > 8.5 && actor.currentZ > 13.0) {
            // East Market Square & Main Street Canyon: high diagonal SE vantage right down the canyon!
            this.desiredCamPos.set(
              THREE.MathUtils.clamp(actor.currentX + 7.2, 10, 30.2),
              actor.currentY + 12.2,
              THREE.MathUtils.clamp(actor.currentZ + 9.4, 20, 28.5)
            );
            this.desiredTarget.set(actor.currentX - 2.6, actor.currentY + 1.1, actor.currentZ - 0.8);
          } else if (actor.currentX <= -17.0) {
            // West corner & Glass Sky-Lift approach: clear SE view up the open avenue toward the lift!
            this.desiredCamPos.set(-9.6, actor.currentY + 11.8, Math.min(25.2, actor.currentZ + 11.2));
            this.desiredTarget.set(-19.2, actor.currentY + 2.0, actor.currentZ - 2.4);
          } else {
            // Central Crossroads & West Neon Alley: cleanly elevated above roofs/awnings/garlands!
            this.desiredCamPos.set(
              THREE.MathUtils.clamp(actor.currentX + 5.2, -16, 20),
              actor.currentY + 12.8,
              Math.min(26.5, actor.currentZ + 11.8)
            );
            this.desiredTarget.set(actor.currentX - 1.8, actor.currentY + 1.1, actor.currentZ - 0.9);
          }
        } else if (isRooftop) {
          this.desiredCamPos.set(
            THREE.MathUtils.clamp(actor.currentX * 0.82 - 2.0, -24, 24),
            actor.currentY + 12.8,
            actor.currentZ + 19.6
          );
          this.desiredTarget.set(actor.currentX + 0.8, actor.currentY + 0.9, actor.currentZ - 0.6);
        } else {
          this.desiredCamPos.set(
            THREE.MathUtils.clamp(actor.currentX * 0.78, -20, 20),
            actor.currentY + 12.5,
            actor.currentZ + 18.8
          );
          this.desiredTarget.set(actor.currentX * 0.85, actor.currentY + 0.8, actor.currentZ - 0.8);
        }
      }
    } else if (this.cameraMode === 'roll') {
      this.desiredCamPos.set(0, 27.5, 45.5);
      this.desiredTarget.set(0, 5.2, -0.5);
    } else {
      this.desiredCamPos.set(0, 31.0, 51.0);
      this.desiredTarget.set(0, 5.2, -0.8);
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

    if (this.screenShake > 0.01) {
      this.camera.position.x += (Math.random() - 0.5) * this.screenShake;
      this.camera.position.y += (Math.random() - 0.5) * this.screenShake;
      this.screenShake *= Math.pow(0.08, dt);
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

    // Update impact shockwave ring & camera-space sparkle burst!
    if (this.diceImpactTimer < 0.55) {
      this.diceImpactTimer += dt;
      const u = Math.min(1, this.diceImpactTimer / 0.55);
      this.diceImpactRing.scale.setScalar(0.85 + u * (isGold ? 2.65 : 2.15));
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
      sp.vel.y -= 5.2 * dt;
      sp.mesh.position.addScaledVector(sp.vel, dt);
      sp.mesh.rotation.x += dt * 8;
      sp.mesh.rotation.y += dt * 10;
      const fade = Math.max(0, 1 - sp.age / sp.life);
      sp.mesh.scale.setScalar(fade * (isGold ? 1.25 : 1.0));
      (sp.mesh.material as THREE.MeshBasicMaterial).opacity = fade;
    }

    // Spring squash & stretch recovery
    const sqForce = (1.0 - this.diceSquash) * 180;
    this.diceSquashVel = (this.diceSquashVel + sqForce * dt) * Math.pow(0.05, dt);
    this.diceSquash = THREE.MathUtils.clamp(this.diceSquash + this.diceSquashVel * dt, 0.72, 1.3);
    const invXZ = 1 / Math.sqrt(Math.max(0.6, this.diceSquash));

    if (isGold && this.diceGoldAura.visible) {
      const spinMult = this.diceMode === 'rolling' ? 4.2 : 1.35;
      this.diceGoldHaloOuter.rotation.x = Math.PI * 0.32 + this.elapsed * 1.6 * spinMult;
      this.diceGoldHaloOuter.rotation.y = this.elapsed * 1.2 * spinMult;
      this.diceGoldHaloInner.rotation.z = this.elapsed * 1.9 * spinMult;
      this.diceGoldOrbs.forEach((orb, idx) => {
        const a = orb.angle + this.elapsed * 2.1 * spinMult;
        const r = orb.r + (this.diceMode === 'rolling' ? 0.25 : Math.sin(this.elapsed * 4 + idx) * 0.12);
        orb.mesh.position.set(Math.cos(a) * r, Math.sin(a * 1.4) * 0.45, Math.sin(a) * r);
      });
    }

    if (this.diceMode === 'ready') {
      this.diceStage.position.set(0, 0.25 + Math.sin(this.elapsed * 2.8) * 0.14, -5.8);
      this.dicePivot.scale.set(
        this.diceScale * (isGold ? 1.12 : 1.0),
        this.diceScale * (isGold ? 1.12 : 1.0),
        this.diceScale * (isGold ? 1.12 : 1.0)
      );
      this.dicePivot.rotation.y += dt * (isGold ? 1.25 : 0.85);
      this.dicePivot.rotation.x = Math.sin(this.elapsed * 1.2) * 0.18;
    } else if (this.diceMode === 'rolling') {
      this.diceRollTimer += dt;
      const p = Math.min(1, this.diceRollTimer / this.diceRollDuration);

      // Dynamic toss arc with 2 crisp bounces & depth lunge toward camera!
      let tossY = 0;
      let zoomPop = 1.0;
      let lungeZ = 0;
      if (p < 0.44) {
        const u = p / 0.44;
        tossY = Math.sin(u * Math.PI) * (isGold ? 2.15 : 1.85);
        zoomPop = 1.0 + Math.sin(u * Math.PI) * 0.34;
        lungeZ = Math.sin(u * Math.PI) * 1.15;
      } else if (p < 0.68) {
        if (!this.diceBounceFlags[0]) {
          this.diceBounceFlags[0] = true;
          this.diceSquash = 0.78;
          soundEngine.playDiceRollTick();
        }
        const u = (p - 0.44) / 0.24;
        tossY = Math.sin(u * Math.PI) * 0.82;
        zoomPop = 1.0 + Math.sin(u * Math.PI) * 0.16;
        lungeZ = Math.sin(u * Math.PI) * 0.45;
      } else if (p < 0.86) {
        if (!this.diceBounceFlags[1]) {
          this.diceBounceFlags[1] = true;
          this.diceSquash = 0.85;
          soundEngine.playDiceRollTick();
        }
        const u = (p - 0.68) / 0.18;
        tossY = Math.sin(u * Math.PI) * 0.28;
        zoomPop = 1.0 + (1 - u) * 0.08;
      } else {
        if (!this.diceBounceFlags[2]) {
          this.diceBounceFlags[2] = true;
          this.diceSquash = 0.76;
          this.fireDiceImpactFX();
          if (isGold) soundEngine.playGoldenDiceLand();
          else soundEngine.playDiceLand();
        }
        const u = (p - 0.86) / 0.14;
        zoomPop = 1.0 + Math.sin(u * Math.PI) * 0.22;
      }

      const swayX = Math.sin(p * Math.PI * 2.5) * (1 - p) * 0.75;
      this.diceStage.position.set(swayX, 0.22 + tossY, -5.8 + lungeZ);
      const baseSc = this.diceScale * (isGold ? 1.14 : 1.0) * zoomPop;
      this.dicePivot.scale.set(baseSc * invXZ, baseSc * this.diceSquash, baseSc * invXZ);

      if (p < 0.68) {
        _quat.setFromAxisAngle(this.diceSpinAxis, (isGold ? 20 : 16.5) * dt * (1 - p * 0.35));
        this.dicePivot.quaternion.premultiply(_quat);
        if (Math.random() < dt * 9.0) soundEngine.playDiceRollTick();
      } else {
        const settleU = THREE.MathUtils.smoothstep((p - 0.68) / 0.28, 0, 1);
        this.dicePivot.quaternion.slerp(this.diceTargetQuat, Math.min(1, settleU * 0.5 + dt * 13));
      }

      if (p >= 1) {
        this.dicePivot.quaternion.copy(this.diceTargetQuat);
        this.diceMode = 'result';
        const cb = this.diceResultCb;
        this.diceResultCb = undefined;
        cb?.();
      }
    } else if (this.diceMode === 'result') {
      const bob = Math.sin(this.elapsed * 3.8) * 0.08;
      this.diceStage.position.set(0, 0.28 + bob, -5.45);
      const sc = this.diceScale * (isGold ? 1.18 : 1.06) * (1 + Math.sin(this.elapsed * 4.2) * 0.025);
      this.dicePivot.scale.set(sc * invXZ, sc * this.diceSquash, sc * invXZ);
    }
  }

  private afterDraw(cb: () => void): void {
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
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = (): void => {
    if (this.disposed || this.paused) return;
    const dt = Math.min(0.05, this.clock.getDelta());
    this.elapsed += dt;
    this.crowdExcitement = THREE.MathUtils.damp(this.crowdExcitement, 0, 0.35, dt);

    this.updateCamera(dt);
    this.updateDice(dt);

    if (this.starPoints) this.starPoints.rotation.y = this.elapsed * 0.008;
    if (this.confettiPoints) {
      const attr = this.confettiPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < attr.count; i++) {
        let y = attr.getY(i) - (0.9 + (i % 4) * 0.25) * dt;
        if (y < 0.8) y = 27.5;
        attr.setY(i, y);
      }
      attr.needsUpdate = true;
      this.confettiPoints.rotation.y = this.elapsed * 0.025;
    }

    const beaconOn = Math.sin(this.elapsed * 4.5) > 0.2;
    for (let i = 0; i < this.beaconMeshes.length; i++) {
      this.beaconMeshes[i].visible = beaconOn;
    }
    for (let i = 0; i < this.fountainRings.length; i++) {
      const r = this.fountainRings[i];
      const u = this.elapsed % 1.4;
      r.scale.setScalar(0.85 + u * 0.48);
      (r.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.9 - u * 0.62);
    }
    for (let i = 0; i < this.spotlightBeams.length; i++) {
      const beam = this.spotlightBeams[i];
      beam.rotation.z = Math.sin(this.elapsed * 0.9 + i * 1.4) * 0.28;
      beam.rotation.x = Math.cos(this.elapsed * 0.72 + i * 1.9) * 0.24;
    }

    for (let i = 0; i < this.movingCars.length; i++) {
      const c = this.movingCars[i];
      c.pos += c.speed * c.dir * dt;
      if (c.dir === 1 && c.pos > c.max) c.pos = c.min;
      if (c.dir === -1 && c.pos < c.min) c.pos = c.max;
      if (c.axis === 'x') c.group.position.x = c.pos;
      else c.group.position.z = c.pos;
    }

    // Animate Ferris wheel, party blimp, balloons & ambient skyline fireworks
    if (this.ferrisWheelRotor) {
      this.ferrisWheelRotor.rotation.z = this.elapsed * 0.16;
      const counter = -this.ferrisWheelRotor.rotation.z;
      for (let i = 0; i < this.ferrisGondolas.length; i++) {
        this.ferrisGondolas[i].rotation.z = counter;
      }
    }
    if (this.partyBlimp) {
      const ba = this.elapsed * 0.085;
      const bx = Math.cos(ba) * 48;
      const bz = Math.sin(ba) * 32 - 8;
      const by = 41 + Math.sin(ba * 2.5) * 1.8;
      this.partyBlimp.position.set(bx, by, bz);
      this.partyBlimp.lookAt(Math.cos(ba + 0.05) * 48, by, Math.sin(ba + 0.05) * 32 - 8);
      this.partyBlimp.rotateY(-Math.PI / 2);
      const navOn = Math.sin(this.elapsed * 5.2) > 0;
      for (let i = 0; i < this.blimpNavLights.length; i++) {
        this.blimpNavLights[i].visible = navOn;
      }
    }
    for (let i = 0; i < this.balloonClusters.length; i++) {
      const bc = this.balloonClusters[i];
      bc.group.position.y = bc.baseY + Math.sin(this.elapsed * bc.speed + bc.phase) * 1.45;
      bc.group.rotation.y = this.elapsed * 0.25 + bc.phase;
    }

    // Subtle non-blocking ambient distant fireworks across the skyline!
    if (!this.isSoftwareGl && this.rockets.length < 6) {
      this.ambientFwTimer -= dt;
      if (this.ambientFwTimer <= 0) {
        this.ambientFwTimer = 2.8 + Math.random() * 2.1;
        const sx = (Math.random() - 0.5) * 86;
        const sz = -52 - Math.random() * 18;
        const endY = 34 + Math.random() * 16;
        const col = FIREWORK_COLORS[Math.floor(Math.random() * FIREWORK_COLORS.length)];
        const mesh = this.makeRocketMesh(col);
        mesh.position.set(sx, 2, sz);
        this.scene.add(mesh);
        this.rockets.push({
          mesh,
          start: new THREE.Vector3(sx, 2, sz),
          end: new THREE.Vector3(sx + (Math.random() - 0.5) * 8, endY, sz),
          peakHeight: 2.5,
          elapsed: 0,
          duration: 1.05 + Math.random() * 0.35,
          colorHex: col,
          exploded: false,
          isFinale: true,
          onExplode: () => {
            this.emitBurst(sx, endY, sz, col, 28, 9.5);
            this.emitBurst(sx, endY, sz, '#FEF08A', 12, 6.2);
          },
        });
      }
    }

    for (const sw of this.shockwaves) {
      if (sw.life <= 0) continue;
      sw.life -= dt;
      if (sw.life <= 0) {
        sw.mesh.visible = false;
        continue;
      }
      const u = 1 - sw.life / sw.maxLife;
      sw.mesh.scale.setScalar(0.65 + u * 3.6);
      (sw.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - u) * 0.9;
    }

    this.updateCrowdTransforms();

    this.goalHalo.scale.setScalar(1 + Math.sin(this.elapsed * 2.8) * 0.08);

    if (this.activePlayerId && this.cameraMode !== 'lobby' && this.cameraMode !== 'title') {
      const pIdx = Math.max(0, Math.min(35, this.targetPositions[this.activePlayerId] ?? 0));
      const wt = SILVESTER_TILES[pIdx];
      this.activeTileRing.visible = true;
      this.activeTileRing.position.set(wt.x, wt.y + DISC_Y + 0.04, wt.z);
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
        actor.currentY = baseH + Math.sin(u * Math.PI) * 1.65;
        if (actor.hopProgress >= 1) {
          actor.squashScale = 0.78;
          this.emitBurst(actor.currentX, actor.currentY, actor.currentZ, '#FDE047', 10, 4.2);
          this.emitShockwave(actor.currentX, actor.currentY - 0.18, actor.currentZ, '#FDE047');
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
        const ph = actor.clashTimer;
        clashJump = Math.abs(Math.sin(ph * 11)) * 1.2 * Math.min(1, ph);
        clashSpin = Math.sin(ph * 18) * 0.75 * Math.min(1, ph);
      }

      actor.group.position.set(actor.currentX, actor.currentY + breathe + clashJump, actor.currentZ);
      actor.group.rotation.y = clashSpin;
      const sxz = 1 / Math.sqrt(Math.max(0.65, actor.squashScale));
      actor.group.scale.set(sxz, actor.squashScale, sxz);

      _v3.copy(this.camera.position);
      actor.badgeMesh.lookAt(_v3);
    }

    const nextRockets: ActiveRocket[] = [];
    for (const r of this.rockets) {
      r.elapsed += dt;
      const u = Math.min(1, r.elapsed / r.duration);
      const nx = THREE.MathUtils.lerp(r.start.x, r.end.x, u);
      const nz = THREE.MathUtils.lerp(r.start.z, r.end.z, u);
      const ny = r.isFinale
        ? THREE.MathUtils.lerp(r.start.y, r.end.y, u) + Math.sin(u * Math.PI) * 3.5
        : THREE.MathUtils.lerp(r.start.y, r.end.y, u) + Math.sin(u * Math.PI) * r.peakHeight;
      _v3.copy(r.mesh.position);
      r.mesh.position.set(nx, ny, nz);
      _v3b.copy(r.mesh.position).sub(_v3);
      if (_v3b.lengthSq() > 0.0001) {
        r.mesh.quaternion.setFromUnitVectors(_up, _v3b.normalize());
      }
      if (r.warningRing) {
        r.warningRing.scale.setScalar(1.0 + Math.sin(this.elapsed * 16) * 0.25);
      }
      if (Math.random() < 0.78) {
        this.emitBurst(nx, ny, nz, '#FEF08A', 1, 1.8);
      }
      if (u >= 1 && !r.exploded) {
        r.exploded = true;
        this.scene.remove(r.mesh);
        if (r.warningRing) this.scene.remove(r.warningRing);
        r.onExplode?.();
      } else {
        nextRockets.push(r);
      }
    }
    this.rockets = nextRockets;

    const nextParticles: Particle[] = [];
    for (const p of this.particles) {
      p.age += dt;
      if (p.age >= p.life) {
        this.scene.remove(p.mesh);
        continue;
      }
      p.vel.y -= p.gravity * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      const fade = 1 - p.age / p.life;
      p.mesh.scale.setScalar(p.baseScale * fade);
      nextParticles.push(p);
    }
    this.particles = nextParticles;

    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) this.afterDraw(this.tick);
    else this.frameId = requestAnimationFrame(this.tick);
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    this.salvoTimers.forEach((id) => window.clearTimeout(id));
    this.salvoTimers = [];
    window.removeEventListener('resize', this.handleResize);
    this.renderer.domElement.removeEventListener('pointerdown', this.handlePointerDown);
    this.controls.dispose();
    this.particleGeo.dispose();
    this.particleMatCache.forEach((m) => m.dispose());
    this.particleMatCache.clear();
    this.disposables.forEach((d) => d.dispose());
    this.disposables = [];
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
