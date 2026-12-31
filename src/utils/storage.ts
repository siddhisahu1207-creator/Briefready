import type { ScopeBrief } from '../types';

const STORAGE_KEY = 'briefready_v2_versions';

export function loadSavedVersions(): ScopeBrief[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed as ScopeBrief[];
  } catch {
    return [];
  }
}

export function persistSavedVersions(versions: ScopeBrief[]): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(versions));
  } catch {
    // Gracefully ignore storage quota issues
  }
}

export function getNextVersionNumber(versions: ScopeBrief[], projectId: string): number {
  const matching = versions.filter((v) => v.projectId === projectId);
  if (matching.length === 0) return 1;
  return Math.max(...matching.map((v) => v.version)) + 1;
}

export function createProjectId(): string {
  return `proj_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function downloadTextFile(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
