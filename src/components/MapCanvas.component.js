import NetworkMap from  "./NetworkMap.js";
import { leafletCss } from "./css/leaflet.css.js";
import { esmapCss } from "./css/esmap.css.js";
import "./EditingInterface.component.js"
import "./SideBar.component.js"
import * as maplayers from './lib/maplayers.js';
import * as pubsub from './lib/pubsub.js';
import { types, BindableHTMLElement } from './lib/rubbercement.js';
import * as utils from './lib/utils.js';
import * as constants from "../constants.js";
import * as L from "./lib/leaflet-src.esm.js";
import { signals } from '../signals.js';
import { render as renderTemplate } from "./lib/rubbercement.js";
import DOMPurify from './lib/purify.es.mjs';

const PubSub = pubsub.PubSub;
const PrivateMessageBus = pubsub.PrivateMessageBus;

const EDGE_DELIMITER = "--";

// plus-one-pixel for each map tile. this makes the tiles
// overlap slightly to avoid fractional zoom artefacts
// in webkit-based browser. Deep discussion on the topic:
// https://github.com/Leaflet/Leaflet/issues/3575
// this is copypasta from:
// https://github.com/Leaflet/Leaflet/issues/3575#issuecomment-150544739
(function(){
    var originalInitTile = L.GridLayer.prototype._initTile
    L.GridLayer.include({
        _initTile: function (tile) {
            originalInitTile.call(this, tile);

            var tileSize = this.getTileSize();

            tile.style.width = tileSize.x + 0.5 + 'px';
            tile.style.height = tileSize.y + 0.5 + 'px';
        }
    });
})()

const ATTRIBUTES = {
    "height": types.number,
    "width": types.number,
    "startlat": types.number,
    "startlng": types.number,
}


// web component
export class MapCanvas extends BindableHTMLElement {

  constructor() {
    super();
    this.instanceId = Math.random().toString(16).substr(2, 8);
    this._topology = null;
    this._options = null;
    this._selection = false;
    this._remoteLoaded = false;
    this._data = null;
    this.map = null;
    this.leafletMap = null;
    this.jsonResults = [false, false, false];
    this.legendMinimized = false;
    this.userChangedMapFrame = false;
    this.optionsCache = {};
    this._layerTopologyCache = {};
    this.pubsub = new PrivateMessageBus(this);
    this._trafficFormat = utils.formatBits;

    this._remoteLayerLoaded = [];
    this._remoteLayerErrors = [];
    this._remoteLayerErrorMessages = [];

    this._optionsToWatch = [
      'background',
      'tileset.geographic',
      'tileset.boundaries',
      'tileset.labels',
      'showSidebar',
      'showViewControls',
      'showLegend',
      'customLegend',
      'customLegendValue',
      'layerLimit',
      'legendColumnLength',
      'legendPosition',
      'legendDefaultBehavior',
      'thresholds',
      'darkMode',
      'enableScrolling',
      'enableEditing',
      'enableMatchDebugging',
      'enableNodeAnimation',
      'enableEdgeAnimation',
      'enableCustomNodeTooltip',
      'enableCustomEdgeTooltip',
      'customNodeTooltip',
      'customEdgeTooltip',
      'topologySource',
      'configurationUrl',
      'resolvedLat',
      'resolvedLng',
      'multiLayerNodeSnap',
    ];
    for(let i=0; i<constants.LAYER_LIMIT; i++){
      this._optionsToWatch = this._optionsToWatch.concat([
        `layers[${i}].visible`,
        `layers[${i}].color`,
        `layers[${i}].endpointId`,
        `layers[${i}].nodeHighlight`,
        `layers[${i}].nodeWidth`,
        `layers[${i}].mapjson`,
        `layers[${i}].edgeWidth`,
        `layers[${i}].pathOffset`,
        `layers[${i}].name`,
        `layers[${i}].legend`,
        `layers[${i}].remoteUrl`,
        `layers[${i}].dstFieldLabel`,
        `layers[${i}].srcFieldLabel`,
        `layers[${i}].dataFieldLabel`,
        `layers[${i}].nodeThresholds`,
        `layers[${i}].autodetect.dstNameColumn`,
        `layers[${i}].autodetect.dstLatitudeColumn`,
        `layers[${i}].autodetect.dstLongitudeColumn`,
        `layers[${i}].autodetect.srcNameColumn`,
        `layers[${i}].autodetect.srcLatitudeColumn`,
        `layers[${i}].autodetect.srcLongitudeColumn`,
        `layers[${i}].edgeStyle`,
        `layers[${i}].badgeTemplate`,
        `layers[${i}].showBadges`,
        `layers[${i}].showBadgeQ1`,
        `layers[${i}].showBadgeMid`,
        `layers[${i}].showBadgeQ3`,
        `layers[${i}].curveType`,
        `layers[${i}].curveStepRadius`,
      ]);
    }
    this._urlMaskedOptions = {
        "showLegend": "masked",
        "legendColumnLength": "masked",
        "legendPosition": "masked",
        "legendDefaultBehavior": "masked",
        "customEdgeTooltip": "masked",
        "customNodeTooltip": "masked",
        "enableCustomEdgeTooltip": "masked",
        "enableCustomNodeTooltip": "masked",
        "enableEdgeAnimation": "masked",
        "enableNodeAnimation": "masked",
        "enableScrolling": "masked",
        "showViewControls": "masked",
        "showSidebar": "masked",
        "thresholds": "masked",
        "multiLayerNodeSnap": "masked",
        "configurationUrl": "masked",
      }
    this._urlMaskedLayerOptions = {
        "nodeThresholds": "masked",
        "nodeNameMatchField": "masked",
        "nodeValueField": "masked",
        "srcField": "masked",
        "dstField": "masked",
        "inboundValueField": "masked",
        "outboundValueField": "masked",
        "dashboardNodeVar": "masked",
        "dashboardEdgeSrcVar": "masked",
        "dashboardEdgeDstVar": "masked",
        "endpointId": "masked",
      }

  }


  setSelection(data) {
    this.selection = true;
    this.emit(signals.SELECTION_SET, data);
  }
  showTooltip(event, text) {
    this.emit(signals.TOOLTIP_VISIBLE, {event: event, text: text});
  }
  hideTooltip(){
    this.emit(signals.TOOLTIP_HIDDEN);
  }
  showEditNodeDialog(node, nodeIdx, layer){
    this.emit(signals.private.EDIT_NODE_DIALOG_VISIBLE, {object: node, index: nodeIdx, layer: layer, type: "nodes"});
  }
  // connect component
  connectedCallback() {
    this.pubsub.setID(this.id, this);

    let self = this;
    const returnMapCenterAndZoom = () => {
      let value = {
        center: self.map.leafletMap.getCenter(),
        zoom: self.map.leafletMap.getZoom()
      };
      PubSub.global.publish(signals.RETURN_MAP_CENTER_AND_ZOOM, value);
      self.emit(signals.RETURN_MAP_CENTER_AND_ZOOM, value);
    };
    const returnViewport = () => {
      let coords = {  coordinates: self.map.leafletMap.getBounds() };
      PubSub.publish(signals.RETURN_VIEWPORT, coords);
      self.emit(signals.RETURN_VIEWPORT, coords);
    }

    PubSub.global.subscribe(signals.REQUEST_MAP_CENTER_AND_ZOOM, (() => {
      let self = this;
      return returnMapCenterAndZoom;
    })());
    this.listen(signals.REQUEST_MAP_CENTER_AND_ZOOM, returnMapCenterAndZoom);

    PubSub.global.subscribe(signals.REQUEST_VIEWPORT, (() => {
      let self = this;
      return returnViewport;
    })());
    this.listen(signals.REQUEST_VIEWPORT, returnViewport);

    window.addEventListener("resize", ()=>{
      this.recalculateMapZoom();
    })

    if(!this.topology && this.getAttribute("topology")){
      this.topology = JSON.parse(this.getAttribute("topology"));
    }
    if(!this.options && this.getAttribute("options")){
      this.options = JSON.parse(this.getAttribute("options"));
    }
    if(this.options?.legendDefaultBehavior){
      this.legendMinimized = this.options.legendDefaultBehavior === "minimized";
    }
    this.maybeFetchOptionsAndTopology();

    this.setEditModeFromUrl();
    this.render();
  }

  get topology() {
    return this._topology;
  }
  setTopology(newValue){
    // if we already have a topology set, we should re-render.
    let render = !!this._topology;
    this._topology = newValue;
    this.matchTraffic();
    render && this.render();
    this.emit(signals.TOPOLOGY_UPDATED, newValue);
    return newValue;
  }

  get options() {
    if(!!this._options){ return this._options; }
    return {};
  }
  setOptions(newValue){
    let newOptions = newValue;

    if(this._options?.topologySource === "url" && newValue.topologySource === "url"){
      newOptions = { ...this._options };
      Object.keys(newValue).forEach((key)=>{
        // deal with per-layer options in a more nuanced way
        if(key == "layers"){
          for(let i=0; i<constants.LAYER_LIMIT; i++){
            if(!newValue.layers[i]) continue;
            Object.keys(newValue.layers[i]).forEach((layerKey)=>{
              // if this layer option is masked, set it on the in-memory options object.
              if(!!this._urlMaskedLayerOptions[layerKey]){
                newOptions.layers[i][layerKey] = newValue.layers[i][layerKey];
              }
            })
          }
          // stop processing the key "layers" here, moving on to the next key in the loop.
          return
        }
        // if our option is masked, set it on the in-memory options object.
        if(!!this._urlMaskedOptions[key]){
          newOptions[key] = newValue[key];
        }
      })
    }

    let changes = this.calculateOptionsChanges(newOptions);
    if(!changes.length){ return; }
    this._options = newOptions;
    this.updateMapOptions({ options: newOptions, changed: changes });
    this.matchTraffic();
    this.setEditModeFromUrl();
    this.emit(signals.OPTIONS_UPDATED, JSON.parse(JSON.stringify(this._options)));
    return newOptions;
  }
  setEditModeFromUrl(){
    const params = utils.getUrlSearchParams();
    if (
      params.editPanel === null ||
      params.editPanel === undefined ||
      !this.options.enableEditing
    ) {
      this.setEditMode(null);
    } else {
      this.setEditMode(this.lastValue(signals.EDITING_SET) || "edge");
    }
  }
  calculateOptionsChanges(newOptions){
    let changed = [];
    this._optionsToWatch.forEach((option) => {
      let lastValue = utils.resolvePath(this._options, option);
      let currentValue = utils.resolvePath(newOptions, option);
      if (lastValue !== currentValue) {
        changed.push(option);
      }
    });
    return changed;
  };

  get jsonResults(){
    return this._jsonResults;
  }
  set jsonResults(newResults){
    this._jsonResults = newResults;
  }

  get updateOptions(){
    return this._updateOptions;
  }
  set updateOptions(newValue){
    this._updateOptions = newValue;
    return newValue;
  }

  // "propattribute" setters/getters
  get height(){
    return this._height;
  }
  set height(newValue){
    this._height = newValue;
    return newValue;
  }

  get width(){
    return this._width;
  }
  set width(newValue){
    this._width = newValue;
    return newValue;
  }

  get startlat(){
    return this._startlat;
  }
  set startlat(newValue){
    this._startlat = newValue;
    this.refresh();
    return newValue;
  }
  get startlng(){
    return this._startlng;
  }
  set startlng(newValue){
    this._startlng = newValue;
    this.refresh();
    return newValue;
  }
  set selection(newValue){
    this._selection = newValue;
    this.renderStyle();
  }
  get selection(){
    return this._selection;
  }

  filterTraffic(newData){
    let output = [];
    let outputHash = {};
    this._options?.layers?.forEach((layerOptions, layerIdx)=>{
      if(!layerOptions) return
      newData.forEach((row)=>{
        if(!layerOptions?.srcField && !layerOptions?.dstField) return
        let edgeName = null;
        // match for for the case where both src and dst fields are set for the layer
        if(layerOptions?.srcField && layerOptions?.dstField){
          edgeName = `${row[layerOptions.srcField]}${EDGE_DELIMITER}${row[layerOptions.dstField]}`;
        }
        // match for the case where we have a row with a single metadata point as src
        if(!edgeName){
          edgeName = `${row[layerOptions.srcField]}`;
        }
        // match for the case where we have a row with a single metadata point as dst
        if(!edgeName){
          edgeName = `${row[layerOptions.dstField]}`;
        }
        if(!outputHash[edgeName]){
          outputHash[edgeName] = row;
        }
      })
    })
    Object.keys(outputHash).forEach((key)=>{
      output.push(outputHash[key]);
    });
    if(output.length < 1){
      // in the case that we failed completely, return the input
      return newData;
    }
    // otherwise, we have valid output, return it.
    return output
  }

  get traffic(){
    return this._traffic;
  }
  setTraffic(newData){
    this._traffic = this.filterTraffic(newData);
    if(this._options?.topologySource == "autodetect"){
      for(let i=0; i<constants.LAYER_LIMIT; i++){
        if(this._topology?.[i]?.autodetected){
          delete this._topology[i].autodetected;
        }
      }
      this.render();
    }
    this.matchTraffic();
    this.render();
    this.emit(signals.TRAFFIC_UPDATED, JSON.parse(JSON.stringify(this._traffic)));
    return this._traffic;
  }

  matchTraffic(){
    this._debugMatchData = [];
    this._options?.layers?.forEach((layerOptions, layerIdx)=>{
      // get a reference to the topology for this layer
      let layerTopology = this._topology?.[layerIdx];

      // if this topology doesn't have a layer... 
      // or if we don't have any traffic data...
      // the rest of this algorithm doesn't make sense.
      if(!layerTopology || !this._traffic || !this._traffic.length){ return }
      if(!layerOptions.visible){ return }

      // build a hash to avoid n*m*o complexity
      // make a hash of "name": "index"
      // where the index gets us the element of the original array
      let edgeHash = {}
      layerTopology?.edges?.forEach((edge, edgeIdx)=>{
        let endpointId = layerOptions.endpointId;
        if(this._options?.topologySource === "autodetect"){
          endpointId = "names";
        }
        let endpointIds = edge.meta.endpoint_identifiers[endpointId];
        if(endpointIds?.length > 1){
          // Find A and Z node
          edge.nodeA = endpointIds[0];
          edge.nodeZ = endpointIds[1];
          // create names
          edge._matchname = `${edge.nodeA}${EDGE_DELIMITER}${edge.nodeZ}`;
        } else {
          edge._matchname = `${endpointIds?.[0]}`
        }
        edgeHash[edge._matchname] = edgeIdx;
      })
      
      // if we don't have a src or dst field for this layer, don't bother working through O(n) for each row.
      if(!layerOptions.srcField && !layerOptions.dstField){ return; }

      // initialize all nodes with default color and 0 the traffic
      let nodeHash = {}
      layerTopology?.nodes?.forEach((node, nodeIdx) => {
        node.inTraffic = 0;
        node.outTraffic = 0;
        node.color = layerOptions.color;
        nodeHash[node.name] = nodeIdx
      });

      // collect per-layer debug data for the traffic-match diagnostic overlay
      let availableEndpointIds = new Set();
      layerTopology?.edges?.forEach(e => Object.keys(e.meta?.endpoint_identifiers || {}).forEach(k => availableEndpointIds.add(k)));
      let layerDebug = {
        layerIdx,
        endpointId: layerOptions.endpointId,
        srcField: layerOptions.srcField,
        dstField: layerOptions.dstField,
        edgeHash: Object.assign({}, edgeHash),
        availableEndpointIds: [...availableEndpointIds],
        matchedRows: [],
        unmatchedRows: [],
        nodeContributions: {},
        thresholds: this._options.thresholds || [],
        nodeThresholds: layerOptions.nodeThresholds || null,
      };

      this._traffic?.forEach((row)=>{
        // match for the case where we have A--Z in order
        let forwardEdgeSelector = `${row[layerOptions.srcField]}${EDGE_DELIMITER}${row[layerOptions.dstField]}`;
        // match for the case where we have Z--A, reversed
        let reverseEdgeSelector = `${row[layerOptions.dstField]}${EDGE_DELIMITER}${row[layerOptions.srcField]}`;
        // match for the case where we have a row with a single metadata point such as a specific edge identifier
        let singleIdSelector = `${row[layerOptions.srcField]}`;
        // set the traffic sample by forward match
        let targetEdge = layerTopology.edges[edgeHash[forwardEdgeSelector]];
        let values = { in: layerOptions.inboundValueField, out: layerOptions.outboundValueField };
        let edgeIsReversed = false;
        let matchedBy = null;
        if(targetEdge){ matchedBy = "forward"; }
        // set the traffic sample by reverse match if no match yet
        if(!targetEdge){
          targetEdge = layerTopology.edges[edgeHash[reverseEdgeSelector]];
          // be sure to reverse directionality of match
          values = { in: layerOptions.outboundValueField, out: layerOptions.inboundValueField };
          edgeIsReversed = true;
          if(targetEdge){ matchedBy = "reverse"; }
        }
        // set the traffic sample by single-point match if no match yet. Use forward directionality
        if(!targetEdge){
          targetEdge = layerTopology.edges[edgeHash[singleIdSelector]];
          if(targetEdge){ matchedBy = "singleId"; }
        }
        // if there's no matching edge, we won't find one.
        // still, we must check for the case that we can match this datapoint to a node.
        if(!targetEdge && nodeHash.hasOwnProperty(singleIdSelector)){
          // in this case, create a dummy edge so we can still do node traffic accounting.
          targetEdge = { nodeA: singleIdSelector };
          matchedBy = "singleIdNodeOnly";
        }
        // if no match at all, capture diagnostic info and skip this row
        if(!targetEdge){
          let srcValue = row[layerOptions.srcField];
          let dstValue = row[layerOptions.dstField];
          let nearMisses = [];
          Object.keys(edgeHash).forEach((edgeKey)=>{
            if(nearMisses.length >= 5) return;
            let edge = layerTopology.edges[edgeHash[edgeKey]];
            if(!edge) return;
            let aEnd = edge.nodeA, zEnd = edge.nodeZ;
            if(aEnd && srcValue == aEnd && zEnd && dstValue != zEnd){
              nearMisses.push({ edgeKey, reason: `src '${srcValue}' matches A-end, but dst '${dstValue}' \u2260 Z-end '${zEnd}'` });
            } else if(zEnd && srcValue == zEnd && aEnd && dstValue != aEnd){
              nearMisses.push({ edgeKey, reason: `src '${srcValue}' matches Z-end, but dst '${dstValue}' \u2260 A-end '${aEnd}'` });
            } else if(aEnd && dstValue == aEnd && zEnd && srcValue != zEnd){
              nearMisses.push({ edgeKey, reason: `dst '${dstValue}' matches A-end, but src '${srcValue}' \u2260 Z-end '${zEnd}'` });
            } else if(zEnd && dstValue == zEnd && aEnd && srcValue != aEnd){
              nearMisses.push({ edgeKey, reason: `dst '${dstValue}' matches Z-end, but src '${srcValue}' \u2260 A-end '${aEnd}'` });
            }
            if(!nearMisses.find(nm => nm.edgeKey === edgeKey)){
              if(forwardEdgeSelector.toLowerCase() === edgeKey.toLowerCase()){
                nearMisses.push({ edgeKey, reason: `case-insensitive match: '${forwardEdgeSelector}' \u2248 '${edgeKey}'` });
              } else if(reverseEdgeSelector.toLowerCase() === edgeKey.toLowerCase()){
                nearMisses.push({ edgeKey, reason: `case-insensitive match (reversed): '${reverseEdgeSelector}' \u2248 '${edgeKey}'` });
              }
            }
          });
          layerDebug.unmatchedRows.push({
            row,
            srcValue,
            dstValue,
            selectors: { forward: forwardEdgeSelector, reverse: reverseEdgeSelector, singleId: singleIdSelector },
            nearMisses
          });
          return;
        }
        targetEdge.azValue = row[values.in];
        targetEdge.azDisplayValue = this._trafficFormat(row[values.in]);
        targetEdge.azColor = this._trafficColor(row[values.in], this._options.thresholds, layerOptions.color);
        targetEdge.zaValue = row[values.out];
        targetEdge.zaDisplayValue = this._trafficFormat(row[values.out]);
        targetEdge.zaColor = this._trafficColor(row[values.out], this._options.thresholds, layerOptions.color);
        // record match in debug data
        layerDebug.matchedRows.push({
          row,
          srcValue: row[layerOptions.srcField],
          dstValue: row[layerOptions.dstField],
          selectors: { forward: forwardEdgeSelector, reverse: reverseEdgeSelector, singleId: singleIdSelector },
          matchedBy,
          matchedEdge: targetEdge._matchname || targetEdge.nodeA,
          reversed: edgeIsReversed,
          azValue: row[values.in],
          zaValue: row[values.out]
        });
        // do the accounting for nodes
        if(targetEdge && targetEdge.nodeA && nodeHash.hasOwnProperty(targetEdge.nodeA)){
          // in value should be added to the A node's in and the Z node's out
          layerTopology.nodes[nodeHash[targetEdge.nodeA]]["inTraffic"] += row[values.in];
          // out value should be added to the A node's out and the Z node's in
          layerTopology.nodes[nodeHash[targetEdge.nodeA]]["outTraffic"] += row[values.out];
          // record contribution for node debugging
          layerDebug.nodeContributions[targetEdge.nodeA] = layerDebug.nodeContributions[targetEdge.nodeA] || { in: [], out: [] };
          layerDebug.nodeContributions[targetEdge.nodeA].in.push({ edgeName: targetEdge._matchname, value: row[values.in] });
          layerDebug.nodeContributions[targetEdge.nodeA].out.push({ edgeName: targetEdge._matchname, value: row[values.out] });
        }
        if(targetEdge && targetEdge.nodeZ && nodeHash.hasOwnProperty(targetEdge.nodeZ)){
          // in value should be added to the A node's in and the Z node's out
          layerTopology.nodes[nodeHash[targetEdge.nodeZ]]["outTraffic"] += row[values.in];
          // out value should be added to the A node's out and the Z node's in
          layerTopology.nodes[nodeHash[targetEdge.nodeZ]]["inTraffic"] += row[values.out];
          // record contribution for node debugging (note: in/out are swapped for Z node)
          layerDebug.nodeContributions[targetEdge.nodeZ] = layerDebug.nodeContributions[targetEdge.nodeZ] || { in: [], out: [] };
          layerDebug.nodeContributions[targetEdge.nodeZ].in.push({ edgeName: targetEdge._matchname, value: row[values.out] });
          layerDebug.nodeContributions[targetEdge.nodeZ].out.push({ edgeName: targetEdge._matchname, value: row[values.in] });
        }
      })
      this._debugMatchData.push(layerDebug);
      // as a final step for nodes, convert the traffic sums to formatted labels
      // and color the node based on either nodeValueField (if configured) or max traffic (in vs out)

      // If nodeValueField is configured, use it to color nodes instead of traffic values
      if(layerOptions.nodeValueField && layerOptions.nodeNameMatchField) {
        // Create a map of node names to their nodeValueField values from traffic data
        let nodeValueMap = {};
        this._traffic?.forEach((row) => {
          let nodeName = row[layerOptions.nodeNameMatchField];
          if(nodeName && row[layerOptions.nodeValueField] !== undefined) {
            nodeValueMap[nodeName] = row[layerOptions.nodeValueField];
          }
        });

        // Apply colors based on nodeValueField values
        layerTopology?.nodes?.forEach((node, nodeIdx) => {
          node.inValue = this._trafficFormat(node.inTraffic);
          node.outValue = this._trafficFormat(node.outTraffic);

          // Use nodeValueField for coloring if available, otherwise fall back to max traffic
          if(nodeValueMap.hasOwnProperty(node.name)) {
            let nodeValue = nodeValueMap[node.name];
            node.color = this._trafficColor(nodeValue, layerOptions.nodeThresholds, layerOptions.color);
          } else {
            let maxTraffic = Math.max.apply(Math, [node.inTraffic, node.outTraffic]);
            node.color = this._trafficColor(maxTraffic, layerOptions.nodeThresholds, layerOptions.color);
          }
        });
      } else {
        // Otherwise, if we don't have nodeNameMatchField and nodeValueField, color based on max traffic
        layerTopology?.nodes?.forEach((node, nodeIdx)=>{
          let maxTraffic = Math.max.apply(Math, [node.inTraffic, node.outTraffic]);
          node.inValue = this._trafficFormat(node.inTraffic);
          node.outValue = this._trafficFormat(node.outTraffic);
          node.color = this._trafficColor(maxTraffic, layerOptions.nodeThresholds, layerOptions.color);
        })
      }
    })

  }

  get debugMatchData(){
    return this._debugMatchData || [];
  }

  setTrafficFormat(fn){
    this._trafficFormat = fn;
    this.matchTraffic();
  }
  get trafficFormat(){
    return this._trafficFormat;
  }

  _trafficColor(value, thresholds, defaultValue){
    let output = defaultValue;
    if(thresholds?.steps){
      thresholds = thresholds.steps;
    }
    thresholds?.forEach((threshold)=>{
      if(value >= threshold.value){
        output = threshold.color;
      }
    })
    return output
  }
  setTrafficColor(fn){
    this._trafficColor = fn;
  }
  get trafficColor(){
    return this._trafficColor;
  }

  listen(signal, callback){
    this.pubsub.subscribe(signal, callback, this);    
  }
  emit(signal, data){
    this.pubsub.publish(signal, data, this);
  }
  lastValue(signal){
    return this.pubsub.last(signal, this);
  }
  clearLast(signal){
    return this.pubsub.clearLast(signal, this);
  }


  // "propattribute" helper functions
  static get observedAttributes() {
      return Object.keys(ATTRIBUTES);
  }
  attributeChangedCallback(attribute, oldValue, newValue) {
    if(oldValue != newValue && newValue != this[attribute]){
      this[attribute] = ATTRIBUTES[attribute](newValue);
    }
  }

  clearSelection(){
    this.selection = false;
    this.clearLast(signals.SELECTION_SET);
    this.emit(signals.VARIABLES_SET, null);
    this.emit(signals.SELECTION_CLEARED, null);
    PubSub.global.clearLast(signals.SELECTION_SET);
  }

  setEditMode(mode){
    if(["node", "edge", "off", null].indexOf(mode) < 0){
      throw new Error("Edit mode must be 'edge', 'node', 'off' or null");
    }
    this.emit(signals.EDITING_SET, mode);
  }

  enableScrolling(){
    this.leafletMap && this.leafletMap.dragging.enable();
    this.emit(signals.SCROLLING_TOGGLED, true);
  }

  disableScrolling(){
    this.leafletMap && this.leafletMap.dragging.disable();
    this.emit(signals.SCROLLING_TOGGLED, false);
  }

  fetchAndCacheConfigurationUrl(){
      // first clear load error states for full configuration
      this._remoteLoaded = true;
      this._remoteLoadError = false;
      this._remoteLoadErrorMessage = "";

      let self = this;

      function populateOptionsAndTopology(){
        let newOptions = {...self._options, ...self.optionsCache[self.options["configurationUrl"]]}

        Object.keys(newOptions).forEach((key)=>{
          // deal with per-layer options in a more nuanced way
          if(key == "layers"){
            for(let i=0; i<constants.LAYER_LIMIT; i++){
              if(!newOptions.layers[i]) continue;
              Object.keys(newOptions.layers[i]).forEach((layerKey)=>{
                // if this layer option is not masked, set it on the in-memory options object.
                if(!self._urlMaskedLayerOptions[layerKey]){
                  self._options.layers[i][layerKey] = newOptions.layers[i][layerKey];
                }
              })
            }
            // stop processing the key "layers" here, moving on to the next key in the loop.
            return
          }
          // if our option is not masked, set it on the in-memory options object.
          if(!self._urlMaskedOptions[key]){
            self._options[key] = newOptions[key];
          }
        })
        // never allow editing on a configuration populated from a URL
        self._options.enableEditing = false;
        self.setEditMode("edge");
        let topo = [];
        for(var i=0; i<newOptions.layers.length; i++){
          topo.push(JSON.parse(newOptions.layers[i].mapjson));
        }
        self._topology = topo;
        self.emit(signals.TOPOLOGY_LOAD_SUCCESS, self._topology);
        self._remoteLoaded = true;
        self.shadow.remove();
        self.shadow = null;
        self.matchTraffic();
        self.render();
        self.refresh();
        self.sideBar && self.sideBar.render();
      }
      // if we have a hit in cache, create a merged options object from cache
      if(self.optionsCache[self.options["configurationUrl"]]){
        populateOptionsAndTopology();
        return;
      }
      // otherwise, no hit in cache, let's grab them from the URL
      fetch(this.options["configurationUrl"]).then((response)=>{
        response.json().then((config)=>{
          self.optionsCache[self.options["configurationUrl"]] = config;
          populateOptionsAndTopology();
        })
      }).catch((err)=>{
        self._remoteLoaded = true;
        self._remoteLoadError = true;
        self._remoteLoadErrorMessage = `Remote URL:\n${this.options['configurationUrl']}\n\nError Message:\n${err}`;
        self.emit(signals.TOPOLOGY_LOAD_FAILURE, this.options['configurationUrl']);
        self.shadow.remove();
        self.shadow = null;
        self.render();
      })
  }

  fetchAndCacheLayerTopologyUrls(){
    this._remoteLayerLoaded = [];
    this._remoteLayerErrors = [];
    this._remoteLayerErrorMessages = [];

    let layerUrls = [];
    let topo = [];

    const setLayerTopology = (layer, layerTopology, url)=>{
      topo.push(layerTopology);
      this.emit(signals.LAYER_LOAD_SUCCESS, { layer: layer, topology: layerTopology, url: url });
      this._topology = topo;
      this._remoteLayerLoaded[layer] = true;
      this.shadow.remove();
      this.shadow = null;
      this.matchTraffic();
      this.render();
      this.refresh();
      this.sideBar && this.sideBar.render();
    }

    for(let layer=0; layer<(this._options?.layerLimit || constants.DEFAULT_LAYER_LIMIT); layer++){
      let layerOptions = this._options.layers[layer];
      layerUrls[layer] = layerOptions?.remoteUrl;

      if(!layerUrls[layer]){
        // "log" an error and continue
        this._remoteLayerLoaded[layer] = true;
        this._remoteLayerErrors[layer] = true;
        this._remoteLayerErrorMessages[layer] = `Malformed Topology URL: '${layerUrls[layer]}'`
        this.emit(signals.LAYER_LOAD_FAILURE, { layer: layer, url: layerUrls[layer] });
        continue;
      }

      if(this._layerTopologyCache.hasOwnProperty(layerUrls[layer])){
        let layerTopology = JSON.parse(this._layerTopologyCache[layerUrls[layer]]);
        setLayerTopology(layer, layerTopology, layerUrls[layer])
        continue;
      }

      fetch(layerUrls[layer]).then((response)=>{
        response.json().then((layerTopology)=>{
          this._layerTopologyCache[layerUrls[layer]] = JSON.stringify(layerTopology);
          setLayerTopology(layer, layerTopology, layerUrls[layer])
        }).catch((err)=>{
          this._remoteLayerLoaded[layer] = true;
          this._remoteLayerErrors[layer] = true;
          this._remoteLayerErrorMessages[layer] = `Invalid JSON from '${layerUrls[layer]}'`
          this.emit(signals.LAYER_LOAD_FAILURE, { layer: layer, url: layerUrls[layer] });
          //this.render();
          this.sideBar && this.sideBar.render();
        })
      }).catch((err)=>{
        this._remoteLayerLoaded[layer] = true;
        this._remoteLayerErrors[layer] = true;
        this._remoteLayerErrorMessages[layer] = `Failed to load '${layerUrls[layer]}'`
        this.emit(signals.LAYER_LOAD_FAILURE, { layer: layer, url: layerUrls[layer] });
        //this.render();
        this.sideBar && this.sideBar.render();
      })
    }
  }

  maybeFetchOptionsAndTopology(){
    if(this.options?.topologySource == "url"){
      this.fetchAndCacheConfigurationUrl();
    }

    if(this.options?.topologySource == "layerurls"){
      this.fetchAndCacheLayerTopologyUrls();
    }
  }

  updateMapOptions(changedOptions){
    var {options, changed} = changedOptions;
    function wasChanged(option, changes){
      let transformedChanges = changes.map((change)=>{
        // replace e.g. layers[1] with layers[] so we can
        // compare layer changes reasonably well
        return change.replace(/\[\d+\]/, "[]");
      });
      return transformedChanges.indexOf(option) >= 0;
    }

    if(wasChanged('topologySource', changed)){
      this._options['topologySource'] = options['topologySource'];
    }
    if(wasChanged('configurationUrl', changed)){
      this._options['configurationUrl'] = options['configurationUrl'];
      // show loading curtain
      this._remoteLoaded = false;
    }
    if( wasChanged('topologySource', changed) ||
        wasChanged('configurationUrl', changed) ||
        wasChanged('layers[].remoteUrl', changed)
      ){
      this.shadow?.remove();
      this.shadow = null;
      this.render();
      // fetch remote data
      this.maybeFetchOptionsAndTopology();
    }

    // options is sparse -- it includes only updated options.
    // here we merge the options into the in-memory copy
    changed.forEach((k)=>{
      utils.setPath(this._options, k, utils.resolvePath(options, k)) ;
    })

    if( wasChanged('showLegend', changed) ||
        wasChanged('customLegend', changed) ||
        wasChanged('customLegendValue', changed) ||
        wasChanged('thresholds', changed) ||
        wasChanged('legendColumnLength', changed) ||
        wasChanged('legendPosition', changed)
    ) {
      this.renderLegend();
    }
    if(wasChanged('legendDefaultBehavior', changed)){
      this.legendMinimized = options.legendDefaultBehavior === "minimized";
      this.renderLegend();
    }
    if(wasChanged('enableEditing', changed)){
      if(!options.enableEditing){
        this.setEditMode(null);
      } else {
        this.setEditMode(this.lastValue(signals.EDITING_SET) || "edge");
      }
      this.shadow.remove();
      this.shadow = null;
      this.render();
      this.refresh();
    }
    if (
        wasChanged('showSidebar', changed) ||
        wasChanged('showViewControls', changed) ||
        wasChanged('enableScrolling', changed) ||
        wasChanged('resolveLat', changed) ||
        wasChanged('resolveLng', changed)
    ) {
      this.shadow.remove();
      this.shadow = null;
      this.render();
      this.refresh();
    }
    if (
      wasChanged('tileset.geographic', changed) ||
      wasChanged('tileset.boundaries', changed) ||
      wasChanged('tileset.labels', changed) ||
      wasChanged('layerLimit', changed)
    ) {
      this.refresh();
    } else {
      this.map && this.map.renderMap();
    }
    if (
      wasChanged('background', changed) ||
      wasChanged('enableNodeAnimation', changed) ||
      wasChanged('enableEdgeAnimation', changed) ||
      wasChanged('darkMode', changed)
    ) {
      this.renderStyle();
    }
    this.sideBar && this.sideBar.render();
  }

  updateMapTopology(newTopology){
    this._topology = newTopology;
    if(this.editingInterface){
      this.editingInterface._topology = newTopology;
    }
    if(this.topology){
      this.jsonResults = this.topology.map((layer)=>{
        return utils.testJsonSchema(layer);
      })
    } else {
      this.jsonResults = [];
      for(let i=0; i<constants.LAYER_LIMIT; i++){
        this.jsonResults.push([false, "No Topology data available."]);
      }
    }
    this.sideBar && this.sideBar.render();
    this.map && this.map.renderMap();
  }

  updateMapDimensions(newDimensions){
    this.width = newDimensions.width;
    this.height = newDimensions.height;
    this.recalculateMapZoom();
  }

  recalculateMapZoom(){
    this.leafletMap && this.leafletMap.invalidateSize();
    if(this.leafletMap && !this.userChangedMapFrame && this._options.initialViewStrategy === 'viewport'){
      const vp = this._options.viewport;
      if(vp && vp.top != null && vp.left != null && vp.bottom != null && vp.right != null){
        var bounds = L.latLngBounds(L.latLng(vp.top, vp.left), L.latLng(vp.bottom, vp.right));
        if(bounds.isValid()) this.leafletMap.fitBounds(bounds);
      }
    }
    this.render();
    this.sideBar && this.sideBar.render();
  }

  updateCenter(centerData){
    var newValue = this._options;
    newValue.viewport = {
      ...newValue.viewport,
      "zoom": centerData.zoom,
      "center": {
        "lat": centerData.center.lat.toFixed(2),
        "lng": centerData.center.lng.toFixed(2),
      }
    }
    this._updateOptions && this._updateOptions(newValue);
  }

  toggleLayer(layer, visible){
    var newValue = this._options;
    if(newValue.layers && newValue.layers[layer]){
      newValue.layers[layer].visible = visible;
    } else {
      newValue.layers[layer] = { visible: visible };
    }
    this.map.renderMap();
    this._updateOptions && this._updateOptions(newValue);
  }

  autodetectTopology(){
    if(!this._traffic) return;
    if(this._options?.topologySource == "autodetect"){
      this.options.enableEditing = false;
      this._topology = [];
      for(let i=0; i<this._options?.layers.length; i++){
        if(this._topology?.[i]?.autodetected){ continue }
        let layerTopology = { "nodes": [], "edges": [], "nodeHash": {}, "pathLayout": { "type": "curveBasis" }, "autodetected": true }

        this._traffic.forEach((edge)=>{
          this._options.layers[i].endpointId = "names";

          let autodetectOptions = this._options?.layers[i].autodetect;
          if(!autodetectOptions) return;
          let srcNameKey = autodetectOptions.srcNameColumn;
          let srcLatKey = autodetectOptions.srcLatitudeColumn;
          let srcLngKey = autodetectOptions.srcLongitudeColumn;
          let dstNameKey = autodetectOptions.dstNameColumn;
          let dstLatKey = autodetectOptions.dstLatitudeColumn;
          let dstLngKey = autodetectOptions.dstLongitudeColumn;

          let source = {
            "name": srcNameKey && edge[srcNameKey] ? edge[srcNameKey] : `${edge[srcLatKey]}:${edge[srcLngKey]}`,
            "coordinate": [parseFloat(edge[srcLatKey]), parseFloat(edge[srcLngKey])],
            "meta": {},
          };
          let dest = {
            "name": dstNameKey && edge[dstNameKey] ? edge[dstNameKey] : `${edge[dstLatKey]}:${edge[dstLngKey]}`,
            "coordinate": [parseFloat(edge[dstLatKey]), parseFloat(edge[dstLngKey])],
            "meta": {},
          };

          layerTopology["nodeHash"][source.name] = source;
          layerTopology["nodeHash"][dest.name] = dest;
          let y_dist = source.coordinate[0] - dest.coordinate[0];
          let x_dist = source.coordinate[1] - dest.coordinate[1];
          let distance = Math.sqrt((x_dist**2) + (y_dist**2));
          let midpoint = [dest.coordinate[0] + (y_dist/2 + (0.12 * distance)),  dest.coordinate[1] + (x_dist/2)];
          let edgeObj = {
            "name": `${source.name}--${dest.name}`,
            "coordinates": [source.coordinate, midpoint, dest.coordinate],
            "meta": { "endpoint_identifiers": { "names": [source.name, dest.name] } }
          }
          layerTopology["edges"].push(edgeObj);
        })
        layerTopology["nodes"] = Object.values(layerTopology["nodeHash"]);
        this._topology[i] = layerTopology;
      }
    }
  }

  getCurrentLeafletMap(){
    if(!this.leafletMap){
      var centerCoords = [this.startlat || this._options?.viewport?.center?.lat, this.startlng || this._options?.viewport?.center?.lng];
      var startZoom = this._options?.viewport?.zoom || 3;
      if(window[this.id + "mapPosition"] && window[this.id + "mapPosition"].center){
        centerCoords = window[this.id + "mapPosition"].center;
      }
      if(window[this.id + "mapPosition"] && window[this.id + "mapPosition"].zoom){
        startZoom = window[this.id + "mapPosition"].zoom;
      }
      this.leafletMap = L.map(this.mapContainer, {
          zoomAnimation: false,
          fadeAnimation: false,
          zoomSnap: 0.125,
          zoomDelta: 0.125,
          scrollWheelZoom: false,
          doubleClickZoom: false,
          keyboard: false,
          dragging: this._options?.enableScrolling,
          zoomControl: this._options?.showViewControls,
        }).setView(centerCoords, startZoom);
        if(this._options.tileset.geographic){
          L.tileLayer(
            maplayers.TILESETS[this._options.tileset.geographic].url,
            maplayers.TILESETS[this._options.tileset.geographic].attributes).addTo(this.leafletMap);
        }
        if(this._options.tileset.boundaries){
          L.tileLayer(
            maplayers.BOUNDARIES[this._options.tileset.boundaries].url,
            maplayers.BOUNDARIES[this._options.tileset.boundaries].attributes).addTo(this.leafletMap);
        }
        if(this._options.tileset.labels){
          L.tileLayer(
            maplayers.LABELS[this._options.tileset.labels].url,
            maplayers.LABELS[this._options.tileset.labels].attributes).addTo(this.leafletMap);
        }
        if(!window[this.id + "mapPosition"] && this._options.initialViewStrategy === 'viewport'){
          const vp = this._options.viewport;
          if(vp && vp.top != null && vp.left != null && vp.bottom != null && vp.right != null){
            const bounds = L.latLngBounds(L.latLng(vp.top, vp.left), L.latLng(vp.bottom, vp.right));
            if(bounds.isValid()) this.leafletMap.fitBounds(bounds);
          }
        }
        L.svg({ clickable: true }).addTo(this.leafletMap); // we have to make the svg layer clickable
    }
    let zoomIn = this.querySelector(".leaflet-control-zoom-in");
    zoomIn?.classList.add("tight-form-func");
    zoomIn?.setAttribute("data-testid", constants.testIds.zoomInBtn);
    zoomIn?.addEventListener("click", ()=>{ this.userChangedMapFrame = true; })
    let zoomOut = this.querySelector(".leaflet-control-zoom-out")
    zoomOut?.classList.add("tight-form-func");
    zoomOut?.setAttribute("data-testid", constants.testIds.zoomOutBtn);
    zoomOut?.addEventListener("click", ()=>{ this.userChangedMapFrame = true; })
    this.leafletMap.on("zoomend", (event)=>{
        if(!window[this.id + "mapPosition"]) window[this.id + "mapPosition"] = {};
        window[this.id + "mapPosition"].zoom = this.leafletMap.getZoom();
    })
    this.leafletMap.on("move", (event)=>{
      if(event.originalEvent){
        this.userChangedMapFrame = true;
      }
    })
    this.leafletMap.on("moveend", ()=>{
        if(!window[this.id + "mapPosition"]) window[this.id + "mapPosition"] = {};
        window[this.id + "mapPosition"].center = this.leafletMap.getCenter();
    })
    return this.leafletMap;
  }

  destroyMap() {
    if(this.leafletMap){
      this.leafletMap.off();
      this.leafletMap.remove();
      this.leafletMap = null;
    }
    if(this.map){
      this.map.destroy();
      this.map = null;
    }
    this.emit(signals.MAP_DESTROYED);
  }

  homeMap(){
    window[this.id + "mapPosition"] = null;
    this.refresh();
  }

  refresh(){
      if(this.topology){
        this.jsonResults = this.topology.map((layer)=>{
          return utils.testJsonSchema(layer);
        })
      } else {
        this.jsonResults = [];
        for(let i=0; i<constants.LAYER_LIMIT; i++){
          this.jsonResults[i] = [false, "No Topology data available."];
        }
        return;
      }
      this.sideBar && this.sideBar.render();
      // destroys the in-RAM map, and unsubscribes all signals
      this.destroyMap && this.destroyMap();
      this.map = new NetworkMap(this); // implicitly calls getCurrentLeafletMap()
      this.emit(signals.MAP_CREATED);
      this.map.renderMap();
      var lastEditMode = this.lastValue(signals.private.EDIT_MODE_SET);
      this.emit(signals.private.EDIT_MODE_SET, lastEditMode);
  }

  renderStyle(){
    let mapstyle = this.shadow.querySelector("#mapstyle");
    let selectedOnlyButtonDisplay = this._selection && "inline-block" || "none";

    let zIndexBase = this.options.zIndexBase ? this.options.zIndexBase : 50;
    let zIndexLayers = [];
    for(let i=0; i<=10; i++){
      zIndexLayers.push(zIndexBase + (i * 10));
    }

    mapstyle.innerHTML = `
      <style>

        .home-overlay { z-index: ${zIndexLayers[8]}; }
        .legend {  z-index: ${zIndexLayers[8]}; }
        .leaflet-zoom-box { z-index: ${zIndexLayers[8]}; }
        .leaflet-pane         { z-index: ${zIndexLayers[4]}; }

        .leaflet-tile-pane    { z-index: ${zIndexLayers[1]}; }
        .leaflet-overlay-pane { z-index: ${zIndexLayers[3]}; }
        .leaflet-shadow-pane  { z-index: ${zIndexLayers[4]}; }
        .leaflet-marker-pane  { z-index: ${zIndexLayers[5]}; }
        .leaflet-tooltip-pane   { z-index: ${zIndexLayers[6]}; }
        .leaflet-popup-pane   { z-index: ${zIndexLayers[7]}; }

        .leaflet-map-pane canvas { z-index: ${zIndexLayers[0]}; }
        .leaflet-map-pane svg    { z-index: ${zIndexLayers[1]}; }
        .leaflet-control { z-index: ${zIndexLayers[8]}; }
        .leaflet-bottom { z-index: ${zIndexLayers[9]}; }

          #map-${this.instanceId} {
            font-family: sans-serif;
            position:relative;
            background: ${this.options.background};
            display: inline-block;
          }
          #map-${this.instanceId} > .home-overlay > .button.selected-only {
              display: ${ selectedOnlyButtonDisplay }
          }
          :where(#map-${this.instanceId} td) {
            padding-left: 0;
            padding-right: 0;
          }

          ${ this.options.enableNodeAnimation ? `
          .animated-node {
            animation-name: throb;
            animation-duration: 1.5s;
            animation-iteration-count: infinite;
            animation-timing-function: linear;
          }

          @keyframes throb {
            0% {transform:scale(1.5, 1.5);}
            50% {transform:scale(1.0, 1.0); }
            100% {transform:scale(1.5, 1.5); }
          }
          ` : `` }
          ${ this.options.enableEdgeAnimation ? `
          g.dash-over polygon {
            animation-name: crawl;
            animation-duration: 0.5s;
            animation-iteration-count: infinite;
            animation-timing-function: linear;
          }

          g.dash-selected polygon {
            animation-name: crawl;
            animation-duration: 0.5s;
            animation-iteration-count: infinite;
            animation-timing-function: linear;
          }

          @keyframes crawl {
            0% {transform:translate(0,0);}
            100% {transform:translate(12px,0); }
          }` : '' }

          ${ this.options.darkMode ? `
          #map-${this.instanceId} .leaflet-container {
            background: #000;
          }
          #map-${this.instanceId} .leaflet-layer,
          #map-${this.instanceId} .leaflet-control-zoom-in,
          #map-${this.instanceId} .leaflet-control-zoom-out,
          #map-${this.instanceId} .leaflet-control-attribution {
            filter: invert(100%) hue-rotate(180deg) brightness(95%) contrast(90%);
          }
          /* tight-form-func covers all UI: dialogs, buttons, legend, tooltip, sidebar, zoom controls.
             :where(.tight-form-func) baseline has zero specificity so this wins cleanly. */
          #map-${this.instanceId} .tight-form-func,
          #map-${this.instanceId} div.tooltip-hover,
          #map-${this.instanceId} #sidebar-tooltip {
            background: #1a1a1a;
            color: #eee;
            border-color: #444;
          }
          #map-${this.instanceId} .tn-context-menu-item {
            color: #eee;
          }
          #map-${this.instanceId} .tn-context-menu-item--destructive {
            color: #c0392b;
          }` : '' }
      </style>
    `;
  }

  valueFormat(bytes, unit){
    if(unit === null || unit === undefined){ unit = 'b' }
    bytes = parseInt(bytes, 10)
    if(bytes === 0){ return "0" }
    // calculate the 1024-based log of the bytes value
    let log1024 = Math.floor(Math.log(bytes) / Math.log(1024));
    const unit_prefixes = ['', 'K', 'M', 'G', 'T', 'P', 'E', 'Z', 'Y'];
    let unit_prefix = unit_prefixes[log1024];
    return {"text": (bytes/Math.pow(1024, log1024)).toFixed(2), "suffix": unit_prefix + unit}
  }

  legendFormatter(thisValue, nextValue){
    if(thisValue === -Infinity){
      thisValue = null;
    }
    var value = this.valueFormat(!!thisValue ? thisValue : nextValue)
    if(!thisValue){
      return `${ value.text } ${ value.suffix } or below`
    }
    return `≥ ${ value.text } ${ value.suffix }`
  }

  toggleMinimizeLegend(){
    this.legendMinimized = !this.legendMinimized;
    this.renderLegend()
  }

  renderLegend(){
    let legendContainer = this.shadow.querySelector("#legend-container");
    let output = "";
    if(!this.options.showLegend){
      legendContainer.innerHTML = output;
      return;
    }
    let columns = [];
    let columnLength = this.options.legendColumnLength ? this.options.legendColumnLength : 3;
    let thresholds = this.options.thresholds;
    output = `<div class='tight-form-func legend ${this.options.legendPosition}'>
      <div class='heading'>
        <h4>Legend</h4>
        <svg class='minimize' version="1.1" xmlns="http://www.w3.org/2000/svg" height="16" width="16">
          <g transform='scale(1.4) translate(0 0.5)'>
          <circle class='circle-background' cx="5" cy="5" r="5" />
          <polyline points="${ this.legendMinimized ? "3,6.5 5,3.5 7,6.5" : "3,3.5 5,6.5 7,3.5" }" fill="#FFFFFF" stroke="#FFFFFF" />
          </g>
        </svg>
      </div>`;
    if(this.legendMinimized){
      output += `</div>`;
      legendContainer.innerHTML = output;
      this.bindEvents({
        ".minimize@onclick": this.toggleMinimizeLegend,
      })
      return;
    }
    if(this.options.customLegend){
      output += DOMPurify.sanitize(this.options.customLegendValue);
    } else {
      for(let i=0; i<thresholds.length; i++){
        if(i % columnLength == 0){
          columns.push([]);
        }
        var lastColumn = columns.length - 1;
        var thisValue = thresholds[i].value;
        var nextValue = thresholds[i+1] ? thresholds[i+1].value : null;
        columns[lastColumn].push(`<div class='legend-entry'>
          <p>
            <span class='color-sample' style='background-color: ${thresholds[i].color}'></span>
            ${this.legendFormatter(thisValue, nextValue)}
          </p>
        </div>`)
      }
      columns.forEach((column)=>{
        output += `<div class='legend-column'>`;
        column.forEach((row)=>{
          output += row;
        });
        output += `</div>`
      })
    }
    output += `</div>`
    legendContainer.innerHTML = output;
    this.bindEvents({
      ".minimize@onclick": this.toggleMinimizeLegend,
    })
    return;
  }

  render(){
    // if any of our layer are auto-detected, detect and create a topology from them
    this.autodetectTopology();
    if(!this.shadow){
      this._selection = !!this.lastValue(signals.SELECTION_SET);
      this.shadow = document.createElement("div");
      this.append(this.shadow);
      let mapCSS = renderTemplate(esmapCss, { instanceId: `map-${this.instanceId}` });
      this.shadow.innerHTML = `
      <style>
        ${mapCSS}
      </style>
      <style>
        ${leafletCss}
      </style>
      <div id='mapstyle'>
      </div>


      <div id='map-${this.instanceId}'>
        <div class="loading-overlay" style="display: ${ this.options["topologySource"] != "url" || !!this._remoteLoaded ? "none" : "flex"}">
          Loading Topology Data...
        </div>
        <div class="error-overlay" style="display: ${ this.options["topologySource"] === "url" && !!this._remoteLoadError ? "flex" : "none"}">
          <div style='width:50%; margin:auto; padding-top:10px;'>
          <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="red" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style='margin: 0 3px -7px 0'>
          <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/>
          </svg>
          An error occured while loading Topology Data<br /><br />
          Check your network connection.<br /><br />

          Error details:<br />
          <pre>${ this._remoteLoadErrorMessage }</pre>
          </div>
        </div>
        <div class='home-overlay'>
            <div class="button tight-form-func" id="home_map" ${ !this.options.showViewControls ? "style='display:none;'" : "" }>
              🏠
            </div>
            <div class='button selected-only tight-form-func' id='clear_selection'">
              &times; Clear Selection
            </div>
        </div>
        <div class='legend-overlay'>
          <div id='legend-container'>
          </div>
        </div>
        ${ this.options.enableEditing && this.options.topologySource == "json" ? "<esnet-map-editing-interface></esnet-map-editing-interface>" : "" }
      </div>
      ${ this.options.showSidebar ? "<esnet-map-side-bar></esnet-map-side-bar>" : "" }`;
      this.mapContainer = this.shadow.querySelector(`#map-${this.instanceId}`);

      this.editingInterface = this.shadow.querySelector("esnet-map-editing-interface");
      if(this.editingInterface){
        this.editingInterface.setMapCanvas(this);
        this.editingInterface.topology = this.topology;
      }

      this.sideBar = this.shadow.querySelector("esnet-map-side-bar");
      if(this.sideBar){
        this.sideBar.setMapCanvas(this);
      }
      // if we have ResizeObserver in our context, do some extra watching
      if(typeof(ResizeObserver) != 'undefined'){
        const resizeObserver = new ResizeObserver(()=>{ this.recalculateMapZoom(); });
        resizeObserver.observe(this.shadow);
      }
    }
    this.renderStyle();
    this.renderLegend();
    if(this.height){
      this.mapContainer.style.height = this.height + 'px';
    }
    if(this.width){
      if(this.options.showSidebar){
        this.mapContainer.style.width = (this.width * 0.80) - 5 + 'px';
      } else {
        this.mapContainer.style.width = this.width + "px";
      }
    } else {
      if(this.options.showSidebar){
        this.mapContainer.style.width = "77%";
      } else {
        this.mapContainer.style.width = "100%";
      }
    }

    if(!this.map && this._options && this.topology){
      this.refresh();
    }
    this.map && this.map.renderMap();
    this.bindEvents({
      "#home_map@onclick": this.homeMap,
      "#clear_selection@onclick": this.clearSelection,
    })
  }

}

// register component
customElements.get('esnet-map-canvas') || customElements.define( 'esnet-map-canvas', MapCanvas );