import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import type {
  Project,
  ProjectObject,
  CSVDataset,
  MachineCodeRule,
  StrategyMode,
  StrategyVariable,
} from './core/types';
import {
  createDefaultProject,
  createObjectFromDefinition,
  recalculateAllToolpaths,
  hydrateProject,
  resolveSubstrateForObject,
  resolveParameterSetForObject,
  resolveMachineProfileForObject,
  resolveStrategyForObject,
  sanitizeStandardName,
} from './core/project/projectManager';
import { extractSubstrateDimensions } from './core/geometry/layout';
import { ParameterResolver } from './core/parameters/resolver';
import { generateToolpath } from './core/toolpath/generator';
import { generateGCode } from './core/gcode/generator';
import {
  saveProjectToStorage,
  loadProjectFromStorage,
} from './storage/persistence';

import { MenuBar } from './components/workspace/MenuBar';
import { CommandManager, type RibbonTab } from './components/workspace/CommandManager';
import { FeatureTree } from './components/feature-tree/FeatureTree';
import { Viewport3D } from './components/viewport/Viewport3D';
import { PropertyManager, type PropertyUpdateResult } from './components/property-manager/PropertyManager';
import {
  EvaluatePanel,
  type EvaluateToolType,
  type MeasureSnapMode,
} from './components/evaluate/EvaluatePanel';
import {
  MATERIAL_PRESETS,
  evaluateGroupMassAndTime,
  type MeasureTarget,
} from './core/evaluate/metrics';
import { BottomTerminal, type LogMessage, type ValidationIssue } from './components/terminal/BottomTerminal';
import { CSVImportModal } from './components/parameters/CSVImportModal';
import { MachineSettingsModal } from './components/machine/MachineSettingsModal';
import { StrategyBuilderModal } from './components/machine/StrategyBuilderModal';
import { GCodeViewerModal } from './components/output/GCodeViewerModal';
import { InfoModal } from './components/workspace/InfoModal';
import { PanelLeftClose, PanelLeft, PanelRightClose, PanelRight } from 'lucide-react';

export const App: React.FC = () => {
  const [project, setProject] = useState<Project>(createDefaultProject());
  const [pendingObject, setPendingObject] = useState<ProjectObject | null>(null);

  const [treeWidth, setTreeWidth] = useState(275);
  const [propsWidth, setPropsWidth] = useState(300);
  const [terminalHeight, setTerminalHeight] = useState(130);

  const [isTreeCollapsed, setIsTreeCollapsed] = useState(false);
  const [isPropsCollapsed, setIsPropsCollapsed] = useState(false);
  const [isTerminalCollapsed, setIsTerminalCollapsed] = useState(false);

  const [showGrid, setShowGrid] = useState(true);
  const [showToolpathsGlobal, setShowToolpathsGlobal] = useState(false);
  const [toolpathPreviewMap, setToolpathPreviewMap] = useState<Record<string, boolean>>({});
  const [isMoveMode, setIsMoveMode] = useState(false);
  const [isBoxSelectMode, setIsBoxSelectMode] = useState(false);
  const [renamingObjectId, setRenamingObjectId] = useState<string | null>(null);
  const [activeRibbonTab, setActiveRibbonTab] = useState<RibbonTab>('features');
  const [activeEvaluateTool, setActiveEvaluateTool] = useState<EvaluateToolType | null>(null);
  const [measureSnapMode, setMeasureSnapMode] = useState<MeasureSnapMode>('auto');
  const [measurePicks, setMeasurePicks] = useState<[MeasureTarget | null, MeasureTarget | null]>([
    null,
    null,
  ]);
  const [selectedMaterialId, setSelectedMaterialId] = useState<string>(MATERIAL_PRESETS[0].id);
  const [customDensity, setCustomDensity] = useState<number>(7.85);
  const [showComMarker, setShowComMarker] = useState<boolean>(true);
  const [resetViewTrigger, setResetViewTrigger] = useState(0);
  const [topViewTrigger, setTopViewTrigger] = useState(0);

  // Modals & targeted object IDs
  const [isCsvModalOpen, setIsCsvModalOpen] = useState(false);
  const [modalParamId, setModalParamId] = useState<string | null>(null);

  const [isMachineModalOpen, setIsMachineModalOpen] = useState(false);
  const [modalRulesId, setModalRulesId] = useState<string | null>(null);

  const [isStrategyModalOpen, setIsStrategyModalOpen] = useState(false);
  const [modalStrategyId, setModalStrategyId] = useState<string | null>(null);

  const [isGCodeModalOpen, setIsGCodeModalOpen] = useState(false);
  const [isInfoModalOpen, setIsInfoModalOpen] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const [logs, setLogs] = useState<LogMessage[]>([
    {
      id: 'log-init',
      timestamp: new Date().toLocaleTimeString(),
      type: 'info',
      source: 'System',
      text: 'G.L.O.W. Web initialized. Substrates, Parameter Sets, Machine Settings, and Code Rules are managed as project objects.',
    },
  ]);

  const addLog = useCallback(
    (type: 'info' | 'warn' | 'error' | 'success', text: string, source: string = 'Engine') => {
      setLogs((prev) => [
        ...prev.slice(-150),
        {
          id: 'log-' + Math.random().toString(36).substring(2, 9),
          timestamp: new Date().toLocaleTimeString(),
          type,
          source,
          text,
        },
      ]);
    },
    []
  );

  useEffect(() => {
    loadProjectFromStorage().then((saved) => {
      if (saved && saved.objects && saved.objects.length > 0) {
        setProject(hydrateProject(saved));
        addLog('success', `Restored project "${saved.name}" from local storage.`, 'Storage');
      }
    });
  }, [addLog]);

  useEffect(() => {
    saveProjectToStorage(project);
  }, [project]);

  const startResizeLeft = (e: React.MouseEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startW = treeWidth;
    const onMove = (ev: MouseEvent) => {
      setTreeWidth(Math.max(200, Math.min(480, startW + (ev.clientX - startX))));
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const startResizeRight = (e: React.MouseEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startW = propsWidth;
    const onMove = (ev: MouseEvent) => {
      setPropsWidth(Math.max(230, Math.min(480, startW + (startX - ev.clientX))));
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const wasEditingPropOnPointerDownRef = useRef(false);

  const isEditingPropertyField = useCallback(() => {
    const active = document.activeElement as HTMLElement | null;
    if (!active) return false;
    const isEditable =
      active.tagName === 'INPUT' ||
      active.tagName === 'TEXTAREA' ||
      active.tagName === 'SELECT';
    if (!isEditable) return false;
    return Boolean(active.closest('[data-property-manager="true"]'));
  }, []);

  useEffect(() => {
    const handleGlobalPointerDownCapture = () => {
      const editingNow = isEditingPropertyField();
      wasEditingPropOnPointerDownRef.current = editingNow;
      if (editingNow) {
        setTimeout(() => {
          wasEditingPropOnPointerDownRef.current = false;
        }, 50);
      }
    };
    window.addEventListener('pointerdown', handleGlobalPointerDownCapture, { capture: true });
    return () =>
      window.removeEventListener('pointerdown', handleGlobalPointerDownCapture, { capture: true });
  }, [isEditingPropertyField]);

  const handleSelectObject = useCallback(
    (id: string | null, additive: boolean = false) => {
      // Never switch or close the property tab while the user is editing a field;
      // clicking outside finishes editing first, then the next click switches cleanly.
      if (wasEditingPropOnPointerDownRef.current || isEditingPropertyField()) {
        wasEditingPropOnPointerDownRef.current = false;
        return;
      }

      setProject((prev) => {
        if (id === null) {
          // Do not close the active property tab on empty-canvas click; only collapse multi-select highlight.
          if ((prev.selectedObjectIds?.length ?? 0) > 1 && prev.selectedObjectId) {
            return { ...prev, selectedObjectIds: [prev.selectedObjectId] };
          }
          return prev;
        }

        const currentIds = prev.selectedObjectIds ?? (prev.selectedObjectId ? [prev.selectedObjectId] : []);
        if (additive) {
          const exists = currentIds.includes(id);
          const nextIds = exists ? currentIds.filter((x) => x !== id) : [...currentIds, id];
          const nextPrimary = exists
            ? nextIds[nextIds.length - 1] ?? prev.selectedObjectId
            : id;
          return {
            ...prev,
            selectedObjectId: nextPrimary,
            selectedObjectIds: nextIds,
          };
        }

        return {
          ...prev,
          selectedObjectId: id,
          selectedObjectIds: [id],
        };
      });
    },
    [isEditingPropertyField]
  );

  const handleGroupSelectObjects = useCallback(
    (ids: string[], additive: boolean = false) => {
      if (wasEditingPropOnPointerDownRef.current || isEditingPropertyField()) {
        wasEditingPropOnPointerDownRef.current = false;
        return;
      }
      setProject((prev) => {
        const base = additive
          ? prev.selectedObjectIds ?? (prev.selectedObjectId ? [prev.selectedObjectId] : [])
          : [];
        const merged = Array.from(new Set([...base, ...ids]));
        return {
          ...prev,
          selectedObjectId: merged[0] ?? prev.selectedObjectId,
          selectedObjectIds: merged,
        };
      });
      if (ids.length > 0) {
        addLog('info', `Group-selected ${ids.length} object(s).`, 'Selection');
      }
    },
    [isEditingPropertyField, addLog]
  );

  const handleUpdateMachineVariables = useCallback(
    (vars: Record<string, string>) => {
      setProject((prev) =>
        recalculateAllToolpaths({
          ...prev,
          machineVariables: vars,
        })
      );
      addLog(
        'success',
        `Updated Global Machine Indices (${Object.keys(vars).length} variables).`,
        'MachineVariables'
      );
    },
    [addLog]
  );

  const handleDuplicateObject = useCallback(
    (id: string) => {
      const target = project.objects.find((o) => o.id === id);
      if (!target) return;

      const copy = createObjectFromDefinition(
        target.type,
        `${target.name} Copy`,
        target.parentId ?? null,
        project
      );
      copy.name = sanitizeStandardName(`${target.name} Copy`) || 'Object Copy';
      copy.properties = { ...target.properties };
      copy.references = { ...target.references };
      if (target.metadata) {
        copy.metadata = JSON.parse(JSON.stringify(target.metadata));
      }
      if (target.type.startsWith('geometry.')) {
        // Offset duplicate slightly if overridePosition is on, or let default packer place it
        if (copy.properties.overridePosition) {
          copy.properties.posX = Math.round(((copy.properties.posX ?? 0) + 5) * 10) / 10;
        }
      }

      const nextProject = recalculateAllToolpaths({
        ...project,
        objects: [...project.objects, copy],
        selectedObjectId: copy.id,
        selectedObjectIds: [copy.id],
      });
      setProject(nextProject);
      addLog('success', `Duplicated "${target.name}" as "${copy.name}".`, 'SimulationTree');
    },
    [project, addLog]
  );

  const handleOpenEvaluateTool = useCallback((tool: EvaluateToolType | null) => {
    setActiveEvaluateTool((prev) => {
      if (prev === 'measure' && tool !== 'measure') {
        setMeasurePicks([null, null]);
      }
      return tool;
    });
    if (tool) {
      setActiveRibbonTab('evaluate');
      setIsPropsCollapsed(false);
    }
  }, []);

  const handlePickMeasureTarget = useCallback((target: MeasureTarget) => {
    setMeasurePicks(([p1, p2]) => {
      if (!p1) return [target, null];
      if (!p2) return [p1, target];
      return [target, null]; // Start new measurement seamlessly on 3rd click
    });
  }, []);

  // Start adding ANY modular object (Substrate, Parameter Set, Machine Setting, Code Rules, or Geometry)
  const handleStartAddObject = (type: string, name?: string) => {
    // If user currently selected a substrate, bind new geometry to that substrate!
    const selectedSub = project.objects.find(
      (o) => o.id === project.selectedObjectId && o.type.startsWith('substrate.')
    );
    const parentSub = selectedSub ?? project.objects.find((o) => o.type.startsWith('substrate.'));

    const newObj = createObjectFromDefinition(
      type,
      name,
      type.startsWith('geometry.') ? parentSub?.id : null,
      project
    );

    setPendingObject(newObj);
    setIsPropsCollapsed(false);
    addLog('info', `Previewing new ${newObj.name}. Click OK to confirm.`, 'PropertyManager');
  };

  const handleConfirmPending = () => {
    if (!pendingObject) return;

    const candidateProject: Project = recalculateAllToolpaths({
      ...project,
      objects: [...project.objects, pendingObject],
      selectedObjectId: pendingObject.id,
    });

    if (pendingObject.type.startsWith('geometry.')) {
      const tp = candidateProject.toolpaths[pendingObject.id];
      if (tp && tp.state === 'error') {
        const reason = tp.diagnostics.map((d) => d.message).join(' ');
        addLog('error', `Cannot add ${pendingObject.name}: ${reason}`, 'Validation');
        return;
      }
      if (tp) {
        tp.diagnostics
          .filter((d) => d.severity === 'warning')
          .forEach((d) => addLog('warn', d.message, pendingObject.name));
      }
    }

    setProject(candidateProject);
    addLog('success', `Added "${pendingObject.name}" to project.`, 'SimulationTree');
    setPendingObject(null);
  };

  const handleCancelPending = () => {
    if (pendingObject) {
      addLog('info', `Cancelled adding ${pendingObject.name}.`, 'PropertyManager');
      setPendingObject(null);
    }
  };

  const handleUpdatePendingProperties = (properties: Record<string, any>) => {
    if (pendingObject) {
      setPendingObject({ ...pendingObject, properties });
    }
  };

  const handleUpdatePendingReferences = (references: Record<string, string>) => {
    if (pendingObject) {
      setPendingObject({
        ...pendingObject,
        references,
        parentId: references.substrate || pendingObject.parentId,
      });
    }
  };

  const handleDeleteObject = (id: string) => {
    const target = project.objects.find((o) => o.id === id);
    if (!target) return;

    // Protect last remaining substrate / parameter set / machine / code-rules
    if (
      target.type.startsWith('substrate.') ||
      target.type.startsWith('parameters.') ||
      target.type.startsWith('machine.')
    ) {
      const sameKindCount = project.objects.filter((o) =>
        target.type.startsWith('substrate.')
          ? o.type.startsWith('substrate.')
          : target.type.startsWith('parameters.')
          ? o.type.startsWith('parameters.')
          : o.type === target.type
      ).length;
      if (sameKindCount <= 1) {
        addLog('warn', `Cannot delete the only "${target.name}" in the project.`, 'SimulationTree');
        return;
      }
    }

    // Prevent deleting the last remaining substrate/parameter/machine/rules if geometries depend on it
    const fallbackSub = project.objects.find((o) => o.type.startsWith('substrate.') && o.id !== id);
    const fallbackParam = project.objects.find((o) => o.type.startsWith('parameters.') && o.id !== id);
    const fallbackMach = project.objects.find((o) => o.type === 'machine.profile' && o.id !== id);
    const fallbackRules = project.objects.find((o) => o.type === 'machine.code-rules' && o.id !== id);

    const remainingObjects = project.objects
      .filter((o) => o.id !== id)
      .map((o) => {
        if (!o.type.startsWith('geometry.')) return o;
        const refs = { ...o.references };
        if (refs.substrate === id && fallbackSub) refs.substrate = fallbackSub.id;
        if (refs.parameters === id) refs.parameters = fallbackParam ? fallbackParam.id : 'none';
        if (refs.machine === id && fallbackMach) refs.machine = fallbackMach.id;
        if (refs.codeRules === id) refs.codeRules = fallbackRules ? fallbackRules.id : 'none';
        if (refs.strategy === id) refs.strategy = 'none';
        return { ...o, references: refs };
      });

    const updated = recalculateAllToolpaths({
      ...project,
      objects: remainingObjects,
      selectedObjectId: project.selectedObjectId === id ? null : project.selectedObjectId,
      selectedObjectIds: (project.selectedObjectIds ?? []).filter((x) => x !== id),
    });

    setProject(updated);
    setToolpathPreviewMap((prev) => {
      if (!(id in prev)) return prev;
      const next = { ...prev };
      delete next[id];
      return next;
    });
    addLog('info', `Deleted "${target.name}".`, 'SimulationTree');
  };

  const handleDeleteSelected = () => {
    if (
      project.selectedObjectId &&
      !project.selectedObjectId.startsWith('toolpath:') &&
      project.selectedObjectId !== 'global-origin' &&
      project.selectedObjectId !== 'global-indices'
    ) {
      handleDeleteObject(project.selectedObjectId);
    }
  };

  const handleDeleteSelectedGroup = useCallback(() => {
    const ids = (project.selectedObjectIds ?? []).filter(
      (id) => !id.startsWith('toolpath:') && id !== 'global-origin' && id !== 'global-indices'
    );
    const geomIds = ids.filter((id) =>
      project.objects.some((o) => o.id === id && o.type.startsWith('geometry.'))
    );
    if (geomIds.length === 0) {
      handleDeleteSelected();
      return;
    }
    const delSet = new Set(geomIds);
    const updated = recalculateAllToolpaths({
      ...project,
      objects: project.objects.filter((o) => !delSet.has(o.id)),
      selectedObjectId:
        project.selectedObjectId && delSet.has(project.selectedObjectId)
          ? null
          : project.selectedObjectId,
      selectedObjectIds: (project.selectedObjectIds ?? []).filter((x) => !delSet.has(x)),
    });
    setProject(updated);
    addLog('info', `Deleted ${geomIds.length} geometry object(s).`, 'SimulationTree');
  }, [project, addLog]);

  const handleToggleVisibility = (id: string) => {
    setProject((prev) => ({
      ...prev,
      objects: prev.objects.map((o) => (o.id === id ? { ...o, visible: !o.visible } : o)),
    }));
  };

  const handleToggleToolpathPreview = useCallback((geometryId: string) => {
    setToolpathPreviewMap((prev) => ({
      ...prev,
      [geometryId]: !prev[geometryId],
    }));
  }, []);

  const handleRenameObject = useCallback((id: string, name: string) => {
    const clean = sanitizeStandardName(name);
    setProject((prev) => ({
      ...prev,
      objects: prev.objects.map((o) => (o.id === id ? { ...o, name: clean } : o)),
    }));
  }, []);

  /**
   * Property update with full downstream validation & automatic revert on boundary errors
   */
  const handleUpdateProperties = useCallback(
    (id: string, nextProperties: Record<string, any>): PropertyUpdateResult => {
      const target = project.objects.find((o) => o.id === id);
      if (!target) return { accepted: false, error: 'Target object not found.' };

      const candidateObjects = project.objects.map((o) =>
        o.id === id ? { ...o, properties: nextProperties, revision: o.revision + 1 } : o
      );

      const candidateProject = recalculateAllToolpaths({
        ...project,
        objects: candidateObjects,
      });

      if (target.type.startsWith('geometry.')) {
        const tp = candidateProject.toolpaths[id];
        if (tp && tp.state === 'error') {
          const reason = tp.diagnostics.map((d) => d.message).join(' ');
          addLog('error', `${reason} Reverted "${target.name}" to last valid configuration.`, target.name);
          return { accepted: false, error: reason };
        }
        tp?.diagnostics
          .filter((d) => d.severity === 'warning')
          .forEach((d) => addLog('warn', d.message, target.name));
      } else if (target.type.startsWith('substrate.')) {
        for (const obj of candidateObjects) {
          if (obj.type.startsWith('geometry.')) {
            const tp = candidateProject.toolpaths[obj.id];
            if (tp && tp.state === 'error') {
              const reason = tp.diagnostics.map((d) => d.message).join(' ');
              addLog(
                'error',
                `Substrate update conflicts with "${obj.name}": ${reason} Reverted to last valid configuration.`,
                target.name
              );
              return { accepted: false, error: `Conflicts with "${obj.name}": ${reason}` };
            }
          }
        }
      } else if (target.type.startsWith('parameters.')) {
        Object.entries(candidateProject.toolpaths).forEach(([geomId, tp]) => {
          const g = candidateObjects.find((o) => o.id === geomId);
          tp.diagnostics
            .filter((d) => d.severity === 'warning')
            .forEach((d) => addLog('warn', d.message, g?.name || target.name));
        });
      }

      setProject(candidateProject);
      addLog('success', `Updated "${target.name}" and rebuilt dependent toolpaths.`, target.name);
      return { accepted: true };
    },
    [project, addLog]
  );

  /**
   * Update parent references (Substrate, Parameter Set, Machine Setting, Custom Code Rules)
   */
  const handleUpdateReferences = useCallback(
    (id: string, nextReferences: Record<string, string>): PropertyUpdateResult => {
      const target = project.objects.find((o) => o.id === id);
      if (!target) return { accepted: false, error: 'Target object not found.' };

      const candidateObjects = project.objects.map((o) =>
        o.id === id
          ? {
              ...o,
              references: nextReferences,
              parentId: nextReferences.substrate || o.parentId,
              revision: o.revision + 1,
            }
          : o
      );

      const candidateProject = recalculateAllToolpaths({
        ...project,
        objects: candidateObjects,
      });

      const tp = candidateProject.toolpaths[id];
      if (tp && tp.state === 'error') {
        const reason = tp.diagnostics.map((d) => d.message).join(' ');
        addLog('error', `Cannot reassign parent: ${reason} Reverted.`, target.name);
        return { accepted: false, error: reason };
      }

      setProject(candidateProject);
      addLog('success', `Updated parent dependencies for "${target.name}".`, target.name);
      return { accepted: true };
    },
    [project, addLog]
  );

  const handleMoveObjectCommit = useCallback(
    (id: string, newPosX: number, newPosY: number) => {
      const target = project.objects.find((o) => o.id === id);
      if (!target) return;

      const nextProperties = {
        ...target.properties,
        overridePosition: true,
        posX: newPosX,
        posY: newPosY,
      };

      const candidateObjects = project.objects.map((o) =>
        o.id === id ? { ...o, properties: nextProperties, revision: o.revision + 1 } : o
      );
      const candidateProject = recalculateAllToolpaths({
        ...project,
        objects: candidateObjects,
      });

      const tp = candidateProject.toolpaths[id];
      if (tp && tp.state === 'error') {
        const reason = tp.diagnostics.map((d) => d.message).join(' ');
        addLog(
          'error',
          `Cannot move "${target.name}" to (X=${newPosX}, Y=${newPosY}): ${reason} Reverted position.`,
          target.name
        );
        return;
      }

      setProject(candidateProject);
      addLog(
        'success',
        `Moved "${target.name}" to local (X=${newPosX}, Y=${newPosY}, Z=${target.properties.posZ ?? 0}) mm.`,
        target.name
      );
    },
    [project, addLog]
  );

  const handleUpdateGlobalOrigin = useCallback(
    (newOrigin: { x: number; y: number; z: number }): PropertyUpdateResult => {
      setProject((prev) => ({
        ...prev,
        globalOrigin: newOrigin,
        updatedAt: new Date().toISOString(),
      }));
      addLog(
        'success',
        `Global Machine Origin (G54) set to (${newOrigin.x}, ${newOrigin.y}, ${newOrigin.z}) mm.`,
        'GlobalOrigin'
      );
      return { accepted: true };
    },
    [addLog]
  );

  const handleReorderObjects = useCallback(
    (draggedId: string, targetId: string, position: 'before' | 'after') => {
      setProject((prev) => {
        const geomObjects = prev.objects.filter((o) => o.type.startsWith('geometry.'));
        const otherObjects = prev.objects.filter((o) => !o.type.startsWith('geometry.'));

        const fromIdx = geomObjects.findIndex((o) => o.id === draggedId);
        const toIdx = geomObjects.findIndex((o) => o.id === targetId);
        if (fromIdx === -1 || toIdx === -1 || fromIdx === toIdx) return prev;

        const updated = [...geomObjects];
        const [movedItem] = updated.splice(fromIdx, 1);

        let insertIdx = updated.findIndex((o) => o.id === targetId);
        if (position === 'after') insertIdx += 1;

        updated.splice(insertIdx, 0, movedItem);

        return recalculateAllToolpaths({
          ...prev,
          objects: [...otherObjects, ...updated],
        });
      });

      const draggedObj = project.objects.find((o) => o.id === draggedId);
      if (draggedObj) {
        addLog('info', `Reordered "${draggedObj.name}" in build sequence.`, 'SimulationTree');
      }
    },
    [project.objects, addLog]
  );

  const handleRecalculateToolpath = (geometryId: string) => {
    const geom = project.objects.find((o) => o.id === geometryId);
    if (!geom) return;
    const subObj = resolveSubstrateForObject(project, geom);
    const paramObj = resolveParameterSetForObject(project, geom);
    const machProfile = resolveMachineProfileForObject(project, geom);
    const strategyObj = resolveStrategyForObject(project, geom);

    const toolpath = generateToolpath({
      geometry: geom,
      substrate: extractSubstrateDimensions(subObj),
      parameterResolver: ParameterResolver.fromObject(paramObj),
      travelSpeed: machProfile.travelSpeed,
      safeHeight: machProfile.safeHeight,
      gasFlowRate: machProfile.gasFlowRate,
      toolSizeOffset: machProfile.toolSizeOffset,
      strategyObj,
      machineProfile: machProfile,
      globalMachineVariables: project.machineVariables,
    });

    setProject((prev) => ({
      ...prev,
      toolpaths: { ...prev.toolpaths, [geometryId]: toolpath },
      updatedAt: new Date().toISOString(),
    }));
    addLog('success', `Rebuilt toolpath for "${geom.name}".`, geom.name);
  };

  const handleRecalculateAll = () => {
    setProject((prev) => recalculateAllToolpaths(prev));
    addLog('success', 'Recalculated all dependent toolpaths.', 'CAM Engine');
  };

  const handleApplyDataset = (paramObjId: string, dataset: CSVDataset) => {
    setProject((prev) => {
      const updatedObjects = prev.objects.map((o) =>
        o.id === paramObjId
          ? {
              ...o,
              metadata: { ...o.metadata, dataset },
              revision: o.revision + 1,
            }
          : o
      );
      return recalculateAllToolpaths({ ...prev, objects: updatedObjects });
    });
    const targetParam = project.objects.find((o) => o.id === paramObjId);
    addLog(
      'success',
      `Loaded "${dataset.filename}" (${dataset.rows.length} rows) into "${targetParam?.name || 'Parameter Set'}".`,
      'Parameters'
    );
  };

  const handleSaveRules = (rulesObjId: string, rules: MachineCodeRule[]) => {
    setProject((prev) => ({
      ...prev,
      objects: prev.objects.map((o) =>
        o.id === rulesObjId
          ? {
              ...o,
              metadata: { ...o.metadata, rules },
              revision: o.revision + 1,
            }
          : o
      ),
      updatedAt: new Date().toISOString(),
    }));
    const targetRules = project.objects.find((o) => o.id === rulesObjId);
    addLog('success', `Updated custom code rules for "${targetRules?.name}".`, 'CodeRules');
  };

  const handleSaveStrategy = useCallback(
    (
      strategyId: string,
      mode: StrategyMode,
      customVariables: StrategyVariable[],
      script: string
    ) => {
      setProject((prev) => {
        const updatedObjects = prev.objects.map((o) =>
          o.id === strategyId
            ? {
                ...o,
                properties: { ...o.properties, mode },
                metadata: { ...o.metadata, customVariables, script },
                revision: o.revision + 1,
              }
            : o
        );
        return recalculateAllToolpaths({ ...prev, objects: updatedObjects });
      });
      const targetStrat = project.objects.find((o) => o.id === strategyId);
      addLog('success', `Saved strategy "${targetStrat?.name}" and rebuilt toolpaths.`, 'Strategy');
    },
    [project.objects, addLog]
  );

  const handleUpdateStrategyVars = useCallback(
    (strategyId: string, customVariables: StrategyVariable[]) => {
      setProject((prev) => {
        const updatedObjects = prev.objects.map((o) =>
          o.id === strategyId
            ? {
                ...o,
                metadata: { ...o.metadata, customVariables },
                revision: o.revision + 1,
              }
            : o
        );
        return recalculateAllToolpaths({ ...prev, objects: updatedObjects });
      });
    },
    []
  );

  const handleNewProject = () => {
    if (confirm('Create a new project? Unsaved changes in the current project will be replaced.')) {
      setProject(createDefaultProject());
      setPendingObject(null);
      addLog('info', 'Created new DED manufacturing project.', 'Project');
    }
  };

  const handleImportProject = (imported: Project) => {
    setProject(hydrateProject(imported));
    addLog('success', `Opened project "${imported.name}".`, 'Project');
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      const reader = new FileReader();
      reader.onload = (event) => {
        try {
          const parsed = JSON.parse(event.target?.result as string);
          if (parsed.schemaVersion && parsed.objects) {
            handleImportProject(parsed);
          } else {
            alert('Invalid GLOW project JSON file.');
          }
        } catch (err) {
          alert('Failed to parse project file: ' + err);
        }
      };
      reader.readAsText(file);
    }
  };

  const handleLogRejection = useCallback(
    (fieldLabel: string, reason: string) => {
      addLog('warn', `${fieldLabel}: ${reason}`, 'Validation');
    },
    [addLog]
  );

  const openCsvModalFor = (paramId?: string) => {
    const selectedParam =
      paramId ??
      (project.selectedObjectId &&
      project.objects.find((o) => o.id === project.selectedObjectId)?.type.startsWith('parameters.')
        ? project.selectedObjectId
        : null);
    setModalParamId(selectedParam);
    setIsCsvModalOpen(true);
  };

  const openRulesModalFor = (rulesId?: string) => {
    const selectedRules =
      rulesId ??
      (project.selectedObjectId &&
      project.objects.find((o) => o.id === project.selectedObjectId)?.type === 'machine.code-rules'
        ? project.selectedObjectId
        : null);
    setModalRulesId(selectedRules);
    setIsMachineModalOpen(true);
  };

  const openStrategyModalFor = (strategyId?: string) => {
    const selectedStrat =
      strategyId ??
      (project.selectedObjectId &&
      project.objects.find((o) => o.id === project.selectedObjectId)?.type === 'manufacturing.strategy'
        ? project.selectedObjectId
        : null);
    setModalStrategyId(selectedStrat);
    setIsStrategyModalOpen(true);
  };

  const gcodeResult = useMemo(() => generateGCode(project), [project]);

  const totalEstimatedTimeSeconds = useMemo(() => {
    return Object.values(project.toolpaths).reduce(
      (sum, tp) => sum + (tp.estimatedTimeSeconds || 0),
      0
    );
  }, [project.toolpaths]);

  const validationIssues = useMemo<ValidationIssue[]>(() => {
    const issues: ValidationIssue[] = [];
    for (const obj of project.objects) {
      const tp = project.toolpaths[obj.id];
      if (!tp) continue;
      for (let i = 0; i < tp.diagnostics.length; i++) {
        const diag = tp.diagnostics[i];
        if (diag.severity !== 'error' && diag.severity !== 'warning') continue;
        issues.push({
          id: `${obj.id}-${i}`,
          severity: diag.severity,
          source: obj.name,
          message: diag.message,
        });
      }
    }
    if (pendingObject && pendingObject.type.startsWith('geometry.')) {
      const subObj = resolveSubstrateForObject(project, pendingObject);
      const paramObj = resolveParameterSetForObject(project, pendingObject);
      const machProfile = resolveMachineProfileForObject(project, pendingObject);
      const strategyObj = resolveStrategyForObject(project, pendingObject);
      const previewTp = generateToolpath({
        geometry: pendingObject,
        substrate: extractSubstrateDimensions(subObj),
        parameterResolver: ParameterResolver.fromObject(paramObj),
        travelSpeed: machProfile.travelSpeed,
        safeHeight: machProfile.safeHeight,
        gasFlowRate: machProfile.gasFlowRate,
        toolSizeOffset: machProfile.toolSizeOffset,
        strategyObj,
        machineProfile: machProfile,
        globalMachineVariables: project.machineVariables,
      });
      for (let i = 0; i < previewTp.diagnostics.length; i++) {
        const diag = previewTp.diagnostics[i];
        if (diag.severity !== 'error' && diag.severity !== 'warning') continue;
        issues.push({
          id: `pending-${pendingObject.id}-${i}`,
          severity: diag.severity,
          source: `${pendingObject.name} (Preview)`,
          message: diag.message,
        });
      }
    }
    return issues;
  }, [project, pendingObject]);

  const effectiveLeftW = isTreeCollapsed ? 32 : treeWidth;
  const effectiveRightW = isPropsCollapsed ? 32 : propsWidth;
  const effectiveBottomH = isTerminalCollapsed ? 28 : terminalHeight;

  const parameterObjects = project.objects.filter((o) => o.type.startsWith('parameters.'));
  const ruleSetObjects = project.objects.filter((o) => o.type === 'machine.code-rules');
  const strategyObjects = project.objects.filter((o) => o.type === 'manufacturing.strategy');

  const centerOfMassMarker = useMemo<[number, number, number] | null>(() => {
    if (activeEvaluateTool !== 'mass' || !showComMarker) return null;
    const geomIds = (project.selectedObjectIds ?? []).filter((id) =>
      project.objects.some((o) => o.id === id && o.type.startsWith('geometry.'))
    );
    const preset =
      MATERIAL_PRESETS.find((m) => m.id === selectedMaterialId) ?? MATERIAL_PRESETS[0];
    const density =
      selectedMaterialId === 'custom' ? Math.max(0.01, customDensity) : preset.densityGPerCm3;
    const summary = evaluateGroupMassAndTime(project, geomIds, density);
    return summary.componentCount > 0 ? summary.centerOfMass : null;
  }, [activeEvaluateTool, showComMarker, project, selectedMaterialId, customDensity]);

  const handleRequestRename = useCallback((id: string) => {
    setIsTreeCollapsed(false);
    setRenamingObjectId(id);
  }, []);

  // Global focus-aware keyboard & Ctrl navigation shortcuts
  useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTextControl =
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT');

      if (e.key === 'F1' || (e.ctrlKey && e.key.toLowerCase() === 'h')) {
        e.preventDefault();
        setIsInfoModalOpen(true);
        return;
      }

      if (e.ctrlKey && e.key.toLowerCase() === 'g') {
        e.preventDefault();
        setIsGCodeModalOpen(true);
        return;
      }

      if (e.ctrlKey && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        setProject((prev) => recalculateAllToolpaths(prev));
        addLog('success', 'Recalculated all dependent toolpaths.', 'CAM Engine');
        return;
      }

      if (e.ctrlKey && e.key.toLowerCase() === 'm') {
        e.preventDefault();
        handleOpenEvaluateTool(activeEvaluateTool === 'measure' ? null : 'measure');
        return;
      }

      if (isTextControl) return;

      if (e.ctrlKey && e.key.toLowerCase() === 'a') {
        const insideTreeOrViewport =
          target?.closest('[data-viewport="true"]') || target?.closest('[data-feature-tree="true"]');
        if (insideTreeOrViewport) {
          e.preventDefault();
          const allGeomIds = project.objects
            .filter((o) => o.type.startsWith('geometry.') && o.visible)
            .map((o) => o.id);
          handleGroupSelectObjects(allGeomIds, false);
        }
        return;
      }

      if (e.ctrlKey && e.key.toLowerCase() === 'd' && project.selectedObjectId) {
        e.preventDefault();
        handleDuplicateObject(project.selectedObjectId);
        return;
      }

      // Focus-aware scrolling inside PropertyManager / Terminal / Tree when focused
      if (e.key === 'PageUp' || e.key === 'PageDown' || (e.ctrlKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown'))) {
        const scrollHost = target?.closest('.overflow-y-auto') as HTMLElement | null;
        if (scrollHost && !target?.closest('[data-viewport="true"]')) {
          e.preventDefault();
          const step = e.key === 'PageUp' || e.key === 'PageDown' ? 180 : 60;
          const dir = e.key === 'PageUp' || e.key === 'ArrowUp' ? -1 : 1;
          scrollHost.scrollBy({ top: dir * step, behavior: 'smooth' });
          return;
        }
      }

      if (e.key.toLowerCase() === 'g' && !e.ctrlKey) {
        setShowGrid((g) => !g);
      } else if (e.key.toLowerCase() === 'm' && !e.ctrlKey) {
        setIsMoveMode((m) => !m);
        setIsBoxSelectMode(false);
      } else if (e.key.toLowerCase() === 'b' && !e.ctrlKey) {
        setIsBoxSelectMode((b) => !b);
        setIsMoveMode(false);
      } else if (e.key === 'Escape') {
        if (isInfoModalOpen) {
          setIsInfoModalOpen(false);
        } else if (pendingObject) {
          setPendingObject(null);
        } else if (activeEvaluateTool) {
          handleOpenEvaluateTool(null);
        } else if (isBoxSelectMode) {
          setIsBoxSelectMode(false);
        } else if (isMoveMode) {
          setIsMoveMode(false);
        }
      }
    };

    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, [
    activeEvaluateTool,
    addLog,
    handleDuplicateObject,
    handleGroupSelectObjects,
    handleOpenEvaluateTool,
    isBoxSelectMode,
    isInfoModalOpen,
    isMoveMode,
    pendingObject,
    project.objects,
    project.selectedObjectId,
  ]);

  return (
    <div className="flex flex-col h-screen w-screen bg-[#F3F4F6] text-gray-900 overflow-hidden font-sans">
      <MenuBar
        project={project}
        onNewProject={handleNewProject}
        onOpenProjectFile={() => fileInputRef.current?.click()}
        onExportGCode={() => setIsGCodeModalOpen(true)}
        onOpenCsvModal={() => openCsvModalFor()}
        onOpenMachineModal={() => openRulesModalFor()}
        onOpenStrategyModal={() => openStrategyModalFor()}
        onOpenGCodeModal={() => setIsGCodeModalOpen(true)}
        onOpenInfoModal={() => setIsInfoModalOpen(true)}
        onSelectOrigin={() => handleSelectObject('global-origin')}
        onAddObject={handleStartAddObject}
        onRecalculateAll={handleRecalculateAll}
        onResetView={() => setResetViewTrigger((n) => n + 1)}
        onTopView={() => setTopViewTrigger((n) => n + 1)}
        onToggleGrid={() => setShowGrid(!showGrid)}
        showGrid={showGrid}
        onToggleToolpaths={() => setShowToolpathsGlobal(!showToolpathsGlobal)}
        showToolpaths={showToolpathsGlobal}
      />
      <input
        ref={fileInputRef}
        type="file"
        accept=".json"
        onChange={handleFileChange}
        className="hidden"
      />

      <CommandManager
        activeTab={activeRibbonTab}
        onTabChange={setActiveRibbonTab}
        onAddObject={handleStartAddObject}
        onDeleteSelected={
          (project.selectedObjectIds?.length ?? 0) > 1
            ? handleDeleteSelectedGroup
            : handleDeleteSelected
        }
        hasSelectedObject={Boolean(
          (project.selectedObjectIds && project.selectedObjectIds.length > 0) ||
            (project.selectedObjectId &&
              !project.selectedObjectId.startsWith('toolpath:') &&
              project.selectedObjectId !== 'global-origin' &&
              project.selectedObjectId !== 'global-indices')
        )}
        onSelectOrigin={() => handleSelectObject('global-origin')}
        onSelectGlobalIndices={() => {
          handleSelectObject('global-indices');
          setActiveEvaluateTool(null);
          setIsPropsCollapsed(false);
        }}
        onOpenCsvModal={() => openCsvModalFor()}
        onOpenMachineModal={() => openRulesModalFor()}
        onOpenStrategyModal={() => openStrategyModalFor()}
        onOpenGCodeModal={() => setIsGCodeModalOpen(true)}
        onRecalculateAll={handleRecalculateAll}
        onResetView={() => setResetViewTrigger((n) => n + 1)}
        onTopView={() => setTopViewTrigger((n) => n + 1)}
        onToggleGrid={() => setShowGrid(!showGrid)}
        showGrid={showGrid}
        onToggleToolpaths={() => setShowToolpathsGlobal(!showToolpathsGlobal)}
        showToolpaths={showToolpathsGlobal}
        isMoveMode={isMoveMode}
        onToggleMoveMode={() => {
          setIsMoveMode((m) => !m);
          setIsBoxSelectMode(false);
        }}
        isBoxSelectMode={isBoxSelectMode}
        onToggleBoxSelectMode={() => {
          setIsBoxSelectMode((b) => !b);
          setIsMoveMode(false);
        }}
        activeEvaluateTool={activeEvaluateTool}
        onSelectEvaluateTool={handleOpenEvaluateTool}
      />

      <div className="flex-1 min-h-0 relative overflow-hidden">
        {/* Full-bleed 3D Viewport (never resizes when panels expand/collapse/resize) */}
        <div className="absolute inset-0 z-0">
          <Viewport3D
            project={project}
            pendingObject={pendingObject}
            onSelectObject={handleSelectObject}
            onGroupSelectObjects={handleGroupSelectObjects}
            onMoveObjectCommit={handleMoveObjectCommit}
            onDeleteObject={handleDeleteObject}
            onToggleVisibility={handleToggleVisibility}
            onRequestRename={handleRequestRename}
            onRecalculateToolpath={handleRecalculateToolpath}
            onRecalculateAll={handleRecalculateAll}
            onDuplicateObject={handleDuplicateObject}
            showToolpathsGlobal={showToolpathsGlobal}
            onToggleToolpathsGlobal={() => setShowToolpathsGlobal(!showToolpathsGlobal)}
            toolpathPreviewMap={toolpathPreviewMap}
            onToggleToolpathPreview={handleToggleToolpathPreview}
            showGrid={showGrid}
            onToggleGrid={() => setShowGrid(!showGrid)}
            isMoveMode={isMoveMode}
            onToggleMoveMode={() => {
              setIsMoveMode((m) => !m);
              setIsBoxSelectMode(false);
            }}
            isBoxSelectMode={isBoxSelectMode}
            onToggleBoxSelectMode={() => {
              setIsBoxSelectMode((b) => !b);
              setIsMoveMode(false);
            }}
            activeEvaluateTool={activeEvaluateTool}
            measureSnapMode={measureSnapMode}
            measurePicks={measurePicks}
            onPickMeasureTarget={handlePickMeasureTarget}
            onOpenEvaluateTool={handleOpenEvaluateTool}
            centerOfMassMarker={centerOfMassMarker}
            resetViewTrigger={resetViewTrigger}
            topViewTrigger={topViewTrigger}
            hudInsets={{
              left: effectiveLeftW,
              right: effectiveRightW,
              bottom: effectiveBottomH,
            }}
          />
        </div>

        {/* Left Resizable Sidebar Overlay: Simulation Tree */}
        <div
          style={{ width: `${effectiveLeftW}px` }}
          className="absolute left-0 top-0 bottom-0 z-20 flex flex-col shadow-md"
        >
          {isTreeCollapsed ? (
            <div className="h-full bg-[#EFEFEF] border-r border-gray-300 flex flex-col items-center py-2">
              <button
                onClick={() => setIsTreeCollapsed(false)}
                className="p-1 hover:bg-gray-200 text-gray-600 hover:text-gray-900 rounded"
                title="Expand Simulation Tree"
              >
                <PanelLeft className="w-4 h-4" />
              </button>
              <span className="text-[10px] text-gray-500 font-bold uppercase tracking-widest mt-8 transform -rotate-90 whitespace-nowrap">
                Tree
              </span>
            </div>
          ) : (
            <div className="h-full w-full relative flex flex-col">
              <FeatureTree
                project={project}
                onSelectObject={handleSelectObject}
                onAddObject={handleStartAddObject}
                onDeleteObject={handleDeleteObject}
                onToggleVisibility={handleToggleVisibility}
                onReorderObjects={handleReorderObjects}
                onOpenCsvModal={(paramId) => openCsvModalFor(paramId)}
                onOpenRulesModal={(rulesId) => openRulesModalFor(rulesId)}
                onOpenStrategyModal={(stratId) => openStrategyModalFor(stratId)}
                toolpathPreviewMap={toolpathPreviewMap}
                showToolpathsGlobal={showToolpathsGlobal}
                onToggleToolpathPreview={handleToggleToolpathPreview}
                onRenameObject={handleRenameObject}
                renamingObjectId={renamingObjectId}
                onSetRenamingObjectId={setRenamingObjectId}
                onRecalculateToolpath={handleRecalculateToolpath}
                onDuplicateObject={handleDuplicateObject}
                onOpenEvaluateTool={handleOpenEvaluateTool}
              />
              <button
                onClick={() => setIsTreeCollapsed(true)}
                className="absolute top-1.5 right-1.5 p-1 hover:bg-gray-200 text-gray-500 hover:text-gray-900 rounded"
                title="Collapse Tree"
              >
                <PanelLeftClose className="w-3.5 h-3.5" />
              </button>
              <div
                onMouseDown={startResizeLeft}
                className="absolute top-0 right-0 bottom-0 w-1.5 cursor-ew-resize hover:bg-amber-400/60 transition-colors z-40"
                title="Drag to resize Simulation Tree"
              />
            </div>
          )}
        </div>

        {/* Bottom Output Terminal Overlay (spans between left & right panels) */}
        <div
          style={{
            left: `${effectiveLeftW}px`,
            right: `${effectiveRightW}px`,
          }}
          className="absolute bottom-0 z-20 shadow-[0_-2px_8px_rgba(0,0,0,0.06)]"
        >
          <BottomTerminal
            logs={logs}
            validationIssues={validationIssues}
            onClearLogs={() => setLogs([])}
            height={terminalHeight}
            onHeightChange={setTerminalHeight}
            isCollapsed={isTerminalCollapsed}
            onToggleCollapse={() => setIsTerminalCollapsed(!isTerminalCollapsed)}
            gcodePreview={gcodeResult.gcode}
          />
        </div>

        {/* Right Resizable Sidebar Overlay: PropertyManager */}
        <div
          style={{ width: `${effectiveRightW}px` }}
          className="absolute right-0 top-0 bottom-0 z-20 flex flex-col shadow-md"
        >
          {isPropsCollapsed ? (
            <div className="h-full bg-[#EFEFEF] border-l border-gray-300 flex flex-col items-center py-2">
              <button
                onClick={() => setIsPropsCollapsed(false)}
                className="p-1 hover:bg-gray-200 text-gray-600 hover:text-gray-900 rounded"
                title="Expand Properties"
              >
                <PanelRight className="w-4 h-4" />
              </button>
              <span className="text-[10px] text-gray-500 font-bold uppercase tracking-widest mt-10 transform rotate-90 whitespace-nowrap">
                Properties
              </span>
            </div>
          ) : (
            <div className="h-full w-full relative flex flex-col">
              <div
                onMouseDown={startResizeRight}
                className="absolute top-0 left-0 bottom-0 w-1.5 cursor-ew-resize hover:bg-amber-400/60 transition-colors z-40"
                title="Drag to resize Properties"
              />
              {activeEvaluateTool && !pendingObject ? (
                <EvaluatePanel
                  project={project}
                  activeTool={activeEvaluateTool}
                  onChangeTool={(nextTool) => {
                    if (activeEvaluateTool === 'measure' && nextTool !== 'measure') {
                      setMeasurePicks([null, null]);
                    }
                    setActiveEvaluateTool(nextTool);
                  }}
                  onClose={() => {
                    setMeasurePicks([null, null]);
                    setActiveEvaluateTool(null);
                  }}
                  measureSnapMode={measureSnapMode}
                  onChangeSnapMode={setMeasureSnapMode}
                  measurePicks={measurePicks}
                  onClearMeasure={() => setMeasurePicks([null, null])}
                  onSwapMeasure={() => setMeasurePicks(([a, b]) => [b, a])}
                  selectedMaterialId={selectedMaterialId}
                  onChangeMaterialId={setSelectedMaterialId}
                  customDensity={customDensity}
                  onChangeCustomDensity={setCustomDensity}
                  isBoxSelectMode={isBoxSelectMode}
                  onToggleBoxSelectMode={() => {
                    setIsBoxSelectMode((b) => !b);
                    setIsMoveMode(false);
                  }}
                  onSelectGroupIds={(ids) => handleGroupSelectObjects(ids, false)}
                  showCenterOfMassMarker={showComMarker}
                  onToggleCenterOfMassMarker={() => setShowComMarker((c) => !c)}
                />
              ) : (
                <PropertyManager
                  project={project}
                  pendingObject={pendingObject}
                  onConfirmPending={handleConfirmPending}
                  onCancelPending={handleCancelPending}
                  onUpdateProperties={handleUpdateProperties}
                  onUpdateReferences={handleUpdateReferences}
                  onRenameObject={handleRenameObject}
                  onUpdatePendingProperties={handleUpdatePendingProperties}
                  onUpdatePendingReferences={handleUpdatePendingReferences}
                  onUpdateGlobalOrigin={handleUpdateGlobalOrigin}
                  onUpdateMachineVariables={handleUpdateMachineVariables}
                  onRecalculateToolpath={handleRecalculateToolpath}
                  onOpenCsvModal={(paramId) => openCsvModalFor(paramId)}
                  onOpenRulesModal={(rulesId) => openRulesModalFor(rulesId)}
                  onOpenStrategyModal={(stratId) => openStrategyModalFor(stratId)}
                  onUpdateStrategyVars={handleUpdateStrategyVars}
                  onLogRejection={handleLogRejection}
                  onSelectObject={(id) => handleSelectObject(id)}
                  onOpenEvaluateTool={handleOpenEvaluateTool}
                  onDeleteSelectedGroup={handleDeleteSelectedGroup}
                />
              )}
              <button
                onClick={() => setIsPropsCollapsed(true)}
                className="absolute top-1.5 right-1.5 p-1 hover:bg-gray-200 text-gray-500 hover:text-gray-900 rounded"
                title="Collapse Properties"
              >
                <PanelRightClose className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Modals */}
      <CSVImportModal
        isOpen={isCsvModalOpen}
        onClose={() => setIsCsvModalOpen(false)}
        parameterObjects={parameterObjects}
        activeParamId={modalParamId}
        onApplyDataset={handleApplyDataset}
      />

      <MachineSettingsModal
        isOpen={isMachineModalOpen}
        onClose={() => setIsMachineModalOpen(false)}
        ruleSetObjects={ruleSetObjects}
        activeRulesObjId={modalRulesId}
        machineVariables={project.machineVariables ?? {}}
        onUpdateMachineVariables={handleUpdateMachineVariables}
        onSaveRules={handleSaveRules}
      />

      <StrategyBuilderModal
        isOpen={isStrategyModalOpen}
        onClose={() => setIsStrategyModalOpen(false)}
        strategyObjects={strategyObjects}
        activeStrategyId={modalStrategyId}
        globalMachineVariables={project.machineVariables ?? {}}
        onSaveStrategy={handleSaveStrategy}
      />

      <GCodeViewerModal
        isOpen={isGCodeModalOpen}
        onClose={() => setIsGCodeModalOpen(false)}
        gcode={gcodeResult.gcode}
        projectName={project.name}
        warnings={gcodeResult.warnings}
        errors={gcodeResult.errors}
        estimatedTimeSeconds={totalEstimatedTimeSeconds}
      />

      <InfoModal isOpen={isInfoModalOpen} onClose={() => setIsInfoModalOpen(false)} />
    </div>
  );
};

export default App;
