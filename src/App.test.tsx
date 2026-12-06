// @vitest-environment jsdom
import { StrictMode } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import App from './App';
import { installDomStubs } from './test/domMocks';

beforeAll(() => {
  installDomStubs();
});

beforeEach(() => {
  window.localStorage.clear();
});

afterEach(() => {
  cleanup();
});

describe('App smoke & StrictMode history tests', () => {
  it('renders under StrictMode, adds a widget, and undoes/redoes cleanly without duplicate history', () => {
    render(
      <StrictMode>
        <App />
      </StrictMode>,
    );

    // Default template renders with Undo disabled initially
    const undoBtn = screen.getByTitle(/Undo/i) as HTMLButtonElement;
    const redoBtn = screen.getByTitle(/Redo/i) as HTMLButtonElement;
    expect(undoBtn.disabled).toBe(true);
    expect(redoBtn.disabled).toBe(true);

    // Add a Pill Button from the palette
    const addButtons = screen.getAllByTitle(/Click to add/i);
    expect(addButtons.length).toBeGreaterThan(0);
    fireEvent.click(addButtons[0]);

    // After one mutation, Undo is enabled and Redo is disabled
    expect(undoBtn.disabled).toBe(false);
    expect(redoBtn.disabled).toBe(true);

    // Single Undo returns to the initial state (StrictMode must NOT have pushed 2 history entries)
    fireEvent.click(undoBtn);
    expect(undoBtn.disabled).toBe(true);
    expect(redoBtn.disabled).toBe(false);

    // Single Redo restores the added widget
    fireEvent.click(redoBtn);
    expect(undoBtn.disabled).toBe(false);
    expect(redoBtn.disabled).toBe(true);
  });

  it('switches theme from the toolbar and records history', () => {
    render(
      <StrictMode>
        <App />
      </StrictMode>,
    );

    const themeSelect = screen.getByLabelText(/LCARS Theme/i) as HTMLSelectElement;
    fireEvent.change(themeSelect, { target: { value: 'voyager' } });
    expect(themeSelect.value).toBe('voyager');

    const undoBtn = screen.getByTitle(/Undo/i) as HTMLButtonElement;
    expect(undoBtn.disabled).toBe(false);
    fireEvent.click(undoBtn);
    expect(themeSelect.value).toBe('classic');
  });
});
