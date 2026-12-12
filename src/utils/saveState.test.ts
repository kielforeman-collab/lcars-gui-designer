import { describe, expect, it } from 'vitest';
import type { LayoutDocument } from '../types/lcars';
import {
  discardLinkedChangesMessage,
  hasUnsavedChanges,
  savedSnapshot,
} from './saveState';

function doc(title = 'Test'): LayoutDocument {
  return {
    version: 2,
    config: {
      title,
      columns: 12,
      rows: 10,
      rowHeight: 50,
      gap: 6,
      themeId: 'classic',
    },
    widgets: [],
  };
}

describe('explicit-save dirty tracking', () => {
  it('reads clean against its own snapshot', () => {
    const d = doc();
    expect(hasUnsavedChanges(savedSnapshot(d), d)).toBe(false);
  });

  it('reads dirty after a change, clean again when reverted', () => {
    const snapshot = savedSnapshot(doc());
    expect(hasUnsavedChanges(snapshot, doc('Changed'))).toBe(true);
    expect(hasUnsavedChanges(snapshot, doc())).toBe(false);
  });

  it('reads clean with no snapshot yet', () => {
    expect(hasUnsavedChanges(null, doc())).toBe(false);
  });

  it('names the linked file in the discard warning', () => {
    expect(discardLinkedChangesMessage('power-flow.lcars.json')).toContain(
      'power-flow.lcars.json',
    );
  });
});
