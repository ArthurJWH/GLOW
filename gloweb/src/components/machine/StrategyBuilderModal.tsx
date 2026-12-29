import React, { useState, useEffect } from 'react';
import type {
  ProjectObject,
  StrategyMode,
  StrategyVariable,
} from '../../core/types';
import {
  DEFAULT_STRATEGY_SCRIPT,
  DEFAULT_STRATEGY_VARIABLES,
  STRATEGY_STARTER_SCRIPTS,
  testCompileStrategyScript,
} from '../../core/toolpath/strategyEngine';
import {
  Route,
  Plus,
  Trash2,
  Check,
  X,
  Play,
  AlertTriangle,
  CheckCircle2,
  Cpu,
} from 'lucide-react';

interface StrategyBuilderModalProps {
  isOpen: boolean;
  onClose: () => void;
  strategyObjects: ProjectObject[];
  activeStrategyId: string | null;
  globalMachineVariables: Record<string, string>;
  onSaveStrategy: (
    strategyId: string,
    mode: StrategyMode,
    customVariables: StrategyVariable[],
    script: string
  ) => void;
}

export const StrategyBuilderModal: React.FC<StrategyBuilderModalProps> = ({
  isOpen,
  onClose,
  strategyObjects,
  activeStrategyId,
  globalMachineVariables,
  onSaveStrategy,
}) => {
  const [selectedId, setSelectedId] = useState<string>(
    activeStrategyId || strategyObjects[0]?.id || ''
  );
  const targetObj =
    strategyObjects.find((s) => s.id === selectedId) ?? strategyObjects[0];

  const [mode, setMode] = useState<StrategyMode>('parametric');
  const [customVars, setCustomVars] = useState<StrategyVariable[]>([]);
  const [script, setScript] = useState<string>(DEFAULT_STRATEGY_SCRIPT);

  const [newVarName, setNewVarName] = useState('');
  const [newVarType, setNewVarType] = useState<'number' | 'boolean' | 'string'>('number');
  const [newVarValue, setNewVarValue] = useState('1.0');
  const [varError, setVarError] = useState<string | null>(null);

  const [compileStatus, setCompileStatus] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  useEffect(() => {
    if (isOpen) {
      setSelectedId(activeStrategyId || strategyObjects[0]?.id || '');
      setCompileStatus(null);
    }
  }, [isOpen, activeStrategyId, strategyObjects]);

  useEffect(() => {
    if (isOpen && targetObj) {
      setMode((targetObj.properties.mode as StrategyMode) ?? 'parametric');
      const existingVars = targetObj.metadata?.customVariables as StrategyVariable[] | undefined;
      setCustomVars(
        Array.isArray(existingVars)
          ? existingVars.map((v) => ({ ...v }))
          : DEFAULT_STRATEGY_VARIABLES.map((v) => ({ ...v }))
      );
      setScript(String(targetObj.metadata?.script ?? DEFAULT_STRATEGY_SCRIPT));
      setCompileStatus(null);
    }
  }, [isOpen, selectedId, targetObj]);

  if (!isOpen) return null;

  const handleAddVar = () => {
    const clean = newVarName.trim();
    if (!clean) {
      setVarError('Enter a variable identifier.');
      return;
    }
    if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(clean)) {
      setVarError('Identifier must start with a letter/_ and use only a-z, 0-9, _.');
      return;
    }
    if (customVars.some((v) => v.name === clean)) {
      setVarError(`Variable "${clean}" already exists in this strategy.`);
      return;
    }

    let parsed: number | boolean | string = newVarValue;
    if (newVarType === 'number') {
      const n = parseFloat(newVarValue);
      parsed = Number.isFinite(n) ? n : 0;
    } else if (newVarType === 'boolean') {
      parsed = newVarValue.toLowerCase() === 'true' || newVarValue === '1';
    }

    setCustomVars([
      ...customVars,
      { name: clean, type: newVarType, value: parsed },
    ]);
    setNewVarName('');
    setNewVarValue(newVarType === 'boolean' ? 'true' : '1.0');
    setVarError(null);
  };

  const handleLoadStarter = (templateId: string) => {
    const tmpl = STRATEGY_STARTER_SCRIPTS.find((t) => t.id === templateId);
    if (!tmpl) return;
    setMode('script');
    setCustomVars(tmpl.variables.map((v) => ({ ...v })));
    setScript(tmpl.script);
    setCompileStatus(null);
  };

  const handleDryRun = () => {
    const res = testCompileStrategyScript(script, customVars);
    if (res.ok) {
      setCompileStatus({
        ok: true,
        message: `Compiled cleanly (${res.segmentCount} segments generated in sample box test).`,
      });
    } else {
      setCompileStatus({
        ok: false,
        message: res.error || 'Script verification failed.',
      });
    }
  };

  const handleSave = () => {
    if (targetObj) {
      onSaveStrategy(targetObj.id, mode, customVars, script);
    }
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-xs p-4"
      onClick={onClose}
    >
      <div
        className="bg-white border border-gray-300 rounded-lg shadow-2xl w-full max-w-4xl flex flex-col max-h-[90vh] overflow-hidden text-gray-800 text-xs"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-2.5 border-b border-gray-300 bg-[#EFEFEF]">
          <div className="flex items-center space-x-3">
            <div className="flex items-center space-x-2 font-semibold text-sm text-gray-900">
              <Route className="w-4 h-4 text-slate-700" />
              <span>Manufacturing Strategy Builder</span>
            </div>

            {strategyObjects.length > 0 && (
              <select
                value={selectedId}
                onChange={(e) => setSelectedId(e.target.value)}
                className="bg-white border border-gray-300 rounded px-2 py-0.5 text-xs font-medium text-gray-800"
              >
                {strategyObjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    Strategy: {s.name}
                  </option>
                ))}
              </select>
            )}
          </div>

          <button
            onClick={onClose}
            className="p-1 hover:bg-gray-200 rounded text-gray-500 hover:text-gray-900"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#F8F9FA]">
          {!targetObj ? (
            <div className="bg-white border border-gray-300 rounded-lg p-6 text-center text-gray-600">
              No Custom Strategy objects exist yet. Create one from{' '}
              <strong>Machine &amp; CAM → + Strategy</strong>.
            </div>
          ) : (
            <>
              {/* Execution Mode Selector */}
              <div className="bg-white border border-gray-300 rounded-lg p-3 flex flex-wrap items-center justify-between gap-2 shadow-2xs">
                <div>
                  <span className="font-semibold text-gray-900 block">Strategy Mode</span>
                  <span className="text-[11px] text-gray-500">
                    Choose Parametric Pattern controls or write a Custom JavaScript Path Kernel.
                  </span>
                </div>

                <div className="flex items-center space-x-1 bg-gray-100 p-0.5 rounded border border-gray-300">
                  <button
                    type="button"
                    onClick={() => setMode('parametric')}
                    className={`px-3 py-1 rounded text-xs font-medium transition-colors ${
                      mode === 'parametric'
                        ? 'bg-blue-600 text-white shadow-2xs'
                        : 'text-gray-700 hover:bg-gray-200'
                    }`}
                  >
                    Parametric Pattern
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode('script')}
                    className={`px-3 py-1 rounded text-xs font-medium transition-colors ${
                      mode === 'script'
                        ? 'bg-blue-600 text-white shadow-2xs'
                        : 'text-gray-700 hover:bg-gray-200'
                    }`}
                  >
                    Custom Script Kernel
                  </button>
                </div>
              </div>

              {/* Strategy Custom Variables */}
              <div className="bg-white border border-gray-300 rounded-lg p-3 space-y-2.5 shadow-2xs">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="font-semibold text-gray-900">
                      Strategy Custom Variables ({customVars.length})
                    </span>
                    <span className="text-[11px] text-gray-500 block">
                      Variables scoped to this strategy. Reference them directly as{' '}
                      <code className="bg-gray-100 px-1 rounded text-blue-800">vars.name</code> or{' '}
                      <code className="bg-gray-100 px-1 rounded text-blue-800">name</code> in scripts, and edit them anytime in Properties.
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {customVars.map((v, idx) => (
                    <div
                      key={v.name}
                      className="flex items-center space-x-1.5 bg-[#F8F9FA] border border-gray-200 rounded px-2 py-1.5"
                    >
                      <span className="font-mono text-[11px] font-semibold text-gray-800 flex-1 truncate">
                        {v.name}
                      </span>
                      <span className="text-[9px] uppercase bg-white border border-gray-300 text-gray-500 px-1 rounded">
                        {v.type}
                      </span>
                      {v.type === 'boolean' ? (
                        <input
                          type="checkbox"
                          checked={Boolean(v.value)}
                          onChange={(e) =>
                            setCustomVars(
                              customVars.map((item, i) =>
                                i === idx ? { ...item, value: e.target.checked } : item
                              )
                            )
                          }
                          className="rounded border-gray-300 text-blue-600"
                        />
                      ) : (
                        <input
                          type={v.type === 'number' ? 'number' : 'text'}
                          step="any"
                          value={String(v.value)}
                          onChange={(e) => {
                            const nextVal =
                              v.type === 'number'
                                ? parseFloat(e.target.value) || 0
                                : e.target.value;
                            setCustomVars(
                              customVars.map((item, i) =>
                                i === idx ? { ...item, value: nextVal } : item
                              )
                            );
                          }}
                          className="w-20 bg-white border border-gray-300 rounded px-1.5 py-0.5 font-mono text-[11px] text-gray-900 focus:outline-none focus:border-blue-500"
                        />
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          setCustomVars(customVars.filter((_, i) => i !== idx))
                        }
                        className="text-gray-400 hover:text-red-600 p-0.5"
                        title={`Delete ${v.name}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>

                {/* Add New Custom Variable */}
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <input
                    type="text"
                    placeholder="Variable identifier (e.g. waveAmplitude)"
                    value={newVarName}
                    onChange={(e) => {
                      setNewVarName(e.target.value.replace(/[^a-zA-Z0-9_]/g, ''));
                      setVarError(null);
                    }}
                    className="flex-1 min-w-[160px] bg-white border border-gray-300 rounded px-2 py-1 font-mono text-[11px] focus:outline-none focus:border-blue-500"
                  />
                  <select
                    value={newVarType}
                    onChange={(e) => setNewVarType(e.target.value as any)}
                    className="bg-white border border-gray-300 rounded px-2 py-1 text-[11px]"
                  >
                    <option value="number">Number</option>
                    <option value="boolean">Boolean</option>
                    <option value="string">String</option>
                  </select>
                  <input
                    type="text"
                    placeholder="Initial value"
                    value={newVarValue}
                    onChange={(e) => setNewVarValue(e.target.value)}
                    className="w-24 bg-white border border-gray-300 rounded px-2 py-1 font-mono text-[11px] focus:outline-none focus:border-blue-500"
                  />
                  <button
                    type="button"
                    onClick={handleAddVar}
                    className="flex items-center space-x-1 bg-blue-600 hover:bg-blue-700 text-white px-2.5 py-1 rounded text-[11px] font-medium"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Variable</span>
                  </button>
                </div>
                {varError && (
                  <div className="text-[11px] text-red-700 bg-red-50 border border-red-200 rounded px-2 py-1">
                    {varError}
                  </div>
                )}
              </div>

              {/* Read-Only Global Machine Constants */}
              <div className="bg-white border border-gray-300 rounded-lg p-3 space-y-1.5 shadow-2xs">
                <div className="flex items-center space-x-1.5 font-semibold text-gray-800 text-[11px]">
                  <Cpu className="w-3.5 h-3.5 text-slate-700" />
                  <span>Global Machine Constants (Read-Only, Independent of Strategy)</span>
                </div>
                <div className="flex flex-wrap gap-1.5 text-[10px] font-mono">
                  {[
                    'machine.safeHeight',
                    'machine.travelSpeed',
                    'machine.gasFlowRate',
                    'machine.toolSizeOffset',
                    'machine.toolOffsetX/Y/Z',
                    ...Object.keys(globalMachineVariables).map((k) => `machine.variables.${k}`),
                  ].map((tag) => (
                    <span
                      key={tag}
                      className="px-1.5 py-0.5 bg-gray-100 border border-gray-300 rounded text-gray-700"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              </div>

              {mode === 'parametric' ? (
                <div className="bg-white border border-gray-300 rounded-lg p-3 text-[11px] text-gray-600">
                  In <strong>Parametric Pattern</strong> mode, configure the infill pattern, initial angle,
                  layer rotation step, perimeter passes, and hatch stepover scale directly in the{' '}
                  <strong>Properties</strong> panel after clicking Save.
                </div>
              ) : (
                <div className="bg-white border border-gray-300 rounded-lg p-3 space-y-2.5 shadow-2xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-gray-900">
                      Custom Path Kernel (JavaScript)
                    </span>
                    <div className="flex items-center space-x-1.5">
                      <span className="text-[10px] text-gray-500">Starter Templates:</span>
                      {STRATEGY_STARTER_SCRIPTS.map((tmpl) => (
                        <button
                          key={tmpl.id}
                          type="button"
                          onClick={() => handleLoadStarter(tmpl.id)}
                          className="px-2 py-0.5 bg-gray-100 hover:bg-gray-200 border border-gray-300 rounded text-[10px] font-medium text-gray-800"
                          title={tmpl.description}
                        >
                          {tmpl.name}
                        </button>
                      ))}
                    </div>
                  </div>

                  <textarea
                    rows={14}
                    value={script}
                    onChange={(e) => {
                      setScript(e.target.value);
                      setCompileStatus(null);
                    }}
                    spellCheck={false}
                    className="w-full bg-[#F8F9FA] focus:bg-white border border-gray-300 focus:border-blue-500 rounded p-2.5 font-mono text-[11px] text-gray-900 leading-relaxed focus:outline-none"
                  />

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={handleDryRun}
                      className="flex items-center space-x-1.5 bg-white hover:bg-gray-100 border border-gray-300 text-gray-800 px-3 py-1 rounded text-xs font-medium"
                    >
                      <Play className="w-3.5 h-3.5 text-blue-700" />
                      <span>Test Compile &amp; Dry-Run</span>
                    </button>

                    {compileStatus && (
                      <div
                        className={`flex items-center space-x-1.5 px-2.5 py-1 rounded border text-[11px] ${
                          compileStatus.ok
                            ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                            : 'bg-red-50 border-red-300 text-red-800'
                        }`}
                      >
                        {compileStatus.ok ? (
                          <CheckCircle2 className="w-3.5 h-3.5 flex-shrink-0" />
                        ) : (
                          <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0" />
                        )}
                        <span>{compileStatus.message}</span>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end space-x-2 px-4 py-3 border-t border-gray-300 bg-[#EFEFEF]">
          <button
            onClick={onClose}
            className="px-3 py-1.5 rounded bg-white border border-gray-300 hover:bg-gray-100 text-gray-700 transition-colors"
          >
            Cancel
          </button>
          {targetObj && (
            <button
              onClick={handleSave}
              className="flex items-center space-x-1.5 bg-blue-600 hover:bg-blue-700 text-white px-4 py-1.5 rounded font-medium transition-colors shadow-2xs"
            >
              <Check className="w-4 h-4" />
              <span>Save &quot;{targetObj.name}&quot;</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
