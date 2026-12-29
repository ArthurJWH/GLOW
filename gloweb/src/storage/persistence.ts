import { get, set, del } from 'idb-keyval';
import type { Project } from '../core/types';

const PROJECT_STORAGE_KEY = 'gloweb_current_project';

/**
 * Local-First IndexedDB Persistence for GLOW Web
 */
export async function saveProjectToStorage(project: Project): Promise<void> {
  try {
    await set(PROJECT_STORAGE_KEY, project);
  } catch (err) {
    console.error('Failed to save project to IndexedDB:', err);
  }
}

export async function loadProjectFromStorage(): Promise<Project | null> {
  try {
    const project = await get<Project>(PROJECT_STORAGE_KEY);
    return project ?? null;
  } catch (err) {
    console.error('Failed to load project from IndexedDB:', err);
    return null;
  }
}

export async function clearProjectStorage(): Promise<void> {
  try {
    await del(PROJECT_STORAGE_KEY);
  } catch (err) {
    console.error('Failed to clear project storage:', err);
  }
}

/**
 * JSON File Export and Import
 */
export function exportProjectToJSON(project: Project): void {
  const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(project, null, 2));
  const downloadAnchor = document.createElement('a');
  downloadAnchor.setAttribute('href', dataStr);
  downloadAnchor.setAttribute('download', `${project.name.toLowerCase().replace(/\s+/g, '_')}.glow.json`);
  document.body.appendChild(downloadAnchor);
  downloadAnchor.click();
  downloadAnchor.remove();
}

export function exportGCodeToFile(gcode: string, filename: string = 'output.gcode'): void {
  const blob = new Blob([gcode], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const downloadAnchor = document.createElement('a');
  downloadAnchor.setAttribute('href', url);
  downloadAnchor.setAttribute('download', filename);
  document.body.appendChild(downloadAnchor);
  downloadAnchor.click();
  downloadAnchor.remove();
  URL.revokeObjectURL(url);
}
