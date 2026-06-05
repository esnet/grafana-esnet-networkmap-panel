# Change Log

All notable changes to this project will be documented in this file.

## v3.2.0 — 2026-06-05

### Added
- **Traffic match debug overlay** (`DebugColorMatchOverlay`): opt-in developer tool for
  visualising how traffic data matches map nodes/edges. Disabled by default; enable via
  the `enableMatchDebugging` panel option.
- **Additional tooltip context data**: custom tooltip templates now receive richer context
  (node/edge metadata, matched traffic values).
- **Node SVG template rendering**: non-string data values are JSON-serialised before being
  inserted into rendered node SVG templates.

### Fixed
- **PubSub subscription hash key bug**: subscriptions were all colliding on the literal key
  `"hash"` instead of the computed variable value, causing missed events when multiple
  subscribers existed.
- **Node coloration overrides**: node colour can now be overridden via `nodeValueField` and
  related options, taking precedence over edge-derived coloration.

### Security
- **XSS sanitisation**: custom legend HTML is now sanitised via DOMPurify before insertion
  into the DOM.

### Tests
- New tests for XSS sanitisation, tooltip context data, node coloration overrides, and the
  pubsub hash fix. New tests for traffic match debugging overlay constants.

---

## v3.1.0 — 2024-12-19

### Added
- **Up to 20 layers**: increased the layer limit from 3; each layer can load its topology
  JSON from a remote URL independently.
- **Playwright end-to-end test suite**: full E2E tests against a live Grafana Docker
  instance, covering authentication, dashboard navigation, plugin edit UI, and edge
  coloration with real traffic flow data.
- **React component tests** via Karma + Webpack/SWC: covers `MapPanel` rendering and
  Grafana dashboard variable integration (`locationService`).
- **Sidebar toggle from remote URL mode**: sidebar can now be toggled even when the panel
  is driven by a full remote configuration URL.
- **Node matching tests**: new Karma unit tests for node topology autodetection.
- **CI integration** (GitHub Actions): runs component tests and Playwright E2E on push and
  pull request.

### Fixed
- Fix bad interactions with the Grafana Apply Button (TERR-355).
- Various fixes for E2E test stability, auth setup, and Grafana 9/10 compatibility.

---

## v3.0.2 and earlier

See git history for changes prior to v3.1.0.

---

## v1.0.0

Initial Release
