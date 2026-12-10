import { MapPanel } from "../../src/testables.ts";
import * as React from "react";
import { act } from "react-dom/test-utils";
import { LAVENDER, EXPECTED_NODE_MOUSEOVER_REGEX, TOPOLOGY, OPTIONS } from "../constants.js";
import { locationService } from "./LocationService"

describe("Component MapPanel", () => {
    beforeEach(async function(){
        let topo = JSON.parse(JSON.stringify(TOPOLOGY));
        let opts = JSON.parse(JSON.stringify(OPTIONS));
        opts.layers[0].mapjson = JSON.stringify(topo[0]);
        const props = {
            options: opts,
            fieldConfig: {
                defaults: {
                    thresholds: {
                        steps: []
                    }
                }
            },
            replaceVariables: function(){},
            data: { state: "loading", series: [] },
            onOptionsChange: function(){},
            eventBus: { getStream(){ return {subscribe: function(){ } } } }
        };
        await act(async () => {
            window.currentTextarea = React.createElement(MapPanel, props);
            reactRoot.render(window.currentTextarea);
        });
    });

    it("should be defined in the module scope", ()=>{
        expect(MapPanel).toBeDefined();
    });
    it("should call locationService.partial when a selection is set", async ()=>{
        spyOn(locationService, "partial");
        expect(locationService.partial).toHaveBeenCalledTimes(0);
        await act(async () => {
            // clear selection: call 1x
            // click edge to call 2x
            let elems = document.getElementsByClassName("edge-az");
            let elem = elems[0];
            let down = new MouseEvent("mousedown", {"bubbles": true});
            let up = new MouseEvent("mouseup", {"bubbles": true});
            elem.dispatchEvent(down);
            elem.dispatchEvent(up);
        })
        expect(locationService.partial).toHaveBeenCalledWith({"var-src": "A", "var-dst": "B", "var-node": null}, false);
        // once for 'clear selection' at startup, then for set selection on click
        expect(locationService.partial).toHaveBeenCalledTimes(2);
    })
    describe("prepareOptions()", () => {
        function makePanel(themeOverride) {
            const opts = JSON.parse(JSON.stringify(OPTIONS));
            const props = {
                options: opts,
                theme: themeOverride,
                fieldConfig: { defaults: { thresholds: { steps: [] } } },
                replaceVariables: function(){},
                data: { state: "loading", series: [] },
                onOptionsChange: function(){},
                eventBus: { getStream(){ return {subscribe: function(){}} } }
            };
            // Instantiate without mounting so we can call prepareOptions directly
            return new MapPanel(props);
        }

        it("injects darkMode:true when theme.isDark is true", () => {
            const panel = makePanel({ isDark: true });
            const result = panel.prepareOptions({ layers: [] });
            expect(result.darkMode).toBe(true);
        });

        it("injects darkMode:false when theme.isDark is false", () => {
            const panel = makePanel({ isDark: false });
            const result = panel.prepareOptions({ layers: [] });
            expect(result.darkMode).toBe(false);
        });

        it("injects darkMode:false when theme is absent (no-crash)", () => {
            const panel = makePanel(undefined);
            const result = panel.prepareOptions({ layers: [] });
            expect(result.darkMode).toBe(false);
        });

        it("assembles showBadges array from Q1/Mid/Q3 booleans", () => {
            const panel = makePanel({ isDark: false });
            const result = panel.prepareOptions({
                layers: [{ showBadgeQ1: true, showBadgeMid: false, showBadgeQ3: true }]
            });
            expect(result.layers[0].showBadges).toEqual([true, false, true]);
        });

        it("defaults missing badge booleans to false", () => {
            const panel = makePanel({ isDark: false });
            const result = panel.prepareOptions({ layers: [{}] });
            expect(result.layers[0].showBadges).toEqual([false, false, false]);
        });

        it("does not mutate the input options object", () => {
            const panel = makePanel({ isDark: true });
            const input = { layers: [{ showBadgeQ1: true }] };
            panel.prepareOptions(input);
            expect(input.darkMode).toBeUndefined();
        });

        it("handles options with no layers without crashing", () => {
            const panel = makePanel({ isDark: false });
            expect(() => panel.prepareOptions({})).not.toThrow();
            expect(() => panel.prepareOptions({ layers: null })).not.toThrow();
        });

        it("assembles showBadges independently for each layer in a multi-layer config", () => {
            const panel = makePanel({ isDark: false });
            const result = panel.prepareOptions({
                layers: [
                    { showBadgeQ1: true,  showBadgeMid: false, showBadgeQ3: false },
                    { showBadgeQ1: false, showBadgeMid: true,  showBadgeQ3: true  },
                ]
            });
            expect(result.layers[0].showBadges).toEqual([true,  false, false]);
            expect(result.layers[1].showBadges).toEqual([false, true,  true ]);
        });

        it("passes edgeStyle, curveType, and badgeTemplate through untouched", () => {
            const panel = makePanel({ isDark: false });
            const result = panel.prepareOptions({
                layers: [{
                    edgeStyle: "split",
                    curveType: "curveRoundedStep",
                    curveStepRadius: 5,
                    badgeTemplate: "<rect/>",
                }]
            });
            const layer = result.layers[0];
            expect(layer.edgeStyle).toBe("split");
            expect(layer.curveType).toBe("curveRoundedStep");
            expect(layer.curveStepRadius).toBe(5);
            expect(layer.badgeTemplate).toBe("<rect/>");
        });

        it("Q1/Mid/Q3 booleans are the source of truth and override any pre-existing showBadges", () => {
            // In the Grafana editor, the three booleans are what the user set.
            // showBadges is always assembled from them, never preserved from input.
            const panel = makePanel({ isDark: false });
            const result = panel.prepareOptions({
                layers: [{ showBadges: [true, true, true], showBadgeQ1: false, showBadgeMid: false, showBadgeQ3: false }]
            });
            expect(result.layers[0].showBadges).toEqual([false, false, false]);
        });
    });

    it("should call locationService.partial when selection is cleared", async ()=>{
        spyOn(locationService, "partial");
        await act(async () => {
            // clear selection: call 1x
            // click edge to call 2x
            let elems = document.getElementsByClassName("edge-az");
            let elem = elems[0];
            let down = new MouseEvent("mousedown", {"bubbles": true});
            let up = new MouseEvent("mouseup", {"bubbles": true});
            elem.dispatchEvent(down);
            elem.dispatchEvent(up);
            // click "Clear Selection" to call 3x
            elem = document.getElementById("clear_selection");
            let click = new MouseEvent("click", {"bubbles": true});
            elem.dispatchEvent(click);
        })
        expect(locationService.partial).toHaveBeenCalledWith({"var-src": null, "var-dst": null, "var-node": null}, false);
        expect(locationService.partial).toHaveBeenCalledTimes(3);
    })
})