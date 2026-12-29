import React, { useState } from 'react';
import {
  FileCode,
  Download,
  Copy,
  Check,
  X,
  Search,
  AlertTriangle,
  Clock,
} from 'lucide-react';
import { exportGCodeToFile } from '../../storage/persistence';

interface GCodeViewerModalProps {
  isOpen: boolean;
  onClose: () => void;
  gcode: string;
  projectName: string;
  warnings: string[];
  errors: string[];
  estimatedTimeSeconds: number;
}

export const GCodeViewerModal: React.FC<GCodeViewerModalProps> = ({
  isOpen,
  onClose,
  gcode,
  projectName,
  warnings,
  errors,
  estimatedTimeSeconds,
}) => {
  const [copied, setCopied] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');

  if (!isOpen) return null;

  const lines = gcode.split('\n');
  const filteredLines = searchTerm
    ? lines.map((l, i) => ({ line: l, num: i + 1 })).filter(({ line }) =>
        line.toLowerCase().includes(searchTerm.toLowerCase())
      )
    : lines.map((l, i) => ({ line: l, num: i + 1 }));

  const handleCopy = () => {
    navigator.clipboard.writeText(gcode);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownload = () => {
    const filename = `${projectName.toLowerCase().replace(/\s+/g, '_')}.gcode`;
    exportGCodeToFile(gcode, filename);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4">
      <div className="bg-white border border-gray-300 rounded-lg shadow-2xl w-full max-w-4xl flex flex-col h-[85vh] overflow-hidden text-gray-800 text-xs">
        <div className="flex items-center justify-between px-4 py-3 border-b border-gray-300 bg-[#EFEFEF]">
          <div className="flex items-center space-x-2">
            <FileCode className="w-4 h-4 text-blue-600" />
            <span className="font-semibold text-sm text-gray-900">Generated G-Code Output</span>
            <span className="text-gray-500 text-xs">({lines.length} lines)</span>
          </div>

          <div className="flex items-center space-x-2">
            <button
              onClick={handleCopy}
              className="flex items-center space-x-1.5 px-3 py-1.5 bg-white hover:bg-gray-100 border border-gray-300 rounded text-xs font-medium text-gray-800 transition-colors"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  <span className="text-emerald-700">Copied!</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy G-Code</span>
                </>
              )}
            </button>

            <button
              onClick={handleDownload}
              className="flex items-center space-x-1.5 bg-blue-600 hover:bg-blue-700 text-white px-3 py-1.5 rounded font-medium text-xs transition-colors shadow-2xs"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download .gcode</span>
            </button>

            <button
              onClick={onClose}
              className="p-1.5 hover:bg-gray-200 rounded text-gray-500 hover:text-gray-900"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {(warnings.length > 0 || errors.length > 0) && (
          <div className="px-4 py-2 border-b border-amber-300 bg-amber-50 space-y-1">
            {errors.map((err, i) => (
              <div key={i} className="flex items-center space-x-2 text-red-700 text-[11px]">
                <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0" />
                <span>Error: {err}</span>
              </div>
            ))}
            {warnings.map((warn, i) => (
              <div key={i} className="flex items-center space-x-2 text-amber-800 text-[11px]">
                <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0" />
                <span>Warning: {warn}</span>
              </div>
            ))}
          </div>
        )}

        <div className="flex items-center justify-between px-4 py-2 border-b border-gray-200 bg-[#F8F9FA]">
          <div className="flex items-center space-x-2 w-72">
            <Search className="w-3.5 h-3.5 text-gray-500" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search G-Code lines (e.g. M201, G1 Z...)"
              className="w-full bg-white border border-gray-300 rounded px-2 py-0.5 text-gray-900 text-xs focus:outline-none focus:border-amber-500"
            />
          </div>

          <div className="flex items-center space-x-3 text-gray-600 text-[11px]">
            <span className="flex items-center space-x-1">
              <Clock className="w-3.5 h-3.5 text-blue-600" />
              <span>
                Est. Time: {Math.floor(estimatedTimeSeconds / 60)}m {estimatedTimeSeconds % 60}s
              </span>
            </span>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-2 bg-white font-mono text-[11px] leading-relaxed select-text">
          {filteredLines.map(({ line, num }) => {
            const isComment = line.trim().startsWith(';');
            const isMCode = line.trim().startsWith('M');
            const isGCode = line.trim().startsWith('G') || line.trim().startsWith('T');

            return (
              <div key={num} className="flex hover:bg-blue-50/50 px-2 py-0.5 rounded">
                <span className="w-12 text-gray-400 select-none text-right pr-4 text-[10px]">
                  {num}
                </span>
                <span
                  className={
                    isComment
                      ? 'text-gray-400 italic'
                      : isMCode
                      ? 'text-amber-700 font-semibold'
                      : isGCode
                      ? 'text-blue-700'
                      : 'text-gray-800'
                  }
                >
                  {line || '\u00A0'}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
