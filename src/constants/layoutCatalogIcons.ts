/** MaterialCommunityIcons names for layout catalog ids (strip + gear). */
import type { LayoutEngine } from '@jobready/core';

const BUILTIN: Record<string, string> = {
  professional: 'briefcase-account-outline',
  modern: 'palette-outline',
  minimalist: 'format-align-center',
  chronological: 'timeline-clock-outline',
  functional: 'account-tie-outline',
  sidebar_25_75_v1: 'view-column-outline',
};

export function layoutCatalogIcon(id: string, engine?: LayoutEngine): string {
  if (BUILTIN[id]) return BUILTIN[id];
  if (engine === 'manifest_v1') return 'tune-variant';
  return 'file-document-outline';
}

/** Spoken/export label — not shown on strip (icons only). */
export function layoutCatalogAccessibilityLabel(displayName: string): string {
  return `Layout: ${displayName}`;
}