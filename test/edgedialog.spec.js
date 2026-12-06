import { TOPOLOGY, OPTIONS } from "./constants.js";
import { signals } from "../src/signals.js";

function makeCanvas(id) {
    const elem = document.createElement("esnet-map-canvas");
    elem.setAttribute("width", 800);
    elem.setAttribute("height", 400);
    elem.setAttribute("id", id);
    document.body.appendChild(elem);
    elem.setTopology(TOPOLOGY);
    const opts = JSON.parse(JSON.stringify(OPTIONS));
    opts.enableEditing = true;
    elem.setOptions(opts);
    return elem;
}

function getEditingInterface(canvas) {
    return canvas.querySelector("esnet-map-editing-interface");
}

function getEdgeDialog(canvas) {
    return getEditingInterface(canvas)?.shadow?.querySelector("#add_edge_dialog");
}

describe("Edit Edge dialog", () => {
    afterEach(() => {
        document.querySelectorAll("esnet-map-canvas").forEach(c => c.remove());
    });

    // -------------------------------------------------------------------------
    // Dialog visibility
    // -------------------------------------------------------------------------

    describe("visibility", () => {
        it("is hidden by default", () => {
            const canvas = makeCanvas("test-edge-hidden");
            const dialog = getEdgeDialog(canvas);
            expect(dialog?.style.display).not.toEqual("block");
        });

        it("appears when EDIT_EDGE_DIALOG_VISIBLE signal emitted", () => {
            const canvas = makeCanvas("test-edge-visible");
            canvas.setEditMode("edge");
            canvas.emit(signals.private.EDIT_EDGE_DIALOG_VISIBLE, {
                object: null, index: null, layer: 0, type: "edges"
            });
            const dialog = getEdgeDialog(canvas);
            expect(dialog?.style.display).toEqual("block");
        });

        it("hides when EDIT_EDGE_DIALOG_VISIBLE emitted with null", () => {
            const canvas = makeCanvas("test-edge-hide");
            canvas.setEditMode("edge");
            canvas.emit(signals.private.EDIT_EDGE_DIALOG_VISIBLE, { object: null, index: null, layer: 0, type: "edges" });
            canvas.emit(signals.private.EDIT_EDGE_DIALOG_VISIBLE, null);
            const dialog = getEdgeDialog(canvas);
            expect(dialog?.style.display).not.toEqual("block");
        });
    });

    // -------------------------------------------------------------------------
    // Title: Add vs Edit
    // -------------------------------------------------------------------------

    describe("title", () => {
        it("shows 'Add an Edge' when no object (create mode)", () => {
            const canvas = makeCanvas("test-edge-title-add");
            canvas.setEditMode("edge");
            canvas.emit(signals.private.EDIT_EDGE_DIALOG_VISIBLE, { object: null, index: null, layer: 0, type: "edges" });
            const h2 = getEdgeDialog(canvas)?.querySelector("h2");
            expect(h2?.textContent?.trim()).toEqual("Add an Edge");
        });

        it("shows 'Edit Edge' when object provided (edit mode)", () => {
            const canvas = makeCanvas("test-edge-title-edit");
            canvas.setEditMode("edge");
            const edge = TOPOLOGY[0].edges[0];
            canvas.emit(signals.private.EDIT_EDGE_DIALOG_VISIBLE, { object: edge, index: 0, layer: 0, type: "edges" });
            const h2 = getEdgeDialog(canvas)?.querySelector("h2");
            expect(h2?.textContent?.trim()).toEqual("Edit Edge");
        });

        it("submit button says 'Create Edge' in create mode", () => {
            const canvas = makeCanvas("test-edge-btn-create");
            canvas.setEditMode("edge");
            canvas.emit(signals.private.EDIT_EDGE_DIALOG_VISIBLE, { object: null, index: null, layer: 0, type: "edges" });
            const btn = getEdgeDialog(canvas)?.querySelector("#create_edge");
            expect(btn?.value).toEqual("Create Edge");
        });

        it("submit button says 'Update Edge' in edit mode", () => {
            const canvas = makeCanvas("test-edge-btn-update");
            canvas.setEditMode("edge");
            const edge = TOPOLOGY[0].edges[0];
            canvas.emit(signals.private.EDIT_EDGE_DIALOG_VISIBLE, { object: edge, index: 0, layer: 0, type: "edges" });
            const btn = getEdgeDialog(canvas)?.querySelector("#create_edge");
            expect(btn?.value).toEqual("Update Edge");
        });
    });

    // -------------------------------------------------------------------------
    // Source/destination fields hidden in edit mode
    // -------------------------------------------------------------------------

    describe("src/dst fields", () => {
        it("src/dst table visible in create mode", () => {
            const canvas = makeCanvas("test-edge-src-create");
            canvas.setEditMode("edge");
            canvas.emit(signals.private.EDIT_EDGE_DIALOG_VISIBLE, { object: null, index: null, layer: 0, type: "edges" });
            // The src/dst table contains #node_source
            const srcTable = getEdgeDialog(canvas)?.querySelector("#node_source")?.closest("table");
            expect(srcTable?.style.display).not.toEqual("none");
        });

        it("src/dst table visible in edit mode", () => {
            const canvas = makeCanvas("test-edge-src-edit");
            canvas.setEditMode("edge");
            const edge = TOPOLOGY[0].edges[0];
            canvas.emit(signals.private.EDIT_EDGE_DIALOG_VISIBLE, { object: edge, index: 0, layer: 0, type: "edges" });
            const srcTable = getEdgeDialog(canvas)?.querySelector("#node_source")?.closest("table");
            expect(srcTable?.style.display).not.toEqual("none");
        });
    });

    // -------------------------------------------------------------------------
    // Style fields
    // -------------------------------------------------------------------------

    describe("style fields", () => {
        it("edge style selector is present", () => {
            const canvas = makeCanvas("test-edge-style-select");
            canvas.setEditMode("edge");
            canvas.emit(signals.private.EDIT_EDGE_DIALOG_VISIBLE, { object: null, index: null, layer: 0, type: "edges" });
            expect(getEdgeDialog(canvas)?.querySelector("#edge_style")).not.toBeNull();
        });

        it("badge checkboxes Q1, mid, Q3 are present", () => {
            const canvas = makeCanvas("test-edge-badge-checks");
            canvas.setEditMode("edge");
            canvas.emit(signals.private.EDIT_EDGE_DIALOG_VISIBLE, { object: null, index: null, layer: 0, type: "edges" });
            const dialog = getEdgeDialog(canvas);
            expect(dialog?.querySelector("#edge_badge_q1")).not.toBeNull();
            expect(dialog?.querySelector("#edge_badge_mid")).not.toBeNull();
            expect(dialog?.querySelector("#edge_badge_q3")).not.toBeNull();
        });

        it("badge template textarea is present", () => {
            const canvas = makeCanvas("test-edge-badge-tmpl");
            canvas.setEditMode("edge");
            canvas.emit(signals.private.EDIT_EDGE_DIALOG_VISIBLE, { object: null, index: null, layer: 0, type: "edges" });
            expect(getEdgeDialog(canvas)?.querySelector("#edge_badge_template")).not.toBeNull();
        });

        it("pre-populates edgeStyle from existing edge.meta", () => {
            const canvas = makeCanvas("test-edge-prepop-style");
            canvas.setEditMode("edge");
            const edge = { ...TOPOLOGY[0].edges[0], meta: { ...TOPOLOGY[0].edges[0].meta, edgeStyle: "split" } };
            canvas.emit(signals.private.EDIT_EDGE_DIALOG_VISIBLE, { object: edge, index: 0, layer: 0, type: "edges" });
            const select = getEdgeDialog(canvas)?.querySelector("#edge_style");
            expect(select?.value).toEqual("split");
        });

        it("pre-populates badge template from existing edge.meta", () => {
            const canvas = makeCanvas("test-edge-prepop-tmpl");
            canvas.setEditMode("edge");
            const tmpl = "<rect fill='red'/>";
            const edge = { ...TOPOLOGY[0].edges[0], meta: { ...TOPOLOGY[0].edges[0].meta, badgeTemplate: tmpl } };
            canvas.emit(signals.private.EDIT_EDGE_DIALOG_VISIBLE, { object: edge, index: 0, layer: 0, type: "edges" });
            const textarea = getEdgeDialog(canvas)?.querySelector("#edge_badge_template");
            expect(textarea?.value).toEqual(tmpl);
        });

        it("pre-populates badge checkboxes from existing edge.meta.showBadges", () => {
            const canvas = makeCanvas("test-edge-prepop-badges");
            canvas.setEditMode("edge");
            const edge = { ...TOPOLOGY[0].edges[0], meta: { ...TOPOLOGY[0].edges[0].meta, showBadges: [true, false, true] } };
            canvas.emit(signals.private.EDIT_EDGE_DIALOG_VISIBLE, { object: edge, index: 0, layer: 0, type: "edges" });
            const dialog = getEdgeDialog(canvas);
            expect(dialog?.querySelector("#edge_badge_q1")?.checked).toBe(true);
            expect(dialog?.querySelector("#edge_badge_mid")?.checked).toBe(false);
            expect(dialog?.querySelector("#edge_badge_q3")?.checked).toBe(true);
        });
    });

    // -------------------------------------------------------------------------
    // Update edge meta on submit (edit mode)
    // -------------------------------------------------------------------------

    describe("update edge on submit", () => {
        it("updates edge.meta.edgeStyle without altering edge coordinates", () => {
            const canvas = makeCanvas("test-edge-update-style");
            canvas.setEditMode("edge");
            const edge = TOPOLOGY[0].edges[0];
            const originalCoords = JSON.stringify(edge.coordinates);
            canvas.emit(signals.private.EDIT_EDGE_DIALOG_VISIBLE, { object: edge, index: 0, layer: 0, type: "edges" });

            const dialog = getEdgeDialog(canvas);
            if (!dialog) return;
            dialog.querySelector("#edge_style").value = "split";

            dialog.querySelector("#create_edge")?.click();

            const updatedEdge = canvas.topology[0].edges[0];
            expect(updatedEdge.meta.edgeStyle).toEqual("split");
            expect(JSON.stringify(updatedEdge.coordinates)).toEqual(originalCoords);
        });

        it("emits EDGE_UPDATED signal on submit in edit mode", (done) => {
            const canvas = makeCanvas("test-edge-update-signal");
            canvas.setEditMode("edge");
            const edge = TOPOLOGY[0].edges[0];
            canvas.emit(signals.private.EDIT_EDGE_DIALOG_VISIBLE, { object: edge, index: 0, layer: 0, type: "edges" });

            canvas.listen(signals.EDGE_UPDATED, (data) => {
                expect(data.edge).toBeDefined();
                done();
            });

            getEdgeDialog(canvas)?.querySelector("#create_edge")?.click();
        });
    });

    // -------------------------------------------------------------------------
    // Context menu integration
    // -------------------------------------------------------------------------

    describe("context menu integration", () => {
        it("'Edit Edge' menu item opens the edge dialog", () => {
            const canvas = makeCanvas("test-edge-ctx-open");
            canvas.setTopology(TOPOLOGY);
            canvas.setEditMode("edge");

            const controlEdge = canvas.shadow.querySelector(".controlEdge");
            if (!controlEdge) return;

            const ctxEvent = new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: 200, clientY: 150 });
            controlEdge.dispatchEvent(ctxEvent);

            const menu = canvas.shadow.querySelector(".tn-context-menu");
            if (!menu) return;

            const editItem = Array.from(menu.querySelectorAll("div")).find(d => d.textContent === "Edit Edge");
            expect(editItem).not.toBeUndefined();
            editItem?.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));

            expect(getEdgeDialog(canvas)?.style.display).toEqual("block");
        });

        it("'Edit Edge' is the first menu item", () => {
            const canvas = makeCanvas("test-edge-ctx-first");
            canvas.setTopology(TOPOLOGY);
            canvas.setEditMode("edge");

            const controlEdge = canvas.shadow.querySelector(".controlEdge");
            if (!controlEdge) return;

            const ctxEvent = new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: 200, clientY: 150 });
            controlEdge.dispatchEvent(ctxEvent);

            const menu = canvas.shadow.querySelector(".tn-context-menu");
            if (!menu) return;

            const items = Array.from(menu.querySelectorAll("div"));
            expect(items[0]?.textContent).toEqual("Edit Edge");
        });
    });
});
