import React, { useState, useEffect } from 'react';
import Papa from 'papaparse';
import type { CSVDataset, CSVColumnMapping, ProjectObject } from '../../core/types';
import { DEFAULT_LEGACY_MAPPING } from '../../core/parameters/resolver';
import {
  FileSpreadsheet,
  Upload,
  Check,
  X,
  FileCheck,
  AlertCircle,
  Sparkles,
} from 'lucide-react';

interface CSVImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  parameterObjects: ProjectObject[];
  activeParamId: string | null;
  onApplyDataset: (paramObjId: string, dataset: CSVDataset) => void;
}

const SAMPLE_CSV_TEXT = `idx,laser_power,scanning_speed,rpm_1,rpm_2,width,height,hatch_spacing
1,37.8,651.85,0.4,0,1.001994213,0.342144365,0.3
2,38.75,242.9,0.4,0,1.001994213,0.342144365,0.3
3,40.7,693.55,0.4,0,1.001994213,0.342144365,0.3
4,32.55,358.75,0.4,0,1.001994213,0.342144365,0.3
5,52.45,349.15,0.4,0,1.001994213,0.342144365,0.3
6,42.65,280.2,0.4,0,1.001994213,0.342144365,0.3
7,50.1,629.05,0.4,0,1.001994213,0.342144365,0.3
8,43.5,546.3,0.4,0,1.001994213,0.342144365,0.3
9,40,389.7,0.4,0,1.001994213,0.342144365,0.3
10,35.05,509.4,0.4,0,1.001994213,0.342144365,0.3`;

export const CSVImportModal: React.FC<CSVImportModalProps> = ({
  isOpen,
  onClose,
  parameterObjects,
  activeParamId,
  onApplyDataset,
}) => {
  const [selectedParamId, setSelectedParamId] = useState<string>(
    activeParamId || parameterObjects[0]?.id || ''
  );
  const targetParamObj =
    parameterObjects.find((p) => p.id === selectedParamId) ?? parameterObjects[0];
  const currentDataset: CSVDataset | null = targetParamObj?.metadata?.dataset ?? null;

  const [filename, setFilename] = useState<string>('');
  const [headers, setHeaders] = useState<string[]>([]);
  const [rows, setRows] = useState<Record<string, any>[]>([]);
  const [mapping, setMapping] = useState<CSVColumnMapping>({ ...DEFAULT_LEGACY_MAPPING });
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      const targetId = activeParamId || parameterObjects[0]?.id || '';
      setSelectedParamId(targetId);
    }
  }, [isOpen, activeParamId, parameterObjects]);

  useEffect(() => {
    if (isOpen) {
      setFilename(currentDataset?.filename ?? '');
      setHeaders(currentDataset?.headers ?? []);
      setRows(currentDataset?.rows ?? []);
      setMapping(currentDataset?.mapping ?? { ...DEFAULT_LEGACY_MAPPING });
      setErrorMsg(null);
    }
  }, [isOpen, selectedParamId, currentDataset]);

  if (!isOpen) return null;

  const autoMatchHeaders = (detectedHeaders: string[]) => {
    setMapping({
      laser_power: detectedHeaders.find((h) => /laser.*power/i.test(h)) || detectedHeaders[1] || '',
      scanning_speed:
        detectedHeaders.find((h) => /speed|scanning/i.test(h)) || detectedHeaders[2] || '',
      rpm_1: detectedHeaders.find((h) => /rpm.*1|hopper.*1/i.test(h)) || detectedHeaders[3] || '',
      rpm_2: detectedHeaders.find((h) => /rpm.*2|hopper.*2/i.test(h)) || detectedHeaders[4] || '',
      width: detectedHeaders.find((h) => /^width/i.test(h)) || '',
      height: detectedHeaders.find((h) => /^height/i.test(h)) || '',
      hatch_spacing: detectedHeaders.find((h) => /hatch/i.test(h)) || '',
      layer_height: detectedHeaders.find((h) => /layer.*height/i.test(h)) || '',
      layers: detectedHeaders.find((h) => /^layers/i.test(h)) || '',
    });
  };

  const handleFileUpload = (file: File) => {
    setErrorMsg(null);
    setFilename(file.name);

    Papa.parse<Record<string, any>>(file, {
      header: true,
      dynamicTyping: true,
      skipEmptyLines: true,
      complete: (results) => {
        if (results.errors.length > 0) {
          setErrorMsg(results.errors[0].message);
          return;
        }
        const detectedHeaders = results.meta.fields || [];
        setHeaders(detectedHeaders);
        setRows(results.data);
        autoMatchHeaders(detectedHeaders);
      },
    });
  };

  const handleLoadSample = () => {
    setErrorMsg(null);
    setFilename('example.csv');

    Papa.parse<Record<string, any>>(SAMPLE_CSV_TEXT, {
      header: true,
      dynamicTyping: true,
      skipEmptyLines: true,
      complete: (results) => {
        const detectedHeaders = results.meta.fields || [];
        setHeaders(detectedHeaders);
        setRows(results.data);
        autoMatchHeaders(detectedHeaders);
      },
    });
  };

  const handleSave = () => {
    if (!targetParamObj) {
      setErrorMsg('No Parameter Set object selected.');
      return;
    }
    if (rows.length === 0) {
      setErrorMsg('No CSV data rows found. Please upload or load a CSV.');
      return;
    }

    onApplyDataset(targetParamObj.id, {
      id: 'csv-' + Date.now(),
      filename: filename || 'parameters.csv',
      headers,
      rows,
      mapping,
      uploadedAt: new Date().toISOString(),
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4">
      <div className="bg-white border border-gray-300 rounded-lg shadow-2xl w-full max-w-3xl flex flex-col max-h-[90vh] overflow-hidden text-gray-800 text-xs">
        <div className="flex items-center justify-between px-4 py-3 border-b border-gray-300 bg-[#EFEFEF]">
          <div className="flex items-center space-x-3">
            <div className="flex items-center space-x-2 font-semibold text-sm text-gray-900">
              <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
              <span>Parameter Set CSV Import & Mapping</span>
            </div>

            {parameterObjects.length > 1 && (
              <select
                value={selectedParamId}
                onChange={(e) => setSelectedParamId(e.target.value)}
                className="bg-white border border-gray-300 rounded px-2 py-0.5 text-xs font-medium text-gray-800"
              >
                {parameterObjects.map((p) => (
                  <option key={p.id} value={p.id}>
                    Target: {p.name}
                  </option>
                ))}
              </select>
            )}
          </div>
          <button onClick={onClose} className="p-1 hover:bg-gray-200 rounded text-gray-500 hover:text-gray-900">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-[#F8F9FA]">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 p-4 bg-white border-2 border-dashed border-gray-300 rounded-lg hover:border-amber-500 transition-colors">
            <label className="cursor-pointer flex flex-col items-center sm:items-start text-left">
              <span className="font-semibold text-gray-900 flex items-center space-x-1.5">
                <Upload className="w-4 h-4 text-blue-600" />
                <span>Choose or drop a .csv file for "{targetParamObj?.name}"</span>
              </span>
              <span className="text-[11px] text-gray-500 mt-0.5">
                Supports standard GLOW printing parameter tables
              </span>
              <input
                type="file"
                accept=".csv"
                onChange={(e) => {
                  if (e.target.files && e.target.files[0]) {
                    handleFileUpload(e.target.files[0]);
                  }
                }}
                className="hidden"
              />
            </label>

            <button
              onClick={handleLoadSample}
              className="flex items-center space-x-1.5 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 px-3 py-1.5 rounded font-medium text-xs transition-colors"
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-600" />
              <span>Load Sample CSV</span>
            </button>
          </div>

          {errorMsg && (
            <div className="bg-red-50 border border-red-300 text-red-700 p-2.5 rounded flex items-center space-x-2">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {rows.length > 0 && (
            <div className="flex items-center justify-between bg-white border border-gray-300 px-3 py-2 rounded">
              <div className="flex items-center space-x-2">
                <FileCheck className="w-4 h-4 text-emerald-600" />
                <span className="font-semibold text-gray-900">{filename}</span>
              </div>
              <span className="text-gray-500">
                {rows.length} rows detected • {headers.length} columns
              </span>
            </div>
          )}

          {headers.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-gray-800">Normalized Parameter Mapping</span>
                <button
                  onClick={() => autoMatchHeaders(headers)}
                  className="text-blue-600 hover:text-blue-800 text-[11px] underline"
                >
                  Auto-Detect Legacy Columns
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 bg-white p-3 rounded-lg border border-gray-300">
                {[
                  { key: 'laser_power', label: 'Laser Power (% / W)', req: true, fallback: '-- Select Column --' },
                  { key: 'scanning_speed', label: 'Scanning Speed (mm/min)', req: true, fallback: '-- Select Column --' },
                  { key: 'rpm_1', label: 'Hopper 1 Feed Rate (RPM)', req: true, fallback: '-- None / 0 --' },
                  { key: 'rpm_2', label: 'Hopper 2 Feed Rate (RPM)', req: false, fallback: '-- None / 0 --' },
                  { key: 'width', label: 'Track Width (mm)', req: false, fallback: '-- Default (1.0 mm) --' },
                  { key: 'height', label: 'Track Height (mm)', req: false, fallback: '-- Default (0.35 mm) --' },
                  { key: 'hatch_spacing', label: 'Hatch Spacing Ratio', req: false, fallback: '-- Default (0.3) --' },
                  { key: 'layers', label: 'Layer Count Limit', req: false, fallback: '-- None (Use Default) --' },
                ].map((field) => (
                  <div key={field.key}>
                    <label className="text-gray-700 font-medium block mb-1">
                      {field.label} {field.req && <span className="text-red-500">*</span>}
                    </label>
                    <select
                      value={(mapping as any)[field.key] || ''}
                      onChange={(e) => setMapping({ ...mapping, [field.key]: e.target.value })}
                      className="w-full bg-[#F3F4F6] border border-gray-300 rounded px-2 py-1 text-gray-900 focus:outline-none focus:border-amber-500"
                    >
                      <option value="">{field.fallback}</option>
                      {headers.map((h) => (
                        <option key={h} value={h}>
                          {h}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>
            </div>
          )}

          {rows.length > 0 && (
            <div className="space-y-1.5">
              <span className="font-semibold text-gray-800">Data Table Preview</span>
              <div className="overflow-x-auto border border-gray-300 rounded-lg bg-white">
                <table className="w-full text-left border-collapse text-[11px]">
                  <thead>
                    <tr className="bg-[#EFEFEF] text-gray-800 border-b border-gray-300">
                      {headers.map((h) => (
                        <th key={h} className="p-1.5 font-semibold">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.slice(0, 5).map((r, i) => (
                      <tr key={i} className="border-b border-gray-200 hover:bg-blue-50/50">
                        {headers.map((h) => (
                          <td key={h} className="p-1.5 font-mono text-gray-700">
                            {r[h] !== undefined && r[h] !== null ? String(r[h]) : '-'}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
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
            disabled={rows.length === 0}
            className="flex items-center space-x-1.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white px-4 py-1.5 rounded font-medium transition-colors shadow-2xs"
          >
            <Check className="w-4 h-4" />
            <span>Apply to {targetParamObj?.name}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
