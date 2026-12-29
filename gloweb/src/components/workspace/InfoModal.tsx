import React, { useState } from 'react';
import {
  HelpCircle,
  X,
  Box,
  Cpu,
  FileSpreadsheet,
  Layers,
  Ruler,
  Keyboard,
  MousePointer,
  Compass,
  BookOpen,
} from 'lucide-react';

interface InfoModalProps {
  isOpen: boolean;
  onClose: () => void;
}

type GuideTab = 'quickstart' | 'viewport' | 'machine' | 'evaluate' | 'shortcuts';

export const InfoModal: React.FC<InfoModalProps> = ({ isOpen, onClose }) => {
  const [activeTab, setActiveTab] = useState<GuideTab>('quickstart');

  if (!isOpen) return null;

  const tabs: { id: GuideTab; label: string; icon: React.ReactNode }[] = [
    { id: 'quickstart', label: 'Quick Start', icon: <BookOpen className="w-3.5 h-3.5" /> },
    { id: 'viewport', label: '3D & Selection', icon: <MousePointer className="w-3.5 h-3.5" /> },
    { id: 'machine', label: 'Machine & Offsets', icon: <Cpu className="w-3.5 h-3.5" /> },
    { id: 'evaluate', label: 'Evaluate Tools', icon: <Ruler className="w-3.5 h-3.5" /> },
    { id: 'shortcuts', label: 'Keys & Scroll', icon: <Keyboard className="w-3.5 h-3.5" /> },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-xs p-4"
      onClick={onClose}
    >
      <div
        className="bg-white border border-gray-300 rounded-lg shadow-2xl w-full max-w-3xl flex flex-col max-h-[88vh] overflow-hidden text-gray-800 text-xs"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-gray-300 bg-[#EFEFEF]">
          <div className="flex items-center space-x-2 font-semibold text-sm text-gray-900">
            <HelpCircle className="w-4 h-4 text-blue-600" />
            <span>G.L.O.W. Web User Guide & Documentation</span>
          </div>
          <button
            onClick={onClose}
            className="p-1 hover:bg-gray-200 rounded text-gray-500 hover:text-gray-900"
            title="Close User Guide (Esc)"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Section Tabs */}
        <div className="flex items-center px-3 pt-2 space-x-1 border-b border-gray-300 bg-[#F3F4F6] overflow-x-auto">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-t font-semibold text-[11px] transition-colors whitespace-nowrap ${
                activeTab === tab.id
                  ? 'bg-white text-blue-700 border-t-2 border-amber-500 border-x border-gray-300 -mb-[1px]'
                  : 'text-gray-600 hover:text-gray-900 hover:bg-gray-200/60'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4 leading-relaxed bg-[#F8F9FA] text-gray-700">
          {activeTab === 'quickstart' && (
            <>
              <div className="flex items-center space-x-3">
                <img src="./img/icon.png" alt="G.L.O.W." className="w-10 h-10 rounded" />
                <div>
                  <h3 className="text-base font-bold text-gray-900">
                    G-Code for Laser Operated Work (G.L.O.W. Web)
                  </h3>
                  <p className="text-gray-500 text-[11px]">
                    Modular CAD/CAM platform for Directed Energy Deposition (DED) additive manufacturing.
                  </p>
                </div>
              </div>

              <div className="bg-white p-3.5 rounded-lg border border-gray-300 space-y-2">
                <h4 className="font-semibold text-gray-900 flex items-center space-x-1.5">
                  <Layers className="w-4 h-4 text-blue-600" />
                  <span>1. Project Workflow (Object-Oriented CAM Model)</span>
                </h4>
                <ol className="list-decimal pl-4 space-y-1 text-[11px] text-gray-600">
                  <li>
                    <strong>Define Substrates:</strong> Add rectangular or circular print beds. Substrates rest
                    above ground (<code className="bg-gray-100 px-1 rounded">Z = [globalZ, globalZ + thickness]</code>)
                    with matching bottoms and individual local Workspace Origins (WCS).
                  </li>
                  <li>
                    <strong>Configure Process Parameters (CSV):</strong> Create or import CSV parameter tables.
                    Choose progression behavior (<code className="bg-gray-100 px-1 rounded">per_element</code>,{' '}
                    <code className="bg-gray-100 px-1 rounded">per_layer</code> FGM,{' '}
                    <code className="bg-gray-100 px-1 rounded">continue</code> vs{' '}
                    <code className="bg-gray-100 px-1 rounded">restart</code>, and end-of-table behavior).
                  </li>
                  <li>
                    <strong>Place Geometries:</strong> Insert <em>Single Track</em>, <em>Thin Wall</em>, or{' '}
                    <em>Cube / Prism</em>. Preview in amber and click <strong>OK</strong> to add. Parts use
                    automatic substrate packing by default; enable <strong>Override Default Position</strong> or
                    drag in <strong>Move Mode</strong> to customize coordinates.
                  </li>
                  <li>
                    <strong>Inspect Toolpath & Export G-Code:</strong> Click a geometry&apos;s child{' '}
                    <strong>Toolpath</strong> node in the tree to toggle its 3D path preview on/off, check live
                    diagnostics in the Bottom Terminal <strong>Validation</strong> tab, and export G-Code.
                  </li>
                </ol>
              </div>

              <div className="bg-white p-3.5 rounded-lg border border-gray-300 space-y-1.5">
                <h4 className="font-semibold text-gray-900 flex items-center space-x-1.5">
                  <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                  <span>2. Input Validation & Editing Persistence</span>
                </h4>
                <p className="text-[11px] text-gray-600">
                  Numeric and text inputs let you type freely and validate on <strong>Enter</strong> or when leaving
                  the field. Invalid values show an inline warning balloon and revert cleanly. Your active Property tab
                  stays open while editing or moving the camera in the 3D viewport, switching only when you are done
                  editing and select another focusable feature.
                </p>
              </div>
            </>
          )}

          {activeTab === 'viewport' && (
            <>
              <div className="bg-white p-3.5 rounded-lg border border-gray-300 space-y-2">
                <h4 className="font-semibold text-gray-900 flex items-center space-x-1.5">
                  <Compass className="w-4 h-4 text-emerald-600" />
                  <span>3D Camera, Selection & Group Box Select</span>
                </h4>
                <ul className="list-disc pl-4 space-y-1.5 text-[11px] text-gray-600">
                  <li>
                    <strong>Left-Click Every Object:</strong> Click any Geometry (solid body or toolpath lines),
                    Substrate plate/ring, Substrate WCS triad, or the <strong>Global Origin (G54)</strong> marker to
                    inspect and configure it. Hold <strong>Ctrl</strong> or <strong>Shift</strong> while clicking to
                    add/remove items from a selection group.
                  </li>
                  <li>
                    <strong>Rectangle Group Select:</strong> Toggle <strong>Box Select</strong> in the toolbar (or hold{' '}
                    <strong>Shift + Left-Drag</strong> anytime in 3D):
                    <ul className="list-circle pl-4 mt-1 space-y-0.5 text-gray-500">
                      <li>
                        <strong>Left → Right (Blue Window):</strong> Selects components completely enclosed in the
                        rectangle.
                      </li>
                      <li>
                        <strong>Right → Left (Green Dashed Crossing):</strong> Selects all components touched or crossed
                        by the rectangle.
                      </li>
                    </ul>
                  </li>
                  <li>
                    <strong>Zoom to Cursor:</strong> Scrolling the mouse wheel zooms toward/away from the pointer
                    location instead of the screen center.
                  </li>
                  <li>
                    <strong>Right-Click Everywhere:</strong> Right-click any object in the 3D Viewport, any node in the
                    Simulation Tree, or empty canvas for quick actions (<em>Edit Properties</em>, <em>Rename</em>,{' '}
                    <em>Toggle Toolpath</em>, <em>Move</em>, <em>Duplicate</em>, <em>Evaluate Mass/Time</em>,{' '}
                    <em>Hide/Show</em>, <em>Delete</em>).
                  </li>
                </ul>
              </div>

              <div className="bg-white p-3.5 rounded-lg border border-gray-300 space-y-1.5">
                <h4 className="font-semibold text-gray-900 flex items-center space-x-1.5">
                  <Box className="w-4 h-4 text-gray-700" />
                  <span>Renaming &amp; Reordering</span>
                </h4>
                <p className="text-[11px] text-gray-600">
                  Double-click any Substrate, Machine Setting, Strategy, or Geometry in the Simulation Tree (or right-click →{' '}
                  <strong>Rename</strong>, or press <strong>F2</strong>) to rename it using standard characters
                  (letters, numbers, spaces, <code className="bg-gray-100 px-1 rounded">_</code>, and{' '}
                  <code className="bg-gray-100 px-1 rounded">-</code>). Drag geometries up or down in the tree to
                  reorder their build sequence.
                </p>
              </div>
            </>
          )}

          {activeTab === 'machine' && (
            <>
              <div className="bg-white p-3.5 rounded-lg border border-gray-300 space-y-2">
                <h4 className="font-semibold text-gray-900 flex items-center space-x-1.5">
                  <Cpu className="w-4 h-4 text-blue-600" />
                  <span>Global Machine Indices & Custom Variables</span>
                </h4>
                <p className="text-[11px] text-gray-600">
                  Open <strong>Machine Indices (Global)</strong> from the Simulation Tree, Ribbon{' '}
                  <em>Machine &amp; CAM → Global Indices</em>, or inside the <em>Rule Builder</em> modal to manage
                  hardware pin/channel indices shared across your entire machine (e.g.,{' '}
                  <code className="bg-gray-100 px-1 rounded">fumeExtractorIndex</code>,{' '}
                  <code className="bg-gray-100 px-1 rounded">hopper1Index</code>, or custom{' '}
                  <code className="bg-gray-100 px-1 rounded">wireFeederIndex</code>). Reference any variable in Custom
                  Code Rules as <code className="text-blue-700 bg-gray-100 px-1 rounded">{`{components.name}`}</code>{' '}
                  or <code className="text-blue-700 bg-gray-100 px-1 rounded">{`{globals.name}`}</code>.
                </p>
              </div>

              <div className="bg-white p-3.5 rounded-lg border border-gray-300 space-y-2">
                <h4 className="font-semibold text-gray-900 flex items-center space-x-1.5">
                  <Layers className="w-4 h-4 text-gray-700" />
                  <span>Tool Size &amp; Head Offsets</span>
                </h4>
                <p className="text-[11px] text-gray-600">
                  Under each <strong>Machine Setting → Tool Size &amp; Offsets</strong> (global to the machine, independent of strategy):
                </p>
                <ul className="list-disc pl-4 space-y-1 text-[11px] text-gray-600">
                  <li>
                    <strong>Tool Size Offset (mm):</strong> Spot/nozzle diameter compensation. Automatically insets
                    toolpath spans and hatch perimeters by <code className="bg-gray-100 px-1 rounded">D / 2</code> so
                    printed outer dimensions match your CAD geometry.
                  </li>
                  <li>
                    <strong>Tool Offset X / Y / Z (mm):</strong> Spindle-to-tool and focal-length offsets applied
                    directly to exported G-Code coordinates and clearance Z heights.
                  </li>
                </ul>
              </div>

              <div className="bg-white p-3.5 rounded-lg border border-gray-300 space-y-2">
                <h4 className="font-semibold text-gray-900 flex items-center space-x-1.5">
                  <Cpu className="w-4 h-4 text-gray-700" />
                  <span>Custom Manufacturing Strategies (Parametric &amp; Scripted)</span>
                </h4>
                <p className="text-[11px] text-gray-600">
                  Create reusable <strong>Manufacturing Strategy</strong> objects from{' '}
                  <em>Machine &amp; CAM → + Strategy</em> and assign them under a geometry&apos;s{' '}
                  <strong>Parent Dependencies → Manufacturing Strategy</strong>:
                </p>
                <ul className="list-disc pl-4 space-y-1 text-[11px] text-gray-600">
                  <li>
                    <strong>Parametric Pattern Mode:</strong> Configure Contour + Rotated Hatch (e.g., 45° or 67°
                    per layer), Zigzag, Unidirectional, Contour Only shells, or Inward Spiral fills.
                  </li>
                  <li>
                    <strong>Custom Script Kernel &amp; Strategy Variables:</strong> Define typed custom variables
                    (editable in Properties) and write JavaScript path logic using{' '}
                    <code className="bg-gray-100 px-1 rounded">ctx.depositPolyline</code>,{' '}
                    <code className="bg-gray-100 px-1 rounded">ctx.depositLine</code>,{' '}
                    <code className="bg-gray-100 px-1 rounded">vars</code>, and read-only global{' '}
                    <code className="bg-gray-100 px-1 rounded">machine</code> constants.
                  </li>
                </ul>
              </div>
            </>
          )}

          {activeTab === 'evaluate' && (
            <div className="bg-white p-3.5 rounded-lg border border-gray-300 space-y-2.5">
              <h4 className="font-semibold text-gray-900 flex items-center space-x-1.5">
                <Ruler className="w-4 h-4 text-blue-600" />
                <span>Evaluate Tab Tools (Measure, Mass Properties & Print Time)</span>
              </h4>
              <ul className="list-disc pl-4 space-y-2 text-[11px] text-gray-600">
                <li>
                  <strong>Measure Tool:</strong> Switch between <em>Auto</em>, <em>Point</em>, <em>Line</em>, and{' '}
                  <em>Surface</em> snapping and click two CAD features in 3D to measure 3D distance, XY planar distance,
                  ΔX / ΔY / ΔZ deltas, normal perpendicular gap, and surface/edge angles. The dimension line closes
                  automatically when you exit the Measure tool.
                </li>
                <li>
                  <strong>Mass Properties:</strong> Select a group of geometries (via left-click, Box Select, or the
                  scope checklist) and choose an alloy density preset (Ti-6Al-4V, 316L SS, Inconel 718, AlSi10Mg,
                  CuCrZr, or custom g/cm³) to inspect deposited &amp; solid volume, total mass, surface area, bounding
                  box, per-part breakdown, and toggleable 3D Center of Mass pin.
                </li>
                <li>
                  <strong>Print Time &amp; Stats:</strong> Analyzes total estimated build duration broken into deposition
                  strike time, rapid travel time, and stabilization/cooldown dwells along with path efficiency.
                </li>
              </ul>
            </div>
          )}

          {activeTab === 'shortcuts' && (
            <div className="space-y-3">
              <div className="bg-white p-3.5 rounded-lg border border-gray-300">
                <h4 className="font-semibold text-gray-900 mb-2 flex items-center space-x-1.5">
                  <Keyboard className="w-4 h-4 text-blue-600" />
                  <span>Focus-Aware Keyboard, Ctrl & Scroll Navigation</span>
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[11px]">
                  <div className="space-y-1">
                    <div className="font-semibold text-gray-800 border-b border-gray-200 pb-0.5">
                      When 3D Viewport is Focused
                    </div>
                    <div><kbd className="px-1 bg-gray-100 border rounded font-mono">Arrow Keys</kbd> / <kbd className="px-1 bg-gray-100 border rounded font-mono">WASD</kbd> — Pan camera (5 mm)</div>
                    <div><kbd className="px-1 bg-gray-100 border rounded font-mono">R + Arrow Keys</kbd> — Rotate around screen center</div>
                    <div><kbd className="px-1 bg-gray-100 border rounded font-mono">Ctrl + Arrows</kbd> — Fine pan / rotation step</div>
                    <div><kbd className="px-1 bg-gray-100 border rounded font-mono">Shift + Arrows</kbd> — Fast pan / rotation step</div>
                    <div><kbd className="px-1 bg-gray-100 border rounded font-mono">Scroll Wheel</kbd> — Zoom at cursor</div>
                    <div><kbd className="px-1 bg-gray-100 border rounded font-mono">Ctrl + Scroll</kbd> — Fine precision cursor zoom</div>
                    <div><kbd className="px-1 bg-gray-100 border rounded font-mono">+ / -</kbd> or <kbd className="px-1 bg-gray-100 border rounded font-mono">PgUp / PgDn</kbd> — Step zoom</div>
                    <div><kbd className="px-1 bg-gray-100 border rounded font-mono">I</kbd> / <kbd className="px-1 bg-gray-100 border rounded font-mono">T</kbd> — Isometric / Top view</div>
                    <div><kbd className="px-1 bg-gray-100 border rounded font-mono">B</kbd> / <kbd className="px-1 bg-gray-100 border rounded font-mono">M</kbd> / <kbd className="px-1 bg-gray-100 border rounded font-mono">G</kbd> — Box Select / Move / Grid</div>
                  </div>

                  <div className="space-y-1">
                    <div className="font-semibold text-gray-800 border-b border-gray-200 pb-0.5">
                      Tree, Inputs & Global Shortcuts
                    </div>
                    <div><kbd className="px-1 bg-gray-100 border rounded font-mono">↑ / ↓</kbd> (in Tree) — Navigate objects</div>
                    <div><kbd className="px-1 bg-gray-100 border rounded font-mono">Ctrl + ↑ / ↓</kbd> (Tree/Props) — Scroll panel</div>
                    <div><kbd className="px-1 bg-gray-100 border rounded font-mono">↑ / ↓</kbd> (in Number Box) — Step value (<kbd className="px-1 bg-gray-100 border rounded font-mono">Ctrl</kbd> fine)</div>
                    <div><kbd className="px-1 bg-gray-100 border rounded font-mono">F2</kbd> — Rename selected object</div>
                    <div><kbd className="px-1 bg-gray-100 border rounded font-mono">Ctrl + A</kbd> — Select all visible geometries</div>
                    <div><kbd className="px-1 bg-gray-100 border rounded font-mono">Ctrl + D</kbd> — Duplicate selected object</div>
                    <div><kbd className="px-1 bg-gray-100 border rounded font-mono">Ctrl + M</kbd> — Toggle Measure tool</div>
                    <div><kbd className="px-1 bg-gray-100 border rounded font-mono">Ctrl + B</kbd> / <kbd className="px-1 bg-gray-100 border rounded font-mono">Ctrl + G</kbd> — Rebuild / G-Code</div>
                    <div><kbd className="px-1 bg-gray-100 border rounded font-mono">F1</kbd> / <kbd className="px-1 bg-gray-100 border rounded font-mono">Ctrl + H</kbd> — Open this User Guide</div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between px-4 py-3 border-t border-gray-300 bg-[#EFEFEF]">
          <span className="text-[11px] text-gray-500">
            Tip: Press <kbd className="px-1 bg-white border border-gray-300 rounded font-mono">F1</kbd> or{' '}
            <kbd className="px-1 bg-white border border-gray-300 rounded font-mono">Ctrl+H</kbd> anytime to open this guide.
          </span>
          <button
            onClick={onClose}
            className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-1.5 rounded font-medium text-xs transition-colors"
          >
            Close Guide
          </button>
        </div>
      </div>
    </div>
  );
};
