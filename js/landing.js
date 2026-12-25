"use strict";

/* Landing page: a small playable board with a Summit defense plan. */
const Landing = (() => {
  const MAP = "756da597";
  const METRE = 1000 / MAPM[MAP].m;
  const NS = "http://www.w3.org/2000/svg";

  // Positions are on the map as shown here: turned 270°, CT spawn on the left.
  // An ability with a parent moves together with that agent.
  const START = [
    {
      id: "breach",
      agent: "5f8d3a7f",
      x: 345,
      y: 292,
      ability: { slot: "Ability2", dx: 17, dy: 1, angle: -29, length: 56, width: 6 },
    },
    { id: "omen", agent: "8e253930", x: 337, y: 437 },
    {
      id: "yoru",
      agent: "7f94d92c",
      x: 328,
      y: 592,
      ability: { slot: "Ability2", dx: 8, dy: -20, angle: -108, length: 30, width: 1 },
    },
    { id: "jett", agent: "add6443a", x: 433, y: 543, route: [25, -15, 223, -87] },
    { id: "camera", agent: "117ed9e3", x: 496, y: 914, slot: "Ability2", cone: true },
    { id: "cypher", agent: "117ed9e3", x: 444, y: 872 },
  ];
  let items = START.map(item => ({ ...item }));

  function drawAbility({ dx, dy, angle, length, width }) {
    const w = Math.max(width * METRE, 7);
    return `<rect class="demo-range" x="0" y="${-w / 2}" width="${length * METRE}" height="${w}" transform="translate(${dx} ${dy}) rotate(${angle})"/>`;
  }

  function drawItem(item) {
    const small = !!item.slot;
    const r = small ? 21 : 31;
    const size = small ? 28 : 56;
    const src = small ? asset.ab(item.agent, item.slot) : asset.ag(item.agent);
    const name = AGM[item.agent].name + (small ? " · " + AGM[item.agent].ab[SI[item.slot]] : "");
    const extras =
      (item.ability ? drawAbility(item.ability) : "") +
      (item.cone ? `<path class="demo-range" d="M0 0L-80 -150A170 170 0 0 1 80 -150Z"/>` : "") +
      (item.route
        ? `<path class="demo-route" marker-end="url(#demoArrow)" d="M${item.route[0]} ${item.route[1]}L${item.route[2]} ${item.route[3]}"/>`
        : "");
    return `<g data-id="${item.id}" transform="translate(${item.x} ${item.y})">${extras}
      <g class="demo-item" tabindex="0" role="button" aria-label="${name}">
        <circle class="demo-ring" r="${r}"/>
        <image href="${src}" x="${-size / 2}" y="${-size / 2}" width="${size}" height="${size}"${small ? "" : ' clip-path="url(#demoClip)"'}/>
      </g></g>`;
  }

  function site(letter) {
    const [x, y] = SP[MAP].s[letter];
    return `<text class="demo-site" x="${y}" y="${1000 - x}">${letter}</text>`;
  }

  function render(root) {
    root.innerHTML = `<svg viewBox="0 -4 1000 990" xmlns="${NS}">
      <defs>
        <clipPath id="demoClip"><circle r="28"/></clipPath>
        <marker id="demoArrow" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="4.5" markerHeight="4.5" orient="auto"><path d="M0 0L10 5L0 10Z" fill="#ff4655"/></marker>
      </defs>
      <image href="${asset.map(MAP)}" width="1000" height="1000" opacity=".62" transform="rotate(270 500 500)"/>
      ${site("A")}${site("B")}
      ${items.map(drawItem).join("")}
    </svg>`;
  }

  function move(root, item, x, y) {
    item.x = Math.min(970, Math.max(30, Math.round(x)));
    item.y = Math.min(950, Math.max(50, Math.round(y)));
    root.querySelector(`[data-id="${item.id}"]`).setAttribute("transform", `translate(${item.x} ${item.y})`);
  }

  function enableDrag(root) {
    const itemOf = target => {
      const handle = target.closest(".demo-item");
      return handle && items.find(item => item.id === handle.parentNode.dataset.id);
    };
    const toBoard = event => {
      const svg = root.querySelector("svg");
      return new DOMPoint(event.clientX, event.clientY).matrixTransform(svg.getScreenCTM().inverse());
    };
    let drag = null;

    root.addEventListener("pointerdown", event => {
      const item = itemOf(event.target);
      if (!item || event.button) return;
      const p = toBoard(event);
      drag = { item, dx: item.x - p.x, dy: item.y - p.y };
      event.target.closest(".demo-item").setPointerCapture(event.pointerId);
      event.preventDefault();
    });
    root.addEventListener("pointermove", event => {
      if (!drag) return;
      const p = toBoard(event);
      move(root, drag.item, p.x + drag.dx, p.y + drag.dy);
    });
    for (const type of ["pointerup", "pointercancel"]) root.addEventListener(type, () => (drag = null));

    root.addEventListener("keydown", event => {
      const step = { ArrowLeft: [-10, 0], ArrowRight: [10, 0], ArrowUp: [0, -10], ArrowDown: [0, 10] }[event.key];
      const item = step && itemOf(event.target);
      if (!item) return;
      event.preventDefault();
      event.stopPropagation();
      move(root, item, item.x + step[0], item.y + step[1]);
    });
  }

  // The demo in the format of the real board, which stores unrotated positions.
  function plan() {
    const at = (x, y) => ({ x: Math.round(1000 - y), y: Math.round(x) });
    const list = [];
    const put = item => list.push({ id: "demo" + list.length, ...item });
    for (const { agent, x, y, ability, slot, cone, route } of items) {
      if (ability)
        put({
          t: "abil",
          team: "a",
          agent,
          slot: ability.slot,
          rot: ability.angle + 90,
          ...at(x + ability.dx, y + ability.dy),
        });
      if (route) {
        const from = at(x + route[0], y + route[1]);
        const to = at(x + route[2], y + route[3]);
        put({ t: "arrow", c: COLORS[0], x1: from.x, y1: from.y, x2: to.x, y2: to.y });
      }
      if (cone) put({ t: "vis", team: "a", rot: 0, ...at(x, y) });
      put(
        slot
          ? { t: "abil", team: "a", agent, slot, rot: 0, ...at(x, y) }
          : { t: "agent", team: "a", agent, ...at(x, y) },
      );
    }
    return {
      name: "Summit Defense",
      map: MAP,
      side: "def",
      rot: 270,
      phases: [{ name: "", t: "", note: "", items: list }],
    };
  }

  function renderMaps(root, onPick) {
    root.innerHTML = MAPS.map(
      m =>
        `<button data-map="${m.id}"><img src="${asset.mapL(m.id)}" alt="" loading="lazy"><span data-noi18n>${m.name}</span></button>`,
    ).join("");
    root.addEventListener("click", event => {
      const button = event.target.closest("[data-map]");
      if (button) onPick(button.dataset.map);
    });
  }

  return { render, enableDrag, plan, renderMaps };
})();
