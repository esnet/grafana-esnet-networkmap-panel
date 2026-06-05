import { BindableHTMLElement } from './lib/rubbercement.js';
import { sanitizeName } from './lib/esmap.js';

export class DebugColorMatchOverlay extends BindableHTMLElement {
  constructor() {
    super();
    this._data = null;       // full debugMatchData array from mapCanvas.debugMatchData
    this._context = null;    // normalized selection: { type, name, layer, nodeA?, nodeZ?, matchname?, event? }
    this._visible = false;
    this._position = null;   // { top, left } or { bottom, right }
  }

  // Primary entry point: called by EditingInterface when selection or traffic changes
  setContext(context, debugMatchData) {
    this._data = debugMatchData;
    this._context = context;
    this._visible = true;
    if (context?.event) {
      this._position = this._calcPositionFromEvent(context.event);
    } else if (context) {
      this._position = this._calcPositionFromDom(context);
    } else {
      this._position = { bottom: '40px', left: '20px' };
    }
    this.render();
  }

  // Backward-compat: show/hide used by old code paths
  setData(data) {
    this._data = data;
    this.render();
  }
  show() {
    this._visible = true;
    this.render();
  }
  hide() {
    this._visible = false;
    this.render();
  }

  // ── Positioning ──────────────────────────────────────────────────────────────

  _calcPositionFromEvent(event) {
    const mapEl = this.closest('esnet-map-canvas');
    if (!mapEl) return { top: '80px', left: '20px' };
    const mapBounds = mapEl.getBoundingClientRect();
    let offsetX = event.clientX - mapBounds.left + 16;
    let offsetY = event.clientY - mapBounds.top + 16;
    // boundary checking — if too close to right/bottom, flip
    const panelW = Math.min(450, mapBounds.width * 0.4);
    const panelH = Math.min(400, mapBounds.height * 0.5);
    if (offsetX + panelW > mapBounds.width) {
      return { bottom: `${mapBounds.height - (event.clientY - mapBounds.top) + 16}px`, right: `${mapBounds.width - (event.clientX - mapBounds.left) + 16}px` };
    }
    if (offsetY + panelH > mapBounds.height) {
      offsetY = event.clientY - mapBounds.top - panelH - 16;
    }
    return { top: `${Math.max(4, offsetY)}px`, left: `${Math.max(4, offsetX)}px` };
  }

  _calcPositionFromDom(context) {
    const mapEl = this.closest('esnet-map-canvas');
    if (!mapEl) return { top: '80px', left: '20px' };
    const mapBounds = mapEl.getBoundingClientRect();
    const sanitized = sanitizeName(context.name);
    const layer = context.layer ?? 0;
    let el;
    if (context.type === 'node') {
      el = mapEl.querySelector(`g.node.node-${sanitized}.l${layer}`);
    } else {
      el = mapEl.querySelector(`path.edge.edge-az-${sanitized}.l${layer}`);
    }
    if (!el) return { bottom: '40px', left: '20px' };
    const elBounds = el.getBoundingClientRect();
    const offsetX = elBounds.left - mapBounds.left + elBounds.width / 2 + 16;
    const offsetY = elBounds.top - mapBounds.top + elBounds.height / 2 + 16;
    return { top: `${Math.max(4, offsetY)}px`, left: `${Math.max(4, offsetX)}px` };
  }

  _positionStyle() {
    if (!this._position) return 'top: 80px; left: 20px;';
    return Object.entries(this._position).map(([k, v]) => `${k}: ${v}`).join('; ');
  }

  // ── Data filtering ───────────────────────────────────────────────────────────

  _layerDebug() {
    if (!this._data) return null;
    const layer = this._context?.layer ?? 0;
    return this._data[layer] ?? this._data[0] ?? null;
  }

  // ── Render helpers ───────────────────────────────────────────────────────────

  _renderThresholds(thresholds, label) {
    const steps = thresholds?.steps || thresholds;
    if (!steps?.length) return '';
    const swatches = steps.map(t =>
      `<span class="threshold-entry"><span class="threshold-swatch" style="background:${t.color}"></span>≥&thinsp;${this._formatNum(t.value)}</span>`
    ).join('');
    return `<div class="threshold-row"><span class="threshold-label">${label}:</span> ${swatches}</div>`;
  }

  // Format a number with thousands separators for readability (always en-US commas)
  _formatNum(n) {
    if (n == null) return '0';
    return Number(n).toLocaleString('en-US');
  }

  // Return a colored swatch span for the threshold that the given value falls into
  _thresholdSwatchFor(value, thresholds) {
    const steps = thresholds?.steps || thresholds;
    if (!steps?.length) return '';
    let match = null;
    for (const step of steps) {
      if (value >= step.value) match = step;
    }
    if (!match) return '';
    return `<span class="threshold-swatch contrib-swatch" style="background:${match.color}"></span>`;
  }

  _renderSummary() {
    if (!this._data || !this._data.length) {
      return '<p class="hint">No traffic data. Set traffic data and click a node or edge.</p>';
    }
    const rows = this._data.map(ld => {
      const srcF = ld.srcField || '(none)';
      const dstF = ld.dstField || '(none)';
      const epId = ld.endpointId || '(none)';
      const edgeThresh = this._renderThresholds(ld.thresholds, 'Edge thresholds');
      const nodeThresh = this._renderThresholds(ld.nodeThresholds, 'Node thresholds');
      return `<div class="summary-layer">
        <strong>Layer ${ld.layerIdx}</strong> — srcField: <code>${srcF}</code> | dstField: <code>${dstF}</code> | endpointId: <code>${epId}</code><br>
        Matched: <span class="matched-count">${ld.matchedRows.length}</span> | Unmatched: <span class="unmatched-count">${ld.unmatchedRows.length}</span>
        ${edgeThresh}${nodeThresh}
      </div>`;
    }).join('');
    return rows + '<p class="hint">Click a node or edge to see detailed diagnostics.</p>';
  }

  _renderNodeContext(ld) {
    const name = this._context.name;
    const contrib = ld.nodeContributions?.[name];

    // Contributions
    let contribHtml = '<p><em>No traffic contributions recorded for this node.</em></p>';
    if (contrib && (contrib.in.length || contrib.out.length)) {
      const inSum = contrib.in.reduce((s, e) => s + (e.value || 0), 0);
      const outSum = contrib.out.reduce((s, e) => s + (e.value || 0), 0);
      const inDetail = contrib.in.length
        ? contrib.in.map(e => `${this._thresholdSwatchFor(e.value, ld.nodeThresholds)}${this._formatNum(e.value)} <em>(${e.edgeName || '?'})</em>`).join(' + ') + ` = <strong>${this._formatNum(inSum)}</strong>`
        : '0';
      const outDetail = contrib.out.length
        ? contrib.out.map(e => `${this._thresholdSwatchFor(e.value, ld.nodeThresholds)}${this._formatNum(e.value)} <em>(${e.edgeName || '?'})</em>`).join(' + ') + ` = <strong>${this._formatNum(outSum)}</strong>`
        : '0';
      contribHtml = `<div class="contrib-block">
        <div>In: ${inDetail}</div>
        <div>Out: ${outDetail}</div>
      </div>`;
    }

    // Matched rows involving this node
    const matchedRows = (ld.matchedRows || []).filter(r => {
      const parts = (r.matchedEdge || '').split('--');
      return r.srcValue === name || r.dstValue === name || parts.includes(name);
    });
    const matchedHtml = matchedRows.length
      ? `<table>
          <tr><th>Src (${ld.srcField})</th><th>Dst (${ld.dstField})</th><th>Edge</th><th>Match</th><th>AZ</th><th>ZA</th></tr>
          ${matchedRows.map(r => `<tr>
            <td>${r.srcValue}</td><td>${r.dstValue}</td>
            <td class="sel">${r.matchedEdge || ''}</td>
            <td class="match-${r.matchedBy}">${r.matchedBy}${r.reversed ? '*' : ''}</td>
            <td>${r.azValue != null ? this._formatNum(r.azValue) : ''}</td><td>${r.zaValue != null ? this._formatNum(r.zaValue) : ''}</td>
          </tr>`).join('')}
        </table>`
      : '<p><em>No matched rows reference this node.</em></p>';

    // Unmatched rows mentioning this node
    const unmatchedRows = (ld.unmatchedRows || []).filter(r =>
      r.srcValue === name || r.dstValue === name
    );
    const unmatchedHtml = unmatchedRows.length
      ? `<table>
          <tr><th>Src (${ld.srcField})</th><th>Dst (${ld.dstField})</th><th>Selectors tried</th><th>Near-miss hint</th></tr>
          ${unmatchedRows.map(r => `<tr class="unmatched-row">
            <td>${r.srcValue}</td><td>${r.dstValue}</td>
            <td class="sel">${r.selectors.forward} / ${r.selectors.reverse} / ${r.selectors.singleId}</td>
            <td>${(r.nearMisses || []).slice(0, 2).map(nm => `<div class="near-miss">${nm.reason}</div>`).join('') || '<em>none</em>'}</td>
          </tr>`).join('')}
        </table>`
      : '<p><em>No unmatched rows reference this node by name.</em></p>';

    const layerInfo = `<div class="field-config">srcField: <code>${ld.srcField}</code> | dstField: <code>${ld.dstField}</code> | endpointId: <code>${ld.endpointId}</code></div>`;
    const threshHtml = this._renderThresholds(ld.nodeThresholds, 'Node thresholds');

    return `
      <h3 class="ctx-title">Node: ${name}</h3>
      ${layerInfo}
      ${threshHtml}
      <h4>Traffic Contributions</h4>
      ${contribHtml}
      <h4>Matched rows via this node (${matchedRows.length})</h4>
      ${matchedHtml}
      <h4>Unmatched rows mentioning this node (${unmatchedRows.length})</h4>
      ${unmatchedHtml}`;
  }

  _renderEdgeContext(ld) {
    const name = this._context.matchname || this._context.name;
    const nodeA = this._context.nodeA;
    const nodeZ = this._context.nodeZ;

    // Field config + edge hash key
    const hashIdx = ld.edgeHash?.[name];
    const layerInfo = `<div class="field-config">
      srcField: <code>${ld.srcField}</code> | dstField: <code>${ld.dstField}</code> | endpointId: <code>${ld.endpointId}</code>
      | edge key: <code>${name}</code>${hashIdx !== undefined ? ` → index ${hashIdx}` : ' <em>(not in edge hash)</em>'}
    </div>`;

    // Alternative endpoint IDs
    const altIds = (ld.availableEndpointIds || []).filter(k => k !== ld.endpointId);
    const altHtml = altIds.length
      ? `<div class="hint">Tip: also available endpointId keys: ${altIds.map(k => `<code>${k}</code>`).join(', ')}</div>`
      : '';

    const threshHtml = this._renderThresholds(ld.thresholds, 'Edge thresholds');

    // Matched traffic rows for this edge
    const matchedRows = (ld.matchedRows || []).filter(r => r.matchedEdge === name);
    const matchedHtml = matchedRows.length
      ? `<table>
          <tr><th>Src (${ld.srcField})</th><th>Dst (${ld.dstField})</th><th>Match type</th><th>AZ value</th><th>ZA value</th></tr>
          ${matchedRows.map(r => `<tr>
            <td>${r.srcValue}</td><td>${r.dstValue}</td>
            <td class="match-${r.matchedBy}">${r.matchedBy}${r.reversed ? ' (reversed)' : ''}</td>
            <td>${r.azValue != null ? this._formatNum(r.azValue) : ''}</td><td>${r.zaValue != null ? this._formatNum(r.zaValue) : ''}</td>
          </tr>`).join('')}
        </table>`
      : '<p><em>No traffic rows matched this edge.</em></p>';

    // Near-miss unmatched rows
    const nearMissRows = (ld.unmatchedRows || []).filter(r =>
      r.nearMisses?.some(nm => nm.edgeKey === name)
    );
    const nearMissHtml = nearMissRows.length
      ? `<table>
          <tr><th>Src</th><th>Dst</th><th>Near-miss reason</th></tr>
          ${nearMissRows.map(r => {
            const nm = r.nearMisses.find(nm => nm.edgeKey === name);
            return `<tr class="unmatched-row">
              <td>${r.srcValue}</td><td>${r.dstValue}</td>
              <td class="near-miss">${nm.reason}</td>
            </tr>`;
          }).join('')}
        </table>`
      : '<p><em>No near-miss rows for this edge.</em></p>';

    // Node contributions via this edge
    let nodeContribHtml = '';
    const renderContrib = (nodeName, role) => {
      const contrib = ld.nodeContributions?.[nodeName];
      if (!contrib) return `<div><strong>${nodeName}</strong> (${role}): no contributions recorded</div>`;
      const inAddends = contrib.in.filter(e => e.edgeName === name);
      const outAddends = contrib.out.filter(e => e.edgeName === name);
      const inSum = inAddends.reduce((s, e) => s + (e.value || 0), 0);
      const outSum = outAddends.reduce((s, e) => s + (e.value || 0), 0);
      return `<div class="contrib-block">
        <strong>${nodeName}</strong> (${role})
        <div>In: ${inAddends.map(e => `${this._thresholdSwatchFor(e.value, ld.nodeThresholds)}${this._formatNum(e.value)}`).join(' + ') || '0'} = ${this._formatNum(inSum)}</div>
        <div>Out: ${outAddends.map(e => `${this._thresholdSwatchFor(e.value, ld.nodeThresholds)}${this._formatNum(e.value)}`).join(' + ') || '0'} = ${this._formatNum(outSum)}</div>
      </div>`;
    };
    if (nodeA) nodeContribHtml += renderContrib(nodeA, 'A-end');
    if (nodeZ) nodeContribHtml += renderContrib(nodeZ, 'Z-end');
    if (!nodeContribHtml) nodeContribHtml = '<p><em>No node endpoint data available.</em></p>';

    return `
      <h3 class="ctx-title">Edge: ${name}</h3>
      ${layerInfo}
      ${threshHtml}
      ${altHtml}
      <h4>Matched traffic (${matchedRows.length})</h4>
      ${matchedHtml}
      <h4>Near-miss rows (${nearMissRows.length})</h4>
      ${nearMissHtml}
      <h4>Node contributions via this edge</h4>
      ${nodeContribHtml}`;
  }

  _renderBody() {
    if (!this._visible) return '';
    if (!this._context) return this._renderSummary();
    const ld = this._layerDebug();
    if (!ld) return this._renderSummary();
    if (this._context.type === 'node') return this._renderNodeContext(ld);
    if (this._context.type === 'edge') return this._renderEdgeContext(ld);
    return this._renderSummary();
  }

  // ── Main render ──────────────────────────────────────────────────────────────

  // Update panel position in-place after map pan/zoom without a full re-render
  reposition() {
    if (!this._visible || !this._context) return;
    this._position = this._calcPositionFromDom(this._context);
    const panel = this.shadow?.querySelector('.debug-panel');
    if (!panel) return;
    ['top', 'left', 'bottom', 'right'].forEach(p => { panel.style[p] = ''; });
    if (this._position) {
      Object.entries(this._position).forEach(([k, v]) => { panel.style[k] = v; });
    }
  }

  render() {
    if (!this.shadow) {
      this.shadow = document.createElement('div');
      this.append(this.shadow);
    }
    if (!this._visible) {
      this.shadow.innerHTML = '';
      return;
    }
    this.shadow.innerHTML = `
      <style>
        .debug-panel {
          position: absolute;
          background: #fff;
          color: #111;
          max-height: min(50vh, 400px);
          max-width: min(450px, 40vw);
          min-width: 280px;
          overflow: auto;
          padding: 10px 14px;
          border-radius: 6px;
          box-shadow: 0 4px 16px rgba(0,0,0,0.35);
          z-index: 200;
          font-size: 0.82rem;
          pointer-events: auto;
          box-sizing: border-box;
        }
        .debug-panel td, .debug-panel th { padding-left: 6px; padding-right:6px; }
        .debug-panel h3.ctx-title { margin: 0 0 4px; font-size: 1rem; }
        .debug-panel h4 { margin: 10px 0 4px; font-size: 0.85rem; border-bottom: 1px solid #ddd; padding-bottom: 2px; }
        .debug-panel table { border-collapse: collapse; width: 100%; margin-bottom: 4px; font-size: 0.8rem; }
        .debug-panel th, td { border: 1px solid #ddd; padding: 3px 6px; text-align: left; vertical-align: top; }
        .debug-panel th { background: #f2f2f2; }
        .debug-panel .unmatched-row { background: #fff8e1; }
        .debug-panel .near-miss { color: #c44; font-size: 0.78rem; }
        .debug-panel .sel { font-family: monospace; font-size: 0.78rem; }
        .debug-panel .match-forward { color: #2a7a2a; }
        .debug-panel .match-reverse { color: #1a5ca8; }
        .debug-panel .match-singleId, .debug-panel .match-singleIdNodeOnly { color: #7a5a00; }
        .debug-panel .contrib-block { background: #f8f8f8; border-left: 3px solid #aaa; padding: 4px 8px; margin-bottom: 4px; font-family: monospace; font-size: 0.8rem; }
        .debug-panel .field-config { font-size: 0.78rem; color: #555; margin-bottom: 4px; }
        .debug-panel .summary-layer { border: 1px solid #eee; border-radius: 3px; padding: 4px 8px; margin-bottom: 4px; }
        .debug-panel .matched-count { color: #2a7a2a; font-weight: bold; }
        .debug-panel .unmatched-count { color: #c44; font-weight: bold; }
        .debug-panel .hint { font-size: 0.78rem; color: #555; background: #f0f4ff; border-left: 3px solid #88a; padding: 3px 6px; margin: 4px 0; }
        .debug-panel code { background: #f0f0f0; padding: 1px 3px; border-radius: 2px; font-size: 0.82em; }
        .debug-panel .close-btn { float: right; cursor: pointer; font-weight: bold; font-size: 1.1rem; line-height: 1; padding: 0 2px; color: #666; }
        .debug-panel .close-btn:hover { color: #111; }
        .debug-panel .threshold-row { font-size: 0.78rem; color: #444; margin: 3px 0; display: flex; align-items: center; flex-wrap: wrap; gap: 4px; }
        .debug-panel .threshold-label { color: #666; margin-right: 2px; }
        .debug-panel .threshold-entry { display: inline-flex; align-items: center; gap: 3px; white-space: nowrap; }
        .debug-panel .threshold-swatch { display: inline-block; width: 10px; height: 10px; border-radius: 2px; border: 1px solid rgba(0,0,0,0.2); flex-shrink: 0; }
        .debug-panel .contrib-swatch { vertical-align: middle; margin-right: 2px; }
      </style>
      <div class="debug-panel" style="${this._positionStyle()}">
        <span class="close-btn" id="debug_close">&times;</span>
        <strong>Traffic Match Debugger</strong>
        ${this._renderBody()}
      </div>
    `;
    this.bindEvents({
      '#debug_close@onclick': this.hide.bind(this)
    });
  }
}

customElements.get('debug-color-match-overlay') || customElements.define('debug-color-match-overlay', DebugColorMatchOverlay);
