/**
 * dsh-codex-sync client bundle (browser side).
 *
 * Registers the modern "Sync settings" trigger in the official additive
 * `shell.overlay` slot. One button toggles a menu with:
 *
 *   Actions (操作)
 *     - Import from Codex (从 Codex 导入)
 *     - Export to Codex (导出到 Codex)
 *     - Mirror status (查看镜像状态)
 *     - Refresh states (刷新状态)
 *   Features (功能开关) — live iOS-style smooth toggle switches
 *     - enableImport / autoImport / enableInstructions / enableConfig /
 *       enableSkills / mcpMirror
 *   Language (语言) — seamless English ⇄ 简体中文 toggle
 *
 * Fully adapts to DSH dark and light themes via native `--dsw-alias-*` tokens.
 *
 * Hand-authored CJS bundle (no build step). Adapted from dsh-import-agents'
 * SyncButton (MIT, (c) Chang-Tong / dongzhangust) — see NOTICE.
 */
window.__ModuleLoader__.load({ id: "dsh-codex-sync", factory: (require) => {
var module = { exports: {} }; var exports = module.exports;
'use strict'

const React = require('react')
let ReactDOM
try { ReactDOM = require('react-dom') } catch {}
if (!ReactDOM && typeof window !== 'undefined') ReactDOM = window.ReactDOM
const h = React.createElement
const { useEffect, useRef, useState, useCallback } = React

/* --- Inject Pure CSS for perfectly responsive hover transitions --- */
function ensureStylesInjected() {
  if (typeof document === 'undefined') return
  const id = 'dsh-codex-sync-style-v1'
  let style = document.getElementById(id)
  const isNew = !style
  if (isNew) style = document.createElement('style')
  style.id = id
  style.textContent = `
    @keyframes codex-modal-pop {
      from { opacity: 0; transform: scale(0.96) translateY(4px); }
      to { opacity: 1; transform: scale(1) translateY(0); }
    }
    @keyframes codex-subpage-in {
      from { opacity: 0; transform: translateX(8px); }
      to { opacity: 1; transform: translateX(0); }
    }
    .codex-sync-dialog-animate {
      animation: codex-modal-pop 180ms cubic-bezier(0.16, 1, 0.3, 1) both;
    }
    .codex-sync-subpage-animate {
      animation: codex-subpage-in 160ms cubic-bezier(0.16, 1, 0.3, 1) both;
    }
    .codex-sync-card {
      transition: background 0.15s ease, border-color 0.15s ease, transform 0.12s ease, box-shadow 0.15s ease !important;
    }
    .codex-sync-card:hover {
      background: var(--dsw-alias-interactive-bg-hover, rgba(127,127,127,0.12)) !important;
      border-color: var(--dsw-alias-border-l2, rgba(127,127,127,0.28)) !important;
      transform: translateY(-1px);
      box-shadow: 0 4px 12px var(--dsw-alias-bg-mask-1, rgba(0,0,0,0.12)) !important;
    }
    .codex-sync-card:active {
      transform: scale(0.985);
    }
    .codex-sync-row {
      transition: background 0.12s ease !important;
    }
    .codex-sync-row:hover {
      background: var(--dsw-alias-interactive-bg-hover, rgba(127,127,127,0.06)) !important;
    }
    .codex-sync-item-row {
      transition: background 0.12s ease, transform 0.1s ease !important;
    }
    .codex-sync-item-row:hover {
      background: var(--dsw-alias-interactive-bg-hover, rgba(127,127,127,0.08)) !important;
    }
    .codex-sync-open-cfg {
      transition: background 0.15s ease, border-color 0.15s ease, color 0.15s ease, transform 0.1s ease !important;
    }
    .codex-sync-open-cfg:hover {
      background: var(--dsw-alias-interactive-bg-hover, rgba(127,127,127,0.14)) !important;
      border-color: var(--dsw-alias-border-l2, rgba(127,127,127,0.36)) !important;
      color: var(--dsw-alias-label-primary) !important;
      transform: scale(1.05);
    }
    .codex-sync-pill-btn {
      transition: background 0.15s ease, border-color 0.15s ease, color 0.15s ease !important;
    }
    .codex-sync-pill-btn:hover {
      background: var(--dsw-alias-interactive-bg-hover, rgba(127,127,127,0.18)) !important;
      color: var(--dsw-alias-label-primary) !important;
    }
    .codex-sync-back {
      transition: background 0.15s ease, transform 0.1s ease, color 0.15s ease !important;
    }
    .codex-sync-back:hover {
      background: var(--dsw-alias-interactive-bg-hover, rgba(127,127,127,0.12)) !important;
      color: var(--dsw-alias-label-primary) !important;
      transform: translateX(-1px);
    }
    [data-codex-sync-trigger] {
      pointer-events: auto !important;
    }
    .codex-sync-trigger-wide {
      transition: background-color 0.15s ease, color 0.15s ease, border-color 0.15s ease, box-shadow 0.15s ease !important;
      color: var(--dsw-alias-label-secondary) !important;
    }
    .codex-sync-trigger-wide:hover {
      background: var(--dsw-alias-interactive-bg-hover, rgba(127,127,127,0.14)) !important;
      color: var(--dsw-alias-label-primary) !important;
    }
    .codex-sync-trigger-rail {
      transition: background-color 0.15s ease, color 0.15s ease, border-color 0.15s ease, box-shadow 0.15s ease !important;
      animation: codex-sync-rail-fade-in 160ms ease-out both;
      color: var(--dsw-alias-label-secondary, var(--dsw-text-secondary, currentColor)) !important;
    }
    @keyframes codex-sync-rail-fade-in {
      from { opacity: 0; }
      to { opacity: 1; }
    }
    .codex-sync-trigger-rail:hover {
      background: var(--dsw-alias-interactive-bg-hover, rgba(127,127,127,0.14)) !important;
      color: var(--dsw-alias-label-primary) !important;
    }

    /* Maid-atelier (深海女仆工坊) skin integration: exact native rail icon button style */
    body[data-dsh-maid-atelier] [data-codex-sync-trigger] {
      color: #dfbf7c !important;
    }
    body[data-dsh-maid-atelier] [data-codex-sync-trigger]:is(:hover, :focus-visible, [aria-expanded="true"]) {
      border-color: rgba(225, 191, 124, 0.68) !important;
      color: #fff1ce !important;
      background: rgba(87, 117, 190, 0.28) !important;
      outline: none !important;
      box-shadow: none !important;
    }
    body[data-dsh-maid-atelier] [data-codex-sync-trigger][data-mode="rail"] {
      width: 38px !important;
      min-width: 38px !important;
      height: 38px !important;
      border: 1px solid transparent !important;
      border-radius: 50% !important;
      background: transparent !important;
      box-shadow: none !important;
      color: #dfbf7c !important;
    }
    body[data-dsh-maid-atelier] [data-codex-sync-trigger][data-mode="wide"] {
      color: #dfbf7c !important;
    }
    body[data-dsh-maid-atelier] [data-codex-sync-trigger][data-mode="wide"]:is(:hover, :focus-visible, [aria-expanded="true"]) {
      border-color: rgba(225, 191, 124, 0.68) !important;
      color: #fff1ce !important;
      background: rgba(87, 117, 190, 0.28) !important;
      outline: none !important;
      box-shadow: none !important;
    }
    .codex-sections-panel {
      height: 100%;
      overflow: auto;
      padding: 18px 20px 28px;
      color: var(--dsw-alias-label-primary);
      font-size: 13px;
      box-sizing: border-box;
    }
    .codex-sections-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      margin-bottom: 14px;
    }
    .codex-sections-title {
      font-size: 18px;
      font-weight: 650;
    }
    .codex-sections-sub {
      margin-top: 3px;
      font-size: 11px;
      color: var(--dsw-alias-label-secondary);
    }
    .codex-sections-group {
      margin: 12px 0 6px;
      font-size: 11px;
      font-weight: 600;
      letter-spacing: .04em;
      text-transform: uppercase;
      color: var(--dsw-alias-label-tertiary, var(--dsw-alias-label-secondary));
    }
    .codex-sections-section,
    .codex-sections-project {
      border: 1px solid var(--dsw-alias-border-l2, rgba(127,127,127,.25));
      border-radius: 8px;
      margin: 6px 0;
      overflow: hidden;
    }
    .codex-sections-rowhead {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 8px 10px;
      cursor: pointer;
      background: var(--dsw-alias-bg-layer-1, transparent);
      user-select: none;
    }
    .codex-sections-rowhead:hover {
      background: var(--dsw-alias-interactive-bg-hover, rgba(127,127,127,.08));
    }
    .codex-sections-caret {
      width: 14px;
      color: var(--dsw-alias-label-tertiary, var(--dsw-alias-label-secondary));
      font-size: 10px;
    }
    .codex-sections-name {
      flex: 1 1 auto;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      font-weight: 600;
    }
    .codex-sections-count {
      flex: none;
      font-size: 11px;
      color: var(--dsw-alias-label-secondary);
    }
    .codex-sections-session {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 5px 10px 5px 30px;
      cursor: pointer;
      border-top: 1px solid var(--dsw-alias-border-l1, rgba(127,127,127,.12));
    }
    .codex-sections-session:hover {
      background: var(--dsw-alias-interactive-bg-hover, rgba(127,127,127,.08));
    }
    .codex-sections-session-title {
      flex: 1 1 auto;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .codex-sections-badge {
      flex: none;
      font-size: 10px;
      padding: 1px 6px;
      border-radius: 999px;
      border: 1px solid var(--dsw-alias-border-l2, rgba(127,127,127,.25));
      color: var(--dsw-alias-label-secondary);
    }
    .codex-sections-badge.imported {
      color: var(--dsw-alias-state-success-primary, #22c55e);
    }
    .codex-sections-btn {
      border: 1px solid var(--dsw-alias-border-l2, rgba(127,127,127,.25));
      background: transparent;
      color: var(--dsw-alias-label-primary);
      border-radius: 6px;
      padding: 4px 10px;
      font: inherit;
      font-size: 12px;
      cursor: pointer;
    }
    .codex-sections-btn:hover {
      background: var(--dsw-alias-interactive-bg-hover, rgba(127,127,127,.08));
    }
    .codex-sections-empty {
      padding: 24px 0;
      color: var(--dsw-alias-label-secondary);
    }
    .codex-sidebar-sections {
      padding: 4px 8px 10px;
      color: var(--dsw-alias-label-primary);
      font-family: inherit;
      font-size: 14px;
      line-height: 20px;
    }
    .codex-sidebar-sections-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 4px 6px 6px;
      color: var(--dsw-alias-label-secondary);
      font-size: 14px;
      font-weight: 500;
      letter-spacing: 0;
      text-transform: none;
      font-family: inherit;
    }
    .codex-sidebar-sections-refresh {
      border: none;
      background: transparent;
      color: inherit;
      cursor: pointer;
      font-size: 12px;
      padding: 0 4px;
      line-height: 1;
    }
    .codex-sidebar-sections-refresh:hover {
      color: var(--dsw-alias-label-primary);
    }
    .codex-sidebar-sections-row {
      display: flex;
      align-items: center;
      gap: 6px;
      padding: 0 8px;
      height: 32px;
      line-height: 20px;
      box-sizing: border-box;
      border-radius: 6px;
      cursor: pointer;
      line-height: 1.45;
    }
    .codex-sidebar-sections-row:hover {
      background: var(--dsw-alias-interactive-bg-hover, rgba(127,127,127,.08));
    }
    .codex-sidebar-sections-caret {
      width: 12px;
      flex: none;
      font-size: 10px;
      color: var(--dsw-alias-label-tertiary, var(--dsw-alias-label-secondary));
    }
    .codex-sidebar-sections-name {
      flex: 1 1 auto;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .codex-sidebar-sections-count {
      flex: none;
      color: var(--dsw-alias-label-secondary);
      font-size: 10.5px;
    }
    .codex-sidebar-sections-project {
      padding: 4px 6px 2px 26px;
      color: var(--dsw-alias-label-secondary);
      font-size: 10.5px;
      font-weight: 600;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .codex-sidebar-sections-session {
      display: flex;
      align-items: center;
      gap: 6px;
      padding: 0 8px 0 26px;
      height: 32px;
      line-height: 20px;
      box-sizing: border-box;
      border-radius: 6px;
      cursor: pointer;
      line-height: 1.4;
    }
    .codex-sidebar-sections-session:hover {
      background: var(--dsw-alias-interactive-bg-hover, rgba(127,127,127,.08));
    }
    .codex-sidebar-sections-session-title {
      flex: 1 1 auto;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      font-family: inherit;
      font-size: 14px;
      line-height: 20px;
    }
    .codex-sidebar-sections-mark {
      flex: none;
      color: var(--dsw-alias-label-tertiary, var(--dsw-alias-label-secondary));
      font-size: 11px;
      line-height: 1;
      opacity: .8;
    }
    .codex-imported-mark {
      display: inline-flex;
      align-items: center;
      flex: none;
      color: var(--dsw-alias-label-tertiary, var(--dsw-alias-label-secondary));
      font-size: 10px;
      line-height: 1;
      opacity: .75;
    }
    .codex-sidebar-sections-badge {
      flex: none;
      font-size: 9.5px;
      color: var(--dsw-alias-label-tertiary, var(--dsw-alias-label-secondary));
      border: 1px solid var(--dsw-alias-border-l2, rgba(127,127,127,.25));
      border-radius: 999px;
      padding: 0 4px;
      line-height: 1.5;
    }
    .codex-sidebar-sections-badge.imported {
      color: var(--dsw-alias-state-success-primary, #22c55e);
    }
    .codex-sidebar-sections-empty {
      padding: 4px 6px 6px 26px;
      color: var(--dsw-alias-label-secondary);
      font-size: 11px;
    }
  `
  if (isNew) document.head.appendChild(style)
}

/* --- SVG Icons --- */
const svgIcon = (children, viewBox = "0 0 24 24", size = 13, style = {}) => h('svg', {
  width: size,
  height: size,
  viewBox,
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: '2',
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  style: Object.assign({ flexShrink: 0, display: 'inline-block', verticalAlign: 'middle' }, style)
}, children)

const Icons = {
  codex: (size = 16) => h('svg', {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'currentColor',
    fillRule: 'evenodd',
    style: { flexShrink: 0, display: 'inline-block', verticalAlign: 'middle' },
  }, h('path', {
    clipRule: 'evenodd',
    d: 'M8.086.457a6.105 6.105 0 013.046-.415c1.333.153 2.521.72 3.564 1.7a.117.117 0 00.107.029c1.408-.346 2.762-.224 4.061.366l.063.03.154.076c1.357.703 2.33 1.77 2.918 3.198.278.679.418 1.388.421 2.126a5.655 5.655 0 01-.18 1.631.167.167 0 00.04.155 5.982 5.982 0 011.578 2.891c.385 1.901-.01 3.615-1.183 5.14l-.182.22a6.063 6.063 0 01-2.934 1.851.162.162 0 00-.108.102c-.255.736-.511 1.364-.987 1.992-1.199 1.582-2.962 2.462-4.948 2.451-1.583-.008-2.986-.587-4.21-1.736a.145.145 0 00-.14-.032c-.518.167-1.04.191-1.604.185a5.924 5.924 0 01-2.595-.622 6.058 6.058 0 01-2.146-1.781c-.203-.269-.404-.522-.551-.821a7.74 7.74 0 01-.495-1.283 6.11 6.11 0 01-.017-3.064.166.166 0 00.008-.074.115.115 0 00-.037-.064 5.958 5.958 0 01-1.38-2.202 5.196 5.196 0 01-.333-1.589 6.915 6.915 0 01.188-2.132c.45-1.484 1.309-2.648 2.577-3.493.282-.188.55-.334.802-.438.286-.12.573-.22.861-.304a.129.129 0 00.087-.087A6.016 6.016 0 015.635 2.31C6.315 1.464 7.132.846 8.086.457zm-.804 7.85a.848.848 0 00-1.473.842l1.694 2.965-1.688 2.848a.849.849 0 001.46.864l1.94-3.272a.849.849 0 00.007-.854l-1.94-3.393zm5.446 6.24a.849.849 0 000 1.695h4.848a.849.849 0 000-1.696h-4.848z',
  })),
  sync: () => svgIcon([
    h('path', { key: 1, d: 'M21.5 2v6h-6' }),
    h('path', { key: 2, d: 'M21.34 15.57a10 10 0 1 1-.57-8.38l5.67-5.67' })
  ], '0 0 24 24', 12),
  import: () => svgIcon([
    h('path', { key: 1, d: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4' }),
    h('polyline', { key: 2, points: '7 10 12 15 17 10' }),
    h('line', { key: 3, x1: '12', y1: '15', x2: '12', y2: '3' })
  ], '0 0 24 24', 13),
  export: () => svgIcon([
    h('path', { key: 1, d: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4' }),
    h('polyline', { key: 2, points: '17 8 12 3 7 8' }),
    h('line', { key: 3, x1: '12', y1: '3', x2: '12', y2: '15' })
  ], '0 0 24 24', 13),
  status: () => svgIcon([
    h('rect', { key: 1, x: '2', y: '2', width: '20', height: '8', rx: '2', ry: '2' }),
    h('rect', { key: 2, x: '2', y: '14', width: '20', height: '8', rx: '2', ry: '2' }),
    h('line', { key: 3, x1: '6', y1: '6', x2: '6.01', y2: '6' }),
    h('line', { key: 4, x1: '6', y1: '18', x2: '6.01', y2: '18' })
  ], '0 0 24 24', 13),
  refresh: () => svgIcon([
    h('polyline', { key: 1, points: '23 4 23 10 17 10' }),
    h('polyline', { key: 2, points: '1 20 1 14 7 14' }),
    h('path', { key: 3, d: 'M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15' })
  ], '0 0 24 24', 13),
  globe: () => svgIcon([
    h('circle', { key: 1, cx: '12', cy: '12', r: '10' }),
    h('line', { key: 2, x1: '2', y1: '12', x2: '22', y2: '12' }),
    h('path', { key: 3, d: 'M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z' })
  ], '0 0 24 24', 13),
  info: () => svgIcon([
    h('circle', { key: 1, cx: '12', cy: '12', r: '10' }),
    h('line', { key: 2, x1: '12', y1: '16', x2: '12', y2: '12' }),
    h('line', { key: 3, x1: '12', y1: '8', x2: '12.01', y2: '8' })
  ], '0 0 24 24', 12),
  search: () => svgIcon([
    h('circle', { key: 1, cx: '11', cy: '11', r: '7' }),
    h('line', { key: 2, x1: '21', y1: '21', x2: '16.2', y2: '16.2' })
  ], '0 0 24 24', 13),
  folder: () => svgIcon([
    h('path', { key: 1, d: 'M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z' })
  ], '0 0 24 24', 13),
  folderOpen: () => svgIcon([
    h('path', { key: 1, d: 'm6 14 1.5-6.5A2 2 0 0 1 9.4 6H20a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3.9a2 2 0 0 1 1.7.9l.8 1.2A2 2 0 0 0 12.1 6H19a2 2 0 0 1 2 2' })
  ], '0 0 24 24', 13),
  chat: () => svgIcon([
    h('path', { key: 1, d: 'M7.9 20A9 9 0 1 0 4 16.1L2 22Z' })
  ], '0 0 24 24', 12),
  chevronRight: () => svgIcon([
    h('polyline', { key: 1, points: '9 18 15 12 9 6' })
  ], '0 0 24 24', 11),
  chevronDown: () => svgIcon([
    h('polyline', { key: 1, points: '6 9 12 15 18 9' })
  ], '0 0 24 24', 11),
  checkCircle: () => svgIcon([
    h('path', { key: 1, d: 'M22 11.08V12a10 10 0 1 1-5.93-9.14' }),
    h('polyline', { key: 2, points: '22 4 12 14.01 9 11.01' })
  ], '0 0 24 24', 28, { color: 'var(--dsw-alias-state-success-primary, #22c55e)' }),
  sparkles: () => svgIcon([
    h('path', { key: 1, d: 'm12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3z' }),
    h('path', { key: 2, d: 'M19 3v4' }),
    h('path', { key: 3, d: 'M21 5h-4' }),
  ], '0 0 24 24', 14),
  server: () => svgIcon([
    h('rect', { key: 1, x: '2', y: '2', width: '20', height: '8', rx: '2', ry: '2' }),
    h('rect', { key: 2, x: '2', y: '14', width: '20', height: '8', rx: '2', ry: '2' }),
    h('line', { key: 3, x1: '6', y1: '6', x2: '6.01', y2: '6' }),
    h('line', { key: 4, x1: '6', y1: '18', x2: '6.01', y2: '18' }),
  ], '0 0 24 24', 14),
  arrowLeft: () => svgIcon([
    h('line', { key: 1, x1: '19', y1: '12', x2: '5', y2: '12' }),
    h('polyline', { key: 2, points: '12 19 5 12 12 5' }),
  ], '0 0 24 24', 13),
  externalLink: () => svgIcon([
    h('path', { key: 1, d: 'M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6' }),
    h('polyline', { key: 2, points: '15 3 21 3 21 9' }),
    h('line', { key: 3, x1: '10', y1: '14', x2: '21', y2: '3' }),
  ], '0 0 24 24', 11),
  lock: () => svgIcon([
    h('rect', { key: 1, x: '3', y: '11', width: '18', height: '11', rx: '2', ry: '2' }),
    h('path', { key: 2, d: 'M7 11V7a5 5 0 0 1 10 0v4' }),
  ], '0 0 24 24', 11),
  clear: () => svgIcon([
    h('line', { key: 1, x1: '18', y1: '6', x2: '6', y2: '18' }),
    h('line', { key: 2, x1: '6', y1: '6', x2: '18', y2: '18' })
  ], '0 0 24 24', 10),
}

/** Theme-adaptive styles: full integration with DSH `--dsw-alias-*` design system. */
const styles = {
  wrapper: {
    position: 'relative',
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    userSelect: 'none',
  },
  triggerBtn: {
    position: 'relative',
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: '32px',
    height: '32px',
    borderRadius: '50%',
    border: 'none',
    background: 'transparent',
    color: 'var(--dsw-alias-label-secondary, var(--dsw-text-secondary, currentColor))',
    cursor: 'pointer',
    padding: 0,
    transition: 'background-color 0.15s cubic-bezier(0.4, 0, 0.2, 1), color 0.15s cubic-bezier(0.4, 0, 0.2, 1)',
  },
  triggerBtnHover: {
    background: 'var(--dsw-alias-interactive-bg-hover, var(--dsw-surface-hover, rgba(127,127,127,0.12)))',
    color: 'var(--dsw-alias-label-primary, var(--dsw-text-primary, currentColor))',
  },
  triggerBtnActive: {
    background: 'var(--dsw-alias-interactive-bg-active, var(--dsw-surface-active, rgba(127,127,127,0.18)))',
    color: 'var(--dsw-alias-label-primary, var(--dsw-text-primary, currentColor))',
  },
  busy: { opacity: 0.6, cursor: 'progress' },
  menu: {
    position: 'absolute',
    left: '0',
    bottom: 'calc(100% + 8px)',
    minWidth: '260px',
    zIndex: 1000,
    border: '1px solid var(--dsw-alias-border-l2, var(--dsw-border-subtle, rgba(127,127,127,0.22)))',
    borderRadius: '10px',
    background: 'var(--dsw-alias-bg-layer-2, var(--dsw-surface, #ffffff))',
    backdropFilter: 'blur(16px)',
    WebkitBackdropFilter: 'blur(16px)',
    boxShadow: '0 12px 36px rgba(0,0,0,0.22), 0 2px 8px rgba(0,0,0,0.08)',
    padding: '6px',
    fontSize: '12px',
    color: 'var(--dsw-alias-label-primary, var(--dsw-text-primary, currentColor))',
  },
  sectionTitle: {
    padding: '6px 8px 3px',
    color: 'var(--dsw-alias-label-tertiary, var(--dsw-text-tertiary, #8e8e93))',
    fontSize: '10px',
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: '0.06em',
  },
  divider: {
    height: '1px',
    margin: '4px 6px',
    background: 'var(--dsw-alias-border-l1, var(--dsw-border-subtle, rgba(127,127,127,0.14)))',
  },
  rowWrap: {
    position: 'relative',
    width: '100%',
    margin: '1px 0',
  },
  item: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'flex-start',
    gap: '7px',
    width: '100%',
    padding: '6px 8px',
    border: 'none',
    borderRadius: '6px',
    background: 'transparent',
    color: 'var(--dsw-alias-label-primary, var(--dsw-text-primary, currentColor))',
    fontSize: '12px',
    textAlign: 'left',
    cursor: 'pointer',
    whiteSpace: 'nowrap',
    transition: 'background 0.12s ease, color 0.12s ease',
  },
  itemHover: {
    background: 'var(--dsw-alias-interactive-bg-hover, var(--dsw-surface-hover, rgba(127,127,127,0.12)))',
  },
  rowLabel: {
    color: 'var(--dsw-alias-label-primary, var(--dsw-text-primary, currentColor))',
    fontWeight: '400',
  },
  infoIconWrapper: {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: '16px',
    height: '16px',
    color: 'var(--dsw-alias-label-tertiary, var(--dsw-text-tertiary, #999))',
    borderRadius: '50%',
    cursor: 'help',
    transition: 'color 0.15s ease',
  },
  spacer: { flex: '1 1 auto' },
  switchTrack: {
    position: 'relative',
    display: 'inline-flex',
    alignItems: 'center',
    width: '28px',
    height: '16px',
    borderRadius: '999px',
    flexShrink: 0,
    transition: 'background-color 0.2s cubic-bezier(0.4, 0, 0.2, 1)',
  },
  switchThumb: {
    position: 'absolute',
    width: '12px',
    height: '12px',
    borderRadius: '50%',
    backgroundColor: '#ffffff',
    boxShadow: '0 1px 3px rgba(0,0,0,0.3)',
    transition: 'left 0.2s cubic-bezier(0.4, 0, 0.2, 1)',
  },
  tagPill: {
    fontSize: '11px',
    fontWeight: '500',
    padding: '2px 7px',
    borderRadius: '6px',
    background: 'var(--dsw-alias-bg-module-platform, rgba(127,127,127,0.12))',
    color: 'var(--dsw-alias-label-secondary, var(--dsw-text-secondary, #888))',
  },
  tooltip: {
    position: 'absolute',
    left: '6px',
    right: '6px',
    top: 'calc(100% + 2px)',
    zIndex: 1300,
    padding: '7px 10px',
    borderRadius: '8px',
    // Same contrast pair as the menu (layer + primary label). Do not use
    // --dsw-alias-label-primary-inverted: in dark theme it is a dark color
    // and becomes unreadable on a dark tooltip/menu surface.
    background: 'var(--dsw-alias-bg-layer-3, var(--dsw-alias-bg-layer-2))',
    border: '1px solid var(--dsw-alias-border-l2)',
    boxShadow: '0 8px 24px var(--dsw-alias-bg-mask-1, rgba(0,0,0,0.28))',
    color: 'var(--dsw-alias-label-primary)',
    fontSize: '11px',
    lineHeight: '1.45',
    whiteSpace: 'normal',
    wordBreak: 'break-word',
    pointerEvents: 'none',
  },
  overlay: {
    position: 'fixed',
    inset: 0,
    zIndex: 2000,
    background: 'var(--dsw-alias-bg-mask-1, rgba(0,0,0,0.45))',
    backdropFilter: 'blur(8px)',
    WebkitBackdropFilter: 'blur(8px)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    padding: '20px',
  },
  dialog: {
    width: 'min(640px, 95vw)',
    maxHeight: 'min(78vh, 680px)',
    display: 'flex',
    flexDirection: 'column',
    borderRadius: '14px',
    background: 'var(--dsw-alias-bg-layer-2, var(--dsw-surface, #fff))',
    border: '1px solid var(--dsw-alias-border-l2, rgba(127,127,127,0.22))',
    boxShadow: '0 24px 64px -12px var(--dsw-alias-bg-mask-1, rgba(0,0,0,0.4)), 0 4px 16px rgba(0,0,0,0.1)',
    color: 'var(--dsw-alias-label-primary)',
    overflow: 'hidden',
  },
  settingsDialog: {
    width: 'min(580px, 95vw)',
    maxHeight: 'min(86vh, 740px)',
    display: 'flex',
    flexDirection: 'column',
    borderRadius: '16px',
    background: 'var(--dsw-alias-bg-layer-2, var(--dsw-surface, #1e1e20))',
    border: '1px solid var(--dsw-alias-border-l2, rgba(127,127,127,0.22))',
    boxShadow: '0 24px 64px -12px var(--dsw-alias-bg-mask-1, rgba(0,0,0,0.5)), 0 4px 20px rgba(0,0,0,0.15)',
    color: 'var(--dsw-alias-label-primary)',
    overflow: 'hidden',
  },
  dialogHead: {
    display: 'flex',
    alignItems: 'center',
    gap: '10px',
    padding: '13px 16px',
    background: 'var(--dsw-alias-bg-layer-3, rgba(127,127,127,0.04))',
    borderBottom: '1px solid var(--dsw-alias-border-l1, rgba(127,127,127,0.14))',
  },
  backBtn: {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: '26px',
    height: '26px',
    border: '1px solid var(--dsw-alias-border-l1, rgba(127,127,127,0.18))',
    borderRadius: '7px',
    background: 'var(--dsw-alias-bg-layer-1, rgba(127,127,127,0.06))',
    color: 'var(--dsw-alias-label-secondary, currentColor)',
    cursor: 'pointer',
    padding: 0,
    flex: '0 0 auto',
  },
  subpageBody: {
    padding: '14px 18px 16px',
    display: 'flex',
    flexDirection: 'column',
    gap: '12px',
    overflowY: 'auto',
  },
  settingDesc: {
    fontSize: '11px',
    lineHeight: 1.45,
    color: 'var(--dsw-alias-label-tertiary, var(--dsw-text-secondary, rgba(255,255,255,0.55)))',
    marginTop: '2px',
    whiteSpace: 'normal',
    wordBreak: 'break-word',
  },
  openCfgBtn: {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: '22px',
    height: '22px',
    border: '1px solid var(--dsw-alias-border-l1, rgba(127,127,127,0.22))',
    borderRadius: '6px',
    background: 'var(--dsw-alias-bg-layer-2, rgba(127,127,127,0.08))',
    color: 'var(--dsw-alias-label-secondary, currentColor)',
    cursor: 'pointer',
    padding: 0,
    flex: '0 0 auto',
  },
  searchWrap: {
    position: 'relative',
    display: 'flex',
    alignItems: 'center',
    flex: '1 1 auto',
    minWidth: 0,
  },
  searchIcon: {
    position: 'absolute',
    left: '9px',
    color: 'var(--dsw-alias-label-tertiary)',
    pointerEvents: 'none',
    display: 'flex',
    alignItems: 'center',
  },
  search: {
    width: '100%',
    height: '32px',
    padding: '0 26px 0 28px',
    borderRadius: '8px',
    border: '1px solid var(--dsw-alias-border-l2, rgba(127,127,127,0.24))',
    background: 'var(--dsw-alias-bg-layer-1, rgba(127,127,127,0.06))',
    color: 'var(--dsw-alias-label-primary)',
    fontSize: '12px',
    outline: 'none',
    transition: 'border-color 0.15s ease, box-shadow 0.15s ease',
  },
  searchClear: {
    position: 'absolute',
    right: '6px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: '18px',
    height: '18px',
    padding: 0,
    border: 'none',
    borderRadius: '50%',
    background: 'transparent',
    color: 'var(--dsw-alias-label-tertiary)',
    cursor: 'pointer',
  },
  filterBtn: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '6px',
    flexShrink: 0,
    height: '30px',
    padding: '0 10px',
    borderRadius: '7px',
    border: '1px solid var(--dsw-alias-border-l2, rgba(127,127,127,0.24))',
    background: 'transparent',
    color: 'var(--dsw-alias-label-secondary)',
    fontSize: '12px',
    fontWeight: '500',
    cursor: 'pointer',
    whiteSpace: 'nowrap',
    transition: 'background-color 0.15s ease, color 0.15s ease, border-color 0.15s ease, box-shadow 0.15s ease',
  },
  dialogBody: {
    flex: '1 1 auto',
    overflowY: 'auto',
    overflowX: 'hidden',
    padding: '8px 12px 12px',
    boxSizing: 'border-box',
    width: '100%',
  },
  dialogFoot: {
    display: 'flex',
    justifyContent: 'flex-end',
    gap: '8px',
    padding: '11px 14px',
    background: 'var(--dsw-alias-bg-layer-3, rgba(127,127,127,0.03))',
    borderTop: '1px solid var(--dsw-alias-border-l1, rgba(127,127,127,0.14))',
    boxSizing: 'border-box',
  },
  ghostBtn: {
    height: '30px',
    padding: '0 14px',
    borderRadius: '7px',
    border: '1px solid var(--dsw-alias-border-l2, rgba(127,127,127,0.24))',
    background: 'transparent',
    color: 'var(--dsw-alias-label-primary)',
    fontSize: '12px',
    fontWeight: '500',
    cursor: 'pointer',
    transition: 'background 0.15s ease, border-color 0.15s ease',
  },
  primaryBtn: {
    height: '30px',
    padding: '0 16px',
    borderRadius: '7px',
    border: 'none',
    background: 'var(--dsw-alias-button-info-fill, var(--dsw-static-deepseek-500, #4176e6))',
    boxShadow: '0 2px 8px var(--dsw-alias-bg-mask-1, rgba(65,118,230,0.28))',
    color: '#fff',
    fontSize: '12px',
    fontWeight: '600',
    cursor: 'pointer',
    transition: 'transform 0.1s ease, opacity 0.15s ease, box-shadow 0.15s ease',
  },
  treeRow: {
    display: 'flex',
    alignItems: 'center',
    gap: '7px',
    width: '100%',
    maxWidth: '100%',
    minWidth: 0,
    boxSizing: 'border-box',
    padding: '6px 8px',
    margin: '1px 0',
    border: 'none',
    borderRadius: '7px',
    background: 'transparent',
    color: 'inherit',
    fontSize: '12px',
    textAlign: 'left',
    transition: 'background 0.12s ease',
    overflow: 'hidden',
  },
  muted: { opacity: 0.5 },
  tagsContainer: {
    marginLeft: 'auto',
    display: 'inline-flex',
    alignItems: 'center',
    gap: '6px',
    flexShrink: 0,
    paddingLeft: '10px',
  },
  projectCount: {
    fontSize: '10px',
    fontWeight: '600',
    padding: '1px 6px',
    borderRadius: '10px',
    background: 'var(--dsw-alias-bg-layer-1, rgba(127,127,127,0.12))',
    color: 'var(--dsw-alias-label-tertiary)',
    marginLeft: 'auto',
    flexShrink: 0,
    whiteSpace: 'nowrap',
  },
  updatedTag: {
    display: 'inline-flex',
    alignItems: 'center',
    fontSize: '10px',
    fontWeight: '600',
    padding: '1px 6px',
    borderRadius: '4px',
    background: 'rgba(34,197,94,0.14)',
    border: '1px solid rgba(34,197,94,0.28)',
    color: 'var(--dsw-alias-state-success-primary, #22c55e)',
    flexShrink: 0,
    whiteSpace: 'nowrap',
  },
  importedTag: {
    display: 'inline-flex',
    alignItems: 'center',
    fontSize: '10px',
    padding: '1px 6px',
    borderRadius: '4px',
    background: 'var(--dsw-alias-bg-layer-1, rgba(127,127,127,0.08))',
    color: 'var(--dsw-alias-label-tertiary)',
    flexShrink: 0,
    whiteSpace: 'nowrap',
  },
  modalCloseBtn: {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: '24px',
    height: '24px',
    padding: 0,
    border: 'none',
    borderRadius: '6px',
    background: 'transparent',
    color: 'var(--dsw-alias-label-tertiary, var(--dsw-text-tertiary, #999))',
    cursor: 'pointer',
    transition: 'background 0.15s ease, color 0.15s ease',
  },
  modalSection: {
    display: 'flex',
    flexDirection: 'column',
    gap: '8px',
  },
  modalSectionTitle: {
    color: 'var(--dsw-alias-label-tertiary, var(--dsw-text-tertiary, #8e8e93))',
    fontSize: '11px',
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: '0.05em',
    paddingLeft: '2px',
  },
  actionGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(2, 1fr)',
    gap: '9px',
  },
  actionCard: {
    display: 'flex',
    alignItems: 'center',
    gap: '10px',
    padding: '10px 13px',
    borderRadius: '10px',
    border: '1px solid var(--dsw-alias-border-l1, rgba(127,127,127,0.18))',
    background: 'var(--dsw-alias-bg-layer-1, rgba(127,127,127,0.04))',
    boxShadow: '0 1px 2px rgba(0,0,0,0.05)',
    color: 'var(--dsw-alias-label-primary, var(--dsw-text-primary, currentColor))',
    fontSize: '12.5px',
    fontWeight: '500',
    textAlign: 'left',
    cursor: 'pointer',
    position: 'relative',
  },
  actionCardHover: {
    background: 'var(--dsw-alias-interactive-bg-hover, rgba(127,127,127,0.12))',
    borderColor: 'var(--dsw-alias-border-l2, rgba(127,127,127,0.28))',
  },
  actionCardIcon: {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: '26px',
    height: '26px',
    borderRadius: '7px',
    background: 'var(--dsw-alias-bg-layer-2, rgba(127,127,127,0.08))',
    border: '1px solid var(--dsw-alias-border-l1, rgba(127,127,127,0.12))',
    color: 'var(--dsw-alias-label-secondary, var(--dsw-text-secondary, #888))',
    flexShrink: 0,
  },
  actionCardLabel: {
    flex: '1 1 auto',
    minWidth: 0,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
    letterSpacing: '-0.01em',
  },
  settingsGroup: {
    borderRadius: '10px',
    border: '1px solid var(--dsw-alias-border-l1, rgba(127,127,127,0.16))',
    background: 'var(--dsw-alias-bg-layer-1, rgba(127,127,127,0.04))',
    overflow: 'visible',
    position: 'relative',
  },
  itemListPanel: {
    borderTop: '1px solid var(--dsw-alias-border-l1, rgba(127,127,127,0.10))',
    padding: '8px 10px 10px',
    display: 'flex',
    flexDirection: 'column',
    gap: '2px',
    maxHeight: '260px',
    overflowY: 'auto',
  },
  itemToolbar: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    paddingBottom: '8px',
    position: 'sticky',
    top: '-8px',
    background: 'var(--dsw-alias-bg-layer-2, var(--dsw-surface, #1e1e20))',
    zIndex: 1,
  },
  itemToolbarBtn: {
    border: '1px solid var(--dsw-alias-border-l1, rgba(127,127,127,0.20))',
    background: 'var(--dsw-alias-bg-layer-1, rgba(127,127,127,0.08))',
    color: 'var(--dsw-alias-label-secondary, currentColor)',
    fontSize: '11px',
    fontWeight: '500',
    cursor: 'pointer',
    padding: '3px 8px',
    borderRadius: '6px',
  },
  itemName: {
    fontSize: '12px',
    fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
    color: 'var(--dsw-alias-label-primary)',
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
  },
  itemRow: {
    display: 'flex',
    alignItems: 'center',
    gap: '9px',
    padding: '6px 8px',
    borderRadius: '7px',
    cursor: 'default',
  },
  itemRowDisabled: {
    opacity: 0.45,
  },
  itemBadge: {
    fontSize: '10.5px',
    fontWeight: '500',
    padding: '2px 7px',
    borderRadius: '999px',
    border: '1px solid var(--dsw-alias-border-l1, rgba(127,127,127,0.20))',
    background: 'var(--dsw-alias-bg-layer-3, rgba(127,127,127,0.10))',
    color: 'var(--dsw-alias-label-secondary)',
    whiteSpace: 'nowrap',
  },
  chevron: {
    transition: 'transform 0.15s ease',
    display: 'inline-flex',
    color: 'var(--dsw-alias-label-secondary)',
  },
  settingRow: {
    position: 'relative',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: '10px 14px',
    cursor: 'pointer',
    userSelect: 'none',
    transition: 'background 0.12s ease',
  },
  settingRowFull: {
    position: 'relative',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: '12px',
    padding: '10px 14px',
    cursor: 'default',
    userSelect: 'none',
    transition: 'background 0.12s ease',
  },
  settingRowBorder: {
    borderBottom: '1px solid var(--dsw-alias-border-l1, rgba(127,127,127,0.10))',
  },
  settingRowHover: {
    background: 'var(--dsw-alias-interactive-bg-hover, rgba(127,127,127,0.08))',
  },
  settingName: {
    fontSize: '12.5px',
    fontWeight: '500',
    color: 'var(--dsw-alias-label-primary, var(--dsw-text-primary, currentColor))',
  },
  repairHint: {
    display: 'flex',
    alignItems: 'flex-start',
    gap: '8px',
    padding: '9px 12px',
    borderRadius: '10px',
    background: 'var(--dsw-alias-bg-layer-2, rgba(127,127,127,0.08))',
    border: '1px solid var(--dsw-alias-border-l1, rgba(127,127,127,0.22))',
    borderLeft: '2px solid var(--dsw-alias-state-warning-primary, #f59e0b)',
    color: 'var(--dsw-alias-label-secondary, var(--dsw-text-secondary, #b8b8bc))',
    fontSize: '11px',
    lineHeight: '1.5',
    textAlign: 'left',
  },
  repairHintTitle: {
    fontWeight: '600',
    color: 'var(--dsw-alias-label-primary, var(--dsw-text-primary, #ffffff))',
    marginBottom: '2px',
  },
  repairHintCode: {
    fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
    fontSize: '10.5px',
    padding: '1px 5px',
    borderRadius: '4px',
    background: 'var(--dsw-alias-bg-layer-3, rgba(127,127,127,0.15))',
    border: '1px solid var(--dsw-alias-border-l1, rgba(127,127,127,0.25))',
    whiteSpace: 'nowrap',
  },
  modalTooltip: {
    position: 'absolute',
    left: '8px',
    right: '8px',
    top: 'calc(100% + 2px)',
    zIndex: 1000,
    padding: '8px 12px',
    borderRadius: '8px',
    background: 'var(--dsw-alias-bg-layer-3, var(--dsw-surface, #252526))',
    border: '1px solid var(--dsw-alias-border-l2, rgba(127,127,127,0.3))',
    boxShadow: '0 8px 24px rgba(0,0,0,0.3)',
    color: 'var(--dsw-alias-label-primary, #ffffff)',
    fontSize: '11px',
    lineHeight: '1.45',
    whiteSpace: 'normal',
    wordBreak: 'break-word',
    pointerEvents: 'none',
  },
}

/** Settings exposed as on/off switches, in display order. */
// Feature switches shown in the main settings page. enableSkills/mcpMirror
// live inside their manager subpages (master switch at the top), not here.
const SETTING_KEYS = ['enableImport', 'autoImport', 'enableInstructions', 'enableConfig']

/** Per-action explainers shown by the ⓘ icon (bilingual). */
const ACTION_INFO = {
  importNow: {
    zh: '从 Codex 扫描并导入项目历史对话到 DSH，完整保留推理与工具调用轨迹，支持断点续聊与增量追加。',
    en: 'Scan and import project chat histories from Codex into DSH, preserving reasoning and tool calls for seamless continuation.',
  },
  exportNow: {
    zh: '将当前 DSH 会话导出为全新的 Codex 对话副本（无法直接覆盖原对话）。若该项目仅在 DSH 中存在，只需在 Codex 内手动打开/创建同路径项目，即可正常识别与导入。',
    en: 'Exports current DSH chats as new Codex conversation copies (cannot overwrite original threads). For projects that only exist in DSH, simply create or open a project with the same directory in Codex to import and view them.',
  },
  status: {
    zh: '查看 MCP 镜像状态：检查从 ~/.codex/config.toml 镜像的各 MCP 服务器连接状态与诊断原因。',
    en: 'Show MCP mirror status: inspect connection health and diagnosis for servers mirrored from ~/.codex/config.toml.',
  },
  refresh: {
    zh: '重新从宿主机读取所有同步开关与配置的最新真实值并刷新界面。',
    en: 'Re-sync all switch states and configuration values from the host.',
  },
}

/** Per-setting explainers shown by the ⓘ icon (bilingual). */
const SETTING_INFO = {
  enableImport: {
    zh: '控制是否在 DSH 中注册 /import-codex、/export-codex 等命令以及导入/导出界面。开启后可进行对话迁移与导出。',
    en: 'Enables /import-codex and /export-codex command family and GUI pickers for session migration.',
  },
  autoImport: {
    zh: '每次启动 DSH 的首个会话时，自动在后台静默扫描 ~/.codex/sessions 并增量同步最新的 Codex 对话。',
    en: 'Automatically and silently scan ~/.codex/sessions to incrementally import new chats at startup.',
  },
  enableInstructions: {
    zh: '把 ~/.codex/instructions.md 或 AGENTS.md 注入系统提示词，让 DSH 遵循 Codex 的全局规范与人设要求。',
    en: 'Injects ~/.codex/instructions.md or AGENTS.md into the system prompt to follow Codex guidelines.',
  },
  enableConfig: {
    zh: '读取 ~/.codex/config.toml 的模型参数与推理配置摘要，作为上下文参考信息注入给 DSH 模型。',
    en: 'Injects a summary of ~/.codex/config.toml model and reasoning settings into prompt context.',
  },
  enableSkills: {
    zh: '将 ~/.codex/skills/*/SKILL.md 挂载为 DSH 原生技能。改动本地技能文件后下次调用即时生效，无需重启。',
    en: 'Live-mounts ~/.codex/skills as native DSH skills with zero-restart auto-reload on file edits.',
  },
  mcpMirror: {
    zh: '自动监听 ~/.codex/config.toml 的 [mcp_servers.*] 并动态镜像到 DSH 供工具调用，支持实时热启停。',
    en: 'Auto-mirrors [mcp_servers.*] from ~/.codex/config.toml into DSH with live watching and hot reloads.',
  },
}

/** Language choice: default English; 'zh' when the user switched once. */
const LANG_KEY = 'codex-sync.lang'
function readLang() {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem(LANG_KEY) === 'zh' ? 'zh' : 'en'
  } catch { return 'en' }
}
function writeLang(lang) {
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(LANG_KEY, lang)
  } catch { /* no storage: session-local language */ }
}

/** Labels for the chosen UI language (default English). */
function labels(lang) {
  return lang === 'zh'
    ? {
        button: '同步设置',
        settingsModalTitle: 'Codex 同步设置',
        actions: '操作',
        importNow: '从 Codex 导入',
        exportNow: '导出到 Codex',
        status: '查看镜像状态',
        statusTitle: 'MCP 镜像状态',
        close: '关闭',
        switches: '功能开关',
        refresh: '刷新状态',
        language: '语言',
        langBadge: '简体中文',
        on: '开',
        off: '关',
        unknown: '？',
        noSession: '当前没有会话',
        commandMissing: '命令未找到',
        done: '完成',
        settingNames: {
          enableImport: '导入命令',
          autoImport: '自动导入',
          enableInstructions: '指令注入',
          enableConfig: '配置摘要',
          enableSkills: '技能注册',
          mcpMirror: 'MCP 镜像',
        },
        selectAllShort: '全选',
        deselectAllShort: '全不选',
        defaultSyncLabel: '新项目默认同步',
        itemsEmpty: '暂无可列项',
        itemBadgeMounted: '已挂载',
        itemBadgeFailed: '失败',
        itemBadgeUserOff: '已关闭',
        itemBadgeDenied: '系统强制排除',
        itemBadgeOverrideDefault: '跟随默认',
        expandHint: (n) => `${n} 项`,
        back: '返回',
        skillsPageTitle: '技能管理',
        mcpsPageTitle: 'MCP 管理',
        searchItems: '搜索名称…',
        openCfgTitle: '打开配置文件/目录',
        openCfgFailed: '打开失败（文件不存在或系统不支持）',
        descEnableImport: '控制是否注册 /import-codex、/export-codex 等命令与导入导出界面；关闭后对话迁移功能整体停用。',
        descAutoImport: '每次启动 DSH 首个会话时自动增量扫描并导入 Codex 新对话，无需手动操作。',
        descInstructions: '将 ~/.codex/instructions.md 或 AGENTS.md 注入 DSH 系统提示词，让两侧遵循同一套规范。',
        descConfig: '读取 ~/.codex/config.toml 的模型与推理配置摘要注入上下文。',
        descSkills: '将 ~/.codex/skills 挂载为 DSH 原生技能，支持逐项开关与实时生效。',
        descMcpMirror: '监听 ~/.codex/config.toml 的 [mcp_servers.*] 并镜像到 DSH，支持逐项开关与热启停。',
        pickerTitle: '导入 Codex 会话',
        pickerTitleExport: '导出 DSH 会话到 Codex',
        confirmExportTitle: '确认导出',
        confirmExportBody: (count) => `即将导出 ${count} 个会话。由于插件无法覆盖或追加原 Codex 对话，导出将创建全新的 Codex 会话副本；子代理会话将作为独立会话导出，无法与父会话合并。导出的对话重启 Codex 可见。`,
        confirmExportBtn: '确认导出',
        selectAll: '全选',
        search: '搜索项目或对话标题',
        hideSub: '过滤子代理',
        fromCodex: '来自 Codex',
        cancel: '取消',
        importN: '导入',
        exportN: '导出',
        exportedOk: '已写出 Codex 会话',
        exportHint: '导出完成。对话重启 Codex 可见。',
        loading: '正在读取…',
        empty: '没有可处理的会话',
        imported: '已导入',
        updated: '有更新',
        tagDshUpdated: 'DSH 已续聊',
        tagCodexUnchanged: 'Codex · 未更新',
        tagCodexSourceMissing: 'Codex · 源缺失',
        tagNotInCodex: 'Codex 无此项目',
        tagSubagent: '子代理',
        tipDshUpdated: '导出将创建新的 Codex 副本，不会覆盖原对话',
        tipNotInCodex: '该项目尚未在 Codex 中建立。请先在 Codex 中创建/打开该项目后再导出对话。',
        tipSubagent: '作为子代理展示仅用于归类组织；勾选后将作为独立 Codex 会话导出，不会与父会话合并',
        error: '无法读取目录。请完全退出并重新启动 dsh web（只刷新页面不够，后台插件不会更新）。',
        importedOk: '导入完成',
        reloadHint: '正在刷新页面，新对话会出现在会话列表里（不用重启 dsh）。点「稍后」可取消自动刷新。',
        reloadNow: '立即刷新',
        reloadLater: '稍后',
        repairHintTitle: '导入对话报错？',
        repairHintBody: '若导入的对话在切换模型或压缩时报「token meter / no matching step/start event」等错误，可在任意新对话中执行 /repair-sessions --fix 一键修复（自动备份 .bak）。',
      }
    : {
        button: 'Sync',
        settingsModalTitle: 'Codex Sync Settings',
        actions: 'Actions',
        importNow: 'Import from Codex',
        exportNow: 'Export to Codex',
        status: 'Mirror status',
        statusTitle: 'MCP Mirror Status',
        close: 'Close',
        switches: 'Features',
        refresh: 'Refresh states',
        language: 'Language',
        langBadge: 'English',
        on: 'on',
        off: 'off',
        unknown: '?',
        noSession: 'no active session',
        commandMissing: 'command not found',
        done: 'Done',
        settingNames: {
          enableImport: 'Import commands',
          autoImport: 'Auto import',
          enableInstructions: 'Instructions',
          enableConfig: 'Config summary',
          enableSkills: 'Skills',
          mcpMirror: 'MCP mirror',
        },
        selectAllShort: 'All on',
        deselectAllShort: 'All off',
        defaultSyncLabel: 'Sync new items by default',
        itemsEmpty: 'No items found',
        itemBadgeMounted: 'mounted',
        itemBadgeFailed: 'failed',
        itemBadgeUserOff: 'off',
        itemBadgeDenied: 'system denied',
        itemBadgeOverrideDefault: 'default',
        expandHint: (n) => `${n}`,
        back: 'Back',
        skillsPageTitle: 'Skill Manager',
        mcpsPageTitle: 'MCP Manager',
        searchItems: 'Search by name…',
        openCfgTitle: 'Open config file / folder',
        openCfgFailed: 'Failed to open (missing or unsupported)',
        descEnableImport: 'Registers /import-codex, /export-codex commands and the migration UI; disabling stops all chat migration.',
        descAutoImport: 'Incrementally scans and imports new Codex chats at every DSH startup session.',
        descInstructions: 'Injects ~/.codex/instructions.md or AGENTS.md into the system prompt so both sides follow the same rules.',
        descConfig: 'Injects a summary of model & reasoning settings from ~/.codex/config.toml.',
        descSkills: 'Mounts ~/.codex/skills as native DSH skills with per-item switches and live reload.',
        descMcpMirror: 'Mirrors [mcp_servers.*] from ~/.codex/config.toml with per-item switches and hot start/stop.',
        pickerTitle: 'Import Codex sessions',
        pickerTitleExport: 'Export DSH sessions to Codex',
        confirmExportTitle: 'Confirm export',
        confirmExportBody: (count) => `About to export ${count} session(s). Because the plugin cannot overwrite or append to original Codex threads, exporting will create new, independent Codex conversation copies; subagents will export separately and cannot merge into parent sessions. Exported conversations will be visible after restarting Codex.`,
        confirmExportBtn: 'Confirm export',
        selectAll: 'Select all',
        search: 'Search projects or titles',
        hideSub: 'Hide sub-agents',
        fromCodex: 'From Codex',
        cancel: 'Cancel',
        importN: 'Import',
        exportN: 'Export',
        exportedOk: 'Wrote Codex sessions',
        exportHint: 'Export complete. Conversations will be visible after restarting Codex.',
        loading: 'Reading sessions…',
        empty: 'Nothing to display',
        imported: 'imported',
        updated: 'updated',
        tagDshUpdated: 'Updated in DSH',
        tagCodexUnchanged: 'Codex · unchanged',
        tagCodexSourceMissing: 'Codex · source missing',
        tagNotInCodex: 'Not in Codex',
        tagSubagent: 'Sub-agent',
        tipDshUpdated: 'Export creates a new Codex copy and does not overwrite original',
        tipNotInCodex: 'This workspace is not recognized in Codex. Open or create this project in Codex first before exporting chats.',
        tipSubagent: 'Shown nested for organization; selected child exports separately, not merged.',
        error: 'Could not load catalog. Fully quit and restart dsh web (a page refresh does not reload the host plugin).',
        importedOk: 'Import finished',
        reloadHint: 'Reloading so new chats show up in the session list (no dsh restart). Tap Later to cancel.',
        reloadNow: 'Reload now',
        reloadLater: 'Later',
        repairHintTitle: 'Imported chats erroring?',
        repairHintBody: 'If an imported conversation fails with "token meter / no matching step/start event" on model switch or compaction, run /repair-sessions --fix in any new chat to repair in place (a .bak backup is kept automatically).',
      }
}

/** Success marker: set ONLY after settings actually populated badges. */
const SEEDED_KEY = 'codex-sync.seeded.v2'
function readSeeded() {
  try {
    if (typeof localStorage === 'undefined') return false
    if (localStorage.getItem('codex-sync.seeded') !== null) localStorage.removeItem('codex-sync.seeded')
    return localStorage.getItem(SEEDED_KEY) === '1'
  } catch { return false }
}
function writeSeeded() {
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(SEEDED_KEY, '1')
  } catch { /* no storage: retry next open */ }
}

const PREFIX = 'codex-sync.setting.'
function readBadge(key) {
  try {
    if (typeof localStorage === 'undefined') return undefined
    const v = localStorage.getItem(PREFIX + key)
    return v === 'on' ? true : v === 'off' ? false : undefined
  } catch { return undefined }
}
function writeBadge(key, on) {
  try {
    if (typeof localStorage === 'undefined') return
    localStorage.setItem(PREFIX + key, on ? 'on' : 'off')
  } catch { /* storage unavailable: badge stays session-local */ }
}

/** Parse `key=on` / `key=off` machine tokens from a command result. */
function parseStateLines(text) {
  const out = {}
  const re = /\b([A-Za-z]+)=(on|off)\b/g
  let m
  while ((m = re.exec(text ?? '')) !== null) {
    out[m[1]] = m[2] === 'on'
  }
  return out
}

function triState(selected, total) {
  if (total <= 0) return 'empty'
  if (selected <= 0) return 'empty'
  if (selected >= total) return 'checked'
  return 'partial'
}

function walkSessions(nodes, fn) {
  for (const n of nodes || []) {
    fn(n)
    walkSessions(n.children, fn)
  }
}

function isNodeSelectable(n, isExport) {
  if (isExport) {
    if (n.isCodexWorkspace === false) return false
    if (n.alreadyCodex || n.fromCodex) {
      return n.dshUpdated === true
    }
    return true
  }
  return !n.alreadyCodex && (!n.imported || n.stale) && n.ignored !== true
}

function collectSelectable(projects, isExport = false) {
  const ids = []
  for (const p of projects || []) {
    walkSessions(p.sessions, (n) => {
      if (isNodeSelectable(n, isExport)) ids.push(n.id)
    })
  }
  return ids
}

function filterCatalog(projects, query) {
  const q = String(query || '').trim().toLowerCase()
  if (!q) return projects
  const matchNode = (n) => {
    const self = String(n.title || '').toLowerCase().includes(q)
    const kids = (n.children || []).map(matchNode).filter(Boolean)
    if (!self && kids.length === 0) return null
    return Object.assign({}, n, { children: self ? (n.children || []) : kids })
  }
  const out = []
  for (const p of projects || []) {
    if (String(p.label || '').toLowerCase().includes(q)) {
      out.push(p)
      continue
    }
    const sessions = (p.sessions || []).map(matchNode).filter(Boolean)
    if (sessions.length) out.push(Object.assign({}, p, { sessions }))
  }
  return out
}

function TriBox({ state, disabled }) {
  const isChecked = state === 'checked'
  const isPartial = state === 'partial'
  const filled = isChecked || isPartial
  const bg = !filled ? 'transparent' : (disabled
    ? 'var(--dsw-alias-border-l2, rgba(127,127,127,0.24))'
    : 'var(--dsw-alias-state-success-primary, #22c55e)')
  const border = filled && !disabled
    ? '1px solid var(--dsw-alias-state-success-primary, #22c55e)'
    : '1px solid var(--dsw-alias-border-l3, rgba(127,127,127,0.36))'
  const iconColor = disabled ? 'var(--dsw-alias-label-tertiary, #888)' : '#ffffff'

  return h('span', {
    style: {
      width: '15px',
      height: '15px',
      flexShrink: 0,
      borderRadius: '4px',
      border,
      background: bg,
      display: 'inline-flex',
      alignItems: 'center',
      justifyContent: 'center',
      transition: 'background-color 0.12s ease, border-color 0.12s ease, box-shadow 0.12s ease, color 0.12s ease',
      boxShadow: filled && !disabled ? '0 1px 3px var(--dsw-alias-bg-mask-1, rgba(34,197,94,0.25))' : 'none',
    },
  },
    isChecked ? h('svg', {
      width: 10,
      height: 10,
      viewBox: '0 0 16 16',
      fill: 'none',
      stroke: iconColor,
      strokeWidth: '2.4',
      strokeLinecap: 'round',
      strokeLinejoin: 'round',
    }, h('polyline', { points: '3.5 8.5 6.5 11.5 12.5 4.5' }))
    : isPartial ? h('svg', {
      width: 10,
      height: 10,
      viewBox: '0 0 16 16',
      fill: 'none',
      stroke: iconColor,
      strokeWidth: '2.6',
      strokeLinecap: 'round',
    }, h('line', { x1: '3.5', y1: '8', x2: '12.5', y2: '8' }))
    : null
  )
}

function ImportPicker({ lang, runCommand, onClose, mode = 'import' }) {
  const t = labels(lang)
  const isExport = mode === 'export'
  const [hideSub, setHideSub] = useState(true)
  const [showCodex, setShowCodex] = useState(false)
  const [showArchived, setShowArchived] = useState(false)
  const [query, setQuery] = useState('')
  const [catalog, setCatalog] = useState(null)
  const [error, setError] = useState(null)
  const [selected, setSelected] = useState({})
  const [expanded, setExpanded] = useState({})
  const [expandedSessions, setExpandedSessions] = useState({})
  const [tab, setTab] = useState('projects')
  const [busy, setBusy] = useState(false)
  const [confirmingExport, setConfirmingExport] = useState(false)
  const [mergeConfirm, setMergeConfirm] = useState(null)
  const [done, setDone] = useState(false)
  const reloadTimer = useRef(null)

  const load = async (includeSubagents, includeCodex, includeArchived = false) => {
    setError(null)
    try {
      const url = isExport
        ? `/dsh-codex-sync/export-catalog?includeCodex=${includeCodex ? '1' : '0'}&includeSubagents=${includeSubagents ? '1' : '0'}`
        : `/dsh-codex-sync/catalog?includeSubagents=${includeSubagents ? '1' : '0'}&includeArchived=${includeArchived ? '1' : '0'}`
      const res = await fetch(url, { credentials: 'same-origin' })
      const data = await res.json().catch(() => null)
      if (!res.ok || !data || !Array.isArray(data.projects)) {
        throw new Error((data && data.error) || String(res.status))
      }
      setCatalog(data)
      const validSelectable = new Set(collectSelectable(data.projects, isExport))
      setSelected((prev) => {
        const next = {}
        for (const id of Object.keys(prev)) {
          if (prev[id] && validSelectable.has(id)) {
            next[id] = true
          }
        }
        return next
      })
    } catch (e) {
      setError(t.error)
    }
  }

  useEffect(() => { void load(!hideSub, showCodex, showArchived) }, [hideSub, showCodex, showArchived, isExport])

  const catalogProjects = catalog?.projects || []
  const sessionById = new Map()
  const addSession = (node) => {
    sessionById.set(node.id, node)
    for (const child of node.children || []) addSession(child)
  }
  for (const project of catalogProjects) for (const node of project.sessions || []) addSession(node)
  const sectionProjects = (catalog?.sections || []).map((section) => {
    const sessions = (section.sessionIds || []).map((id) => sessionById.get(id)).filter(Boolean)
    return {
      projectId: null,
      label: section.name || section.id,
      cwd: null,
      primaryRoot: null,
      roots: [],
      conflicts: [],
      ignored: false,
      sections: [section.name],
      sessions,
    }
  })
  // Export groups are keyed by cwd and carry no projectId. Export mode hides
  // the tabs, so it must consume the catalog directly instead of applying the
  // import-mode projectId filter.
  const tabProjects = isExport
    ? catalogProjects
    : tab === 'sections'
      ? sectionProjects
      : tab === 'standalone'
        ? catalogProjects.filter((p) => !p.projectId)
        : catalogProjects.filter((p) => p.projectId)
  const projects = filterCatalog(tabProjects, query)
  const selectable = collectSelectable(projects, isExport)
  const selectedCount = selectable.filter((id) => selected[id]).length
  const allState = triState(selectedCount, selectable.length)

  const toggleTree = (nodes, on) => {
    setSelected((prev) => {
      const next = Object.assign({}, prev)
      walkSessions(nodes, (n) => {
        if (isNodeSelectable(n, isExport)) next[n.id] = on
      })
      return next
    })
  }
  const toggleId = (id, on) => {
    setSelected((prev) => Object.assign({}, prev, { [id]: on }))
  }
  const toggleIgnore = async (kind, id, on) => {
    if (isExport) return
    try {
      await fetch('/dsh-codex-sync/ignore', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind, id: String(id ?? ''), value: on }),
        credentials: 'same-origin',
      })
    } catch { /* best-effort */ }
    void load(!hideSub, showCodex, showArchived)
  }

  const executeExport = async () => {
    const ids = selectable.filter((id) => selected[id])
    if (ids.length === 0 || busy) return
    setBusy(true)
    setError(null)
    try {
      const res = await fetch('/dsh-codex-sync/export', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids, dryRun: false }),
        credentials: 'same-origin',
      })
      const data = await res.json().catch(() => null)
      if (!res.ok || !data?.ok) {
        throw new Error(data?.error || String(res.status))
      }
      setBusy(false)
      setConfirmingExport(false)
      setDone(true)
    } catch (e) {
      if (typeof runCommand === 'function') {
        const result = await runCommand('/export-codex --ids ' + ids.join(','))
        setBusy(false)
        setConfirmingExport(false)
        if (result && result.ok === false) {
          setError(result.text || t.error)
          return
        }
        setDone(true)
      } else {
        setBusy(false)
        setConfirmingExport(false)
        setError(e?.message || t.error)
      }
    }
  }

  const executeImport = async (ids, confirmMergeProjects = []) => {
    if (ids.length === 0 || busy) return
    setBusy(true)
    setError(null)
    try {
      const res = await fetch('/dsh-codex-sync/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids, includeSubagents: !hideSub, includeArchived: showArchived, confirmMergeProjects }),
        credentials: 'same-origin',
      })
      const data = await res.json().catch(() => null)
      if (!res.ok || !data?.ok) {
        throw new Error(data?.error || String(res.status))
      }
      setBusy(false)
      setDone(true)
      reloadTimer.current = setTimeout(() => { window.location.reload() }, 2500)
    } catch (e) {
      if (typeof runCommand === 'function') {
        const result = await runCommand('/import-codex --ids ' + ids.join(',') + (hideSub ? '' : ' --include-subagents') + (showArchived ? ' --include-archived' : ''))
        setBusy(false)
        if (result && result.ok === false) {
          setError(result.text || t.error)
          return
        }
        setDone(true)
        reloadTimer.current = setTimeout(() => { window.location.reload() }, 2500)
      } else {
        setBusy(false)
        setError(e?.message || t.error)
      }
    }
  }

  const onConfirmClick = () => {
    const ids = selectable.filter((id) => selected[id])
    if (ids.length === 0 || busy) return
    if (isExport) {
      setConfirmingExport(true)
      return
    }
    const selectedSet = new Set(ids)
    const conflicting = (catalog?.projects || []).filter((p) => {
      const pids = collectSelectable([p], false)
      return pids.some((id) => selectedSet.has(id)) && (p.conflicts || []).length > 0
    })
    if (conflicting.length > 0) {
      setMergeConfirm({ stage: 1, ids, projects: conflicting })
      return
    }
    void executeImport(ids)
  }

  useEffect(() => () => {
    if (reloadTimer.current) clearTimeout(reloadTimer.current)
  }, [])

  const renderNodes = (nodes, depth) => nodes.map((n) => {
    const hasKids = (n.children || []).length > 0
    const open = expanded[n.id] === true
    const sessOpen = expandedSessions[n.id] === true
    const selfSelectable = isNodeSelectable(n, isExport)
    const kidSelectable = []
    walkSessions(n.children, (c) => {
      if (isNodeSelectable(c, isExport)) kidSelectable.push(c.id)
    })
    const totalSelectable = (selfSelectable ? 1 : 0) + kidSelectable.length
    const selfOn = selfSelectable && !!selected[n.id]
    const kidOn = kidSelectable.filter((id) => selected[id]).length
    const totalOn = (selfOn ? 1 : 0) + kidOn

    const locked = !selfSelectable
    let boxState
    if (totalSelectable === 0) {
      boxState = (!isExport && n.imported && !n.stale) ? 'checked' : 'empty'
    } else {
      boxState = triState(totalOn, totalSelectable)
    }
    const boxDisabled = totalSelectable === 0

    const isCodexOrigin = n.alreadyCodex || n.fromCodex
    const tags = []
    if (isExport) {
      if (isCodexOrigin) {
        if (n.dshUpdated) {
          tags.push(h('span', { key: 'status', style: styles.updatedTag, title: t.tipDshUpdated }, t.tagDshUpdated))
        } else if (n.sourceMissing) {
          tags.push(h('span', { key: 'status', style: styles.importedTag, title: t.tagCodexSourceMissing }, t.tagCodexSourceMissing))
        } else {
          tags.push(h('span', { key: 'status', style: styles.importedTag, title: t.tagCodexUnchanged }, t.tagCodexUnchanged))
        }
      }
      if (n.isSubagent) {
        tags.push(h('span', { key: 'sub', style: styles.importedTag, title: t.tipSubagent }, t.tagSubagent))
      }
    } else {
      if (n.alreadyCodex) {
        tags.push(h('span', { key: 'status', style: styles.importedTag }, 'Codex'))
      } else if (n.stale) {
        tags.push(h('span', { key: 'status', style: styles.updatedTag }, t.updated))
      } else if (n.imported) {
        tags.push(h('span', { key: 'status', style: styles.importedTag }, t.imported))
      }
      if (n.isSubagent) {
        tags.push(h('span', { key: 'sub', style: styles.importedTag, title: t.tagSubagent }, t.tagSubagent))
      }
    }

    const rowTooltip = (isExport && isCodexOrigin && n.dshUpdated)
      ? `${n.title} — ${t.tipDshUpdated}`
      : (isExport && n.isSubagent)
        ? `${n.title} — ${t.tipSubagent}`
        : n.title

    return h('div', { key: n.id, style: { width: '100%', maxWidth: '100%', boxSizing: 'border-box' } },
      h('div', {
        style: Object.assign({}, styles.treeRow, locked ? styles.muted : {}, { paddingLeft: 8 + depth * 16 }),
      },
        h('button', {
          type: 'button',
          style: { border: 'none', background: 'transparent', cursor: hasKids ? 'pointer' : 'default', color: 'var(--dsw-alias-label-tertiary)', width: 14, height: 14, padding: 0, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
          onClick: () => hasKids && setExpanded((p) => Object.assign({}, p, { [n.id]: !open })),
        }, hasKids ? (open ? Icons.chevronDown() : Icons.chevronRight()) : null),
        h('button', {
          type: 'button',
          disabled: boxDisabled,
          style: { border: 'none', background: 'transparent', padding: 0, cursor: boxDisabled ? 'default' : 'pointer', display: 'inline-flex', flexShrink: 0 },
          onClick: () => {
            if (boxDisabled) return
            const on = boxState !== 'checked'
            if (selfSelectable) toggleId(n.id, on)
            toggleTree(n.children, on)
          },
        }, h(TriBox, { state: boxState, disabled: boxDisabled })),
        h('span', { style: { color: 'var(--dsw-alias-label-tertiary)', display: 'inline-flex', alignItems: 'center', flexShrink: 0 } }, Icons.chat()),
        h('span', {
          style: { flex: '1 1 auto', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', cursor: hasKids ? 'pointer' : 'default' },
          title: rowTooltip,
          onClick: () => hasKids && setExpanded((p) => Object.assign({}, p, { [n.id]: !open })),
        }, n.summaryName || n.title),
        h('button', {
          type: 'button',
          title: t.tipSubagent,
          style: { border: 'none', background: 'transparent', padding: '0 2px', cursor: 'pointer', color: 'var(--dsw-alias-label-tertiary)', fontSize: '11px' },
          onClick: () => setExpandedSessions((prev) => Object.assign({}, prev, { [n.id]: !sessOpen })),
        }, sessOpen ? '▴' : '▾'),
        !isExport ? h('button', {
          type: 'button',
          title: n.ignored ? (lang === 'zh' ? '取消忽略' : 'Unignore') : (lang === 'zh' ? '忽略' : 'Ignore'),
          style: { border: 'none', background: 'transparent', padding: '0 2px', cursor: 'pointer', color: n.ignored ? 'var(--dsw-alias-state-error-primary)' : 'var(--dsw-alias-label-tertiary)', fontSize: '11px' },
          onClick: () => { void toggleIgnore('session', n.rawId || n.id.replace('codex-', ''), !n.ignored) },
        }, n.ignored ? '✗' : '✓') : null,
        tags.length > 0 ? h('div', { style: styles.tagsContainer }, tags) : null,
      ),
      sessOpen ? h('div', {
        style: {
          marginLeft: 8 + depth * 16,
          marginRight: 8,
          padding: '8px 10px',
          borderRadius: 8,
          background: 'var(--dsw-alias-bg-layer-2, rgba(127,127,127,.06))',
          border: '1px solid var(--dsw-alias-border-l1, rgba(127,127,127,.14))',
          fontSize: '12px',
          lineHeight: '1.6',
          color: 'var(--dsw-alias-label-secondary)',
          whiteSpace: 'pre-wrap',
        },
      },
        h('div', null, n.messageCount !== undefined ? `${lang === 'zh' ? '消息' : 'messages'}: ${n.messageCount}${n.model ? ` · ${n.model}` : ''}${n.tokensUsed !== null && n.tokensUsed !== undefined ? ` · ${lang === 'zh' ? 'tokens' : 'tokens'} ${n.tokensUsed}` : ''}` : ''),
        n.updatedAt ? h('div', null, `${lang === 'zh' ? '更新' : 'updated'}: ${new Date(n.updatedAt).toLocaleString()}`) : null,
        h(SessionDetail, { rawId: n.rawId, summaryBody: n.summaryBody, lang }),
      ) : null,
      open && hasKids ? renderNodes(n.children, depth + 1) : null,
    )
  })

  const body = error
    ? h('div', { style: { padding: '24px 16px', color: 'var(--dsw-alias-state-error-primary)', textAlign: 'center', fontSize: '13px' } }, error)
    : catalog === null
      ? h('div', { style: { padding: '32px 16px', color: 'var(--dsw-alias-label-tertiary)', textAlign: 'center', fontSize: '13px' } }, t.loading)
      : projects.length === 0
        ? h('div', { style: { padding: '32px 16px', color: 'var(--dsw-alias-label-tertiary)', textAlign: 'center', fontSize: '13px' } }, t.empty)
        : projects.map((p) => {
          const ids = collectSelectable([p], isExport)
          const projectSelectedCount = ids.filter((id) => selected[id]).length
          const st = ids.length === 0
            ? ((p.sessions || []).length ? (!isExport ? 'checked' : 'empty') : 'empty')
            : triState(projectSelectedCount, ids.length)
          const projectDisabled = ids.length === 0
          const open = expanded['p:' + (p.cwd || p.label)] === true
          return h('div', { key: p.cwd || p.label },
            h('div', { style: styles.treeRow },
              h('button', {
                type: 'button',
                style: { border: 'none', background: 'transparent', cursor: 'pointer', color: 'var(--dsw-alias-label-secondary)', width: 14, height: 14, padding: 0, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' },
                onClick: () => setExpanded((prev) => Object.assign({}, prev, { ['p:' + (p.cwd || p.label)]: !open })),
              }, open ? Icons.chevronDown() : Icons.chevronRight()),
              h('button', {
                type: 'button',
                disabled: projectDisabled,
                style: { border: 'none', background: 'transparent', padding: 0, cursor: projectDisabled ? 'default' : 'pointer', display: 'inline-flex' },
                onClick: () => {
                  if (projectDisabled) return
                  toggleTree(p.sessions, st !== 'checked')
                },
              }, h(TriBox, { state: st, disabled: projectDisabled })),
              h('span', { style: { color: 'var(--dsw-alias-label-secondary)', display: 'inline-flex', alignItems: 'center' } },
                open ? Icons.folderOpen() : Icons.folder()
              ),
              h('span', {
                style: { fontWeight: 600, flex: '1 1 auto', minWidth: 0, cursor: 'pointer', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
                title: p.cwd || '',
                onClick: () => setExpanded((prev) => Object.assign({}, prev, { ['p:' + (p.cwd || p.label)]: !open })),
              }, p.label),
              isExport && p.isCodexWorkspace === false ? h('span', { style: styles.importedTag, title: t.tipNotInCodex }, t.tagNotInCodex) : null,
              !isExport && p.projectId ? h('button', {
                type: 'button',
                title: p.ignored ? (lang === 'zh' ? '取消忽略' : 'Unignore') : (lang === 'zh' ? '忽略' : 'Ignore'),
                style: { border: 'none', background: 'transparent', padding: '0 2px', cursor: 'pointer', color: p.ignored ? 'var(--dsw-alias-state-error-primary)' : 'var(--dsw-alias-label-tertiary)', fontSize: '11px' },
                onClick: () => { void toggleIgnore('project', p.projectId, !p.ignored) },
              }, p.ignored ? '✗' : '✓') : null,
              h('span', { style: styles.projectCount }, (p.sessions || []).length),
            ),
            open ? renderNodes(p.sessions, 1) : null,
          )
        })

  if (done) {
    return h('div', { style: styles.overlay },
      h('div', { style: Object.assign({}, styles.dialog, { maxHeight: 'none', width: 'min(400px, 90vw)', textAlign: 'center', padding: '20px' }) },
        h('div', { style: { display: 'flex', justifyContent: 'center', marginBottom: '10px' } }, Icons.checkCircle()),
        h('div', { style: { fontSize: '15px', fontWeight: 600, color: 'var(--dsw-alias-label-primary)', marginBottom: '8px' } }, isExport ? t.exportedOk : t.importedOk),
        h('div', { style: { fontSize: '12px', color: 'var(--dsw-alias-label-secondary)', lineHeight: '1.5', marginBottom: '18px' } }, isExport ? t.exportHint : t.reloadHint),
        h('div', { style: { display: 'flex', justifyContent: 'center', gap: '10px' } },
          isExport
            ? h('button', { type: 'button', style: styles.primaryBtn, onClick: onClose }, t.done)
            : [
              h('button', { key: 'later', type: 'button', style: styles.ghostBtn, onClick: () => {
                if (reloadTimer.current) clearTimeout(reloadTimer.current)
                onClose()
              } }, t.reloadLater),
              h('button', {
                key: 'now',
                type: 'button',
                style: styles.primaryBtn,
                onClick: () => { window.location.reload() },
              }, t.reloadNow),
            ],
        ),
      ),
    )
  }

  if (mergeConfirm) {
    const zh = lang === 'zh'
    const projects = mergeConfirm.projects || []
    const lines = []
    for (const p of projects) {
      for (const c of p.conflicts || []) {
        lines.push(`${p.label} → ${c.title} (${c.path}) [${(c.reasons || []).join(', ')}]`)
      }
    }
    return h('div', {
      style: styles.overlay,
      onMouseDown: (e) => { if (e.target === e.currentTarget && !busy) setMergeConfirm(null) },
    },
      h('div', {
        style: Object.assign({}, styles.dialog, { maxHeight: 'none', width: 'min(500px, 92vw)', padding: '20px' }),
        onKeyDown: (e) => { if (e.key === 'Escape' && !busy) setMergeConfirm(null) },
      },
        h('div', { style: { fontSize: '15px', fontWeight: 600, color: 'var(--dsw-alias-label-primary)', marginBottom: '10px' } },
          mergeConfirm.stage === 1 ? (zh ? '发现同名工作区 — 需要确认' : 'Existing workspace conflict — confirm') : (zh ? '再次确认合并工作区' : 'Confirm workspace merge again')),
        h('div', { style: { fontSize: '12px', color: 'var(--dsw-alias-label-secondary)', lineHeight: '1.6', marginBottom: '10px', whiteSpace: 'pre-wrap' } },
          mergeConfirm.stage === 1
            ? (zh ? '以下 Codex 项目会合并进 DSH 已有工作区（同名或同路径）。默认不合并。\n如需合并，需要二次确认；也可以仅导入会话而不合并工作区。\n\n' : 'These Codex projects conflict with existing DSH workspaces (same name/path). Nothing is merged by default. Merging requires a second confirmation; you can also import sessions without merging.\n\n') + lines.join('\n')
            : (zh ? '再次确认：将把以下项目的会话挂到已有工作区（不会移动或删除已有会话）：\n\n' : 'Confirm again: sessions from these projects will be attached to the existing workspaces (existing sessions are not moved or deleted):\n\n') + lines.join('\n'),
        ),
        h('div', { style: { display: 'flex', justifyContent: 'flex-end', gap: '8px', flexWrap: 'wrap' } },
          h('button', { type: 'button', style: styles.ghostBtn, disabled: busy, onClick: () => setMergeConfirm(null) }, zh ? '取消' : 'Cancel'),
          mergeConfirm.stage === 1 ? h('button', {
            type: 'button',
            style: styles.ghostBtn,
            disabled: busy,
            onClick: () => { const ids = mergeConfirm.ids; setMergeConfirm(null); void executeImport(ids, []) },
          }, zh ? '仅导入，不合并' : 'Import without merging') : null,
          h('button', {
            type: 'button',
            style: Object.assign({}, styles.primaryBtn, busy ? { opacity: 0.5, cursor: 'not-allowed', boxShadow: 'none' } : {}),
            disabled: busy,
            onClick: () => {
              if (mergeConfirm.stage === 1) {
                setMergeConfirm({ ...mergeConfirm, stage: 2 })
                return
              }
              const ids = mergeConfirm.ids
              const projects = mergeConfirm.projects.map((p) => p.projectId).filter(Boolean)
              setMergeConfirm(null)
              void executeImport(ids, projects)
            },
          }, mergeConfirm.stage === 1 ? (zh ? '确认合并（下一步）' : 'Confirm merge (next)') : (zh ? '再次确认并合并' : 'Confirm merge again')),
        ),
      ),
    )
  }

  if (confirmingExport) {
    return h('div', {
      style: styles.overlay,
      onMouseDown: (e) => { if (e.target === e.currentTarget && !busy) setConfirmingExport(false) },
    },
      h('div', {
        style: Object.assign({}, styles.dialog, { maxHeight: 'none', width: 'min(440px, 90vw)', padding: '20px' }),
        onKeyDown: (e) => { if (e.key === 'Escape' && !busy) setConfirmingExport(false) },
      },
        h('div', { style: { fontSize: '15px', fontWeight: 600, color: 'var(--dsw-alias-label-primary)', marginBottom: '10px' } }, t.confirmExportTitle),
        h('div', { style: { fontSize: '12px', color: 'var(--dsw-alias-label-secondary)', lineHeight: '1.6', marginBottom: '18px' } },
          typeof t.confirmExportBody === 'function' ? t.confirmExportBody(selectedCount) : t.confirmExportBody
        ),
        h('div', { style: { display: 'flex', justifyContent: 'flex-end', gap: '8px' } },
          h('button', {
            type: 'button',
            style: styles.ghostBtn,
            disabled: busy,
            onClick: () => setConfirmingExport(false),
          }, t.cancel),
          h('button', {
            type: 'button',
            style: Object.assign({}, styles.primaryBtn, busy ? { opacity: 0.5, cursor: 'not-allowed', boxShadow: 'none' } : {}),
            disabled: busy,
            onClick: () => { void executeExport() },
          }, busy ? t.loading : t.confirmExportBtn),
        ),
      ),
    )
  }

  return h('div', {
    style: styles.overlay,
    onMouseDown: (e) => { if (e.target === e.currentTarget) onClose() },
  },
    h('div', {
      style: styles.dialog,
      onKeyDown: (e) => { if (e.key === 'Escape') onClose() },
    },
      h('div', { style: styles.dialogHead },
        h('button', {
          type: 'button',
          style: Object.assign({}, styles.filterBtn, { border: 'none', padding: '0 6px', background: 'transparent' }),
          onClick: () => {
            const on = allState !== 'checked'
            const next = Object.assign({}, selected)
            selectable.forEach((id) => { next[id] = on })
            setSelected(next)
          },
        }, h(TriBox, { state: allState }), h('span', { style: { marginLeft: '4px' } }, t.selectAll)),
        h('div', { style: styles.searchWrap },
          h('span', { style: styles.searchIcon }, Icons.search()),
          h('input', {
            style: styles.search,
            placeholder: t.search,
            value: query,
            onChange: (e) => setQuery(e.target.value),
          }),
          query.length > 0
            ? h('button', {
              type: 'button',
              style: styles.searchClear,
              title: 'Clear',
              onClick: () => setQuery(''),
            }, Icons.clear())
            : null,
        ),
        isExport ? h('button', {
          type: 'button',
          style: Object.assign({}, styles.filterBtn, showCodex ? { color: 'var(--dsw-alias-label-primary)', borderColor: 'var(--dsw-alias-border-l3)' } : {}),
          onClick: () => setShowCodex(!showCodex),
        },
          h('span', {
            style: {
              display: 'inline-block',
              width: '6px',
              height: '6px',
              borderRadius: '50%',
              backgroundColor: showCodex ? 'var(--dsw-alias-state-success-primary, #22c55e)' : 'var(--dsw-alias-border-l3, #888)',
            }
          }),
          t.fromCodex,
        ) : null,
        !isExport && tab === 'standalone' ? h('button', {
          type: 'button',
          style: Object.assign({}, styles.filterBtn, showArchived ? { color: 'var(--dsw-alias-label-primary)', borderColor: 'var(--dsw-alias-border-l3)' } : {}),
          onClick: () => setShowArchived(!showArchived),
        },
          h('span', {
            style: {
              display: 'inline-block',
              width: '6px',
              height: '6px',
              borderRadius: '50%',
              backgroundColor: showArchived ? 'var(--dsw-alias-state-success-primary, #22c55e)' : 'var(--dsw-alias-border-l3, #888)',
            }
          }),
          lang === 'zh' ? '包含归档' : 'Archived',
        ) : null,
        h('button', {
          type: 'button',
          style: Object.assign({}, styles.filterBtn, hideSub ? { color: 'var(--dsw-alias-label-primary)', borderColor: 'var(--dsw-alias-border-l3)' } : {}),
          onClick: () => setHideSub(!hideSub),
        },
          h('span', {
            style: {
              display: 'inline-block',
              width: '6px',
              height: '6px',
              borderRadius: '50%',
              backgroundColor: hideSub ? 'var(--dsw-alias-state-success-primary, #22c55e)' : 'var(--dsw-alias-border-l3, #888)',
            }
          }),
          t.hideSub,
        ),
      ),
      !isExport ? h('div', {
        style: { display: 'flex', gap: '6px', padding: '8px 18px 0', borderBottom: '1px solid var(--dsw-alias-border-l1, rgba(127,127,127,.14))' },
      },
        [['projects', lang === 'zh' ? '项目' : 'Projects'], ['sections', lang === 'zh' ? '分区' : 'Sections'], ['standalone', lang === 'zh' ? '单独会话' : 'Standalone']].map(([key, label]) => h('button', {
          key,
          type: 'button',
          style: {
            border: 'none',
            background: 'transparent',
            padding: '6px 8px',
            cursor: 'pointer',
            fontSize: '12px',
            color: tab === key ? 'var(--dsw-alias-label-primary)' : 'var(--dsw-alias-label-secondary)',
            borderBottom: tab === key ? '2px solid var(--dsw-alias-brand-primary, var(--dsw-alias-label-primary))' : '2px solid transparent',
          },
          onClick: () => setTab(key),
        }, label)),
      ) : null,
      !isExport && tab === 'sections' ? h('div', {
        style: { padding: '6px 18px 0', fontSize: '11px', color: 'var(--dsw-alias-label-tertiary)' },
      }, lang === 'zh' ? '以下为 Codex 源分区（供选择重新导入），不代表 DSH 当前已导入状态。' : 'Codex source sections for re-import selection; not the current DSH import state.') : null,
      h('div', { style: styles.dialogBody }, body),
      h('div', { style: styles.dialogFoot },
        h('button', { type: 'button', style: styles.ghostBtn, onClick: onClose }, t.cancel),
        h('button', {
          type: 'button',
          style: Object.assign({}, styles.primaryBtn, (busy || selectedCount === 0) ? { opacity: 0.5, cursor: 'not-allowed', boxShadow: 'none' } : {}),
          disabled: busy || selectedCount === 0,
          onClick: onConfirmClick,
        }, (isExport ? t.exportN : t.importN) + ' ' + selectedCount),
      ),
    ),
  )
}

function StatusModal({ lang, onClose }) {
  const t = labels(lang)
  const [loading, setLoading] = useState(true)
  const [statusText, setStatusText] = useState('')
  const [copied, setCopied] = useState(false)

  const fetchStatus = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch('/dsh-codex-sync/mcp-status', { credentials: 'same-origin' })
      const data = await res.json().catch(() => null)
      if (res.ok && data && data.text) {
        setStatusText(data.text + (data.autoImport !== undefined ? `\nautoImport: ${data.autoImport ? 'on' : 'off'}` : ''))
      } else {
        setStatusText(lang === 'zh' ? 'MCP 镜像未启用或服务离线' : 'MCP mirror not active or service offline')
      }
    } catch {
      setStatusText(lang === 'zh' ? '无法获取 MCP 状态' : 'Failed to fetch MCP status')
    } finally {
      setLoading(false)
    }
  }, [lang])

  useEffect(() => {
    void fetchStatus()
  }, [fetchStatus])

  const copyStatus = () => {
    if (!statusText) return
    try {
      if (navigator.clipboard) {
        navigator.clipboard.writeText(statusText).then(() => {
          setCopied(true)
          setTimeout(() => setCopied(false), 1500)
        })
      }
    } catch {}
  }

  return h('div', {
    style: styles.overlay,
    onMouseDown: (e) => { if (e.target === e.currentTarget) onClose() },
  },
    h('div', {
      style: Object.assign({}, styles.dialog, { maxWidth: '540px', width: '90vw' }),
      onKeyDown: (e) => { if (e.key === 'Escape') onClose() },
    },
      h('div', { style: styles.dialogHead },
        h('span', { style: { display: 'inline-flex', alignItems: 'center', gap: '8px', fontWeight: 600, fontSize: '14px', color: 'var(--dsw-alias-label-primary)' } },
          Icons.status(),
          lang === 'zh' ? 'MCP 镜像状态' : 'MCP Mirror Status'
        ),
        h('span', { style: styles.spacer }),
        h('button', {
          type: 'button',
          style: styles.modalCloseBtn,
          title: t.close,
          'aria-label': t.close,
          onClick: onClose,
        }, Icons.clear())
      ),
      h('div', { style: Object.assign({}, styles.dialogBody, { padding: '16px 18px', display: 'flex', flexDirection: 'column', gap: '12px' }) },
        loading
          ? h('div', { style: { padding: '32px 16px', color: 'var(--dsw-alias-label-tertiary)', textAlign: 'center', fontSize: '13px' } }, t.loading)
          : h('pre', {
            style: {
              margin: 0,
              padding: '14px',
              borderRadius: '8px',
              background: 'var(--dsw-alias-bg-layer-1, rgba(127,127,127,0.08))',
              border: '1px solid var(--dsw-alias-border-l1, rgba(127,127,127,0.16))',
              color: 'var(--dsw-alias-label-primary)',
              fontFamily: 'var(--dsw-font-mono, monospace)',
              fontSize: '12px',
              lineHeight: '1.6',
              whiteSpace: 'pre-wrap',
              wordBreak: 'break-word',
              maxHeight: '380px',
              overflowY: 'auto',
            }
          }, statusText)
      ),
      h('div', { style: styles.dialogFoot },
        h('button', {
          type: 'button',
          style: styles.ghostBtn,
          onClick: copyStatus,
          disabled: loading || !statusText,
        }, copied ? (lang === 'zh' ? '已复制 ✓' : 'Copied ✓') : (lang === 'zh' ? '复制文本' : 'Copy Text')),
        h('button', {
          type: 'button',
          style: styles.ghostBtn,
          onClick: fetchStatus,
          disabled: loading,
        }, lang === 'zh' ? '重新检测' : 'Re-check'),
        h('button', {
          type: 'button',
          style: styles.primaryBtn,
          onClick: onClose,
        }, t.done || t.close)
      )
    )
  )
}

function renderSwitch(isOn, t) {
  const bg = isOn === true
    ? 'var(--dsw-alias-state-success-primary, var(--dsw-static-green-500, #22c55e))'
    : isOn === false
      ? 'var(--dsw-alias-border-l3, rgba(127,127,127,0.28))'
      : 'var(--dsw-alias-border-l1, rgba(127,127,127,0.16))'
  return h('span', {
    style: Object.assign({}, styles.switchTrack, { backgroundColor: bg }),
    title: isOn === true ? t?.on : isOn === false ? t?.off : t?.unknown
  },
    h('span', {
      style: Object.assign({}, styles.switchThumb, {
        left: isOn === true ? '14px' : '2px',
        opacity: isOn === undefined ? 0.6 : 1,
      })
    })
  )
}

/** Ask the host to reveal a whitelisted config file/folder in Finder/editor. */
async function openConfigPath(target) {
  try {
    const res = await fetch('/dsh-codex-sync/open-path', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ target }),
      credentials: 'same-origin',
    })
    return res.ok
  } catch {
    return false
  }
}

/**
 * Second-level management page (inside the settings dialog): a location banner,
 * then a search box, then ItemSyncPanel. The feature master switch lives
 * OUTSIDE (on the manager button in the Actions grid).
 */
function ItemsManagerPage({ lang, kind, itemsData, itemsLoading, onToggleItem, onSetAll }) {
  const t = labels(lang)
  const [query, setQuery] = useState('')
  const group = itemsData?.[kind]
  const allItems = group?.items ?? {}
  const filteredItems = Object.fromEntries(
    Object.entries(allItems).filter(([name]) => name.toLowerCase().includes(query.trim().toLowerCase()))
  )
  if (itemsLoading && itemsData === null) {
    return h('div', { style: styles.subpageBody, className: 'codex-sync-subpage-animate' }, h('span', { style: styles.settingName }, t.loading))
  }
  const isSkill = kind === 'skill'
  const pathLabel = isSkill ? '~/.codex/skills' : '~/.codex/config.toml'

  return h('div', { style: styles.subpageBody, className: 'codex-sync-subpage-animate' },
    // Location / Config header banner
    h('div', {
      style: {
        display: 'flex',
        alignItems: 'center',
        gap: '10px',
        padding: '10px 13px',
        borderRadius: '10px',
        background: 'var(--dsw-alias-bg-layer-1, rgba(127,127,127,0.04))',
        border: '1px solid var(--dsw-alias-border-l1, rgba(127,127,127,0.16))',
      },
    },
      h('span', { style: { color: 'var(--dsw-alias-label-secondary)', display: 'inline-flex', flexShrink: 0 } },
        isSkill ? Icons.folderOpen(16) : Icons.server(16)
      ),
      h('div', { style: { flex: 1, minWidth: 0 } },
        h('div', {
          style: {
            fontSize: '12px',
            fontWeight: 600,
            color: 'var(--dsw-alias-label-primary)',
            fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
          },
        },
          pathLabel,
        ),
        h('div', { style: styles.settingDesc }, isSkill ? t.descSkills : t.descMcpMirror)
      ),
      configOpener(isSkill ? 'skills' : 'config', t)
    ),

    // Search bar with magnifier icon
    h('div', { style: styles.searchWrap },
      h('span', { style: styles.searchIcon }, Icons.search(13)),
      h('input', {
        type: 'search',
        placeholder: t.searchItems,
        value: query,
        onInput: (e) => setQuery(e.target.value),
        style: styles.search,
      })
    ),

    h(ItemSyncPanel, {
      lang,
      kind,
      items: filteredItems,
      groupDefault: group?.default !== false,
      mirrorStatus: itemsData?.mirrorStatus ?? null,
      hardDeny: itemsData?.hardDenyMcp ?? [],
      onToggleItem,
      onSetAll,
    })
  )
}

/** Small ↗ button that asks the host to open a whitelisted config target. */
function configOpener(target, t) {
  return h('button', {
    type: 'button',
    className: 'codex-sync-open-cfg',
    'data-codex-sync-open': target,
    style: styles.openCfgBtn,
    title: t.openCfgTitle,
    onClick: (e) => {
      e.stopPropagation()
      try { window.__dshCodexSyncOpenPath?.(target) } catch {}
    },
  }, Icons.externalLink(12))
}

/** One settings row with title, plain description, optional open-config icon and switch. */
function SettingRow({ lang, icon, nameKey, descKey, configTarget, isOn, tooltipId, setTooltipId, onToggleSetting, onOpenPath }) {
  const t = labels(lang)
  const info = SETTING_INFO[nameKey]?.[lang]
  return h('div', { className: 'codex-sync-row', style: styles.settingRowFull },
    h('div', { style: { display: 'flex', alignItems: 'center', gap: '6px', minWidth: 0 } },
      icon ? h('span', { style: { display: 'inline-flex', color: 'var(--dsw-alias-label-secondary)' } }, icon) : null,
      h('div', { style: { minWidth: 0 } },
        h('div', { style: styles.settingName }, t.settingNames[nameKey]),
        h('div', { style: styles.settingDesc }, t[descKey]),
        info ? h('span', {
          style: styles.infoIconWrapper,
          onMouseEnter: (e) => { e.stopPropagation(); setTooltipId(nameKey) },
          onMouseLeave: (e) => { e.stopPropagation(); setTooltipId(null) },
          onClick: (e) => { e.stopPropagation(); e.preventDefault() },
        }, Icons.info()) : null
      )
    ),
    h('span', { style: styles.spacer }),
    configTarget ? h('button', {
      type: 'button',
      className: 'codex-sync-open-cfg',
      style: styles.openCfgBtn,
      title: t.openCfgTitle,
      onClick: () => onOpenPath(configTarget),
    }, Icons.externalLink(12)) : null,
    renderSwitch(isOn, t),
    tooltipId === nameKey && info ? h('div', { style: styles.modalTooltip }, info) : null
  )
}

/**
 * Per-item sync panel shown under an expandable settings row.
 * kind: 'skill' | 'mcp'; data comes from GET /dsh-codex-sync/items.
 */
function ItemSyncPanel({ lang, kind, items, groupDefault, mirrorStatus, hardDeny, onToggleItem, onSetAll }) {
  const t = labels(lang)
  const names = Object.keys(items).sort((a, b) => a.localeCompare(b))
  if (names.length === 0) {
    return h('div', { style: styles.itemListPanel }, h('span', { style: Object.assign({}, styles.itemName, { color: 'var(--dsw-alias-label-tertiary)' }) }, t.itemsEmpty))
  }
  const statusByName = {}
  for (const s of mirrorStatus?.servers ?? []) statusByName[s.name] = s
  return h('div', { style: styles.itemListPanel },
    // Toolbar: select-all (left) + new-item default (right)
    h('div', { style: styles.itemToolbar },
      h('button', {
        type: 'button',
        className: 'codex-sync-pill-btn',
        style: styles.itemToolbarBtn,
        onClick: () => onSetAll(kind, true),
      }, t.selectAllShort),
      h('button', {
        type: 'button',
        className: 'codex-sync-pill-btn',
        style: styles.itemToolbarBtn,
        onClick: () => onSetAll(kind, false),
      }, t.deselectAllShort),
      h('span', { style: { flex: 1 } }),
      h('span', { style: { fontSize: '11px', color: 'var(--dsw-alias-label-secondary)', fontWeight: 500 } }, t.defaultSyncLabel),
      h('span', {
        style: { display: 'inline-flex', cursor: 'pointer', marginLeft: '6px' },
        onClick: () => onToggleItem('__default__', !groupDefault),
        role: 'switch',
        'aria-checked': groupDefault,
      }, renderSwitch(groupDefault === true, t))
    ),
    ...names.map((name) => {
      const entry = items[name] || { on: groupDefault, override: null }
      const denied = kind === 'mcp' && hardDeny.includes(name)
      const srv = kind === 'mcp' ? statusByName[name] : undefined
      let badge = null
      let dotColor = null
      if (denied) {
        badge = t.itemBadgeDenied
      } else if (srv?.reason === 'mounted') {
        badge = t.itemBadgeMounted
        dotColor = '#22c55e'
      } else if (srv?.reason === 'failed') {
        badge = t.itemBadgeFailed
        dotColor = '#ef4444'
      } else if (!entry.on && entry.override === false) {
        badge = t.itemBadgeUserOff
        dotColor = 'rgba(127,127,127,0.4)'
      } else if (entry.override === null) {
        badge = t.itemBadgeOverrideDefault
        dotColor = groupDefault ? '#22c55e' : 'rgba(127,127,127,0.4)'
      }
      return h('div', {
        key: name,
        className: 'codex-sync-item-row',
        'data-codex-sync-item': `${kind}:${name}`,
        style: Object.assign({}, styles.itemRow, denied ? styles.itemRowDisabled : {}),
      },
        // Leading indicator icon / dot
        denied
          ? h('span', { style: { display: 'inline-flex', color: 'var(--dsw-alias-label-tertiary)', flexShrink: 0 } }, Icons.lock(12))
          : dotColor
            ? h('span', {
                style: {
                  width: '6px',
                  height: '6px',
                  borderRadius: '50%',
                  backgroundColor: dotColor,
                  boxShadow: dotColor === '#22c55e' ? '0 0 6px rgba(34,197,94,0.6)' : 'none',
                  flexShrink: 0,
                }
              })
            : h('span', { style: { width: '6px', height: '6px', flexShrink: 0 } }),
        h('span', { style: Object.assign({}, styles.itemName, { flex: 1 }), title: name }, name),
        badge !== null
          ? h('span', { style: styles.itemBadge }, badge)
          : null,
        denied
          ? renderSwitch(false, t)
          : h('span', {
              style: { display: 'inline-flex', cursor: 'pointer' },
              onClick: () => onToggleItem(name, !entry.on),
              role: 'switch',
              'aria-checked': entry.on,
            }, renderSwitch(entry.on, t))
      )
    })
  )
}

function SyncSettingsModal({ lang, setLang, settings, toggleSetting, itemsData, itemsLoading, onToggleItem, onSetAll, onOpenImport, onOpenExport, onShowStatus, onOpenManage, onOpenPath, onRefresh, onClose }) {
  const t = labels(lang)
  // Second-level navigation: null = main page; 'skill' | 'mcp' = manager page.
  const [subpage, setSubpage] = useState(null)
  const [tooltipId, setTooltipId] = useState(null)
  const [refreshState, setRefreshState] = useState(null) // null | 'loading' | 'done'

  useEffect(() => {
    const onKey = (event) => {
      if (event.key === 'Escape') {
        if (subpage !== null) setSubpage(null)
        else onClose()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
    }
  }, [onClose, subpage])

  // Lazily load item data when entering a manager page.
  useEffect(() => {
    if (subpage !== null && typeof onOpenManage === 'function') onOpenManage()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subpage])

  // Expose the open-config handler for nested rows that reach it via the
  // configOpener helper (window.__dshCodexSyncOpenPath).
  useEffect(() => {
    if (typeof onOpenPath === 'function') {
      window.__dshCodexSyncOpenPath = onOpenPath
      return () => { try { delete window.__dshCodexSyncOpenPath } catch {} }
    }
  }, [onOpenPath])

  const handleRefreshClick = async () => {
    if (refreshState === 'loading') return
    setRefreshState('loading')
    try {
      if (typeof onRefresh === 'function') {
        await onRefresh()
      }
      setRefreshState('done')
      setTimeout(() => setRefreshState(null), 1800)
    } catch {
      setRefreshState(null)
    }
  }

  return h('div', {
    style: styles.overlay,
    onMouseDown: (e) => { if (e.target === e.currentTarget) onClose() },
  },
    h('div', {
      className: 'codex-sync-dialog-animate',
      style: styles.settingsDialog,
      onKeyDown: (e) => { if (e.key === 'Escape') onClose() },
    },
      // Header: (Back ← when in a subpage) Title + Close button (×)
      h('div', { style: styles.dialogHead },
        subpage !== null
          ? h('button', {
              type: 'button',
              className: 'codex-sync-back',
              'data-codex-sync-back': '',
              style: styles.backBtn,
              title: t.back,
              'aria-label': t.back,
              onClick: () => setSubpage(null),
            }, Icons.arrowLeft(14))
          : null,
        h('span', { style: { display: 'inline-flex', alignItems: 'center', gap: '8px', fontWeight: 600, fontSize: '14px', color: 'var(--dsw-alias-label-primary)' } },
          subpage === 'skill'
            ? t.skillsPageTitle
            : subpage === 'mcp'
              ? t.mcpsPageTitle
              : h(React.Fragment || 'span', null, Icons.codex(16), t.settingsModalTitle || (lang === 'zh' ? 'Codex 同步设置' : 'Codex Sync Settings'))
        ),
        h('span', { style: styles.spacer }),
        h('button', {
          type: 'button',
          style: styles.modalCloseBtn,
          title: t.close,
          'aria-label': t.close,
          onClick: onClose,
        }, Icons.clear())
      ),

      // Subpage body: skill / MCP manager replaces the whole main content.
      ...(subpage !== null
        ? [
            h('div', { key: 'sub', style: styles.subpageBody },
              h(ItemsManagerPage, {
                lang,
                kind: subpage,
                itemsData,
                itemsLoading,
                onToggleItem,
                onSetAll,
              })
            ),
          ]
        : [
      // Body: 3 Sections
      h('div', { key: 'main', style: Object.assign({}, styles.dialogBody, { padding: '16px 18px', display: 'flex', flexDirection: 'column', gap: '16px' }) },
        // Section 1: Actions. Row 1: import/export. Row 2: managers
        // (技能管理 / MCP 管理, gated by their master switch). Row 3: status/refresh.
        h('div', { style: styles.modalSection },
          h('div', { style: styles.modalSectionTitle }, t.actions),
          h('div', { style: styles.actionGrid },
            h('div', { style: { position: 'relative' } },
              h('button', {
                type: 'button',
                className: 'codex-sync-card',
                style: Object.assign({}, styles.actionCard, { width: '100%' }),
                onClick: onOpenImport,
              },
                h('span', { style: styles.actionCardIcon }, Icons.import(15)),
                h('span', { style: styles.actionCardLabel }, t.importNow),
                h('span', {
                  style: Object.assign({}, styles.infoIconWrapper, { marginLeft: 'auto' }),
                  onMouseEnter: (e) => { e.stopPropagation(); setTooltipId('action_import') },
                  onMouseLeave: (e) => { e.stopPropagation(); setTooltipId(null) },
                  onClick: (e) => { e.stopPropagation(); e.preventDefault() },
                }, Icons.info(12))
              ),
              tooltipId === 'action_import' && ACTION_INFO.importNow?.[lang]
                ? h('div', { style: Object.assign({}, styles.modalTooltip, { top: 'calc(100% + 4px)', left: '0', right: '0', zIndex: 1500 }) }, ACTION_INFO.importNow[lang])
                : null
            ),
            h('div', { style: { position: 'relative' } },
              h('button', {
                type: 'button',
                className: 'codex-sync-card',
                style: Object.assign({}, styles.actionCard, { width: '100%' }),
                onClick: onOpenExport,
              },
                h('span', { style: styles.actionCardIcon }, Icons.export(15)),
                h('span', { style: styles.actionCardLabel }, t.exportNow),
                h('span', {
                  style: Object.assign({}, styles.infoIconWrapper, { marginLeft: 'auto' }),
                  onMouseEnter: (e) => { e.stopPropagation(); setTooltipId('action_export') },
                  onMouseLeave: (e) => { e.stopPropagation(); setTooltipId(null) },
                  onClick: (e) => { e.stopPropagation(); e.preventDefault() },
                }, Icons.info(12))
              ),
              tooltipId === 'action_export' && ACTION_INFO.exportNow?.[lang]
                ? h('div', { style: Object.assign({}, styles.modalTooltip, { top: 'calc(100% + 4px)', left: '0', right: '0', zIndex: 1500 }) }, ACTION_INFO.exportNow[lang])
                : null
            ),
            // Manager buttons (row 2 of the grid): label + count badge + the
            // master switch rendered OUTSIDE, same visual as other switches.
            // Master off → button is disabled and cannot enter the subpage;
            // toggling the switch works regardless (it's on the switch itself).
            ...[['skill', 'enableSkills', Icons.sparkles(15), t.skillsPageTitle],
                ['mcp', 'mcpMirror', Icons.server(15), t.mcpsPageTitle]].map(([kindKey, masterKey, icon, title]) => {
              const masterOn = settings?.[masterKey] === true
              const count = itemsData
                ? Object.keys((kindKey === 'skill' ? itemsData.skills : itemsData.mcps)?.items ?? {}).length
                : null
              return h('div', { key: `mgr-${kindKey}`, style: { position: 'relative' } },
                h('button', {
                  type: 'button',
                  className: 'codex-sync-card',
                  style: Object.assign({}, styles.actionCard, { width: '100%' }, !masterOn ? { opacity: 0.5, cursor: 'not-allowed' } : {}),
                  onClick: () => { if (masterOn) setSubpage(kindKey) },
                },
                  h('span', { style: styles.actionCardIcon }, icon),
                  h('span', { style: Object.assign({}, styles.actionCardLabel, { flex: '0 1 auto' }) }, title),
                  h('span', { style: styles.spacer }),
                  typeof count === 'number' && count > 0
                    ? h('span', { style: Object.assign({}, styles.itemBadge, { marginRight: '8px' }) }, t.expandHint(count))
                    : null,
                  h('span', {
                    style: { display: 'inline-flex', cursor: 'pointer', flexShrink: 0 },
                    onClick: (e) => { e.stopPropagation(); toggleSetting(masterKey) },
                  }, renderSwitch(masterOn, t))
                )
              )
            }),

            h('div', { style: { position: 'relative' } },
              h('button', {
                type: 'button',
                className: 'codex-sync-card',
                style: Object.assign({}, styles.actionCard, { width: '100%' }),
                onClick: onShowStatus,
              },
                h('span', { style: styles.actionCardIcon }, Icons.status(15)),
                h('span', { style: styles.actionCardLabel }, t.status),
                h('span', {
                  style: Object.assign({}, styles.infoIconWrapper, { marginLeft: 'auto' }),
                  onMouseEnter: (e) => { e.stopPropagation(); setTooltipId('action_status') },
                  onMouseLeave: (e) => { e.stopPropagation(); setTooltipId(null) },
                  onClick: (e) => { e.stopPropagation(); e.preventDefault() },
                }, Icons.info(12))
              ),
              tooltipId === 'action_status' && ACTION_INFO.status?.[lang]
                ? h('div', { style: Object.assign({}, styles.modalTooltip, { top: 'calc(100% + 4px)', left: '0', right: '0', zIndex: 1500 }) }, ACTION_INFO.status[lang])
                : null
            ),
            h('div', { style: { position: 'relative' } },
              h('button', {
                type: 'button',
                className: 'codex-sync-card',
                style: Object.assign({}, styles.actionCard, { width: '100%' }, refreshState === 'done' ? { borderColor: 'rgba(34,197,94,0.4)', color: 'var(--dsw-alias-state-success-primary, #22c55e)' } : {}),
                onClick: handleRefreshClick,
              },
                h('span', { style: styles.actionCardIcon }, refreshState === 'done' ? Icons.checkCircle(15) : Icons.refresh(15)),
                h('span', { style: styles.actionCardLabel }, refreshState === 'done' ? (lang === 'zh' ? '已刷新 ✓' : 'Refreshed ✓') : (refreshState === 'loading' ? t.loading : t.refresh)),
                h('span', {
                  style: Object.assign({}, styles.infoIconWrapper, { marginLeft: 'auto' }),
                  onMouseEnter: (e) => { e.stopPropagation(); setTooltipId('action_refresh') },
                  onMouseLeave: (e) => { e.stopPropagation(); setTooltipId(null) },
                  onClick: (e) => { e.stopPropagation(); e.preventDefault() },
                }, Icons.info(12))
              ),
              tooltipId === 'action_refresh' && ACTION_INFO.refresh?.[lang]
                ? h('div', { style: Object.assign({}, styles.modalTooltip, { top: 'calc(100% + 4px)', left: '0', right: '0', zIndex: 1500 }) }, ACTION_INFO.refresh[lang])
                : null
            ),
          )
        ),

        // 左下角小提醒：导入的对话若报 token meter / step-start 类错误，
        // 用 /repair-sessions --fix 一键修复。弱化样式、不抢操作区视觉。
        h('div', { style: Object.assign({}, styles.repairHint) },
          h('span', { style: { flexShrink: 0, marginTop: '1px' } }, Icons.info(12)),
          h('div', { style: { minWidth: 0 } },
            h('div', { style: styles.repairHintTitle }, t.repairHintTitle),
            h('div', null,
              t.repairHintBody.split('/repair-sessions --fix').map((part, i, arr) =>
                i < arr.length - 1
                  ? h('span', { key: `p${i}` }, part,
                      h('code', { style: styles.repairHintCode }, '/repair-sessions --fix'))
                  : h('span', { key: `p${i}` }, part)
              )
            )
          )
        ),

        // Section 2: Features (功能开关) — single-line rows:
        // Left: Name + ⓘ icon tightly grouped
        // Right: [↗] open-config micro-button + Switch
        h('div', { style: styles.modalSection },
          h('div', { style: styles.modalSectionTitle }, t.switches),
          h('div', { style: styles.settingsGroup },
            ...SETTING_KEYS.map((key, index) => {
              const isOn = settings[key]
              const info = SETTING_INFO[key]?.[lang]
              const descKey = {
                enableImport: 'descEnableImport',
                autoImport: 'descAutoImport',
                enableInstructions: 'descInstructions',
                enableConfig: 'descConfig',
              }[key]
              // Whitelisted config targets for the ↗ open-config button.
              const configTarget = {
                enableInstructions: 'instructions',
                enableConfig: 'config',
              }[key] ?? null
              return h('div', { key, style: { position: 'relative' } },
                h('div', {
                  className: 'codex-sync-row',
                  style: Object.assign(
                    {},
                    styles.settingRowFull,
                    index < SETTING_KEYS.length - 1 ? styles.settingRowBorder : {}
                  ),
                  onClick: () => toggleSetting(key),
                },
                  // Left side: Title + ⓘ info trigger
                  h('div', { style: { display: 'flex', alignItems: 'center', gap: '6px', minWidth: 0 } },
                    h('span', { style: styles.settingName }, t.settingNames[key]),
                    h('span', {
                      style: styles.infoIconWrapper,
                      onMouseEnter: (e) => { e.stopPropagation(); setTooltipId(key) },
                      onMouseLeave: (e) => { e.stopPropagation(); setTooltipId(null) },
                      onClick: (e) => { e.stopPropagation(); e.preventDefault() },
                    }, Icons.info(12))
                  ),
                  h('span', { style: styles.spacer }),
                  // Right side: [↗] button (if applicable) + Switch
                  h('div', { style: { display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 } },
                    configTarget ? h('button', {
                      type: 'button',
                      className: 'codex-sync-open-cfg',
                      'data-codex-sync-open': configTarget,
                      style: styles.openCfgBtn,
                      title: t.openCfgTitle,
                      onClick: (e) => { e.stopPropagation(); onOpenPath(configTarget) },
                    }, Icons.externalLink(12)) : null,
                    renderSwitch(isOn, t)
                  )
                ),
                tooltipId === key && (info || t[descKey])
                  ? h('div', { style: Object.assign({}, styles.modalTooltip, { top: 'calc(100% - 2px)', left: '12px', right: '12px', zIndex: 1500, whiteSpace: 'normal' }) }, info || t[descKey])
                  : null
              )
            })
          )
        ),

        // Section 3: Language switcher
        h('div', { style: styles.modalSection },
          h('div', { style: styles.modalSectionTitle }, t.language),
          h('div', { style: styles.settingsGroup },
            h('div', {
              className: 'codex-sync-row',
              style: styles.settingRow,
              onClick: setLang,
            },
              h('div', { style: { display: 'flex', alignItems: 'center', gap: '8px' } },
                h('span', { style: { color: 'var(--dsw-alias-label-secondary)', display: 'inline-flex' } }, Icons.globe(15)),
                h('span', { style: styles.settingName }, t.language)
              ),
              h('span', { style: styles.spacer }),
              h('span', { style: styles.tagPill }, t.langBadge)
            )
          )
        )
      ),
          ]
        ),

      // Footer with Close / Done button
      h('div', { style: styles.dialogFoot },
        h('button', {
          type: 'button',
          style: styles.primaryBtn,
          onClick: onClose,
        }, t.done || t.close)
      )
    )
  )
}

function SyncMenu({ runCommand, wide }) {
  const [lang, setLang] = useState(readLang)
  const t = labels(lang)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [pickerOpen, setPickerOpen] = useState(false)
  const [pickerMode, setPickerMode] = useState('import')
  const [statusOpen, setStatusOpen] = useState(false)
  const [busy, setBusy] = useState(null)
  const [placement, setPlacement] = useState(() => ({
    mode: wide ? 'wide' : 'rail',
    sectionHeader: null,
    left: 0,
    top: 0,
    size: wide ? 28 : 36,
    visible: false,
  }))
  const [settings, setSettings] = useState(() => (
    Object.fromEntries(SETTING_KEYS.map((k) => [k, readBadge(k)]))
  ))
  // Per-item sync data (skills/mcps groups + mirror status), loaded lazily
  // when a row is first expanded; null = not yet fetched.
  const [itemsData, setItemsData] = useState(null)
  const [itemsLoading, setItemsLoading] = useState(false)

  const fetchItemsData = async () => {
    setItemsLoading(true)
    try {
      const res = await fetch('/dsh-codex-sync/items', { credentials: 'same-origin' })
      const data = await res.json().catch(() => null)
      if (res.ok && data && (data.skills || data.mcps)) {
        // Normalize API keys (skills/mcps) to the internal kind keys
        // ('skill'/'mcp') so UI lookups by kind always hit.
        setItemsData({
          skills: data.skills,
          mcps: data.mcps,
          skill: data.skills,
          mcp: data.mcps,
          hardDenyMcp: data.hardDenyMcp ?? [],
          mirrorStatus: data.mirrorStatus ?? null,
        })
        return true
      }
    } catch { /* host unreachable */ }
    finally { setItemsLoading(false) }
    return false
  }

  // Enter a manager page: ensure item data is loaded (idempotent refresh).
  const openManage = async () => {
    void fetchItemsData()
  }

  /** Reveal a whitelisted config file/folder via the host. */
  const handleOpenPath = async (target) => {
    const ok = await openConfigPath(target)
    if (!ok) {
      const t = labels(lang)
      // Surface the failure instead of failing silently (e.g. file missing).
      try { window.alert(`${t.openCfgFailed}\n(target: ${target})`) } catch {}
    }
  }

  const toggleItem = async (name, value) => {
    // The toolbar's group-default switch uses the reserved __default__ name;
    // the panel knows its kind, so resolve it from itemsData membership.
    if (name === '__default__') {
      const kindDefault = itemsData?.skill ? 'skill' : 'mcp'
      void applyDefaultToggle(kindDefault, value)
      return
    }
    let kind = null
    for (const k of ['skill', 'mcp']) {
      if (itemsData?.[k]?.items && name in itemsData[k].items) { kind = k; break }
    }
    if (!kind) return
    // Optimistic update, then reconcile with the server answer.
    setItemsData((prev) => prev && ({
      ...prev,
      [kind]: {
        ...prev[kind],
        items: { ...prev[kind].items, [name]: { on: value, override: value } },
      },
    }))
    try {
      const res = await fetch('/dsh-codex-sync/item', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind, name, value: value ? 'on' : 'off' }),
        credentials: 'same-origin',
      })
      if (!res.ok) throw new Error('item toggle failed')
      const data = await res.json().catch(() => null)
      if (data?.ok) {
        setItemsData((prev) => prev && ({
          ...prev,
          [kind]: { ...prev[kind], items: { ...prev[kind].items, [name]: { on: data.effective, override: value } } },
          ...(kind === 'mcp' && typeof prev.mirrorStatus?.enabled === 'boolean' ? {} : {}),
        }))
        if (kind === 'mcp') void fetchItemsData() // refresh mount badges after hot reload
      }
    } catch {
      void fetchItemsData()
    }
  }

  const applyDefaultToggle = async (kind, value) => {
    setItemsData((prev) => prev && ({ ...prev, [kind]: { ...prev[kind], default: value } }))
    try {
      const key = kind === 'skill' ? 'skillSyncDefault' : 'mcpSyncDefault'
      const res = await fetch('/dsh-codex-sync/setting', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key, value }),
        credentials: 'same-origin',
      })
      if (!res.ok) throw new Error('default toggle failed')
      setSettings((prev) => ({ ...prev, [key]: value }))
    } catch {
      void fetchItemsData()
    }
  }

  const setAllItems = async (kind, value) => {
    setItemsData((prev) => {
      if (!prev?.[kind]) return prev
      const items = {}
      for (const [name, entry] of Object.entries(prev[kind].items)) {
        items[name] = prev.mirrorStatus && kind === 'mcp' && (prev.hardDenyMcp ?? []).includes(name)
          ? entry
          : { on: value, override: value }
      }
      return { ...prev, [kind]: { ...prev[kind], items } }
    })
    try {
      const res = await fetch('/dsh-codex-sync/item-all', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind, value }),
        credentials: 'same-origin',
      })
      if (!res.ok) throw new Error('select-all failed')
      if (kind === 'mcp') void fetchItemsData()
    } catch {
      void fetchItemsData()
    }
  }

  useEffect(() => {
    ensureStylesInjected()
  }, [])

  const syncSettingsFromHost = async () => {
    try {
      const res = await fetch('/dsh-codex-sync/settings', { credentials: 'same-origin' })
      const data = await res.json().catch(() => null)
      if (res.ok && data && data.settings) {
        setSettings(data.settings)
        for (const [k, v] of Object.entries(data.settings)) {
          writeBadge(k, v)
        }
        writeSeeded()
        return true
      }
    } catch {}
    return false
  }

  const run = async (kind, line) => {
    if (busy !== null) return
    setBusy(kind)
    try {
      if (typeof runCommand === 'function') {
        const outcome = await runCommand(line)
        if (kind === 'seed' || kind === 'refresh' || kind === 'toggle') {
          applyParsed(outcome.text)
        }
      }
    } catch {
      /* command errors */
    } finally {
      setBusy(null)
    }
  }

  const applyParsed = (text) => {
    const parsed = parseStateLines(text)
    let any = false
    for (const k of SETTING_KEYS) {
      if (parsed[k] !== undefined) {
        any = true
        setSettings((prev) => ({ ...prev, [k]: parsed[k] }))
        writeBadge(k, parsed[k])
      }
    }
    if (any) {
      writeSeeded()
    }
    return any
  }

  useEffect(() => {
    void (async () => {
      const ok = await syncSettingsFromHost()
      if (!ok && !readSeeded()) void run('seed', '/codex-settings')
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Keep registration in shell.overlay, but move the one trigger to its native visual home:
  // a normal flex child appended to sectionHeader when expanded, fixed in the final 56px rail.
  useEffect(() => {
    if (typeof document === 'undefined') return

    const RAIL_WIDTH = 56
    let lastCollapsed = null
    let lockedRailPlacement = null
    let lastRailSize = null

    const updatePlacement = (next) => {
      setPlacement((prev) => {
        if (
          prev &&
          prev.mode === next.mode &&
          prev.sectionHeader === next.sectionHeader &&
          prev.visible === next.visible &&
          Math.abs(prev.left - next.left) < 0.5 &&
          Math.abs(prev.top - next.top) < 0.5 &&
          prev.size === next.size
        ) {
          return prev
        }
        return next
      })
    }

    const findSectionHeader = () => document.querySelector(
      'aside [class*="sectionHeader"], [class*="sidebar"] [class*="sectionHeader"], [class*="sectionHeader"]'
    )

    const findAppFrame = () => {
      const overlay = document.querySelector('[data-shell-overlay]')
      return overlay?.parentElement || document.querySelector('[data-sidebar-collapsed]')
    }

    const findRailSearchButton = () => Array.from(document.querySelectorAll(
      'aside button[class*="searchButton"], [class*="sidebar"] button[class*="searchButton"], button[class*="searchButton"]'
    )).find((button) => {
      if (button.closest('[class*="sectionHeader"]')) return false
      const rect = button.getBoundingClientRect()
      return rect.width > 0 && rect.height > 0
    })

    const detect = (reason = 'mutation') => {
      const isMaid = !!document.body?.hasAttribute('data-dsh-maid-atelier')
      const size = isMaid ? 38 : 36
      const appFrame = findAppFrame()
      const isCollapsed = appFrame
        ? appFrame.hasAttribute('data-sidebar-collapsed')
        : !!document.querySelector('aside[class*="rail"], aside [class*="rail"], [class*="sidebar"] [class*="rail"], nav[class*="rail"], nav [class*="rail"]')
      const startedCollapse = isCollapsed && lastCollapsed !== true
      const sizeChanged = isCollapsed && lastRailSize !== null && lastRailSize !== size

      if (!isCollapsed) {
        lastCollapsed = false
        lockedRailPlacement = null
        lastRailSize = null
        const sectionHeader = findSectionHeader()
        if (sectionHeader) {
          const rect = sectionHeader.getBoundingClientRect()
          if (rect.width > 60 && rect.height > 0) {
            updatePlacement({
              mode: 'wide',
              sectionHeader,
              left: 0,
              top: 0,
              size: 28,
              visible: true,
            })
            return
          }
        }
        updatePlacement({ mode: 'wide', sectionHeader: null, left: 0, top: 0, size: 28, visible: false })
        return
      }

      lastCollapsed = true
      if (startedCollapse || sizeChanged || reason === 'resize') lockedRailPlacement = null
      lastRailSize = size

      // Once acquired, rail coordinates are immutable for this collapse. Mutations emitted by
      // the sidebar grid animation must never make the overlay chase intermediate geometry.
      if (lockedRailPlacement) {
        updatePlacement(lockedRailPlacement)
        return
      }

      const railSearchButton = findRailSearchButton()
      if (!railSearchButton || !appFrame) {
        updatePlacement({ mode: 'rail', sectionHeader: null, left: 0, top: 0, size, visible: false })
        return
      }

      const railFrame = appFrame.querySelector(':scope > [class*="sidebarCol"]') || appFrame
      const railLeft = railFrame.getBoundingClientRect().left
      const searchRect = railSearchButton.getBoundingClientRect()
      lockedRailPlacement = {
        mode: 'rail',
        sectionHeader: null,
        left: railLeft + (RAIL_WIDTH - size) / 2,
        top: searchRect.bottom + (isMaid ? 6 : 4),
        size,
        visible: true,
      }
      updatePlacement(lockedRailPlacement)
    }

    detect('initial')

    const observer = new MutationObserver(() => detect('mutation'))
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['class', 'style', 'data-sidebar-collapsed', 'data-dsh-maid-atelier'],
    })

    const onResize = () => detect('resize')
    window.addEventListener('resize', onResize)

    return () => {
      observer.disconnect()
      window.removeEventListener('resize', onResize)
    }
  }, [])

  const toggleModal = () => {
    if (busy !== null) return
    const next = !settingsOpen
    setSettingsOpen(next)
    if (next && !readSeeded()) {
      void (async () => {
        const ok = await syncSettingsFromHost()
        if (!ok) void run('seed', '/codex-settings')
      })()
    }
  }

  const toggleSetting = async (key) => {
    const next = !(settings[key] === true)
    setSettings((prev) => ({ ...prev, [key]: next }))
    writeBadge(key, next)
    try {
      const res = await fetch('/dsh-codex-sync/setting', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key, value: next }),
        credentials: 'same-origin',
      })
      const data = await res.json().catch(() => null)
      if (res.ok && data?.ok) return
      throw new Error(data?.error || 'setting update failed')
    } catch {
      void run('toggle', `/codex-setting ${key} ${next ? 'on' : 'off'}`)
    }
  }

  const showStatus = () => {
    setSettingsOpen(false)
    setStatusOpen(true)
  }

  const refreshAll = async () => {
    const ok = await syncSettingsFromHost()
    if (!ok) void run('refresh', '/codex-settings')
  }

  const switchLang = () => {
    const next = lang === 'zh' ? 'en' : 'zh'
    setLang(next)
    writeLang(next)
  }

  const isWide = placement.mode === 'wide'
  const iconSize = isWide ? 16 : 18
  const sharedTriggerStyle = {
    display: placement.visible ? 'inline-flex' : 'none',
    alignItems: 'center',
    justifyContent: 'center',
    width: `${placement.size}px`,
    height: `${placement.size}px`,
    minWidth: `${placement.size}px`,
    minHeight: `${placement.size}px`,
    borderRadius: '50%',
    border: 'none',
    background: 'transparent',
    color: 'var(--dsw-alias-label-secondary, var(--dsw-text-secondary, currentColor))',
    cursor: 'pointer',
    padding: 0,
    margin: 0,
    flex: '0 0 auto',
    pointerEvents: 'auto',
  }
  const triggerStyle = isWide
    ? Object.assign({}, sharedTriggerStyle, {
        position: 'relative',
        left: 'auto',
        top: 'auto',
        width: '28px',
        height: '28px',
        minWidth: '28px',
        minHeight: '28px',
      })
    : Object.assign({}, sharedTriggerStyle, {
        position: 'fixed',
        left: `${placement.left}px`,
        top: `${placement.top}px`,
        zIndex: 25,
      })

  const triggerButton = h('button', {
    key: isWide ? 'codex-sync-wide-trigger' : 'codex-sync-rail-trigger',
    type: 'button',
    title: t.button,
    'aria-label': t.button,
    'aria-expanded': settingsOpen,
    'data-codex-sync-trigger': '',
    'data-mode': placement.mode,
    className: `codex-sync-trigger ${isWide ? 'codex-sync-trigger-wide' : 'codex-sync-trigger-rail'}`,
    style: triggerStyle,
    onClick: toggleModal,
    disabled: busy !== null,
  }, Icons.codex(iconSize))

  const canPortalBody = typeof document !== 'undefined' && document.body && typeof ReactDOM !== 'undefined' && ReactDOM.createPortal

  const modals = h(React.Fragment || 'div', null,
    settingsOpen
      ? h(SyncSettingsModal, {
          lang,
          setLang: switchLang,
          settings,
          toggleSetting,
          itemsData,
          itemsLoading,
          onToggleItem: toggleItem,
          onSetAll: setAllItems,
          onOpenImport: () => { setSettingsOpen(false); setPickerMode('import'); setPickerOpen(true) },
          onOpenExport: () => { setSettingsOpen(false); setPickerMode('export'); setPickerOpen(true) },
          onShowStatus: showStatus,
          onOpenManage: openManage,
          onOpenPath: handleOpenPath,
          onRefresh: refreshAll,
          onClose: () => setSettingsOpen(false),
        })
      : null,
    pickerOpen
      ? h(ImportPicker, {
          lang,
          runCommand,
          mode: pickerMode,
          onClose: () => {
            setPickerOpen(false)
            setSettingsOpen(true)
          }
        })
      : null,
    statusOpen
      ? h(StatusModal, {
          lang,
          onClose: () => {
            setStatusOpen(false)
            setSettingsOpen(true)
          }
        })
      : null,
  )

  const wideTrigger = isWide && placement.sectionHeader && typeof ReactDOM !== 'undefined' && ReactDOM.createPortal
    ? ReactDOM.createPortal(triggerButton, placement.sectionHeader, 'codex-sync-trigger')
    : null
  const railTrigger = !isWide || !placement.sectionHeader ? triggerButton : null

  return h(React.Fragment || 'div', null,
    wideTrigger,
    railTrigger,
    canPortalBody
      ? ReactDOM.createPortal(modals, document.body)
      : modals,
  )
}

function CodexSectionsIcon({ size = 16 } = {}) {
  return h('svg', {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.8,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    'aria-hidden': 'true',
  },
    h('path', { d: 'M4 7a2 2 0 0 1 2-2h4l2 2h6a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z' }),
    h('path', { d: 'M4 10h16' }),
  )
}

function CodexSectionsPanel({ openSession }) {
  const zh = (() => { try { return readLang() === 'zh' } catch { return true } })()
  const [catalog, setCatalog] = useState(null)
  const [error, setError] = useState(null)
  const [openSections, setOpenSections] = useState({})
  const [openProjects, setOpenProjects] = useState({})

  const load = useCallback(async () => {
    setError(null)
    try {
      const res = await fetch('/dsh-codex-sync/catalog', { credentials: 'same-origin' })
      const data = await res.json().catch(() => null)
      if (!res.ok || !data || !Array.isArray(data.projects)) throw new Error((data && data.error) || String(res.status))
      setCatalog(data)
    } catch (e) {
      setError(e?.message || String(e))
    }
  }, [])
  useEffect(() => { void load() }, [load])
  useEffect(() => {
    const onReset = () => { void load() }
    window.addEventListener('dsh-codex-sync:reset', onReset)
    return () => window.removeEventListener('dsh-codex-sync:reset', onReset)
  }, [load])
  useEffect(() => { try { ensureStylesInjected() } catch { /* ignore */ } }, [])

  const label = zh ? {
    title: 'Codex 分区',
    refresh: '刷新',
    sections: 'Sections（分区）',
    projects: 'Projects（项目）',
    imported: '已导入',
    notImported: '未导入',
    empty: '没有可显示的 Codex 会话',
    loading: '加载中…',
    noSessions: '暂无会话',
    conflict: '工作区同名冲突',
  } : {
    title: 'Codex Sections',
    refresh: 'Refresh',
    sections: 'Sections',
    projects: 'Projects',
    imported: 'Imported',
    notImported: 'Not imported',
    empty: 'No Codex sessions to show',
    loading: 'Loading…',
    noSessions: 'No sessions',
    conflict: 'Workspace conflict',
  }

  const sessionById = new Map()
  for (const project of catalog?.projects || []) {
    const add = (node) => {
      sessionById.set(node.id, { node, project })
      for (const child of node.children || []) add(child)
    }
    for (const node of project.sessions || []) add(node)
  }

  const renderSession = (s, depth = 0) => h('div', {
    key: s.id,
    className: 'codex-sections-session',
    style: { paddingLeft: 10 + depth * 16 },
    title: s.title,
    onClick: () => { if (s.imported && typeof openSession === 'function') openSession(s.id) },
  },
    h('span', { className: 'codex-sections-name', style: { fontWeight: 400 } }, s.title || s.rawId),
    h('span', {
      className: `codex-sections-badge${s.imported ? ' imported' : ''}`,
    }, s.imported ? label.imported : label.notImported),
  )

  if (error) {
    return h('div', { className: 'codex-sections-panel' },
      h('div', { className: 'codex-sections-head' },
        h('div', null, h('div', { className: 'codex-sections-title' }, label.title)),
        h('button', { type: 'button', className: 'codex-sections-btn', onClick: () => { void load() } }, label.refresh),
      ),
      h('div', { className: 'codex-sections-empty' }, error),
    )
  }
  if (catalog === null) {
    return h('div', { className: 'codex-sections-panel' },
      h('div', { className: 'codex-sections-empty' }, label.loading),
    )
  }

  const sections = catalog.sections || []
  const projects = catalog.projects || []
  const sectionView = sections.map((section) => {
    const open = openSections[section.id] !== false
    const rows = (section.sessionIds || [])
      .map((id) => sessionById.get(id))
      .filter(Boolean)
    const byProject = new Map()
    for (const { node, project } of rows) {
      const key = project?.label || (zh ? '未归类' : 'Uncategorized')
      if (!byProject.has(key)) byProject.set(key, [])
      byProject.get(key).push(node)
    }
    return h('div', { key: section.id, className: 'codex-sections-section' },
      h('div', {
        className: 'codex-sections-rowhead',
        onClick: () => setOpenSections((prev) => ({ ...prev, [section.id]: !open })),
      },
        h('span', { className: 'codex-sections-caret' }, open ? '▾' : '▸'),
        h('span', { className: 'codex-sections-name' }, section.name || section.id),
        h('span', { className: 'codex-sections-count' }, String(rows.length)),
      ),
      open ? h('div', null,
        rows.length === 0
          ? h('div', { className: 'codex-sections-session', style: { cursor: 'default' } }, label.noSessions)
          : [...byProject.entries()].map(([projectLabel, nodes]) => h('div', { key: projectLabel },
            h('div', { className: 'codex-sections-session', style: { cursor: 'default', fontWeight: 600 } }, projectLabel),
            nodes.map((node) => renderSession(node, 1)),
          )),
      ) : null,
    )
  })
  const projectView = projects.map((project) => {
    const open = openProjects[project.projectId || project.cwd || project.label] !== false
    return h('div', { key: project.projectId || project.cwd || project.label, className: 'codex-sections-project' },
      h('div', {
        className: 'codex-sections-rowhead',
        onClick: () => setOpenProjects((prev) => ({ ...prev, [project.projectId || project.cwd || project.label]: !open })),
      },
        h('span', { className: 'codex-sections-caret' }, open ? '▾' : '▸'),
        h('span', { className: 'codex-sections-name' }, project.label || project.name || (zh ? '未归类' : 'Uncategorized')),
        (project.conflicts || []).length > 0
          ? h('span', { className: 'codex-sections-badge', title: label.conflict }, label.conflict)
          : null,
        h('span', { className: 'codex-sections-count' }, String((project.sessions || []).length)),
      ),
      open ? h('div', null, (project.sessions || []).map((node) => renderSession(node, 0))) : null,
    )
  })

  return h('div', { className: 'codex-sections-panel' },
    h('div', { className: 'codex-sections-head' },
      h('div', null,
        h('div', { className: 'codex-sections-title' }, label.title),
        h('div', { className: 'codex-sections-sub' }, zh ? 'Sections → Projects → Sessions（来自 Codex 项目元数据）' : 'Sections → Projects → Sessions (from Codex project metadata)'),
      ),
      h('button', { type: 'button', className: 'codex-sections-btn', onClick: () => { void load() } }, label.refresh),
    ),
    sections.length > 0 || projects.length > 0
      ? h(React.Fragment, null,
        sections.length > 0 ? h('div', null, h('div', { className: 'codex-sections-group' }, label.sections), sectionView) : null,
        h('div', { className: 'codex-sections-group' }, label.projects),
        projectView,
      )
      : h('div', { className: 'codex-sections-empty' }, label.empty),
  )
}

function CodexSectionsSidebar({ openSession }) {
  const zh = (() => { try { return readLang() === 'zh' } catch { return true } })()
  const [catalog, setCatalog] = useState(null)
  const [host, setHost] = useState(null)
  const [openSections, setOpenSections] = useState({})
  const [openProjects, setOpenProjects] = useState({})
  const [showAll, setShowAll] = useState(false)
  const [order, setOrder] = useState(() => {
    try { return JSON.parse(localStorage.getItem('dsh-codex-sync.sidebar-order.v1') || '{}') || {} } catch { return {} }
  })
  const hostRef = useRef(null)
  const loadSeq = useRef(0)
  const persistOrder = useCallback((fn) => {
    setOrder((prev) => {
      const next = fn(prev || {})
      try { localStorage.setItem('dsh-codex-sync.sidebar-order.v1', JSON.stringify(next)) } catch { /* ignore */ }
      return next
    })
  }, [])

  const load = useCallback(async () => {
    const seq = ++loadSeq.current
    try {
      const res = await fetch('/dsh-codex-sync/catalog', { credentials: 'same-origin' })
      const data = await res.json().catch(() => null)
      if (seq === loadSeq.current && res.ok && data && Array.isArray(data.projects)) setCatalog(data)
    } catch { /* best-effort; keep previous tree */ }
  }, [])
  useEffect(() => { void load() }, [load])
  useEffect(() => {
    const onReset = () => { setShowAll(false); void load() }
    window.addEventListener('dsh-codex-sync:reset', onReset)
    return () => window.removeEventListener('dsh-codex-sync:reset', onReset)
  }, [load])

  useEffect(() => {
    if (typeof document === 'undefined') return
    try { ensureStylesInjected() } catch { /* ignore */ }
    const el = document.createElement('div')
    el.className = 'codex-sidebar-sections-host'
    el.setAttribute('data-codex-sections', '')
    el.style.display = 'none'
    hostRef.current = el
    setHost(el)
    const findAppFrame = () => {
      const overlay = document.querySelector('[data-shell-overlay]')
      return overlay?.parentElement || document.querySelector('[data-sidebar-collapsed]')
    }
    const ensure = () => {
      const header = document.querySelector('[data-sidebar-workspace-header]')
      const root = header?.parentElement
      const parent = root?.parentElement
      const frame = findAppFrame()
      const collapsed = !!(frame && frame.hasAttribute('data-sidebar-collapsed'))
      if (!root || !parent) {
        el.style.display = 'none'
        return
      }
      if (el.parentElement !== parent || el.nextElementSibling !== root) {
        parent.insertBefore(el, root)
      }
      el.style.display = collapsed ? 'none' : ''
    }
    ensure()
    const observer = new MutationObserver(() => ensure())
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['class', 'data-sidebar-collapsed'],
    })
    const timer = setInterval(ensure, 1000)
    return () => {
      observer.disconnect()
      clearInterval(timer)
      try { el.remove() } catch { /* ignore */ }
      hostRef.current = null
    }
  }, [])

  if (!host || catalog === null || typeof ReactDOM === 'undefined' || typeof ReactDOM.createPortal !== 'function') return null

  const sessionById = new Map()
  for (const project of catalog.projects || []) {
    const add = (node) => {
      sessionById.set(node.id, { node, project })
      for (const child of node.children || []) add(child)
    }
    for (const node of project.sessions || []) add(node)
  }
  const sections = catalog.sections || []
  const titleText = zh ? 'Sections 分区' : 'Sections'
  const sortPairs = (pairs, saved) => {
    if (!Array.isArray(saved) || saved.length === 0) return pairs
    const map = new Map(pairs)
    const out = []
    for (const key of saved) {
      if (map.has(key)) { out.push([key, map.get(key)]); map.delete(key) }
    }
    for (const pair of map) out.push(pair)
    return out
  }
  const sortNodes = (nodes, saved) => {
    if (!Array.isArray(saved) || saved.length === 0) return nodes
    const map = new Map(nodes.map((n) => [n.id, n]))
    const out = []
    for (const id of saved) {
      if (map.has(id)) { out.push(map.get(id)); map.delete(id) }
    }
    for (const node of map.values()) out.push(node)
    return out
  }
  const moveBefore = (arr, fromId, toId) => {
    const from = arr.indexOf(fromId)
    const to = arr.indexOf(toId)
    if (from < 0 || to < 0 || from === to) return null
    const next = arr.slice()
    const [item] = next.splice(from, 1)
    next.splice(to, 0, item)
    return next
  }
  const rows = sections.map((section) => {
    const allEntries = (section.sessionIds || []).map((id) => sessionById.get(id)).filter(Boolean)
    const entries = showAll ? allEntries : allEntries.filter(({ node }) => node.imported)
    if (!showAll && entries.length === 0) return null
    const open = openSections[section.id] !== undefined ? openSections[section.id] : entries.length > 0
    const byProject = new Map()
    for (const { node, project } of entries) {
      const key = project?.label || (zh ? '未归类' : 'Uncategorized')
      if (!byProject.has(key)) byProject.set(key, [])
      byProject.get(key).push(node)
    }
    // Preserve full ordering of hidden (not-yet-imported) projects/sessions
    // when reordering in the "imported only" view.
    const fullByProject = new Map()
    for (const { node, project } of allEntries) {
      const key = project?.label || (zh ? '未归类' : 'Uncategorized')
      if (!fullByProject.has(key)) fullByProject.set(key, [])
      fullByProject.get(key).push(node)
    }
    const fullProjectLabels = sortPairs([...fullByProject.entries()], order.projects?.[section.id]).map(([label]) => label)
    const fullSessionIds = (label) => sortNodes(fullByProject.get(label) || [], order.sessions?.[`${section.id}::${label}`]).map((n) => n.id)
    return h('div', { key: section.id },
      h('div', {
        className: 'codex-sidebar-sections-row',
        onClick: () => setOpenSections((prev) => ({ ...prev, [section.id]: !open })),
      },
        h('span', { className: 'codex-sidebar-sections-caret' }, open ? '▾' : '▸'),
        h('span', { className: 'codex-sidebar-sections-name' }, section.name || section.id),
        h('span', { className: 'codex-sidebar-sections-count' }, String(entries.length)),
      ),
      open ? (entries.length === 0
        ? h('div', { className: 'codex-sidebar-sections-empty' }, zh ? '暂无会话' : 'No sessions')
        : sortPairs([...byProject.entries()], order.projects?.[section.id]).map(([projectLabel, nodes]) => {
          const pkey = `${section.id}::${projectLabel}`
          const projectOpen = openProjects[pkey] !== false
          const projectLabels = fullProjectLabels
          const orderedNodes = sortNodes(nodes, order.sessions?.[pkey])
          return h('div', { key: projectLabel },
            h('div', {
              className: 'codex-sidebar-sections-row',
              style: { paddingLeft: 10, fontSize: 14, color: 'var(--dsw-alias-label-secondary)' },
              draggable: true,
              onDragStart: (e) => {
                e.stopPropagation()
                e.dataTransfer.effectAllowed = 'move'
                e.dataTransfer.setData('text/plain', JSON.stringify({ kind: 'project', sectionId: section.id, label: projectLabel }))
              },
              onDragOver: (e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'move' },
              onDrop: (e) => {
                e.preventDefault()
                e.stopPropagation()
                let payload
                try { payload = JSON.parse(e.dataTransfer.getData('text/plain')) } catch { return }
                if (payload?.kind !== 'project' || payload.sectionId !== section.id || payload.label === projectLabel) return
                const next = moveBefore(projectLabels, payload.label, projectLabel)
                if (!next) return
                persistOrder((prev) => ({ ...prev, projects: { ...(prev.projects || {}), [section.id]: next } }))
              },
              onClick: () => setOpenProjects((prev) => ({ ...prev, [pkey]: !projectOpen })),
            },
              h('span', { className: 'codex-sidebar-sections-caret' }, projectOpen ? '▾' : '▸'),
              h('span', { className: 'codex-sidebar-sections-name', style: { fontWeight: 500 } }, projectLabel),
              h('span', { className: 'codex-sidebar-sections-count' }, String(nodes.length)),
            ),
            projectOpen ? orderedNodes.map((node) => h('div', {
              key: node.id,
              className: 'codex-sidebar-sections-session',
              title: node.imported ? node.title : `${node.title} (${zh ? '未导入' : 'Not imported'})`,
              draggable: true,
              onDragStart: (e) => {
                e.stopPropagation()
                e.dataTransfer.effectAllowed = 'move'
                e.dataTransfer.setData('text/plain', JSON.stringify({ kind: 'session', pkey, id: node.id }))
              },
              onDragOver: (e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'move' },
              onDrop: (e) => {
                e.preventDefault()
                e.stopPropagation()
                let payload
                try { payload = JSON.parse(e.dataTransfer.getData('text/plain')) } catch { return }
                if (payload?.kind !== 'session' || payload.pkey !== pkey || payload.id === node.id) return
                const next = moveBefore(fullSessionIds(projectLabel), payload.id, node.id)
                if (!next) return
                persistOrder((prev) => ({ ...prev, sessions: { ...(prev.sessions || {}), [pkey]: next } }))
              },
              onClick: () => { if (node.imported && typeof openSession === 'function') openSession(node.id) },
            },
              h('span', {
                className: 'codex-sidebar-sections-mark',
                title: zh ? '来自 Codex 的迁移会话' : 'Migrated from Codex',
              }, '⇄'),
              h('span', { className: 'codex-sidebar-sections-session-title' }, node.title || node.rawId),
            )) : null,
          )
        })) : null,
    )
  })

  return ReactDOM.createPortal(
    h('div', { className: 'codex-sidebar-sections' },
      h('div', { className: 'codex-sidebar-sections-head' },
        h('span', null, titleText),
        h('span', { style: { display: 'inline-flex', alignItems: 'center', gap: '6px' } },
          h('button', {
            type: 'button',
            className: 'codex-sidebar-sections-refresh',
            title: showAll ? (zh ? '仅显示已导入会话' : 'Show imported sessions only') : (zh ? '显示全部 Codex 会话' : 'Show all Codex sessions'),
            onClick: () => setShowAll((v) => !v),
          }, showAll ? (zh ? '全部' : 'All') : (zh ? '已导入' : 'Imported')),
          h('button', {
            type: 'button',
            className: 'codex-sidebar-sections-refresh',
            title: zh ? '刷新' : 'Refresh',
            onClick: () => { void load() },
          }, '↻'),
        ),
      ),
      rows.filter(Boolean).length > 0 ? rows : h('div', { className: 'codex-sidebar-sections-empty' },
        showAll ? (zh ? '暂无会话' : 'No sessions') : (zh ? '暂无已导入会话' : 'No imported sessions'),
      ),
    ),
    host,
  )
}

function CodexSyncPluginCard() {
  const lang = (() => { try { return readLang() } catch { return 'zh' } })()
  const zh = lang === 'zh'
  const [settings, setSettings] = useState(null)
  const [picker, setPicker] = useState(null)
  const [statusOpen, setStatusOpen] = useState(false)
  const [resetting, setResetting] = useState(false)
  const [compat, setCompat] = useState(null)
  const load = useCallback(async () => {
    try {
      const res = await fetch('/dsh-codex-sync/settings', { credentials: 'same-origin' })
      const data = await res.json().catch(() => null)
      if (res.ok && data?.settings) setSettings(data.settings)
    } catch { /* keep previous */ }
  }, [])
  useEffect(() => { void load() }, [load])
  useEffect(() => {
    let alive = true
    void fetch('/dsh-codex-sync/compat', { credentials: 'same-origin' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => { if (alive) setCompat(data) })
      .catch(() => {})
    return () => { alive = false }
  }, [])
  const toggle = async (key, value) => {
    setSettings((prev) => (prev ? { ...prev, [key]: value } : prev))
    try {
      const res = await fetch('/dsh-codex-sync/setting', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key, value }),
        credentials: 'same-origin',
      })
      if (!res.ok) throw new Error('failed')
    } catch { void load() }
  }
  const formatResetResult = (data, zh) => {
    const removed = data?.rolledBack ?? data?.removed ?? 0
    const kept = Array.isArray(data?.keptContinued) ? data.keptContinued.length : 0
    const live = Array.isArray(data?.skippedLive) ? data.skippedLive.length : 0
    const failed = Array.isArray(data?.failedIds) ? data.failedIds.length : 0
    const parts = [zh ? `已删除 ${removed} 个导入会话` : `Removed ${removed} imported sessions`]
    if (kept) parts.push(zh ? `保留 ${kept} 个含 DSH 续聊的会话（最新版本）` : `Kept ${kept} sessions with DSH continuation (latest version)`)
    if (live) parts.push(zh ? `${live} 个会话正在使用，已跳过；请关闭或重启 DSH 后重试` : `${live} live sessions skipped; close them or restart DSH and retry`)
    if (failed) parts.push(zh ? `${failed} 个会话删除失败` : `${failed} sessions failed to delete`)
    return parts.join(zh ? '；' : '; ')
  }
  const rollbackLastImport = async () => {
    if (resetting) return
    setResetting(true)
    try {
      const stateRes = await fetch('/dsh-codex-sync/syncstate', { credentials: 'same-origin' })
      const state = await stateRes.json().catch(() => null)
      const run = state?.latestRun
      if (!stateRes.ok || !state) throw new Error(state?.error || String(stateRes.status))
      if (!run) { window.alert(zh ? '没有可回滚的导入记录。' : 'No import run to roll back.'); return }
      if (run.rolledBack) { window.alert(zh ? '上一次导入已经回滚过了。' : 'The last import run was already rolled back.'); return }
      if (!run.importedCount) {
        window.alert(zh ? '上一次导入没有新增会话（只有增量更新），无可回滚。' : 'The last import only updated existing sessions; nothing can be rolled back.')
        return
      }
      const when = run.at ? new Date(run.at).toLocaleString() : ''
      const ok = window.confirm(zh
        ? `回滚 ${when} 的导入？\n将删除该次新增的 ${run.importedCount} 个会话；仅更新的会话保留；含 DSH 续聊的会话会自动保留最新版本。`
        : `Roll back the import from ${when}?\nThis deletes ${run.importedCount} sessions newly added by that run; updated sessions are kept; sessions with DSH continuation are kept as the latest version.`)
      if (!ok) return
      const res = await fetch('/dsh-codex-sync/rollback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ runId: run.id }),
        credentials: 'same-origin',
      })
      const data = await res.json().catch(() => null)
      if (!res.ok || !data?.ok) throw new Error(data?.error || String(res.status))
      window.alert(formatResetResult(data, zh))
      try { window.dispatchEvent(new Event('dsh-codex-sync:reset')) } catch { /* ignore */ }
      void load()
    } catch (e) {
      window.alert((zh ? '回滚失败：' : 'Rollback failed: ') + (e?.message || String(e)))
    } finally {
      setResetting(false)
    }
  }
  const clearAllImports = async () => {
    if (resetting) return
    const ok = window.confirm(zh
      ? '完全清空将删除所有已导入的 codex-* 会话，并清除项目决策、分区快照、导入历史和工作区创建记录。\n\n忽略名单、DSH 原生会话和 Codex 源数据会保留；在 DSH 里续聊过的会话会自动保留最新版本。\n\n此操作不可撤销，继续？'
      : 'Clear all deletes every imported codex-* session and clears project decisions, section snapshots, import history and created-workspace records.\n\nIgnore list, native DSH sessions and Codex source data are kept; sessions continued in DSH are kept as the latest version.\n\nThis cannot be undone. Continue?')
    if (!ok) return
    setResetting(true)
    try {
      const res = await fetch('/dsh-codex-sync/reset-imports', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ scope: 'all', clearIgnore: false }),
        credentials: 'same-origin',
      })
      const data = await res.json().catch(() => null)
      if (!res.ok || !data?.ok) throw new Error(data?.error || String(res.status))
      window.alert(formatResetResult(data, zh))
      try { window.dispatchEvent(new Event('dsh-codex-sync:reset')) } catch { /* ignore */ }
      void load()
    } catch (e) {
      window.alert((zh ? '清空失败：' : 'Clear failed: ') + (e?.message || String(e)))
    } finally {
      setResetting(false)
    }
  }
  const names = {
    enableImport: [zh ? '允许导入/导出' : 'Enable import/export', zh ? '显示导入、导出与同步入口' : 'Show import/export entries'],
    autoImport: [zh ? '启动时自动导入' : 'Auto import at startup', zh ? '首次启动时增量同步 Codex 会话' : 'Incrementally sync Codex sessions on startup'],
    enableInstructions: [zh ? '注入 Codex 指令' : 'Inject Codex instructions', zh ? '使用 ~/.codex/instructions.md' : 'Use ~/.codex/instructions.md'],
    enableConfig: [zh ? '注入配置摘要' : 'Inject config summary', zh ? '显示 Codex config.toml 摘要' : 'Show Codex config.toml summary'],
    enableSkills: [zh ? '挂载 Codex 技能' : 'Mount Codex skills', zh ? '把 ~/.codex/skills 作为 DSH 技能' : 'Expose ~/.codex/skills as DSH skills'],
    mcpMirror: [zh ? '镜像 MCP 配置' : 'Mirror MCP config', zh ? '同步 ~/.codex/config.toml 的 MCP' : 'Sync MCP servers from ~/.codex/config.toml'],
  }
  const keys = ['enableImport', 'autoImport', 'enableInstructions', 'enableConfig', 'enableSkills', 'mcpMirror']
  return h('div', { style: { display: 'flex', flexDirection: 'column', gap: '12px', padding: '4px 0' } },
    h('div', { style: { fontSize: '13px', color: 'var(--dsw-alias-label-secondary)', lineHeight: '1.5' } },
      zh ? 'Codex Sync：从 Codex 导入会话、导出到 Codex，并管理技能/MCP 镜像与自动导入设置。' : 'Codex Sync: import Codex sessions, export to Codex, and manage skills/MCP mirroring and auto-import.'),
    h('div', { style: { display: 'flex', gap: '8px', flexWrap: 'wrap' } },
      h('button', { type: 'button', style: styles.primaryBtn, disabled: resetting || settings?.enableImport === false, onClick: () => setPicker('import') }, zh ? '导入 Codex 会话' : 'Import from Codex'),
      h('button', { type: 'button', style: styles.ghostBtn, disabled: resetting || settings?.enableImport === false, onClick: () => setPicker('export') }, zh ? '导出到 Codex' : 'Export to Codex'),
      h('button', { type: 'button', style: styles.ghostBtn, onClick: () => setStatusOpen(true) }, zh ? 'MCP 状态' : 'MCP status'),
      h('button', { type: 'button', style: styles.ghostBtn, disabled: resetting || settings?.enableImport === false, onClick: () => { void rollbackLastImport() } }, resetting ? (zh ? '处理中…' : 'Working…') : (zh ? '回滚上次导入' : 'Rollback last import')),
      h('button', { type: 'button', style: styles.ghostBtn, disabled: resetting || settings?.enableImport === false, onClick: () => { void clearAllImports() } }, zh ? '完全清空' : 'Clear all'),
    ),
    settings === null
      ? h('div', { style: { fontSize: '12px', color: 'var(--dsw-alias-label-tertiary)' } }, zh ? '加载中…' : 'Loading…')
      : h('div', { style: { display: 'flex', flexDirection: 'column', gap: '2px', marginTop: '2px' } },
        keys.map((key) => h('div', { key, style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '16px', padding: '7px 0', borderTop: '1px solid var(--dsw-alias-border-l1, rgba(127,127,127,.14))' } },
          h('div', null,
            h('div', { style: { fontSize: '13px', color: 'var(--dsw-alias-label-primary)' } }, (names[key] || [key])[0]),
            h('div', { style: { fontSize: '11px', color: 'var(--dsw-alias-label-secondary)', marginTop: '2px' } }, (names[key] || [key])[1]),
          ),
          h('button', {
            type: 'button',
            role: 'switch',
            'aria-checked': !!settings[key],
            style: Object.assign({}, styles.ghostBtn, { minWidth: '44px', padding: '3px 8px', fontSize: '11px' }, settings[key] ? { color: 'var(--dsw-alias-state-success-primary, #22c55e)', borderColor: 'var(--dsw-alias-state-success-primary, #22c55e)' } : {}),
            onClick: () => { void toggle(key, !settings[key]) },
          }, settings[key] ? 'ON' : 'OFF'),
        )),
      ),
    compat && compat.codex && compat.codex.warnings && compat.codex.warnings.length > 0
      ? h('div', { style: { fontSize: '11px', lineHeight: '1.5', color: 'var(--dsw-alias-state-warning-primary, #f59e0b)', whiteSpace: 'pre-wrap' } },
        (zh ? '兼容性提示：\n' : 'Compatibility warnings:\n') + compat.codex.warnings.join('\n'))
      : null,
    picker ? h(ImportPicker, { lang, mode: picker, onClose: () => setPicker(null) }) : null,
    statusOpen ? h(StatusModal, { lang, onClose: () => setStatusOpen(false) }) : null,
  )
}

function CodexImportedMark({ sessionId } = {}) {
  if (typeof sessionId !== 'string' || !sessionId.startsWith('codex-')) return null
  const zh = (() => { try { return readLang() === 'zh' } catch { return true } })()
  return h('span', {
    className: 'codex-imported-mark',
    title: zh ? '来自 Codex 的迁移会话' : 'Migrated from Codex',
  }, '⇄')
}

function SessionDetail({ rawId, summaryBody, lang }) {
  const zh = lang === 'zh'
  const [turns, setTurns] = useState(null)
  useEffect(() => {
    if (!rawId) return
    let alive = true
    void fetch(`/dsh-codex-sync/session-detail?rawId=${encodeURIComponent(rawId)}&limit=3`, { credentials: 'same-origin' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => { if (alive) setTurns(data?.turns || []) })
      .catch(() => { if (alive) setTurns([]) })
    return () => { alive = false }
  }, [rawId])
  return h('div', null,
    summaryBody ? h('div', null, String(summaryBody).slice(0, 320)) : null,
    turns && turns.length > 0 ? h('div', { style: { marginTop: '6px', borderTop: '1px solid var(--dsw-alias-border-l1, rgba(127,127,127,.14))', paddingTop: '6px' } },
      h('div', { style: { fontWeight: 600, marginBottom: '4px' } }, zh ? '最近几轮' : 'Recent turns'),
      turns.map((turn, index) => h('div', { key: index, style: { marginTop: '4px' } },
        h('span', { style: { color: 'var(--dsw-alias-label-tertiary)', fontWeight: 600 } }, turn.role === 'user' ? (zh ? '用户' : 'User') : (zh ? '助手' : 'Assistant')),
        h('div', null, (turn.text || '').slice(0, 600)),
      )),
    ) : null,
  )
}

/** This client plugin's entry name. */
exports.name = 'dsh-codex-sync'
/** Slot registry surface. */
exports.inject = ['slots']

/**
 * Mount the Sync settings trigger through the official additive `shell.overlay` slot.
 * Expanded view portals it into the workspace section header as a normal flex child;
 * only the 56px collapsed rail uses fixed positioning below the native search button.
 */
exports.apply = function apply(ctx) {
  // The Workspace-header SyncMenu used to mount this; now the Sections
  // sidebar block and the Plugins config card are the first UI surfaces.
  try { ensureStylesInjected() } catch { /* ignore */ }
  const openSession = (id) => {
    try {
      const workspace = ctx.get('uiWorkspace')
      if (workspace && typeof workspace.openSession === 'function') workspace.openSession(id)
    } catch { /* navigation is best-effort */ }
  }
  ctx.slots.inject('shell.overlay', () => ctx.slots.register(
    {
      name: 'shell.overlay',
      id: 'codex-sections-sidebar',
      order: 90,
    },
    (props) => h(CodexSectionsSidebar, { openSession }),
  ))
  ctx.slots.inject('plugins.bundle.config', () => ctx.slots.register(
    {
      name: 'plugins.bundle.config',
      key: 'dsh-codex-sync',
    },
    CodexSyncPluginCard,
  ))
  ctx.slots.inject('sidebar.session.row.leading', () => ctx.slots.register(
    {
      name: 'sidebar.session.row.leading',
      id: 'codex-imported-mark',
      order: 50,
    },
    (props) => h(CodexImportedMark, props),
  ))
}

return module.exports; } });
