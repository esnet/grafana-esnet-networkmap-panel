// Shared navigation and styling for all demo pages.
// Include with: <script type="module" src="./demo-common.js"></script>

const NAV_LINKS = [
    { href: "/",                label: "Main Demo" },
    { href: "/autodetect.html", label: "Autodetect" },
    { href: "/node_matching.html", label: "Node Matching" },
    { href: "/edge-styles.html", label: "Edge Styles" },
    { href: "/dark-mode.html",   label: "Dark Mode" },
];

const CSS = `
    body { font-family: sans-serif; margin: 0; background: #f5f5f5; }
    .demo-header { background: #155966; color: white; padding: 10px 16px; display: flex; align-items: center; gap: 24px; }
    .demo-header h1 { font-size: 1.1em; margin: 0; font-weight: 600; white-space: nowrap; }
    .demo-nav { display: flex; gap: 4px; flex-wrap: wrap; }
    .demo-nav a { color: rgba(255,255,255,0.8); text-decoration: none; padding: 4px 10px; border-radius: 4px; font-size: 13px; }
    .demo-nav a:hover { background: rgba(255,255,255,0.15); color: white; }
    .demo-nav a.active { background: rgba(255,255,255,0.25); color: white; }
    a.demo-btn { display: inline-block; padding: 4px 10px; background: #155966; color: white; border-radius: 4px; text-decoration: none; font-size: 13px; border: 1px solid #0a4854; }
    a.demo-btn:hover { background: #0a4854; color: white; }
    .demo-body { padding: 16px; }
`;

// Inject shared CSS
const style = document.createElement("style");
style.textContent = CSS;
document.head.appendChild(style);

// Build and inject nav header
const header = document.createElement("div");
header.className = "demo-header";
const title = document.querySelector("h1");
const h1 = document.createElement("h1");
h1.textContent = title ? title.textContent : document.title;
if (title) title.style.display = "none";

const nav = document.createElement("nav");
nav.className = "demo-nav";
NAV_LINKS.forEach(({ href, label }) => {
    const a = document.createElement("a");
    a.href = href;
    a.textContent = label;
    if (location.pathname === href || (href === "/" && location.pathname === "/index.html")) {
        a.classList.add("active");
    }
    nav.appendChild(a);
});

header.appendChild(h1);
header.appendChild(nav);
document.body.prepend(header);

// Wrap remaining body content in .demo-body if not already
const body = document.body;
const wrapper = document.createElement("div");
wrapper.className = "demo-body";
while (body.children.length > 1) {
    wrapper.appendChild(body.children[1]);
}
body.appendChild(wrapper);
