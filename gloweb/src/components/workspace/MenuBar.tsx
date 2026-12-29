import React, { useState, useRef, useEffect } from 'react';
import type { Project } from '../../core/types';
import {
  FolderOpen,
  Save,
  Download,
  RotateCcw,
  PlusCircle,
  FileSpreadsheet,
  Cpu,
  Layers,
  HelpCircle,
  Eye,
  Grid,
  Box,
  Square,
  Circle,
  Minus,
  Check,
  Crosshair,
  Code2,
  Route,
} from 'lucide-react';
import { exportProjectToJSON } from '../../storage/persistence';

interface MenuBarProps {
  project: Project;
  onNewProject: () => void;
  onOpenProjectFile: () => void;
  onExportGCode: () => void;
  onOpenCsvModal: () => void;
  onOpenMachineModal: () => void;
  onOpenStrategyModal: () => void;
  onOpenGCodeModal: () => void;
  onOpenInfoModal: () => void;
  onSelectOrigin: () => void;
  onAddObject: (type: string, name?: string) => void;
  onRecalculateAll: () => void;
  onResetView: () => void;
  onTopView: () => void;
  onToggleGrid: () => void;
  showGrid: boolean;
  onToggleToolpaths: () => void;
  showToolpaths: boolean;
}

export const MenuBar: React.FC<MenuBarProps> = ({
  project,
  onNewProject,
  onOpenProjectFile,
  onExportGCode,
  onOpenCsvModal,
  onOpenMachineModal,
  onOpenStrategyModal,
  onOpenGCodeModal,
  onOpenInfoModal,
  onSelectOrigin,
  onAddObject,
  onRecalculateAll,
  onResetView,
  onTopView,
  onToggleGrid,
  showGrid,
  onToggleToolpaths,
  showToolpaths,
}) => {
  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const menuBarRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (menuBarRef.current && !menuBarRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    window.addEventListener('mousedown', handleClickOutside);
    return () => window.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleMenuHover = (menuName: string) => {
    if (openMenu !== null) {
      setOpenMenu(menuName);
    }
  };

  return (
    <div
      ref={menuBarRef}
      className="flex items-center justify-between px-2.5 h-8 bg-white border-b border-gray-300 text-[11px] text-gray-800 select-none z-40"
    >
      <div className="flex items-center space-x-1">
        <div className="flex items-center space-x-2 pr-2 mr-1 border-r border-gray-300">
          <img src="./img/title-light-mode.png" alt="G.L.O.W." className="h-5 object-contain" />
          <span className="text-[10px] font-semibold text-amber-700 bg-amber-100 border border-amber-300 px-1.5 py-0.2 rounded">
            WEB
          </span>
        </div>

        {/* File */}
        <div className="relative">
          <button
            onClick={() => setOpenMenu(openMenu === 'file' ? null : 'file')}
            onMouseEnter={() => handleMenuHover('file')}
            className={`px-2.5 py-1 rounded-sm transition-colors font-medium ${
              openMenu === 'file' ? 'bg-blue-50 text-blue-700' : 'hover:bg-gray-100'
            }`}
          >
            File
          </button>
          {openMenu === 'file' && (
            <div className="absolute left-0 top-full mt-0.5 w-56 bg-white border border-gray-300 rounded shadow-xl py-1 z-50 text-[11px] text-gray-800">
              <button
                onClick={() => {
                  onNewProject();
                  setOpenMenu(null);
                }}
                className="w-full text-left px-3 py-1.5 hover:bg-gray-100 flex items-center space-x-2.5"
              >
                <PlusCircle className="w-3.5 h-3.5 text-gray-600" />
                <span>New Project</span>
              </button>
              <button
                onClick={() => {
                  onOpenProjectFile();
                  setOpenMenu(null);
                }}
                className="w-full text-left px-3 py-1.5 hover:bg-gray-100 flex items-center space-x-2.5"
              >
                <FolderOpen className="w-3.5 h-3.5 text-gray-600" />
                <span>Open Project (.glow.json)...</span>
              </button>
              <button
                onClick={() => {
                  exportProjectToJSON(project);
                  setOpenMenu(null);
                }}
                className="w-full text-left px-3 py-1.5 hover:bg-gray-100 flex items-center space-x-2.5"
              >
                <Save className="w-3.5 h-3.5 text-emerald-700" />
                <span>Save / Export Project</span>
              </button>
              <div className="border-t border-gray-200 my-1" />
              <button
                onClick={() => {
                  onExportGCode();
                  setOpenMenu(null);
                }}
                className="w-full text-left px-3 py-1.5 hover:bg-blue-50 flex items-center space-x-2.5"
              >
                <Download className="w-3.5 h-3.5 text-blue-700" />
                <span>Export G-Code File...</span>
              </button>
            </div>
          )}
        </div>

        {/* Edit */}
        <div className="relative">
          <button
            onClick={() => setOpenMenu(openMenu === 'edit' ? null : 'edit')}
            onMouseEnter={() => handleMenuHover('edit')}
            className={`px-2.5 py-1 rounded-sm transition-colors font-medium ${
              openMenu === 'edit' ? 'bg-blue-50 text-blue-700' : 'hover:bg-gray-100'
            }`}
          >
            Edit
          </button>
          {openMenu === 'edit' && (
            <div className="absolute left-0 top-full mt-0.5 w-56 bg-white border border-gray-300 rounded shadow-xl py-1 z-50 text-[11px] text-gray-800">
              <button
                onClick={() => {
                  onSelectOrigin();
                  setOpenMenu(null);
                }}
                className="w-full text-left px-3 py-1.5 hover:bg-gray-100 flex items-center space-x-2.5"
              >
                <Crosshair className="w-3.5 h-3.5 text-gray-600" />
                <span>Global Machine Origin (G54)...</span>
              </button>
              <button
                onClick={() => {
                  onOpenMachineModal();
                  setOpenMenu(null);
                }}
                className="w-full text-left px-3 py-1.5 hover:bg-gray-100 flex items-center space-x-2.5"
              >
                <Cpu className="w-3.5 h-3.5 text-slate-700" />
                <span>Machine & Custom Rule Editor...</span>
              </button>
              <button
                onClick={() => {
                  onRecalculateAll();
                  setOpenMenu(null);
                }}
                className="w-full text-left px-3 py-1.5 hover:bg-gray-100 flex items-center space-x-2.5"
              >
                <RotateCcw className="w-3.5 h-3.5 text-gray-600" />
                <span>Recalculate All Toolpaths</span>
              </button>
            </div>
          )}
        </div>

        {/* View */}
        <div className="relative">
          <button
            onClick={() => setOpenMenu(openMenu === 'view' ? null : 'view')}
            onMouseEnter={() => handleMenuHover('view')}
            className={`px-2.5 py-1 rounded-sm transition-colors font-medium ${
              openMenu === 'view' ? 'bg-blue-50 text-blue-700' : 'hover:bg-gray-100'
            }`}
          >
            View
          </button>
          {openMenu === 'view' && (
            <div className="absolute left-0 top-full mt-0.5 w-52 bg-white border border-gray-300 rounded shadow-xl py-1 z-50 text-[11px] text-gray-800">
              <button
                onClick={() => {
                  onResetView();
                  setOpenMenu(null);
                }}
                className="w-full text-left px-3 py-1.5 hover:bg-gray-100 flex items-center space-x-2.5"
              >
                <RotateCcw className="w-3.5 h-3.5 text-gray-600" />
                <span>Isometric Orientation</span>
              </button>
              <button
                onClick={() => {
                  onTopView();
                  setOpenMenu(null);
                }}
                className="w-full text-left px-3 py-1.5 hover:bg-gray-100 flex items-center space-x-2.5"
              >
                <Square className="w-3.5 h-3.5 text-gray-600" />
                <span>Top Plan (XY) View</span>
              </button>
              <div className="border-t border-gray-200 my-1" />
              <button
                onClick={() => {
                  onToggleGrid();
                  setOpenMenu(null);
                }}
                className="w-full text-left px-3 py-1.5 hover:bg-blue-50 flex items-center justify-between"
              >
                <span className="flex items-center space-x-2.5">
                  <Grid className="w-3.5 h-3.5 text-gray-600" />
                  <span>Build Plate Grid</span>
                </span>
                {showGrid && <Check className="w-3.5 h-3.5 text-blue-600" />}
              </button>
              <button
                onClick={() => {
                  onToggleToolpaths();
                  setOpenMenu(null);
                }}
                className="w-full text-left px-3 py-1.5 hover:bg-blue-50 flex items-center justify-between"
              >
                <span className="flex items-center space-x-2.5">
                  <Eye className="w-3.5 h-3.5 text-blue-600" />
                  <span>Toolpath Overlays</span>
                </span>
                {showToolpaths && <Check className="w-3.5 h-3.5 text-blue-600" />}
              </button>
            </div>
          )}
        </div>

        {/* Insert */}
        <div className="relative">
          <button
            onClick={() => setOpenMenu(openMenu === 'insert' ? null : 'insert')}
            onMouseEnter={() => handleMenuHover('insert')}
            className={`px-2.5 py-1 rounded-sm transition-colors font-medium ${
              openMenu === 'insert' ? 'bg-blue-50 text-blue-700' : 'hover:bg-gray-100'
            }`}
          >
            Insert
          </button>
          {openMenu === 'insert' && (
            <div className="absolute left-0 top-full mt-0.5 w-56 bg-white border border-gray-300 rounded shadow-xl py-1 z-50 text-[11px] text-gray-800">
              <div className="px-3 py-1 text-[10px] uppercase font-bold text-gray-500 bg-gray-50">
                Geometries
              </div>
              <button
                onClick={() => {
                  onAddObject('geometry.track', 'Single Track');
                  setOpenMenu(null);
                }}
                className="w-full text-left px-3 py-1.5 hover:bg-blue-50 flex items-center space-x-2.5"
              >
                <Minus className="w-3.5 h-3.5 text-blue-700" />
                <span>Single Track</span>
              </button>
              <button
                onClick={() => {
                  onAddObject('geometry.wall', 'Thin Wall');
                  setOpenMenu(null);
                }}
                className="w-full text-left px-3 py-1.5 hover:bg-blue-50 flex items-center space-x-2.5"
              >
                <Layers className="w-3.5 h-3.5 text-blue-700" />
                <span>Thin Wall</span>
              </button>
              <button
                onClick={() => {
                  onAddObject('geometry.cube', 'Cube');
                  setOpenMenu(null);
                }}
                className="w-full text-left px-3 py-1.5 hover:bg-blue-50 flex items-center space-x-2.5"
              >
                <Box className="w-3.5 h-3.5 text-blue-700" />
                <span>Cube / Prism</span>
              </button>

              <div className="border-t border-gray-200 my-1" />
              <div className="px-3 py-1 text-[10px] uppercase font-bold text-gray-500 bg-gray-50">
                Substrates
              </div>
              <button
                onClick={() => {
                  onAddObject('substrate.rectangle', 'Substrate');
                  setOpenMenu(null);
                }}
                className="w-full text-left px-3 py-1.5 hover:bg-blue-50 flex items-center space-x-2.5"
              >
                <Square className="w-3.5 h-3.5 text-gray-600" />
                <span>Rectangle Plate</span>
              </button>
              <button
                onClick={() => {
                  onAddObject('substrate.circle', 'Substrate');
                  setOpenMenu(null);
                }}
                className="w-full text-left px-3 py-1.5 hover:bg-blue-50 flex items-center space-x-2.5"
              >
                <Circle className="w-3.5 h-3.5 text-gray-600" />
                <span>Circular Disc</span>
              </button>

              <div className="border-t border-gray-200 my-1" />
              <div className="px-3 py-1 text-[10px] uppercase font-bold text-gray-500 bg-gray-50">
                Process & Machine Objects
              </div>
              <button
                onClick={() => {
                  onAddObject('parameters.csv', 'Parameter Set');
                  setOpenMenu(null);
                }}
                className="w-full text-left px-3 py-1.5 hover:bg-emerald-50 flex items-center space-x-2.5"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                <span>Parameter Set</span>
              </button>
              <button
                onClick={() => {
                  onAddObject('machine.profile', 'Machine Setting');
                  setOpenMenu(null);
                }}
                className="w-full text-left px-3 py-1.5 hover:bg-blue-50 flex items-center space-x-2.5"
              >
                <Cpu className="w-3.5 h-3.5 text-blue-600" />
                <span>Machine Setting</span>
              </button>
              <button
                onClick={() => {
                  onAddObject('machine.code-rules', 'Custom Code Rules');
                  setOpenMenu(null);
                }}
                className="w-full text-left px-3 py-1.5 hover:bg-gray-100 flex items-center space-x-2.5"
              >
                <Code2 className="w-3.5 h-3.5 text-slate-700" />
                <span>Custom Code Rules</span>
              </button>
              <button
                onClick={() => {
                  onAddObject('manufacturing.strategy', 'Custom Strategy');
                  setOpenMenu(null);
                }}
                className="w-full text-left px-3 py-1.5 hover:bg-gray-100 flex items-center space-x-2.5"
              >
                <Route className="w-3.5 h-3.5 text-slate-700" />
                <span>Manufacturing Strategy</span>
              </button>
            </div>
          )}
        </div>

        {/* Tools */}
        <div className="relative">
          <button
            onClick={() => setOpenMenu(openMenu === 'tools' ? null : 'tools')}
            onMouseEnter={() => handleMenuHover('tools')}
            className={`px-2.5 py-1 rounded-sm transition-colors font-medium ${
              openMenu === 'tools' ? 'bg-blue-50 text-blue-700' : 'hover:bg-gray-100'
            }`}
          >
            Tools
          </button>
          {openMenu === 'tools' && (
            <div className="absolute left-0 top-full mt-0.5 w-52 bg-white border border-gray-300 rounded shadow-xl py-1 z-50 text-[11px] text-gray-800">
              <button
                onClick={() => {
                  onOpenGCodeModal();
                  setOpenMenu(null);
                }}
                className="w-full text-left px-3 py-1.5 hover:bg-blue-50 flex items-center space-x-2.5"
              >
                <Download className="w-3.5 h-3.5 text-blue-600" />
                <span>Generate G-Code</span>
              </button>
              <button
                onClick={() => {
                  onOpenMachineModal();
                  setOpenMenu(null);
                }}
                className="w-full text-left px-3 py-1.5 hover:bg-gray-100 flex items-center space-x-2.5"
              >
                <Cpu className="w-3.5 h-3.5 text-slate-700" />
                <span>Machine &amp; Code Rule Builder</span>
              </button>
              <button
                onClick={() => {
                  onOpenStrategyModal();
                  setOpenMenu(null);
                }}
                className="w-full text-left px-3 py-1.5 hover:bg-gray-100 flex items-center space-x-2.5"
              >
                <Route className="w-3.5 h-3.5 text-slate-700" />
                <span>Manufacturing Strategy Builder</span>
              </button>
              <button
                onClick={() => {
                  onOpenCsvModal();
                  setOpenMenu(null);
                }}
                className="w-full text-left px-3 py-1.5 hover:bg-blue-50 flex items-center space-x-2.5"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                <span>Import CSV Parameter Table</span>
              </button>
            </div>
          )}
        </div>

        {/* Help */}
        <div className="relative">
          <button
            onClick={() => setOpenMenu(openMenu === 'help' ? null : 'help')}
            onMouseEnter={() => handleMenuHover('help')}
            className={`px-2.5 py-1 rounded-sm transition-colors font-medium ${
              openMenu === 'help' ? 'bg-blue-50 text-blue-700' : 'hover:bg-gray-100'
            }`}
          >
            Help
          </button>
          {openMenu === 'help' && (
            <div className="absolute left-0 top-full mt-0.5 w-52 bg-white border border-gray-300 rounded shadow-xl py-1 z-50 text-[11px] text-gray-800">
              <button
                onClick={() => {
                  onOpenInfoModal();
                  setOpenMenu(null);
                }}
                className="w-full text-left px-3 py-1.5 hover:bg-blue-50 flex items-center space-x-2.5"
              >
                <HelpCircle className="w-3.5 h-3.5 text-blue-600" />
                <span>User Guide & Documentation (F1)</span>
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="flex items-center space-x-2 text-[11px] text-gray-500 pr-1">
        <span className="text-gray-900 font-semibold">{project.name}</span>
        <span>•</span>
        <span className="text-[10px] text-gray-600 font-mono font-semibold">DED CAM</span>
      </div>
    </div>
  );
};
