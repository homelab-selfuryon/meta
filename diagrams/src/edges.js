// Theme from the query string, then edges between elements once fonts and layout are final.
// EDGES: [from, to, {from: side, to: side, label, kind: "pr" | "pull", at: 0..1}]; sides r, l, t, b.
document.documentElement.dataset.theme = new URLSearchParams(location.search).get("theme") || "light";
function drawEdges(edges) {
  const root = document.querySelector(".canvas");
  const box = root.getBoundingClientRect();
  const css = getComputedStyle(document.documentElement);
  const color = { pr: css.getPropertyValue("--blue"), pull: css.getPropertyValue("--teal") };
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("class", "edges");
  root.prepend(svg);
  svg.innerHTML = Object.entries(color).map(([k, c]) =>
    `<marker id="m-${k}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0L10,5L0,10z" fill="${c}"/></marker>`).join("");
  const point = (el, side) => {
    const r = document.querySelector(el).getBoundingClientRect();
    const x = r.left - box.left, y = r.top - box.top;
    return { r: [x + r.width, y + r.height / 2], l: [x, y + r.height / 2], t: [x + r.width / 2, y], b: [x + r.width / 2, y + r.height] }[side];
  };
  for (const [from, to, o = {}] of edges) {
    const fs = o.from || "r", ts = o.to || "l", kind = o.kind || "pull";
    const [x1, y1] = point(from, fs), [x2, y2] = point(to, ts);
    const d = Math.max(30, Math.abs((fs === "r" || fs === "l" ? x2 - x1 : y2 - y1)) / 2);
    const off = (s) => ({ r: [d, 0], l: [-d, 0], t: [0, -d], b: [0, d] })[s];
    const [a, b] = [off(fs), off(ts)];
    const p = document.createElementNS(ns, "path");
    p.setAttribute("d", `M${x1},${y1} C${x1 + a[0]},${y1 + a[1]} ${x2 + b[0]},${y2 + b[1]} ${x2},${y2}`);
    p.setAttribute("fill", "none");
    p.setAttribute("stroke", color[kind]);
    p.setAttribute("stroke-width", "2");
    if (kind === "pr") p.setAttribute("stroke-dasharray", "6 5");
    p.setAttribute("marker-end", `url(#m-${kind})`);
    if (o.both) p.setAttribute("marker-start", `url(#m-${kind})`);
    svg.appendChild(p);
    if (o.label) {
      const t = o.at ?? 0.5;
      const q = p.getPointAtLength(p.getTotalLength() * t);
      const l = document.createElement("div");
      l.className = "elabel";
      l.textContent = o.label;
      l.style.left = `${q.x + (o.dx || 0)}px`;
      l.style.top = `${q.y + (o.dy || 0)}px`;
      root.appendChild(l);
    }
  }
}
window.addEventListener("load", () => document.fonts.ready.then(() => window.EDGES && drawEdges(window.EDGES)));
