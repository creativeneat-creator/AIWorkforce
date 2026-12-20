import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import {
  Camera,
  ChevronDown,
  ChevronUp,
  Eye,
  Footprints,
  Layers,
  Paintbrush,
  RotateCcw,
  Sparkles,
  Sun,
} from 'lucide-react';
import type {
  BtpBuildingProject,
  BtpOpeningElement,
  BtpWallElement,
} from '../shared/btp3dCatalog';
import {
  buildCompositeAssetGroup,
  buildLightFixtureGroup,
  buildRoofMeshGroup,
  buildStairGroup,
  getProceduralMaterialMaps,
} from './BtpProceduralEngine';

export interface BtpScene3DViewportProps {
  project: BtpBuildingProject;
  ultraRealisticEnabled: boolean;
  hdCostCredits: number;
  hdUnlocked: boolean;
  onToggleUltraRealistic: () => void;
  clickPaintMode: boolean;
  onToggleClickPaintMode: () => void;
  onClickWallIn3D?: (wallId: string) => void;
  onClickRoomIn3D?: (roomId: string) => void;
  onExportPng?: (dataUrl: string) => void;
  heightClass?: string;
}

function detectSoftwareWebGL(): boolean {
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2') || c.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    if (!ext) return false;
    const renderer = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '');
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(renderer);
  } catch {
    return false;
  }
}

interface WallPieceBox {
  centerAlongRatio: number;
  lengthFrac: number;
  bottomY: number;
  height: number;
}

function splitWallIntoBoxes(wallLen: number, wallHeight: number, openings: BtpOpeningElement[]): WallPieceBox[] {
  if (openings.length === 0) {
    return [{ centerAlongRatio: 0.5, lengthFrac: 1, bottomY: 0, height: wallHeight }];
  }
  const sorted = [...openings]
    .map((o) => {
      const halfFrac = Math.min(0.42, (o.widthM / Math.max(0.5, wallLen)) / 2);
      const start = Math.max(0.02, o.offsetRatio - halfFrac);
      const end = Math.min(0.98, o.offsetRatio + halfFrac);
      return { o, start, end };
    })
    .filter((x) => x.end > x.start + 0.01)
    .sort((a, b) => a.start - b.start);

  const pieces: WallPieceBox[] = [];
  let cursor = 0;

  for (const { o, start, end } of sorted) {
    const s = Math.max(cursor, start);
    if (s > cursor + 0.005) {
      pieces.push({
        centerAlongRatio: (cursor + s) / 2,
        lengthFrac: s - cursor,
        bottomY: 0,
        height: wallHeight,
      });
    }
    const opFrac = Math.max(0.01, end - s);
    const opCenter = (s + end) / 2;
    const topOfOpening = Math.min(wallHeight, o.sillHeightM + o.heightM);

    // Sill below window
    if (o.sillHeightM > 0.03) {
      pieces.push({
        centerAlongRatio: opCenter,
        lengthFrac: opFrac,
        bottomY: 0,
        height: Math.min(wallHeight, o.sillHeightM),
      });
    }
    // Lintel above opening
    if (wallHeight - topOfOpening > 0.05) {
      pieces.push({
        centerAlongRatio: opCenter,
        lengthFrac: opFrac,
        bottomY: topOfOpening,
        height: wallHeight - topOfOpening,
      });
    }
    cursor = Math.max(cursor, end);
  }

  if (cursor < 0.995) {
    pieces.push({
      centerAlongRatio: (cursor + 1) / 2,
      lengthFrac: 1 - cursor,
      bottomY: 0,
      height: wallHeight,
    });
  }
  return pieces;
}

export const BtpScene3DViewport: React.FC<BtpScene3DViewportProps> = ({
  project,
  ultraRealisticEnabled,
  hdCostCredits,
  hdUnlocked,
  onToggleUltraRealistic,
  clickPaintMode,
  onToggleClickPaintMode,
  onClickWallIn3D,
  onClickRoomIn3D,
  onExportPng,
  heightClass = 'h-[480px] sm:h-[540px]',
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const sunLightRef = useRef<THREE.DirectionalLight | null>(null);
  const hemiLightRef = useRef<THREE.HemisphereLight | null>(null);
  const dynamicGroupRef = useRef<THREE.Group | null>(null);
  const envPmremRef = useRef<THREE.WebGLRenderTarget | null>(null);
  const isSoftGlRef = useRef<boolean>(false);

  const [cameraMode, setCameraMode] = useState<'orbit' | 'walkthrough' | 'exploded'>('orbit');
  const [isolateActiveLevel, setIsolateActiveLevel] = useState(false);
  const [hudCollapsed, setHudCollapsed] = useState(false);
  const [selectedInfo, setSelectedInfo] = useState<string>('');
  const [contextLost, setContextLost] = useState(false);

  const pointerDownPosRef = useRef<{ x: number; y: number } | null>(null);
  const renderFramesLeftRef = useRef<number>(60);
  const requestRenderRef = useRef<(frames?: number) => void>(() => undefined);
  const clickCallbackRef = useRef({ clickPaintMode, onClickWallIn3D, onClickRoomIn3D });
  clickCallbackRef.current = { clickPaintMode, onClickWallIn3D, onClickRoomIn3D };
  const latestProjectRef = useRef<BtpBuildingProject>(project);
  latestProjectRef.current = project;

  // Initialize Three.js WebGLRenderer, Scene, Camera, Controls ONCE
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    isSoftGlRef.current = isSoftwareGl;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#DCE9F5');
    scene.fog = new THREE.Fog('#DCE9F5', 42, 110);
    sceneRef.current = scene;

    const w = Math.max(320, container.clientWidth);
    const h = Math.max(240, container.clientHeight);
    const camera = new THREE.PerspectiveCamera(48, w / h, 0.15, 220);
    camera.position.set(16, 13, 18);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      preserveDrawingBuffer: false,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = true;
    rendererRef.current = renderer;

    const requestRender = (frames = 45) => {
      renderFramesLeftRef.current = Math.max(renderFramesLeftRef.current, frames);
    };
    requestRenderRef.current = requestRender;

    container.appendChild(renderer.domElement);

    const onContextLost = (ev: Event) => {
      ev.preventDefault();
      setContextLost(true);
    };
    const onContextRestored = () => {
      setContextLost(false);
      requestRender(45);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.maxPolarAngle = Math.PI / 2 - 0.02;
    controls.minDistance = 2.0;
    controls.maxDistance = 68;
    controls.target.set(0, 1.8, 0);
    controls.addEventListener('start', () => requestRender(60));
    controls.addEventListener('change', () => requestRender(28));
    controlsRef.current = controls;

    // Key lights
    const hemi = new THREE.HemisphereLight('#E0F2FE', '#64748B', 0.68);
    scene.add(hemi);
    hemiLightRef.current = hemi;

    const sun = new THREE.DirectionalLight('#FFF7E6', 1.85);
    sun.position.set(18, 26, 14);
    if (!isSoftwareGl) {
      sun.castShadow = true;
      sun.shadow.mapSize.set(1024, 1024);
      sun.shadow.camera.near = 2;
      sun.shadow.camera.far = 85;
      const d = 24;
      sun.shadow.camera.left = -d;
      sun.shadow.camera.right = d;
      sun.shadow.camera.top = d;
      sun.shadow.camera.bottom = -d;
      sun.shadow.bias = -0.0006;
    }
    scene.add(sun);
    sunLightRef.current = sun;

    const rim = new THREE.DirectionalLight('#BAE6FD', 0.45);
    rim.position.set(-16, 12, -16);
    scene.add(rim);

    const dynGroup = new THREE.Group();
    scene.add(dynGroup);
    dynamicGroupRef.current = dynGroup;

    // Raycast click handler (only triggers if user didn't drag orbit camera)
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();

    const handlePointerDown = (ev: PointerEvent) => {
      pointerDownPosRef.current = { x: ev.clientX, y: ev.clientY };
    };
    const handlePointerUp = (ev: PointerEvent) => {
      if (!pointerDownPosRef.current) return;
      const moved = Math.hypot(ev.clientX - pointerDownPosRef.current.x, ev.clientY - pointerDownPosRef.current.y);
      pointerDownPosRef.current = null;
      if (moved > 6) return;

      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);

      const hits = raycaster.intersectObjects(dynGroup.children, true);
      for (const hit of hits) {
        let obj: THREE.Object3D | null = hit.object;
        while (obj && obj !== dynGroup) {
          if (obj.userData?.btpWallId) {
            setSelectedInfo(obj.userData.btpLabel || 'Mur sélectionné');
            clickCallbackRef.current.onClickWallIn3D?.(obj.userData.btpWallId);
            return;
          }
          if (obj.userData?.btpRoomId) {
            setSelectedInfo(obj.userData.btpLabel || 'Zone sélectionnée');
            clickCallbackRef.current.onClickRoomIn3D?.(obj.userData.btpRoomId);
            return;
          }
          if (obj.userData?.btpAssetLabel) {
            setSelectedInfo(obj.userData.btpAssetLabel);
            return;
          }
          obj = obj.parent;
        }
      }
    };

    renderer.domElement.addEventListener('pointerdown', handlePointerDown);
    renderer.domElement.addEventListener('pointerup', handlePointerUp);

    // ResizeObserver
    const ro = new ResizeObserver(() => {
      if (!container || !rendererRef.current || !cameraRef.current) return;
      const nw = Math.max(320, container.clientWidth);
      const nh = Math.max(240, container.clientHeight);
      cameraRef.current.aspect = nw / nh;
      cameraRef.current.updateProjectionMatrix();
      rendererRef.current.setSize(nw, nh);
      requestRender(8);
    });
    ro.observe(container);

    // On-demand render loop (renders actively when moving/updating, 0% GPU draw when idle)
    let rafId = 0;
    let alive = true;
    const glCtx = renderer.getContext() as WebGL2RenderingContext;

    const tick = () => {
      if (!alive) return;
      if (renderFramesLeftRef.current > 0) {
        renderFramesLeftRef.current -= 1;
        controls.update();
        renderer.render(scene, camera);
        if (isSoftwareGl && typeof glCtx?.fenceSync === 'function') {
          const sync = glCtx.fenceSync(glCtx.SYNC_GPU_COMMANDS_COMPLETE, 0);
          if (sync) {
            glCtx.flush();
            glCtx.deleteSync(sync);
          }
        }
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);

    return () => {
      alive = false;
      cancelAnimationFrame(rafId);
      ro.disconnect();
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      renderer.domElement.removeEventListener('pointerup', handlePointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      controls.dispose();
      envPmremRef.current?.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  // Toggle Ultra-Realistic PBR RoomEnvironment & toneMapping
  useEffect(() => {
    const renderer = rendererRef.current;
    const scene = sceneRef.current;
    if (!renderer || !scene) return;
    const activeUltra = ultraRealisticEnabled && (hdCostCredits === 0 || hdUnlocked);

    if (activeUltra && !isSoftGlRef.current) {
      if (!envPmremRef.current) {
        const pmrem = new THREE.PMREMGenerator(renderer);
        envPmremRef.current = pmrem.fromScene(new RoomEnvironment(), 0.04);
        pmrem.dispose();
      }
      scene.environment = envPmremRef.current.texture;
      renderer.toneMappingExposure = 1.15;
    } else {
      scene.environment = null;
      renderer.toneMappingExposure = 1.02;
    }
    if (sunLightRef.current && !isSoftGlRef.current) {
      const targetSize = activeUltra ? 2048 : 1024;
      if (sunLightRef.current.shadow.mapSize.x !== targetSize) {
        sunLightRef.current.shadow.mapSize.set(targetSize, targetSize);
        sunLightRef.current.shadow.map?.dispose();
        sunLightRef.current.shadow.map = null;
      }
      renderer.shadowMap.needsUpdate = true;
    }
    requestRenderRef.current(12);
  }, [ultraRealisticEnabled, hdCostCredits, hdUnlocked]);

  // Update Sun Time & Azimuth
  useEffect(() => {
    const sun = sunLightRef.current;
    const hemi = hemiLightRef.current;
    const scene = sceneRef.current;
    const renderer = rendererRef.current;
    if (!sun || !hemi || !scene || !renderer) return;

    const hour = Math.max(6, Math.min(20, project.sunHour || 11));
    const norm = (hour - 6) / 14; // 0 at 6h, 0.5 at 13h, 1 at 20h
    const elevAngle = Math.max(0.14, Math.sin(norm * Math.PI) * 1.28);
    const azRad = ((project.sunAzimuthDeg || 135) * Math.PI) / 180;
    const radius = 32;

    sun.position.set(
      Math.cos(azRad) * Math.cos(elevAngle) * radius,
      Math.sin(elevAngle) * radius,
      Math.sin(azRad) * Math.cos(elevAngle) * radius,
    );

    const isDusk = hour < 7.5 || hour > 17.5;
    const isNight = hour >= 19.2;
    if (isNight) {
      sun.intensity = 0.35;
      sun.color.set('#93C5FD');
      hemi.intensity = 0.28;
      scene.background = new THREE.Color('#0F172A');
      if (scene.fog instanceof THREE.Fog) scene.fog.color.set('#0F172A');
    } else if (isDusk) {
      sun.intensity = 1.35;
      sun.color.set('#FDBA74');
      hemi.intensity = 0.52;
      scene.background = new THREE.Color('#FDE6C4');
      if (scene.fog instanceof THREE.Fog) scene.fog.color.set('#FDE6C4');
    } else {
      sun.intensity = 1.95;
      sun.color.set('#FFFBEB');
      hemi.intensity = 0.72;
      scene.background = new THREE.Color('#DCE9F5');
      if (scene.fog instanceof THREE.Fog) scene.fog.color.set('#DCE9F5');
    }
    renderer.shadowMap.needsUpdate = true;
    requestRenderRef.current(10);
  }, [project.sunHour, project.sunAzimuthDeg]);

  // Camera Mode presets & WASD Walkthrough listener
  useEffect(() => {
    const cam = cameraRef.current;
    const ctrl = controlsRef.current;
    if (!cam || !ctrl) return;
    if (cameraMode === 'walkthrough') {
      cam.position.set(0, 1.72, 6.2);
      ctrl.target.set(0, 1.65, 0);
      ctrl.update();
    } else if (cameraMode === 'exploded') {
      cam.position.set(18, 16, 20);
      ctrl.target.set(0, 3.2, 0);
      ctrl.update();
    }
    requestRenderRef.current(24);
  }, [cameraMode]);

  useEffect(() => {
    if (cameraMode !== 'walkthrough') return;
    const onKey = (e: KeyboardEvent) => {
      const cam = cameraRef.current;
      const ctrl = controlsRef.current;
      if (!cam || !ctrl) return;
      const step = 0.45;
      const fwd = new THREE.Vector3();
      cam.getWorldDirection(fwd);
      fwd.y = 0;
      fwd.normalize();
      const right = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0)).normalize();

      if (e.key === 'w' || e.key === 'W' || e.key === 'ArrowUp') {
        cam.position.addScaledVector(fwd, step);
        ctrl.target.addScaledVector(fwd, step);
      } else if (e.key === 's' || e.key === 'S' || e.key === 'ArrowDown') {
        cam.position.addScaledVector(fwd, -step);
        ctrl.target.addScaledVector(fwd, -step);
      } else if (e.key === 'a' || e.key === 'A' || e.key === 'ArrowLeft') {
        cam.position.addScaledVector(right, -step);
        ctrl.target.addScaledVector(right, -step);
      } else if (e.key === 'd' || e.key === 'D' || e.key === 'ArrowRight') {
        cam.position.addScaledVector(right, step);
        ctrl.target.addScaledVector(right, step);
      }
      ctrl.update();
      requestRenderRef.current(15);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [cameraMode]);

  // Structural fingerprint prevents tearing down 3D meshes when editing non-3D fields (name, city, sun, BOM rates)
  const sceneStructureKey = React.useMemo(
    () =>
      JSON.stringify({
        levels: project.levels,
        walls: project.walls,
        columns: project.columns,
        openings: project.openings,
        rooms: project.rooms,
        roofs: project.roofs,
        stairs: project.stairs,
        pipes: project.pipes,
        assets: project.assets,
        lights: project.lights,
        plotWidthM: project.plotWidthM,
        plotDepthM: project.plotDepthM,
        showPipesXray: project.showPipesXray,
        showRoofs: project.showRoofs,
        activeLevelIndex: project.activeLevelIndex,
      }),
    [
      project.levels,
      project.walls,
      project.columns,
      project.openings,
      project.rooms,
      project.roofs,
      project.stairs,
      project.pipes,
      project.assets,
      project.lights,
      project.plotWidthM,
      project.plotDepthM,
      project.showPipesXray,
      project.showRoofs,
      project.activeLevelIndex,
    ],
  );

  // Rebuild Parametric 3D Scene ONLY when structural 3D scene data changes
  useEffect(() => {
    const projectSnapshot = latestProjectRef.current;
    const dynGroup = dynamicGroupRef.current;
    const renderer = rendererRef.current;
    if (!dynGroup || !renderer) return;

    const aniso = Math.min(4, renderer.capabilities.getMaxAnisotropy());
    const isUltra = ultraRealisticEnabled && (hdCostCredits === 0 || hdUnlocked);

    // Clear previous meshes cleanly
    while (dynGroup.children.length > 0) {
      const ch = dynGroup.children[0];
      dynGroup.remove(ch);
      ch.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry?.dispose();
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material?.dispose();
        }
      });
    }

    // 1. Surrounding ground + Plot terrain pad
    const outerGround = new THREE.Mesh(
      new THREE.PlaneGeometry(140, 140),
      new THREE.MeshStandardMaterial({ color: '#94A3B8', roughness: 0.95 }),
    );
    outerGround.rotation.x = -Math.PI / 2;
    outerGround.position.y = -0.06;
    outerGround.receiveShadow = true;
    dynGroup.add(outerGround);

    const grassMaps = getProceduralMaterialMaps('gazon_jardin', '#58944C', projectSnapshot.plotWidthM / 3, projectSnapshot.plotDepthM / 3, aniso);
    const plotMesh = new THREE.Mesh(
      new THREE.BoxGeometry(projectSnapshot.plotWidthM, 0.08, projectSnapshot.plotDepthM),
      new THREE.MeshStandardMaterial({
        map: grassMaps.map,
        bumpMap: grassMaps.bumpMap,
        bumpScale: grassMaps.bumpScale,
        roughness: 0.92,
      }),
    );
    plotMesh.position.y = -0.04;
    plotMesh.receiveShadow = true;
    dynGroup.add(plotMesh);

    // Subtle 1m ground grid helper
    const gridHelper = new THREE.GridHelper(Math.max(projectSnapshot.plotWidthM, projectSnapshot.plotDepthM), Math.max(projectSnapshot.plotWidthM, projectSnapshot.plotDepthM), 0x475569, 0xcbd5e1);
    gridHelper.position.y = 0.005;
    (gridHelper.material as THREE.Material).transparent = true;
    (gridHelper.material as THREE.Material).opacity = 0.25;
    dynGroup.add(gridHelper);

    // Compute floor base Y elevations (supports basement + exploded gap)
    const sortedLevels = [...projectSnapshot.levels].sort((a, b) => a.index - b.index);
    const levelBaseY = new Map<number, number>();
    const explodedGap = cameraMode === 'exploded' ? 2.2 : 0;

    let yAbove = 0;
    for (const lv of sortedLevels.filter((l) => l.index >= 0)) {
      levelBaseY.set(lv.index, yAbove);
      yAbove += lv.ceilingHeightM + lv.slabThicknessM + explodedGap;
    }
    let yBelow = 0;
    for (const lv of sortedLevels.filter((l) => l.index < 0).reverse()) {
      yBelow -= lv.ceilingHeightM + lv.slabThicknessM + explodedGap;
      levelBaseY.set(lv.index, yBelow);
    }

    const visibleLevels = isolateActiveLevel
      ? sortedLevels.filter((l) => l.index <= projectSnapshot.activeLevelIndex)
      : sortedLevels;
    const visibleSet = new Set(visibleLevels.map((l) => l.index));

    // 2. Rooms / Floor Slabs
    for (const r of projectSnapshot.rooms.filter((z) => visibleSet.has(z.levelIndex))) {
      const baseY = levelBaseY.get(r.levelIndex) ?? 0;
      const fMaps = getProceduralMaterialMaps(
        r.floorTextureId,
        r.floorColorHex,
        Math.max(1, r.widthM / 2),
        Math.max(1, r.depthM / 2),
        aniso,
      );
      const isPool = r.zoneType === 'piscine';
      const slabMat = new THREE.MeshStandardMaterial({
        map: fMaps.map,
        bumpMap: fMaps.bumpMap,
        bumpScale: fMaps.bumpScale,
        roughness: isPool ? 0.1 : fMaps.roughness,
        metalness: isPool ? 0.12 : fMaps.metalness,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      });
      const floorMesh = new THREE.Mesh(new THREE.BoxGeometry(r.widthM, 0.08, r.depthM), slabMat);
      floorMesh.position.set(r.x, baseY + 0.03, r.z);
      floorMesh.receiveShadow = true;
      floorMesh.userData = {
        btpRoomId: r.id,
        btpLabel: `${r.label} (${(r.widthM * r.depthM).toFixed(1)} m²)`,
      };
      dynGroup.add(floorMesh);

      if (isPool) {
        const water = new THREE.Mesh(
          new THREE.BoxGeometry(r.widthM - 0.35, 0.04, r.depthM - 0.35),
          new THREE.MeshStandardMaterial({
            color: '#0EA5E9',
            roughness: 0.06,
            metalness: 0.18,
            transparent: true,
            opacity: 0.78,
          }),
        );
        water.position.set(r.x, baseY + 0.09, r.z);
        dynGroup.add(water);
      }
    }

    // Shared materials per build pass to minimize WebGL shader recompiles
    const windowGlassMat = new THREE.MeshStandardMaterial({
      color: '#7DD3FC',
      roughness: 0.06,
      metalness: 0.15,
      transparent: true,
      opacity: 0.48,
    });
    const doorWoodMat = new THREE.MeshStandardMaterial({ color: '#7A502F', roughness: 0.45, metalness: 0.08 });
    const doorMetalMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.42, metalness: 0.5 });
    const frameMatCache = new Map<string, THREE.MeshStandardMaterial>();
    const getFrameMat = (hex: string) => {
      const k = (hex || '#334155').toUpperCase();
      let m = frameMatCache.get(k);
      if (!m) {
        m = new THREE.MeshStandardMaterial({ color: k, roughness: 0.38, metalness: 0.45 });
        frameMatCache.set(k, m);
      }
      return m;
    };

    // 3. Structural Walls + Opening Cutouts + Doors/Windows
    const buildWall3D = (wall: BtpWallElement) => {
      const baseY = levelBaseY.get(wall.levelIndex) ?? 0;
      const dx = wall.x2 - wall.x1;
      const dz = wall.z2 - wall.z1;
      const len = Math.hypot(dx, dz);
      if (len < 0.05) return;

      const angle = Math.atan2(dz, dx);
      const wallGroup = new THREE.Group();
      wallGroup.position.set(wall.x1, baseY, wall.z1);
      wallGroup.rotation.y = -angle;
      wallGroup.userData = {
        btpWallId: wall.id,
        btpLabel: `Mur ${len.toFixed(2)}m × ${wall.heightM.toFixed(2)}m (${wall.wallType})`,
      };

      const isGlassWall = wall.wallType === 'verre';
      const wMaps = getProceduralMaterialMaps(
        wall.textureId || 'peinture_lisse',
        wall.paintHex || '#F3EFE6',
        Math.max(1, len / 2),
        Math.max(1, wall.heightM / 2),
        aniso,
      );
      const roughness =
        wall.finish === 'satin' ? 0.32 : wall.finish === 'velours' ? 0.45 : isGlassWall ? 0.08 : wMaps.roughness;

      const wallMat = new THREE.MeshStandardMaterial({
        map: isGlassWall ? null : wMaps.map,
        bumpMap: isGlassWall ? null : wMaps.bumpMap,
        bumpScale: isUltra ? wMaps.bumpScale : wMaps.bumpScale * 0.6,
        color: isGlassWall ? '#BAE6FD' : '#FFFFFF',
        roughness,
        metalness: wMaps.metalness,
        transparent: isGlassWall,
        opacity: isGlassWall ? 0.42 : 1,
      });

      const ops = projectSnapshot.openings.filter((o) => o.wallId === wall.id);
      const pieces = splitWallIntoBoxes(len, wall.heightM, ops);

      for (const p of pieces) {
        const segLen = Math.max(0.02, p.lengthFrac * len);
        const segMesh = new THREE.Mesh(new THREE.BoxGeometry(segLen, p.height, wall.thicknessM), wallMat);
        segMesh.position.set(p.centerAlongRatio * len, p.bottomY + p.height / 2, 0);
        segMesh.castShadow = !isGlassWall;
        segMesh.receiveShadow = true;
        wallGroup.add(segMesh);
      }

      // Doors, Windows & Portals Frames inside cutouts
      for (const op of ops) {
        const frameMat = getFrameMat(op.frameColorHex || '#334155');
        const ox = op.offsetRatio * len;
        const oy = op.sillHeightM + op.heightM / 2;

        // Frame posts & header
        const postT = 0.06;
        const frameDepth = wall.thicknessM + 0.04;
        const leftPost = new THREE.Mesh(new THREE.BoxGeometry(postT, op.heightM, frameDepth), frameMat);
        leftPost.position.set(ox - op.widthM / 2 + postT / 2, oy, 0);
        const rightPost = new THREE.Mesh(new THREE.BoxGeometry(postT, op.heightM, frameDepth), frameMat);
        rightPost.position.set(ox + op.widthM / 2 - postT / 2, oy, 0);
        const topBar = new THREE.Mesh(new THREE.BoxGeometry(op.widthM, postT, frameDepth), frameMat);
        topBar.position.set(ox, op.sillHeightM + op.heightM - postT / 2, 0);
        wallGroup.add(leftPost, rightPost, topBar);

        if (op.kind.startsWith('window')) {
          const glass = new THREE.Mesh(
            new THREE.BoxGeometry(op.widthM - postT * 2, op.heightM - postT, 0.03),
            windowGlassMat,
          );
          glass.position.set(ox, oy, 0);
          wallGroup.add(glass);
        } else if (op.kind !== 'arch') {
          const leafMat = op.kind === 'garage_door' || op.kind === 'gate_portal' ? doorMetalMat : doorWoodMat;
          const leaf = new THREE.Mesh(
            new THREE.BoxGeometry(op.widthM - postT * 2, op.heightM - postT, 0.045),
            leafMat,
          );
          leaf.position.set(ox, oy - postT / 2, 0);
          leaf.castShadow = true;
          wallGroup.add(leaf);
        }
      }

      dynGroup.add(wallGroup);
    };

    for (const wall of projectSnapshot.walls.filter((w) => visibleSet.has(w.levelIndex))) {
      buildWall3D(wall);
    }

    // 4. Columns / Pillars
    for (const col of projectSnapshot.columns.filter((c) => visibleSet.has(c.levelIndex))) {
      const baseY = levelBaseY.get(col.levelIndex) ?? 0;
      const mat = new THREE.MeshStandardMaterial({ color: col.colorHex || '#CBD5E1', roughness: 0.72 });
      const geom =
        col.shape === 'round'
          ? new THREE.CylinderGeometry(col.widthM / 2, col.widthM / 2, col.heightM, 16)
          : new THREE.BoxGeometry(col.widthM, col.heightM, col.depthM);
      const mesh = new THREE.Mesh(geom, mat);
      mesh.position.set(col.x, baseY + col.heightM / 2, col.z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      dynGroup.add(mesh);
    }

    // 5. Roofs
    if (projectSnapshot.showRoofs && !isolateActiveLevel) {
      for (const roof of projectSnapshot.roofs) {
        const lvl = projectSnapshot.levels.find((l) => l.index === roof.levelIndex) || projectSnapshot.levels[projectSnapshot.levels.length - 1];
        const roofBaseY = (levelBaseY.get(roof.levelIndex) ?? 0) + (lvl?.ceilingHeightM || 3.0);
        dynGroup.add(buildRoofMeshGroup(roof, roofBaseY, aniso));
      }
    }

    // 6. Stairs
    for (const st of projectSnapshot.stairs.filter((s) => visibleSet.has(s.levelIndex))) {
      const baseY = levelBaseY.get(st.levelIndex) ?? 0;
      const lvl = projectSnapshot.levels.find((l) => l.index === st.levelIndex);
      dynGroup.add(buildStairGroup(st, baseY, (lvl?.ceilingHeightM || 3.0) + (lvl?.slabThicknessM || 0.2)));
    }

    // 7. Plumbing / Electrical / HVAC Pipes (always visible when X-ray or outside wall)
    for (const pipe of projectSnapshot.pipes.filter((p) => visibleSet.has(p.levelIndex))) {
      const baseY = levelBaseY.get(pipe.levelIndex) ?? 0;
      const start = new THREE.Vector3(pipe.x1, baseY + pipe.y1, pipe.z1);
      const end = new THREE.Vector3(pipe.x2, baseY + pipe.y2, pipe.z2);
      const dist = start.distanceTo(end);
      if (dist < 0.05) continue;
      const pipeColor =
        pipe.system === 'eau_potable'
          ? '#0284C7'
          : pipe.system === 'evacuation_pvc'
          ? '#64748B'
          : pipe.system === 'electrique'
          ? '#EAB308'
          : '#10B981';
      const pGeom = new THREE.CylinderGeometry(pipe.diameterMm / 2000, pipe.diameterMm / 2000, dist, 10);
      const pMat = new THREE.MeshStandardMaterial({
        color: pipeColor,
        roughness: 0.3,
        emissive: projectSnapshot.showPipesXray ? new THREE.Color(pipeColor) : new THREE.Color('#000000'),
        emissiveIntensity: projectSnapshot.showPipesXray ? 0.65 : 0,
        depthTest: !projectSnapshot.showPipesXray,
      });
      const pMesh = new THREE.Mesh(pGeom, pMat);
      pMesh.position.copy(start).add(end).multiplyScalar(0.5);
      pMesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), end.clone().sub(start).normalize());
      pMesh.renderOrder = projectSnapshot.showPipesXray ? 9 : 0;
      dynGroup.add(pMesh);
    }

    // 8. Composite Furniture, Garden, Pool, Vehicle & Custom GLB/OBJ Assets
    const gltfLoader = new GLTFLoader();
    const objLoader = new OBJLoader();

    for (const asset of projectSnapshot.assets.filter((a) => visibleSet.has(a.levelIndex))) {
      const baseY = levelBaseY.get(asset.levelIndex) ?? 0;

      if (asset.customModelUrl) {
        const holder = new THREE.Group();
        holder.position.set(asset.x, baseY + asset.y, asset.z);
        holder.rotation.y = (asset.rotationDeg * Math.PI) / 180;
        holder.scale.setScalar(asset.scale || 1);
        holder.userData = { btpAssetLabel: asset.label };
        dynGroup.add(holder);

        if (asset.customModelFormat === 'obj') {
          objLoader.load(
            asset.customModelUrl,
            (obj) => {
              const box3 = new THREE.Box3().setFromObject(obj);
              const size = new THREE.Vector3();
              box3.getSize(size);
              const maxDim = Math.max(0.01, size.x, size.y, size.z);
              const fit = 1.6 / maxDim;
              obj.scale.setScalar(fit);
              obj.position.y = -box3.min.y * fit;
              holder.add(obj);
            },
            undefined,
            () => {
              holder.add(buildCompositeAssetGroup({ catalogId: asset.catalogId, category: asset.category, colorHex: asset.colorHex, highQuality: isUltra }));
            },
          );
        } else {
          gltfLoader.load(
            asset.customModelUrl,
            (gltf) => {
              const root = gltf.scene;
              const box3 = new THREE.Box3().setFromObject(root);
              const size = new THREE.Vector3();
              box3.getSize(size);
              const maxDim = Math.max(0.01, size.x, size.y, size.z);
              const fit = 1.6 / maxDim;
              root.scale.setScalar(fit);
              root.position.y = -box3.min.y * fit;
              holder.add(root);
            },
            undefined,
            () => {
              holder.add(buildCompositeAssetGroup({ catalogId: asset.catalogId, category: asset.category, colorHex: asset.colorHex, highQuality: isUltra }));
            },
          );
        }
      } else {
        const grp = buildCompositeAssetGroup({
          catalogId: asset.catalogId,
          category: asset.category,
          colorHex: asset.colorHex,
          highQuality: isUltra,
        });
        grp.position.set(asset.x, baseY + asset.y, asset.z);
        grp.rotation.y = (asset.rotationDeg * Math.PI) / 180;
        grp.scale.setScalar(asset.scale || 1);
        grp.userData = { btpAssetLabel: asset.label };
        dynGroup.add(grp);
      }
    }

    // 9. Lighting Assets (Cap real PointLights cleanly at 8 for FPS smoothness)
    const activeLights = projectSnapshot.lights.filter((l) => visibleSet.has(l.levelIndex));
    activeLights.forEach((l, idx) => {
      const baseY = levelBaseY.get(l.levelIndex) ?? 0;
      dynGroup.add(buildLightFixtureGroup(l, baseY, idx < 8));
    });

    renderer.shadowMap.needsUpdate = true;
    requestRenderRef.current(12);
  }, [sceneStructureKey, ultraRealisticEnabled, hdCostCredits, hdUnlocked, cameraMode, isolateActiveLevel]);

  const handleResetView = () => {
    setCameraMode('orbit');
    if (cameraRef.current && controlsRef.current) {
      cameraRef.current.position.set(16, 13, 18);
      controlsRef.current.target.set(0, 1.8, 0);
      controlsRef.current.update();
      requestRenderRef.current(24);
    }
  };

  const handleScreenshot = () => {
    const renderer = rendererRef.current;
    const scene = sceneRef.current;
    const camera = cameraRef.current;
    if (!renderer || !scene || !camera) return;
    renderer.render(scene, camera);
    const dataUrl = renderer.domElement.toDataURL('image/png');
    if (onExportPng) {
      onExportPng(dataUrl);
      return;
    }
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `${project.name.replace(/\s+/g, '-').toLowerCase()}-3d.png`;
    a.click();
  };

  const isUltraActive = ultraRealisticEnabled && (hdCostCredits === 0 || hdUnlocked);

  return (
    <div className={`relative w-full ${heightClass} rounded-xl overflow-hidden border border-slate-300 dark:border-slate-700 bg-slate-900 select-none`}>
      {/* Dedicated isolated WebGL mount node (NO React children inside) */}
      <div ref={mountRef} className="w-full h-full" />

      {contextLost && (
        <div className="absolute inset-0 flex items-center justify-center bg-slate-950/85 text-white text-xs p-4 text-center">
          Contexte WebGL suspendu temporairement. Cliquez sur Réinitialiser la vue pour relancer le moteur 3D.
        </div>
      )}

      {/* Top-Left Compact Mode & Selection Readout */}
      <div className="pointer-events-none absolute top-2.5 left-2.5 right-2.5 flex flex-wrap items-start justify-between gap-2">
        <div className="pointer-events-auto inline-flex flex-wrap items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-950/75 text-white text-[11px]">
          <span className="font-bold text-amber-300">{project.name}</span>
          <span className="opacity-60">·</span>
          <span>{project.levels.length} niv.</span>
          {selectedInfo && (
            <>
              <span className="opacity-60">·</span>
              <span className="text-sky-300 font-semibold">{selectedInfo}</span>
            </>
          )}
        </div>

        <div className="pointer-events-auto flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={onToggleClickPaintMode}
            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
              clickPaintMode ? 'bg-amber-500 text-slate-950' : 'bg-slate-950/75 text-white hover:bg-slate-900'
            }`}
          >
            <Paintbrush className="w-3.5 h-3.5" />
            {clickPaintMode ? 'Mode Pinceau 3D ACTIF' : 'Peindre au clic 3D'}
          </button>

          <button
            type="button"
            onClick={onToggleUltraRealistic}
            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
              isUltraActive ? 'bg-emerald-600 text-white' : 'bg-slate-950/75 text-white hover:bg-slate-900'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-300" />
            {isUltraActive
              ? '3D Ultra-Réaliste ON'
              : hdCostCredits === 0 || hdUnlocked
              ? 'Activer 3D Ultra-Réaliste (Gratuit)'
              : `3D Ultra-Réaliste (${hdCostCredits} cr.)`}
          </button>

          <button
            type="button"
            onClick={handleScreenshot}
            className="px-2.5 py-1.5 rounded-lg bg-slate-950/75 hover:bg-slate-900 text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
          >
            <Camera className="w-3.5 h-3.5" />
            PNG 3D
          </button>
        </div>
      </div>

      {/* Collapsible Bottom Control Dock */}
      <div className="pointer-events-none absolute bottom-2.5 left-2.5 right-2.5 flex justify-center">
        <div className="pointer-events-auto bg-slate-950/80 text-white rounded-xl px-3 py-1.5 text-[11px] flex flex-wrap items-center gap-2 max-w-full">
          <button
            type="button"
            onClick={() => setHudCollapsed((c) => !c)}
            className="px-1.5 py-0.5 rounded hover:bg-slate-800 inline-flex items-center gap-1 font-semibold cursor-pointer"
          >
            {hudCollapsed ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            Caméra &amp; Soleil
          </button>

          {!hudCollapsed && (
            <>
              <button
                type="button"
                onClick={() => setCameraMode('orbit')}
                className={`px-2 py-1 rounded font-semibold inline-flex items-center gap-1 cursor-pointer ${
                  cameraMode === 'orbit' ? 'bg-sky-600' : 'bg-slate-800 hover:bg-slate-700'
                }`}
              >
                <Eye className="w-3 h-3" />
                Orbite
              </button>
              <button
                type="button"
                onClick={() => setCameraMode('walkthrough')}
                className={`px-2 py-1 rounded font-semibold inline-flex items-center gap-1 cursor-pointer ${
                  cameraMode === 'walkthrough' ? 'bg-sky-600' : 'bg-slate-800 hover:bg-slate-700'
                }`}
              >
                <Footprints className="w-3 h-3" />
                Visite 1.7m (WASD)
              </button>
              <button
                type="button"
                onClick={() => setCameraMode(cameraMode === 'exploded' ? 'orbit' : 'exploded')}
                className={`px-2 py-1 rounded font-semibold inline-flex items-center gap-1 cursor-pointer ${
                  cameraMode === 'exploded' ? 'bg-sky-600' : 'bg-slate-800 hover:bg-slate-700'
                }`}
              >
                <Layers className="w-3 h-3" />
                Vue Éclatée
              </button>
              <button
                type="button"
                onClick={() => setIsolateActiveLevel((v) => !v)}
                className={`px-2 py-1 rounded font-semibold cursor-pointer ${
                  isolateActiveLevel ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 hover:bg-slate-700'
                }`}
              >
                Coupe étage actif
              </button>
              <button
                type="button"
                onClick={handleResetView}
                className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 inline-flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                Reset
              </button>
              <span className="inline-flex items-center gap-1 text-amber-300 ml-1">
                <Sun className="w-3.5 h-3.5" />
                {project.sunHour}h
              </span>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
