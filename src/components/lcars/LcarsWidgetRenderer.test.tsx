// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { WIDGET_CATALOG } from '../../data/catalog';
import { LCARS_THEMES } from '../../data/themes';
import { installDomStubs } from '../../test/domMocks';
import type { LcarsWidget } from '../../types/lcars';
import { DEMO_SNAPSHOT, type LiveData } from '../../utils/bindings';
import { LcarsWidgetRenderer } from './LcarsWidgetRenderer';

beforeAll(() => {
  installDomStubs();
});

afterEach(() => {
  cleanup();
});

const DEMO_LIVE_DATA: LiveData = {
  mode: 'demo',
  snapshot: DEMO_SNAPSHOT,
  fetchedAt: Date.now(),
  status: 'demo',
};

describe('LcarsWidgetRenderer smoke tests', () => {
  const theme = LCARS_THEMES.classic;

  it.each(WIDGET_CATALOG.map((item) => [item.type, item] as const))(
    'renders catalog widget "%s" without throwing in editor and preview modes',
    (_type, item) => {
      const widget = item.createDefault(`test-${item.type}`, 1, 1);
      const onUpdateWidget = vi.fn();
      const onPlayTone = vi.fn();

      const editor = render(
        <LcarsWidgetRenderer
          widget={widget}
          theme={theme}
          isPreview={false}
          onUpdateWidget={onUpdateWidget}
          onPlayTone={onPlayTone}
          widgetHeightPx={120}
          rowHeightPx={50}
        />,
      );
      if (item.type !== 'flow-line') {
        expect(editor.container.firstElementChild).not.toBeNull();
      }
      editor.unmount();

      const preview = render(
        <LcarsWidgetRenderer
          widget={widget}
          theme={theme}
          isPreview={true}
          onUpdateWidget={onUpdateWidget}
          onPlayTone={onPlayTone}
          widgetHeightPx={120}
          rowHeightPx={50}
          liveData={DEMO_LIVE_DATA}
        />,
      );
      if (item.type !== 'flow-line') {
        expect(preview.container.firstElementChild).not.toBeNull();
      }
      preview.unmount();
    },
  );

  it('renders a group container widget cleanly in editor and preview modes', () => {
    const groupWidget: LcarsWidget = {
      id: 'g-1',
      type: 'group',
      col: 1,
      row: 1,
      colSpan: 4,
      rowSpan: 3,
      label: 'POWER GROUP',
      color: 'primary',
      groupChildren: ['w-1', 'w-2'],
      showFrameInPreview: true,
    };

    const { container } = render(
      <LcarsWidgetRenderer
        widget={groupWidget}
        theme={theme}
        isPreview={false}
        onUpdateWidget={vi.fn()}
        onPlayTone={vi.fn()}
      />,
    );
    expect(container.firstElementChild).not.toBeNull();
  });
});
