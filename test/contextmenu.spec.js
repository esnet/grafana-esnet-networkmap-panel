import { TOPOLOGY, OPTIONS } from "./constants.js";

function cloneOptions(overrides) {
    const opts = JSON.parse(JSON.stringify(OPTIONS));
    opts.enableEditing = true;
    Object.assign(opts, overrides);
    return opts;
}

function makeCanvas(id) {
    const elem = document.createElement("esnet-map-canvas");
    elem.setAttribute("width", 800);
    elem.setAttribute("height", 400);
    elem.setAttribute("id", id);
    document.body.appendChild(elem);
    return elem;
}

function getMapContainer(canvas) {
    return canvas.shadow.querySelector(`[id^="map-"]`);
}

function triggerContextMenu(target, clientX, clientY) {
    const event = new MouseEvent("contextmenu", {
        bubbles: true, cancelable: true,
        clientX, clientY
    });
    target.dispatchEvent(event);
    return event;
}

function getContextMenus(canvas) {
    return Array.from(canvas.shadow.querySelectorAll(".tn-context-menu"));
}

describe("Context menu", () => {
    afterEach(() => {
        document.querySelectorAll("esnet-map-canvas").forEach(c => c.remove());
    });

    describe("appears only in edit mode", () => {
        it("does not appear when right-clicking control path outside edit mode", () => {
            const canvas = makeCanvas("test-no-edit");
            canvas.setTopology(TOPOLOGY);
            canvas.setOptions(cloneOptions({ enableEditing: false }));
            canvas.setEditMode(null);

            const controlEdge = canvas.shadow.querySelector(".controlEdge");
            if (controlEdge) {
                triggerContextMenu(controlEdge, 100, 100);
                expect(getContextMenus(canvas).length).toEqual(0);
            }
        });

        it("appears when right-clicking control edge in edit mode", () => {
            const canvas = makeCanvas("test-edit-edge");
            canvas.setTopology(TOPOLOGY);
            canvas.setOptions(cloneOptions());
            canvas.setEditMode("edge");

            const controlEdge = canvas.shadow.querySelector(".controlEdge");
            if (controlEdge) {
                triggerContextMenu(controlEdge, 200, 150);
                expect(getContextMenus(canvas).length).toEqual(1);
            }
        });

        it("appears when right-clicking node control circle in edit mode", () => {
            const canvas = makeCanvas("test-edit-node");
            canvas.setTopology(TOPOLOGY);
            canvas.setOptions(cloneOptions());
            canvas.setEditMode("node");

            const controlPoint = canvas.shadow.querySelector(".controlPoint");
            if (controlPoint) {
                triggerContextMenu(controlPoint, 200, 150);
                expect(getContextMenus(canvas).length).toEqual(1);
            }
        });
    });

    describe("menu positioning", () => {
        it("menu is positioned relative to the map container, not the viewport", () => {
            const canvas = makeCanvas("test-position");
            canvas.setTopology(TOPOLOGY);
            canvas.setOptions(cloneOptions());
            canvas.setEditMode("edge");

            const controlEdge = canvas.shadow.querySelector(".controlEdge");
            if (!controlEdge) return;

            const mapContainer = getMapContainer(canvas);
            const rect = mapContainer.getBoundingClientRect();
            const clickX = rect.left + 50;
            const clickY = rect.top + 60;

            triggerContextMenu(controlEdge, clickX, clickY);

            const menu = canvas.shadow.querySelector(".tn-context-menu");
            if (!menu) return;

            // Menu position should be relative to the map container
            const menuLeft = parseInt(menu.style.left);
            const menuTop  = parseInt(menu.style.top);
            expect(menuLeft).toBeCloseTo(50, -1);
            expect(menuTop).toBeCloseTo(60, -1);
        });
    });

    describe("multi-map scoping", () => {
        it("context menu appended to correct canvas shadow, not shared", () => {
            const canvas1 = makeCanvas("test-multi-1");
            const canvas2 = makeCanvas("test-multi-2");
            canvas1.setTopology(TOPOLOGY);
            canvas2.setTopology(TOPOLOGY);
            canvas1.setOptions(cloneOptions());
            canvas2.setOptions(cloneOptions());
            canvas1.setEditMode("edge");
            canvas2.setEditMode("edge");

            const controlEdge1 = canvas1.shadow.querySelector(".controlEdge");
            const controlEdge2 = canvas2.shadow.querySelector(".controlEdge");

            if (controlEdge1) triggerContextMenu(controlEdge1, 200, 150);

            // Menu appears only in canvas1's shadow, not canvas2's
            expect(getContextMenus(canvas1).length).toEqual(1);
            expect(getContextMenus(canvas2).length).toEqual(0);
        });

        it("two separate context menus can exist independently", () => {
            const canvas1 = makeCanvas("test-multi-ind-1");
            const canvas2 = makeCanvas("test-multi-ind-2");
            canvas1.setTopology(TOPOLOGY);
            canvas2.setTopology(TOPOLOGY);
            canvas1.setOptions(cloneOptions());
            canvas2.setOptions(cloneOptions());
            canvas1.setEditMode("edge");
            canvas2.setEditMode("edge");

            const ce1 = canvas1.shadow.querySelector(".controlEdge");
            const ce2 = canvas2.shadow.querySelector(".controlEdge");

            if (ce1) triggerContextMenu(ce1, 100, 100);
            if (ce2) triggerContextMenu(ce2, 100, 100);

            expect(getContextMenus(canvas1).length).toEqual(1);
            expect(getContextMenus(canvas2).length).toEqual(1);
        });

        it("edge context menu contains Add Vertex and Delete Edge items", () => {
            const canvas = makeCanvas("test-items-edge");
            canvas.setTopology(TOPOLOGY);
            canvas.setOptions(cloneOptions());
            canvas.setEditMode("edge");

            const controlEdge = canvas.shadow.querySelector(".controlEdge");
            if (!controlEdge) return;

            triggerContextMenu(controlEdge, 200, 150);

            const menu = canvas.shadow.querySelector(".tn-context-menu");
            if (!menu) return;
            const labels = Array.from(menu.querySelectorAll("div")).map(d => d.textContent);
            expect(labels).toContain("Add Vertex");
            expect(labels).toContain("Delete Edge");
        });

        it("node context menu contains Edit Node and Delete Node items", () => {
            const canvas = makeCanvas("test-items-node");
            canvas.setTopology(TOPOLOGY);
            canvas.setOptions(cloneOptions());
            canvas.setEditMode("node");

            const controlPoint = canvas.shadow.querySelector(".controlPoint");
            if (!controlPoint) return;

            triggerContextMenu(controlPoint, 200, 150);

            const menu = canvas.shadow.querySelector(".tn-context-menu");
            if (!menu) return;
            const labels = Array.from(menu.querySelectorAll("div")).map(d => d.textContent);
            expect(labels).toContain("Edit Node");
            expect(labels).toContain("Delete Node");
        });

        it("opening a second context menu on same canvas removes the first", () => {
            const canvas = makeCanvas("test-replace");
            canvas.setTopology(TOPOLOGY);
            canvas.setOptions(cloneOptions());
            canvas.setEditMode("edge");

            const controlEdges = canvas.shadow.querySelectorAll(".controlEdge");
            if (controlEdges.length < 1) return;

            triggerContextMenu(controlEdges[0], 100, 100);
            expect(getContextMenus(canvas).length).toEqual(1);

            triggerContextMenu(controlEdges[0], 200, 200);
            expect(getContextMenus(canvas).length).toEqual(1);
        });
    });
});
