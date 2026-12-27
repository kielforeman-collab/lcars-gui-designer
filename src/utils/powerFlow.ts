/**
 * Power-flow schematic model — Phase 3 (§3.1, §3.3, §3.4).
 *
 * Pure functions only (no React): node-kind colours, diagram presets,
 * flow-line geometry (thickness / speed scale sub-linearly with power and
 * are capped), idle/zero handling, and value formatting. The renderer
 * (LcarsWidgetRenderer) and the HTML exporter both consume this module so
 * the canvas and the export agree.
 */
export * from './powerFlow/constants';
export * from './powerFlow/metrics';
export * from './powerFlow/flowLine';
export * from './powerFlow/presets';
