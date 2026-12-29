import React, { useMemo } from 'react';
import type { Project } from '../../core/types';
import {
  MATERIAL_PRESETS,
  computeMeasurement,
  evaluateGroupMassAndTime,
  type MeasureTarget,
} from '../../core/evaluate/metrics';
import {
  Ruler,
  Scale,
  Clock,
  ArrowLeft,
  Trash2,
  ArrowLeftRight,
  SquareDashedMousePointer,
  Crosshair,
  CheckSquare,
  Square,
  Layers,
} from 'lucide-react';

export type EvaluateToolType = 'measure' | 'mass' | 'print-stats';
export type MeasureSnapMode = 'auto' | 'point' | 'line' | 'surface';

interface EvaluatePanelProps {
  project: Project;
  activeTool: EvaluateToolType;
  onChangeTool: (tool: EvaluateToolType) => void;
  onClose: () => void;
  measureSnapMode: MeasureSnapMode;
  onChangeSnapMode: (mode: MeasureSnapMode) => void;
  measurePicks: [MeasureTarget | null, MeasureTarget | null];
  onClearMeasure: () => void;
  onSwapMeasure: () => void;
  selectedMaterialId: string;
  onChangeMaterialId: (id: string) => void;
  customDensity: number;
  onChangeCustomDensity: (density: number) => void;
  isBoxSelectMode: boolean;
  onToggleBoxSelectMode: () => void;
  onSelectGroupIds: (ids: string[]) => void;
  showCenterOfMassMarker: boolean;
  onToggleCenterOfMassMarker: () => void;
}

function formatDuration(totalSec: number): string {
  const sec = Math.max(0, Math.round(totalSec));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  if (h > 0) return `${h}h ${m}m ${s}s`;
  if (m > 0) return `${m}m ${s}s`;
  return `${totalSec.toFixed(1)}s`;
}

export const EvaluatePanel: React.FC<EvaluatePanelProps> = ({
  project,
  activeTool,
  onChangeTool,
  onClose,
  measureSnapMode,
  onChangeSnapMode,
  measurePicks,
  onClearMeasure,
  onSwapMeasure,
  selectedMaterialId,
  onChangeMaterialId,
  customDensity,
  onChangeCustomDensity,
  isBoxSelectMode,
  onToggleBoxSelectMode,
  onSelectGroupIds,
  showCenterOfMassMarker,
  onToggleCenterOfMassMarker,
}) => {
  const [pick1, pick2] = measurePicks;

  const measurement = useMemo(() => {
    if (!pick1 || !pick2) return null;
    return computeMeasurement(pick1, pick2);
  }, [pick1, pick2]);

  const activePreset =
    MATERIAL_PRESETS.find((m) => m.id === selectedMaterialId) ?? MATERIAL_PRESETS[0];
  const effectiveDensity =
    selectedMaterialId === 'custom' ? Math.max(0.01, customDensity) : activePreset.densityGPerCm3;

  const allGeometries = useMemo(
    () => project.objects.filter((o) => o.type.startsWith('geometry.')),
    [project.objects]
  );

  const selectedGeomIds = useMemo(() => {
    const geomIdSet = new Set(allGeometries.map((g) => g.id));
    const multi = (project.selectedObjectIds ?? []).filter((id) => geomIdSet.has(id));
    if (multi.length > 0) return multi;
    if (project.selectedObjectId && geomIdSet.has(project.selectedObjectId)) {
      return [project.selectedObjectId];
    }
    return [];
  }, [allGeometries, project.selectedObjectId, project.selectedObjectIds]);

  const groupEval = useMemo(
    () => evaluateGroupMassAndTime(project, selectedGeomIds, effectiveDensity),
    [project, selectedGeomIds, effectiveDensity]
  );

  const toggleGeomInScope = (id: string) => {
    const current = new Set(selectedGeomIds);
    if (current.has(id)) {
      current.delete(id);
    } else {
      current.add(id);
    }
    onSelectGroupIds(Array.from(current));
  };

  return (
    <div className="flex flex-col h-full bg-[#F8F9FA] border-l border-gray-300 text-xs text-gray-900 select-none overflow-y-auto">
      {/* Header with Persistent Return to Properties */}
      <div className="px-3 py-2 border-b border-gray-300 bg-[#EFEFEF] flex items-center justify-between pr-8">
        <div className="flex items-center space-x-1.5 font-semibold text-gray-900">
          {activeTool === 'measure' && <Ruler className="w-4 h-4 text-gray-700" />}
          {activeTool === 'mass' && <Scale className="w-4 h-4 text-gray-700" />}
          {activeTool === 'print-stats' && <Clock className="w-4 h-4 text-gray-700" />}
          <span>
            {activeTool === 'measure'
              ? 'Evaluate: Measure'
              : activeTool === 'mass'
              ? 'Evaluate: Mass Properties'
              : 'Evaluate: Print Time & Stats'}
          </span>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="flex items-center space-x-1 bg-white hover:bg-gray-100 border border-gray-300 text-gray-700 px-2 py-0.5 rounded text-[11px] font-medium transition-colors"
          title="Return to persistent Object Properties without losing selection"
        >
          <ArrowLeft className="w-3 h-3" />
          <span>Properties</span>
        </button>
      </div>

      {/* Sub-Tool Quick Switcher */}
      <div className="grid grid-cols-3 gap-1 p-2 bg-white border-b border-gray-200">
        <button
          type="button"
          onClick={() => onChangeTool('measure')}
          className={`flex items-center justify-center space-x-1 py-1 rounded text-[11px] font-medium border transition-colors ${
            activeTool === 'measure'
              ? 'bg-blue-50 border-blue-400 text-blue-800'
              : 'bg-gray-50 border-gray-200 text-gray-600 hover:bg-gray-100'
          }`}
        >
          <Ruler className="w-3 h-3" />
          <span>Measure</span>
        </button>
        <button
          type="button"
          onClick={() => onChangeTool('mass')}
          className={`flex items-center justify-center space-x-1 py-1 rounded text-[11px] font-medium border transition-colors ${
            activeTool === 'mass'
              ? 'bg-blue-50 border-blue-400 text-blue-800'
              : 'bg-gray-50 border-gray-200 text-gray-600 hover:bg-gray-100'
          }`}
        >
          <Scale className="w-3 h-3" />
          <span>Mass</span>
        </button>
        <button
          type="button"
          onClick={() => onChangeTool('print-stats')}
          className={`flex items-center justify-center space-x-1 py-1 rounded text-[11px] font-medium border transition-colors ${
            activeTool === 'print-stats'
              ? 'bg-blue-50 border-blue-400 text-blue-800'
              : 'bg-gray-50 border-gray-200 text-gray-600 hover:bg-gray-100'
          }`}
        >
          <Clock className="w-3 h-3" />
          <span>Print Time</span>
        </button>
      </div>

      {/* 1. MEASURE TOOL */}
      {activeTool === 'measure' && (
        <div className="p-2.5 space-y-2.5">
          <div className="bg-white border border-gray-300 rounded-md p-2.5 space-y-2 shadow-2xs">
            <span className="font-semibold text-gray-700 block border-b border-gray-200 pb-1 text-[10px] uppercase tracking-wider">
              3D Geometry Snap Mode
            </span>
            <div className="grid grid-cols-4 gap-1">
              {(
                [
                  { id: 'auto', label: 'Auto' },
                  { id: 'point', label: 'Point' },
                  { id: 'line', label: 'Line' },
                  { id: 'surface', label: 'Surface' },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onChangeSnapMode(m.id)}
                  className={`py-1 rounded text-[11px] font-medium border transition-colors ${
                    measureSnapMode === m.id
                      ? 'bg-blue-600 text-white border-blue-700'
                      : 'bg-[#F3F4F6] text-gray-700 border-gray-300 hover:bg-gray-200'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
            <p className="text-[10px] text-gray-500 leading-snug">
              Left-click any vertex/point, edge/line, or substrate/body face in the 3D viewport to measure distance and angle.
            </p>
          </div>

          {/* Picked Entities */}
          <div className="bg-white border border-gray-300 rounded-md p-2.5 space-y-2 shadow-2xs">
            <div className="flex items-center justify-between border-b border-gray-200 pb-1">
              <span className="font-semibold text-gray-700 text-[10px] uppercase tracking-wider">
                Selected Entities
              </span>
              <div className="flex items-center space-x-1">
                {pick1 && pick2 && (
                  <button
                    type="button"
                    onClick={onSwapMeasure}
                    className="p-1 hover:bg-gray-100 rounded text-gray-600"
                    title="Swap Entity 1 & 2"
                  >
                    <ArrowLeftRight className="w-3 h-3" />
                  </button>
                )}
                {(pick1 || pick2) && (
                  <button
                    type="button"
                    onClick={onClearMeasure}
                    className="flex items-center space-x-0.5 px-1.5 py-0.5 hover:bg-red-50 text-red-600 rounded text-[10px]"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>Clear</span>
                  </button>
                )}
              </div>
            </div>

            {[
              { idx: 1, item: pick1, badgeColor: 'bg-emerald-100 text-emerald-800 border-emerald-300' },
              { idx: 2, item: pick2, badgeColor: 'bg-amber-100 text-amber-800 border-amber-300' },
            ].map(({ idx, item, badgeColor }) => (
              <div
                key={idx}
                className="bg-[#F8F9FA] border border-gray-200 rounded p-2 text-[11px]"
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-gray-700">Entity {idx}</span>
                  {item ? (
                    <span className={`px-1.5 py-0.2 rounded border text-[9px] font-bold uppercase ${badgeColor}`}>
                      {item.kind}
                    </span>
                  ) : (
                    <span className="text-[10px] text-gray-400 italic">Click in 3D view...</span>
                  )}
                </div>
                {item && (
                  <div className="mt-1 space-y-0.5 font-mono text-[10px] text-gray-700">
                    <div className="font-sans font-medium text-gray-900 truncate">{item.label}</div>
                    <div>
                      Ref: ({item.point[0].toFixed(2)}, {item.point[1].toFixed(2)},{' '}
                      {item.point[2].toFixed(2)}) mm
                    </div>
                    {item.lengthMm !== undefined && (
                      <div>Edge Length: {item.lengthMm.toFixed(3)} mm</div>
                    )}
                    {item.areaMm2 !== undefined && (
                      <div>Surface Area: {item.areaMm2.toFixed(2)} mm²</div>
                    )}
                    {item.normal && (
                      <div>
                        Normal: ({item.normal[0].toFixed(2)}, {item.normal[1].toFixed(2)},{' '}
                        {item.normal[2].toFixed(2)})
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* Measurement Results */}
          {measurement && (
            <div className="bg-blue-50 border border-blue-300 rounded-md p-2.5 space-y-2 shadow-2xs">
              <div className="flex items-center justify-between border-b border-blue-200 pb-1">
                <span className="font-semibold text-blue-900 text-[10px] uppercase tracking-wider">
                  {measurement.modeDescription}
                </span>
                <span className="text-[10px] font-mono text-blue-700">mm / deg</span>
              </div>

              <div className="bg-white border border-blue-200 rounded p-2 flex items-center justify-between">
                <span className="text-gray-600 font-medium">3D Distance</span>
                <span className="text-base font-bold font-mono text-blue-700">
                  {measurement.distance3d.toFixed(3)} mm
                </span>
              </div>

              <div className="grid grid-cols-2 gap-1.5 text-[11px] font-mono">
                <div className="bg-white border border-blue-200 rounded p-1.5">
                  <span className="text-[9px] font-sans text-gray-500 block">ΔX</span>
                  <span className="font-semibold text-red-700">{measurement.dx.toFixed(3)} mm</span>
                </div>
                <div className="bg-white border border-blue-200 rounded p-1.5">
                  <span className="text-[9px] font-sans text-gray-500 block">ΔY</span>
                  <span className="font-semibold text-green-700">{measurement.dy.toFixed(3)} mm</span>
                </div>
                <div className="bg-white border border-blue-200 rounded p-1.5">
                  <span className="text-[9px] font-sans text-gray-500 block">ΔZ</span>
                  <span className="font-semibold text-blue-700">{measurement.dz.toFixed(3)} mm</span>
                </div>
                <div className="bg-white border border-blue-200 rounded p-1.5">
                  <span className="text-[9px] font-sans text-gray-500 block">XY Planar</span>
                  <span className="font-semibold text-gray-900">
                    {measurement.planarXyDistance.toFixed(3)} mm
                  </span>
                </div>
              </div>

              {measurement.normalDistance !== null && (
                <div className="bg-white border border-blue-200 rounded p-1.5 flex items-center justify-between font-mono text-[11px]">
                  <span className="font-sans text-gray-600">Normal / Min Distance:</span>
                  <span className="font-semibold text-gray-900">
                    {measurement.normalDistance.toFixed(3)} mm
                  </span>
                </div>
              )}

              {measurement.angleDegrees !== null && (
                <div className="bg-white border border-blue-200 rounded p-1.5 flex items-center justify-between font-mono text-[11px]">
                  <span className="font-sans text-gray-600">Angle:</span>
                  <span className="font-semibold text-amber-700">
                    {measurement.angleDegrees.toFixed(2)}°
                  </span>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* 2. MASS PROPERTIES OR 3. PRINT TIME (BOTH SHARE COMPONENT GROUP SELECTION) */}
      {(activeTool === 'mass' || activeTool === 'print-stats') && (
        <div className="p-2.5 space-y-2.5">
          {/* Group Selection Scope Card */}
          <div className="bg-white border border-gray-300 rounded-md p-2.5 space-y-2 shadow-2xs">
            <div className="flex items-center justify-between border-b border-gray-200 pb-1">
              <span className="font-semibold text-gray-700 text-[10px] uppercase tracking-wider flex items-center space-x-1">
                <Layers className="w-3.5 h-3.5 text-blue-600" />
                <span>
                  Component Scope (
                  {selectedGeomIds.length > 0
                    ? `${selectedGeomIds.length} Selected`
                    : `All Visible: ${groupEval.componentCount}`}
                  )
                </span>
              </span>
              <div className="flex items-center space-x-1">
                <button
                  type="button"
                  onClick={onToggleBoxSelectMode}
                  className={`flex items-center space-x-1 px-1.5 py-0.5 rounded text-[10px] border transition-colors ${
                    isBoxSelectMode
                      ? 'bg-blue-600 text-white border-blue-700'
                      : 'bg-gray-100 hover:bg-gray-200 text-gray-700 border-gray-300'
                  }`}
                  title="Rectangle group select in 3D (or hold Shift + Drag)"
                >
                  <SquareDashedMousePointer className="w-3 h-3" />
                  <span>Box Select</span>
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between text-[10px]">
              <span className="text-gray-500">
                Left-click, Shift+Drag box, or check parts below:
              </span>
              <div className="space-x-1.5 flex-shrink-0">
                <button
                  type="button"
                  onClick={() => onSelectGroupIds(allGeometries.map((g) => g.id))}
                  className="text-blue-700 hover:underline"
                >
                  All
                </button>
                <button
                  type="button"
                  onClick={() => onSelectGroupIds([])}
                  className="text-gray-500 hover:underline"
                >
                  Clear
                </button>
              </div>
            </div>

            <div className="max-h-28 overflow-y-auto space-y-1 pr-1">
              {allGeometries.map((g) => {
                const checked = selectedGeomIds.includes(g.id);
                return (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => toggleGeomInScope(g.id)}
                    className={`w-full flex items-center justify-between px-2 py-1 rounded text-[11px] border transition-colors ${
                      checked
                        ? 'bg-blue-50 border-blue-300 text-blue-900 font-medium'
                        : 'bg-[#F8F9FA] border-gray-200 text-gray-700 hover:bg-gray-100'
                    }`}
                  >
                    <span className="flex items-center space-x-1.5 truncate">
                      {checked ? (
                        <CheckSquare className="w-3.5 h-3.5 text-blue-600 flex-shrink-0" />
                      ) : (
                        <Square className="w-3.5 h-3.5 text-gray-400 flex-shrink-0" />
                      )}
                      <span className="truncate">{g.name}</span>
                    </span>
                    <span className="text-[10px] font-mono text-gray-500 flex-shrink-0">
                      {g.properties.count ?? 1}x
                    </span>
                  </button>
                );
              })}
              {allGeometries.length === 0 && (
                <div className="text-[11px] text-gray-400 italic text-center py-2">
                  No geometry components in project.
                </div>
              )}
            </div>
          </div>

          {/* MASS PROPERTIES BODY */}
          {activeTool === 'mass' && (
            <>
              <div className="bg-white border border-gray-300 rounded-md p-2.5 space-y-2 shadow-2xs">
                <span className="font-semibold text-gray-700 block border-b border-gray-200 pb-1 text-[10px] uppercase tracking-wider">
                  Material Density
                </span>

                <select
                  value={selectedMaterialId}
                  onChange={(e) => onChangeMaterialId(e.target.value)}
                  className="w-full bg-[#F3F4F6] border border-gray-300 focus:border-amber-500 rounded px-2 py-1 text-xs text-gray-900 focus:outline-none"
                >
                  {MATERIAL_PRESETS.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} ({m.densityGPerCm3} g/cm³)
                    </option>
                  ))}
                </select>

                {selectedMaterialId === 'custom' && (
                  <div className="flex items-center justify-between space-x-2">
                    <label className="text-[11px] text-gray-700">Density (g/cm³):</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0.01"
                      value={customDensity}
                      onChange={(e) =>
                        onChangeCustomDensity(Math.max(0.01, parseFloat(e.target.value) || 0.01))
                      }
                      className="w-24 bg-white border border-gray-300 rounded px-2 py-1 font-mono text-xs"
                    />
                  </div>
                )}
              </div>

              <div className="bg-white border border-gray-300 rounded-md p-2.5 space-y-2 shadow-2xs">
                <div className="flex items-center justify-between border-b border-gray-200 pb-1">
                  <span className="font-semibold text-gray-700 text-[10px] uppercase tracking-wider">
                    Group Mass & Geometry Results
                  </span>
                  <button
                    type="button"
                    onClick={onToggleCenterOfMassMarker}
                    className={`flex items-center space-x-1 px-1.5 py-0.5 rounded text-[10px] border ${
                      showCenterOfMassMarker
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                        : 'bg-gray-50 text-gray-600 border-gray-300'
                    }`}
                  >
                    <Crosshair className="w-3 h-3" />
                    <span>COM Pin</span>
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  <div className="bg-[#F8F9FA] border border-gray-200 rounded p-2">
                    <span className="text-[10px] text-gray-600 block">Deposited Mass</span>
                    <span className="text-sm font-bold font-mono text-gray-900">
                      {groupEval.totalDepositedMassGrams.toFixed(2)} g
                    </span>
                    <span className="text-[9px] text-gray-500 block font-mono">
                      ({(groupEval.totalDepositedMassGrams / 1000).toFixed(4)} kg)
                    </span>
                  </div>

                  <div className="bg-[#F8F9FA] border border-gray-200 rounded p-2">
                    <span className="text-[10px] text-gray-600 block">Solid Envelope Mass</span>
                    <span className="text-sm font-bold font-mono text-gray-900">
                      {groupEval.totalSolidMassGrams.toFixed(2)} g
                    </span>
                    <span className="text-[9px] text-gray-500 block font-mono">
                      {(groupEval.totalSolidVolumeMm3 / 1000).toFixed(3)} cm³
                    </span>
                  </div>
                </div>

                <div className="space-y-1 text-[11px] pt-1">
                  <div className="flex justify-between">
                    <span className="text-gray-600">Deposited Volume:</span>
                    <span className="font-mono font-semibold">
                      {groupEval.totalDepositedVolumeMm3.toFixed(1)} mm³ (
                      {(groupEval.totalDepositedVolumeMm3 / 1000).toFixed(3)} cm³)
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-600">Envelope Surface Area:</span>
                    <span className="font-mono font-semibold">
                      {groupEval.totalSurfaceAreaMm2.toFixed(1)} mm²
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-600">Center of Mass (Global):</span>
                    <span className="font-mono font-semibold text-emerald-700">
                      ({groupEval.centerOfMass[0].toFixed(2)}, {groupEval.centerOfMass[1].toFixed(2)},{' '}
                      {groupEval.centerOfMass[2].toFixed(2)})
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-600">Bounding Box Span:</span>
                    <span className="font-mono text-gray-800">
                      {(groupEval.boundsMax[0] - groupEval.boundsMin[0]).toFixed(1)} ×{' '}
                      {(groupEval.boundsMax[1] - groupEval.boundsMin[1]).toFixed(1)} ×{' '}
                      {(groupEval.boundsMax[2] - groupEval.boundsMin[2]).toFixed(1)} mm
                    </span>
                  </div>
                </div>

                {groupEval.components.length > 0 && (
                  <div className="pt-2 border-t border-gray-200 space-y-1">
                    <span className="text-[10px] font-semibold text-gray-500 uppercase tracking-wider block">
                      Per-Component Mass Breakdown
                    </span>
                    {groupEval.components.map((c) => (
                      <div
                        key={c.objectId}
                        className="flex items-center justify-between bg-[#F8F9FA] border border-gray-200 rounded px-2 py-1 text-[10px]"
                      >
                        <span className="font-medium text-gray-800 truncate pr-2">{c.name}</span>
                        <span className="font-mono text-emerald-800 flex-shrink-0">
                          {c.depositedMassGrams.toFixed(2)} g · {(c.depositedVolumeMm3 / 1000).toFixed(2)} cm³
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}

          {/* PRINT TIME & STATS BODY */}
          {activeTool === 'print-stats' && (
            <div className="bg-white border border-gray-300 rounded-md p-2.5 space-y-2.5 shadow-2xs">
              <span className="font-semibold text-gray-700 block border-b border-gray-200 pb-1 text-[10px] uppercase tracking-wider">
                Build Time & Motion Evaluation
              </span>

              <div className="bg-[#F8F9FA] border border-gray-200 rounded p-2.5 flex items-center justify-between">
                <div>
                  <span className="text-[10px] text-gray-700 font-medium block">
                    Total Estimated Build Time
                  </span>
                  <span className="text-[10px] text-gray-500">
                    Across {groupEval.componentCount} component(s)
                  </span>
                </div>
                <span className="text-lg font-bold font-mono text-gray-900">
                  {formatDuration(groupEval.totalBuildSeconds)}
                </span>
              </div>

              {/* Time Distribution Bar */}
              {groupEval.totalBuildSeconds > 0 && (
                <div className="space-y-1">
                  <div className="h-2.5 w-full rounded-full overflow-hidden flex bg-gray-200">
                    <div
                      style={{
                        width: `${(groupEval.totalDepositionSeconds / groupEval.totalBuildSeconds) * 100}%`,
                      }}
                      className="bg-blue-600"
                      title="Deposition Time"
                    />
                    <div
                      style={{
                        width: `${(groupEval.totalTravelSeconds / groupEval.totalBuildSeconds) * 100}%`,
                      }}
                      className="bg-amber-500"
                      title="Rapid Travel Time"
                    />
                    <div
                      style={{
                        width: `${(groupEval.totalDwellSeconds / groupEval.totalBuildSeconds) * 100}%`,
                      }}
                      className="bg-emerald-500"
                      title="Stabilization & Cooldown Dwell Time"
                    />
                  </div>
                  <div className="grid grid-cols-3 gap-1 text-[10px]">
                    <div className="text-blue-700 font-medium">
                      Strike: {formatDuration(groupEval.totalDepositionSeconds)}
                    </div>
                    <div className="text-amber-700 font-medium text-center">
                      Travel: {formatDuration(groupEval.totalTravelSeconds)}
                    </div>
                    <div className="text-emerald-700 font-medium text-right">
                      Dwell: {formatDuration(groupEval.totalDwellSeconds)}
                    </div>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                <div className="bg-[#F8F9FA] border border-gray-200 rounded p-1.5">
                  <span className="text-[10px] text-gray-500 block">Deposition Length</span>
                  <span className="font-mono font-semibold text-blue-700">
                    {groupEval.totalDepositionDistanceMm.toFixed(1)} mm
                  </span>
                </div>
                <div className="bg-[#F8F9FA] border border-gray-200 rounded p-1.5">
                  <span className="text-[10px] text-gray-500 block">Rapid Travel Length</span>
                  <span className="font-mono font-semibold text-amber-700">
                    {groupEval.totalTravelDistanceMm.toFixed(1)} mm
                  </span>
                </div>
                <div className="bg-[#F8F9FA] border border-gray-200 rounded p-1.5">
                  <span className="text-[10px] text-gray-500 block">Path Efficiency</span>
                  <span className="font-mono font-semibold text-emerald-700">
                    {groupEval.depositionEfficiencyPct}%
                  </span>
                </div>
                <div className="bg-[#F8F9FA] border border-gray-200 rounded p-1.5">
                  <span className="text-[10px] text-gray-500 block">Layers / Tracks</span>
                  <span className="font-mono font-semibold text-gray-900">
                    {groupEval.totalLayers}L / {groupEval.totalTracks}T
                  </span>
                </div>
              </div>

              {groupEval.components.length > 0 && (
                <div className="pt-2 border-t border-gray-200 space-y-1">
                  <span className="text-[10px] font-semibold text-gray-500 uppercase tracking-wider block">
                    Per-Component Time Breakdown
                  </span>
                  {groupEval.components.map((c) => (
                    <div
                      key={c.objectId}
                      className="flex items-center justify-between bg-[#F8F9FA] border border-gray-200 rounded px-2 py-1 text-[10px]"
                    >
                      <span className="font-medium text-gray-800 truncate pr-2">{c.name}</span>
                      <span className="font-mono text-amber-800 flex-shrink-0">
                        {formatDuration(c.totalSeconds)} ({c.layerCount}L / {c.trackCount}T)
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
