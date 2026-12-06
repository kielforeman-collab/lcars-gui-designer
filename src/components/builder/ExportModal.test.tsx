// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { LAYOUT_TEMPLATES } from '../../data/templates';
import { installDomStubs } from '../../test/domMocks';
import { ExportModal } from './ExportModal';

beforeAll(() => {
  installDomStubs();
});

afterEach(() => {
  cleanup();
});

describe('ExportModal', () => {
  const sampleDoc = LAYOUT_TEMPLATES[0].document;

  it('switches across HTML, YAML, OpenSolarPi, and JSON export tabs', () => {
    render(
      <ExportModal
        document={sampleDoc}
        onClose={vi.fn()}
        onImportDocument={vi.fn()}
      />,
    );

    // Default tab is HTML + CSS
    expect(screen.getByText(/<!DOCTYPE html>/i)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'LCARdS YAML' }));
    expect(screen.getByText(/custom:grid-layout/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'OpenSolarPi' }));
    expect(screen.getByText(/"target": "opensolarpi"/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'JSON Save / Import' }));
    const textarea = screen.getByRole('textbox') as HTMLTextAreaElement;
    expect(textarea.value).toContain('"version": 2');
  });

  it('rejects invalid JSON on import and applies valid JSON', () => {
    const onImportDocument = vi.fn();
    const onClose = vi.fn();

    render(
      <ExportModal
        document={sampleDoc}
        onClose={onClose}
        onImportDocument={onImportDocument}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'JSON Save / Import' }));
    const textarea = screen.getByRole('textbox') as HTMLTextAreaElement;

    // Invalid JSON -> displays validation error and does not call onImportDocument
    fireEvent.change(textarea, { target: { value: '{not valid json' } });
    fireEvent.click(screen.getByRole('button', { name: /Apply JSON to Canvas/i }));
    expect(onImportDocument).not.toHaveBeenCalled();
    expect(screen.getByText(/Invalid JSON:/i)).toBeTruthy();

    // Valid JSON -> calls onImportDocument and closes modal
    fireEvent.change(textarea, { target: { value: JSON.stringify(sampleDoc) } });
    fireEvent.click(screen.getByRole('button', { name: /Apply JSON to Canvas/i }));
    expect(onImportDocument).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
