import React, { useState, useEffect, useRef } from 'react';
import type {
  Project,
  ToolpathData,
  PropertyOption,
  ProjectObject,
  PropertyDefinition,
  MachineCodeRule,
  StrategyVariable,
} from '../../core/types';
import { registry } from '../../core/registry';
import {
  getCurrentObjectLocalPosition,
  sanitizeStandardName,
  STANDARD_NAME_REGEX,
} from '../../core/project/projectManager';
import {
  Sliders,
  CheckCircle2,
  RefreshCw,
  GitCommit,
  AlertTriangle,
  Info,
  Check,
  X,
  Crosshair,
  FileSpreadsheet,
  Code2,
  Link2,
  Upload,
  Cpu,
  Plus,
  Trash2,
  Calculator,
  Clock,
  Layers,
  Route,
} from 'lucide-react';

export interface PropertyUpdateResult {
  accepted: boolean;
  error?: string;
}

interface ValidatedNumberInputProps {
  id: string;
  value: number;
  propDef: PropertyDefinition;
  disabled?: boolean;
  onCommit: (num: number) => PropertyUpdateResult;
  onLogRejection?: (fieldLabel: string, reason: string) => void;
}

/**
 * Deferred Numeric Input:
 * - Free typing while focused.
 * - Validates and converts to float/integer ONLY on Enter or Blur.
 * - Shows a warning balloon next to the field and reverts on rejection.
 */
const ValidatedNumberInput: React.FC<ValidatedNumberInputProps> = ({
  id,
  value,
  propDef,
  disabled = false,
  onCommit,
  onLogRejection,
}) => {
  const [draft, setDraft] = useState<string>(String(value));
  const [isFocused, setIsFocused] = useState(false);
  const [balloonError, setBalloonError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isFocused) {
      setDraft(String(value));
      setBalloonError(null);
    }
  }, [id, value, isFocused]);

  useEffect(() => {
    if (!balloonError) return;
    const timer = setTimeout(() => setBalloonError(null), 5000);
    return () => clearTimeout(timer);
  }, [balloonError]);

  const validateAndCommit = () => {
    const trimmed = draft.trim();
    const unitSuffix = propDef.unit ? ` ${propDef.unit}` : '';

    if (trimmed === '') {
      const msg = `Value cannot be empty. Reverted to ${value}${unitSuffix}.`;
      setBalloonError(msg);
      setDraft(String(value));
      onLogRejection?.(propDef.label, msg);
      return;
    }

    if (!/^[+-]?(\d+\.?\d*|\.\d+)$/.test(trimmed)) {
      const msg = `"${trimmed}" is not a valid number. Reverted to ${value}${unitSuffix}.`;
      setBalloonError(msg);
      setDraft(String(value));
      onLogRejection?.(propDef.label, msg);
      return;
    }

    const parsed = propDef.type === 'integer' ? Number(trimmed) : parseFloat(trimmed);
    if (!Number.isFinite(parsed)) {
      const msg = `Number is not finite. Reverted to ${value}${unitSuffix}.`;
      setBalloonError(msg);
      setDraft(String(value));
      onLogRejection?.(propDef.label, msg);
      return;
    }

    if (propDef.type === 'integer' && !Number.isInteger(parsed)) {
      const msg = `Must be a whole integer (no decimals). Reverted to ${value}.`;
      setBalloonError(msg);
      setDraft(String(value));
      onLogRejection?.(propDef.label, msg);
      return;
    }

    if (propDef.min !== undefined && parsed < propDef.min) {
      const msg = `Must be at least ${propDef.min}${unitSuffix}. Reverted to ${value}${unitSuffix}.`;
      setBalloonError(msg);
      setDraft(String(value));
      onLogRejection?.(propDef.label, msg);
      return;
    }

    if (propDef.max !== undefined && parsed > propDef.max) {
      const msg = `Must be at most ${propDef.max}${unitSuffix}. Reverted to ${value}${unitSuffix}.`;
      setBalloonError(msg);
      setDraft(String(value));
      onLogRejection?.(propDef.label, msg);
      return;
    }

    if (parsed === value) {
      setBalloonError(null);
      setDraft(String(parsed));
      return;
    }

    const result = onCommit(parsed);
    if (!result.accepted) {
      const msg = result.error || `Invalid configuration. Reverted to ${value}${unitSuffix}.`;
      setBalloonError(msg);
      setDraft(String(value));
      onLogRejection?.(propDef.label, msg);
    } else {
      setBalloonError(null);
      setDraft(String(parsed));
    }
  };

  return (
    <div className="relative">
      <input
        ref={inputRef}
        id={id}
        type="text"
        inputMode="decimal"
        disabled={disabled}
        value={draft}
        onFocus={() => {
          if (disabled) return;
          setIsFocused(true);
          setBalloonError(null);
        }}
        onChange={(e) => {
          setDraft(e.target.value);
          if (balloonError) setBalloonError(null);
        }}
        onBlur={() => {
          setIsFocused(false);
          if (!disabled) validateAndCommit();
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            inputRef.current?.blur();
          } else if (e.key === 'Escape') {
            e.preventDefault();
            setDraft(String(value));
            setBalloonError(null);
            setIsFocused(false);
            inputRef.current?.blur();
          } else if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && !disabled) {
            e.preventDefault();
            const baseVal = Number.isFinite(parseFloat(draft)) ? parseFloat(draft) : value;
            const rawStep = propDef.step ?? (propDef.type === 'integer' ? 1 : 0.5);
            const mult = e.ctrlKey ? 0.1 : e.shiftKey ? 10 : 1;
            const delta = propDef.type === 'integer' ? Math.max(1, Math.round(rawStep * mult)) : rawStep * mult;
            const nextVal = baseVal + (e.key === 'ArrowUp' ? delta : -delta);
            const rounded =
              propDef.type === 'integer'
                ? Math.round(nextVal)
                : Number(nextVal.toFixed(4));
            if (propDef.min !== undefined && rounded < propDef.min) return;
            if (propDef.max !== undefined && rounded > propDef.max) return;
            setDraft(String(rounded));
            const res = onCommit(rounded);
            if (!res.accepted) {
              setBalloonError(res.error || 'Value out of bounds.');
              setDraft(String(value));
            } else {
              setBalloonError(null);
            }
          }
        }}
        className={`w-full border rounded px-2 py-1 text-xs font-mono focus:outline-none transition-colors ${
          disabled
            ? 'bg-gray-100 border-gray-200 text-gray-400 cursor-not-allowed'
            : balloonError
            ? 'border-red-500 ring-2 ring-red-200 bg-red-50 text-gray-900'
            : isFocused
            ? 'bg-white border-amber-500 ring-2 ring-amber-200/70 text-gray-900'
            : 'bg-[#F3F4F6] border-gray-300 hover:border-gray-400 text-gray-900'
        }`}
      />

      {balloonError && (
        <div
          role="alert"
          className="absolute right-0 top-full mt-1.5 z-50 w-60 bg-[#FFFBEB] border border-amber-500 text-gray-900 rounded-md shadow-lg p-2 text-[11px] leading-snug"
        >
          <div className="absolute -top-1.5 right-4 w-2.5 h-2.5 bg-[#FFFBEB] border-l border-t border-amber-500 transform rotate-45" />
          <div className="flex items-start space-x-1.5 relative">
            <AlertTriangle className="w-3.5 h-3.5 text-amber-600 flex-shrink-0 mt-0.5" />
            <div className="flex-1">
              <div className="font-semibold text-amber-900">Invalid Input</div>
              <div className="text-gray-700 mt-0.5">{balloonError}</div>
            </div>
            <button
              type="button"
              onClick={() => setBalloonError(null)}
              className="text-gray-400 hover:text-gray-700"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

interface DeferredStringInputProps {
  id: string;
  value: string;
  className?: string;
  placeholder?: string;
  title?: string;
  onCommit: (val: string) => void;
}

const DeferredStringInput: React.FC<DeferredStringInputProps> = ({
  id,
  value,
  className,
  placeholder,
  title,
  onCommit,
}) => {
  const [draft, setDraft] = useState(value);
  const [isFocused, setIsFocused] = useState(false);
  const ref = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isFocused) {
      setDraft(value);
    }
  }, [id, value, isFocused]);

  return (
    <input
      ref={ref}
      id={id}
      type="text"
      placeholder={placeholder}
      title={title}
      value={draft}
      onFocus={() => setIsFocused(true)}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => {
        setIsFocused(false);
        if (draft !== value) {
          onCommit(draft);
        }
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          ref.current?.blur();
        } else if (e.key === 'Escape') {
          e.preventDefault();
          setDraft(value);
          setIsFocused(false);
          ref.current?.blur();
        }
      }}
      className={className}
    />
  );
};

interface PropertyManagerProps {
  project: Project;
  pendingObject: ProjectObject | null;
  onConfirmPending: () => void;
  onCancelPending: () => void;
  onUpdateProperties: (id: string, properties: Record<string, any>) => PropertyUpdateResult;
  onUpdateReferences: (id: string, references: Record<string, string>) => PropertyUpdateResult;
  onRenameObject: (id: string, name: string) => void;
  onUpdatePendingProperties: (properties: Record<string, any>) => void;
  onUpdatePendingReferences: (references: Record<string, string>) => void;
  onUpdateGlobalOrigin: (origin: { x: number; y: number; z: number }) => PropertyUpdateResult;
  onUpdateMachineVariables: (vars: Record<string, string>) => void;
  onRecalculateToolpath: (geometryId: string) => void;
  onOpenCsvModal: (paramObjId: string) => void;
  onOpenRulesModal: (rulesObjId: string) => void;
  onOpenStrategyModal?: (strategyId: string) => void;
  onUpdateStrategyVars?: (strategyId: string, customVariables: StrategyVariable[]) => void;
  onLogRejection?: (fieldLabel: string, reason: string) => void;
  onSelectObject?: (id: string | null) => void;
  onOpenEvaluateTool?: (tool: 'mass' | 'print-stats') => void;
  onDeleteSelectedGroup?: () => void;
}

export const PropertyManager: React.FC<PropertyManagerProps> = ({
  project,
  pendingObject,
  onConfirmPending,
  onCancelPending,
  onUpdateProperties,
  onUpdateReferences,
  onRenameObject,
  onUpdatePendingProperties,
  onUpdatePendingReferences,
  onUpdateGlobalOrigin,
  onUpdateMachineVariables,
  onRecalculateToolpath,
  onOpenCsvModal,
  onOpenRulesModal,
  onOpenStrategyModal,
  onUpdateStrategyVars,
  onLogRejection,
  onSelectObject,
  onOpenEvaluateTool,
  onDeleteSelectedGroup,
}) => {
  const [newVarName, setNewVarName] = useState('');
  const [newVarVal, setNewVarVal] = useState('');
  const [varError, setVarError] = useState<string | null>(null);

  const isPending = pendingObject !== null;
  const selectedId = project.selectedObjectId;
  const selectedIds = project.selectedObjectIds ?? (selectedId ? [selectedId] : []);
  const isGlobalOriginSelection = !isPending && selectedId === 'global-origin';
  const isGlobalIndicesSelection = !isPending && selectedId === 'global-indices';
  const isToolpathSelection = !isPending && selectedId?.startsWith('toolpath:');

  const currentObject = isPending
    ? pendingObject
    : isToolpathSelection || isGlobalOriginSelection || isGlobalIndicesSelection
    ? null
    : project.objects.find((o) => o.id === selectedId);

  const parentGeometryId = isToolpathSelection ? selectedId?.replace('toolpath:', '') : null;
  const parentGeometry = parentGeometryId
    ? project.objects.find((o) => o.id === parentGeometryId)
    : null;
  const toolpathData: ToolpathData | undefined = parentGeometryId
    ? project.toolpaths[parentGeometryId]
    : undefined;

  const definition = currentObject ? registry.get(currentObject.type) : null;

  // 1. Global Machine Origin Inspector
  if (isGlobalOriginSelection) {
    const gOrigin = project.globalOrigin ?? { x: 0, y: 0, z: 0 };

    return (
      <div
        data-property-manager="true"
        tabIndex={-1}
        className="flex flex-col h-full bg-[#F8F9FA] border-l border-gray-300 text-xs text-gray-900 select-none overflow-y-auto focus:outline-none"
      >
        <div className="px-3 py-2 border-b border-gray-300 bg-[#EFEFEF] flex items-center justify-between pr-8">
          <div className="flex items-center space-x-1.5 font-semibold text-gray-900">
            <Crosshair className="w-4 h-4 text-amber-600" />
            <span>Global Machine Origin</span>
          </div>
          <span className="text-[10px] bg-amber-100 text-amber-800 border border-amber-300 px-1.5 py-0.5 rounded font-mono">
            G54
          </span>
        </div>

        <div className="p-2.5 space-y-2.5">
          <div className="bg-white border border-gray-300 rounded-md p-2.5 space-y-2 shadow-2xs">
            <span className="font-semibold text-gray-700 block border-b border-gray-200 pb-1 text-[10px] uppercase tracking-wider">
              Global CNC Zero Point (mm)
            </span>
            <p className="text-[10px] text-gray-500">
              Global coordinate origin for exported G-code across all substrates. Individual substrates also define their own Global Bed Position and Local Origin.
            </p>

            {(['x', 'y', 'z'] as const).map((axis) => (
              <div key={axis}>
                <div className="flex items-center justify-between text-gray-700 mb-1">
                  <label className="font-medium text-[11px]">Global Origin {axis.toUpperCase()}</label>
                  <span className="text-[10px] text-gray-500 font-mono">[mm]</span>
                </div>
                <ValidatedNumberInput
                  id={`global-origin-${axis}`}
                  value={gOrigin[axis]}
                  propDef={{ type: 'number', label: `Global Origin ${axis.toUpperCase()}`, default: 0, unit: 'mm', step: 1 }}
                  onCommit={(val) => onUpdateGlobalOrigin({ ...gOrigin, [axis]: val })}
                  onLogRejection={onLogRejection}
                />
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // 1b. Global Machine Indices & Variables Inspector
  if (isGlobalIndicesSelection) {
    const vars = project.machineVariables ?? {};

    const handleAddVar = () => {
      const clean = newVarName.trim();
      if (!clean) {
        setVarError('Enter a variable name (letters, digits, underscore).');
        return;
      }
      if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(clean)) {
        setVarError('Must start with a letter/underscore and contain only a-z, 0-9, _.');
        return;
      }
      if (clean in vars) {
        setVarError(`"${clean}" already exists.`);
        return;
      }
      onUpdateMachineVariables({
        ...vars,
        [clean]: newVarVal.trim() || '0',
      });
      setNewVarName('');
      setNewVarVal('');
      setVarError(null);
    };

    return (
      <div
        data-property-manager="true"
        tabIndex={-1}
        className="flex flex-col h-full bg-[#F8F9FA] border-l border-gray-300 text-xs text-gray-900 select-none overflow-y-auto focus:outline-none"
      >
        <div className="px-3 py-2 border-b border-gray-300 bg-[#EFEFEF] flex items-center justify-between pr-8">
          <div className="flex items-center space-x-1.5 font-semibold text-gray-900 truncate">
            <Cpu className="w-4 h-4 text-blue-600 flex-shrink-0" />
            <span className="truncate">Global Machine Indices</span>
          </div>
          <span className="text-[10px] bg-blue-100 text-blue-800 border border-blue-300 px-1.5 py-0.5 rounded font-mono">
            GLOBAL
          </span>
        </div>

        <div className="p-2.5 space-y-2.5">
          <div className="bg-white border border-gray-300 rounded-md p-2.5 space-y-2 shadow-2xs">
            <span className="font-semibold text-gray-700 block border-b border-gray-200 pb-1 text-[10px] uppercase tracking-wider">
              Machine Hardware Variables ({Object.keys(vars).length})
            </span>
            <p className="text-[10px] text-gray-500 leading-snug">
              Global variables apply across the entire machine and can be used in any Custom Code Rule as{' '}
              <code className="bg-gray-100 px-1 rounded text-blue-800">{'{components.<name>}'}</code> or{' '}
              <code className="bg-gray-100 px-1 rounded text-blue-800">{'{globals.<name>}'}</code>.
            </p>

            <div className="space-y-1.5">
              {Object.entries(vars).map(([key, val]) => (
                <div
                  key={key}
                  className="flex items-center space-x-1.5 bg-[#F8F9FA] border border-gray-200 rounded p-1.5"
                >
                  <div className="flex-1 min-w-0">
                    <div className="font-mono text-[11px] font-semibold text-gray-800 truncate">{key}</div>
                    <div className="font-mono text-[9px] text-blue-700 truncate">
                      {'{components.' + key + '}'}
                    </div>
                  </div>
                  <input
                    type="text"
                    value={val}
                    onChange={(e) =>
                      onUpdateMachineVariables({
                        ...vars,
                        [key]: e.target.value,
                      })
                    }
                    className="w-20 bg-white border border-gray-300 focus:border-amber-500 rounded px-2 py-1 text-xs font-mono text-gray-900 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const next = { ...vars };
                      delete next[key];
                      onUpdateMachineVariables(next);
                    }}
                    className="p-1 text-gray-400 hover:text-red-600 rounded"
                    title={`Remove ${key}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white border border-gray-300 rounded-md p-2.5 space-y-2 shadow-2xs">
            <span className="font-semibold text-gray-700 block border-b border-gray-200 pb-1 text-[10px] uppercase tracking-wider">
              Define New Global Index / Variable
            </span>

            <div className="space-y-1.5">
              <div>
                <label className="text-[11px] font-medium text-gray-700 block mb-0.5">
                  Variable Identifier
                </label>
                <input
                  type="text"
                  placeholder="e.g. shieldGasIndex"
                  value={newVarName}
                  onChange={(e) => {
                    setNewVarName(e.target.value.replace(/[^a-zA-Z0-9_]/g, ''));
                    setVarError(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleAddVar();
                  }}
                  className="w-full bg-[#F3F4F6] focus:bg-white border border-gray-300 focus:border-amber-500 rounded px-2 py-1 text-xs font-mono focus:outline-none"
                />
              </div>

              <div>
                <label className="text-[11px] font-medium text-gray-700 block mb-0.5">
                  Index / Pin / Value
                </label>
                <input
                  type="text"
                  placeholder="e.g. 5 or P4"
                  value={newVarVal}
                  onChange={(e) => setNewVarVal(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleAddVar();
                  }}
                  className="w-full bg-[#F3F4F6] focus:bg-white border border-gray-300 focus:border-amber-500 rounded px-2 py-1 text-xs font-mono focus:outline-none"
                />
              </div>

              {varError && (
                <div className="text-[10px] text-red-700 bg-red-50 border border-red-200 rounded px-2 py-1">
                  {varError}
                </div>
              )}

              <button
                type="button"
                onClick={handleAddVar}
                className="w-full flex items-center justify-center space-x-1 bg-blue-600 hover:bg-blue-700 text-white py-1.5 rounded text-xs font-medium transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Global Variable</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // 2. Toolpath Feature Inspector
  if (isToolpathSelection && parentGeometry) {
    return (
      <div
        data-property-manager="true"
        tabIndex={-1}
        className="flex flex-col h-full bg-[#F8F9FA] border-l border-gray-300 text-xs text-gray-900 select-none overflow-y-auto focus:outline-none"
      >
        <div className="px-3 py-2 border-b border-gray-300 bg-[#EFEFEF] flex items-center justify-between pr-8">
          <div className="flex items-center space-x-1.5 font-semibold text-gray-900 truncate">
            <GitCommit className="w-4 h-4 text-blue-600 flex-shrink-0" />
            <span className="truncate">Toolpath: {parentGeometry.name}</span>
          </div>

          <button
            onClick={() => onRecalculateToolpath(parentGeometry.id)}
            className="flex items-center space-x-1 bg-blue-600 hover:bg-blue-700 text-white px-2 py-0.5 rounded text-xs font-medium transition-colors"
          >
            <RefreshCw className="w-3 h-3" />
            <span>Rebuild</span>
          </button>
        </div>

        <div className="p-2.5 space-y-2.5">
          <div className="bg-white border border-gray-300 rounded-md p-2.5 shadow-2xs">
            <div className="flex items-center justify-between">
              <span className="text-gray-600 font-medium">Status</span>
              {toolpathData?.state === 'up_to_date' && (
                <span className="inline-flex items-center space-x-1 text-emerald-700 bg-emerald-50 border border-emerald-300 px-2 py-0.5 rounded text-[11px] font-medium">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Up to date</span>
                </span>
              )}
              {toolpathData?.state === 'error' && (
                <span className="inline-flex items-center space-x-1 text-red-700 bg-red-50 border border-red-300 px-2 py-0.5 rounded text-[11px] font-medium">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  <span>Boundary Error</span>
                </span>
              )}
              {toolpathData?.state === 'dirty' && (
                <span className="inline-flex items-center space-x-1 text-amber-700 bg-amber-50 border border-amber-300 px-2 py-0.5 rounded text-[11px] font-medium">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  <span>Dirty</span>
                </span>
              )}
            </div>
            {toolpathData?.calculatedAt && (
              <div className="text-[10px] text-gray-500 mt-1 font-mono">
                {new Date(toolpathData.calculatedAt).toLocaleTimeString()}
              </div>
            )}
          </div>

          <div className="bg-white border border-gray-300 rounded-md p-3 space-y-2 shadow-2xs">
            <span className="font-semibold text-gray-700 block border-b border-gray-200 pb-1 text-[10px] uppercase tracking-wider">
              Toolpath Metrics
            </span>

            <div className="grid grid-cols-2 gap-2 text-[11px]">
              <div>
                <span className="text-gray-500 block">Total Layers:</span>
                <span className="text-gray-900 font-semibold text-sm">{toolpathData?.layerCount ?? 0}</span>
              </div>
              <div>
                <span className="text-gray-500 block">Total Tracks:</span>
                <span className="text-gray-900 font-semibold text-sm">{toolpathData?.trackCount ?? 0}</span>
              </div>
              <div>
                <span className="text-gray-500 block">Deposition:</span>
                <span className="text-blue-700 font-semibold text-sm">
                  {toolpathData?.totalDepositionDistance ?? 0} mm
                </span>
              </div>
              <div>
                <span className="text-gray-500 block">Travel:</span>
                <span className="text-amber-600 font-semibold text-sm">
                  {toolpathData?.totalTravelDistance ?? 0} mm
                </span>
              </div>
            </div>

            <div className="pt-2 border-t border-gray-200 flex justify-between items-center text-[11px]">
              <span className="text-gray-600">Est. Time:</span>
              <span className="text-gray-900 font-bold">
                {Math.floor((toolpathData?.estimatedTimeSeconds ?? 0) / 60)}m{' '}
                {(toolpathData?.estimatedTimeSeconds ?? 0) % 60}s
              </span>
            </div>

            {toolpathData?.usedParamRows && toolpathData.usedParamRows.length > 0 && (
              <div className="pt-2 border-t border-gray-200 text-[11px]">
                <span className="text-gray-600 block mb-1">CSV Rows Used:</span>
                <div className="flex flex-wrap gap-1">
                  {toolpathData.usedParamRows.slice(0, 18).map((r) => (
                    <span key={r} className="px-1.5 py-0.5 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded font-mono text-[10px]">
                      #{r}
                    </span>
                  ))}
                  {toolpathData.usedParamRows.length > 18 && (
                    <span className="text-[10px] text-gray-500">+{toolpathData.usedParamRows.length - 18} more</span>
                  )}
                </div>
              </div>
            )}
          </div>

          {toolpathData?.diagnostics && toolpathData.diagnostics.length > 0 && (
            <div className="space-y-1.5">
              {toolpathData.diagnostics.map((d, i) => (
                <div
                  key={i}
                  className={`p-2 rounded border text-[11px] flex items-start space-x-1.5 ${
                    d.severity === 'error'
                      ? 'bg-red-50 border-red-300 text-red-800'
                      : 'bg-amber-50 border-amber-300 text-amber-900'
                  }`}
                >
                  <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" />
                  <span>{d.message}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  // 3. Empty State
  if (!currentObject || !definition) {
    return (
      <div className="flex flex-col h-full bg-[#F8F9FA] border-l border-gray-300 text-xs text-gray-500 select-none items-center justify-center p-6 text-center">
        <Info className="w-8 h-8 text-gray-400 mb-2" />
        <p className="font-semibold text-gray-700">Properties</p>
        <p className="text-[11px] text-gray-500 mt-1">
          Select any Substrate, Parameter Set, Machine Setting, Custom Code Rule Set, or Geometry in the Simulation Tree to inspect and configure it.
        </p>
      </div>
    );
  }

  const groups: Record<string, [string, PropertyDefinition][]> = {};
  for (const [key, propDef] of Object.entries(definition.properties)) {
    // Hide parametric infill settings when Strategy is set to Custom Script Kernel
    if (
      currentObject.type === 'manufacturing.strategy' &&
      currentObject.properties.mode === 'script' &&
      propDef.group === 'Parametric Settings'
    ) {
      continue;
    }
    const groupName = propDef.group || 'General';
    if (!groups[groupName]) groups[groupName] = [];
    groups[groupName].push([key, propDef]);
  }

  const handlePropCommit = (key: string, value: any): PropertyUpdateResult => {
    let nextProps: Record<string, any> = {
      ...currentObject.properties,
      [key]: value,
    };

    // When user enables Override Position, seed posX/posY from current auto-packed location
    if (key === 'overridePosition' && value === true && currentObject.type.startsWith('geometry.')) {
      const autoPos = getCurrentObjectLocalPosition(project, currentObject);
      nextProps = {
        ...nextProps,
        posX: autoPos.posX,
        posY: autoPos.posY,
        posZ: autoPos.posZ,
      };
    }

    if (isPending) {
      onUpdatePendingProperties(nextProps);
      return { accepted: true };
    } else {
      return onUpdateProperties(currentObject.id, nextProps);
    }
  };

  const handleRefChange = (refKey: string, targetId: string) => {
    const nextRefs = {
      ...currentObject.references,
      [refKey]: targetId,
    };
    if (isPending) {
      onUpdatePendingReferences(nextRefs);
    } else {
      onUpdateReferences(currentObject.id, nextRefs);
    }
  };

  const applyParamPreset = (preset: {
    advanceOn: string;
    cursorMode: string;
    endOfTable: string;
  }) => {
    const nextProps = {
      ...currentObject.properties,
      ...preset,
    };
    if (!isPending) {
      onUpdateProperties(currentObject.id, nextProps);
    }
  };

  return (
    <div
      data-property-manager="true"
      tabIndex={-1}
      className="flex flex-col h-full bg-[#F8F9FA] border-l border-gray-300 text-xs text-gray-900 select-none overflow-y-auto focus:outline-none"
    >
      {/* Header */}
      {isPending ? (
        <div className="px-3 py-2 bg-[#FEF3C7] border-b border-amber-400 flex items-center justify-between pr-8">
          <div className="flex items-center space-x-1.5 font-semibold text-amber-950 truncate">
            <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse flex-shrink-0" />
            <span className="truncate">New {definition.name}</span>
          </div>

          <div className="flex items-center space-x-1 flex-shrink-0">
            <button
              onClick={onConfirmPending}
              className="flex items-center space-x-1 bg-emerald-600 hover:bg-emerald-700 text-white px-2 py-1 rounded text-xs font-semibold shadow-2xs transition-colors"
            >
              <Check className="w-3.5 h-3.5 stroke-[3]" />
              <span>OK</span>
            </button>
            <button
              onClick={onCancelPending}
              className="p-1 bg-white hover:bg-red-50 text-red-600 border border-red-300 rounded transition-colors"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      ) : (
        <div className="px-3 py-2 border-b border-gray-300 bg-[#EFEFEF] flex items-center justify-between pr-8">
          <div className="flex items-center space-x-1.5 font-semibold text-gray-900 truncate flex-1 mr-2">
            <Sliders className="w-3.5 h-3.5 text-gray-600 flex-shrink-0" />
            <input
              type="text"
              value={currentObject.name}
              onChange={(e) => {
                const raw = e.target.value;
                const clean = sanitizeStandardName(raw);
                if (raw !== clean) {
                  onLogRejection?.('Object Name', 'Only standard characters (letters, digits, spaces, _ and -) are allowed.');
                }
                if (clean.length > 0 || raw.length === 0) {
                  onRenameObject(currentObject.id, clean);
                }
              }}
              onBlur={(e) => {
                if (!e.target.value.trim() || !STANDARD_NAME_REGEX.test(e.target.value.trim())) {
                  onRenameObject(currentObject.id, currentObject.name.trim() || definition.name);
                }
              }}
              className="bg-transparent hover:bg-white focus:bg-white border border-transparent focus:border-blue-500 rounded px-1 py-0.5 text-gray-900 font-semibold w-full focus:outline-none truncate"
              title="Click to rename object (letters, numbers, spaces, _, -)"
            />
          </div>
          <span className="text-[10px] bg-white border border-gray-300 text-gray-600 px-1.5 py-0.5 rounded font-mono flex-shrink-0">
            {definition.name}
          </span>
        </div>
      )}

      {/* MULTI-SELECTION SUMMARY BANNER (when >1 objects are group-selected) */}
      {!isPending && selectedIds.length > 1 && (
        <div className="mx-2.5 mt-2.5 bg-blue-50 border border-blue-300 rounded-md p-2 space-y-1.5 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-blue-900 flex items-center space-x-1">
              <Layers className="w-3.5 h-3.5 text-blue-600" />
              <span>{selectedIds.length} Objects Group-Selected</span>
            </span>
            {onSelectObject && (
              <button
                type="button"
                onClick={() => onSelectObject(currentObject.id)}
                className="text-[10px] text-blue-700 hover:underline"
              >
                Single
              </button>
            )}
          </div>
          <div className="flex flex-wrap gap-1">
            {onOpenEvaluateTool && (
              <>
                <button
                  type="button"
                  onClick={() => onOpenEvaluateTool('mass')}
                  className="flex items-center space-x-1 bg-white hover:bg-blue-100 text-blue-800 border border-blue-300 px-1.5 py-0.5 rounded text-[10px] font-medium"
                >
                  <Calculator className="w-3 h-3" />
                  <span>Mass Properties</span>
                </button>
                <button
                  type="button"
                  onClick={() => onOpenEvaluateTool('print-stats')}
                  className="flex items-center space-x-1 bg-white hover:bg-blue-100 text-blue-800 border border-blue-300 px-1.5 py-0.5 rounded text-[10px] font-medium"
                >
                  <Clock className="w-3 h-3" />
                  <span>Print Time</span>
                </button>
              </>
            )}
            {onDeleteSelectedGroup && (
              <button
                type="button"
                onClick={onDeleteSelectedGroup}
                className="flex items-center space-x-1 bg-white hover:bg-red-50 text-red-700 border border-red-300 px-1.5 py-0.5 rounded text-[10px] font-medium"
              >
                <Trash2 className="w-3 h-3" />
                <span>Delete Group</span>
              </button>
            )}
          </div>
        </div>
      )}

      <div className="p-2.5 space-y-2.5">
        {/* SPECIAL ACTION CARD: Manufacturing Strategy Builder & Custom Variables */}
        {currentObject.type === 'manufacturing.strategy' && (
          <div className="bg-white border border-gray-300 rounded-md p-2.5 space-y-2.5 shadow-2xs">
            <div className="flex items-center justify-between border-b border-gray-200 pb-1">
              <span className="font-semibold text-gray-700 text-[10px] uppercase tracking-wider flex items-center space-x-1">
                <Route className="w-3.5 h-3.5 text-slate-700" />
                <span>Strategy Definition</span>
              </span>
              {onOpenStrategyModal && (
                <button
                  type="button"
                  onClick={() => onOpenStrategyModal(currentObject.id)}
                  className="bg-blue-600 hover:bg-blue-700 text-white px-2.5 py-0.5 rounded text-[11px] font-medium"
                >
                  Open Builder...
                </button>
              )}
            </div>

            {Array.isArray(currentObject.metadata?.customVariables) &&
              currentObject.metadata.customVariables.length > 0 &&
              onUpdateStrategyVars && (
                <div className="space-y-1.5">
                  <span className="text-[10px] font-semibold text-gray-500 uppercase tracking-wider block">
                    Strategy Custom Variables
                  </span>
                  {(currentObject.metadata.customVariables as StrategyVariable[]).map((sv, idx) => (
                    <div key={sv.name} className="flex items-center justify-between space-x-2">
                      <label className="text-[11px] font-mono text-gray-800 truncate flex-1" title={sv.description}>
                        {sv.name}
                      </label>
                      {sv.type === 'boolean' ? (
                        <input
                          type="checkbox"
                          checked={Boolean(sv.value)}
                          onChange={(e) => {
                            const updated = (currentObject.metadata?.customVariables as StrategyVariable[]).map(
                              (item, i) => (i === idx ? { ...item, value: e.target.checked } : item)
                            );
                            onUpdateStrategyVars(currentObject.id, updated);
                          }}
                          className="rounded border-gray-300 text-blue-600"
                        />
                      ) : sv.type === 'number' ? (
                        <div className="w-24">
                          <ValidatedNumberInput
                            id={`${currentObject.id}-var-${sv.name}`}
                            value={Number(sv.value)}
                            propDef={{ type: 'number', label: sv.name, default: 0, step: 0.1 }}
                            onCommit={(num) => {
                              const updated = (currentObject.metadata?.customVariables as StrategyVariable[]).map(
                                (item, i) => (i === idx ? { ...item, value: num } : item)
                              );
                              onUpdateStrategyVars(currentObject.id, updated);
                              return { accepted: true };
                            }}
                            onLogRejection={onLogRejection}
                          />
                        </div>
                      ) : (
                        <DeferredStringInput
                          id={`${currentObject.id}-var-${sv.name}`}
                          value={String(sv.value)}
                          onCommit={(str) => {
                            const updated = (currentObject.metadata?.customVariables as StrategyVariable[]).map(
                              (item, i) => (i === idx ? { ...item, value: str } : item)
                            );
                            onUpdateStrategyVars(currentObject.id, updated);
                          }}
                          className="w-24 bg-[#F3F4F6] border border-gray-300 rounded px-1.5 py-0.5 font-mono text-[11px]"
                        />
                      )}
                    </div>
                  ))}
                </div>
              )}
          </div>
        )}

        {/* SPECIAL ACTION CARD: Machine Setting -> Global Indices Quick Access */}
        {currentObject.type === 'machine.profile' && onSelectObject && (
          <div className="bg-white border border-gray-300 rounded-md p-2.5 flex items-center justify-between shadow-2xs">
            <div className="min-w-0 pr-2">
              <span className="font-semibold text-gray-800 text-[11px] flex items-center space-x-1">
                <Cpu className="w-3.5 h-3.5 text-blue-600" />
                <span>Global Machine Indices</span>
              </span>
              <span className="text-[10px] text-gray-500 block truncate">
                {Object.keys(project.machineVariables ?? {}).length} global variables defined
              </span>
            </div>
            <button
              type="button"
              onClick={() => onSelectObject('global-indices')}
              className="bg-blue-600 hover:bg-blue-700 text-white px-2.5 py-1 rounded text-[11px] font-medium flex-shrink-0"
            >
              Manage
            </button>
          </div>
        )}
        {/* SPECIAL ACTION CARD: Parameter Set CSV Upload & Quick Presets */}
        {currentObject.type.startsWith('parameters.') && (
          <div className="bg-white border border-gray-300 rounded-md p-2.5 space-y-2.5 shadow-2xs">
            <div className="flex items-center justify-between border-b border-gray-200 pb-1">
              <span className="font-semibold text-gray-700 text-[10px] uppercase tracking-wider flex items-center space-x-1">
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                <span>CSV Table Source</span>
              </span>
              <span className="text-[10px] text-gray-500 font-mono">
                {currentObject.metadata?.dataset
                  ? `${currentObject.metadata.dataset.rows.length} rows`
                  : 'Default values'}
              </span>
            </div>

            <div className="flex items-center justify-between bg-[#F3F4F6] border border-gray-200 rounded px-2 py-1.5">
              <span className="text-[11px] font-medium text-gray-800 truncate">
                {currentObject.metadata?.dataset?.filename || 'No CSV loaded'}
              </span>
              <button
                onClick={() => onOpenCsvModal(currentObject.id)}
                className="flex items-center space-x-1 bg-emerald-600 hover:bg-emerald-700 text-white px-2 py-0.5 rounded text-[11px] font-medium flex-shrink-0"
              >
                <Upload className="w-3 h-3" />
                <span>{currentObject.metadata?.dataset ? 'Change / Map' : 'Import CSV'}</span>
              </button>
            </div>

            <div>
              <span className="text-[10px] font-semibold text-gray-500 uppercase tracking-wider block mb-1">
                Quick Progression Presets
              </span>
              <div className="flex flex-wrap gap-1">
                <button
                  type="button"
                  onClick={() =>
                    applyParamPreset({
                      advanceOn: 'per_element',
                      cursorMode: 'continue',
                      endOfTable: 'loop',
                    })
                  }
                  className="px-2 py-0.5 bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200 rounded text-[10px] font-medium"
                >
                  Continue Across Objects
                </button>
                <button
                  type="button"
                  onClick={() =>
                    applyParamPreset({
                      advanceOn: 'per_layer',
                      cursorMode: 'restart_per_element',
                      endOfTable: 'loop',
                    })
                  }
                  className="px-2 py-0.5 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 rounded text-[10px] font-medium"
                >
                  FGM / Layer (Restart Each)
                </button>
                <button
                  type="button"
                  onClick={() =>
                    applyParamPreset({
                      advanceOn: 'per_layer',
                      cursorMode: 'continue',
                      endOfTable: 'loop',
                    })
                  }
                  className="px-2 py-0.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded text-[10px] font-medium"
                >
                  FGM / Layer (Continue)
                </button>
                <button
                  type="button"
                  onClick={() =>
                    applyParamPreset({
                      advanceOn: 'per_element',
                      cursorMode: 'restart_per_object',
                      endOfTable: 'loop',
                    })
                  }
                  className="px-2 py-0.5 bg-gray-100 hover:bg-gray-200 text-gray-800 border border-gray-300 rounded text-[10px] font-medium"
                >
                  Restart Per Object
                </button>
              </div>
            </div>
          </div>
        )}

        {/* SPECIAL ACTION CARD: Custom Code Rule Set Editor */}
        {currentObject.type === 'machine.code-rules' && (
          <div className="bg-white border border-gray-300 rounded-md p-2.5 space-y-2 shadow-2xs">
            <div className="flex items-center justify-between border-b border-gray-200 pb-1">
              <span className="font-semibold text-gray-700 text-[10px] uppercase tracking-wider flex items-center space-x-1">
                <Code2 className="w-3.5 h-3.5 text-amber-600" />
                <span>Assigned M/G-Code Rules</span>
              </span>
              <button
                onClick={() => onOpenRulesModal(currentObject.id)}
                className="bg-blue-600 hover:bg-blue-700 text-white px-2.5 py-0.5 rounded text-[11px] font-medium"
              >
                Edit Rules...
              </button>
            </div>

            <div className="space-y-1 max-h-60 overflow-y-auto">
              {((currentObject.metadata?.rules as MachineCodeRule[]) || []).map((rule) => (
                <div
                  key={rule.id}
                  className={`p-1.5 rounded border text-[10px] ${
                    rule.enabled
                      ? 'bg-[#F8F9FA] border-gray-200 text-gray-800'
                      : 'bg-gray-100 border-gray-200 text-gray-400'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold truncate">{rule.name}</span>
                    <span className="font-mono text-[9px] bg-blue-50 text-blue-700 px-1 rounded border border-blue-200">
                      {rule.event}
                    </span>
                  </div>
                  <div className="font-mono text-[9px] text-gray-500 truncate mt-0.5">
                    {rule.template}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* PARENT REFERENCES CARD (for Geometries: Substrate, Parameter Set, Machine Setting, Custom Code Rules) */}
        {definition.references && Object.keys(definition.references).length > 0 && (
          <div className="bg-white border border-gray-300 rounded-md p-2.5 space-y-2 shadow-2xs">
            <span className="font-semibold text-gray-700 flex items-center space-x-1 border-b border-gray-200 pb-1 text-[10px] uppercase tracking-wider">
              <Link2 className="w-3.5 h-3.5 text-blue-600" />
              <span>Parent Dependencies</span>
            </span>

            {Object.entries(definition.references).map(([refKey, refDef]) => {
              const matchingTargets = project.objects.filter((o) =>
                refDef.type.endsWith('.') ? o.type.startsWith(refDef.type) : o.type === refDef.type
              );
              const currentVal = currentObject.references?.[refKey] ?? '';

              return (
                <div key={refKey} className="flex flex-col space-y-0.5">
                  <label className="font-medium text-[11px] text-gray-800">{refDef.label}</label>
                  <select
                    value={currentVal}
                    onChange={(e) => handleRefChange(refKey, e.target.value)}
                    className="w-full bg-[#F3F4F6] border border-gray-300 focus:border-amber-500 rounded px-2 py-1 text-gray-900 text-xs focus:outline-none"
                  >
                    {refDef.allowNone && <option value="none">-- None / Default --</option>}
                    {matchingTargets.map((target) => (
                      <option key={target.id} value={target.id}>
                        {target.name}
                      </option>
                    ))}
                  </select>
                  {refDef.description && (
                    <span className="text-[10px] text-gray-500 leading-tight">
                      {refDef.description}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* SCHEMA-DRIVEN PROPERTY GROUPS */}
        {Object.entries(groups).map(([groupName, props]) => (
          <div
            key={groupName}
            className="bg-white border border-gray-300 rounded-md p-2.5 space-y-2 shadow-2xs"
          >
            <span className="font-semibold text-gray-700 block border-b border-gray-200 pb-1 text-[10px] uppercase tracking-wider">
              {groupName}
            </span>

            <div className="space-y-2">
              {props.map(([propKey, propDef]) => {
                const isGeometry = currentObject.type.startsWith('geometry.');
                const isOverrideOff = isGeometry && !currentObject.properties.overridePosition;
                const isPosXY = propKey === 'posX' || propKey === 'posY';
                const isFieldDisabled = isOverrideOff && isPosXY;

                let value = currentObject.properties[propKey] ?? propDef.default;
                if (isFieldDisabled) {
                  const autoPos = getCurrentObjectLocalPosition(project, currentObject);
                  value = propKey === 'posX' ? autoPos.posX : autoPos.posY;
                }

                return (
                  <div key={propKey} className="flex flex-col space-y-1">
                    <div className="flex items-center justify-between text-gray-800">
                      <label htmlFor={propKey} className="font-medium text-[11px]">
                        {propDef.label}
                      </label>
                      {isFieldDisabled ? (
                        <span className="text-[9px] bg-blue-50 text-blue-700 border border-blue-200 px-1 rounded font-medium">
                          Auto
                        </span>
                      ) : (
                        propDef.unit && (
                          <span className="text-[10px] text-gray-500 font-mono">[{propDef.unit}]</span>
                        )
                      )}
                    </div>

                    {(propDef.type === 'number' || propDef.type === 'integer') && (
                      <ValidatedNumberInput
                        id={`${currentObject.id}-${propKey}`}
                        value={Number(value)}
                        propDef={propDef}
                        disabled={isFieldDisabled}
                        onCommit={(num) => handlePropCommit(propKey, num)}
                        onLogRejection={onLogRejection}
                      />
                    )}

                    {propDef.type === 'string' && (
                      <DeferredStringInput
                        id={`${currentObject.id}-${propKey}`}
                        value={String(value ?? '')}
                        onCommit={(val) => handlePropCommit(propKey, val)}
                        className="w-full bg-[#F3F4F6] focus:bg-white border border-gray-300 focus:border-amber-500 rounded px-2 py-1 text-gray-900 text-xs font-mono focus:outline-none"
                      />
                    )}

                    {propDef.type === 'boolean' && (
                      <div className="flex items-center justify-between pt-0.5">
                        <span className="text-gray-500 text-[11px]">Enabled</span>
                        <button
                          type="button"
                          onClick={() => handlePropCommit(propKey, !value)}
                          className={`w-9 h-5 flex items-center rounded-full p-1 transition-colors ${
                            value ? 'bg-blue-600' : 'bg-gray-300'
                          }`}
                        >
                          <div
                            className={`bg-white w-3.5 h-3.5 rounded-full shadow transform transition-transform ${
                              value ? 'translate-x-4' : 'translate-x-0'
                            }`}
                          />
                        </button>
                      </div>
                    )}

                    {propDef.type === 'enum' && (
                      <select
                        id={propKey}
                        value={value}
                        onChange={(e) => handlePropCommit(propKey, e.target.value)}
                        className="w-full bg-[#F3F4F6] border border-gray-300 focus:border-amber-500 rounded px-2 py-1 text-gray-900 text-xs focus:outline-none"
                      >
                        {propDef.options?.map((opt: PropertyOption) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    )}

                    {propDef.description && (
                      <span className="text-[10px] text-gray-500 leading-tight">
                        {propDef.description}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
