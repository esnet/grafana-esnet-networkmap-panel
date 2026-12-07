import * as pubsub from './lib/pubsub.js';
import * as utils from './lib/utils.js';
const PubSub = pubsub.PubSub;
import { BindableHTMLElement } from './lib/rubbercement.js';
import * as constants from '../constants.js';
import { signals } from '../signals.js';
import DOMPurify from './lib/purify.es.mjs';
import './DebugColorMatchOverlay.component.js';

const LAVENDER = "rgb(202, 149, 229)";

class EditingInterface extends BindableHTMLElement {
    constructor(topology) {
        super();
        this.srcDstOptions = [];
        this._editMode = null;
        this._edgeEditMode = false; // edge edit turned on when we enter edit mode.
        this._nodeEditMode = false;
        this._selection = false;
        this._dialog = false;
        this._selectedLayer = 0;
        this._spliceIndex = null;
        this._formTouched = false;
        this._debugActive = false;
        this._currentEditSelection = null; // tracks latest EDIT_SELECTION_SET value in-memory
        this._currentNormalSelection = null; // tracks latest SELECTION_SET value in-memory
    }

    // connect component
    connectedCallback() {
      this.render();
    }

    setMapCanvas(mapCanvas){
        this.mapCanvas = mapCanvas;
        this.setEditing(this.mapCanvas.lastValue(signals.EDITING_SET));

        this.setEditNodeData(this.mapCanvas.lastValue(signals.private.EDIT_NODE_DIALOG_VISIBLE));
        this.mapCanvas.listen(signals.private.EDIT_NODE_DIALOG_VISIBLE, (evtData)=>{
            this.setEditNodeData(evtData);
            this.render();
        });

        this.setEditEdgeData(this.mapCanvas.lastValue(signals.private.EDIT_EDGE_DIALOG_VISIBLE));
        this.mapCanvas.listen(signals.private.EDIT_EDGE_DIALOG_VISIBLE, (evtData)=>{
            this.setEditEdgeData(evtData);
            this.render();
        });

        this.setEditSelection(this.mapCanvas.lastValue(signals.private.EDIT_SELECTION_SET));
        this.mapCanvas.listen(signals.private.EDIT_SELECTION_SET, (evtData)=>{
            this._currentEditSelection = evtData;
            this.setEditSelection(evtData);
            this.render();
            // edit-mode selection always takes priority for the debug overlay
            if (this._debugActive) this._updateDebugOverlay(evtData);
        });

        // Normal-mode selection: track in-memory and update debug if active
        this.mapCanvas.listen(signals.SELECTION_SET, (evtData) => {
            this._currentNormalSelection = evtData;
            if (this._debugActive && !this._currentEditSelection) {
                this._updateDebugOverlay(evtData);
            }
        });
        this.mapCanvas.listen(signals.SELECTION_CLEARED, () => {
            this._currentNormalSelection = null;
            if (this._debugActive && !this._currentEditSelection) {
                this._updateDebugOverlay(null);
            }
        });
        this.mapCanvas.listen(signals.TRAFFIC_UPDATED, () => {
            if (this._debugActive) {
                const sel = this._currentEditSelection || this._currentNormalSelection;
                this._updateDebugOverlay(sel);
            }
        });
        this.mapCanvas.listen(signals.TOPOLOGY_UPDATED, () => {
            if (this._debugActive) {
                const sel = this._currentEditSelection || this._currentNormalSelection;
                this._updateDebugOverlay(sel);
            }
        });

        this.setEditing(this.mapCanvas.lastValue(signals.EDITING_SET));
        this.mapCanvas.listen(signals.EDITING_SET, (newMode)=>{
            this.setEditing(newMode);
            this.render();
        });

        // Reposition debug panel when the map pans or zooms
        const attachMoveListener = () => {
            this.mapCanvas.map?.leafletMap?.on('move', () => {
                if (this._debugActive) {
                    this.shadow?.querySelector("#debug_overlay")?.reposition();
                }
            });
        };
        this.mapCanvas.listen(signals.MAP_CREATED, attachMoveListener);
        attachMoveListener(); // in case the map is already created
    }

    setEditMode(evtData){
        if(evtData === null || evtData === undefined){
            this._edgeEditMode = false;
            this._nodeEditMode = false;
            this._selectedObject = null;
            this._selectedLayer = null;
            this._dialog = null;
            this._spliceIndex = null;
        }
        let lastEdit = this.mapCanvas.lastValue(signals.private.EDIT_SELECTION_SET);
        if(evtData && evtData['mode'] === "edge"){
            this._edgeEditMode = evtData['value'];
            this._nodeEditMode = false;
            if(lastEdit?.type == "edges"){
                this.setEditSelection(lastEdit);
            }
        } 
        if(evtData && evtData['mode'] === "node"){
            this._edgeEditMode = false;
            this._nodeEditMode = evtData['value'];
            if(lastEdit?.type == "nodes"){
                this.setEditSelection(lastEdit);
            }
        }
        if(evtData && evtData['mode'] === "off"){
            this._edgeEditMode = false;
            this._nodeEditMode = false;
        }
        this.mapCanvas?.map?.esmap?.editEdgeMode(this._edgeEditMode);
        this.mapCanvas?.map?.esmap?.editNodeMode(this._nodeEditMode);
    }

    setEditing(mode){
        if(!mode){
          this._editMode = false;
          this.setEditMode(null);
        } else {
          this._editMode = true;
          this.setEditMode({ mode: mode, value: true })
        }
        this.render();
    }

    setEditNodeData(evtData){
        if(evtData){
            this._selectedObject = evtData['object'];
            this._selectedType = evtData['type'];
            this._spliceIndex = evtData['index'];
            this.selectedLayer = evtData['layer'];
            this._dialog = "node";
        } else {
            this._dialog = false;
        }
    }

    setEditEdgeData(evtData){
        if(evtData){
            this._selectedObject = evtData['object'];
            this._selectedType = evtData['type'];
            this._spliceIndex = evtData['index'];
            this._selectedLayer = evtData['layer'];
            this.setSrcDstOptions();
            this.dialog = "edge";  // use setter so render() fires
        } else {
            this.dialog = false;
        }
    }

    setEditSelection(evtData){
        if(!evtData){
            this._formTouched = false;
            this._selectedObject = null;
            this._spliceIndex = null;
            this._selectedLayer = 0;
            this._selectedType = null;
            return
        }
        this._formTouched = false;
        this._selectedObject = evtData['object'];
        this._spliceIndex = evtData['index'];
        this._selectedLayer = evtData['layer'];
        this._selectedType = evtData['type'];
    }

    //////////////////////////////////////
    // setters and getters
    set editMode(newValue){
        this.render();
    }
    get editMode(){
        return this._editMode;
    }
    set edgeEditMode(newValue){
        this._edgeEditMode = newValue;
        this.render();
    }
    get edgeEditMode(){
        return this._edgeEditMode;
    }
    set nodeEditMode(newValue){
        this._nodeEditMode = newValue;
        this.render();
    }
    get nodeEditMode(){
        return this._nodeEditMode;
    }
    set dialog(newValue){
        this._dialog = newValue;
        this.render();
    }
    get dialog(){
        return this._dialog;
    }
    set selectedLayer(newValue){
        this._selectedLayer = newValue;
        this.setSrcDstOptions();
    }
    get selectedLayer(){
        return this._selectedLayer;
    }
    // end setters and getters
    //////////////////////////////////

    ///////////////////////////
    // event bindings
    toggleNodeEdit(e){
        e.stopPropagation(); // avoid bug in leaflet
        this.mapCanvas.emit(signals.private.EDIT_SELECTION_SET, null);
        const lastEditMode = this.mapCanvas.lastValue(signals.EDITING_SET);
        this.mapCanvas.setEditMode(lastEditMode === "node" ? "off" : "node");
    }
    toggleEdgeEdit(e){
        e.stopPropagation(); // avoid bug in leaflet
        this.mapCanvas.emit(signals.private.EDIT_SELECTION_SET, null);
        const lastEditMode = this.mapCanvas.lastValue(signals.EDITING_SET);
        this.mapCanvas.setEditMode(lastEditMode === "edge" ? "off" : "edge");
    }
    showAddNodeDialog(e){
        e.stopPropagation(); // avoid bug in leaflet
        // if we've arrived here from the edge dialog, don't reset layer state information...
        if(this.dialog != "edge"){
            this._selectedLayer = 0;
        }
        this._selectedObject = null;
        this._spliceIndex = null;
        this.mapCanvas.emit(signals.private.EDIT_NODE_DIALOG_VISIBLE, {object: null, index: null, layer: this._selectedLayer, type: "nodes"});
        this.dialog = "node";
    }
    showAddEdgeDialog(e){
        e.stopPropagation(); // avoid bug in leaflet
        this._selectedLayer = 0;
        this._selectedObject = null;
        this._spliceIndex = null;
        this.setSrcDstOptions();
        this.mapCanvas.emit(signals.private.EDIT_EDGE_DIALOG_VISIBLE, {object: null, index: null, layer: this._selectedLayer, type: "edges"});
        this.dialog = "edge";
    }
    hideDialogs(e){
        e?.stopPropagation(); // avoid bug in leaflet
        this.mapCanvas.emit(signals.private.EDIT_NODE_DIALOG_VISIBLE, null);
        this.mapCanvas.emit(signals.private.EDIT_EDGE_DIALOG_VISIBLE, null);
    }
    showSrcDst(event){
        this.selectedLayer = event.target.value;
    }

    updateMapNodes(event){
        event.preventDefault(); // this is triggered on form submit. Prevent normal form submission.

        var nodeLayer = this.shadow.querySelector('#node_layer').value;
        var nodeName = this.shadow.querySelector('#node_name').value;
        var nodeDisplayName = this.shadow.querySelector('#node_display_name').value;
        var nodeSvg = this.shadow.querySelector('#node_svg').value;
        var nodeTooltip = this.shadow.querySelector('#node_tooltip').value;
        var nodeLat = this.shadow.querySelector('#node_lat').value;
        var nodeLng = this.shadow.querySelector('#node_lng').value;

        const selectedChildren = document.querySelectorAll('#node_children option:checked');
        const nodeChildren = Array.from(selectedChildren).map((el) => el.value);

        // ensure we're in an svg context for dompurify (crappy hack)
        nodeSvg = `<svg>${nodeSvg}</svg>`;
        // explicitly allow foreignobject for complex map nodes (still filters e.g. <script>)
        var svgContent = DOMPurify.sanitize(nodeSvg, {ADD_TAGS: ["foreignobject"]});
        // excise start/end svg tags (crappy hack)
        svgContent = svgContent.replace(/^<svg>/, "").replace(/<\/svg>$/, "")

        var newNode = {
          name: nodeName,
          color: this.mapCanvas.options?.layers?.[nodeLayer]?.color || LAVENDER,
          meta: {
            display_name: nodeDisplayName,
            svg: svgContent,
            template: nodeTooltip,
          },
          coordinate: [parseFloat(nodeLat), parseFloat(nodeLng)],
          children: nodeChildren,
        }

        this.updateLayerNodes(nodeLayer, newNode, this._spliceIndex);
        this._formTouched = false;
    }
    updateLayerNodes(layer, node, spliceIndex){
        const newTopology = [];
        var defaultLayer = {"nodes":[], "edges": []};
        for(let i=0; i<constants.LAYER_LIMIT; i++){
            newTopology.push(JSON.parse(JSON.stringify(this.mapCanvas?._topology?.[i] || defaultLayer)));
        }
        // coerce to int
        layer = +layer;
        if(spliceIndex === null){
            newTopology[layer].nodes.push(node);
            this.mapCanvas.emit(signals.NODE_CREATED, {"layer": layer, "node": node });
        } else {
            let oldNode = newTopology[layer].nodes.splice(spliceIndex, 1, node); // 'splice' arguments: index, numOfEntriesToReplace, newEntry, [newEntry...]
            this.mapCanvas.emit(signals.NODE_UPDATED, {"layer": layer, "node": node, "oldNode": oldNode });
        }
        this.mapCanvas.setTopology(newTopology);

        this.hideDialogs();

        setTimeout(()=>{
            this.mapCanvas.emit(signals.EDGE_SNAP, {"node": node, "layer": layer });
            this.mapCanvas?.map?.renderMap(); // repaint re-renders the topology layers
        }, 10);
    }
    renderEdgePreview(style) {
        const W = 100, H = 50, cx = W / 2;
        const az = `M 8 ${H/2 - 4} Q ${cx} ${H/2 - 14} ${W-8} ${H/2 - 4}`;
        const za = `M ${W-8} ${H/2 + 4} Q ${cx} ${H/2 + 14} 8 ${H/2 + 4}`;
        const center = `M 8 ${H/2} Q ${cx} ${H/2 - 10} ${W-8} ${H/2}`;
        const azHalf = `M 8 ${H/2} Q ${cx/2} ${H/2 - 10} ${cx} ${H/2}`;
        const zaHalf = `M ${W-8} ${H/2} Q ${W - cx/2} ${H/2 - 10} ${cx} ${H/2}`;

        let paths = '';
        if (style === 'split') {
            paths = `<path d="${azHalf}" stroke="#e63946" stroke-width="2.5" fill="none"/>
                     <path d="${zaHalf}" stroke="#2a9d8f" stroke-width="2.5" fill="none"/>
                     <circle cx="${cx}" cy="${H/2}" r="2.5" fill="#888"/>`;
        } else if (style === 'unidirectional') {
            paths = `<path d="${center}" stroke="#e63946" stroke-width="2.5" fill="none"/>`;
        } else if (style === 'none') {
            paths = `<path d="${center}" stroke="#ccc" stroke-width="1.5" stroke-dasharray="4 3" fill="none"/>
                     <circle cx="${cx}" cy="${H/2}" r="4" fill="#888" opacity="0.5"/>`;
        } else {
            // bidirectional (default)
            paths = `<path d="${az}" stroke="#e63946" stroke-width="2.5" fill="none"/>
                     <path d="${za}" stroke="#2a9d8f" stroke-width="2.5" fill="none"/>`;
        }
        return `<svg id="edge_preview_svg" width="${W}" height="${H}" style="border:1px solid #ddd; border-radius:4px; background:#f8f8f8; display:block;">
          ${paths}
        </svg>`;
    }

    updateEdgePreview(){
        const style = this.shadow.querySelector('#edge_style')?.value || '';
        const cell = this.shadow.querySelector('#edge_preview_cell');
        if (cell) cell.innerHTML = this.renderEdgePreview(style);
    }

    _readEdgeStyleFields(){
        // Read style fields from the edge dialog form
        const edgeStyle = this.shadow.querySelector('#edge_style')?.value || null;
        const badgeTemplate = this.shadow.querySelector('#edge_badge_template')?.value || null;
        const q1 = this.shadow.querySelector('#edge_badge_q1')?.checked;
        const mid = this.shadow.querySelector('#edge_badge_mid')?.checked;
        const q3 = this.shadow.querySelector('#edge_badge_q3')?.checked;
        return {
            edgeStyle: edgeStyle || undefined,
            badgeTemplate: badgeTemplate || undefined,
            showBadges: (q1 !== undefined) ? [!!q1, !!mid, !!q3] : undefined,
        };
    }

    createMapEdge(e){
        e.stopPropagation();
        var edge_layer = this.shadow.querySelector('#edge_layer').value;
        const styleFields = this._readEdgeStyleFields();

        const newTopology = [];
        var defaultLayer = {"nodes":[], "edges": []};
        for(let i=0; i<constants.LAYER_LIMIT; i++){
            newTopology.push(JSON.parse(JSON.stringify(this.mapCanvas?._topology?.[i] || defaultLayer)));
        }

        // Edit scenario: update existing edge meta style fields only
        if(this._selectedObject && this._spliceIndex !== null){
            const edge = newTopology[edge_layer].edges[this._spliceIndex];
            if(edge){
                edge.meta = edge.meta || {};
                if(styleFields.edgeStyle !== undefined) edge.meta.edgeStyle = styleFields.edgeStyle || undefined;
                if(styleFields.badgeTemplate !== undefined) edge.meta.badgeTemplate = styleFields.badgeTemplate;
                if(styleFields.showBadges !== undefined) edge.meta.showBadges = styleFields.showBadges;
                this.mapCanvas.emit(signals.EDGE_UPDATED, { edge, layer: edge_layer });
                this.mapCanvas.setTopology(newTopology);
                this.hideDialogs();
            }
            return;
        }

        // Create scenario
        var node_source = this.shadow.querySelector('#node_source').value;
        var node_destination = this.shadow.querySelector('#node_destination').value;

        var coordinates = [null, null];
        for (let i = 0; i < newTopology[edge_layer].nodes.length; i++) {
          if (newTopology[edge_layer].nodes[i].name === node_source) {
            coordinates[0] = newTopology[edge_layer].nodes[i].coordinate;
          }
          if (newTopology[edge_layer].nodes[i].name === node_destination) {
            coordinates[1] = newTopology[edge_layer].nodes[i].coordinate;
          }
        }
        let newEdge = {
          name: node_source + '--' + node_destination,
          meta: {
            endpoint_identifiers: {},
            ...(styleFields.edgeStyle ? { edgeStyle: styleFields.edgeStyle } : {}),
            ...(styleFields.badgeTemplate ? { badgeTemplate: styleFields.badgeTemplate } : {}),
            ...(styleFields.showBadges ? { showBadges: styleFields.showBadges } : {}),
          },
          layer: edge_layer,
          azColor: this.mapCanvas.options?.layers?.[edge_layer]?.color || LAVENDER,
          zaColor: this.mapCanvas.options?.layers?.[edge_layer]?.color || LAVENDER,
          coordinates: coordinates,
          children: [],
        };

        let endpointId = this.mapCanvas.options?.layers?.[edge_layer]?.endpointId
        newEdge.meta.endpoint_identifiers[endpointId] = [node_source, node_destination];

        newTopology[edge_layer].edges.push(newEdge);

        this.mapCanvas.emit(signals.EDGE_CREATED, {
            "layer": edge_layer,
            "source": node_source,
            "destination": node_destination,
            "edge": newEdge
        });

        this.mapCanvas.setTopology(newTopology);
        this.hideDialogs();

        setTimeout(function () {
            this.mapCanvas?.map?.renderMap();
        }, 100);
    }

    showDebugOverlay(e){
        if (!this.mapCanvas?.options?.enableMatchDebugging) return;
        const overlay = this.shadow.querySelector("#debug_overlay");
        if (!overlay) return;
        if (this._debugActive) {
            this._debugActive = false;
            overlay.hide();
        } else {
            this._debugActive = true;
            // Edit-mode selection takes priority over normal-mode selection
            const sel = this._currentEditSelection || this._currentNormalSelection;
            const ctx = sel ? this._normalizeSelection(sel) : null;
            overlay.setContext(ctx, this.mapCanvas.debugMatchData);
        }
        // Update button state directly — avoid calling render() which recreates the overlay
        const btn = this.shadow.querySelector("#debug_color_match");
        if (btn) {
            btn.classList.toggle("debug-active", this._debugActive);
            btn.textContent = `Debug${this._debugActive ? " \u2713" : ""}`;
        }
    }

    _normalizeSelection(evtData) {
        if (!evtData) return null;
        // EDIT_SELECTION_SET: { object, index, layer, type: "nodes"|"edges" }
        // SELECTION_SET:      { selection, event, layer, type: "node"|"edge" }
        const isEditMode = evtData.object !== undefined;
        const d = isEditMode ? evtData.object : evtData.selection;
        if (!d) return null;
        const rawType = evtData.type || '';
        const type = (rawType === 'nodes' || rawType === 'node') ? 'node' : 'edge';
        return {
            type,
            name: d.name,
            layer: evtData.layer ?? 0,
            nodeA: d.nodeA || null,
            nodeZ: d.nodeZ || null,
            matchname: d._matchname || d.name,
            event: isEditMode ? null : (evtData.event || null)
        };
    }

    _updateDebugOverlay(evtData) {
        const overlay = this.shadow.querySelector("#debug_overlay");
        if (!overlay) return;
        const ctx = evtData ? this._normalizeSelection(evtData) : null;
        overlay.setContext(ctx, this.mapCanvas.debugMatchData);
    }

    deleteSelection(e){
        e.stopPropagation(); // avoid bug in leaflet
        var topology = this.mapCanvas.topology;
        var deleted = topology[this._selectedLayer][this._selectedType].splice(this._spliceIndex, 1);
        if(this._selectedType == "edges"){
            this.mapCanvas.emit(signals.EDGE_DELETED, {"edge": deleted[0], "layer":this._selectedLayer})
        }
        if(this._selectedType == "nodes"){
            this.mapCanvas.emit(signals.NODE_DELETED, {"node": deleted[0], "layer":this._selectedLayer})
        }
        this.mapCanvas.setTopology(topology);
        this.mapCanvas.refresh();
        this._selectedLayer = null;
        this._selectedType = null;
        this._spliceIndex = null;
        this._selectedObject = null;
        this.render();
    }

    disableScrolling(evt){
        evt.stopPropagation();
        this.mapCanvas.disableScrolling();
    }

    enableScrolling(evt){
        evt.stopPropagation();
        this.mapCanvas.enableScrolling();
    }
    // end eventbindings
    /////////////////////////////

    setSrcDstOptions(){
        let json = { nodes: [] };
        try {
          json = this.mapCanvas._topology[this._selectedLayer];
        } catch (e) {
          this.srcDstOptions = [];
          return
        }
        this.srcDstOptions = [];
        if(!json || !json.nodes) { this.render(); return; }
        for (let i = 0; i < json.nodes.length; i++) {
          let node = { name: null };
          node = json.nodes[i];
          if (node.name) {
            this.srcDstOptions.push(node.name);
          }
        }
        this.render()
    }

    renderSrcDstOptions(name){
        if (this.srcDstOptions.length === 0) {
          return `<div class="no-node-message">
              The Layer You&apos;ve Selected has no Nodes.
              <div class="add_node_link">
                Add Node
              </div>
            </div>`;
        }
        var optionsList = this.srcDstOptions.map((value, i) => {
            return `<option key=${i} value="${value}">${value}</option>`
        });
        return `<select id="${name}">${optionsList}</select>`;
    };

    toString(value){
        if(typeof(value) === "number" && !Number.isInteger(value)){
            return value.toFixed(3);
        }
        if(value){
            return value;
        }
        return "";
    }
    getFieldValue(objType, fieldName){
        let target = null;
        if(this._selectedType == objType && !!this._selectedObject){
            target = this._selectedObject
        }
        return this.toString(utils.resolvePath(target, fieldName));
    }
    markFormTouched(){
        this._formTouched = true;
    }

    renderChildNodeOptions(selectedNodeName, children){
        let childNodeOptions = "";

        let nodeList = this?.mapCanvas?.topology?.[this._selectedLayer]?.nodes || [];
        for(let i=0; i<nodeList.length; i++){
            if(nodeList[i].name != selectedNodeName){
                let isSelected = "";
                if(children.indexOf(nodeList[i].name) >= 0){
                    isSelected = "selected"
                }
                childNodeOptions += `<option value=${nodeList[i].name} ${isSelected}>${nodeList[i].name}</option>`
            }
        }
        return childNodeOptions
    }

    render(){
        if(!this.shadow){
            this.shadow = document.createElement("div");
            this.append(this.shadow);
        }
        let editModeOnlyButtonDisplay = this._editMode && "inline-block" || "none";
        let editModeOnlyToolsDisplay = this._editMode && "inline-block" || "none";
        if(this._formTouched){
            var dirtyForm = this.shadow.querySelector("#add_node_form");
        }

        let selectedLayerOptions = "";

        for(let i=0; i < (this.mapCanvas?.options?.layerLimit || constants.DEFAULT_LAYER_LIMIT); i++){
            selectedLayerOptions += `<option value='${i}' ${ parseInt(this._selectedLayer) === i && "selected" || ""}>
                ${ this?.mapCanvas?._options?.layers?.[i]?.name || "Layer "+(i+1) }
            </option>`;
        }

        this.shadow.innerHTML = `
            <style>
                .button-overlay { 
                    position: absolute;
                    z-index: 600;
                    margin-top: 12px;
                    margin-right: 12px;
                    right: 0;
                }
                .button-overlay > .button {
                   border-radius: 4px;
                   padding: 5px 10px;
                   margin-right: 5px;
                   box-shadow: 0px 0px 2px rgba(0, 0, 0, 0.5);
                   display: inline-block;
                   cursor: pointer;
                }
                .tools-overlay { 
                    position: absolute;
                    z-index: 600;
                    margin-top: 84px;
                    margin-left: 10px;
                    max-width:120px;
                }
                .tools-overlay > .button {
                    border-radius: 4px;
                    padding: 5px 10px;
                    margin-bottom: 10px;
                    box-shadow: 0px 0px 2px rgba(0, 0, 0, 0.5);
                    display: inline-block;
                    cursor: pointer;
                    width: max-content;
                }
                /* Debug button – a slightly different accent to signal a diagnostic tool */
                #debug_color_match {
                  background-color: var(--debug-bg, #2c3e50);   /* dark‑blue fallback */
                  color: var(--debug-fg, #ecf0f1);           /* light text */
                  margin-left: 0.5rem;                       /* small gap from Edit Nodes button */
                }

                /* Hover / focus state – keep consistency with other edit‑mode buttons */
                #debug_color_match:hover,
                #debug_color_match:focus {
                  background-color: var(--debug-bg-hover, #34495e);
                  cursor: pointer;
                }
                /* Active (toggled-on) state */
                #debug_color_match.debug-active {
                  outline: 2px solid #4fc3f7;
                  outline-offset: 1px;
                }

                .dialog {
                  position: absolute;
                  z-index: 10000;
                  width: 100%;
                  background: rgba(0,0,0,0.2);
                  height:100%;
                }

                .dialog .dialog-form {
                  border-radius: 5px;
                  padding:20px;
                  margin: 20px auto;
                  max-width:560px;
                  box-shadow: 3px 3px 13px black;
                  display: none;
                }

                .dialog .dialog-form div {
                  margin: 0.5em 0;
                }

                .dialog .dialog-form .no-node-message {
                  padding-left:10px;
                }
                .dialog .dialog-form .add_node_link {
                  color: blue;
                  text-decoration: underline;
                }
                .dialog .dialog-form input,
                .dialog .dialog-form select {
                  height:30px;
                  border:1px solid #b5b5b5;
                }
                .dialog .dialog-form textarea {
                  border:1px solid #b5b5b5;
                }
                .dialog .dialog-form #edge_layer,
                .dialog .dialog-form #node_layer {
                    width: 100px;
                    margin-right:0.5em;
                }
                .dialog .dialog-form #node_source,
                .dialog .dialog-form #node_destination,
                .dialog .dialog-form #node_name,
                .dialog .dialog-form #node_display_name {
                    width:125px;
                    margin-right:0.5em;
                }
                .dialog .dialog-form #node_lat,
                .dialog .dialog-form #node_lng {
                    width:70px;
                    margin-right:0.5em;
                }
                .dialog .dialog-form table {
                    margin-bottom:10px;
                    width:100%;
                }
                .dialog .dialog-form #node_children {
                    width:150px;
                    height:80px;
                    margin-right:0.5em;
                }
                .dialog .dialog-form #node_svg {
                    width:175px;
                    min-height:80px;
                    margin-right:0.5em;
                    font-family: monospace;
                    font-size:11px;
                }
                .dialog .dialog-form #node_tooltip {
                    width:175px;
                    min-height:80px;
                    margin-right:0.5em;
                    font-family: monospace;
                    font-size:11px;
                }
                .dialog .dialog-form .text-input {
                }

                .dialog .dialog-form input.button {
                  background: rgba(200, 200, 200, 0.5);
                  margin: 0 0.5em 0 0;
                }
                .dialog .dialog-form input.button#create_edge, 
                .dialog .dialog-form input.button#create_node {
                  background: rgb(56, 113, 220);
                  font-weight: bold;
                  color: white;
                  border: 1px solid rgb(26, 73, 120)
                }

                .dialog .dialog-form table td {
                  padding-bottom:0px;
                }

                .dialog .dialog-form .heading-container {
                    width: 300px;
                }
                .dialog .dialog-form .right-aligned {
                    text-align:right;
                }
            </style>
            <div id="dialog" class="dialog" style="display: ${ this._dialog ? 'block' : 'none' }">
                <!-- add node dialog -->
                <div class="dialog-form tight-form-func" id="add_node_dialog" style="display: ${ this._dialog == 'node' ? 'block' : 'none' }" data-testid="${constants.testIds.map}">
                  <form id='add_node_form'>
                    <table>
                      <tr>
                        <td class="heading-container" colspan="4">
                        <h2>${this._selectedType == 'nodes' && this._selectedObject ? "Edit Node" : "Add a Node" }</h2>
                        </td>
                        <td class="right-aligned">
                          <input class='button' type='button' id='create_node_cancel' value='Cancel' />
                          <input class='button' type='submit' id='create_node' value='${this._selectedType == 'nodes' && this._selectedObject ? "Update Node" : "Add Node" }' />
                        </td>
                      </tr>
                    </table>
                    <table>
                      <tr>
                        <td>
                          <label for='node_layer'>Layer</label>
                        </td>
                        <td>
                          <label for='node_name'>Name / ID</label>
                        </td>
                        <td>
                          <label for='node_display_name'>Display Name</label>
                        </td>
                        <td>
                          <label for="node_lat">Latitude</label>
                        </td>
                        <td>
                          <label for="node_lng">Longitude</label>
                        </td>
                      </tr>
                      <tr>
                        <td>
                          <select id="node_layer">
                            ${selectedLayerOptions}
                          </select>
                        </td>
                        <td>
                          <input class='text-input' id='node_name' type='text' required='required' value='${this.getFieldValue("nodes", "name")}'></input>
                        </td>
                        <td>
                          <input class='text-input' id='node_display_name' type='text' value='${ this.getFieldValue("nodes", "display_name") }'></input>
                        </td>
                        <td>
                          <input class='text-input' id='node_lat' type='number' step='0.001' required='required' value='${ this.getFieldValue("nodes", "coordinate.0") }'></input>
                        </td>
                        <td>
                          <input class='text-input' id='node_lng' type='number' step='0.001' required='required' value='${ this.getFieldValue("nodes", "coordinate.1") }'></input>
                        </td>
                      </tr>
                    </table>
                    <table>
                      <tr>
                        <td>
                          <label for="node_children">Child Nodes</label>
                        </td>
                        <td>
                          <label for="node_svg">SVG Icon</label>
                        </td>
                        <td>
                          <label for="node_tooltip">Custom Tooltip</label>
                        </td>
                      </tr>
                      <tr>
                        <td><select id='node_children' multiple>${this.renderChildNodeOptions(this.getFieldValue("nodes", "name"), this.getFieldValue("nodes", "children"))}</select></td>
                        <td>
                          <textarea class='text-input' id='node_svg'>${ this.getFieldValue("nodes", "meta.svg") }</textarea>
                        </td>
                        <td>
                          <textarea class='text-input' id='node_tooltip'>${ this.getFieldValue("nodes", "meta.template") }</textarea>
                        </td>
                      </tr>
                    </table>
                  </form>
                </div>
                <!-- add/edit edge dialog -->
                <div class='dialog-form tight-form-func' id="add_edge_dialog" style="display: ${ this._dialog == 'edge' ? 'block' : 'none' }">
                  <form>
                    <table>
                      <tr>
                        <td><label for="edge_layer">Layer</label></td>
                        <td><label for="node_source">Source</label></td>
                        <td><label for="node_destination">Dest</label></td>
                        <td class="right-aligned" colspan="2">
                          <input class="button" type="button" id="create_edge_cancel" value="Cancel" />
                          <input class="button" type="button" id="create_edge" value="${ this._selectedObject ? 'Update Edge' : 'Create Edge' }" />
                        </td>
                        <td rowspan="4" id="edge_preview_cell" style="vertical-align:middle; padding-left:8px; width:110px;">
                          ${ this.renderEdgePreview(this._selectedObject?.meta?.edgeStyle || '') }
                        </td>
                      </tr>
                      <tr>
                        <td><select id="edge_layer">${selectedLayerOptions}</select></td>
                        <td>${ this.renderSrcDstOptions('node_source') }</td>
                        <td>${ this.renderSrcDstOptions('node_destination') }</td>
                        <td colspan="2"></td>
                      </tr>
                      <tr>
                        <td><label for="edge_style">Edge Style</label></td>
                        <td colspan="4" style="vertical-align:bottom"><label>Badges</label></td>
                      </tr>
                      <tr>
                        <td>
                          <select id="edge_style">
                            <option value="" ${ !this._selectedObject?.meta?.edgeStyle ? 'selected' : '' }>Layer default</option>
                            <option value="bidirectional" ${ this._selectedObject?.meta?.edgeStyle === 'bidirectional' ? 'selected' : '' }>Bidirectional</option>
                            <option value="split" ${ this._selectedObject?.meta?.edgeStyle === 'split' ? 'selected' : '' }>Split</option>
                            <option value="unidirectional" ${ this._selectedObject?.meta?.edgeStyle === 'unidirectional' ? 'selected' : '' }>Unidirectional</option>
                            <option value="none" ${ this._selectedObject?.meta?.edgeStyle === 'none' ? 'selected' : '' }>None</option>
                          </select>
                        </td>
                        <td colspan="4">
                          <label style="vertical-align:middle"><input type="checkbox" id="edge_badge_q1" style="vertical-align:middle" ${ this._selectedObject?.meta?.showBadges?.[0] ? 'checked' : '' }> 1st Quartile</label>
                          &nbsp;
                          <label style="vertical-align:middle"><input type="checkbox" id="edge_badge_mid" style="vertical-align:middle" ${ this._selectedObject?.meta?.showBadges?.[1] ? 'checked' : '' }> Midpoint</label>
                          &nbsp;
                          <label style="vertical-align:middle"><input type="checkbox" id="edge_badge_q3" style="vertical-align:middle" ${ this._selectedObject?.meta?.showBadges?.[2] ? 'checked' : '' }> 3rd Quartile</label>
                        </td>
                      </tr>
                      <tr>
                        <td colspan="6"><label for="edge_badge_template">Badge Template</label></td>
                      </tr>
                      <tr>
                        <td colspan="6">
                          <textarea id="edge_badge_template" rows="3" style="width:100%; font-family:monospace; font-size:11px; box-sizing:border-box;">${ this._selectedObject?.meta?.badgeTemplate || '' }</textarea>
                        </td>
                      </tr>
                    </table>
                  </form>
                </div>
            </div>
            <div class="button-overlay">
                <div role='button'
                     aria-label='Edit Edges: ${ this._edgeEditMode ? "On" : "Off" }'
                     class='button edit-mode-only tight-form-func'
                     id='edge_edit_mode'
                     style='display: ${ editModeOnlyButtonDisplay }'
                     data-testid='${constants.testIds.editEdgeToggleBtn}'>
                  Edit Edges: ${ this._edgeEditMode ? "On" : "Off" }
                </div>
                <div role='button'
                     aria-label='Edit Nodes: ${ this._nodeEditMode ? "On" : "Off" }'
                     class='button edit-mode-only tight-form-func'
                     id='node_edit_mode'
                     style='display: ${ editModeOnlyButtonDisplay }'
                     data-testid='${constants.testIds.editNodeToggleBtn}'>
                  Edit Nodes: ${ this._nodeEditMode ? "On" : "Off" }
                </div>
                ${ this.mapCanvas?.options?.enableMatchDebugging ? `<div role='button'
                     aria-label='Open Debug Color‑Match overlay'
                     class='button edit-mode-only tight-form-func${this._debugActive ? " debug-active" : ""}'
                     id='debug_color_match'
                     style='display: ${ editModeOnlyButtonDisplay }'
                     data-testid='${constants.testIds.debugColorMatchBtn}'>
                  Debug${this._debugActive ? " ✓" : ""}
                </div>` : '' }
            </div>
            <div class="tools-overlay">
              <div class='button edit-mode-only tight-form-func' id='add_node' style='display: ${ editModeOnlyToolsDisplay }' data-testid='${constants.testIds.addNodeBtn}'>
                +&nbsp;Node
              </div>
              <div class='button edit-mode-only tight-form-func' id='add_edge' style='display: ${ editModeOnlyToolsDisplay }' data-testid='${constants.testIds.addEdgeBtn}'>
                +&nbsp;Edge
              </div>
              <div class='button edit-mode-only tight-form-func' id='delete_selection' style='${ (this._editMode && this._selectedObject && this._selectedLayer !== null && this._selectedType) ? "display: block" : "display: none" }'>
                Delete<br>
                ${this._selectedObject && this._selectedObject.name}
              </div>
            </div>
            ${ this.mapCanvas?.options?.enableMatchDebugging ? '<debug-color-match-overlay id="debug_overlay"></debug-color-match-overlay>' : '' }`;
          if(this._formTouched){
              this.shadow.querySelector("#add_node_form").replaceWith(dirtyForm);
          }
          this.bindEvents({
            "#dialog@onmousedown": this.disableScrolling,
            "#dialog@onmouseup": this.enableScrolling,
            "#edge_edit_mode@onclick": this.toggleEdgeEdit,
            "#node_edit_mode@onclick": this.toggleNodeEdit,
            ".add_node_link@onclick": this.showAddNodeDialog,
            "#add_node@onclick": this.showAddNodeDialog,
            "#add_node_form@onsubmit": this.updateMapNodes,
            "#create_node_cancel@onclick": this.hideDialogs,
            "#node_layer@onchange": this.showSrcDst,

            "#add_edge@onclick": this.showAddEdgeDialog,
            "#create_edge@onclick": this.createMapEdge,
            "#create_edge_cancel@onclick": this.hideDialogs,
            "#edge_layer@onchange": this.showSrcDst,
            "#edge_style@onchange": this.updateEdgePreview,

            "#delete_selection@onclick": this.deleteSelection,

            "input.text-input@onkeyup": this.markFormTouched,
            "#debug_color_match@onclick": this.showDebugOverlay,
          });
    }

}

// register component
customElements.get('esnet-map-editing-interface') || customElements.define( 'esnet-map-editing-interface', EditingInterface );
