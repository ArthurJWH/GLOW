import React, { useState, useEffect } from 'react';
import type {
  MachineCodeRule,
  MachineRuleEvent,
  ProjectObject,
} from '../../core/types';
import { DEFAULT_MACHINE_RULES } from '../../core/machine/defaultProfile';
import {
  Code2,
  Plus,
  Trash2,
  Check,
  X,
  RotateCcw,
} from 'lucide-react';

interface MachineSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  ruleSetObjects: ProjectObject[];
  activeRulesObjId: string | null;
  machineVariables: Record<string, string>;
  onUpdateMachineVariables: (vars: Record<string, string>) => void;
  onSaveRules: (rulesObjId: string, rules: MachineCodeRule[]) => void;
}

const AVAILABLE_EVENTS: { event: MachineRuleEvent; label: string }[] = [
  { event: 'job:start', label: 'Job Start' },
  { event: 'object:start', label: 'Object Start' },
  { event: 'layer:start', label: 'Layer Start' },
  { event: 'track:start', label: 'Track Strike On' },
  { event: 'track:end', label: 'Track Strike Off' },
  { event: 'layer:end', label: 'Layer End' },
  { event: 'object:end', label: 'Object End' },
  { event: 'job:end', label: 'Job End' },
  { event: 'powder:adjust', label: 'Powder / Feed Adjust' },
  { event: 'cooldown:track', label: 'Cooldown Inter-Tracks' },
  { event: 'cooldown:layer', label: 'Cooldown Inter-Layers' },
  { event: 'cooldown:object', label: 'Cooldown Inter-Objects' },
  { event: 'camera:on', label: 'Camera Power On' },
  { event: 'camera:start', label: 'Camera Trigger' },
];

const SUGGESTED_PLACEHOLDERS = [
  { tag: '{process.laserPower}', desc: 'Laser power percentage/watts' },
  { tag: '{process.scanningSpeed}', desc: 'Travel/scanning speed (mm/min)' },
  { tag: '{process.hopper1Rpm}', desc: 'Hopper 1 feed velocity (RPM)' },
  { tag: '{process.hopper2Rpm}', desc: 'Hopper 2 feed velocity (RPM)' },
  { tag: '{process.gasFlowRate}', desc: 'Argon carrier gas flow rate (L/min)' },
  { tag: '{position.x}', desc: 'Current or target X coordinate' },
  { tag: '{position.y}', desc: 'Current or target Y coordinate' },
  { tag: '{position.z}', desc: 'Current or target Z coordinate' },
  { tag: '{object.name}', desc: 'Geometry object name' },
  { tag: '{object.index}', desc: '1-based object index' },
  { tag: '{layer.index}', desc: 'Zero-based layer counter' },
  { tag: '{track.index}', desc: 'Zero-based track counter' },
  { tag: '{machine.safeHeight}', desc: 'Z clearance safe height' },
  { tag: '{machine.travelSpeed}', desc: 'Non-deposition traverse speed' },
  { tag: '{components.fumeExtractorIndex}', desc: 'Fume extractor hardware index' },
  { tag: '{components.argonPurgeIndex}', desc: 'Argon purge gas index' },
  { tag: '{components.hopper1Index}', desc: 'Hopper 1 dispenser index' },
  { tag: '{components.argonCarrier1Index}', desc: 'Argon carrier 1 index' },
  { tag: '{cooldown.time}', desc: 'Active cooldown seconds' },
];

export const MachineSettingsModal: React.FC<MachineSettingsModalProps> = ({
  isOpen,
  onClose,
  ruleSetObjects,
  activeRulesObjId,
  machineVariables,
  onUpdateMachineVariables,
  onSaveRules,
}) => {
  const [selectedRuleSetId, setSelectedRuleSetId] = useState<string>(
    activeRulesObjId || ruleSetObjects[0]?.id || ''
  );
  const targetObj =
    ruleSetObjects.find((r) => r.id === selectedRuleSetId) ?? ruleSetObjects[0];

  const [rules, setRules] = useState<MachineCodeRule[]>([]);
  const [editingRule, setEditingRule] = useState<MachineCodeRule | null>(null);
  const [newVarName, setNewVarName] = useState('');
  const [newVarValue, setNewVarValue] = useState('');
  const [showGlobalsPanel, setShowGlobalsPanel] = useState(true);

  useEffect(() => {
    if (isOpen) {
      const targetId = activeRulesObjId || ruleSetObjects[0]?.id || '';
      setSelectedRuleSetId(targetId);
    }
  }, [isOpen, activeRulesObjId, ruleSetObjects]);

  useEffect(() => {
    if (isOpen && targetObj) {
      const existing = (targetObj.metadata?.rules as MachineCodeRule[]) ?? [];
      setRules(existing.map((r) => ({ ...r })));
    }
  }, [isOpen, selectedRuleSetId, targetObj]);

  if (!isOpen) return null;

  const handleSave = () => {
    if (targetObj) {
      onSaveRules(targetObj.id, rules);
    }
    onClose();
  };

  const handleResetRules = () => {
    if (confirm('Reset this rule set to factory standard defaults?')) {
      setRules(DEFAULT_MACHINE_RULES.map((r) => ({ ...r })));
    }
  };

  const handleAddRule = () => {
    setEditingRule({
      id: 'rule-' + Date.now(),
      name: 'Custom Machine Rule',
      event: 'object:start',
      priority: 50,
      enabled: true,
      template: '; Custom G-Code rule for {object.name}\nM201 (SDC {process.laserPower})',
      description: 'User-defined custom CNC machine sequence',
    });
  };

  const handleSaveRule = (rule: MachineCodeRule) => {
    const exists = rules.some((r) => r.id === rule.id);
    setRules(exists ? rules.map((r) => (r.id === rule.id ? rule : r)) : [...rules, rule]);
    setEditingRule(null);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4">
      <div className="bg-white border border-gray-300 rounded-lg shadow-2xl w-full max-w-4xl flex flex-col max-h-[90vh] overflow-hidden text-gray-800 text-xs">
        <div className="flex items-center justify-between px-4 py-2.5 border-b border-gray-300 bg-[#EFEFEF]">
          <div className="flex items-center space-x-3">
            <div className="flex items-center space-x-2 font-semibold text-sm text-gray-900">
              <Code2 className="w-4 h-4 text-amber-600" />
              <span>Custom Code Rule Builder</span>
            </div>

            {ruleSetObjects.length > 0 && (
              <select
                value={selectedRuleSetId}
                onChange={(e) => setSelectedRuleSetId(e.target.value)}
                className="bg-white border border-gray-300 rounded px-2 py-0.5 text-xs font-medium text-gray-800"
              >
                {ruleSetObjects.map((r) => (
                  <option key={r.id} value={r.id}>
                    Rule Set: {r.name}
                  </option>
                ))}
              </select>
            )}
          </div>

          <button onClick={onClose} className="p-1 hover:bg-gray-200 rounded text-gray-500 hover:text-gray-900">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#F8F9FA]">
          {/* Global Machine Indices / Variables Card */}
          <div className="bg-white border border-gray-300 rounded-lg p-3 shadow-2xs">
            <div className="flex items-center justify-between">
              <div>
                <span className="font-semibold text-gray-900">
                  Global Machine Indices & Variables ({Object.keys(machineVariables).length})
                </span>
                <span className="text-[11px] text-gray-500 block">
                  Shared across the entire machine. Reference any variable as {'{components.name}'} or {'{globals.name}'}.
                </span>
              </div>
              <button
                type="button"
                onClick={() => setShowGlobalsPanel((v) => !v)}
                className="px-2 py-1 text-[11px] bg-gray-100 hover:bg-gray-200 rounded border border-gray-300 text-gray-700"
              >
                {showGlobalsPanel ? 'Hide Variables' : 'Edit Variables'}
              </button>
            </div>

            {showGlobalsPanel && (
              <div className="mt-2.5 pt-2.5 border-t border-gray-200 space-y-2">
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {Object.entries(machineVariables).map(([key, val]) => (
                    <div
                      key={key}
                      className="flex items-center space-x-1.5 bg-[#F8F9FA] border border-gray-200 rounded px-2 py-1"
                    >
                      <span className="font-mono text-[10px] text-blue-800 truncate flex-1" title={`{components.${key}}`}>
                        {key}
                      </span>
                      <input
                        type="text"
                        value={val}
                        onChange={(e) =>
                          onUpdateMachineVariables({
                            ...machineVariables,
                            [key]: e.target.value,
                          })
                        }
                        className="w-16 bg-white border border-gray-300 rounded px-1.5 py-0.5 font-mono text-[11px] text-gray-900 focus:outline-none focus:border-amber-500"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const next = { ...machineVariables };
                          delete next[key];
                          onUpdateMachineVariables(next);
                        }}
                        className="text-gray-400 hover:text-red-600 p-0.5"
                        title={`Delete ${key}`}
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>

                <div className="flex items-center space-x-2 pt-1">
                  <input
                    type="text"
                    placeholder="Variable name (e.g. wireFeederIndex)"
                    value={newVarName}
                    onChange={(e) => setNewVarName(e.target.value.replace(/[^a-zA-Z0-9_]/g, ''))}
                    className="flex-1 bg-white border border-gray-300 rounded px-2 py-1 font-mono text-[11px] focus:outline-none focus:border-amber-500"
                  />
                  <input
                    type="text"
                    placeholder="Index / value (e.g. 5)"
                    value={newVarValue}
                    onChange={(e) => setNewVarValue(e.target.value)}
                    className="w-32 bg-white border border-gray-300 rounded px-2 py-1 font-mono text-[11px] focus:outline-none focus:border-amber-500"
                  />
                  <button
                    type="button"
                    disabled={!newVarName.trim()}
                    onClick={() => {
                      const cleanKey = newVarName.trim();
                      if (!cleanKey) return;
                      onUpdateMachineVariables({
                        ...machineVariables,
                        [cleanKey]: newVarValue.trim() || '0',
                      });
                      setNewVarName('');
                      setNewVarValue('');
                    }}
                    className="flex items-center space-x-1 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white px-2.5 py-1 rounded text-[11px] font-medium"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Global Index</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="flex items-center justify-between">
            <div>
              <span className="font-semibold text-gray-900 block">
                Event-Driven G-Code Insertion Rules ({rules.length})
              </span>
              <span className="text-[11px] text-gray-500">
                Assign this rule set as a parent to specific geometries so custom M/G-codes only execute for those parts.
              </span>
            </div>

            <div className="flex items-center space-x-2">
              <button
                onClick={handleResetRules}
                className="flex items-center space-x-1 px-2.5 py-1.5 rounded bg-white border border-gray-300 hover:bg-gray-100 text-gray-700 text-xs transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset Defaults</span>
              </button>

              <button
                onClick={handleAddRule}
                className="flex items-center space-x-1.5 bg-blue-600 hover:bg-blue-700 text-white px-3 py-1.5 rounded font-medium text-xs transition-colors shadow-2xs"
              >
                <Plus className="w-4 h-4" />
                <span>New Code Rule</span>
              </button>
            </div>
          </div>

          <div className="space-y-2">
            {rules.map((rule) => (
              <div
                key={rule.id}
                className={`p-3 rounded-lg border transition-colors flex items-start justify-between gap-3 ${
                  rule.enabled
                    ? 'bg-white border-gray-300 text-gray-800'
                    : 'bg-gray-100 border-gray-200 text-gray-400'
                }`}
              >
                <div className="flex items-start space-x-3 flex-1 min-w-0">
                  <input
                    type="checkbox"
                    checked={rule.enabled}
                    onChange={() =>
                      setRules(rules.map((r) => (r.id === rule.id ? { ...r, enabled: !r.enabled } : r)))
                    }
                    className="mt-1 rounded border-gray-300 text-blue-600 focus:ring-0"
                  />

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center space-x-2 mb-1 flex-wrap gap-y-1">
                      <span className="font-semibold text-gray-900">{rule.name}</span>
                      <span className="px-1.5 py-0.5 rounded text-[10px] bg-blue-50 text-blue-700 border border-blue-200 font-mono">
                        {rule.event}
                      </span>
                      <span className="text-[10px] text-gray-500">priority: {rule.priority}</span>
                      {rule.condition && (
                        <span className="px-1.5 py-0.5 rounded text-[10px] bg-amber-50 text-amber-800 border border-amber-300 font-mono">
                          if ({rule.condition})
                        </span>
                      )}
                    </div>

                    {rule.description && (
                      <p className="text-[11px] text-gray-500 mb-1.5">{rule.description}</p>
                    )}

                    <pre className="bg-[#F3F4F6] border border-gray-200 p-2 rounded text-[11px] font-mono text-gray-900 whitespace-pre-wrap break-all">
                      {rule.template}
                    </pre>
                  </div>
                </div>

                <div className="flex items-center space-x-1.5 flex-shrink-0">
                  <button
                    onClick={() => setEditingRule({ ...rule })}
                    className="px-2.5 py-1 bg-white border border-gray-300 hover:bg-gray-100 rounded text-gray-800 transition-colors"
                  >
                    Edit
                  </button>
                  <button
                    onClick={() => setRules(rules.filter((r) => r.id !== rule.id))}
                    className="p-1 hover:bg-red-50 text-gray-400 hover:text-red-600 rounded transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-end space-x-2 px-4 py-3 border-t border-gray-300 bg-[#EFEFEF]">
          <button
            onClick={onClose}
            className="px-3 py-1.5 rounded bg-white border border-gray-300 hover:bg-gray-100 text-gray-700 transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            className="flex items-center space-x-1.5 bg-blue-600 hover:bg-blue-700 text-white px-4 py-1.5 rounded font-medium transition-colors shadow-2xs"
          >
            <Check className="w-4 h-4" />
            <span>Save "{targetObj?.name}"</span>
          </button>
        </div>
      </div>

      {editingRule && (
        <div className="fixed inset-0 z-60 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white border border-gray-300 rounded-lg shadow-2xl w-full max-w-xl flex flex-col max-h-[85vh] overflow-hidden text-gray-800 text-xs">
            <div className="flex items-center justify-between px-4 py-3 border-b border-gray-300 bg-[#EFEFEF]">
              <span className="font-semibold text-sm text-gray-900">Edit Machine Code Rule</span>
              <button
                onClick={() => setEditingRule(null)}
                className="p-1 hover:bg-gray-200 rounded text-gray-500 hover:text-gray-900"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#F8F9FA]">
              <div>
                <label className="text-gray-700 font-medium block mb-1">Rule Name</label>
                <input
                  type="text"
                  value={editingRule.name}
                  onChange={(e) => setEditingRule({ ...editingRule, name: e.target.value })}
                  className="w-full bg-white border border-gray-300 rounded px-2.5 py-1 text-gray-900 focus:outline-none focus:border-amber-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-gray-700 font-medium block mb-1">Trigger Event</label>
                  <select
                    value={editingRule.event}
                    onChange={(e) =>
                      setEditingRule({ ...editingRule, event: e.target.value as MachineRuleEvent })
                    }
                    className="w-full bg-white border border-gray-300 rounded px-2 py-1 text-gray-900 focus:outline-none focus:border-amber-500"
                  >
                    {AVAILABLE_EVENTS.map((ev) => (
                      <option key={ev.event} value={ev.event}>
                        {ev.label} ({ev.event})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-gray-700 font-medium block mb-1">Priority Order</label>
                  <input
                    type="number"
                    value={editingRule.priority}
                    onChange={(e) =>
                      setEditingRule({ ...editingRule, priority: parseInt(e.target.value, 10) || 10 })
                    }
                    className="w-full bg-white border border-gray-300 rounded px-2.5 py-1 text-gray-900 font-mono focus:outline-none focus:border-amber-500"
                  />
                </div>
              </div>

              <div>
                <label className="text-gray-700 font-medium block mb-1">
                  Optional Condition (JavaScript Logic)
                </label>
                <input
                  type="text"
                  value={editingRule.condition || ''}
                  onChange={(e) => setEditingRule({ ...editingRule, condition: e.target.value })}
                  placeholder="e.g. layer.index === 0 || process.laserPower > 40"
                  className="w-full bg-white border border-gray-300 rounded px-2.5 py-1 text-gray-900 font-mono focus:outline-none focus:border-amber-500"
                />
              </div>

              <div>
                <label className="text-gray-700 font-medium block mb-1">G-Code Template Syntax</label>
                <textarea
                  rows={4}
                  value={editingRule.template}
                  onChange={(e) => setEditingRule({ ...editingRule, template: e.target.value })}
                  className="w-full bg-white border border-gray-300 rounded p-2 text-gray-900 font-mono text-xs focus:outline-none focus:border-amber-500 leading-relaxed"
                />
              </div>

              <div>
                <span className="text-gray-600 font-medium block mb-1">Click to Insert Syntax Tag:</span>
                <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto p-1.5 bg-white rounded border border-gray-300">
                  {[
                    ...SUGGESTED_PLACEHOLDERS,
                    ...Object.keys(machineVariables)
                      .filter(
                        (k) => !SUGGESTED_PLACEHOLDERS.some((sp) => sp.tag === `{components.${k}}`)
                      )
                      .map((k) => ({
                        tag: `{components.${k}}`,
                        desc: `Global Machine Variable (${k} = ${machineVariables[k]})`,
                      })),
                  ].map((item) => (
                    <button
                      key={item.tag}
                      type="button"
                      onClick={() =>
                        setEditingRule({
                          ...editingRule,
                          template: editingRule.template + item.tag,
                        })
                      }
                      className="px-1.5 py-0.5 bg-blue-50 hover:bg-blue-100 text-blue-800 rounded font-mono text-[10px] border border-blue-200 transition-colors"
                      title={item.desc}
                    >
                      {item.tag}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end space-x-2 px-4 py-3 border-t border-gray-300 bg-[#EFEFEF]">
              <button
                onClick={() => setEditingRule(null)}
                className="px-3 py-1.5 rounded bg-white border border-gray-300 hover:bg-gray-100 text-gray-700 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={() => handleSaveRule(editingRule)}
                className="flex items-center space-x-1.5 bg-blue-600 hover:bg-blue-700 text-white px-4 py-1.5 rounded font-medium transition-colors"
              >
                <Check className="w-4 h-4" />
                <span>Save Rule</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
