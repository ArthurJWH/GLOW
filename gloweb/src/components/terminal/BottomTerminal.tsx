import React, { useState, useRef, useEffect } from 'react';
import {
  Terminal,
  AlertTriangle,
  AlertCircle,
  FileCode,
  ChevronDown,
  ChevronUp,
  Trash2,
  Copy,
  Check,
  CheckCircle2,
} from 'lucide-react';

export interface LogMessage {
  id: string;
  timestamp: string;
  type: 'info' | 'warn' | 'error' | 'success';
  source?: string;
  text: string;
}

export interface ValidationIssue {
  id: string;
  severity: 'error' | 'warning';
  source: string;
  message: string;
}

interface BottomTerminalProps {
  logs: LogMessage[];
  validationIssues: ValidationIssue[];
  onClearLogs: () => void;
  height: number;
  onHeightChange: (newHeight: number) => void;
  isCollapsed: boolean;
  onToggleCollapse: () => void;
  gcodePreview?: string;
}

export const BottomTerminal: React.FC<BottomTerminalProps> = ({
  logs,
  validationIssues,
  onClearLogs,
  height,
  onHeightChange,
  isCollapsed,
  onToggleCollapse,
  gcodePreview = '',
}) => {
  const [activeTab, setActiveTab] = useState<'console' | 'validation' | 'gcode'>('console');
  const [copied, setCopied] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  const errorCount = validationIssues.filter((i) => i.severity === 'error').length;
  const warnCount = validationIssues.filter((i) => i.severity === 'warning').length;

  useEffect(() => {
    if (scrollRef.current && activeTab === 'console') {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [logs, activeTab]);

  const handleMouseDown = (e: React.MouseEvent) => {
    e.preventDefault();
    const startY = e.clientY;
    const startH = height;

    const onMouseMove = (moveEvent: MouseEvent) => {
      const delta = startY - moveEvent.clientY;
      const newHeight = Math.max(80, Math.min(480, startH + delta));
      onHeightChange(newHeight);
    };

    const onMouseUp = () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
  };

  const handleCopy = () => {
    const text = logs.map((l) => `[${l.timestamp}] [${l.type.toUpperCase()}] ${l.text}`).join('\n');
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div
      style={{ height: isCollapsed ? '28px' : `${height}px` }}
      className="flex flex-col bg-white border-t border-gray-300 text-xs text-gray-800 select-none relative shadow-md"
    >
      {/* Top Resize Drag Handle */}
      {!isCollapsed && (
        <div
          onMouseDown={handleMouseDown}
          className="absolute top-0 left-0 right-0 h-1.5 cursor-ns-resize hover:bg-amber-400/70 transition-colors z-40"
          title="Drag to resize output terminal"
        />
      )}

      {/* Header Bar */}
      <div className="flex items-center justify-between px-3 h-7 bg-[#EFEFEF] border-b border-gray-300 text-[11px]">
        <div className="flex items-center space-x-1">
          <button
            onClick={() => {
              setActiveTab('console');
              if (isCollapsed) onToggleCollapse();
            }}
            className={`flex items-center space-x-1.5 px-2 py-0.5 rounded transition-colors ${
              activeTab === 'console' && !isCollapsed
                ? 'bg-white text-gray-900 font-semibold border border-gray-300 shadow-2xs'
                : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            <Terminal className="w-3.5 h-3.5 text-blue-600" />
            <span>Output</span>
            {logs.length > 0 && (
              <span className="text-[10px] bg-gray-200 px-1 rounded text-gray-700 font-mono">
                {logs.length}
              </span>
            )}
          </button>

          <button
            onClick={() => {
              setActiveTab('validation');
              if (isCollapsed) onToggleCollapse();
            }}
            className={`flex items-center space-x-1.5 px-2 py-0.5 rounded transition-colors ${
              activeTab === 'validation' && !isCollapsed
                ? 'bg-white text-gray-900 font-semibold border border-gray-300 shadow-2xs'
                : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            {errorCount > 0 ? (
              <AlertCircle className="w-3.5 h-3.5 text-red-600" />
            ) : warnCount > 0 ? (
              <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
            ) : (
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
            )}
            <span>Validation</span>
            {errorCount > 0 && (
              <span className="text-[10px] bg-red-100 text-red-700 border border-red-300 px-1 rounded font-mono">
                {errorCount}
              </span>
            )}
            {warnCount > 0 && (
              <span className="text-[10px] bg-amber-100 text-amber-800 border border-amber-300 px-1 rounded font-mono">
                {warnCount}
              </span>
            )}
          </button>

          <button
            onClick={() => {
              setActiveTab('gcode');
              if (isCollapsed) onToggleCollapse();
            }}
            className={`flex items-center space-x-1.5 px-2 py-0.5 rounded transition-colors ${
              activeTab === 'gcode' && !isCollapsed
                ? 'bg-white text-gray-900 font-semibold border border-gray-300 shadow-2xs'
                : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            <FileCode className="w-3.5 h-3.5 text-emerald-600" />
            <span>G-Code Stream</span>
          </button>
        </div>

        <div className="flex items-center space-x-1.5 text-gray-500">
          {errorCount === 0 && warnCount === 0 ? (
            <span className="text-[10px] text-emerald-700 font-medium hidden sm:inline mr-2">
              ● Model Valid
            </span>
          ) : (
            <span className="text-[10px] text-red-600 font-medium hidden sm:inline mr-2">
              ● {errorCount} err, {warnCount} warn
            </span>
          )}

          <button
            onClick={handleCopy}
            className="p-1 hover:bg-gray-200 hover:text-gray-900 rounded transition-colors"
            title="Copy logs"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
          </button>

          <button
            onClick={onClearLogs}
            className="p-1 hover:bg-gray-200 hover:text-red-600 rounded transition-colors"
            title="Clear output history"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>

          <button
            onClick={onToggleCollapse}
            className="p-1 hover:bg-gray-200 hover:text-gray-900 rounded transition-colors"
            title={isCollapsed ? 'Expand Terminal' : 'Collapse Terminal'}
          >
            {isCollapsed ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* Terminal Body */}
      {!isCollapsed && (
        <div
          ref={scrollRef}
          className="flex-1 overflow-y-auto p-2 font-mono text-[11px] leading-relaxed bg-[#FAFAFA] select-text"
        >
          {activeTab === 'console' && (
            <div className="space-y-0.5">
              {logs.map((log) => (
                <div key={log.id} className="flex items-start space-x-2">
                  <span className="text-gray-400 select-none text-[10px]">{log.timestamp}</span>
                  <span
                    className={`font-semibold text-[10px] uppercase w-14 select-none ${
                      log.type === 'error'
                        ? 'text-red-600'
                        : log.type === 'warn'
                        ? 'text-amber-600'
                        : log.type === 'success'
                        ? 'text-emerald-600'
                        : 'text-blue-600'
                    }`}
                  >
                    [{log.type}]
                  </span>
                  {log.source && (
                    <span className="text-gray-500 font-sans text-[10px]">({log.source}):</span>
                  )}
                  <span
                    className={
                      log.type === 'error'
                        ? 'text-red-700 font-sans font-medium'
                        : log.type === 'warn'
                        ? 'text-amber-800 font-sans'
                        : log.type === 'success'
                        ? 'text-emerald-800 font-sans'
                        : 'text-gray-800 font-sans'
                    }
                  >
                    {log.text}
                  </span>
                </div>
              ))}
              {logs.length === 0 && (
                <div className="text-gray-400 italic">No output messages. System ready.</div>
              )}
            </div>
          )}

          {activeTab === 'validation' && (
            <div className="space-y-1.5 p-1">
              {validationIssues.map((issue) => (
                <div
                  key={issue.id}
                  className={`p-2 rounded border flex items-start space-x-2 ${
                    issue.severity === 'error'
                      ? 'bg-red-50 border-red-300 text-red-800'
                      : 'bg-amber-50 border-amber-300 text-amber-900'
                  }`}
                >
                  {issue.severity === 'error' ? (
                    <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5 text-red-600" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5 text-amber-600" />
                  )}
                  <div>
                    <div className="font-semibold text-xs font-sans">{issue.message}</div>
                    <div className="text-[10px] text-gray-600 mt-0.5 font-sans">
                      Component: {issue.source}
                    </div>
                  </div>
                </div>
              ))}
              {validationIssues.length === 0 && (
                <div className="text-emerald-700 font-sans flex items-center space-x-1.5 p-2">
                  <Check className="w-4 h-4" />
                  <span>All geometry boundaries, placements, and parameter tables are valid.</span>
                </div>
              )}
            </div>
          )}

          {activeTab === 'gcode' && (
            <div className="text-gray-700 whitespace-pre">
              {gcodePreview || '; No G-code generated yet. Click "Generate G-Code" in toolbar.'}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
