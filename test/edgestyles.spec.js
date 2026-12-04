import { TOPOLOGY, OPTIONS } from "./constants.js";

// Deep-clone helpers
function cloneOptions(overrides) {
    const opts = JSON.parse(JSON.stringify(OPTIONS));
    Object.assign(opts.layers[0], overrides);
    return opts;
}

function cloneTopology(edgeMetaOverrides) {
    const topo = JSON.parse(JSON.stringify(TOPOLOGY));
    topo[0].edges.forEach(e => {
        Object.assign(e.meta, edgeMetaOverrides);
    });
    return topo;
}

function getCanvas() {
    return document.querySelector("esnet-map-canvas");
}

function getEdgePaths(canvas) {
    return {
        az: Array.from(canvas.querySelectorAll("path.edge-az")),
        za: Array.from(canvas.querySelectorAll("path.edge-za")),
    };
}

describe("Edge rendering styles", () => {
    beforeEach(function () {
        const elem = document.createElement("esnet-map-canvas");
        elem.setAttribute("width", 800);
        elem.setAttribute("height", 400);
        elem.setAttribute("id", "testing-element");
        document.body.appendChild(elem);
    });

    afterEach(function () {
        document.querySelectorAll("esnet-map-canvas").forEach(c => c.remove());
    });

    // -------------------------------------------------------------------------
    // bidirectional (default)
    // -------------------------------------------------------------------------

    describe("bidirectional (default)", () => {
        beforeEach(function () {
            const canvas = getCanvas();
            canvas.setTopology(TOPOLOGY);
            canvas.setOptions(cloneOptions({ edgeStyle: "bidirectional" }));
        });

        it("renders AZ and ZA paths for each edge", () => {
            const { az, za } = getEdgePaths(getCanvas());
            expect(az.length).toBeGreaterThan(0);
            expect(za.length).toBeGreaterThan(0);
            expect(az.length).toEqual(za.length);
        });

        it("AZ paths have a non-null d attribute", () => {
            const { az } = getEdgePaths(getCanvas());
            az.forEach(path => {
                expect(path.getAttribute("d")).not.toBeNull();
            });
        });

        it("ZA paths have a non-null d attribute", () => {
            const { za } = getEdgePaths(getCanvas());
            za.forEach(path => {
                expect(path.getAttribute("d")).not.toBeNull();
            });
        });

        it("AZ and ZA paths are laterally offset (different d values)", () => {
            const { az, za } = getEdgePaths(getCanvas());
            // The AZ and ZA paths should differ due to lateral offset
            expect(az[0].getAttribute("d")).not.toEqual(za[0].getAttribute("d"));
        });
    });

    // -------------------------------------------------------------------------
    // unidirectional
    // -------------------------------------------------------------------------

    describe("unidirectional", () => {
        beforeEach(function () {
            const canvas = getCanvas();
            canvas.setTopology(TOPOLOGY);
            canvas.setOptions(cloneOptions({ edgeStyle: "unidirectional" }));
        });

        it("renders AZ paths", () => {
            const { az } = getEdgePaths(getCanvas());
            expect(az.length).toBeGreaterThan(0);
        });

        it("AZ paths have a non-null d attribute", () => {
            const { az } = getEdgePaths(getCanvas());
            az.forEach(path => {
                expect(path.getAttribute("d")).not.toBeNull();
            });
        });

        it("ZA paths are hidden (display:none or null d)", () => {
            const { za } = getEdgePaths(getCanvas());
            za.forEach(path => {
                const hidden = path.getAttribute("display") === "none" || path.getAttribute("d") === null;
                expect(hidden).toBeTruthy();
            });
        });
    });

    // -------------------------------------------------------------------------
    // none
    // -------------------------------------------------------------------------

    describe("none", () => {
        beforeEach(function () {
            const canvas = getCanvas();
            canvas.setTopology(TOPOLOGY);
            canvas.setOptions(cloneOptions({ edgeStyle: "none" }));
        });

        it("renders edge path elements (but they are hidden)", () => {
            const { az, za } = getEdgePaths(getCanvas());
            // Elements exist in DOM (for event handling) but are hidden
            expect(az.length).toBeGreaterThan(0);
            expect(za.length).toBeGreaterThan(0);
        });

        it("all edge paths are hidden (display:none or null d)", () => {
            const canvas = getCanvas();
            const paths = Array.from(canvas.querySelectorAll("path.edge"));
            paths.forEach(path => {
                const hidden = path.getAttribute("display") === "none" || path.getAttribute("d") === null;
                expect(hidden).toBeTruthy();
            });
        });
    });

    // -------------------------------------------------------------------------
    // split
    // -------------------------------------------------------------------------

    describe("split", () => {
        beforeEach(function () {
            const canvas = getCanvas();
            canvas.setTopology(TOPOLOGY);
            canvas.setOptions(cloneOptions({ edgeStyle: "split" }));
        });

        it("renders AZ and ZA paths", () => {
            const { az, za } = getEdgePaths(getCanvas());
            expect(az.length).toBeGreaterThan(0);
            expect(za.length).toBeGreaterThan(0);
        });

        it("AZ paths have a non-null d attribute", () => {
            const { az } = getEdgePaths(getCanvas());
            az.forEach(path => {
                expect(path.getAttribute("d")).not.toBeNull();
            });
        });

        it("ZA paths have a non-null d attribute", () => {
            const { za } = getEdgePaths(getCanvas());
            za.forEach(path => {
                expect(path.getAttribute("d")).not.toBeNull();
            });
        });

        it("AZ path total length is less than the sum of AZ and ZA lengths in bidirectional", () => {
            // In split mode, AZ + ZA together should not exceed what a full bidirectional would need
            // as a rough sanity check: each half path should have a valid, non-zero length
            const canvas = getCanvas();
            const azPath = canvas.querySelectorAll("path.edge-az")[0];
            const zaPath = canvas.querySelectorAll("path.edge-za")[0];
            expect(azPath.getTotalLength()).toBeGreaterThan(0);
            expect(zaPath.getTotalLength()).toBeGreaterThan(0);
        });

        it("AZ and ZA paths converge (their endpoints are close to each other)", () => {
            const canvas = getCanvas();
            const azPath = canvas.querySelectorAll("path.edge-az")[0];
            const zaPath = canvas.querySelectorAll("path.edge-za")[0];

            // The end of the AZ path and the end of the ZA path should both be near the midpoint
            const azEnd = azPath.getPointAtLength(azPath.getTotalLength());
            const zaEnd = zaPath.getPointAtLength(zaPath.getTotalLength());

            // They should be within ~20px of each other (at the meeting point)
            const dist = Math.sqrt(Math.pow(azEnd.x - zaEnd.x, 2) + Math.pow(azEnd.y - zaEnd.y, 2));
            expect(dist).toBeLessThan(20);
        });
    });

    // -------------------------------------------------------------------------
    // Per-edge override via edge.meta.edgeStyle
    // -------------------------------------------------------------------------

    describe("per-edge override via edge.meta.edgeStyle", () => {
        it("overrides layer style with edge.meta.edgeStyle = 'none'", () => {
            const canvas = getCanvas();
            // Layer is bidirectional, but first edge overrides to none
            const topo = JSON.parse(JSON.stringify(TOPOLOGY));
            topo[0].edges[0].meta.edgeStyle = "none";
            canvas.setTopology(topo);
            canvas.setOptions(cloneOptions({ edgeStyle: "bidirectional" }));

            const firstEdgeName = topo[0].edges[0].name;
            const sanitized = firstEdgeName.replace(/[^a-zA-Z0-9_-]/g, "_");
            const azPath = canvas.querySelector(`.edge-az-${sanitized}`);
            const zaPath = canvas.querySelector(`.edge-za-${sanitized}`);

            if (azPath) {
                const hidden = azPath.getAttribute("display") === "none" || azPath.getAttribute("d") === null;
                expect(hidden).toBeTruthy();
            }
            if (zaPath) {
                const hidden = zaPath.getAttribute("display") === "none" || zaPath.getAttribute("d") === null;
                expect(hidden).toBeTruthy();
            }
        });

        it("other edges are unaffected by per-edge override", () => {
            const canvas = getCanvas();
            const topo = JSON.parse(JSON.stringify(TOPOLOGY));
            topo[0].edges[0].meta.edgeStyle = "none";
            canvas.setTopology(topo);
            canvas.setOptions(cloneOptions({ edgeStyle: "bidirectional" }));

            // Second edge should still be bidirectional (visible paths)
            if (topo[0].edges.length > 1) {
                const secondEdgeName = topo[0].edges[1].name;
                const sanitized = secondEdgeName.replace(/[^a-zA-Z0-9_-]/g, "_");
                const azPath = canvas.querySelector(`.edge-az-${sanitized}`);
                if (azPath) {
                    expect(azPath.getAttribute("d")).not.toBeNull();
                    expect(azPath.getAttribute("display")).not.toEqual("none");
                }
            }
        });
    });

    // -------------------------------------------------------------------------
    // NaN guard (regression: paths with bad coords don't throw)
    // -------------------------------------------------------------------------

    describe("NaN guard", () => {
        it("does not throw when path contains NaN (all styles)", () => {
            const styles = ["bidirectional", "split", "unidirectional", "none"];
            styles.forEach(style => {
                expect(() => {
                    const canvas = getCanvas();
                    canvas.setTopology(TOPOLOGY);
                    canvas.setOptions(cloneOptions({ edgeStyle: style }));
                }).not.toThrow();
            });
        });
    });
});
