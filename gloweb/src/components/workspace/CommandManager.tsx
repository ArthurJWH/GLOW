import React, { useState } from 'react';
import {
  Square,
  Circle,
  Minus,
  Layers,
  Box,
  Move,
  Trash2,
  FileSpreadsheet,
  Cpu,
  RotateCcw,
  Play,
  Grid,
  Eye,
  Crosshair,
  Code2,
  Ruler,
  Scale,
  Clock,
  SquareDashedMousePointer,
  SlidersHorizontal,
  Route,
} from 'lucide-react';
import type { EvaluateToolType } from '../evaluate/EvaluatePanel';

export type RibbonTab = 'features' | 'parameters' | 'manufacturing' | 'evaluate' | 'view';

interface CommandManagerProps {
  activeTab?: RibbonTab;
  onTabChange?: (tab: RibbonTab) => void;
  onAddObject: (type: string, name?: string) => void;
  onDeleteSelected: () => void;
  hasSelectedObject: boolean;
  onSelectOrigin: () => void;
  onSelectGlobalIndices: () => void;
  onOpenCsvModal: () => void;
  onOpenMachineModal: () => void;
  onOpenStrategyModal: () => void;
  onOpenGCodeModal: () => void;
  onRecalculateAll: () => void;
  onResetView: () => void;
  onTopView: () => void;
  onToggleGrid: () => void;
  showGrid: boolean;
  onToggleToolpaths: () => void;
  showToolpaths: boolean;
  isMoveMode: boolean;
  onToggleMoveMode: () => void;
  isBoxSelectMode: boolean;
  onToggleBoxSelectMode: () => void;
  activeEvaluateTool: EvaluateToolType | null;
  onSelectEvaluateTool: (tool: EvaluateToolType | null) => void;
}

export const CommandManager: React.FC<CommandManagerProps> = ({
  activeTab: controlledTab,
  onTabChange,
  onAddObject,
  onDeleteSelected,
  hasSelectedObject,
  onSelectOrigin,
  onSelectGlobalIndices,
  onOpenCsvModal,
  onOpenMachineModal,
  onOpenStrategyModal,
  onOpenGCodeModal,
  onRecalculateAll,
  onResetView,
  onTopView,
  onToggleGrid,
  showGrid,
  onToggleToolpaths,
  showToolpaths,
  isMoveMode,
  onToggleMoveMode,
  isBoxSelectMode,
  onToggleBoxSelectMode,
  activeEvaluateTool,
  onSelectEvaluateTool,
}) => {
  const [internalTab, setInternalTab] = useState<RibbonTab>('features');
  const activeTab = controlledTab ?? internalTab;
  const setActiveTab = (tab: RibbonTab) => {
    setInternalTab(tab);
    onTabChange?.(tab);
  };

  return (
    <div className="flex flex-col bg-[#F3F4F6] border-b border-gray-300 select-none z-30">
      <div className="flex items-center px-2 py-1.5 h-16 space-x-1 overflow-x-auto bg-white">
        {activeTab === 'features' && (
          <>
            <div className="flex items-center space-x-1 pr-2 border-r border-gray-200">
              <button
                onClick={onSelectOrigin}
                className="flex flex-col items-center justify-center px-2.5 py-1 rounded hover:bg-gray-100 text-gray-800 transition-colors group"
                title="Configure Global Machine Origin (G54)"
              >
                <Crosshair className="w-5 h-5 text-gray-700 group-hover:scale-105 transition-transform" />
                <span className="text-[10px] text-gray-700 mt-1 font-medium whitespace-nowrap">
                  Global Origin
                </span>
              </button>

              <button
                onClick={() => onAddObject('substrate.rectangle', 'Substrate')}
                className="flex flex-col items-center justify-center px-2.5 py-1 rounded hover:bg-gray-100 text-gray-800 transition-colors group"
                title="Add a new rectangular print bed"
              >
                <Square className="w-5 h-5 text-slate-600 group-hover:scale-105 transition-transform" />
                <span className="text-[10px] text-gray-700 mt-1 font-medium whitespace-nowrap">
                  + Rect Bed
                </span>
              </button>

              <button
                onClick={() => onAddObject('substrate.circle', 'Substrate')}
                className="flex flex-col items-center justify-center px-2.5 py-1 rounded hover:bg-gray-100 text-gray-800 transition-colors group"
                title="Add a new circular print bed"
              >
                <Circle className="w-5 h-5 text-slate-600 group-hover:scale-105 transition-transform" />
                <span className="text-[10px] text-gray-700 mt-1 font-medium whitespace-nowrap">
                  + Circle Bed
                </span>
              </button>
            </div>

            <div className="flex items-center space-x-1 px-2 border-r border-gray-200">
              <button
                onClick={() => onAddObject('geometry.track', 'Single Track')}
                className="flex flex-col items-center justify-center px-2.5 py-1 rounded hover:bg-gray-100 text-gray-800 transition-colors group"
              >
                <Minus className="w-5 h-5 text-blue-700 group-hover:scale-105 transition-transform" />
                <span className="text-[10px] text-gray-700 mt-1 font-medium whitespace-nowrap">
                  Single Track
                </span>
              </button>

              <button
                onClick={() => onAddObject('geometry.wall', 'Thin Wall')}
                className="flex flex-col items-center justify-center px-2.5 py-1 rounded hover:bg-gray-100 text-gray-800 transition-colors group"
              >
                <Layers className="w-5 h-5 text-blue-700 group-hover:scale-105 transition-transform" />
                <span className="text-[10px] text-gray-700 mt-1 font-medium whitespace-nowrap">
                  Thin Wall
                </span>
              </button>

              <button
                onClick={() => onAddObject('geometry.cube', 'Cube')}
                className="flex flex-col items-center justify-center px-2.5 py-1 rounded hover:bg-gray-100 text-gray-800 transition-colors group"
              >
                <Box className="w-5 h-5 text-blue-700 group-hover:scale-105 transition-transform" />
                <span className="text-[10px] text-gray-700 mt-1 font-medium whitespace-nowrap">
                  Cube / Prism
                </span>
              </button>
            </div>

            <div className="flex items-center space-x-1 pl-2">
              <button
                onClick={onToggleBoxSelectMode}
                className={`flex flex-col items-center justify-center px-2.5 py-1 rounded transition-colors ${
                  isBoxSelectMode
                    ? 'bg-blue-100 text-blue-900 border border-blue-400'
                    : 'hover:bg-gray-100 text-gray-700'
                }`}
                title="Rectangle Group Select (or hold Shift + Drag in 3D)"
              >
                <SquareDashedMousePointer
                  className={`w-5 h-5 ${isBoxSelectMode ? 'text-blue-700' : 'text-gray-700'}`}
                />
                <span className="text-[10px] mt-1 font-medium whitespace-nowrap">
                  Box Select
                </span>
              </button>

              <button
                onClick={onToggleMoveMode}
                className={`flex flex-col items-center justify-center px-2.5 py-1 rounded transition-colors ${
                  isMoveMode
                    ? 'bg-amber-100 text-amber-900 border border-amber-400'
                    : 'hover:bg-gray-100 text-gray-700'
                }`}
              >
                <Move className={`w-5 h-5 ${isMoveMode ? 'text-amber-700' : 'text-gray-700'}`} />
                <span className="text-[10px] mt-1 font-medium whitespace-nowrap">
                  {isMoveMode ? 'Moving...' : 'Move Object'}
                </span>
              </button>

              <button
                onClick={onDeleteSelected}
                disabled={!hasSelectedObject}
                className="flex flex-col items-center justify-center px-2.5 py-1 rounded hover:bg-red-50 disabled:opacity-35 text-gray-700 transition-colors"
              >
                <Trash2 className="w-5 h-5 text-red-600" />
                <span className="text-[10px] mt-1 font-medium whitespace-nowrap">Delete</span>
              </button>
            </div>
          </>
        )}

        {activeTab === 'parameters' && (
          <div className="flex items-center space-x-1.5">
            <button
              onClick={() => onAddObject('parameters.csv', 'Parameter Set')}
              className="flex flex-col items-center justify-center px-3 py-1 rounded hover:bg-gray-100 text-gray-800 transition-colors group"
            >
              <FileSpreadsheet className="w-5 h-5 text-emerald-700 group-hover:scale-105 transition-transform" />
              <span className="text-[10px] text-gray-700 mt-1 font-medium whitespace-nowrap">
                + Parameter Set
              </span>
            </button>

            <button
              onClick={onOpenCsvModal}
              className="flex flex-col items-center justify-center px-3 py-1 rounded hover:bg-gray-100 text-gray-800 transition-colors group"
            >
              <FileSpreadsheet className="w-5 h-5 text-gray-700 group-hover:scale-105 transition-transform" />
              <span className="text-[10px] text-gray-700 mt-1 font-medium whitespace-nowrap">
                Import / Map CSV
              </span>
            </button>
          </div>
        )}

        {activeTab === 'manufacturing' && (
          <div className="flex items-center space-x-1.5">
            <button
              onClick={() => onAddObject('machine.profile', 'Machine Setting')}
              className="flex flex-col items-center justify-center px-3 py-1 rounded hover:bg-gray-100 text-gray-800 transition-colors group"
            >
              <Cpu className="w-5 h-5 text-slate-700 group-hover:scale-105 transition-transform" />
              <span className="text-[10px] text-gray-700 mt-1 font-medium whitespace-nowrap">
                + Machine Setting
              </span>
            </button>

            <button
              onClick={() => onAddObject('machine.code-rules', 'Custom Code Rules')}
              className="flex flex-col items-center justify-center px-3 py-1 rounded hover:bg-gray-100 text-gray-800 transition-colors group"
            >
              <Code2 className="w-5 h-5 text-slate-700 group-hover:scale-105 transition-transform" />
              <span className="text-[10px] text-gray-700 mt-1 font-medium whitespace-nowrap">
                + Code Rule Set
              </span>
            </button>

            <button
              onClick={onSelectGlobalIndices}
              className="flex flex-col items-center justify-center px-3 py-1 rounded hover:bg-gray-100 text-gray-800 transition-colors group"
              title="Define & manage machine-wide hardware indices & global variables"
            >
              <SlidersHorizontal className="w-5 h-5 text-slate-700 group-hover:scale-105 transition-transform" />
              <span className="text-[10px] text-gray-700 mt-1 font-medium whitespace-nowrap">
                Global Indices
              </span>
            </button>

            <button
              onClick={onOpenMachineModal}
              className="flex flex-col items-center justify-center px-3 py-1 rounded hover:bg-gray-100 text-gray-800 transition-colors group"
            >
              <Code2 className="w-5 h-5 text-gray-700 group-hover:scale-105 transition-transform" />
              <span className="text-[10px] text-gray-700 mt-1 font-medium whitespace-nowrap">
                Rule Builder
              </span>
            </button>

            <div className="h-9 w-[1px] bg-gray-200 mx-0.5" />

            <button
              onClick={() => onAddObject('manufacturing.strategy', 'Custom Strategy')}
              className="flex flex-col items-center justify-center px-3 py-1 rounded hover:bg-gray-100 text-gray-800 transition-colors group"
              title="Add a parametric or scripted toolpath manufacturing strategy"
            >
              <Route className="w-5 h-5 text-slate-700 group-hover:scale-105 transition-transform" />
              <span className="text-[10px] text-gray-700 mt-1 font-medium whitespace-nowrap">
                + Strategy
              </span>
            </button>

            <button
              onClick={onOpenStrategyModal}
              className="flex flex-col items-center justify-center px-3 py-1 rounded hover:bg-gray-100 text-gray-800 transition-colors group"
              title="Edit custom strategy patterns, scripts, and strategy variables"
            >
              <Route className="w-5 h-5 text-gray-700 group-hover:scale-105 transition-transform" />
              <span className="text-[10px] text-gray-700 mt-1 font-medium whitespace-nowrap">
                Strategy Builder
              </span>
            </button>

            <div className="h-9 w-[1px] bg-gray-200 mx-0.5" />

            <button
              onClick={onRecalculateAll}
              className="flex flex-col items-center justify-center px-3 py-1 rounded hover:bg-gray-100 text-gray-800 transition-colors group"
            >
              <RotateCcw className="w-5 h-5 text-gray-700 group-hover:scale-105 transition-transform" />
              <span className="text-[10px] text-gray-700 mt-1 font-medium whitespace-nowrap">
                Rebuild All
              </span>
            </button>

            <button
              onClick={onOpenGCodeModal}
              className="flex flex-col items-center justify-center px-3 py-1 rounded bg-blue-600 hover:bg-blue-700 text-white transition-colors group shadow-2xs"
            >
              <Play className="w-5 h-5 fill-current text-white group-hover:scale-105 transition-transform" />
              <span className="text-[10px] text-white mt-1 font-semibold whitespace-nowrap">
                Generate G-Code
              </span>
            </button>
          </div>
        )}

        {activeTab === 'evaluate' && (
          <div className="flex items-center space-x-1.5">
            <button
              onClick={() =>
                onSelectEvaluateTool(activeEvaluateTool === 'measure' ? null : 'measure')
              }
              className={`flex flex-col items-center justify-center px-3 py-1 rounded transition-colors ${
                activeEvaluateTool === 'measure'
                  ? 'bg-blue-100 text-blue-900 border border-blue-400'
                  : 'hover:bg-gray-100 text-gray-800'
              }`}
              title="Measure distance & angles between points, lines, and surfaces"
            >
              <Ruler className={`w-5 h-5 ${activeEvaluateTool === 'measure' ? 'text-blue-700' : 'text-gray-700'}`} />
              <span className="text-[10px] mt-1 font-medium whitespace-nowrap">Measure</span>
            </button>

            <button
              onClick={() =>
                onSelectEvaluateTool(activeEvaluateTool === 'mass' ? null : 'mass')
              }
              className={`flex flex-col items-center justify-center px-3 py-1 rounded transition-colors ${
                activeEvaluateTool === 'mass'
                  ? 'bg-blue-100 text-blue-900 border border-blue-400'
                  : 'hover:bg-gray-100 text-gray-800'
              }`}
              title="Calculate volume, mass, and center of mass for selected group"
            >
              <Scale className={`w-5 h-5 ${activeEvaluateTool === 'mass' ? 'text-blue-700' : 'text-gray-700'}`} />
              <span className="text-[10px] mt-1 font-medium whitespace-nowrap">
                Mass Properties
              </span>
            </button>

            <button
              onClick={() =>
                onSelectEvaluateTool(
                  activeEvaluateTool === 'print-stats' ? null : 'print-stats'
                )
              }
              className={`flex flex-col items-center justify-center px-3 py-1 rounded transition-colors ${
                activeEvaluateTool === 'print-stats'
                  ? 'bg-blue-100 text-blue-900 border border-blue-400'
                  : 'hover:bg-gray-100 text-gray-800'
              }`}
              title="Analyze build time, strike vs travel breakdown, and layer metrics"
            >
              <Clock className={`w-5 h-5 ${activeEvaluateTool === 'print-stats' ? 'text-blue-700' : 'text-gray-700'}`} />
              <span className="text-[10px] mt-1 font-medium whitespace-nowrap">
                Print Time
              </span>
            </button>

            <div className="h-9 w-[1px] bg-gray-200 mx-1" />

            <button
              onClick={onToggleBoxSelectMode}
              className={`flex flex-col items-center justify-center px-3 py-1 rounded transition-colors ${
                isBoxSelectMode
                  ? 'bg-blue-100 text-blue-900 border border-blue-400'
                  : 'hover:bg-gray-100 text-gray-800'
              }`}
              title="Draw selection rectangle to evaluate a group of parts"
            >
              <SquareDashedMousePointer
                className={`w-5 h-5 ${isBoxSelectMode ? 'text-blue-700' : 'text-gray-700'}`}
              />
              <span className="text-[10px] mt-1 font-medium whitespace-nowrap">
                Box Group Select
              </span>
            </button>
          </div>
        )}

        {activeTab === 'view' && (
          <div className="flex items-center space-x-1.5">
            <button
              onClick={onResetView}
              className="flex flex-col items-center justify-center px-2.5 py-1 rounded hover:bg-gray-100 text-gray-800 transition-colors"
            >
              <RotateCcw className="w-5 h-5 text-gray-700" />
              <span className="text-[10px] text-gray-700 mt-1 font-medium">Isometric</span>
            </button>

            <button
              onClick={onTopView}
              className="flex flex-col items-center justify-center px-2.5 py-1 rounded hover:bg-gray-100 text-gray-800 transition-colors"
            >
              <Square className="w-5 h-5 text-gray-700" />
              <span className="text-[10px] text-gray-700 mt-1 font-medium">Top View</span>
            </button>

            <button
              onClick={onToggleGrid}
              className={`flex flex-col items-center justify-center px-2.5 py-1 rounded transition-colors ${
                showGrid ? 'bg-blue-50 text-blue-700 border border-blue-300' : 'hover:bg-gray-100 text-gray-600'
              }`}
            >
              <Grid className="w-5 h-5" />
              <span className="text-[10px] mt-1 font-medium">Grid</span>
            </button>

            <button
              onClick={onToggleToolpaths}
              className={`flex flex-col items-center justify-center px-2.5 py-1 rounded transition-colors ${
                showToolpaths ? 'bg-blue-50 text-blue-700 border border-blue-300' : 'hover:bg-gray-100 text-gray-600'
              }`}
            >
              <Eye className="w-5 h-5" />
              <span className="text-[10px] mt-1 font-medium">Toolpaths</span>
            </button>
          </div>
        )}
      </div>

      {/* Ribbon Tabs */}
      <div className="flex items-center px-3 space-x-1 border-t border-gray-200 bg-[#EFEFEF] text-[10px]">
        <button
          onClick={() => setActiveTab('features')}
          className={`px-3 py-1 font-semibold uppercase tracking-wider rounded-t transition-colors ${
            activeTab === 'features'
              ? 'bg-white text-blue-700 border-t-2 border-blue-600 border-x border-gray-300'
              : 'text-gray-600 hover:text-gray-900'
          }`}
        >
          Features & Beds
        </button>

        <button
          onClick={() => setActiveTab('parameters')}
          className={`px-3 py-1 font-semibold uppercase tracking-wider rounded-t transition-colors ${
            activeTab === 'parameters'
              ? 'bg-white text-blue-700 border-t-2 border-blue-600 border-x border-gray-300'
              : 'text-gray-600 hover:text-gray-900'
          }`}
        >
          Parameters (CSV)
        </button>

        <button
          onClick={() => setActiveTab('manufacturing')}
          className={`px-3 py-1 font-semibold uppercase tracking-wider rounded-t transition-colors ${
            activeTab === 'manufacturing'
              ? 'bg-white text-blue-700 border-t-2 border-blue-600 border-x border-gray-300'
              : 'text-gray-600 hover:text-gray-900'
          }`}
        >
          Machine & CAM
        </button>

        <button
          onClick={() => setActiveTab('evaluate')}
          className={`px-3 py-1 font-semibold uppercase tracking-wider rounded-t transition-colors ${
            activeTab === 'evaluate'
              ? 'bg-white text-blue-700 border-t-2 border-blue-600 border-x border-gray-300'
              : 'text-gray-600 hover:text-gray-900'
          }`}
        >
          Evaluate
        </button>

        <button
          onClick={() => setActiveTab('view')}
          className={`px-3 py-1 font-semibold uppercase tracking-wider rounded-t transition-colors ${
            activeTab === 'view'
              ? 'bg-white text-blue-700 border-t-2 border-blue-600 border-x border-gray-300'
              : 'text-gray-600 hover:text-gray-900'
          }`}
        >
          View & Display
        </button>
      </div>
    </div>
  );
};
