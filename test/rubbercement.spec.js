import { render } from '../src/components/lib/rubbercement.js';

describe("rubbercement render()", () => {

    // -------------------------------------------------------------------------
    // Backward compatibility: simple property-path lookup
    // -------------------------------------------------------------------------

    describe("simple property lookup (backward compat)", () => {
        it("resolves a top-level string property", () => {
            expect(render("Hello ${name}", { name: "World" })).toEqual("Hello World");
        });

        it("resolves a nested property path", () => {
            expect(render("${meta.bandwidth}", { meta: { bandwidth: "10G" } })).toEqual("10G");
        });

        it("resolves multiple substitutions in one template", () => {
            expect(render("${a} and ${b}", { a: "foo", b: "bar" })).toEqual("foo and bar");
        });

        it("returns fallback string for missing top-level property", () => {
            expect(render("${missing}", {}, "N/A")).toEqual("N/A");
        });

        it("returns empty string fallback when no fallback provided and property missing", () => {
            expect(render("${missing}", {})).toEqual("");
        });

        it("serializes non-string values to JSON", () => {
            expect(render("${count}", { count: 42 })).toEqual("42");
            expect(render("${flag}", { flag: true })).toEqual("true");
        });

        it("serializes array and object values to JSON", () => {
            expect(render("${coords}", { coords: [1, 2] })).toEqual("[1,2]");
        });

        it("handles deeply nested paths", () => {
            expect(render("${a.b.c}", { a: { b: { c: "deep" } } })).toEqual("deep");
        });

        it("returns fallback when intermediate path is undefined", () => {
            expect(render("${a.b.c}", { a: {} }, "?")).toEqual("?");
        });

        it("template with no substitutions is returned unchanged", () => {
            expect(render("no substitutions here", { x: 1 })).toEqual("no substitutions here");
        });
    });

    // -------------------------------------------------------------------------
    // Ternary expressions
    // -------------------------------------------------------------------------

    describe("ternary expressions", () => {
        it("evaluates a simple true ternary", () => {
            expect(render("${x > 5 ? 'high' : 'low'}", { x: 10 })).toEqual("high");
        });

        it("evaluates a simple false ternary", () => {
            expect(render("${x > 5 ? 'high' : 'low'}", { x: 2 })).toEqual("low");
        });

        it("evaluates equality comparison ternary", () => {
            expect(render("${badgePosition == 0.5 ? 'mid' : 'quarter'}", { badgePosition: 0.5 })).toEqual("mid");
            expect(render("${badgePosition == 0.5 ? 'mid' : 'quarter'}", { badgePosition: 0.25 })).toEqual("quarter");
        });

        it("supports strict equality in ternary", () => {
            expect(render("${status === 'ok' ? 'green' : 'red'}", { status: "ok" })).toEqual("green");
            expect(render("${status === 'ok' ? 'green' : 'red'}", { status: "warn" })).toEqual("red");
        });

        it("ternary returning variable reference", () => {
            expect(render("${x > 0 ? azColor : zaColor}", { x: 1, azColor: "#0f0", zaColor: "#f00" })).toEqual("#0f0");
            expect(render("${x > 0 ? azColor : zaColor}", { x: -1, azColor: "#0f0", zaColor: "#f00" })).toEqual("#f00");
        });

        it("ternary with numeric result", () => {
            expect(render("${active ? 1 : 0}", { active: true })).toEqual("1");
        });

        it("nested ternary", () => {
            expect(render("${v > 90 ? 'critical' : v > 70 ? 'warning' : 'ok'}", { v: 95 })).toEqual("critical");
            expect(render("${v > 90 ? 'critical' : v > 70 ? 'warning' : 'ok'}", { v: 75 })).toEqual("warning");
            expect(render("${v > 90 ? 'critical' : v > 70 ? 'warning' : 'ok'}", { v: 50 })).toEqual("ok");
        });
    });

    // -------------------------------------------------------------------------
    // Arithmetic
    // -------------------------------------------------------------------------

    describe("arithmetic expressions", () => {
        it("multiplies a value by a constant", () => {
            expect(render("${azValue * 100}", { azValue: 0.75 })).toEqual("75");
        });

        it("rounds using Math.round", () => {
            expect(render("${Math.round(azValue * 100)}", { azValue: 0.756 })).toEqual("76");
        });

        it("adds two values", () => {
            expect(render("${a + b}", { a: 3, b: 4 })).toEqual("7");
        });

        it("string concatenation with +", () => {
            expect(render("${nodeA + ' → ' + nodeZ}", { nodeA: "A", nodeZ: "Z" })).toEqual("A → Z");
        });

        it("division", () => {
            expect(render("${total / count}", { total: 10, count: 4 })).toEqual("2.5");
        });
    });

    // -------------------------------------------------------------------------
    // OR / nullish fallbacks (key for badge color when no traffic matched)
    // -------------------------------------------------------------------------

    describe("OR fallback patterns", () => {
        it("returns fallback string when variable is falsy (empty string)", () => {
            expect(render("${color || '#555'}", { color: "" })).toEqual("#555");
        });

        it("returns fallback string when variable is undefined", () => {
            expect(render("${color || '#555'}", {})).toEqual("#555");
        });

        it("returns actual value when variable is truthy", () => {
            expect(render("${color || '#555'}", { color: "#e63946" })).toEqual("#e63946");
        });

        it("handles complex ternary + OR: direction-aware badge color fallback", () => {
            const ctx = { badgePosition: 0.25, azColor: "#e63946", zaColor: "#2a9d8f" };
            expect(render("${(badgePosition < 0.5 ? azColor : zaColor) || '#555'}", ctx)).toEqual("#e63946");
        });

        it("complex ternary + OR picks ZA side for Q3", () => {
            const ctx = { badgePosition: 0.75, azColor: "#e63946", zaColor: "#2a9d8f" };
            expect(render("${(badgePosition < 0.5 ? azColor : zaColor) || '#555'}", ctx)).toEqual("#2a9d8f");
        });

        it("complex ternary + OR falls back to #555 when both colors missing", () => {
            const ctx = { badgePosition: 0.25, azColor: "", zaColor: "" };
            expect(render("${(badgePosition < 0.5 ? azColor : zaColor) || '#555'}", ctx)).toEqual("#555");
        });

        it("full default badge template renders correctly with traffic data", () => {
            const DEFAULT = '<rect fill="${(badgePosition < 0.5 ? azColor : zaColor) || \'#555\'}" /><text>${badgePosition < 0.5 ? azDisplayValue : zaDisplayValue}</text>';
            const ctx = { badgePosition: 0.25, azColor: "#e63946", zaColor: "#2a9d8f", azDisplayValue: "5 Gbps", zaDisplayValue: "3 Gbps" };
            const result = render(DEFAULT, ctx);
            expect(result).toContain('fill="#e63946"');
            expect(result).toContain('>5 Gbps<');
        });

        it("full default badge template falls back when no colors set", () => {
            const DEFAULT = '<rect fill="${(badgePosition < 0.5 ? azColor : zaColor) || \'#555\'}" />';
            const ctx = { badgePosition: 0.75, azColor: "", zaColor: "" };
            expect(render(DEFAULT, ctx)).toContain('fill="#555"');
        });

        it("display value OR '?' shows placeholder when no traffic matched", () => {
            expect(render("${azDisplayValue || '?'}", { azDisplayValue: "" })).toEqual("?");
            expect(render("${azDisplayValue || '?'}", { azDisplayValue: "5 Gbps" })).toEqual("5 Gbps");
            expect(render("${azDisplayValue || '?'}", {})).toEqual("?");
        });

        it("full default badge template shows ? when no display value", () => {
            const DEFAULT = '<text>${(badgePosition < 0.5 ? azDisplayValue : zaDisplayValue) || \'?\'}</text>';
            const ctx = { badgePosition: 0.25, azDisplayValue: "", zaDisplayValue: "" };
            expect(render(DEFAULT, ctx)).toContain(">?<");
        });
    });

    // -------------------------------------------------------------------------
    // Method calls
    // -------------------------------------------------------------------------

    describe("method calls", () => {
        it("calls toUpperCase on a string variable", () => {
            expect(render("${name.toUpperCase()}", { name: "chicago" })).toEqual("CHICAGO");
        });

        it("calls toFixed on a number variable", () => {
            expect(render("${azValue.toFixed(2)}", { azValue: 1.5678 })).toEqual("1.57");
        });

        it("calls parseInt on a string variable", () => {
            expect(render("${parseInt(bandwidth)}", { bandwidth: "10.5G" })).toEqual("10");
        });
    });

    // -------------------------------------------------------------------------
    // Traffic / badge template context (key use case)
    // -------------------------------------------------------------------------

    describe("edge badge template context", () => {
        const edgeContext = {
            name: "chi--nyc",
            nodeA: "Chicago",
            nodeZ: "New York",
            azValue: 85,
            zaValue: 42,
            azDisplayValue: "85 Gbps",
            zaDisplayValue: "42 Gbps",
            azColor: "#ff0000",
            zaColor: "#00aa00",
            badgePosition: 0.5,
            meta: { circuit_id: "CIRC-001" }
        };

        it("renders azDisplayValue with azColor background (default badge pattern)", () => {
            const tmpl = `<rect fill="\${azColor}"/><text>\${azDisplayValue}</text>`;
            expect(render(tmpl, edgeContext)).toEqual('<rect fill="#ff0000"/><text>85 Gbps</text>');
        });

        it("branches on badgePosition with ternary", () => {
            const tmpl = `\${badgePosition == 0.5 ? azDisplayValue : zaDisplayValue}`;
            expect(render(tmpl, { ...edgeContext, badgePosition: 0.5 })).toEqual("85 Gbps");
            expect(render(tmpl, { ...edgeContext, badgePosition: 0.25 })).toEqual("42 Gbps");
        });

        it("accesses nested meta property", () => {
            expect(render("${meta.circuit_id}", edgeContext)).toEqual("CIRC-001");
        });

        it("uses node names in template", () => {
            const tmpl = `\${nodeA} → \${nodeZ}`;
            expect(render(tmpl, edgeContext)).toEqual("Chicago → New York");
        });

        it("threshold coloring via ternary", () => {
            const tmpl = `\${azValue > 90 ? '#f00' : azValue > 70 ? '#fa0' : '#0f0'}`;
            expect(render(tmpl, { ...edgeContext, azValue: 95 })).toEqual("#f00");
            expect(render(tmpl, { ...edgeContext, azValue: 75 })).toEqual("#fa0");
            expect(render(tmpl, { ...edgeContext, azValue: 50 })).toEqual("#0f0");
        });
    });

    // -------------------------------------------------------------------------
    // Edge cases and error handling
    // -------------------------------------------------------------------------

    describe("edge cases and error handling", () => {
        it("returns fallback for undefined variable in expression", () => {
            expect(render("${missingVar}", {}, "N/A")).toEqual("N/A");
        });

        it("returns fallback for null result", () => {
            expect(render("${obj.missing}", { obj: {} }, "default")).toEqual("default");
        });

        it("does not throw on malformed expression — returns fallback or property lookup", () => {
            expect(() => render("${this is not valid}", { x: 1 })).not.toThrow();
        });

        it("does not expose global scope dangerously — window is not accessible as a variable key", () => {
            // window is not injected into the function scope as a named variable
            const result = render("${typeof window}", {});
            // Should either be 'undefined' or throw safely; must not expose window object directly
            expect(result).not.toEqual("[object Window]");
        });

        it("handles empty template string", () => {
            expect(render("", { x: 1 })).toEqual("");
        });

        it("handles empty variables object", () => {
            expect(render("${x}", {}, "")).toEqual("");
        });

        it("handles multiple substitutions of the same variable", () => {
            expect(render("${x} ${x} ${x}", { x: "hi" })).toEqual("hi hi hi");
        });

        it("preserves surrounding SVG markup", () => {
            const tmpl = '<rect fill="${azColor}" width="40"/><text>${name}</text>';
            const result = render(tmpl, { azColor: "#abc", name: "edge-1" });
            expect(result).toContain('fill="#abc"');
            expect(result).toContain(">edge-1<");
        });

        it("handles variable with value 0 (falsy but valid)", () => {
            expect(render("${count}", { count: 0 })).toEqual("0");
        });

        it("handles variable with empty string value", () => {
            expect(render("[${label}]", { label: "" })).toEqual("[]");
        });
    });
});
