import { TOPOLOGY, OPTIONS } from "./constants.js";

function makeCanvas(id) {
    const elem = document.createElement("esnet-map-canvas");
    elem.setAttribute("width", 800);
    elem.setAttribute("height", 400);
    elem.setAttribute("id", id);
    document.body.appendChild(elem);
    elem.setTopology(TOPOLOGY);
    return elem;
}

function getStyle(canvas) {
    const mapId = canvas.shadow.querySelector('[id^="map-"]').id;
    // Get all style blocks inside shadow
    return Array.from(canvas.shadow.querySelectorAll("style"))
        .map(s => s.textContent)
        .join("\n");
}

describe("Dark mode", () => {
    afterEach(() => {
        document.querySelectorAll("esnet-map-canvas").forEach(c => c.remove());
    });

    it("does not apply dark mode CSS when darkMode is false (default)", () => {
        const canvas = makeCanvas("test-dark-off");
        const opts = JSON.parse(JSON.stringify(OPTIONS));
        opts.darkMode = false;
        canvas.setOptions(opts);
        expect(getStyle(canvas)).not.toContain("invert(100%)");
    });

    it("applies invert filter when darkMode is true", () => {
        const canvas = makeCanvas("test-dark-on");
        const opts = JSON.parse(JSON.stringify(OPTIONS));
        opts.darkMode = true;
        canvas.setOptions(opts);
        expect(getStyle(canvas)).toContain("invert(100%)");
    });

    it("applies hue-rotate(180deg) in dark mode", () => {
        const canvas = makeCanvas("test-dark-hue");
        const opts = JSON.parse(JSON.stringify(OPTIONS));
        opts.darkMode = true;
        canvas.setOptions(opts);
        expect(getStyle(canvas)).toContain("hue-rotate(180deg)");
    });

    it("sets leaflet-container background to #000 in dark mode", () => {
        const canvas = makeCanvas("test-dark-bg");
        const opts = JSON.parse(JSON.stringify(OPTIONS));
        opts.darkMode = true;
        canvas.setOptions(opts);
        expect(getStyle(canvas)).toContain("background: #000");
    });

    it("applies dark tooltip styles in dark mode", () => {
        const canvas = makeCanvas("test-dark-tooltip");
        const opts = JSON.parse(JSON.stringify(OPTIONS));
        opts.darkMode = true;
        canvas.setOptions(opts);
        expect(getStyle(canvas)).toContain("sidebar-tooltip");
    });

    it("does not apply dark tooltip styles when darkMode is false", () => {
        const canvas = makeCanvas("test-light-tooltip");
        const opts = JSON.parse(JSON.stringify(OPTIONS));
        opts.darkMode = false;
        canvas.setOptions(opts);
        // dark tooltip should not be in styles
        const styles = getStyle(canvas);
        // The sidebar-tooltip rule only appears inside the darkMode block
        const darkBlock = styles.match(/invert[\s\S]*?sidebar-tooltip/);
        expect(darkBlock).toBeNull();
    });

    it("toggling darkMode on then off removes the dark styles", () => {
        const canvas = makeCanvas("test-dark-toggle");
        const opts = JSON.parse(JSON.stringify(OPTIONS));
        opts.darkMode = true;
        canvas.setOptions(opts);
        expect(getStyle(canvas)).toContain("invert(100%)");

        const opts2 = { ...opts, darkMode: false };
        canvas.setOptions(opts2);
        expect(getStyle(canvas)).not.toContain("invert(100%)");
    });

    it("darkMode is in _optionsToWatch so changes trigger re-render", () => {
        const canvas = makeCanvas("test-dark-watched");
        expect(canvas._optionsToWatch).toContain("darkMode");
    });

    describe("UI element dark styles", () => {
        it("applies dark background via .tight-form-func in dark mode", () => {
            const canvas = makeCanvas("test-dark-tight");
            const opts = JSON.parse(JSON.stringify(OPTIONS));
            opts.darkMode = true;
            canvas.setOptions(opts);
            // tight-form-func covers dialogs, buttons, legend, zoom controls, sidebar
            expect(getStyle(canvas)).toContain("tight-form-func");
        });

        it("does not apply dark color (#1a1a1a) when darkMode is false", () => {
            const canvas = makeCanvas("test-light-buttons");
            const opts = JSON.parse(JSON.stringify(OPTIONS));
            opts.darkMode = false;
            canvas.setOptions(opts);
            // #1a1a1a is the dark-mode-only background color — should not appear in light mode
            expect(getStyle(canvas)).not.toContain("#1a1a1a");
        });

        it("applies dark tooltip styles in dark mode", () => {
            const canvas = makeCanvas("test-dark-tooltip-bg");
            const opts = JSON.parse(JSON.stringify(OPTIONS));
            opts.darkMode = true;
            canvas.setOptions(opts);
            const styles = getStyle(canvas);
            expect(styles).toContain("tooltip-hover");
            expect(styles).toContain("#1a1a1a");
        });

        it("does not apply dark tooltip styles in light mode", () => {
            const canvas = makeCanvas("test-light-tooltip-bg");
            const opts = JSON.parse(JSON.stringify(OPTIONS));
            opts.darkMode = false;
            canvas.setOptions(opts);
            const styles = getStyle(canvas);
            // #1a1a1a should not appear outside dark mode
            expect(styles).not.toContain("#1a1a1a");
        });

        it("tight-form-func dark rule applies #1a1a1a background (beats :where() zero specificity)", () => {
            const canvas = makeCanvas("test-dark-tight-specificity");
            const opts = JSON.parse(JSON.stringify(OPTIONS));
            opts.darkMode = true;
            canvas.setOptions(opts);
            // #map-instanceId .tight-form-func has specificity 0,1,1 which beats :where() at 0,0,0
            const styles = getStyle(canvas);
            expect(styles).toContain("tight-form-func");
            expect(styles).toContain("#1a1a1a");
        });

        it("Grafana dark mode: :where(.tight-form-func) baseline has zero specificity so Grafana styles win", () => {
            // This is a structural test — verify the CSS baseline uses :where() for zero specificity.
            // Grafana's own .tight-form-func dark-mode rules will override it without needing options.darkMode.
            const canvas = makeCanvas("test-grafana-dark-compat");
            const opts = JSON.parse(JSON.stringify(OPTIONS));
            opts.darkMode = false;
            canvas.setOptions(opts);
            // The base CSS should include :where(.tight-form-func) with #FFF baseline
            const styles = getStyle(canvas);
            expect(styles).toContain(":where(.tight-form-func)");
        });
    });
});
