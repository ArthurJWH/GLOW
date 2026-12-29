import React, { useEffect, useRef, useState, useCallback } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { Project, ProjectObject, ToolpathData } from '../../core/types';
import {
  RotateCcw,
  Eye,
  EyeOff,
  Layers,
  Grid,
  Compass,
  Move,
  Trash2,
  Sliders,
  SquareDashedMousePointer,
  Ruler,
  Scale,
  Clock,
  Copy,
  Pencil,
  RefreshCw,
} from 'lucide-react';
import {
  extractSubstrateDimensions,
  resolveWorkspaceOriginWorld,
  resolveGeometryLayout,
  computeGeometryFootprint,
} from '../../core/geometry/layout';
import {
  resolveSubstrateForObject,
  getCurrentObjectLocalPosition,
} from '../../core/project/projectManager';
import {
  computeMeasurement,
  type MeasureTarget,
} from '../../core/evaluate/metrics';
import type { EvaluateToolType, MeasureSnapMode } from '../evaluate/EvaluatePanel';

function createAxes3DArrows(
  length: number,
  shaftRadius: number,
  headLength: number,
  headRadius: number
): THREE.Group {
  const group = new THREE.Group();
  const shaftLen = Math.max(0.5, length - headLength);
  const axes: { color: number; rot: [number, number, number] }[] = [
    { color: 0xdc2626, rot: [0, 0, -Math.PI / 2] }, // +X Red
    { color: 0x16a34a, rot: [0, 0, 0] },            // +Y Green
    { color: 0x2563eb, rot: [Math.PI / 2, 0, 0] },  // +Z Blue
  ];

  for (const ax of axes) {
    const axGroup = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({ color: ax.color });

    const shaftGeo = new THREE.CylinderGeometry(shaftRadius, shaftRadius, shaftLen, 10);
    const shaftMesh = new THREE.Mesh(shaftGeo, mat);
    shaftMesh.position.set(0, shaftLen / 2, 0);
    axGroup.add(shaftMesh);

    const headGeo = new THREE.ConeGeometry(headRadius, headLength, 12);
    const headMesh = new THREE.Mesh(headGeo, mat);
    headMesh.position.set(0, shaftLen + headLength / 2, 0);
    axGroup.add(headMesh);

    axGroup.rotation.set(...ax.rot);
    group.add(axGroup);
  }
  return group;
}

interface Viewport3DProps {
  project: Project;
  pendingObject: ProjectObject | null;
  onSelectObject: (id: string | null, additive?: boolean) => void;
  onGroupSelectObjects: (ids: string[], additive?: boolean) => void;
  onMoveObjectCommit: (id: string, newPosX: number, newPosY: number) => void;
  onDeleteObject: (id: string) => void;
  onToggleVisibility: (id: string) => void;
  onRequestRename: (id: string) => void;
  onRecalculateToolpath: (geometryId: string) => void;
  onRecalculateAll: () => void;
  onDuplicateObject: (id: string) => void;
  showToolpathsGlobal: boolean;
  onToggleToolpathsGlobal: () => void;
  toolpathPreviewMap: Record<string, boolean>;
  onToggleToolpathPreview: (geometryId: string) => void;
  showGrid: boolean;
  onToggleGrid: () => void;
  isMoveMode: boolean;
  onToggleMoveMode: () => void;
  isBoxSelectMode: boolean;
  onToggleBoxSelectMode: () => void;
  activeEvaluateTool: EvaluateToolType | null;
  measureSnapMode: MeasureSnapMode;
  measurePicks: [MeasureTarget | null, MeasureTarget | null];
  onPickMeasureTarget: (target: MeasureTarget) => void;
  onOpenEvaluateTool: (tool: EvaluateToolType) => void;
  centerOfMassMarker?: [number, number, number] | null;
  resetViewTrigger: number;
  topViewTrigger: number;
  hudInsets?: { left: number; right: number; bottom: number };
}

interface ContextMenuState {
  visible: boolean;
  x: number;
  y: number;
  targetObjectId: string | null;
}

interface DragReadout {
  name: string;
  x: number;
  y: number;
  dx: number;
  dy: number;
}

interface MarqueeRect {
  left: number;
  top: number;
  width: number;
  height: number;
  isCrossing: boolean;
}

export const Viewport3D: React.FC<Viewport3DProps> = ({
  project,
  pendingObject,
  onSelectObject,
  onGroupSelectObjects,
  onMoveObjectCommit,
  onDeleteObject,
  onToggleVisibility,
  onRequestRename,
  onRecalculateToolpath,
  onRecalculateAll,
  onDuplicateObject,
  showToolpathsGlobal,
  onToggleToolpathsGlobal,
  toolpathPreviewMap,
  onToggleToolpathPreview,
  showGrid,
  onToggleGrid,
  isMoveMode,
  onToggleMoveMode,
  isBoxSelectMode,
  onToggleBoxSelectMode,
  activeEvaluateTool,
  measureSnapMode,
  measurePicks,
  onPickMeasureTarget,
  onOpenEvaluateTool,
  centerOfMassMarker,
  resetViewTrigger,
  topViewTrigger,
  hudInsets = { left: 0, right: 0, bottom: 0 },
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);

  const [selectedLayer, setSelectedLayer] = useState<number | 'all'>('all');
  const [dragReadout, setDragReadout] = useState<DragReadout | null>(null);
  const [marqueeRect, setMarqueeRect] = useState<MarqueeRect | null>(null);
  const [hoverSnapTarget, setHoverSnapTarget] = useState<MeasureTarget | null>(null);
  const [hoverScreenPos, setHoverScreenPos] = useState<{ x: number; y: number } | null>(null);

  const [contextMenu, setContextMenu] = useState<ContextMenuState>({
    visible: false,
    x: 0,
    y: 0,
    targetObjectId: null,
  });

  const rightClickStartRef = useRef<{ x: number; y: number } | null>(null);
  const heldKeysRef = useRef<Set<string>>(new Set());
  const leftClickStartRef = useRef<{
    x: number;
    y: number;
    hitId: string | null;
    additive: boolean;
  } | null>(null);
  const measureClickStartRef = useRef<{ x: number; y: number } | null>(null);
  const boxSelectStartRef = useRef<{
    startX: number;
    startY: number;
    additive: boolean;
  } | null>(null);

  const dragStateRef = useRef<{
    objectId: string;
    objectName: string;
    group: THREE.Group;
    ghostGroup: THREE.Group;
    plane: THREE.Plane;
    startHit: THREE.Vector3;
    origPosX: number;
    origPosY: number;
    lastDx: number;
    lastDy: number;
  } | null>(null);

  const onMoveCommitRef = useRef(onMoveObjectCommit);
  onMoveCommitRef.current = onMoveObjectCommit;

  const onSelectRef = useRef(onSelectObject);
  onSelectRef.current = onSelectObject;

  const onGroupSelectRef = useRef(onGroupSelectObjects);
  onGroupSelectRef.current = onGroupSelectObjects;

  const onPickMeasureRef = useRef(onPickMeasureTarget);
  onPickMeasureRef.current = onPickMeasureTarget;

  const maxLayers = Object.values(project.toolpaths).reduce(
    (max, tp) => Math.max(max, tp.layerCount),
    0
  );

  // 1. Initial Three.js Scene Setup (only resizes on actual window/workspace container resize, never when overlay panels slide!)
  useEffect(() => {
    if (!containerRef.current) return;

    const container = containerRef.current;
    const width = container.clientWidth || 800;
    const height = container.clientHeight || 600;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#EEF2F6');
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 2000);
    camera.position.set(70, -85, 85);
    camera.up.set(0, 0, 1);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    container.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.zoomToCursor = true;
    controls.minDistance = 2;
    controls.maxDistance = 1200;
    controls.target.set(32, 22, 5);
    controlsRef.current = controls;

    const ambientLight = new THREE.AmbientLight(0xffffff, 0.85);
    scene.add(ambientLight);

    const dirLight1 = new THREE.DirectionalLight(0xffffff, 0.75);
    dirLight1.position.set(100, -100, 150);
    scene.add(dirLight1);

    const dirLight2 = new THREE.DirectionalLight(0xdbeafe, 0.45);
    dirLight2.position.set(-100, 100, 100);
    scene.add(dirLight2);

    let animId: number;
    const animate = () => {
      animId = requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width: w, height: h } = entry.contentRect;
        if (w > 0 && h > 0) {
          camera.aspect = w / h;
          camera.updateProjectionMatrix();
          renderer.setSize(w, h);
        }
      }
    });
    resizeObserver.observe(container);

    // Precision Ctrl + Scroll zoom inside 3D canvas (prevents accidental browser page zoom)
    const handleWheelCapture = (ev: WheelEvent) => {
      if (ev.ctrlKey) {
        ev.preventDefault();
        controls.zoomSpeed = 0.35;
      } else {
        controls.zoomSpeed = 1.0;
      }
    };
    container.addEventListener('wheel', handleWheelCapture, { capture: true, passive: false });

    return () => {
      container.removeEventListener('wheel', handleWheelCapture, { capture: true });
      cancelAnimationFrame(animId);
      resizeObserver.disconnect();
      controls.dispose();
      renderer.dispose();
      if (container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  const handleResetCamera = useCallback(() => {
    if (!cameraRef.current || !controlsRef.current) return;
    cameraRef.current.position.set(70, -85, 85);
    controlsRef.current.target.set(32, 22, 5);
    controlsRef.current.update();
  }, []);

  const handleTopView = useCallback(() => {
    if (!cameraRef.current || !controlsRef.current) return;
    cameraRef.current.position.set(32, 22, 130);
    controlsRef.current.target.set(32, 22, 5);
    controlsRef.current.update();
  }, []);

  useEffect(() => {
    if (resetViewTrigger > 0) handleResetCamera();
  }, [resetViewTrigger, handleResetCamera]);

  useEffect(() => {
    if (topViewTrigger > 0) handleTopView();
  }, [topViewTrigger, handleTopView]);

  // 2. Render Global Origin, Ground Grid, Substrates (above z=0), Solid Bodies, and Toolpaths
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;

    const toRemove: THREE.Object3D[] = [];
    scene.traverse((child) => {
      if (child.userData.dynamic) {
        toRemove.push(child);
      }
    });
    toRemove.forEach((obj) => {
      scene.remove(obj);
      obj.traverse((node) => {
        if (node instanceof THREE.Mesh || node instanceof THREE.Line || node instanceof THREE.LineSegments) {
          node.geometry?.dispose();
          if (Array.isArray(node.material)) {
            node.material.forEach((m) => m.dispose());
          } else {
            node.material?.dispose();
          }
        }
      });
    });

    const selectedSet = new Set(
      project.selectedObjectIds && project.selectedObjectIds.length > 0
        ? project.selectedObjectIds
        : project.selectedObjectId
        ? [project.selectedObjectId]
        : []
    );

    // Ground plane grid at z = -0.02 (substrates rest ABOVE z = 0)
    if (showGrid) {
      const gridHelper = new THREE.GridHelper(300, 60, 0x94a3b8, 0xcbd5e1);
      gridHelper.rotation.x = Math.PI / 2;
      gridHelper.position.set(60, 30, -0.02);
      gridHelper.userData.dynamic = true;
      scene.add(gridHelper);
    }

    // Global Machine Origin (G54) Triad — clickable in 3D!
    const gOrigin = project.globalOrigin ?? { x: 0, y: 0, z: 0 };
    const isGlobalSelected = selectedSet.has('global-origin');
    const globalOriginGroup = new THREE.Group();
    globalOriginGroup.userData = {
      dynamic: true,
      objectId: 'global-origin',
      entityKind: 'global-origin',
    };
    globalOriginGroup.position.set(gOrigin.x, gOrigin.y, gOrigin.z + 0.04);
    globalOriginGroup.add(createAxes3DArrows(16, 0.22, 2.4, 0.65));
    const gSphere = new THREE.Mesh(
      new THREE.SphereGeometry(isGlobalSelected ? 0.95 : 0.7, 14, 14),
      new THREE.MeshBasicMaterial({ color: isGlobalSelected ? 0xf59e0b : 0x111827 })
    );
    gSphere.userData = { objectId: 'global-origin', entityKind: 'global-origin' };
    globalOriginGroup.add(gSphere);
    // Larger translucent pick halo for reliable left/right clicking
    const gPickSphere = new THREE.Mesh(
      new THREE.SphereGeometry(2.0, 12, 12),
      new THREE.MeshBasicMaterial({
        color: 0xf59e0b,
        transparent: true,
        opacity: isGlobalSelected ? 0.25 : 0.01,
        depthWrite: false,
      })
    );
    gPickSphere.userData = { objectId: 'global-origin', entityKind: 'global-origin' };
    globalOriginGroup.add(gPickSphere);
    scene.add(globalOriginGroup);

    // Collect Substrates (above ground: z = [globalZ, globalZ + thickness])
    const substratesToRender: { obj: ProjectObject; isPendingPreview?: boolean }[] = project.objects
      .filter((o) => o.type.startsWith('substrate.') && o.visible)
      .map((o) => ({ obj: o, isPendingPreview: false }));

    if (pendingObject && pendingObject.type.startsWith('substrate.')) {
      substratesToRender.push({ obj: pendingObject, isPendingPreview: true });
    }

    for (const { obj: subObj, isPendingPreview } of substratesToRender) {
      const dims = extractSubstrateDimensions(subObj);
      const gx = dims.globalX ?? 0;
      const gy = dims.globalY ?? 0;
      const gz = dims.globalZ ?? 0;
      const thickness = dims.thickness;
      const margin = dims.margin;
      const isSelected = selectedSet.has(subObj.id) || isPendingPreview;

      const subGroup = new THREE.Group();
      subGroup.userData = {
        dynamic: true,
        objectId: subObj.id,
        entityKind: 'substrate',
        isPendingPreview,
      };

      if (dims.type === 'substrate.rectangle') {
        const width = dims.width ?? 65;
        const height = dims.height ?? 45;

        const plateGeo = new THREE.BoxGeometry(width, height, thickness);
        const plateMat = new THREE.MeshStandardMaterial({
          color: isPendingPreview ? 0xfef3c7 : 0xd3d3d3,
          roughness: 0.7,
          metalness: 0.15,
          transparent: isPendingPreview,
          opacity: isPendingPreview ? 0.7 : 1.0,
        });
        const plateMesh = new THREE.Mesh(plateGeo, plateMat);
        // Bottom sits at gz (ground), top printable surface sits at gz + thickness
        plateMesh.position.set(gx + width / 2, gy + height / 2, gz + thickness / 2);
        plateMesh.userData = { objectId: subObj.id, entityKind: 'substrate', isPendingPreview };
        subGroup.add(plateMesh);

        const plateEdges = new THREE.EdgesGeometry(plateGeo);
        const plateEdgeLine = new THREE.LineSegments(
          plateEdges,
          new THREE.LineBasicMaterial({ color: isSelected ? 0xf59e0b : 0x111827 })
        );
        plateEdgeLine.position.copy(plateMesh.position);
        subGroup.add(plateEdgeLine);

        const usableW = Math.max(0.1, width - 2 * margin);
        const usableH = Math.max(0.1, height - 2 * margin);
        const topZ = gz + thickness + 0.04;
        const marginGeo = new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(gx + margin, gy + margin, topZ),
          new THREE.Vector3(gx + margin + usableW, gy + margin, topZ),
          new THREE.Vector3(gx + margin + usableW, gy + margin + usableH, topZ),
          new THREE.Vector3(gx + margin, gy + margin + usableH, topZ),
          new THREE.Vector3(gx + margin, gy + margin, topZ),
        ]);
        const marginLine = new THREE.Line(
          marginGeo,
          new THREE.LineDashedMaterial({ color: 0x64748b, dashSize: 2, gapSize: 1 })
        );
        marginLine.computeLineDistances();
        subGroup.add(marginLine);
      } else {
        const radius = dims.radius ?? 25;
        const discGeo = new THREE.CylinderGeometry(radius, radius, thickness, 64);
        discGeo.rotateX(Math.PI / 2);
        const discMat = new THREE.MeshStandardMaterial({
          color: isPendingPreview ? 0xfef3c7 : 0xd3d3d3,
          roughness: 0.7,
          metalness: 0.15,
          transparent: isPendingPreview,
          opacity: isPendingPreview ? 0.7 : 1.0,
        });
        const discMesh = new THREE.Mesh(discGeo, discMat);
        discMesh.position.set(gx + radius, gy + radius, gz + thickness / 2);
        discMesh.userData = { objectId: subObj.id, entityKind: 'substrate', isPendingPreview };
        subGroup.add(discMesh);

        const discEdges = new THREE.EdgesGeometry(discGeo);
        const discEdgeLine = new THREE.LineSegments(
          discEdges,
          new THREE.LineBasicMaterial({ color: isSelected ? 0xf59e0b : 0x111827 })
        );
        discEdgeLine.position.copy(discMesh.position);
        subGroup.add(discEdgeLine);

        const safeR = Math.max(0.1, radius - margin);
        const topZ = gz + thickness + 0.04;
        const circlePts: THREE.Vector3[] = [];
        for (let a = 0; a <= Math.PI * 2 + 0.1; a += Math.PI / 32) {
          circlePts.push(
            new THREE.Vector3(gx + radius + safeR * Math.cos(a), gy + radius + safeR * Math.sin(a), topZ)
          );
        }
        const circleLine = new THREE.Line(
          new THREE.BufferGeometry().setFromPoints(circlePts),
          new THREE.LineDashedMaterial({ color: 0x64748b, dashSize: 2, gapSize: 1 })
        );
        circleLine.computeLineDistances();
        subGroup.add(circleLine);
      }

      // Substrate Local Origin Triad on top surface
      const localOriginWorld = resolveWorkspaceOriginWorld(dims);
      const localTriadGroup = new THREE.Group();
      localTriadGroup.position.set(
        localOriginWorld[0],
        localOriginWorld[1],
        localOriginWorld[2] + 0.06
      );
      localTriadGroup.add(createAxes3DArrows(10, 0.16, 1.8, 0.48));
      const localSphere = new THREE.Mesh(
        new THREE.SphereGeometry(0.6, 12, 12),
        new THREE.MeshBasicMaterial({ color: 0xf59e0b })
      );
      localSphere.userData = { objectId: subObj.id, entityKind: 'substrate', isPendingPreview };
      localTriadGroup.add(localSphere);
      const localRing = new THREE.Mesh(
        new THREE.RingGeometry(1.1, 1.5, 24),
        new THREE.MeshBasicMaterial({ color: 0xf59e0b, side: THREE.DoubleSide })
      );
      localRing.userData = { objectId: subObj.id, entityKind: 'substrate', isPendingPreview };
      localTriadGroup.add(localRing);
      subGroup.add(localTriadGroup);

      scene.add(subGroup);
    }

    // Collect Geometries + Pending Preview
    const objectsToRender: { obj: ProjectObject; isPendingPreview?: boolean }[] = project.objects
      .filter((o) => o.type.startsWith('geometry.') && o.visible)
      .map((o) => ({ obj: o, isPendingPreview: false }));

    if (pendingObject && pendingObject.type.startsWith('geometry.')) {
      objectsToRender.push({ obj: pendingObject, isPendingPreview: true });
    }

    for (const { obj, isPendingPreview } of objectsToRender) {
      const parentSub = resolveSubstrateForObject(project, obj);
      const substrateDims = extractSubstrateDimensions(parentSub);

      const isSelected = selectedSet.has(obj.id) || isPendingPreview;
      const showToolpath = showToolpathsGlobal || Boolean(toolpathPreviewMap[obj.id]);

      const fp = computeGeometryFootprint(obj);
      const layoutRes = resolveGeometryLayout(obj, substrateDims);

      const positions = layoutRes.positions;
      const isOutOfBounds = !layoutRes.success;

      if (!showToolpath || isPendingPreview) {
        const solidGroup = new THREE.Group();
        solidGroup.userData = {
          dynamic: true,
          objectId: obj.id,
          entityKind: 'geometry',
          isPendingPreview,
        };

        const bodyColor = isOutOfBounds
          ? 0xef4444
          : isPendingPreview
          ? 0xf59e0b
          : isSelected
          ? 0x1d4ed8
          : 0x2563eb;

        const bodyMat = new THREE.MeshStandardMaterial({
          color: bodyColor,
          roughness: 0.4,
          metalness: 0.2,
          transparent: isPendingPreview,
          opacity: isPendingPreview ? 0.72 : 1.0,
        });

        for (const pos of positions) {
          const boxGeo = new THREE.BoxGeometry(fp.meshW, fp.meshH, fp.meshZHeight);
          const bodyMesh = new THREE.Mesh(boxGeo, bodyMat);
          const cx =
            obj.type === 'geometry.cube' || fp.horizontal ? pos[0] + fp.meshW / 2 : pos[0];
          const cy =
            obj.type === 'geometry.cube' || !fp.horizontal ? pos[1] + fp.meshH / 2 : pos[1];
          bodyMesh.position.set(cx, cy, pos[2] + fp.meshZHeight / 2);
          bodyMesh.userData = { objectId: obj.id, entityKind: 'geometry', isPendingPreview };
          solidGroup.add(bodyMesh);

          if (isSelected) {
            const wireGeo = new THREE.EdgesGeometry(boxGeo);
            const wireMat = new THREE.LineBasicMaterial({
              color: isOutOfBounds ? 0xb91c1c : 0xf59e0b,
              linewidth: 2,
            });
            const wireLine = new THREE.LineSegments(wireGeo, wireMat);
            wireLine.position.copy(bodyMesh.position);
            solidGroup.add(wireLine);
          }
        }

        scene.add(solidGroup);
      }

      if (showToolpath && !isPendingPreview) {
        const toolpath: ToolpathData | undefined = project.toolpaths[obj.id];
        if (toolpath && toolpath.segments.length > 0) {
          const tpGroup = new THREE.Group();
          tpGroup.userData = { dynamic: true, objectId: obj.id, entityKind: 'toolpath' };

          const depPts: THREE.Vector3[] = [];
          const travelPts: THREE.Vector3[] = [];

          for (const seg of toolpath.segments) {
            if (selectedLayer !== 'all' && seg.layerIndex !== selectedLayer) continue;

            const p1 = new THREE.Vector3(seg.start[0], seg.start[1], seg.start[2] + 0.08);
            const p2 = new THREE.Vector3(seg.end[0], seg.end[1], seg.end[2] + 0.08);

            if (seg.motionType === 'deposition') {
              depPts.push(p1, p2);
            } else {
              travelPts.push(p1, p2);
            }
          }

          if (depPts.length > 0) {
            const depGeo = new THREE.BufferGeometry().setFromPoints(depPts);
            const depMat = new THREE.LineBasicMaterial({
              color: isSelected ? 0x0000ff : 0x2563eb,
              linewidth: 2,
            });
            const depLine = new THREE.LineSegments(depGeo, depMat);
            depLine.userData = { objectId: obj.id, entityKind: 'toolpath' };
            tpGroup.add(depLine);
          }

          if (travelPts.length > 0) {
            const travelGeo = new THREE.BufferGeometry().setFromPoints(travelPts);
            const travelMat = new THREE.LineDashedMaterial({
              color: 0xd97706,
              dashSize: 1.5,
              gapSize: 1,
              opacity: 0.65,
              transparent: true,
            });
            const trLine = new THREE.LineSegments(travelGeo, travelMat);
            trLine.computeLineDistances();
            trLine.userData = { objectId: obj.id, entityKind: 'toolpath' };
            tpGroup.add(trLine);
          }

          scene.add(tpGroup);
        }
      }
    }
  }, [
    project,
    pendingObject,
    showGrid,
    selectedLayer,
    showToolpathsGlobal,
    toolpathPreviewMap,
  ]);

  // 2b. Dedicated Lightweight Overlay for Measure Picks, Snap Preview, & Center-of-Mass Pin
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;

    const prevOverlay: THREE.Object3D[] = [];
    scene.traverse((child) => {
      if (child.userData.evalVisual) {
        prevOverlay.push(child);
      }
    });
    prevOverlay.forEach((obj) => {
      scene.remove(obj);
      obj.traverse((node) => {
        if (node instanceof THREE.Mesh || node instanceof THREE.Line || node instanceof THREE.LineSegments) {
          node.geometry?.dispose();
          if (Array.isArray(node.material)) {
            node.material.forEach((m) => m.dispose());
          } else {
            node.material?.dispose();
          }
        }
      });
    });

    const overlayGroup = new THREE.Group();
    overlayGroup.userData = { evalVisual: true };

    const drawTargetMarker = (target: MeasureTarget, colorHex: number, scale = 1) => {
      if (target.kind === 'point') {
        const m = new THREE.Mesh(
          new THREE.SphereGeometry(0.65 * scale, 16, 16),
          new THREE.MeshBasicMaterial({ color: colorHex, depthTest: false })
        );
        m.position.set(...target.point);
        m.renderOrder = 10;
        overlayGroup.add(m);
      } else if (target.kind === 'line' && target.end) {
        const geo = new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(...target.point),
          new THREE.Vector3(...target.end),
        ]);
        const line = new THREE.Line(
          geo,
          new THREE.LineBasicMaterial({ color: colorHex, depthTest: false })
        );
        line.renderOrder = 10;
        overlayGroup.add(line);
        [target.point, target.end].forEach((pt) => {
          const endDot = new THREE.Mesh(
            new THREE.SphereGeometry(0.45 * scale, 12, 12),
            new THREE.MeshBasicMaterial({ color: colorHex, depthTest: false })
          );
          endDot.position.set(...pt);
          endDot.renderOrder = 10;
          overlayGroup.add(endDot);
        });
      } else if (target.kind === 'surface') {
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(0.9 * scale, 1.45 * scale, 24),
          new THREE.MeshBasicMaterial({
            color: colorHex,
            side: THREE.DoubleSide,
            depthTest: false,
          })
        );
        ring.position.set(...target.point);
        if (target.normal) {
          const n = new THREE.Vector3(...target.normal).normalize();
          const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), n);
          ring.quaternion.copy(q);
          const arrow = new THREE.ArrowHelper(n, new THREE.Vector3(...target.point), 5, colorHex, 1.4, 0.7);
          overlayGroup.add(arrow);
        }
        ring.renderOrder = 10;
        overlayGroup.add(ring);
      }
    };

    if (activeEvaluateTool === 'measure') {
      if (hoverSnapTarget) {
        drawTargetMarker(hoverSnapTarget, 0x06b6d4, 0.9);
      }

      if (measurePicks[0]) {
        drawTargetMarker(measurePicks[0], 0x10b981, 1.1);
      }
      if (measurePicks[1]) {
        drawTargetMarker(measurePicks[1], 0xf59e0b, 1.1);
      }

      if (measurePicks[0] && measurePicks[1]) {
        const mRes = computeMeasurement(measurePicks[0], measurePicks[1]);
        const p1 = new THREE.Vector3(...mRes.closestPoint1);
        const p2 = new THREE.Vector3(...mRes.closestPoint2);

        // Direct 3D measurement line
        const dimGeo = new THREE.BufferGeometry().setFromPoints([p1, p2]);
        const dimLine = new THREE.Line(
          dimGeo,
          new THREE.LineBasicMaterial({ color: 0x0f172a, depthTest: false })
        );
        dimLine.renderOrder = 11;
        overlayGroup.add(dimLine);

        // Dashed orthogonal delta components (dX, dY, dZ)
        const pxCorner = new THREE.Vector3(p2.x, p1.y, p1.z);
        const pxyCorner = new THREE.Vector3(p2.x, p2.y, p1.z);
        const deltaGeo = new THREE.BufferGeometry().setFromPoints([
          p1,
          pxCorner,
          pxCorner,
          pxyCorner,
          pxyCorner,
          p2,
        ]);
        const deltaMat = new THREE.LineDashedMaterial({
          color: 0x2563eb,
          dashSize: 1.0,
          gapSize: 0.7,
          depthTest: false,
        });
        const deltaLines = new THREE.LineSegments(deltaGeo, deltaMat);
        deltaLines.computeLineDistances();
        deltaLines.renderOrder = 9;
        overlayGroup.add(deltaLines);
      }
    }

    if (centerOfMassMarker) {
      const comGroup = new THREE.Group();
      comGroup.position.set(...centerOfMassMarker);
      const comSphere = new THREE.Mesh(
        new THREE.SphereGeometry(1.1, 16, 16),
        new THREE.MeshBasicMaterial({ color: 0x059669, depthTest: false })
      );
      const comRing = new THREE.Mesh(
        new THREE.RingGeometry(1.5, 2.0, 24),
        new THREE.MeshBasicMaterial({ color: 0x111827, side: THREE.DoubleSide, depthTest: false })
      );
      comGroup.add(comSphere, comRing);
      comGroup.add(new THREE.AxesHelper(6));
      comGroup.renderOrder = 12;
      overlayGroup.add(comGroup);
    }

    scene.add(overlayGroup);
  }, [activeEvaluateTool, hoverSnapTarget, measurePicks, centerOfMassMarker]);

  /**
   * Raycasts ALL interactive 3D objects: geometries, toolpaths, substrates, and global origin.
   */
  const raycastAllObjects = useCallback((clientX: number, clientY: number) => {
    const container = containerRef.current;
    const camera = cameraRef.current;
    const scene = sceneRef.current;
    if (!container || !camera || !scene) {
      return { hitId: null, entityKind: null as string | null, hitGroup: null, hitPoint: null, raycaster: null };
    }

    const rect = container.getBoundingClientRect();
    const mouse = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );

    const raycaster = new THREE.Raycaster();
    raycaster.params.Line.threshold = 1.5;
    raycaster.setFromCamera(mouse, camera);

    const interactiveObjects: THREE.Object3D[] = [];
    scene.traverse((child) => {
      const kind = child.userData?.entityKind;
      if (
        ((child instanceof THREE.Mesh &&
          (kind === 'geometry' || kind === 'substrate' || kind === 'global-origin')) ||
          (child instanceof THREE.LineSegments && kind === 'toolpath')) &&
        !child.userData.isPendingPreview
      ) {
        interactiveObjects.push(child);
      }
    });

    const intersects = raycaster.intersectObjects(interactiveObjects, false);
    if (intersects.length === 0) {
      return { hitId: null, entityKind: null, hitGroup: null, hitPoint: null, raycaster };
    }

    // Prefer geometries / global-origin over substrate when distances are nearly equal
    const hit = intersects[0];
    const hitMesh = hit.object;
    const hitId = hitMesh.userData.objectId as string;
    const entityKind = (hitMesh.userData.entityKind as string) ?? null;
    const hitGroup = hitMesh.parent instanceof THREE.Group ? hitMesh.parent : null;
    return { hitId, entityKind, hitGroup, hitPoint: hit.point, raycaster };
  }, []);

  /**
   * Smart CAD snapping for Evaluate -> Measure (Point / Line / Surface)
   */
  const pickMeasureTargetAt = useCallback(
    (clientX: number, clientY: number, snapMode: MeasureSnapMode): MeasureTarget | null => {
      const container = containerRef.current;
      const camera = cameraRef.current;
      const scene = sceneRef.current;
      if (!container || !camera || !scene) return null;

      const rect = container.getBoundingClientRect();
      const mouse = new THREE.Vector2(
        ((clientX - rect.left) / rect.width) * 2 - 1,
        -((clientY - rect.top) / rect.height) * 2 + 1
      );
      const cursorPx = new THREE.Vector2(clientX - rect.left, clientY - rect.top);

      const raycaster = new THREE.Raycaster();
      raycaster.params.Line.threshold = 2.0;
      raycaster.setFromCamera(mouse, camera);

      const targets: THREE.Object3D[] = [];
      scene.traverse((child) => {
        const kind = child.userData?.entityKind;
        if (
          ((child instanceof THREE.Mesh &&
            (kind === 'geometry' || kind === 'substrate' || kind === 'global-origin')) ||
            (child instanceof THREE.LineSegments && kind === 'toolpath')) &&
          !child.userData.isPendingPreview
        ) {
          targets.push(child);
        }
      });

      const intersects = raycaster.intersectObjects(targets, false);
      if (intersects.length === 0) return null;

      const hit = intersects[0];
      const hitObj = hit.object;
      const objId = hitObj.userData.objectId as string | undefined;
      const kind = hitObj.userData.entityKind as string | undefined;
      const projObj = project.objects.find((o) => o.id === objId);
      const objLabel = objId === 'global-origin' ? 'Global Origin (G54)' : projObj?.name ?? 'Entity';

      if (kind === 'global-origin') {
        const g = project.globalOrigin ?? { x: 0, y: 0, z: 0 };
        return {
          kind: 'point',
          label: 'Global Origin (G54)',
          objectId: 'global-origin',
          point: [g.x, g.y, g.z],
        };
      }

      const toScreenPx = (worldPt: THREE.Vector3) => {
        const ndc = worldPt.clone().project(camera);
        return new THREE.Vector2(
          ((ndc.x + 1) / 2) * rect.width,
          ((-ndc.y + 1) / 2) * rect.height
        );
      };

      if (hitObj instanceof THREE.LineSegments) {
        const posAttr = hitObj.geometry.getAttribute('position');
        let bestDist = Infinity;
        let bestA = hit.point.clone();
        let bestB = hit.point.clone();
        for (let i = 0; i + 1 < posAttr.count; i += 2) {
          const a = new THREE.Vector3().fromBufferAttribute(posAttr, i).applyMatrix4(hitObj.matrixWorld);
          const b = new THREE.Vector3().fromBufferAttribute(posAttr, i + 1).applyMatrix4(hitObj.matrixWorld);
          const mid = a.clone().add(b).multiplyScalar(0.5);
          const d = mid.distanceTo(hit.point);
          if (d < bestDist) {
            bestDist = d;
            bestA = a;
            bestB = b;
          }
        }
        if (snapMode === 'point') {
          const p =
            bestA.distanceTo(hit.point) <= bestB.distanceTo(hit.point) ? bestA : bestB;
          return {
            kind: 'point',
            label: `${objLabel} Track Endpoint`,
            objectId: objId,
            point: [p.x, p.y, p.z],
          };
        }
        return {
          kind: 'line',
          label: `${objLabel} Toolpath Segment`,
          objectId: objId,
          point: [bestA.x, bestA.y, bestA.z],
          end: [bestB.x, bestB.y, bestB.z],
          lengthMm: bestA.distanceTo(bestB),
        };
      }

      if (hitObj instanceof THREE.Mesh) {
        hitObj.updateMatrixWorld();
        hitObj.geometry.computeBoundingBox();
        const bb = hitObj.geometry.boundingBox;

        const worldNormal = hit.face
          ? hit.face.normal
              .clone()
              .transformDirection(hitObj.matrixWorld)
              .normalize()
          : new THREE.Vector3(0, 0, 1);

        if (bb) {
          const corners = [
            new THREE.Vector3(bb.min.x, bb.min.y, bb.min.z),
            new THREE.Vector3(bb.max.x, bb.min.y, bb.min.z),
            new THREE.Vector3(bb.min.x, bb.max.y, bb.min.z),
            new THREE.Vector3(bb.max.x, bb.max.y, bb.min.z),
            new THREE.Vector3(bb.min.x, bb.min.y, bb.max.z),
            new THREE.Vector3(bb.max.x, bb.min.y, bb.max.z),
            new THREE.Vector3(bb.min.x, bb.max.y, bb.max.z),
            new THREE.Vector3(bb.max.x, bb.max.y, bb.max.z),
          ].map((c) => c.applyMatrix4(hitObj.matrixWorld));

          const edgePairs: [number, number][] = [
            [0, 1], [2, 3], [0, 2], [1, 3],
            [4, 5], [6, 7], [4, 6], [5, 7],
            [0, 4], [1, 5], [2, 6], [3, 7],
          ];

          // Find nearest screen vertex
          let bestCorner = corners[0];
          let bestCornerPxDist = Infinity;
          for (const c of corners) {
            const sp = toScreenPx(c);
            const d = sp.distanceTo(cursorPx);
            if (d < bestCornerPxDist) {
              bestCornerPxDist = d;
              bestCorner = c;
            }
          }

          // Find nearest screen edge
          let bestEdge: [THREE.Vector3, THREE.Vector3] = [corners[0], corners[1]];
          let bestEdgePxDist = Infinity;
          const line2d = new THREE.Line3();
          const pt3 = new THREE.Vector3(cursorPx.x, cursorPx.y, 0);
          const closest2d = new THREE.Vector3();
          for (const [ia, ib] of edgePairs) {
            const sa = toScreenPx(corners[ia]);
            const sb = toScreenPx(corners[ib]);
            line2d.set(new THREE.Vector3(sa.x, sa.y, 0), new THREE.Vector3(sb.x, sb.y, 0));
            line2d.closestPointToPoint(pt3, true, closest2d);
            const d = closest2d.distanceTo(pt3);
            if (d < bestEdgePxDist) {
              bestEdgePxDist = d;
              bestEdge = [corners[ia], corners[ib]];
            }
          }

          if (snapMode === 'point' || (snapMode === 'auto' && bestCornerPxDist <= 14)) {
            return {
              kind: 'point',
              label: `${objLabel} Vertex`,
              objectId: objId,
              point: [bestCorner.x, bestCorner.y, bestCorner.z],
            };
          }

          if (snapMode === 'line' || (snapMode === 'auto' && bestEdgePxDist <= 11)) {
            return {
              kind: 'line',
              label: `${objLabel} Edge`,
              objectId: objId,
              point: [bestEdge[0].x, bestEdge[0].y, bestEdge[0].z],
              end: [bestEdge[1].x, bestEdge[1].y, bestEdge[1].z],
              lengthMm: bestEdge[0].distanceTo(bestEdge[1]),
            };
          }

          // Surface snap
          const size = bb.getSize(new THREE.Vector3());
          const absN = [Math.abs(worldNormal.x), Math.abs(worldNormal.y), Math.abs(worldNormal.z)];
          let areaMm2 = size.x * size.y;
          if (absN[0] > absN[1] && absN[0] > absN[2]) areaMm2 = size.y * size.z;
          else if (absN[1] > absN[0] && absN[1] > absN[2]) areaMm2 = size.x * size.z;

          return {
            kind: 'surface',
            label: `${objLabel} Face`,
            objectId: objId,
            point: [hit.point.x, hit.point.y, hit.point.z],
            normal: [worldNormal.x, worldNormal.y, worldNormal.z],
            areaMm2,
          };
        }
      }

      return {
        kind: 'point',
        label: objLabel,
        objectId: objId,
        point: [hit.point.x, hit.point.y, hit.point.z],
      };
    },
    [project]
  );

  const handlePointerDownCapture = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.target !== rendererRef.current?.domElement) return;

      if (contextMenu.visible) {
        setContextMenu({ visible: false, x: 0, y: 0, targetObjectId: null });
      }

      if (e.button === 2) {
        rightClickStartRef.current = { x: e.clientX, y: e.clientY };
        return;
      }

      if (e.button !== 0) return;

      // Measure tool: record pointerdown; pick on short release so Orbiting still works freely!
      if (activeEvaluateTool === 'measure') {
        measureClickStartRef.current = { x: e.clientX, y: e.clientY };
        return;
      }

      // Rectangle Group Select (Box Select mode or Shift + Drag)
      if (isBoxSelectMode || (e.shiftKey && !isMoveMode)) {
        const container = containerRef.current;
        if (container) {
          if (controlsRef.current) {
            controlsRef.current.enabled = false;
          }
          const rect = container.getBoundingClientRect();
          boxSelectStartRef.current = {
            startX: e.clientX,
            startY: e.clientY,
            additive: e.ctrlKey || e.metaKey || e.shiftKey,
          };
          setMarqueeRect({
            left: e.clientX - rect.left,
            top: e.clientY - rect.top,
            width: 0,
            height: 0,
            isCrossing: false,
          });
          return;
        }
      }

      const { hitId, entityKind, hitGroup, raycaster } = raycastAllObjects(e.clientX, e.clientY);

      if (
        isMoveMode &&
        hitId &&
        (entityKind === 'geometry' || entityKind === 'toolpath') &&
        hitGroup &&
        raycaster
      ) {
        onSelectObject(hitId);
        if (controlsRef.current) {
          controlsRef.current.enabled = false;
        }

        const geomObj = project.objects.find((o) => o.id === hitId);
        if (!geomObj) return;

        const parentSub = resolveSubstrateForObject(project, geomObj);
        const subDims = extractSubstrateDimensions(parentSub);
        const localPos = getCurrentObjectLocalPosition(project, geomObj);

        const worldZ =
          (subDims.globalZ ?? 0) +
          subDims.thickness +
          (subDims.originZ ?? 0) +
          localPos.posZ;

        const dragPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -worldZ);
        const startHit = new THREE.Vector3();
        raycaster.ray.intersectPlane(dragPlane, startHit);

        // Build a transparent ghost copy while keeping the original object in place
        const ghostGroup = new THREE.Group();
        ghostGroup.userData = { dynamic: true, isDragGhost: true, isPendingPreview: true };

        hitGroup.traverse((child) => {
          if (child instanceof THREE.Mesh) {
            const gGeo = child.geometry.clone();
            const gMat = new THREE.MeshStandardMaterial({
              color: 0xf59e0b,
              roughness: 0.4,
              metalness: 0.1,
              transparent: true,
              opacity: 0.38,
              depthWrite: false,
            });
            const gMesh = new THREE.Mesh(gGeo, gMat);
            gMesh.position.copy(child.position);
            gMesh.rotation.copy(child.rotation);
            gMesh.scale.copy(child.scale);
            gMesh.userData = { isPendingPreview: true };
            ghostGroup.add(gMesh);

            const edgeGeo = new THREE.EdgesGeometry(gGeo);
            const edgeMat = new THREE.LineBasicMaterial({
              color: 0xd97706,
              transparent: true,
              opacity: 0.85,
            });
            const edgeLine = new THREE.LineSegments(edgeGeo, edgeMat);
            edgeLine.position.copy(child.position);
            edgeLine.rotation.copy(child.rotation);
            edgeLine.scale.copy(child.scale);
            edgeLine.userData = { isPendingPreview: true };
            ghostGroup.add(edgeLine);
          } else if (child instanceof THREE.LineSegments && child.userData.entityKind === 'toolpath') {
            const lGeo = child.geometry.clone();
            const lMat = new THREE.LineBasicMaterial({
              color: 0xf59e0b,
              transparent: true,
              opacity: 0.6,
              depthWrite: false,
            });
            const lSeg = new THREE.LineSegments(lGeo, lMat);
            lSeg.position.copy(child.position);
            lSeg.userData = { isPendingPreview: true };
            ghostGroup.add(lSeg);
          }
        });

        sceneRef.current?.add(ghostGroup);

        dragStateRef.current = {
          objectId: hitId,
          objectName: geomObj.name,
          group: hitGroup,
          ghostGroup,
          plane: dragPlane,
          startHit,
          origPosX: localPos.posX,
          origPosY: localPos.posY,
          lastDx: 0,
          lastDy: 0,
        };

        setDragReadout({
          name: geomObj.name,
          x: localPos.posX,
          y: localPos.posY,
          dx: 0,
          dy: 0,
        });
        return;
      }

      // Standard click: DO NOT mutate selection on pointerdown! Wait for pointerup (< 5px) so
      // orbiting/panning around the viewport never clears selection or escapes PropertyManager.
      leftClickStartRef.current = {
        x: e.clientX,
        y: e.clientY,
        hitId,
        additive: e.ctrlKey || e.metaKey || e.shiftKey,
      };
    },
    [
      activeEvaluateTool,
      contextMenu.visible,
      isBoxSelectMode,
      isMoveMode,
      onSelectObject,
      project,
      raycastAllObjects,
    ]
  );

  useEffect(() => {
    const handleWindowPointerMove = (e: PointerEvent) => {
      // 1. Marquee Rectangle Box Select Drag
      const box = boxSelectStartRef.current;
      const container = containerRef.current;
      if (box && container) {
        const rect = container.getBoundingClientRect();
        const x1 = Math.min(box.startX, e.clientX) - rect.left;
        const y1 = Math.min(box.startY, e.clientY) - rect.top;
        const w = Math.abs(e.clientX - box.startX);
        const h = Math.abs(e.clientY - box.startY);
        setMarqueeRect({
          left: x1,
          top: y1,
          width: w,
          height: h,
          isCrossing: e.clientX < box.startX,
        });
        return;
      }

      // 2. Measure Hover Snap Feedback
      if (activeEvaluateTool === 'measure' && !dragStateRef.current) {
        if (container && e.target === rendererRef.current?.domElement) {
          const snapped = pickMeasureTargetAt(e.clientX, e.clientY, measureSnapMode);
          setHoverSnapTarget(snapped);
          const rect = container.getBoundingClientRect();
          setHoverScreenPos(
            snapped ? { x: e.clientX - rect.left, y: e.clientY - rect.top } : null
          );
        } else if (hoverSnapTarget) {
          setHoverSnapTarget(null);
          setHoverScreenPos(null);
        }
      }

      // 3. Part Move Drag
      const drag = dragStateRef.current;
      const camera = cameraRef.current;
      if (!drag || !container || !camera) return;

      const rect = container.getBoundingClientRect();
      const mouse = new THREE.Vector2(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        -((e.clientY - rect.top) / rect.height) * 2 + 1
      );

      const raycaster = new THREE.Raycaster();
      raycaster.setFromCamera(mouse, camera);

      const currentHit = new THREE.Vector3();
      if (raycaster.ray.intersectPlane(drag.plane, currentHit)) {
        const snap = e.shiftKey ? 0.1 : 0.5;
        const rawDx = currentHit.x - drag.startHit.x;
        const rawDy = currentHit.y - drag.startHit.y;

        const dx = Math.round(rawDx / snap) * snap;
        const dy = Math.round(rawDy / snap) * snap;

        drag.lastDx = dx;
        drag.lastDy = dy;

        // Move only the transparent ghost preview; original object stays in place until release
        drag.ghostGroup.position.set(dx, dy, 0);

        setDragReadout({
          name: drag.objectName,
          x: Math.round((drag.origPosX + dx) * 100) / 100,
          y: Math.round((drag.origPosY + dy) * 100) / 100,
          dx: Math.round(dx * 100) / 100,
          dy: Math.round(dy * 100) / 100,
        });
      }
    };

    const handleWindowPointerUp = (e: PointerEvent) => {
      // 1. Finish Marquee Rectangle Group Select
      const box = boxSelectStartRef.current;
      if (box) {
        boxSelectStartRef.current = null;
        if (controlsRef.current) {
          controlsRef.current.enabled = true;
        }
        const container = containerRef.current;
        const camera = cameraRef.current;
        const scene = sceneRef.current;
        const dragW = Math.abs(e.clientX - box.startX);
        const dragH = Math.abs(e.clientY - box.startY);
        setMarqueeRect(null);

        if (container && camera && scene && (dragW > 5 || dragH > 5)) {
          const rect = container.getBoundingClientRect();
          const minRx = Math.min(box.startX, e.clientX) - rect.left;
          const maxRx = Math.max(box.startX, e.clientX) - rect.left;
          const minRy = Math.min(box.startY, e.clientY) - rect.top;
          const maxRy = Math.max(box.startY, e.clientY) - rect.top;
          const isCrossing = e.clientX < box.startX;

          const geomMatches = new Set<string>();
          const otherMatches = new Set<string>();

          const box3 = new THREE.Box3();
          const objBBoxMap = new Map<string, { kind: string; box: THREE.Box3 }>();

          scene.traverse((child) => {
            const kind = child.userData?.entityKind;
            const oid = child.userData?.objectId as string | undefined;
            if (!oid || !kind || child.userData?.isPendingPreview) return;
            if (
              (child instanceof THREE.Mesh &&
                (kind === 'geometry' || kind === 'substrate' || kind === 'global-origin')) ||
              (child instanceof THREE.LineSegments && kind === 'toolpath')
            ) {
              child.updateMatrixWorld();
              child.geometry.computeBoundingBox();
              if (!child.geometry.boundingBox) return;
              box3.copy(child.geometry.boundingBox).applyMatrix4(child.matrixWorld);
              const existing = objBBoxMap.get(oid);
              if (existing) {
                existing.box.union(box3);
              } else {
                objBBoxMap.set(oid, { kind, box: box3.clone() });
              }
            }
          });

          objBBoxMap.forEach(({ kind, box: worldBox }, oid) => {
            const pts = [
              new THREE.Vector3(worldBox.min.x, worldBox.min.y, worldBox.min.z),
              new THREE.Vector3(worldBox.max.x, worldBox.min.y, worldBox.min.z),
              new THREE.Vector3(worldBox.min.x, worldBox.max.y, worldBox.min.z),
              new THREE.Vector3(worldBox.max.x, worldBox.max.y, worldBox.min.z),
              new THREE.Vector3(worldBox.min.x, worldBox.min.y, worldBox.max.z),
              new THREE.Vector3(worldBox.max.x, worldBox.min.y, worldBox.max.z),
              new THREE.Vector3(worldBox.min.x, worldBox.max.y, worldBox.max.z),
              new THREE.Vector3(worldBox.max.x, worldBox.max.y, worldBox.max.z),
            ];
            let sMinX = Infinity, sMaxX = -Infinity, sMinY = Infinity, sMaxY = -Infinity;
            for (const p of pts) {
              const ndc = p.project(camera);
              const sx = ((ndc.x + 1) / 2) * rect.width;
              const sy = ((-ndc.y + 1) / 2) * rect.height;
              sMinX = Math.min(sMinX, sx);
              sMaxX = Math.max(sMaxX, sx);
              sMinY = Math.min(sMinY, sy);
              sMaxY = Math.max(sMaxY, sy);
            }

            const enclosed = sMinX >= minRx && sMaxX <= maxRx && sMinY >= minRy && sMaxY <= maxRy;
            const intersects = !(sMaxX < minRx || sMinX > maxRx || sMaxY < minRy || sMinY > maxRy);

            if (isCrossing ? intersects : enclosed) {
              if (kind === 'geometry' || kind === 'toolpath') {
                geomMatches.add(oid);
              } else {
                otherMatches.add(oid);
              }
            }
          });

          const finalIds = geomMatches.size > 0 ? Array.from(geomMatches) : Array.from(otherMatches);
          onGroupSelectRef.current(finalIds, box.additive);
        } else {
          // Short click during Box Select Mode -> regular raycast selection
          const { hitId } = raycastAllObjects(e.clientX, e.clientY);
          if (hitId) {
            onSelectRef.current(hitId, e.ctrlKey || e.metaKey || e.shiftKey);
          }
        }
        return;
      }

      // 2. Finish Measure Click
      const mClick = measureClickStartRef.current;
      if (mClick) {
        measureClickStartRef.current = null;
        const dist = Math.hypot(e.clientX - mClick.x, e.clientY - mClick.y);
        if (dist < 5 && e.target === rendererRef.current?.domElement) {
          const picked = pickMeasureTargetAt(e.clientX, e.clientY, measureSnapMode);
          if (picked) {
            onPickMeasureRef.current(picked);
          }
        }
        return;
      }

      // 3. Finish Short Left-Click Selection (never triggered by orbit/pan drags >= 5px!)
      const lClick = leftClickStartRef.current;
      if (lClick) {
        leftClickStartRef.current = null;
        const dist = Math.hypot(e.clientX - lClick.x, e.clientY - lClick.y);
        if (dist < 5) {
          if (lClick.hitId) {
            onSelectRef.current(lClick.hitId, lClick.additive);
          } else if (!lClick.additive) {
            onSelectRef.current(null);
          }
        }
      }

      // 4. Finish Part Move Drag
      const drag = dragStateRef.current;
      if (!drag) return;

      dragStateRef.current = null;
      setDragReadout(null);

      if (controlsRef.current) {
        controlsRef.current.enabled = true;
      }

      sceneRef.current?.remove(drag.ghostGroup);
      drag.ghostGroup.traverse((node) => {
        if (node instanceof THREE.Mesh || node instanceof THREE.LineSegments) {
          node.geometry?.dispose();
          if (Array.isArray(node.material)) {
            node.material.forEach((m) => m.dispose());
          } else {
            node.material?.dispose();
          }
        }
      });

      if (Math.abs(drag.lastDx) > 1e-4 || Math.abs(drag.lastDy) > 1e-4) {
        const newPosX = Math.round((drag.origPosX + drag.lastDx) * 100) / 100;
        const newPosY = Math.round((drag.origPosY + drag.lastDy) * 100) / 100;
        onMoveCommitRef.current(drag.objectId, newPosX, newPosY);
      }
    };

    const handleWindowKeyUp = (e: KeyboardEvent) => {
      heldKeysRef.current.delete(e.key.toLowerCase());
    };
    const handleWindowBlur = () => {
      heldKeysRef.current.clear();
    };

    window.addEventListener('pointermove', handleWindowPointerMove);
    window.addEventListener('pointerup', handleWindowPointerUp);
    window.addEventListener('keyup', handleWindowKeyUp);
    window.addEventListener('blur', handleWindowBlur);
    return () => {
      window.removeEventListener('pointermove', handleWindowPointerMove);
      window.removeEventListener('pointerup', handleWindowPointerUp);
      window.removeEventListener('keyup', handleWindowKeyUp);
      window.removeEventListener('blur', handleWindowBlur);
    };
  }, [activeEvaluateTool, measureSnapMode, pickMeasureTargetAt, raycastAllObjects, hoverSnapTarget]);

  const handleContextMenu = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (e.target !== rendererRef.current?.domElement) return;
      e.preventDefault();
      if (rightClickStartRef.current) {
        const dist = Math.hypot(
          e.clientX - rightClickStartRef.current.x,
          e.clientY - rightClickStartRef.current.y
        );
        if (dist > 5) return;
      }

      const { hitId } = raycastAllObjects(e.clientX, e.clientY);
      if (hitId) {
        const alreadyInGroup = (project.selectedObjectIds ?? []).includes(hitId);
        if (!alreadyInGroup) {
          onSelectObject(hitId);
        }
      }
      setContextMenu({
        visible: true,
        x: Math.min(e.clientX, window.innerWidth - 230),
        y: Math.min(e.clientY, window.innerHeight - 320),
        targetObjectId: hitId ?? '__canvas__',
      });
    },
    [onSelectObject, project.selectedObjectIds, raycastAllObjects]
  );

  const handleViewportKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')
      ) {
        return;
      }

      const lowerKey = e.key.toLowerCase();
      heldKeysRef.current.add(lowerKey);

      const camera = cameraRef.current;
      const controls = controlsRef.current;
      if (!camera || !controls) return;

      // Orbit / Rotate around screen center (controls.target) when holding R + Arrow Keys
      if (
        heldKeysRef.current.has('r') &&
        (e.key === 'ArrowLeft' ||
          e.key === 'ArrowRight' ||
          e.key === 'ArrowUp' ||
          e.key === 'ArrowDown')
      ) {
        e.preventDefault();
        const deg = e.ctrlKey ? 2 : e.shiftKey ? 20 : 8;
        const rad = (deg * Math.PI) / 180;
        const quat = new THREE.Quaternion().setFromUnitVectors(
          camera.up,
          new THREE.Vector3(0, 1, 0)
        );
        const quatInv = quat.clone().invert();
        const offset = camera.position.clone().sub(controls.target).applyQuaternion(quat);
        const spherical = new THREE.Spherical().setFromVector3(offset);

        if (e.key === 'ArrowLeft') spherical.theta += rad;
        if (e.key === 'ArrowRight') spherical.theta -= rad;
        if (e.key === 'ArrowUp') spherical.phi = Math.max(0.05, spherical.phi - rad);
        if (e.key === 'ArrowDown') spherical.phi = Math.min(Math.PI - 0.05, spherical.phi + rad);

        offset.setFromSpherical(spherical).applyQuaternion(quatInv);
        camera.position.copy(controls.target).add(offset);
        camera.lookAt(controls.target);
        controls.update();
        return;
      }

      const panStep = e.ctrlKey ? 1 : e.shiftKey ? 20 : 5;
      const forward = new THREE.Vector3();
      camera.getWorldDirection(forward);
      const right = new THREE.Vector3().crossVectors(forward, camera.up).normalize();
      const camUp = new THREE.Vector3().crossVectors(right, forward).normalize();

      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        e.preventDefault();
        const delta = right.multiplyScalar(-panStep);
        camera.position.add(delta);
        controls.target.add(delta);
        controls.update();
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        e.preventDefault();
        const delta = right.multiplyScalar(panStep);
        camera.position.add(delta);
        controls.target.add(delta);
        controls.update();
      } else if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
        e.preventDefault();
        const delta = camUp.multiplyScalar(panStep);
        camera.position.add(delta);
        controls.target.add(delta);
        controls.update();
      } else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
        e.preventDefault();
        const delta = camUp.multiplyScalar(-panStep);
        camera.position.add(delta);
        controls.target.add(delta);
        controls.update();
      } else if (e.key === '+' || e.key === '=' || e.key === 'PageUp') {
        e.preventDefault();
        const factor = e.ctrlKey ? 0.94 : 0.85;
        const offset = camera.position.clone().sub(controls.target).multiplyScalar(factor);
        if (offset.length() >= controls.minDistance) {
          camera.position.copy(controls.target).add(offset);
          controls.update();
        }
      } else if (e.key === '-' || e.key === '_' || e.key === 'PageDown') {
        e.preventDefault();
        const factor = e.ctrlKey ? 1.06 : 1.18;
        const offset = camera.position.clone().sub(controls.target).multiplyScalar(factor);
        if (offset.length() <= controls.maxDistance) {
          camera.position.copy(controls.target).add(offset);
          controls.update();
        }
      } else if (e.key === 'i' || e.key === 'I' || e.key === 'Home') {
        e.preventDefault();
        handleResetCamera();
      } else if (e.key === 't' || e.key === 'T') {
        e.preventDefault();
        handleTopView();
      } else if (e.key === 'Escape') {
        if (contextMenu.visible) {
          setContextMenu({ visible: false, x: 0, y: 0, targetObjectId: null });
        }
      }
    },
    [contextMenu.visible, handleResetCamera, handleTopView]
  );

  return (
    <div
      ref={containerRef}
      tabIndex={0}
      data-viewport="true"
      onPointerDownCapture={handlePointerDownCapture}
      onKeyDown={handleViewportKeyDown}
      onContextMenu={handleContextMenu}
      className={`relative w-full h-full bg-[#EEF2F6] overflow-hidden select-none focus:outline-none ${
        activeEvaluateTool === 'measure' || isBoxSelectMode
          ? 'cursor-crosshair'
          : isMoveMode
          ? 'cursor-move'
          : 'cursor-default'
      }`}
    >
      {/* Floating HUD Controls (offset cleanly by sidebar insets without resizing WebGL canvas) */}
      <div
        style={{ left: `${hudInsets.left + 12}px`, top: '10px' }}
        className="absolute flex items-center space-x-1 bg-white/90 backdrop-blur-md px-2 py-1 rounded border border-gray-300 shadow-sm text-xs text-gray-800 z-10"
      >
        <button
          onClick={handleResetCamera}
          className="flex items-center space-x-1 px-2 py-0.5 hover:bg-gray-100 rounded transition-colors text-xs"
          title="Isometric View"
        >
          <RotateCcw className="w-3.5 h-3.5 text-blue-600" />
          <span>Isometric</span>
        </button>

        <button
          onClick={handleTopView}
          className="flex items-center space-x-1 px-2 py-0.5 hover:bg-gray-100 rounded transition-colors text-xs"
          title="Top Plan (XY) View"
        >
          <Compass className="w-3.5 h-3.5 text-emerald-600" />
          <span>Top</span>
        </button>

        <div className="w-[1px] h-3.5 bg-gray-300" />

        <button
          onClick={onToggleGrid}
          className={`flex items-center space-x-1 px-2 py-0.5 rounded transition-colors text-xs ${
            showGrid ? 'bg-blue-50 text-blue-700 font-medium border border-blue-200' : 'hover:bg-gray-100 text-gray-600'
          }`}
          title="Toggle Grid"
        >
          <Grid className="w-3.5 h-3.5" />
          <span>Grid</span>
        </button>

        <button
          onClick={onToggleBoxSelectMode}
          className={`flex items-center space-x-1 px-2 py-0.5 rounded transition-colors text-xs ${
            isBoxSelectMode
              ? 'bg-blue-100 text-blue-900 font-semibold border border-blue-400'
              : 'hover:bg-gray-100 text-gray-700'
          }`}
          title="Rectangle Group Select (or hold Shift + Drag)"
        >
          <SquareDashedMousePointer className="w-3.5 h-3.5 text-blue-600" />
          <span>Box</span>
        </button>

        <button
          onClick={onToggleMoveMode}
          className={`flex items-center space-x-1 px-2 py-0.5 rounded transition-colors text-xs ${
            isMoveMode
              ? 'bg-amber-100 text-amber-900 font-semibold border border-amber-400'
              : 'hover:bg-gray-100 text-gray-700'
          }`}
          title="Toggle Move / Drag Mode"
        >
          <Move className="w-3.5 h-3.5" />
          <span>{isMoveMode ? 'Moving...' : 'Move'}</span>
        </button>

        {maxLayers > 1 && (
          <>
            <div className="w-[1px] h-3.5 bg-gray-300" />
            <div className="flex items-center space-x-1 px-1">
              <Layers className="w-3.5 h-3.5 text-blue-600" />
              <span className="text-gray-600">Layer:</span>
              <select
                value={selectedLayer}
                onChange={(e) =>
                  setSelectedLayer(e.target.value === 'all' ? 'all' : parseInt(e.target.value, 10))
                }
                className="bg-gray-100 text-gray-900 border border-gray-300 rounded px-1.5 py-0.5 text-xs focus:outline-none"
              >
                <option value="all">All</option>
                {Array.from({ length: maxLayers }, (_, i) => (
                  <option key={i} value={i}>
                    {i + 1}
                  </option>
                ))}
              </select>
            </div>
          </>
        )}
      </div>

      {/* Live Drag Readout or Mode Banner */}
      {dragReadout ? (
        <div
          style={{ left: `${hudInsets.left + 12}px`, top: '46px' }}
          className="absolute bg-[#FFFBEB]/95 backdrop-blur border border-amber-400 px-3 py-1 rounded text-amber-950 text-xs shadow-md flex items-center space-x-2 z-10 font-mono"
        >
          <Move className="w-3.5 h-3.5 text-amber-600" />
          <span className="font-sans font-semibold">{dragReadout.name}:</span>
          <span>
            X={dragReadout.x} mm, Y={dragReadout.y} mm
          </span>
          <span className="text-amber-700">
            (ΔX: {dragReadout.dx >= 0 ? '+' : ''}
            {dragReadout.dx}, ΔY: {dragReadout.dy >= 0 ? '+' : ''}
            {dragReadout.dy})
          </span>
        </div>
      ) : isBoxSelectMode ? (
        <div
          style={{ left: `${hudInsets.left + 12}px`, top: '46px' }}
          className="absolute bg-blue-50/95 backdrop-blur border border-blue-400 px-3 py-1 rounded text-blue-900 text-xs shadow-sm flex items-center space-x-2 z-10"
        >
          <SquareDashedMousePointer className="w-3.5 h-3.5 text-blue-600" />
          <span>
            Drag a rectangle to select a group (<b>L→R</b> enclosed Window · <b>R→L</b> Crossing). Hold <b>Ctrl/Shift</b> to add.
          </span>
        </div>
      ) : activeEvaluateTool === 'measure' ? (
        <div
          style={{ left: `${hudInsets.left + 12}px`, top: '46px' }}
          className="absolute bg-emerald-50/95 backdrop-blur border border-emerald-400 px-3 py-1 rounded text-emerald-900 text-xs shadow-sm flex items-center space-x-2 z-10"
        >
          <Ruler className="w-3.5 h-3.5 text-emerald-600" />
          <span>
            Measure Mode ({measureSnapMode.toUpperCase()} snap): Click vertices, edges, or faces to measure. Orbit/Zoom freely.
          </span>
        </div>
      ) : (
        isMoveMode && (
          <div
            style={{ left: `${hudInsets.left + 12}px`, top: '46px' }}
            className="absolute bg-[#FFFBEB]/95 backdrop-blur border border-amber-400 px-3 py-1 rounded text-amber-900 text-xs shadow-sm flex items-center space-x-2 z-10"
          >
            <Move className="w-3.5 h-3.5 text-amber-600" />
            <span>
              Drag any geometry to reposition (automatically enables Override Position; 0.5 mm snap, hold <b>Shift</b> for 0.1 mm).
            </span>
          </div>
        )
      )}

      {/* Marquee Rectangle Selection Box */}
      {marqueeRect && (
        <div
          style={{
            left: `${marqueeRect.left}px`,
            top: `${marqueeRect.top}px`,
            width: `${marqueeRect.width}px`,
            height: `${marqueeRect.height}px`,
          }}
          className={`absolute pointer-events-none z-30 border-2 ${
            marqueeRect.isCrossing
              ? 'border-emerald-600 border-dashed bg-emerald-400/15'
              : 'border-blue-600 border-solid bg-blue-500/15'
          }`}
        />
      )}

      {/* Measure Snap Hover Cursor Badge */}
      {activeEvaluateTool === 'measure' && hoverSnapTarget && hoverScreenPos && (
        <div
          style={{
            left: `${hoverScreenPos.x + 14}px`,
            top: `${hoverScreenPos.y + 14}px`,
          }}
          className="absolute pointer-events-none z-30 bg-gray-900/90 text-white px-2 py-1 rounded text-[10px] font-mono shadow-md whitespace-nowrap"
        >
          <span className="text-cyan-300 font-bold uppercase mr-1.5">[{hoverSnapTarget.kind}]</span>
          <span>
            {hoverSnapTarget.label} ({hoverSnapTarget.point[0].toFixed(1)},{' '}
            {hoverSnapTarget.point[1].toFixed(1)}, {hoverSnapTarget.point[2].toFixed(1)})
          </span>
        </div>
      )}

      {/* Right-Click Context Menu */}
      {contextMenu.visible && contextMenu.targetObjectId && (() => {
        const tid = contextMenu.targetObjectId;
        const closeMenu = () =>
          setContextMenu({ visible: false, x: 0, y: 0, targetObjectId: null });

        if (tid === '__canvas__') {
          return (
            <div
              style={{ top: contextMenu.y, left: contextMenu.x }}
              className="fixed z-50 w-52 bg-white border border-gray-300 rounded-md shadow-xl py-1 text-xs text-gray-800"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-3 py-1 font-semibold text-gray-500 text-[10px] uppercase tracking-wider border-b border-gray-200 bg-gray-50">
                Viewport Actions
              </div>
              <button
                onClick={() => {
                  handleResetCamera();
                  closeMenu();
                }}
                className="w-full text-left px-3 py-1.5 hover:bg-blue-50 flex items-center space-x-2"
              >
                <RotateCcw className="w-3.5 h-3.5 text-blue-600" />
                <span>Isometric View</span>
              </button>
              <button
                onClick={() => {
                  handleTopView();
                  closeMenu();
                }}
                className="w-full text-left px-3 py-1.5 hover:bg-emerald-50 flex items-center space-x-2"
              >
                <Compass className="w-3.5 h-3.5 text-emerald-600" />
                <span>Top Plan View</span>
              </button>
              <button
                onClick={() => {
                  onToggleBoxSelectMode();
                  closeMenu();
                }}
                className="w-full text-left px-3 py-1.5 hover:bg-blue-50 flex items-center space-x-2"
              >
                <SquareDashedMousePointer className="w-3.5 h-3.5 text-blue-600" />
                <span>{isBoxSelectMode ? 'Exit Box Select' : 'Box Group Select'}</span>
              </button>
              <button
                onClick={() => {
                  onToggleMoveMode();
                  closeMenu();
                }}
                className="w-full text-left px-3 py-1.5 hover:bg-amber-50 flex items-center space-x-2"
              >
                <Move className="w-3.5 h-3.5 text-amber-600" />
                <span>{isMoveMode ? 'Exit Move Mode' : 'Move Part Mode'}</span>
              </button>
              <button
                onClick={() => {
                  onOpenEvaluateTool('measure');
                  closeMenu();
                }}
                className="w-full text-left px-3 py-1.5 hover:bg-emerald-50 flex items-center space-x-2"
              >
                <Ruler className="w-3.5 h-3.5 text-emerald-600" />
                <span>Measure Distance / Angle</span>
              </button>
              <div className="border-t border-gray-200 my-1" />
              <button
                onClick={() => {
                  onToggleGrid();
                  closeMenu();
                }}
                className="w-full text-left px-3 py-1.5 hover:bg-gray-100 flex items-center space-x-2"
              >
                <Grid className="w-3.5 h-3.5 text-gray-600" />
                <span>{showGrid ? 'Hide Ground Grid' : 'Show Ground Grid'}</span>
              </button>
              <button
                onClick={() => {
                  onToggleToolpathsGlobal();
                  closeMenu();
                }}
                className="w-full text-left px-3 py-1.5 hover:bg-gray-100 flex items-center space-x-2"
              >
                <Eye className="w-3.5 h-3.5 text-blue-600" />
                <span>{showToolpathsGlobal ? 'Show Solid Bodies' : 'Show All Toolpaths'}</span>
              </button>
              <button
                onClick={() => {
                  onRecalculateAll();
                  closeMenu();
                }}
                className="w-full text-left px-3 py-1.5 hover:bg-blue-50 flex items-center space-x-2"
              >
                <RefreshCw className="w-3.5 h-3.5 text-blue-600" />
                <span>Rebuild All Toolpaths</span>
              </button>
            </div>
          );
        }

        const isGlobalOrig = tid === 'global-origin';
        const targetObj = project.objects.find((o) => o.id === tid);
        const isGeom = targetObj?.type.startsWith('geometry.');
        const isSub = targetObj?.type.startsWith('substrate.');

        return (
          <div
            style={{ top: contextMenu.y, left: contextMenu.x }}
            className="fixed z-50 w-56 bg-white border border-gray-300 rounded-md shadow-xl py-1 text-xs text-gray-800"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-3 py-1 font-semibold text-gray-500 text-[10px] uppercase tracking-wider border-b border-gray-200 bg-gray-50 truncate">
              {isGlobalOrig ? 'Global Machine Origin (G54)' : targetObj?.name ?? 'Part Options'}
            </div>

            <button
              onClick={() => {
                onSelectObject(tid);
                closeMenu();
              }}
              className="w-full text-left px-3 py-1.5 hover:bg-gray-100 flex items-center space-x-2 text-gray-800"
            >
              <Sliders className="w-3.5 h-3.5 text-gray-600" />
              <span>Edit Properties</span>
            </button>

            {isGlobalOrig && (
              <button
                onClick={() => {
                  onSelectObject('global-indices');
                  closeMenu();
                }}
                className="w-full text-left px-3 py-1.5 hover:bg-gray-100 flex items-center space-x-2 text-gray-800"
              >
                <Sliders className="w-3.5 h-3.5 text-slate-700" />
                <span>Configure Global Indices</span>
              </button>
            )}

            {targetObj && (
              <button
                onClick={() => {
                  onSelectObject(tid);
                  onRequestRename(tid);
                  closeMenu();
                }}
                className="w-full text-left px-3 py-1.5 hover:bg-gray-100 flex items-center space-x-2 text-gray-800"
              >
                <Pencil className="w-3.5 h-3.5 text-gray-600" />
                <span>Rename</span>
              </button>
            )}

            {isGeom && (
              <>
                <button
                  onClick={() => {
                    onToggleToolpathPreview(tid);
                    closeMenu();
                  }}
                  className="w-full text-left px-3 py-1.5 hover:bg-gray-100 flex items-center space-x-2 text-gray-800"
                >
                  <Eye className="w-3.5 h-3.5 text-gray-600" />
                  <span>
                    {toolpathPreviewMap[tid] ? 'Show Solid Body' : 'Show Toolpath'}
                  </span>
                </button>

                <button
                  onClick={() => {
                    onRecalculateToolpath(tid);
                    closeMenu();
                  }}
                  className="w-full text-left px-3 py-1.5 hover:bg-gray-100 flex items-center space-x-2 text-gray-800"
                >
                  <RefreshCw className="w-3.5 h-3.5 text-gray-600" />
                  <span>Rebuild Toolpath</span>
                </button>

                <button
                  onClick={() => {
                    if (!isMoveMode) onToggleMoveMode();
                    closeMenu();
                  }}
                  className="w-full text-left px-3 py-1.5 hover:bg-amber-50 flex items-center space-x-2 text-gray-800"
                >
                  <Move className="w-3.5 h-3.5 text-amber-600" />
                  <span>Move Part (Drag)</span>
                </button>
              </>
            )}

            <button
              onClick={() => {
                onOpenEvaluateTool('measure');
                closeMenu();
              }}
              className="w-full text-left px-3 py-1.5 hover:bg-gray-100 flex items-center space-x-2 text-gray-800"
            >
              <Ruler className="w-3.5 h-3.5 text-gray-600" />
              <span>Measure Distance</span>
            </button>

            {isGeom && (
              <>
                <button
                  onClick={() => {
                    onOpenEvaluateTool('mass');
                    closeMenu();
                  }}
                  className="w-full text-left px-3 py-1.5 hover:bg-gray-100 flex items-center space-x-2 text-gray-800"
                >
                  <Scale className="w-3.5 h-3.5 text-gray-600" />
                  <span>Mass Properties</span>
                </button>
                <button
                  onClick={() => {
                    onOpenEvaluateTool('print-stats');
                    closeMenu();
                  }}
                  className="w-full text-left px-3 py-1.5 hover:bg-gray-100 flex items-center space-x-2 text-gray-800"
                >
                  <Clock className="w-3.5 h-3.5 text-amber-600" />
                  <span>Print Time & Stats</span>
                </button>
              </>
            )}

            {targetObj && (
              <button
                onClick={() => {
                  onDuplicateObject(tid);
                  closeMenu();
                }}
                className="w-full text-left px-3 py-1.5 hover:bg-gray-100 flex items-center space-x-2 text-gray-700"
              >
                <Copy className="w-3.5 h-3.5 text-gray-600" />
                <span>Duplicate</span>
              </button>
            )}

            {(isGeom || isSub) && targetObj && (
              <button
                onClick={() => {
                  onToggleVisibility(tid);
                  closeMenu();
                }}
                className="w-full text-left px-3 py-1.5 hover:bg-gray-100 flex items-center space-x-2 text-gray-700"
              >
                {targetObj.visible ? (
                  <EyeOff className="w-3.5 h-3.5 text-gray-500" />
                ) : (
                  <Eye className="w-3.5 h-3.5 text-gray-500" />
                )}
                <span>{targetObj.visible ? 'Hide' : 'Show'}</span>
              </button>
            )}

            {targetObj && (
              <>
                <div className="border-t border-gray-200 my-1" />
                <button
                  onClick={() => {
                    onDeleteObject(tid);
                    closeMenu();
                  }}
                  className="w-full text-left px-3 py-1.5 hover:bg-red-50 flex items-center space-x-2 text-red-600"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete Feature</span>
                </button>
              </>
            )}
          </div>
        );
      })()}

      {/* Coordinate Legend (offset cleanly above terminal & left of right sidebar) */}
      <div
        style={{
          bottom: `${hudInsets.bottom + 12}px`,
          right: `${hudInsets.right + 12}px`,
        }}
        className="absolute bg-white/90 backdrop-blur px-2.5 py-1 rounded border border-gray-300 text-[10px] text-gray-700 flex items-center space-x-2.5 z-10 pointer-events-none shadow-2xs"
      >
        <span className="flex items-center space-x-1 font-semibold">
          <span className="w-2 h-2 rounded-full bg-gray-900 inline-block" />
          <span>Global</span>
        </span>
        <span className="flex items-center space-x-1 font-semibold">
          <span className="w-2 h-2 rounded-full bg-amber-500 inline-block" />
          <span>Substrate WCS</span>
        </span>
        <span className="flex items-center space-x-1">
          <span className="w-2 h-2 rounded-full bg-red-600 inline-block" />
          <span>X</span>
        </span>
        <span className="flex items-center space-x-1">
          <span className="w-2 h-2 rounded-full bg-green-600 inline-block" />
          <span>Y</span>
        </span>
        <span className="flex items-center space-x-1">
          <span className="w-2 h-2 rounded-full bg-blue-600 inline-block" />
          <span>Z</span>
        </span>
      </div>
    </div>
  );
};
