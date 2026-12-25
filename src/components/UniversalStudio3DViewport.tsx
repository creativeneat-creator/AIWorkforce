import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Camera, Maximize2, RotateCcw } from 'lucide-react';

export type Universal3DModelKind =
  | 'carpentry_armoire'
  | 'carpentry_kitchen'
  | 'carpentry_gate'
  | 'jewelry_ring'
  | 'jewelry_necklace'
  | 'jewelry_bag'
  | 'packaging_box'
  | 'packaging_bottle'
  | 'packaging_sign'
  | 'landscape_garden'
  | 'landscape_staging'
  | 'cinema_stage'
  | 'pastry_cake'
  | 'repair_auto'
  | 'repair_hvac'
  | 'repair_plumbing'
  | 'repair_solar'
  | 'medical_dental'
  | 'medical_optic'
  | 'medical_anatomy'
  | 'beauty_visagism'
  | 'btp_tile_wall';

export interface Universal3DSceneConfig {
  kind: Universal3DModelKind;
  primaryHex: string;
  secondaryHex?: string;
  accentHex?: string;
  skinToneHex?: string;
  widthScale?: number;
  heightScale?: number;
  depthScale?: number;
  tiersCount?: number;
  explosionFactor?: number; // 0..1
  autoRotate?: boolean;
  sunHour?: number; // 6..19
  ultraHd?: boolean;
  logoDataUrl?: string | null;
  variant?: string; // Ex: 'straight' | 'diagonal' | 'herringbone', 'braids' | 'locks' | 'bob', 'empty' | 'furnished'
  tileCols?: number;
  tileRows?: number;
  tileW?: number;
  tileH?: number;
  groutHex?: string;
}

interface UniversalStudio3DViewportProps {
  config: Universal3DSceneConfig;
  title?: string;
  subtitle?: string;
  heightClassName?: string;
}

function makeWoodOrSurfaceTexture(hex: string, mode: 'wood' | 'tile' | 'cake' | 'metal', extra?: {
  groutHex?: string;
  variant?: string;
}): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = hex;
  ctx.fillRect(0, 0, 256, 256);

  if (mode === 'wood') {
    ctx.strokeStyle = 'rgba(0,0,0,0.14)';
    ctx.lineWidth = 1.5;
    for (let y = 0; y < 256; y += 7) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      for (let x = 0; x <= 256; x += 32) {
        ctx.lineTo(x, y + Math.sin((x + y) * 0.05) * 3.5);
      }
      ctx.stroke();
    }
  } else if (mode === 'tile') {
    const grout = extra?.groutHex || '#e2e8f0';
    ctx.strokeStyle = grout;
    ctx.lineWidth = 5;
    if (extra?.variant === 'diagonal') {
      ctx.save();
      ctx.translate(128, 128);
      ctx.rotate(Math.PI / 4);
      for (let x = -256; x <= 256; x += 64) {
        ctx.beginPath();
        ctx.moveTo(x, -256);
        ctx.lineTo(x, 256);
        ctx.stroke();
      }
      for (let y = -256; y <= 256; y += 64) {
        ctx.beginPath();
        ctx.moveTo(-256, y);
        ctx.lineTo(256, y);
        ctx.stroke();
      }
      ctx.restore();
    } else if (extra?.variant === 'herringbone') {
      ctx.lineWidth = 4;
      for (let row = 0; row < 4; row++) {
        for (let col = 0; col < 4; col++) {
          const x = col * 64;
          const y = row * 64;
          ctx.fillStyle = (row + col) % 2 === 0 ? hex : shadeHex(hex, -12);
          ctx.fillRect(x + 2, y + 2, 60, 28);
          ctx.fillStyle = (row + col) % 2 === 0 ? shadeHex(hex, -8) : hex;
          ctx.fillRect(x + 2, y + 34, 28, 28);
          ctx.fillRect(x + 34, y + 34, 28, 28);
        }
      }
    } else {
      for (let x = 0; x <= 256; x += 64) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, 256);
        ctx.stroke();
      }
      for (let y = 0; y <= 256; y += 64) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(256, y);
        ctx.stroke();
      }
    }
  } else if (mode === 'cake') {
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    for (let i = 0; i < 40; i++) {
      ctx.beginPath();
      ctx.arc((i * 47) % 256, (i * 83) % 256, 2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function shadeHex(hex: string, delta: number): string {
  const num = parseInt(hex.replace('#', ''), 16);
  const r = Math.max(0, Math.min(255, ((num >> 16) & 255) + delta));
  const g = Math.max(0, Math.min(255, ((num >> 8) & 255) + delta));
  const b = Math.max(0, Math.min(255, (num & 255) + delta));
  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
}

export const UniversalStudio3DViewport: React.FC<UniversalStudio3DViewportProps> = ({
  config,
  title,
  subtitle,
  heightClassName = 'h-[360px]',
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const requestRenderRef = useRef<(frames?: number) => void>(() => {});
  const [autoSpin, setAutoSpin] = useState(Boolean(config.autoRotate));

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas');
        const gl = probe.getContext('webgl2') || probe.getContext('webgl');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const gpu = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return false;
      }
    })();

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 260);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
      alpha: false,
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = config.ultraHd ? 1.18 : 1.05;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, config.ultraHd ? 2 : 1.5));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.shadowMap.autoUpdate = false;
    rendererRef.current = renderer;

    container.replaceChildren();
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    sceneRef.current = scene;
    const isOutdoor = config.kind === 'landscape_garden' || config.kind === 'repair_solar';
    scene.background = new THREE.Color(isOutdoor ? '#dbeafe' : '#0f172a');
    if (isOutdoor) {
      scene.fog = new THREE.Fog('#dbeafe', 12, 34);
    }

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRT.texture;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.08, 120);
    camera.position.set(3.4, 2.5, 4.2);
    cameraRef.current = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.minDistance = 1.2;
    controls.maxDistance = 18;
    controls.target.set(0, 0.65, 0);
    controls.autoRotate = autoSpin;
    controls.autoRotateSpeed = 1.4;
    controls.update();
    controlsRef.current = controls;

    // Lighting
    const hemi = new THREE.HemisphereLight('#f8fafc', '#334155', 0.8);
    scene.add(hemi);

    const sunAngle = ((Number(config.sunHour ?? 13) - 6) / 13) * Math.PI;
    const keyLight = new THREE.DirectionalLight('#fffbeb', config.ultraHd ? 2.2 : 1.7);
    keyLight.position.set(Math.cos(sunAngle) * 5, 3 + Math.sin(sunAngle) * 4, 4.5);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(config.ultraHd ? 1024 : 512, config.ultraHd ? 1024 : 512);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#bae6fd', 0.75);
    rimLight.position.set(-4, 3, -3.5);
    scene.add(rimLight);

    // Stage Floor / Plinth
    const disposables: Array<{ dispose: () => void }> = [envRT];
    const track = <T extends { dispose: () => void }>(item: T): T => {
      disposables.push(item);
      return item;
    };

    const floorGeo = track(new THREE.CylinderGeometry(isOutdoor ? 14 : 3.2, isOutdoor ? 14 : 3.3, 0.08, 48));
    const floorMat = track(
      new THREE.MeshStandardMaterial({
        color: isOutdoor ? '#4d7c0f' : '#1e293b',
        roughness: isOutdoor ? 0.92 : 0.65,
        metalness: 0.05,
      }),
    );
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.position.y = -0.04;
    floorMesh.receiveShadow = true;
    scene.add(floorMesh);

    const root = new THREE.Group();
    scene.add(root);

    const addPart = (
      geo: THREE.BufferGeometry,
      mat: THREE.Material,
      pos: [number, number, number],
      rot: [number, number, number] = [0, 0, 0],
      explodeVec: [number, number, number] = [0, 0, 0],
    ) => {
      track(geo);
      const mesh = new THREE.Mesh(geo, mat);
      const ex = Number(config.explosionFactor || 0);
      mesh.position.set(
        pos[0] + explodeVec[0] * ex,
        pos[1] + explodeVec[1] * ex,
        pos[2] + explodeVec[2] * ex,
      );
      mesh.rotation.set(rot[0], rot[1], rot[2]);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      root.add(mesh);
      return mesh;
    };

    const wS = Math.max(0.6, Math.min(1.6, config.widthScale || 1));
    const hS = Math.max(0.6, Math.min(1.6, config.heightScale || 1));
    const dS = Math.max(0.6, Math.min(1.6, config.depthScale || 1));
    const priHex = config.primaryHex || '#0284c7';
    const secHex = config.secondaryHex || '#e2e8f0';
    const accHex = config.accentHex || '#f59e0b';

    // ── DOMAIN PROCEDURAL ASSEMBLIES (Multi-Part Composite Groups) ───────────
    if (config.kind === 'carpentry_armoire') {
      const woodTex = track(makeWoodOrSurfaceTexture(priHex, 'wood'));
      const woodMat = track(new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.52, metalness: 0.05 }));
      const trimMat = track(new THREE.MeshStandardMaterial({ color: accHex, roughness: 0.25, metalness: 0.85 }));
      const W = 1.6 * wS;
      const H = 1.9 * hS;
      const D = 0.62 * dS;
      // Frame + back + shelf + 2 doors + plinth + handles
      addPart(new THREE.BoxGeometry(W, 0.06, D), woodMat, [0, 0.1, 0], [0, 0, 0], [0, -0.2, 0]);
      addPart(new THREE.BoxGeometry(W, 0.06, D), woodMat, [0, H, 0], [0, 0, 0], [0, 0.35, 0]);
      addPart(new THREE.BoxGeometry(0.05, H - 0.1, D), woodMat, [-W / 2 + 0.025, H / 2 + 0.05, 0], [0, 0, 0], [-0.4, 0, 0]);
      addPart(new THREE.BoxGeometry(0.05, H - 0.1, D), woodMat, [W / 2 - 0.025, H / 2 + 0.05, 0], [0, 0, 0], [0.4, 0, 0]);
      addPart(new THREE.BoxGeometry(W - 0.06, H - 0.1, 0.03), woodMat, [0, H / 2 + 0.05, -D / 2 + 0.02], [0, 0, 0], [0, 0, -0.4]);
      addPart(new THREE.BoxGeometry(W - 0.12, 0.03, D - 0.08), woodMat, [0, H * 0.45, 0]);
      addPart(new THREE.BoxGeometry(W - 0.12, 0.03, D - 0.08), woodMat, [0, H * 0.72, 0]);
      addPart(new THREE.BoxGeometry(W / 2 - 0.04, H - 0.16, 0.035), woodMat, [-W / 4, H / 2 + 0.05, D / 2], [0, 0, 0], [-0.15, 0, 0.55]);
      addPart(new THREE.BoxGeometry(W / 2 - 0.04, H - 0.16, 0.035), woodMat, [W / 4, H / 2 + 0.05, D / 2], [0, 0, 0], [0.15, 0, 0.55]);
      addPart(new THREE.CylinderGeometry(0.015, 0.015, 0.36, 12), trimMat, [-0.08, H * 0.52, D / 2 + 0.04], [0, 0, 0], [-0.15, 0, 0.65]);
      addPart(new THREE.CylinderGeometry(0.015, 0.015, 0.36, 12), trimMat, [0.08, H * 0.52, D / 2 + 0.04], [0, 0, 0], [0.15, 0, 0.65]);
      controls.target.set(0, H / 2, 0);
    } else if (config.kind === 'carpentry_kitchen') {
      const woodTex = track(makeWoodOrSurfaceTexture(priHex, 'wood'));
      const cabMat = track(new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.48, metalness: 0.06 }));
      const stoneMat = track(new THREE.MeshStandardMaterial({ color: secHex, roughness: 0.28, metalness: 0.12 }));
      const steelMat = track(new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.22, metalness: 0.9 }));
      // L base cabinets + granite countertop + island + wall cabinets + hood
      addPart(new THREE.BoxGeometry(2.6 * wS, 0.85 * hS, 0.65), cabMat, [0, 0.425 * hS, -0.8], [0, 0, 0], [0, -0.1, -0.3]);
      addPart(new THREE.BoxGeometry(2.64 * wS, 0.06, 0.7), stoneMat, [0, 0.88 * hS, -0.8], [0, 0, 0], [0, 0.22, -0.3]);
      addPart(new THREE.BoxGeometry(0.65, 0.85 * hS, 1.5 * dS), cabMat, [-1.0 * wS, 0.425 * hS, 0.1], [0, 0, 0], [-0.35, 0, 0]);
      addPart(new THREE.BoxGeometry(0.7, 0.06, 1.54 * dS), stoneMat, [-1.0 * wS, 0.88 * hS, 0.1], [0, 0, 0], [-0.35, 0.22, 0]);
      addPart(new THREE.BoxGeometry(1.4 * wS, 0.85 * hS, 0.75), cabMat, [0.45, 0.425 * hS, 0.55], [0, 0, 0], [0, 0, 0.4]);
      addPart(new THREE.BoxGeometry(1.46 * wS, 0.06, 0.82), stoneMat, [0.45, 0.88 * hS, 0.55], [0, 0, 0], [0, 0.2, 0.4]);
      addPart(new THREE.BoxGeometry(0.55, 0.03, 0.42), steelMat, [0.45, 0.92 * hS, -0.8], [0, 0, 0], [0, 0.28, -0.3]);
      addPart(new THREE.BoxGeometry(2.2 * wS, 0.65, 0.36), cabMat, [-0.2, 1.75 * hS, -0.92], [0, 0, 0], [0, 0.35, -0.3]);
      addPart(new THREE.CylinderGeometry(0.08, 0.32, 0.45, 4), steelMat, [0.55, 1.65 * hS, -0.8], [0, Math.PI / 4, 0], [0, 0.4, -0.3]);
      controls.target.set(0, 0.85, 0);
    } else if (config.kind === 'carpentry_gate') {
      const metalMat = track(new THREE.MeshStandardMaterial({ color: priHex, roughness: 0.35, metalness: 0.8 }));
      const pillarMat = track(new THREE.MeshStandardMaterial({ color: secHex, roughness: 0.8, metalness: 0.05 }));
      const goldMat = track(new THREE.MeshStandardMaterial({ color: accHex, roughness: 0.25, metalness: 0.9 }));
      const W = 2.6 * wS;
      const H = 1.65 * hS;
      addPart(new THREE.BoxGeometry(0.32, H + 0.2, 0.34), pillarMat, [-W / 2 - 0.18, (H + 0.2) / 2, 0], [0, 0, 0], [-0.35, 0, 0]);
      addPart(new THREE.BoxGeometry(0.32, H + 0.2, 0.34), pillarMat, [W / 2 + 0.18, (H + 0.2) / 2, 0], [0, 0, 0], [0.35, 0, 0]);
      addPart(new THREE.BoxGeometry(W, 0.08, 0.07), metalMat, [0, 0.15, 0]);
      addPart(new THREE.BoxGeometry(W, 0.08, 0.07), metalMat, [0, H * 0.72, 0]);
      const bars = Math.max(8, Math.round(12 * wS));
      for (let i = 0; i < bars; i++) {
        const bx = -W / 2 + 0.12 + (i * (W - 0.24)) / (bars - 1);
        addPart(new THREE.BoxGeometry(0.035, H * 0.85, 0.035), metalMat, [bx, H * 0.5, 0], [0, 0, 0], [0, 0.25, 0]);
        addPart(new THREE.ConeGeometry(0.032, 0.12, 4), goldMat, [bx, H * 0.98, 0], [0, Math.PI / 4, 0], [0, 0.4, 0]);
      }
      controls.target.set(0, 0.85, 0);
    } else if (config.kind === 'jewelry_ring') {
      const metalMat = track(
        new THREE.MeshPhysicalMaterial({ color: priHex, roughness: 0.12, metalness: 0.96, clearcoat: 0.4 }),
      );
      const gemMat = track(
        new THREE.MeshPhysicalMaterial({
          color: accHex,
          roughness: 0.04,
          metalness: 0.05,
          transmission: 0.88,
          ior: 2.4,
          thickness: 0.6,
        }),
      );
      addPart(new THREE.TorusGeometry(0.72 * wS, 0.12, 28, 72), metalMat, [0, 0.88, 0], [Math.PI / 2 - 0.28, 0, 0]);
      addPart(new THREE.CylinderGeometry(0.18, 0.12, 0.2, 6), metalMat, [0, 1.54, 0.18], [0, 0, 0], [0, 0.28, 0]);
      addPart(new THREE.OctahedronGeometry(0.28 * hS, 0), gemMat, [0, 1.78, 0.22], [0, Math.PI / 6, 0], [0, 0.65, 0]);
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2 + Math.PI / 4;
        addPart(new THREE.CylinderGeometry(0.025, 0.025, 0.24, 8), metalMat, [Math.cos(a) * 0.16, 1.65, 0.2 + Math.sin(a) * 0.16], [0, 0, 0], [Math.cos(a) * 0.2, 0.4, Math.sin(a) * 0.2]);
      }
      controls.target.set(0, 1.0, 0);
    } else if (config.kind === 'jewelry_necklace') {
      const metalMat = track(new THREE.MeshPhysicalMaterial({ color: priHex, roughness: 0.14, metalness: 0.94, clearcoat: 0.35 }));
      const gemMat = track(new THREE.MeshPhysicalMaterial({ color: accHex, roughness: 0.05, transmission: 0.85, ior: 2.1, thickness: 0.4 }));
      const bustMat = track(new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.82 }));
      addPart(new THREE.CylinderGeometry(0.32, 0.62, 1.4, 32), bustMat, [0, 0.72, -0.15]);
      const links = 18;
      for (let i = 0; i < links; i++) {
        const t = (i / (links - 1)) * Math.PI * 1.45 - Math.PI * 0.72;
        addPart(
          new THREE.SphereGeometry(0.048, 16, 16),
          metalMat,
          [Math.sin(t) * 0.56 * wS, 1.15 - Math.cos(t) * 0.22, Math.cos(t) * 0.35 - 0.1],
          [0, 0, 0],
          [Math.sin(t) * 0.2, 0.15, 0.25],
        );
      }
      addPart(new THREE.OctahedronGeometry(0.18 * hS, 1), gemMat, [0, 0.74, 0.32], [0, 0, 0], [0, -0.15, 0.5]);
      controls.target.set(0, 0.85, 0);
    } else if (config.kind === 'jewelry_bag') {
      const leatherMat = track(new THREE.MeshStandardMaterial({ color: priHex, roughness: 0.58, metalness: 0.05 }));
      const flapMat = track(new THREE.MeshStandardMaterial({ color: secHex, roughness: 0.48, metalness: 0.08 }));
      const claspMat = track(new THREE.MeshStandardMaterial({ color: accHex, roughness: 0.2, metalness: 0.92 }));
      addPart(new THREE.BoxGeometry(1.35 * wS, 0.95 * hS, 0.48 * dS), leatherMat, [0, 0.52, 0]);
      addPart(new THREE.BoxGeometry(1.37 * wS, 0.48 * hS, 0.51 * dS), flapMat, [0, 0.78, 0.02], [0, 0, 0], [0, 0.35, 0.15]);
      addPart(new THREE.TorusGeometry(0.32 * wS, 0.045, 16, 36, Math.PI), leatherMat, [0, 1.0, 0], [0, 0, 0], [0, 0.5, 0]);
      addPart(new THREE.BoxGeometry(0.16, 0.12, 0.05), claspMat, [0, 0.56, 0.28 * dS], [0, 0, 0], [0, 0, 0.3]);
      controls.target.set(0, 0.65, 0);
    } else if (config.kind === 'packaging_box' || config.kind === 'packaging_bottle' || config.kind === 'packaging_sign') {
      const cardMat = track(new THREE.MeshStandardMaterial({ color: priHex, roughness: 0.42, metalness: 0.08 }));
      const labelMat = track(new THREE.MeshStandardMaterial({ color: secHex, roughness: 0.3 }));
      const foilMat = track(new THREE.MeshStandardMaterial({ color: accHex, roughness: 0.18, metalness: 0.9 }));

      if (config.logoDataUrl) {
        const loader = new THREE.TextureLoader();
        loader.load(config.logoDataUrl, (logoTex) => {
          logoTex.colorSpace = THREE.SRGBColorSpace;
          labelMat.map = logoTex;
          labelMat.color.set('#ffffff');
          labelMat.needsUpdate = true;
          requestRenderRef.current(3);
        });
      }

      if (config.kind === 'packaging_box') {
        const W = 1.2 * wS;
        const H = 1.45 * hS;
        const D = 0.85 * dS;
        addPart(new THREE.BoxGeometry(W, H, D), cardMat, [0, H / 2 + 0.02, 0]);
        addPart(new THREE.BoxGeometry(W * 0.78, H * 0.62, 0.02), labelMat, [0, H / 2 + 0.02, D / 2 + 0.015], [0, 0, 0], [0, 0, 0.35]);
        addPart(new THREE.BoxGeometry(W * 1.02, 0.06, D * 1.02), foilMat, [0, H + 0.05, 0], [-0.35 * (config.explosionFactor || 0), 0, 0], [0, 0.55, 0]);
        controls.target.set(0, H / 2, 0);
      } else if (config.kind === 'packaging_bottle') {
        const glassMat = track(new THREE.MeshPhysicalMaterial({ color: priHex, roughness: 0.1, transmission: 0.65, ior: 1.5, thickness: 0.4 }));
        addPart(new THREE.CylinderGeometry(0.45 * wS, 0.48 * wS, 1.35 * hS, 36), glassMat, [0, 0.68 * hS, 0]);
        addPart(new THREE.CylinderGeometry(0.465 * wS, 0.465 * wS, 0.72 * hS, 36, 1, true, -Math.PI * 0.4, Math.PI * 0.8), labelMat, [0, 0.66 * hS, 0], [0, Math.PI * 0.1, 0], [0, 0, 0.35]);
        addPart(new THREE.CylinderGeometry(0.16, 0.22, 0.35, 24), glassMat, [0, 1.52 * hS, 0], [0, 0, 0], [0, 0.25, 0]);
        addPart(new THREE.CylinderGeometry(0.19, 0.19, 0.28, 24), foilMat, [0, 1.78 * hS, 0], [0, 0, 0], [0, 0.6, 0]);
        controls.target.set(0, 0.85, 0);
      } else {
        // Illuminated Signboard
        addPart(new THREE.BoxGeometry(2.6 * wS, 0.9 * hS, 0.18), cardMat, [0, 1.25, 0]);
        addPart(new THREE.BoxGeometry(2.35 * wS, 0.72 * hS, 0.04), labelMat, [0, 1.25, 0.1], [0, 0, 0], [0, 0, 0.35]);
        addPart(new THREE.BoxGeometry(2.68 * wS, 0.98 * hS, 0.06), foilMat, [0, 1.25, -0.06]);
        controls.target.set(0, 1.2, 0);
      }
    } else if (config.kind === 'landscape_garden' || config.kind === 'landscape_staging') {
      if (config.kind === 'landscape_garden') {
        const poolMat = track(new THREE.MeshPhysicalMaterial({ color: '#0ea5e9', roughness: 0.08, transmission: 0.55, ior: 1.33 }));
        const deckMat = track(new THREE.MeshStandardMaterial({ color: secHex, roughness: 0.72 }));
        const leafMat = track(new THREE.MeshStandardMaterial({ color: priHex, roughness: 0.75 }));
        const trunkMat = track(new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.9 }));
        const pergolaMat = track(new THREE.MeshStandardMaterial({ color: accHex, roughness: 0.55 }));
        addPart(new THREE.BoxGeometry(2.8 * wS, 0.12, 1.8 * dS), deckMat, [-0.5, 0.06, -0.4]);
        addPart(new THREE.BoxGeometry(2.1 * wS, 0.08, 1.25 * dS), poolMat, [-0.5, 0.13, -0.4], [0, 0, 0], [0, 0.25, 0]);
        // Pergola
        addPart(new THREE.BoxGeometry(1.8, 0.06, 1.4), pergolaMat, [1.5, 1.65, -0.5], [0, 0, 0], [0, 0.4, 0]);
        for (const px of [0.7, 2.3]) {
          for (const pz of [-1.1, 0.1]) {
            addPart(new THREE.BoxGeometry(0.09, 1.65, 0.09), pergolaMat, [px, 0.825, pz]);
          }
        }
        // Perimeter Trees
        for (const [tx, tz] of [[-2.4, -2.0], [-2.5, 0.8], [2.4, 1.4], [0.2, 2.1]]) {
          addPart(new THREE.CylinderGeometry(0.09, 0.13, 0.9, 10), trunkMat, [tx, 0.45, tz]);
          addPart(new THREE.DodecahedronGeometry(0.52 * hS, 1), leafMat, [tx, 1.2, tz], [0, 0, 0], [0, 0.35, 0]);
        }
        controls.target.set(0, 0.65, 0);
      } else {
        // Home Staging Empty vs Furnished
        const wallMat = track(new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.85 }));
        const floorWood = track(makeWoodOrSurfaceTexture('#b45309', 'wood'));
        const flMat = track(new THREE.MeshStandardMaterial({ map: floorWood, roughness: 0.55 }));
        addPart(new THREE.BoxGeometry(3.6, 0.08, 3.0), flMat, [0, 0.04, 0]);
        addPart(new THREE.BoxGeometry(3.6, 2.1, 0.1), wallMat, [0, 1.05, -1.45]);
        addPart(new THREE.BoxGeometry(0.1, 2.1, 3.0), wallMat, [-1.75, 1.05, 0]);
        if (config.variant !== 'empty') {
          const sofaMat = track(new THREE.MeshStandardMaterial({ color: priHex, roughness: 0.82 }));
          const tableMat = track(new THREE.MeshStandardMaterial({ color: accHex, roughness: 0.35, metalness: 0.3 }));
          const rugMat = track(new THREE.MeshStandardMaterial({ color: secHex, roughness: 0.95 }));
          addPart(new THREE.BoxGeometry(2.1, 0.02, 1.4), rugMat, [0.1, 0.09, 0.1]);
          addPart(new THREE.BoxGeometry(1.75 * wS, 0.38, 0.72), sofaMat, [0.1, 0.28, -0.75], [0, 0, 0], [0, 0.3, 0]);
          addPart(new THREE.BoxGeometry(1.75 * wS, 0.55, 0.18), sofaMat, [0.1, 0.55, -1.02], [0, 0, 0], [0, 0.45, 0]);
          addPart(new THREE.CylinderGeometry(0.45, 0.45, 0.05, 24), tableMat, [0.1, 0.38, 0.22], [0, 0, 0], [0, 0.25, 0]);
          addPart(new THREE.CylinderGeometry(0.05, 0.16, 0.36, 12), tableMat, [0.1, 0.2, 0.22]);
        }
        controls.target.set(0, 0.85, -0.2);
      }
    } else if (config.kind === 'cinema_stage') {
      const trussMat = track(new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.3, metalness: 0.85 }));
      const stageMat = track(new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.6 }));
      const clothMat = track(new THREE.MeshStandardMaterial({ color: priHex, roughness: 0.75 }));
      const beamMat = track(new THREE.MeshBasicMaterial({ color: accHex, transparent: true, opacity: 0.22, side: THREE.DoubleSide }));
      addPart(new THREE.BoxGeometry(3.4 * wS, 0.22, 2.2 * dS), stageMat, [0, 0.11, -0.3]);
      // Truss gantry
      addPart(new THREE.BoxGeometry(0.1, 2.1 * hS, 0.1), trussMat, [-1.5 * wS, 1.05 * hS, -1.1]);
      addPart(new THREE.BoxGeometry(0.1, 2.1 * hS, 0.1), trussMat, [1.5 * wS, 1.05 * hS, -1.1]);
      addPart(new THREE.BoxGeometry(3.2 * wS, 0.1, 0.1), trussMat, [0, 2.1 * hS, -1.1], [0, 0, 0], [0, 0.3, 0]);
      // Light cones
      for (const lx of [-0.9, 0, 0.9]) {
        addPart(new THREE.ConeGeometry(0.55, 1.8 * hS, 18, 1, true), beamMat, [lx, 1.15 * hS, -0.7]);
      }
      // Cinema camera & banquet tables
      addPart(new THREE.BoxGeometry(0.28, 0.2, 0.42), trussMat, [0, 1.1, 1.35], [0, 0, 0], [0, 0.2, 0.4]);
      addPart(new THREE.CylinderGeometry(0.08, 0.1, 0.22, 16), trussMat, [0, 1.1, 1.05], [Math.PI / 2, 0, 0], [0, 0.2, 0.4]);
      for (const tx of [-1.0, 1.0]) {
        addPart(new THREE.CylinderGeometry(0.45, 0.45, 0.48, 24), clothMat, [tx, 0.24, 1.2], [0, 0, 0], [tx * 0.2, 0, 0.3]);
      }
      controls.target.set(0, 0.95, 0);
    } else if (config.kind === 'pastry_cake') {
      const tiers = Math.max(1, Math.min(5, Math.round(config.tiersCount || 3)));
      const cakeTex = track(makeWoodOrSurfaceTexture(priHex, 'cake'));
      const icingMat = track(new THREE.MeshStandardMaterial({ map: cakeTex, roughness: 0.45 }));
      const ribbonMat = track(new THREE.MeshStandardMaterial({ color: accHex, roughness: 0.28, metalness: 0.35 }));
      const platterMat = track(new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.15, metalness: 0.4 }));
      addPart(new THREE.CylinderGeometry(1.15, 1.05, 0.08, 36), platterMat, [0, 0.04, 0]);
      let curY = 0.08;
      for (let i = 0; i < tiers; i++) {
        const r = Math.max(0.28, (0.9 - i * 0.17) * wS);
        const h = 0.38 * hS;
        addPart(new THREE.CylinderGeometry(r, r, h, 36), icingMat, [0, curY + h / 2, 0], [0, 0, 0], [0, i * 0.28, 0]);
        addPart(new THREE.CylinderGeometry(r + 0.012, r + 0.012, 0.06, 36), ribbonMat, [0, curY + 0.04, 0], [0, 0, 0], [0, i * 0.28, 0]);
        curY += h;
      }
      addPart(new THREE.OctahedronGeometry(0.14, 0), ribbonMat, [0, curY + 0.16, 0], [0, 0, 0], [0, tiers * 0.28, 0]);
      controls.target.set(0, curY / 2, 0);
    } else if (config.kind === 'repair_auto') {
      const blockMat = track(new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.42, metalness: 0.78 }));
      const paintMat = track(new THREE.MeshPhysicalMaterial({ color: priHex, roughness: 0.18, metalness: 0.65, clearcoat: 0.9 }));
      const caliperMat = track(new THREE.MeshStandardMaterial({ color: accHex, roughness: 0.3, metalness: 0.5 }));
      // Engine block + head cover + 4 cylinders + exhaust manifold + brake rotor
      addPart(new THREE.BoxGeometry(1.3, 0.65, 0.75), blockMat, [0, 0.5, 0]);
      addPart(new THREE.BoxGeometry(1.25, 0.22, 0.68), paintMat, [0, 0.98, 0], [0, 0, 0], [0, 0.55, 0]);
      for (let i = 0; i < 4; i++) {
        addPart(new THREE.CylinderGeometry(0.11, 0.11, 0.38, 18), caliperMat, [-0.42 + i * 0.28, 0.68, 0], [0, 0, 0], [0, 0.28 + i * 0.05, 0]);
      }
      addPart(new THREE.CylinderGeometry(0.36, 0.36, 0.08, 28), blockMat, [1.05, 0.52, 0], [0, 0, Math.PI / 2], [0.5, 0, 0]);
      addPart(new THREE.BoxGeometry(0.14, 0.26, 0.16), caliperMat, [1.07, 0.72, 0.16], [0, 0, 0], [0.65, 0.2, 0.2]);
      controls.target.set(0.2, 0.65, 0);
    } else if (config.kind === 'repair_hvac') {
      const unitMat = track(new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.28 }));
      const copperMat = track(new THREE.MeshStandardMaterial({ color: '#b45309', roughness: 0.25, metalness: 0.9 }));
      const boxMat = track(new THREE.MeshStandardMaterial({ color: priHex, roughness: 0.45, metalness: 0.3 }));
      addPart(new THREE.BoxGeometry(1.45, 0.42, 0.34), unitMat, [-0.55, 1.55, -0.35], [0, 0, 0], [-0.2, 0.35, 0]);
      addPart(new THREE.BoxGeometry(1.05, 0.75, 0.45), unitMat, [0.85, 0.38, 0.2], [0, 0, 0], [0.35, 0, 0]);
      addPart(new THREE.CylinderGeometry(0.26, 0.26, 0.08, 24), boxMat, [0.75, 0.4, 0.45], [Math.PI / 2, 0, 0], [0.45, 0, 0.25]);
      addPart(new THREE.CylinderGeometry(0.03, 0.03, 1.55, 12), copperMat, [0.15, 0.95, -0.1], [0, 0, -0.45]);
      addPart(new THREE.CylinderGeometry(0.02, 0.02, 1.55, 12), copperMat, [0.22, 0.95, -0.1], [0, 0, -0.45]);
      controls.target.set(0.15, 0.9, 0);
    } else if (config.kind === 'repair_plumbing') {
      const pipeMat = track(new THREE.MeshStandardMaterial({ color: priHex, roughness: 0.32, metalness: 0.25 }));
      const valveMat = track(new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.35, metalness: 0.4 }));
      const pumpMat = track(new THREE.MeshStandardMaterial({ color: accHex, roughness: 0.3, metalness: 0.75 }));
      addPart(new THREE.CylinderGeometry(0.26, 0.26, 0.65, 24), pumpMat, [-1.1, 0.35, 0], [0, 0, Math.PI / 2], [-0.35, 0, 0]);
      addPart(new THREE.CylinderGeometry(0.06, 0.06, 2.4, 16), pipeMat, [0.2, 0.75, 0], [0, 0, Math.PI / 2]);
      for (let i = 0; i < 4; i++) {
        const x = -0.5 + i * 0.52;
        addPart(new THREE.CylinderGeometry(0.045, 0.045, 0.55, 14), pipeMat, [x, 1.05, 0], [0, 0, 0], [0, 0.3, 0]);
        addPart(new THREE.BoxGeometry(0.16, 0.06, 0.06), valveMat, [x, 0.92, 0.07], [0, 0, 0], [0, 0.35, 0.2]);
      }
      controls.target.set(0, 0.7, 0);
    } else if (config.kind === 'repair_solar') {
      const roofMat = track(new THREE.MeshStandardMaterial({ color: '#991b1b', roughness: 0.7 }));
      const panelMat = track(new THREE.MeshPhysicalMaterial({ color: '#1e3a8a', roughness: 0.14, metalness: 0.4, clearcoat: 0.8 }));
      const frameMat = track(new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.25, metalness: 0.9 }));
      const wallMat = track(new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.85 }));
      addPart(new THREE.BoxGeometry(2.6, 1.1, 2.0), wallMat, [0, 0.55, 0]);
      addPart(new THREE.BoxGeometry(2.8, 0.14, 2.2), roofMat, [0, 1.25, 0], [0.24, 0, 0]);
      for (let col = 0; col < 3; col++) {
        addPart(new THREE.BoxGeometry(0.76, 0.06, 1.35), frameMat, [-0.82 + col * 0.82, 1.38, 0], [0.24, 0, 0], [0, 0.35, 0]);
        addPart(new THREE.BoxGeometry(0.7, 0.07, 1.28), panelMat, [-0.82 + col * 0.82, 1.39, 0], [0.24, 0, 0], [0, 0.45, 0]);
      }
      controls.target.set(0, 1.0, 0);
    } else if (config.kind === 'medical_dental') {
      const gumMat = track(new THREE.MeshStandardMaterial({ color: '#f472b6', roughness: 0.5 }));
      const toothMat = track(new THREE.MeshPhysicalMaterial({ color: '#fffbeb', roughness: 0.16, clearcoat: 0.7 }));
      const highlightMat = track(new THREE.MeshStandardMaterial({ color: accHex, roughness: 0.2, metalness: 0.6 }));
      addPart(new THREE.TorusGeometry(0.78, 0.18, 18, 42, Math.PI * 1.15), gumMat, [0, 0.55, 0], [Math.PI / 2, 0, -Math.PI * 0.075]);
      for (let i = 0; i < 12; i++) {
        const a = (i / 11) * Math.PI * 1.1 - Math.PI * 0.05;
        const isCrown = i === 3 || i === 8;
        addPart(
          new THREE.CylinderGeometry(0.085, 0.07, 0.24, 12),
          isCrown ? highlightMat : toothMat,
          [Math.cos(a) * 0.78, 0.76, -Math.sin(a) * 0.78],
          [0, 0, 0],
          [0, isCrown ? 0.55 : 0.18, 0],
        );
      }
      controls.target.set(0, 0.65, -0.2);
    } else if (config.kind === 'medical_optic') {
      const frameMat = track(new THREE.MeshStandardMaterial({ color: priHex, roughness: 0.22, metalness: 0.65 }));
      const lensMat = track(new THREE.MeshPhysicalMaterial({ color: accHex, roughness: 0.05, transmission: 0.85, ior: 1.52, thickness: 0.15 }));
      addPart(new THREE.TorusGeometry(0.36 * wS, 0.035, 16, 40), frameMat, [-0.45, 0.9, 0.4]);
      addPart(new THREE.TorusGeometry(0.36 * wS, 0.035, 16, 40), frameMat, [0.45, 0.9, 0.4]);
      addPart(new THREE.CylinderGeometry(0.34 * wS, 0.34 * wS, 0.02, 32), lensMat, [-0.45, 0.9, 0.4], [Math.PI / 2, 0, 0], [0, 0, 0.3]);
      addPart(new THREE.CylinderGeometry(0.34 * wS, 0.34 * wS, 0.02, 32), lensMat, [0.45, 0.9, 0.4], [Math.PI / 2, 0, 0], [0, 0, 0.3]);
      addPart(new THREE.BoxGeometry(0.24, 0.04, 0.04), frameMat, [0, 0.94, 0.4]);
      addPart(new THREE.BoxGeometry(0.035, 0.045, 1.35), frameMat, [-0.82, 0.92, -0.28], [0, 0, 0], [-0.2, 0, 0]);
      addPart(new THREE.BoxGeometry(0.035, 0.045, 1.35), frameMat, [0.82, 0.92, -0.28], [0, 0, 0], [0.2, 0, 0]);
      controls.target.set(0, 0.9, 0);
    } else if (config.kind === 'medical_anatomy') {
      const boneMat = track(new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.48 }));
      const discMat = track(new THREE.MeshStandardMaterial({ color: priHex, roughness: 0.4 }));
      const jointMat = track(new THREE.MeshStandardMaterial({ color: accHex, roughness: 0.35 }));
      for (let i = 0; i < 8; i++) {
        addPart(new THREE.CylinderGeometry(0.26, 0.28, 0.14, 18), boneMat, [0, 0.25 + i * 0.22, Math.sin(i * 0.4) * 0.08], [0, 0, 0], [0, i * 0.08, 0]);
        if (i < 7) {
          addPart(new THREE.CylinderGeometry(0.24, 0.24, 0.06, 18), discMat, [0, 0.36 + i * 0.22, Math.sin(i * 0.4) * 0.08], [0, 0, 0], [0, i * 0.08, 0.12]);
        }
      }
      addPart(new THREE.SphereGeometry(0.18, 20, 20), jointMat, [0.65, 1.65, 0], [0, 0, 0], [0.25, 0.2, 0]);
      addPart(new THREE.SphereGeometry(0.18, 20, 20), jointMat, [-0.65, 1.65, 0], [0, 0, 0], [-0.25, 0.2, 0]);
      controls.target.set(0, 1.0, 0);
    } else if (config.kind === 'beauty_visagism') {
      const skinMat = track(new THREE.MeshStandardMaterial({ color: config.skinToneHex || '#8d5524', roughness: 0.52 }));
      const hairMat = track(new THREE.MeshStandardMaterial({ color: priHex, roughness: 0.65 }));
      const lipMat = track(new THREE.MeshStandardMaterial({ color: accHex, roughness: 0.28, metalness: 0.1 }));
      const bustMat = track(new THREE.MeshStandardMaterial({ color: secHex, roughness: 0.7 }));
      addPart(new THREE.CylinderGeometry(0.24, 0.52, 0.65, 28), bustMat, [0, 0.32, 0]);
      addPart(new THREE.CylinderGeometry(0.16, 0.2, 0.35, 24), skinMat, [0, 0.78, 0]);
      addPart(new THREE.SphereGeometry(0.36, 32, 32), skinMat, [0, 1.18, 0], [0, 0, 0]);
      // Lips + eyes
      addPart(new THREE.BoxGeometry(0.14, 0.035, 0.06), lipMat, [0, 1.02, 0.34]);
      addPart(new THREE.SphereGeometry(0.032, 12, 12), hairMat, [-0.11, 1.21, 0.33]);
      addPart(new THREE.SphereGeometry(0.032, 12, 12), hairMat, [0.11, 1.21, 0.33]);
      // Hairstyle geometry driven by variant
      const style = config.variant || 'braids';
      if (style === 'braids' || style === 'locks') {
        addPart(new THREE.SphereGeometry(0.38, 28, 28, 0, Math.PI * 2, 0, Math.PI * 0.58), hairMat, [0, 1.21, -0.03]);
        const strandCount = style === 'locks' ? 12 : 16;
        for (let i = 0; i < strandCount; i++) {
          const a = (i / strandCount) * Math.PI * 1.45 + Math.PI * 0.77;
          addPart(
            new THREE.CylinderGeometry(style === 'locks' ? 0.042 : 0.026, style === 'locks' ? 0.038 : 0.02, 0.75 * hS, 10),
            hairMat,
            [Math.cos(a) * 0.36, 1.0, Math.sin(a) * 0.36],
          );
        }
      } else if (style === 'afro') {
        addPart(new THREE.SphereGeometry(0.54 * wS, 28, 28), hairMat, [0, 1.32, -0.05]);
      } else if (style === 'fade_beard') {
        addPart(new THREE.SphereGeometry(0.37, 28, 28, 0, Math.PI * 2, 0, Math.PI * 0.45), hairMat, [0, 1.24, -0.02]);
        addPart(new THREE.CylinderGeometry(0.29, 0.22, 0.22, 24, 1, false, -Math.PI * 0.45, Math.PI * 0.9), hairMat, [0, 1.0, 0.09]);
      } else {
        // Bob / Carre
        addPart(new THREE.CylinderGeometry(0.38, 0.44, 0.58 * hS, 28, 1, false, Math.PI * 0.65, Math.PI * 1.7), hairMat, [0, 1.15, -0.04]);
        addPart(new THREE.SphereGeometry(0.39, 28, 28, 0, Math.PI * 2, 0, Math.PI * 0.52), hairMat, [0, 1.22, -0.02]);
      }
      controls.target.set(0, 1.05, 0);
    } else if (config.kind === 'btp_tile_wall') {
      const tileTex = track(
        makeWoodOrSurfaceTexture(priHex, 'tile', {
          groutHex: config.groutHex || '#e2e8f0',
          variant: config.variant || 'straight',
        }),
      );
      tileTex.repeat.set(Math.max(1, config.tileCols || 3), Math.max(1, config.tileRows || 3));
      const tileMat = track(new THREE.MeshStandardMaterial({ map: tileTex, roughness: 0.26, metalness: 0.08 }));
      const paintMat = track(new THREE.MeshStandardMaterial({ color: secHex, roughness: 0.85 }));
      const baseboardMat = track(new THREE.MeshStandardMaterial({ color: accHex, roughness: 0.45 }));
      addPart(new THREE.BoxGeometry(2.8 * wS, 0.08, 2.2 * dS), tileMat, [0, 0.04, 0.1]);
      addPart(new THREE.BoxGeometry(2.8 * wS, 1.35 * hS, 0.12), tileMat, [0, 0.68 * hS, -0.95]);
      addPart(new THREE.BoxGeometry(2.8 * wS, 1.0 * hS, 0.12), paintMat, [0, 1.85 * hS, -0.95]);
      addPart(new THREE.BoxGeometry(2.82 * wS, 0.14, 0.15), baseboardMat, [0, 0.11, -0.94]);
      controls.target.set(0, 0.9, -0.2);
    }

    let framesLeft = 4;
    let rafId = 0;

    const tick = () => {
      if (autoSpin) {
        controls.autoRotate = true;
        controls.update();
        renderer.render(scene, camera);
        rafId = requestAnimationFrame(tick);
        return;
      }
      if (framesLeft > 0) {
        framesLeft--;
        controls.autoRotate = false;
        controls.update();
        renderer.shadowMap.needsUpdate = true;
        renderer.render(scene, camera);
        if (framesLeft > 0) {
          rafId = requestAnimationFrame(tick);
          return;
        }
      }
      rafId = 0;
    };

    const requestRender = (frames = 4) => {
      framesLeft = Math.max(framesLeft, frames);
      if (!rafId) {
        rafId = requestAnimationFrame(tick);
      }
    };
    requestRenderRef.current = requestRender;

    const onControlChange = () => requestRender(2);
    controls.addEventListener('change', onControlChange);
    controls.addEventListener('start', onControlChange);

    const onResize = () => {
      if (!container) return;
      const w = Math.max(container.clientWidth, 300);
      const h = Math.max(container.clientHeight, 240);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender(2);
    };
    window.addEventListener('resize', onResize);

    // Initial render
    renderer.shadowMap.needsUpdate = true;
    renderer.render(scene, camera);
    requestRender(3);

    return () => {
      window.removeEventListener('resize', onResize);
      controls.removeEventListener('change', onControlChange);
      controls.removeEventListener('start', onControlChange);
      if (rafId) cancelAnimationFrame(rafId);
      controls.dispose();
      for (const d of disposables) {
        try {
          d.dispose();
        } catch {
          // ignore
        }
      }
      renderer.dispose();
      container.replaceChildren();
    };
  }, [
    config.kind,
    config.primaryHex,
    config.secondaryHex,
    config.accentHex,
    config.skinToneHex,
    config.widthScale,
    config.heightScale,
    config.depthScale,
    config.tiersCount,
    config.explosionFactor,
    config.sunHour,
    config.ultraHd,
    config.logoDataUrl,
    config.variant,
    config.tileCols,
    config.tileRows,
    config.groutHex,
    autoSpin,
  ]);

  const handleScreenshot = () => {
    if (!rendererRef.current || !sceneRef.current || !cameraRef.current) return;
    rendererRef.current.render(sceneRef.current, cameraRef.current);
    const dataUrl = rendererRef.current.domElement.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `geniis-3d-${config.kind}.png`;
    a.click();
  };

  const handleResetView = () => {
    if (!cameraRef.current || !controlsRef.current) return;
    cameraRef.current.position.set(3.4, 2.5, 4.2);
    controlsRef.current.update();
    requestRenderRef.current(3);
  };

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-950 overflow-hidden relative">
      <div ref={mountRef} className={`w-full ${heightClassName} cursor-grab active:cursor-grabbing`} />
      {(title || subtitle) && (
        <div className="pointer-events-none absolute top-3 left-3 max-w-[70%] bg-slate-950/75 backdrop-blur-sm border border-slate-700/70 rounded-lg px-2.5 py-1.5 text-white">
          {title && <div className="text-xs font-semibold truncate">{title}</div>}
          {subtitle && <div className="text-[10.5px] text-slate-300 truncate">{subtitle}</div>}
        </div>
      )}
      <div className="absolute top-3 right-3 flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => setAutoSpin((s) => !s)}
          title="Activer / couper la rotation 360°"
          className={`px-2 py-1 rounded-lg text-[11px] font-semibold border transition-colors ${
            autoSpin
              ? 'bg-sky-600 border-sky-500 text-white'
              : 'bg-slate-900/80 border-slate-700 text-slate-200 hover:bg-slate-800'
          }`}
        >
          360°
        </button>
        <button
          type="button"
          onClick={handleResetView}
          title="Recentrer la vue 3D"
          className="p-1.5 rounded-lg bg-slate-900/80 border border-slate-700 text-slate-200 hover:bg-slate-800"
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={handleScreenshot}
          title="Exporter la capture PNG 3D"
          className="p-1.5 rounded-lg bg-slate-900/80 border border-slate-700 text-slate-200 hover:bg-slate-800"
        >
          <Camera className="w-3.5 h-3.5" />
        </button>
        <span className="hidden sm:inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-900/80 border border-slate-700 text-[10px] text-slate-300">
          <Maximize2 className="w-3 h-3" /> Orbite & Zoom
        </span>
      </div>
    </div>
  );
};
