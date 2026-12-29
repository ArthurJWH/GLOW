import React, { useState } from 'react';
import type { Project } from '../../core/types';
import {
  FolderTree,
  Plus,
  Trash2,
  Eye,
  EyeOff,
  ChevronRight,
  ChevronDown,
  Box,
  Layers,
  Minus,
  Square,
  Circle,
  FileSpreadsheet,
  GitCommit,
  CheckCircle2,
  AlertCircle,
  Clock,
  Crosshair,
  GripVertical,
  Cpu,
  Code2,
  AlertTriangle,
  Copy,
  Sliders,
  RefreshCw,
  Scale,
  Pencil,
  Route,
} from 'lucide-react';
import { sanitizeStandardName } from '../../core/project/projectManager';
import type { EvaluateToolType } from '../evaluate/EvaluatePanel';

interface FeatureTreeProps {
  project: Project;
  onSelectObject: (id: string | null, additive?: boolean) => void;
  onAddObject: (type: string, name?: string) => void;
  onDeleteObject: (id: string) => void;
  onToggleVisibility: (id: string) => void;
  onReorderObjects: (draggedId: string, targetId: string, position: 'before' | 'after') => void;
  onOpenCsvModal: (paramObjId: string) => void;
  onOpenRulesModal: (rulesObjId: string) => void;
  onOpenStrategyModal: (strategyObjId: string) => void;
  toolpathPreviewMap: Record<string, boolean>;
  showToolpathsGlobal: boolean;
  onToggleToolpathPreview: (geometryId: string) => void;
  onRenameObject: (id: string, name: string) => void;
  renamingObjectId: string | null;
  onSetRenamingObjectId: (id: string | null) => void;
  onRecalculateToolpath: (geometryId: string) => void;
  onDuplicateObject: (id: string) => void;
  onOpenEvaluateTool: (tool: EvaluateToolType) => void;
}

export const FeatureTree: React.FC<FeatureTreeProps> = ({
  project,
  onSelectObject,
  onAddObject,
  onDeleteObject,
  onToggleVisibility,
  onReorderObjects,
  onOpenCsvModal,
  onOpenRulesModal,
  onOpenStrategyModal,
  toolpathPreviewMap,
  showToolpathsGlobal,
  onToggleToolpathPreview,
  onRenameObject,
  renamingObjectId,
  onSetRenamingObjectId,
  onRecalculateToolpath,
  onDuplicateObject,
  onOpenEvaluateTool,
}) => {
  const [showAddMenu, setShowAddMenu] = useState(false);
  const [expandedNodes, setExpandedNodes] = useState<Record<string, boolean>>({
    root: true,
    substrates: true,
    parameters: true,
    machines: true,
    codeRules: true,
    strategies: true,
    geometries: true,
  });

  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<{
    id: string;
    position: 'before' | 'after';
  } | null>(null);

  const [renameDraft, setRenameDraft] = useState('');
  const [treeContextMenu, setTreeContextMenu] = useState<{
    visible: boolean;
    x: number;
    y: number;
    targetId: string | null;
  }>({ visible: false, x: 0, y: 0, targetId: null });

  React.useEffect(() => {
    if (renamingObjectId) {
      const obj = project.objects.find((o) => o.id === renamingObjectId);
      if (obj) setRenameDraft(obj.name);
    }
  }, [renamingObjectId, project.objects]);

  React.useEffect(() => {
    if (!treeContextMenu.visible) return;
    const closeMenu = () => setTreeContextMenu({ visible: false, x: 0, y: 0, targetId: null });
    window.addEventListener('click', closeMenu);
    return () => window.removeEventListener('click', closeMenu);
  }, [treeContextMenu.visible]);

  const startInlineRename = (id: string, currentName: string) => {
    setRenameDraft(currentName);
    onSetRenamingObjectId(id);
  };

  const commitInlineRename = (id: string) => {
    const trimmed = sanitizeStandardName(renameDraft).trim();
    if (trimmed) {
      onRenameObject(id, trimmed);
    }
    onSetRenamingObjectId(null);
  };

  const openTreeContextMenu = (e: React.MouseEvent, targetId: string) => {
    e.preventDefault();
    e.stopPropagation();
    setTreeContextMenu({
      visible: true,
      x: Math.min(e.clientX, window.innerWidth - 220),
      y: Math.min(e.clientY, window.innerHeight - 280),
      targetId,
    });
  };

  const selectedSet = new Set(
    project.selectedObjectIds && project.selectedObjectIds.length > 0
      ? project.selectedObjectIds
      : project.selectedObjectId
      ? [project.selectedObjectId]
      : []
  );

  const toggleExpand = (nodeKey: string) => {
    setExpandedNodes((prev) => ({ ...prev, [nodeKey]: !prev[nodeKey] }));
  };

  const substrates = project.objects.filter((o) => o.type.startsWith('substrate.'));
  const parameterSets = project.objects.filter((o) => o.type.startsWith('parameters.'));
  const machineProfiles = project.objects.filter((o) => o.type === 'machine.profile');
  const codeRuleSets = project.objects.filter((o) => o.type === 'machine.code-rules');
  const strategies = project.objects.filter((o) => o.type === 'manufacturing.strategy');
  const geometryObjs = project.objects.filter((o) => o.type.startsWith('geometry.'));

  const gOrigin = project.globalOrigin ?? { x: 0, y: 0, z: 0 };

  const getGeomIcon = (type: string) => {
    switch (type) {
      case 'geometry.track':
        return <Minus className="w-3.5 h-3.5 text-blue-700" />;
      case 'geometry.wall':
        return <Layers className="w-3.5 h-3.5 text-blue-700" />;
      case 'geometry.cube':
      default:
        return <Box className="w-3.5 h-3.5 text-blue-700" />;
    }
  };

  const handleDragStart = (e: React.DragEvent, id: string) => {
    setDraggedId(id);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', id);
  };

  const handleDragOver = (e: React.DragEvent, targetId: string) => {
    e.preventDefault();
    if (!draggedId || draggedId === targetId) return;

    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const midY = rect.top + rect.height / 2;
    const position: 'before' | 'after' = e.clientY < midY ? 'before' : 'after';

    if (dropTarget?.id !== targetId || dropTarget?.position !== position) {
      setDropTarget({ id: targetId, position });
    }
  };

  const handleDrop = (e: React.DragEvent, targetId: string) => {
    e.preventDefault();
    if (draggedId && draggedId !== targetId && dropTarget) {
      onReorderObjects(draggedId, targetId, dropTarget.position);
    }
    setDraggedId(null);
    setDropTarget(null);
  };

  const handleDragEnd = () => {
    setDraggedId(null);
    setDropTarget(null);
  };

  const renderSectionHeader = (
    key: string,
    title: string,
    count: number,
    onQuickAdd?: () => void,
    quickAddTitle?: string
  ) => (
    <div className="pt-1.5 pb-0.5 px-1 text-[10px] font-bold text-gray-500 uppercase tracking-wider flex items-center justify-between">
      <div
        onClick={() => toggleExpand(key)}
        className="flex items-center space-x-1 cursor-pointer hover:text-gray-800 flex-1"
      >
        {expandedNodes[key] ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
        <span>{title}</span>
        <span className="font-mono font-normal text-gray-400">({count})</span>
      </div>
      {onQuickAdd && (
        <button
          onClick={(e) => {
            e.stopPropagation();
            onQuickAdd();
          }}
          className="p-0.5 hover:bg-gray-200 rounded text-gray-500 hover:text-blue-600"
          title={quickAddTitle || `Add ${title}`}
        >
          <Plus className="w-3 h-3" />
        </button>
      )}
    </div>
  );

  const handleTreeKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const t = e.target as HTMLElement | null;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT')) {
      return;
    }

    if (e.ctrlKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
      const scrollEl = e.currentTarget.querySelector('[data-tree-scroll="true"]');
      if (scrollEl) {
        e.preventDefault();
        scrollEl.scrollBy({ top: e.key === 'ArrowDown' ? 60 : -60, behavior: 'smooth' });
      }
      return;
    }

    const navigableIds: string[] = [
      'global-origin',
      'global-indices',
      ...(expandedNodes.substrates ? substrates.map((s) => s.id) : []),
      ...(expandedNodes.parameters ? parameterSets.map((p) => p.id) : []),
      ...(expandedNodes.machines ? machineProfiles.map((m) => m.id) : []),
      ...(expandedNodes.codeRules ? codeRuleSets.map((r) => r.id) : []),
      ...(expandedNodes.strategies ? strategies.map((s) => s.id) : []),
      ...(expandedNodes.geometries ? geometryObjs.map((g) => g.id) : []),
    ];

    if (navigableIds.length === 0) return;

    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const currIdx = project.selectedObjectId
        ? navigableIds.indexOf(project.selectedObjectId)
        : -1;
      const nextIdx =
        e.key === 'ArrowDown'
          ? (currIdx + 1) % navigableIds.length
          : (currIdx - 1 + navigableIds.length) % navigableIds.length;
      onSelectObject(navigableIds[nextIdx]);
    } else if (e.key === 'F2' && project.selectedObjectId) {
      const targetObj = project.objects.find((o) => o.id === project.selectedObjectId);
      if (targetObj) {
        e.preventDefault();
        startInlineRename(targetObj.id, targetObj.name);
      }
    } else if ((e.key === 'Delete' || e.key === 'Backspace') && project.selectedObjectId) {
      const targetObj = project.objects.find((o) => o.id === project.selectedObjectId);
      if (targetObj) {
        e.preventDefault();
        onDeleteObject(targetObj.id);
      }
    }
  };

  return (
    <div
      tabIndex={0}
      data-feature-tree="true"
      onKeyDown={handleTreeKeyDown}
      className="flex flex-col h-full bg-[#F8F9FA] border-r border-gray-300 text-xs text-gray-800 select-none focus:outline-none"
    >
      {/* Header */}
      <div className="flex items-center justify-between px-3 py-2 border-b border-gray-300 bg-[#EFEFEF] pr-8">
        <div className="flex items-center space-x-1.5 font-semibold text-gray-800 text-[11px] uppercase tracking-wider">
          <FolderTree className="w-3.5 h-3.5 text-blue-600" />
          <span>Simulation Tree</span>
        </div>

        <div className="relative">
          <button
            onClick={() => setShowAddMenu(!showAddMenu)}
            className="flex items-center space-x-1 bg-blue-600 hover:bg-blue-700 text-white px-2 py-0.5 rounded text-xs font-medium transition-colors shadow-2xs"
          >
            <Plus className="w-3 h-3" />
            <span>Insert</span>
          </button>

          {showAddMenu && (
            <div
              className="absolute right-0 top-full mt-1 w-52 bg-white border border-gray-300 rounded-md shadow-xl py-1 z-50 text-xs text-gray-800"
              onMouseLeave={() => setShowAddMenu(false)}
            >
              <div className="px-2.5 py-1 text-[10px] uppercase font-bold text-gray-500 tracking-wider bg-gray-50">
                Geometries
              </div>
              <button
                onClick={() => {
                  onAddObject('geometry.track', 'Single Track');
                  setShowAddMenu(false);
                }}
                className="w-full text-left px-3 py-1.5 hover:bg-gray-100 flex items-center space-x-2"
              >
                <Minus className="w-3.5 h-3.5 text-blue-700" />
                <span>Single Track</span>
              </button>
              <button
                onClick={() => {
                  onAddObject('geometry.wall', 'Thin Wall');
                  setShowAddMenu(false);
                }}
                className="w-full text-left px-3 py-1.5 hover:bg-gray-100 flex items-center space-x-2"
              >
                <Layers className="w-3.5 h-3.5 text-blue-700" />
                <span>Thin Wall</span>
              </button>
              <button
                onClick={() => {
                  onAddObject('geometry.cube', 'Cube');
                  setShowAddMenu(false);
                }}
                className="w-full text-left px-3 py-1.5 hover:bg-gray-100 flex items-center space-x-2"
              >
                <Box className="w-3.5 h-3.5 text-blue-700" />
                <span>Cube / Prism</span>
              </button>

              <div className="border-t border-gray-200 my-1" />
              <div className="px-2.5 py-1 text-[10px] uppercase font-bold text-gray-500 tracking-wider bg-gray-50">
                Substrates (Print Beds)
              </div>
              <button
                onClick={() => {
                  onAddObject('substrate.rectangle', 'Substrate');
                  setShowAddMenu(false);
                }}
                className="w-full text-left px-3 py-1.5 hover:bg-blue-50 flex items-center space-x-2"
              >
                <Square className="w-3.5 h-3.5 text-gray-600" />
                <span>Rectangle Plate</span>
              </button>
              <button
                onClick={() => {
                  onAddObject('substrate.circle', 'Substrate');
                  setShowAddMenu(false);
                }}
                className="w-full text-left px-3 py-1.5 hover:bg-blue-50 flex items-center space-x-2"
              >
                <Circle className="w-3.5 h-3.5 text-gray-600" />
                <span>Circular Disc</span>
              </button>

              <div className="border-t border-gray-200 my-1" />
              <div className="px-2.5 py-1 text-[10px] uppercase font-bold text-gray-500 tracking-wider bg-gray-50">
                Setup Objects
              </div>
              <button
                onClick={() => {
                  onAddObject('parameters.csv', 'Parameter Set');
                  setShowAddMenu(false);
                }}
                className="w-full text-left px-3 py-1.5 hover:bg-gray-100 flex items-center space-x-2"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
                <span>New Parameter Set</span>
              </button>
              <button
                onClick={() => {
                  onAddObject('machine.profile', 'Machine Setting');
                  setShowAddMenu(false);
                }}
                className="w-full text-left px-3 py-1.5 hover:bg-gray-100 flex items-center space-x-2"
              >
                <Cpu className="w-3.5 h-3.5 text-slate-700" />
                <span>New Machine Setting</span>
              </button>
              <button
                onClick={() => {
                  onAddObject('machine.code-rules', 'Custom Code Rules');
                  setShowAddMenu(false);
                }}
                className="w-full text-left px-3 py-1.5 hover:bg-gray-100 flex items-center space-x-2"
              >
                <Code2 className="w-3.5 h-3.5 text-slate-700" />
                <span>New Custom Code Rules</span>
              </button>
              <button
                onClick={() => {
                  onAddObject('manufacturing.strategy', 'Custom Strategy');
                  setShowAddMenu(false);
                }}
                className="w-full text-left px-3 py-1.5 hover:bg-gray-100 flex items-center space-x-2"
              >
                <Route className="w-3.5 h-3.5 text-slate-700" />
                <span>New Custom Strategy</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Tree Content */}
      <div
        data-tree-scroll="true"
        className="flex-1 overflow-y-auto p-1.5 space-y-1 bg-white"
      >
        {/* Project Root */}
        <div className="flex items-center space-x-1 py-1 px-1 rounded text-gray-900 font-semibold">
          <button onClick={() => toggleExpand('root')} className="p-0.5 hover:bg-gray-200 rounded">
            {expandedNodes.root ? (
              <ChevronDown className="w-3.5 h-3.5 text-gray-500" />
            ) : (
              <ChevronRight className="w-3.5 h-3.5 text-gray-500" />
            )}
          </button>
          <span className="truncate">{project.name}</span>
        </div>

        {expandedNodes.root && (
          <div className="pl-2.5 space-y-1">
            {/* Global Origin */}
            <div
              onClick={() => onSelectObject('global-origin')}
              onContextMenu={(e) => openTreeContextMenu(e, 'global-origin')}
              className={`group flex items-center justify-between py-1 px-2 rounded cursor-pointer transition-colors ${
                project.selectedObjectId === 'global-origin'
                  ? 'bg-blue-50 text-blue-950 border border-blue-400 font-medium'
                  : 'hover:bg-gray-100 text-gray-700'
              }`}
            >
              <div className="flex items-center space-x-2 truncate">
                <Crosshair className="w-3.5 h-3.5 text-gray-700 flex-shrink-0" />
                <span className="truncate">Global Origin (G54)</span>
              </div>
              <span className="text-[10px] text-gray-500 font-mono">
                ({gOrigin.x},{gOrigin.y},{gOrigin.z})
              </span>
            </div>

            {/* Global Machine Indices */}
            <div
              onClick={() => onSelectObject('global-indices')}
              onContextMenu={(e) => openTreeContextMenu(e, 'global-indices')}
              className={`group flex items-center justify-between py-1 px-2 rounded cursor-pointer transition-colors ${
                project.selectedObjectId === 'global-indices'
                  ? 'bg-blue-50 text-blue-950 border border-blue-400 font-medium'
                  : 'hover:bg-gray-100 text-gray-700'
              }`}
            >
              <div className="flex items-center space-x-2 truncate">
                <Sliders className="w-3.5 h-3.5 text-slate-700 flex-shrink-0" />
                <span className="truncate">Machine Indices (Global)</span>
              </div>
              <span className="text-[10px] text-gray-500 font-mono">
                {Object.keys(project.machineVariables ?? {}).length} vars
              </span>
            </div>

            {/* SUBSTRATES FOLDER */}
            {renderSectionHeader(
              'substrates',
              'Substrates',
              substrates.length,
              () => onAddObject('substrate.rectangle', 'Substrate'),
              'Add Rectangular Substrate'
            )}
            {expandedNodes.substrates &&
              substrates.map((sub) => {
                const isSelected = selectedSet.has(sub.id);
                const isRenaming = renamingObjectId === sub.id;
                return (
                  <div
                    key={sub.id}
                    onClick={(e) => onSelectObject(sub.id, e.ctrlKey || e.metaKey || e.shiftKey)}
                    onDoubleClick={() => startInlineRename(sub.id, sub.name)}
                    onContextMenu={(e) => openTreeContextMenu(e, sub.id)}
                    className={`ml-2 group flex items-center justify-between py-1 px-2 rounded cursor-pointer transition-colors ${
                      isSelected
                        ? 'bg-blue-600 text-white shadow-2xs'
                        : 'hover:bg-gray-100 text-gray-800'
                    }`}
                  >
                    <div className="flex items-center space-x-2 truncate flex-1 mr-1">
                      {sub.type === 'substrate.circle' ? (
                        <Circle className={`w-3.5 h-3.5 flex-shrink-0 ${isSelected ? 'text-amber-300' : 'text-gray-600'}`} />
                      ) : (
                        <Square className={`w-3.5 h-3.5 flex-shrink-0 ${isSelected ? 'text-amber-300' : 'text-gray-600'}`} />
                      )}
                      {isRenaming ? (
                        <input
                          type="text"
                          autoFocus
                          value={renameDraft}
                          onFocus={(e) => e.target.select()}
                          onClick={(e) => e.stopPropagation()}
                          onChange={(e) => setRenameDraft(sanitizeStandardName(e.target.value))}
                          onBlur={() => commitInlineRename(sub.id)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') commitInlineRename(sub.id);
                            if (e.key === 'Escape') onSetRenamingObjectId(null);
                          }}
                          className="bg-white text-gray-900 border border-amber-400 rounded px-1 py-0 text-xs font-medium w-full focus:outline-none"
                        />
                      ) : (
                        <span className="truncate font-medium">{sub.name}</span>
                      )}
                    </div>
                    <div className="flex items-center space-x-0.5">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleVisibility(sub.id);
                        }}
                        className={`p-0.5 rounded ${isSelected ? 'text-blue-100 hover:text-white' : 'text-gray-400 hover:text-gray-800'}`}
                      >
                        {sub.visible ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                      </button>
                      {substrates.length > 1 && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteObject(sub.id);
                          }}
                          className={`p-0.5 rounded opacity-0 group-hover:opacity-100 ${
                            isSelected ? 'text-blue-100 hover:text-red-200' : 'text-gray-400 hover:text-red-600'
                          }`}
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}

            {/* PARAMETER SETS FOLDER */}
            {renderSectionHeader(
              'parameters',
              'Parameter Sets',
              parameterSets.length,
              () => onAddObject('parameters.csv', 'Parameter Set'),
              'Add Parameter Set'
            )}
            {expandedNodes.parameters &&
              parameterSets.map((param) => {
                const isSelected = selectedSet.has(param.id);
                const isRenaming = renamingObjectId === param.id;
                const ds = param.metadata?.dataset;
                return (
                  <div
                    key={param.id}
                    onClick={(e) => onSelectObject(param.id, e.ctrlKey || e.metaKey || e.shiftKey)}
                    onDoubleClick={() => onOpenCsvModal(param.id)}
                    onContextMenu={(e) => openTreeContextMenu(e, param.id)}
                    className={`ml-2 group flex items-center justify-between py-1 px-2 rounded cursor-pointer transition-colors ${
                      isSelected
                        ? 'bg-blue-600 text-white shadow-2xs'
                        : 'hover:bg-gray-100 text-gray-800'
                    }`}
                  >
                    <div className="flex items-center space-x-2 truncate flex-1 mr-1">
                      <FileSpreadsheet className={`w-3.5 h-3.5 flex-shrink-0 ${isSelected ? 'text-amber-300' : 'text-emerald-600'}`} />
                      {isRenaming ? (
                        <input
                          type="text"
                          autoFocus
                          value={renameDraft}
                          onFocus={(e) => e.target.select()}
                          onClick={(e) => e.stopPropagation()}
                          onChange={(e) => setRenameDraft(sanitizeStandardName(e.target.value))}
                          onBlur={() => commitInlineRename(param.id)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') commitInlineRename(param.id);
                            if (e.key === 'Escape') onSetRenamingObjectId(null);
                          }}
                          className="bg-white text-gray-900 border border-amber-400 rounded px-1 py-0 text-xs font-medium w-full focus:outline-none"
                        />
                      ) : (
                        <span className="truncate font-medium">{param.name}</span>
                      )}
                    </div>
                    <div className="flex items-center space-x-1">
                      <span
                        className={`text-[9px] px-1 rounded ${
                          isSelected
                            ? 'bg-blue-700 text-blue-100'
                            : 'bg-gray-100 border border-gray-300 text-gray-600'
                        }`}
                      >
                        {ds ? `${ds.rows.length}r` : 'Def'}
                      </span>
                      {parameterSets.length > 1 && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteObject(param.id);
                          }}
                          className={`p-0.5 rounded opacity-0 group-hover:opacity-100 ${
                            isSelected ? 'text-blue-100 hover:text-red-200' : 'text-gray-400 hover:text-red-600'
                          }`}
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}

            {/* MACHINE SETTINGS FOLDER */}
            {renderSectionHeader(
              'machines',
              'Machine Settings',
              machineProfiles.length,
              () => onAddObject('machine.profile', 'Machine Setting'),
              'Add Machine Setting'
            )}
            {expandedNodes.machines &&
              machineProfiles.map((mach) => {
                const isSelected = selectedSet.has(mach.id);
                const isRenaming = renamingObjectId === mach.id;
                return (
                  <div
                    key={mach.id}
                    onClick={(e) => onSelectObject(mach.id, e.ctrlKey || e.metaKey || e.shiftKey)}
                    onDoubleClick={() => startInlineRename(mach.id, mach.name)}
                    onContextMenu={(e) => openTreeContextMenu(e, mach.id)}
                    className={`ml-2 group flex items-center justify-between py-1 px-2 rounded cursor-pointer transition-colors ${
                      isSelected
                        ? 'bg-blue-600 text-white shadow-2xs'
                        : 'hover:bg-gray-100 text-gray-800'
                    }`}
                  >
                    <div className="flex items-center space-x-2 truncate flex-1 mr-1">
                      <Cpu className={`w-3.5 h-3.5 flex-shrink-0 ${isSelected ? 'text-white' : 'text-slate-700'}`} />
                      {isRenaming ? (
                        <input
                          type="text"
                          autoFocus
                          value={renameDraft}
                          onFocus={(e) => e.target.select()}
                          onClick={(e) => e.stopPropagation()}
                          onChange={(e) => setRenameDraft(sanitizeStandardName(e.target.value))}
                          onBlur={() => commitInlineRename(mach.id)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') commitInlineRename(mach.id);
                            if (e.key === 'Escape') onSetRenamingObjectId(null);
                          }}
                          className="bg-white text-gray-900 border border-amber-400 rounded px-1 py-0 text-xs font-medium w-full focus:outline-none"
                        />
                      ) : (
                        <span className="truncate font-medium">{mach.name}</span>
                      )}
                    </div>
                    {machineProfiles.length > 1 && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteObject(mach.id);
                        }}
                        className={`p-0.5 rounded opacity-0 group-hover:opacity-100 ${
                          isSelected ? 'text-blue-100 hover:text-red-200' : 'text-gray-400 hover:text-red-600'
                        }`}
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                );
              })}

            {/* CUSTOM CODE RULES FOLDER */}
            {renderSectionHeader(
              'codeRules',
              'Custom Code Rules',
              codeRuleSets.length,
              () => onAddObject('machine.code-rules', 'Custom Code Rules'),
              'Add Custom Code Rule Set'
            )}
            {expandedNodes.codeRules &&
              codeRuleSets.map((rs) => {
                const isSelected = selectedSet.has(rs.id);
                const isRenaming = renamingObjectId === rs.id;
                const ruleCount = Array.isArray(rs.metadata?.rules)
                  ? rs.metadata.rules.filter((r: any) => r.enabled).length
                  : 0;
                return (
                  <div
                    key={rs.id}
                    onClick={(e) => onSelectObject(rs.id, e.ctrlKey || e.metaKey || e.shiftKey)}
                    onDoubleClick={() => onOpenRulesModal(rs.id)}
                    onContextMenu={(e) => openTreeContextMenu(e, rs.id)}
                    className={`ml-2 group flex items-center justify-between py-1 px-2 rounded cursor-pointer transition-colors ${
                      isSelected
                        ? 'bg-blue-600 text-white shadow-2xs'
                        : 'hover:bg-gray-100 text-gray-800'
                    }`}
                  >
                    <div className="flex items-center space-x-2 truncate flex-1 mr-1">
                      <Code2 className={`w-3.5 h-3.5 flex-shrink-0 ${isSelected ? 'text-white' : 'text-slate-700'}`} />
                      {isRenaming ? (
                        <input
                          type="text"
                          autoFocus
                          value={renameDraft}
                          onFocus={(e) => e.target.select()}
                          onClick={(e) => e.stopPropagation()}
                          onChange={(e) => setRenameDraft(sanitizeStandardName(e.target.value))}
                          onBlur={() => commitInlineRename(rs.id)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') commitInlineRename(rs.id);
                            if (e.key === 'Escape') onSetRenamingObjectId(null);
                          }}
                          className="bg-white text-gray-900 border border-amber-400 rounded px-1 py-0 text-xs font-medium w-full focus:outline-none"
                        />
                      ) : (
                        <span className="truncate font-medium">{rs.name}</span>
                      )}
                    </div>
                    <div className="flex items-center space-x-1">
                      <span
                        className={`text-[9px] px-1 rounded ${
                          isSelected
                            ? 'bg-blue-700 text-blue-100'
                            : 'bg-gray-100 border border-gray-300 text-gray-600'
                        }`}
                      >
                        {ruleCount}
                      </span>
                      {codeRuleSets.length > 1 && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteObject(rs.id);
                          }}
                          className={`p-0.5 rounded opacity-0 group-hover:opacity-100 ${
                            isSelected ? 'text-blue-100 hover:text-red-200' : 'text-gray-400 hover:text-red-600'
                          }`}
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}

            {/* MANUFACTURING STRATEGIES FOLDER */}
            {renderSectionHeader(
              'strategies',
              'Manufacturing Strategies',
              strategies.length,
              () => onAddObject('manufacturing.strategy', 'Custom Strategy'),
              'Add Custom Manufacturing Strategy'
            )}
            {expandedNodes.strategies &&
              strategies.map((strat) => {
                const isSelected = selectedSet.has(strat.id);
                const isRenaming = renamingObjectId === strat.id;
                const modeLabel = strat.properties.mode === 'script' ? 'Script' : 'Param';
                return (
                  <div
                    key={strat.id}
                    onClick={(e) => onSelectObject(strat.id, e.ctrlKey || e.metaKey || e.shiftKey)}
                    onDoubleClick={() => onOpenStrategyModal(strat.id)}
                    onContextMenu={(e) => openTreeContextMenu(e, strat.id)}
                    className={`ml-2 group flex items-center justify-between py-1 px-2 rounded cursor-pointer transition-colors ${
                      isSelected
                        ? 'bg-blue-600 text-white shadow-2xs'
                        : 'hover:bg-gray-100 text-gray-800'
                    }`}
                  >
                    <div className="flex items-center space-x-2 truncate flex-1 mr-1">
                      <Route className={`w-3.5 h-3.5 flex-shrink-0 ${isSelected ? 'text-white' : 'text-slate-700'}`} />
                      {isRenaming ? (
                        <input
                          type="text"
                          autoFocus
                          value={renameDraft}
                          onFocus={(e) => e.target.select()}
                          onClick={(e) => e.stopPropagation()}
                          onChange={(e) => setRenameDraft(sanitizeStandardName(e.target.value))}
                          onBlur={() => commitInlineRename(strat.id)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') commitInlineRename(strat.id);
                            if (e.key === 'Escape') onSetRenamingObjectId(null);
                          }}
                          className="bg-white text-gray-900 border border-blue-400 rounded px-1 py-0 text-xs font-medium w-full focus:outline-none"
                        />
                      ) : (
                        <span className="truncate font-medium">{strat.name}</span>
                      )}
                    </div>
                    <div className="flex items-center space-x-1">
                      <span
                        className={`text-[9px] px-1 rounded ${
                          isSelected
                            ? 'bg-blue-700 text-blue-100'
                            : 'bg-gray-100 border border-gray-300 text-gray-600'
                        }`}
                      >
                        {modeLabel}
                      </span>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteObject(strat.id);
                        }}
                        className={`p-0.5 rounded opacity-0 group-hover:opacity-100 ${
                          isSelected ? 'text-blue-100 hover:text-red-200' : 'text-gray-400 hover:text-red-600'
                        }`}
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                );
              })}

            {/* GEOMETRIES FOLDER (Drag-and-Drop Reorderable) */}
            {renderSectionHeader('geometries', 'Geometries', geometryObjs.length)}
            {expandedNodes.geometries && (
              <div className="space-y-0.5 ml-1">
                {geometryObjs.map((obj) => {
                  const isSelected = selectedSet.has(obj.id);
                  const isRenaming = renamingObjectId === obj.id;
                  const toolpath = project.toolpaths[obj.id];
                  const isDragging = draggedId === obj.id;
                  const isDropBefore =
                    dropTarget?.id === obj.id && dropTarget.position === 'before';
                  const isDropAfter =
                    dropTarget?.id === obj.id && dropTarget.position === 'after';

                  const parentSub = project.objects.find((o) => o.id === obj.references?.substrate);
                  const hasWarning = toolpath?.diagnostics.some((d) => d.severity === 'warning');

                  return (
                    <div
                      key={obj.id}
                      draggable={!isRenaming}
                      onDragStart={(e) => handleDragStart(e, obj.id)}
                      onDragOver={(e) => handleDragOver(e, obj.id)}
                      onDrop={(e) => handleDrop(e, obj.id)}
                      onDragEnd={handleDragEnd}
                      className={`space-y-0.5 transition-opacity ${
                        isDragging ? 'opacity-40' : 'opacity-100'
                      } ${isDropBefore ? 'border-t-2 border-amber-500 pt-0.5' : ''} ${
                        isDropAfter ? 'border-b-2 border-amber-500 pb-0.5' : ''
                      }`}
                    >
                      <div
                        onClick={(e) => onSelectObject(obj.id, e.ctrlKey || e.metaKey || e.shiftKey)}
                        onDoubleClick={() => startInlineRename(obj.id, obj.name)}
                        onContextMenu={(e) => openTreeContextMenu(e, obj.id)}
                        className={`group flex items-center justify-between py-1 px-1.5 rounded cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-blue-600 text-white shadow-2xs'
                            : 'hover:bg-gray-100 text-gray-800'
                        }`}
                      >
                        <div className="flex items-center space-x-1.5 truncate flex-1 mr-1">
                          <GripVertical
                            className={`w-3 h-3 flex-shrink-0 cursor-grab ${
                              isSelected
                                ? 'text-blue-200'
                                : 'text-gray-300 group-hover:text-gray-500'
                            }`}
                          />
                          {isSelected ? (
                            <span className="text-amber-300 flex-shrink-0">
                              {getGeomIcon(obj.type)}
                            </span>
                          ) : (
                            getGeomIcon(obj.type)
                          )}
                          {isRenaming ? (
                            <input
                              type="text"
                              autoFocus
                              value={renameDraft}
                              onFocus={(e) => e.target.select()}
                              onClick={(e) => e.stopPropagation()}
                              onChange={(e) => setRenameDraft(sanitizeStandardName(e.target.value))}
                              onBlur={() => commitInlineRename(obj.id)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') commitInlineRename(obj.id);
                                if (e.key === 'Escape') onSetRenamingObjectId(null);
                              }}
                              className="bg-white text-gray-900 border border-amber-400 rounded px-1 py-0 text-xs font-medium w-full focus:outline-none"
                            />
                          ) : (
                            <span className="truncate font-medium">{obj.name}</span>
                          )}
                          {!isRenaming && parentSub && substrates.length > 1 && (
                            <span
                              className={`text-[9px] px-1 rounded truncate max-w-[60px] ${
                                isSelected ? 'bg-blue-700 text-blue-100' : 'bg-gray-100 text-gray-500'
                              }`}
                              title={`On ${parentSub.name}`}
                            >
                              {parentSub.name}
                            </span>
                          )}
                        </div>

                        <div className="flex items-center space-x-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              onToggleVisibility(obj.id);
                            }}
                            className={`p-1 rounded ${
                              isSelected
                                ? 'text-blue-100 hover:text-white'
                                : 'text-gray-400 hover:text-gray-800'
                            }`}
                            title="Toggle Visibility"
                          >
                            {obj.visible ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                          </button>

                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              onDeleteObject(obj.id);
                            }}
                            className={`p-1 rounded ${
                              isSelected
                                ? 'text-blue-100 hover:text-red-200'
                                : 'text-gray-400 hover:text-red-600'
                            }`}
                            title="Delete Feature"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>

                      {/* Child Toolpath Node */}
                      {(() => {
                        const isToolpathPreviewActive =
                          Boolean(toolpathPreviewMap[obj.id]) || showToolpathsGlobal;
                        const isToolpathNodeSelected =
                          project.selectedObjectId === `toolpath:${obj.id}`;

                        return (
                          <div
                            onClick={() => {
                              onToggleToolpathPreview(obj.id);
                              onSelectObject(`toolpath:${obj.id}`);
                            }}
                            onContextMenu={(e) => openTreeContextMenu(e, `toolpath:${obj.id}`)}
                            title={
                              isToolpathPreviewActive
                                ? 'Toolpath preview ON (click to hide)'
                                : 'Toolpath preview OFF (click to show)'
                            }
                            className={`ml-5 flex items-center justify-between py-0.5 px-2 rounded text-[11px] cursor-pointer transition-colors ${
                              isToolpathPreviewActive
                                ? 'bg-blue-50 text-blue-800 border border-blue-400 font-medium'
                                : isToolpathNodeSelected
                                ? 'bg-gray-200/70 text-gray-800 border border-gray-300 font-medium'
                                : 'hover:bg-gray-100 text-gray-600 border border-transparent'
                            }`}
                          >
                            <div className="flex items-center space-x-1.5 truncate">
                              <GitCommit
                                className={`w-3 h-3 flex-shrink-0 ${
                                  isToolpathPreviewActive ? 'text-blue-600' : 'text-gray-400'
                                }`}
                              />
                              <span className="truncate">Toolpath</span>
                              {isToolpathPreviewActive ? (
                                <Eye className="w-3 h-3 text-blue-600 flex-shrink-0" />
                              ) : (
                                <EyeOff className="w-2.5 h-2.5 text-gray-400 flex-shrink-0 opacity-60" />
                              )}
                            </div>

                            <div className="flex items-center space-x-1 text-[10px]">
                              {toolpath?.state === 'up_to_date' && !hasWarning && (
                                <span className="flex items-center space-x-1 text-emerald-600 font-medium">
                                  <CheckCircle2 className="w-3 h-3" />
                                  <span>{toolpath.layerCount}L</span>
                                </span>
                              )}
                              {toolpath?.state === 'up_to_date' && hasWarning && (
                                <span className="flex items-center space-x-1 text-amber-600 font-medium" title="Has warnings">
                                  <AlertTriangle className="w-3 h-3" />
                                  <span>{toolpath.layerCount}L</span>
                                </span>
                              )}
                              {toolpath?.state === 'dirty' && (
                                <span className="flex items-center space-x-1 text-amber-600 font-medium">
                                  <Clock className="w-3 h-3" />
                                  <span>Dirty</span>
                                </span>
                              )}
                              {toolpath?.state === 'error' && (
                                <span className="flex items-center space-x-1 text-red-600 font-medium">
                                  <AlertCircle className="w-3 h-3" />
                                  <span>Error</span>
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      })()}
                    </div>
                  );
                })}

                {geometryObjs.length === 0 && (
                  <div className="py-4 text-center text-gray-400 text-xs italic">
                    No geometry created. Click "+ Insert".
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Tree Right-Click Context Menu */}
      {treeContextMenu.visible && treeContextMenu.targetId && (() => {
        const tid = treeContextMenu.targetId;
        const isGlobalOrig = tid === 'global-origin';
        const isGlobalInd = tid === 'global-indices';
        const isTp = tid.startsWith('toolpath:');
        const geomId = isTp ? tid.replace('toolpath:', '') : tid;
        const obj = project.objects.find((o) => o.id === geomId);
        const isGeom = obj?.type.startsWith('geometry.');
        const isSub = obj?.type.startsWith('substrate.');
        const isParam = obj?.type.startsWith('parameters.');
        const isRules = obj?.type === 'machine.code-rules';
        const isStrategy = obj?.type === 'manufacturing.strategy';

        return (
          <div
            style={{ top: treeContextMenu.y, left: treeContextMenu.x }}
            className="fixed z-50 w-52 bg-white border border-gray-300 rounded-md shadow-xl py-1 text-xs text-gray-800"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-3 py-1 font-semibold text-gray-500 text-[10px] uppercase tracking-wider border-b border-gray-200 bg-gray-50 truncate">
              {isGlobalOrig
                ? 'Global Origin (G54)'
                : isGlobalInd
                ? 'Global Machine Indices'
                : isTp
                ? `Toolpath: ${obj?.name ?? ''}`
                : obj?.name ?? 'Object Actions'}
            </div>

            <button
              onClick={() => {
                onSelectObject(tid);
                setTreeContextMenu({ visible: false, x: 0, y: 0, targetId: null });
              }}
              className="w-full text-left px-3 py-1.5 hover:bg-gray-100 flex items-center space-x-2"
            >
              <Sliders className="w-3.5 h-3.5 text-gray-600" />
              <span>Edit Properties</span>
            </button>

            {obj && (
              <button
                onClick={() => {
                  onSelectObject(obj.id);
                  startInlineRename(obj.id, obj.name);
                  setTreeContextMenu({ visible: false, x: 0, y: 0, targetId: null });
                }}
                className="w-full text-left px-3 py-1.5 hover:bg-gray-100 flex items-center space-x-2"
              >
                <Pencil className="w-3.5 h-3.5 text-gray-600" />
                <span>Rename</span>
              </button>
            )}

            {isParam && obj && (
              <button
                onClick={() => {
                  onOpenCsvModal(obj.id);
                  setTreeContextMenu({ visible: false, x: 0, y: 0, targetId: null });
                }}
                className="w-full text-left px-3 py-1.5 hover:bg-gray-100 flex items-center space-x-2"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
                <span>Import / Map CSV</span>
              </button>
            )}

            {isRules && obj && (
              <button
                onClick={() => {
                  onOpenRulesModal(obj.id);
                  setTreeContextMenu({ visible: false, x: 0, y: 0, targetId: null });
                }}
                className="w-full text-left px-3 py-1.5 hover:bg-gray-100 flex items-center space-x-2"
              >
                <Code2 className="w-3.5 h-3.5 text-slate-700" />
                <span>Open Rule Builder</span>
              </button>
            )}

            {isStrategy && obj && (
              <button
                onClick={() => {
                  onOpenStrategyModal(obj.id);
                  setTreeContextMenu({ visible: false, x: 0, y: 0, targetId: null });
                }}
                className="w-full text-left px-3 py-1.5 hover:bg-gray-100 flex items-center space-x-2"
              >
                <Route className="w-3.5 h-3.5 text-slate-700" />
                <span>Open Strategy Builder</span>
              </button>
            )}

            {(isGeom || isTp) && obj && (
              <>
                <button
                  onClick={() => {
                    onToggleToolpathPreview(obj.id);
                    setTreeContextMenu({ visible: false, x: 0, y: 0, targetId: null });
                  }}
                  className="w-full text-left px-3 py-1.5 hover:bg-gray-100 flex items-center space-x-2"
                >
                  <Eye className="w-3.5 h-3.5 text-gray-600" />
                  <span>{toolpathPreviewMap[obj.id] ? 'Hide Toolpath Preview' : 'Show Toolpath Preview'}</span>
                </button>
                <button
                  onClick={() => {
                    onRecalculateToolpath(obj.id);
                    setTreeContextMenu({ visible: false, x: 0, y: 0, targetId: null });
                  }}
                  className="w-full text-left px-3 py-1.5 hover:bg-gray-100 flex items-center space-x-2"
                >
                  <RefreshCw className="w-3.5 h-3.5 text-gray-600" />
                  <span>Rebuild Toolpath</span>
                </button>
                <button
                  onClick={() => {
                    onSelectObject(obj.id);
                    onOpenEvaluateTool('mass');
                    setTreeContextMenu({ visible: false, x: 0, y: 0, targetId: null });
                  }}
                  className="w-full text-left px-3 py-1.5 hover:bg-gray-100 flex items-center space-x-2"
                >
                  <Scale className="w-3.5 h-3.5 text-gray-600" />
                  <span>Evaluate Mass Properties</span>
                </button>
                <button
                  onClick={() => {
                    onSelectObject(obj.id);
                    onOpenEvaluateTool('print-stats');
                    setTreeContextMenu({ visible: false, x: 0, y: 0, targetId: null });
                  }}
                  className="w-full text-left px-3 py-1.5 hover:bg-gray-100 flex items-center space-x-2"
                >
                  <Clock className="w-3.5 h-3.5 text-gray-600" />
                  <span>Evaluate Print Time</span>
                </button>
              </>
            )}

            {obj && (
              <button
                onClick={() => {
                  onDuplicateObject(obj.id);
                  setTreeContextMenu({ visible: false, x: 0, y: 0, targetId: null });
                }}
                className="w-full text-left px-3 py-1.5 hover:bg-gray-100 flex items-center space-x-2"
              >
                <Copy className="w-3.5 h-3.5 text-gray-600" />
                <span>Duplicate</span>
              </button>
            )}

            {(isGeom || isSub) && obj && (
              <button
                onClick={() => {
                  onToggleVisibility(obj.id);
                  setTreeContextMenu({ visible: false, x: 0, y: 0, targetId: null });
                }}
                className="w-full text-left px-3 py-1.5 hover:bg-gray-100 flex items-center space-x-2"
              >
                {obj.visible ? <EyeOff className="w-3.5 h-3.5 text-gray-500" /> : <Eye className="w-3.5 h-3.5 text-gray-500" />}
                <span>{obj.visible ? 'Hide' : 'Show'}</span>
              </button>
            )}

            {obj && (
              <>
                <div className="border-t border-gray-200 my-1" />
                <button
                  onClick={() => {
                    onDeleteObject(obj.id);
                    setTreeContextMenu({ visible: false, x: 0, y: 0, targetId: null });
                  }}
                  className="w-full text-left px-3 py-1.5 hover:bg-red-50 flex items-center space-x-2 text-red-600"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete</span>
                </button>
              </>
            )}
          </div>
        );
      })()}
    </div>
  );
};
