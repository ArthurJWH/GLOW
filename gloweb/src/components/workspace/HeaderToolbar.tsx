import React, { useRef } from 'react';
import type { Project } from '../../core/types';
import {
  FileSpreadsheet,
  Cpu,
  FolderOpen,
  Save,
  PlusCircle,
  HelpCircle,
  Play,
  RotateCcw,
} from 'lucide-react';
import { exportProjectToJSON } from '../../storage/persistence';

interface HeaderToolbarProps {
  project: Project;
  onNewProject: () => void;
  onImportProject: (project: Project) => void;
  onOpenCsvModal: () => void;
  onOpenMachineModal: () => void;
  onOpenGCodeModal: () => void;
  onOpenInfoModal: () => void;
  onRecalculateAll: () => void;
  onRenameProject: (newName: string) => void;
}

export const HeaderToolbar: React.FC<HeaderToolbarProps> = ({
  project,
  onNewProject,
  onImportProject,
  onOpenCsvModal,
  onOpenMachineModal,
  onOpenGCodeModal,
  onOpenInfoModal,
  onRecalculateAll,
  onRenameProject,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      const reader = new FileReader();
      reader.onload = (event) => {
        try {
          const parsed = JSON.parse(event.target?.result as string);
          if (parsed.schemaVersion && parsed.objects) {
            onImportProject(parsed);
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

  return (
    <header className="flex items-center justify-between px-3 py-2 bg-[#16171d] border-b border-[#2e303a] text-xs text-gray-200 select-none z-10">
      {/* Brand & Project Name */}
      <div className="flex items-center space-x-3">
        <div className="flex items-center space-x-2">
          <div className="w-6 h-6 rounded bg-gradient-to-tr from-blue-600 to-cyan-400 flex items-center justify-center font-black text-white text-[11px] shadow">
            G
          </div>
          <span className="font-bold text-sm tracking-wide text-white">G.L.O.W. Web</span>
          <span className="text-[10px] bg-blue-900/50 text-blue-300 border border-blue-700/50 px-1 rounded font-mono">
            v2.0
          </span>
        </div>

        <div className="w-[1px] h-4 bg-[#2e303a]" />

        {/* Project Name Editable */}
        <input
          type="text"
          value={project.name}
          onChange={(e) => onRenameProject(e.target.value)}
          className="bg-transparent hover:bg-[#252735] focus:bg-[#1a1b24] border border-transparent focus:border-[#3b3e4f] rounded px-2 py-0.5 text-white font-medium focus:outline-none transition-colors"
          title="Click to rename project"
        />
      </div>

      {/* Primary Actions & Workflows */}
      <div className="flex items-center space-x-1.5">
        {/* Recalculate All */}
        <button
          onClick={onRecalculateAll}
          className="flex items-center space-x-1.5 bg-[#252735] hover:bg-[#2e303d] border border-[#3b3e4f] text-gray-200 px-2.5 py-1 rounded text-xs font-medium transition-colors"
          title="Recalculate all toolpaths"
        >
          <RotateCcw className="w-3.5 h-3.5 text-blue-400" />
          <span>Recalculate</span>
        </button>

        {/* Parameters CSV */}
        <button
          onClick={onOpenCsvModal}
          className="flex items-center space-x-1.5 bg-[#252735] hover:bg-[#2e303d] border border-[#3b3e4f] text-gray-200 px-2.5 py-1 rounded text-xs font-medium transition-colors"
          title="Manage Process Parameters & CSV Mapping"
        >
          <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
          <span>Parameters</span>
          {project.csvData && (
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
          )}
        </button>

        {/* Machine Settings */}
        <button
          onClick={onOpenMachineModal}
          className="flex items-center space-x-1.5 bg-[#252735] hover:bg-[#2e303d] border border-[#3b3e4f] text-gray-200 px-2.5 py-1 rounded text-xs font-medium transition-colors"
          title="Configure CNC Machine Profile and Custom Code Rules"
        >
          <Cpu className="w-3.5 h-3.5 text-cyan-400" />
          <span>Machine & Rules</span>
        </button>

        {/* Generate G-Code (Primary Call to Action) */}
        <button
          onClick={onOpenGCodeModal}
          className="flex items-center space-x-1.5 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white font-semibold px-3 py-1 rounded text-xs transition-all shadow-sm"
          title="Generate and inspect G-Code"
        >
          <Play className="w-3.5 h-3.5 fill-current" />
          <span>Generate G-Code</span>
        </button>

        <div className="w-[1px] h-4 bg-[#2e303a] mx-1" />

        {/* File Actions */}
        <button
          onClick={onNewProject}
          className="p-1.5 hover:bg-[#252735] text-gray-400 hover:text-white rounded"
          title="New Project"
        >
          <PlusCircle className="w-4 h-4" />
        </button>

        <button
          onClick={() => fileInputRef.current?.click()}
          className="p-1.5 hover:bg-[#252735] text-gray-400 hover:text-white rounded"
          title="Open Project JSON"
        >
          <FolderOpen className="w-4 h-4" />
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept=".json"
          onChange={handleFileChange}
          className="hidden"
        />

        <button
          onClick={() => exportProjectToJSON(project)}
          className="p-1.5 hover:bg-[#252735] text-gray-400 hover:text-white rounded"
          title="Save / Export Project JSON"
        >
          <Save className="w-4 h-4" />
        </button>

        <button
          onClick={onOpenInfoModal}
          className="p-1.5 hover:bg-[#252735] text-gray-400 hover:text-white rounded"
          title="Information & User Guide"
        >
          <HelpCircle className="w-4 h-4 text-blue-400" />
        </button>
      </div>
    </header>
  );
};
