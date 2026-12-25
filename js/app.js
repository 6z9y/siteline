(() => {
  "use strict";

  /* ---------- utils ---------- */
  const $ = s => document.querySelector(s);
  const esc = s =>
    String(s ?? "").replace(
      /[&<>"']/g,
      c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
    );
  const rid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-3);
  const clone = o => JSON.parse(JSON.stringify(o));
  const r1 = n => Math.round(n * 10) / 10;
  const ls = {
    get(k) {
      try {
        return JSON.parse(localStorage.getItem(k));
      } catch {
        return null;
      }
    },
    set(k, v) {
      try {
        localStorage.setItem(k, JSON.stringify(v));
      } catch {}
    },
  };
  function toast(m) {
    const t = $("#toast");
    t.textContent = m;
    t.hidden = false;
    clearTimeout(toast.h);
    toast.h = setTimeout(() => (t.hidden = true), 3000);
  }
  function parseShape(s) {
    if (!s) return null;
    const [a, b] = s.slice(1).split(",").map(Number);
    return { k: s[0], a, b };
  }

  function blankStrat(map = "756da597", side = "atk") {
    return {
      id: null,
      name: tr("New strategy"),
      map,
      side,
      rot: sideRot(map, side),
      buy: "Full buy",
      vs: "",
      comp: { a: [], e: [] },
      phases: [{ name: "Phase 1", t: "1:40", note: "", items: [] }],
    };
  }

  /* ---------- state ---------- */
  const S = {
    strat: blankStrat(),
    ph: 0,
    tool: "select",
    color: COLORS[0],
    team: "a",
    armed: null,
    sel: null,
    z: 1,
    px: 0,
    py: 0,
    undo: [],
    redo: [],
    picker: null,
    pickRole: "",
    slotKey: null,
  };
  let lib = [];
  let libMap = "",
    libBuy = "";
  const svg = $("#board"),
    world = $("#world");
  const L = { shapes: $("#layerShapes"), draw: $("#layerDraw"), icons: $("#layerIcons"), sel: $("#layerSel") };
  const ph = () => S.strat.phases[S.ph];
  const items = () => ph().items;
  const upm = () => 1000 / (MAPM[S.strat.map]?.m || 135);
  const comp = t => {
    S.strat.comp ??= { a: [], e: [] };
    return (S.strat.comp[t] ??= []);
  };

  /* ---------- dock ---------- */
  const TOOLS = [
    ["select", "V", "Select and move", '<path d="M4.5 3l11 6.3-4.6 1.4-2.2 4.5z" fill="currentColor"/>'],
    [
      "pen",
      "P",
      "Pen",
      '<path d="M3.5 16.5l1-3.8 8.6-8.6 2.8 2.8-8.6 8.6z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/>',
    ],
    [
      "arrow",
      "A",
      "Arrow",
      '<path d="M4 16L15.5 4.5M9 4.5h6.5V11" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>',
    ],
    [
      "text",
      "T",
      "Text",
      '<path d="M4.5 5h11M10 5v11" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>',
    ],
    [
      "vis",
      "G",
      "Vision cone",
      '<path d="M4 10L16 4.5v11z" fill="currentColor" opacity=".25"/><path d="M4 10L16 4.5M4 10l12 5.5" stroke="currentColor" stroke-width="1.4"/><circle cx="4" cy="10" r="1.8" fill="currentColor"/>',
    ],
    [
      "spike",
      "S",
      "Spike",
      '<path d="M10 3l6 3.5v7L10 17l-6-3.5v-7z" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M10 7v6" stroke="currentColor" stroke-width="1.6"/>',
    ],
    [
      "danger",
      "",
      "Danger",
      '<path d="M10 3.5l7 12.5H3z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="M10 8.5v3.5M10 14v.4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>',
    ],
    [
      "eraser",
      "E",
      "Eraser",
      '<path d="M8 16h8.5M4 12.5l6.5-7 4.5 4-6 6.5H6.5z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/>',
    ],
  ];
  function buildDock() {
    $("#dock").innerHTML =
      TOOLS.map(
        ([k, key, t, ic]) =>
          `<button class="tool" data-tool="${k}" aria-label="${t}"><svg viewBox="0 0 20 20">${ic}</svg><span class="tip">${t}${key ? `<kbd>${key}</kbd>` : ""}</span></button>`,
      ).join("") +
      `<hr><div style="position:relative"><button class="tool cdot" id="cBtn" aria-label="Drawing colour"><span id="cSw" style="background:${S.color}"></span><span class="tip">Colour</span></button><div class="glass cpop" id="cPop" hidden>${COLORS.map(c => `<button data-color="${c}" style="background:${c}" aria-label="Colour ${c}"></button>`).join("")}</div></div>`;
    $("#dock").onclick = e => {
      const t = e.target.closest("[data-tool]");
      if (t) {
        setTool(t.dataset.tool);
        return;
      }
      if (e.target.closest("#cBtn")) {
        $("#cPop").hidden = !$("#cPop").hidden;
        return;
      }
      const c = e.target.closest("[data-color]");
      if (c) {
        S.color = c.dataset.color;
        $("#cPop").hidden = true;
        $("#cSw").style.background = S.color;
        syncDock();
        const it = S.sel && find(S.sel);
        if (it && "c" in it)
          commit(() => {
            it.c = S.color;
          });
      }
    };
  }
  function syncDock() {
    document
      .querySelectorAll("[data-tool]")
      .forEach(b => b.setAttribute("aria-pressed", b.dataset.tool === S.tool && !S.armed ? "true" : "false"));
    document
      .querySelectorAll("[data-color]")
      .forEach(b => b.setAttribute("aria-pressed", b.dataset.color === S.color ? "true" : "false"));
    svg.classList.toggle("cur-pan", S.tool === "select" && !S.armed);
    svg.classList.toggle("cur-cross", S.tool !== "select" || !!S.armed);
    $("#app").classList.toggle("tool-eraser", S.tool === "eraser");
  }
  function setTool(t) {
    S.tool = t;
    S.armed = null;
    if (t !== "select") S.sel = null;
    syncDock();
    syncArmed();
    renderSel();
    buildRoster();
    if (t !== "select") showBoard();
  }

  /* ---------- roster ---------- */
  function onBoard() {
    const m = new Set();
    for (const it of items()) if (it.t === "agent") m.add(it.team + it.agent);
    return m;
  }
  function buildRoster() {
    const t = S.team,
      c = comp(t),
      ob = onBoard(),
      rows = [];
    for (let i = 0; i < 5; i++) {
      const id = c[i],
        a = id && AGM[id];
      if (!a) {
        rows.push(
          `<div class="slot"><button class="av empty" data-pick="${i}" aria-label="Add agent"><svg width="14" height="14" viewBox="0 0 14 14"><path d="M7 2v10M2 7h10" stroke="currentColor" stroke-width="1.4"/></svg></button><div class="shint">${i === c.length ? (t === "a" ? "Add an agent to your team" : "Add an enemy agent") : ""}</div></div>`,
        );
        continue;
      }
      const mine = S.armed && S.armed.agent === id && S.armed.team === t;
      rows.push(`<div class="slot">
      <button class="av" draggable="true" data-ag="${id}" aria-pressed="${!!(mine && S.armed.t === "agent")}" title="${a.name}: place on the map"><img src="${asset.ag(id)}" alt="${a.name}">${ob.has(t + id) ? '<i class="on"></i>' : ""}</button>
      <div class="sinfo"><div class="sname"><img src="${asset.role(ROLE[a.role].i)}" alt="">${a.name}<button class="x" data-rm="${i}" aria-label="Remove ${a.name} from roster" title="Remove from roster">×</button></div>
      <div class="abs">${SLOTS.map(([s, k]) => `<button class="ab" draggable="true" data-ag="${id}" data-slot="${s}" aria-pressed="${!!(mine && S.armed.slot === s)}" title="${k} · ${esc(a.ab[SI[s]])}"><img src="${asset.ab(id, s)}" alt="${esc(a.ab[SI[s]])}"><b>${k}</b></button>`).join("")}</div></div></div>`);
    }
    const all = comp("a"),
      cnt = { D: 0, I: 0, C: 0, S: 0 };
    all.forEach(id => AGM[id] && cnt[AGM[id].role]++);
    const warn = all.length >= 3 ? (!cnt.C ? "No controller" : !cnt.I ? "No initiator" : "") : "";
    $("#roster").innerHTML =
      `<div class="rh"><span class="t">Roster</span><div class="tseg" role="group" aria-label="Team"><button data-team="a" aria-pressed="${t === "a"}">Us</button><button data-team="e" aria-pressed="${t === "e"}">Enemy</button></div></div>
   <div class="slots">${rows.join("")}</div>
   ${compsHTML()}
   <div class="rfoot"><div class="roles">${Object.entries(ROLE)
     .map(
       ([k, r]) =>
         `<span class="${cnt[k] ? "" : "z"}" title="${r.n}"><img src="${asset.role(r.i)}" alt="${r.n}">${cnt[k]}</span>`,
     )
     .join("")}</div>${warn ? `<span class="warn">${warn}</span>` : ""}</div>
   ${S.picker != null ? pickerHTML() : ""}`;
  }
  let compNaming = false,
    compDel = null;
  const getComps = () => {
    const c = ls.get("siteline.comps");
    return Array.isArray(c) ? c.filter(x => x && Array.isArray(x.ids)) : [];
  };
  function compsHTML() {
    const list = getComps(),
      cur = comp(S.team);
    const head = compNaming
      ? `<form class="cname" id="compForm"><input id="compName" maxlength="40" aria-label="Comp name" value="${esc(
          (MAPM[S.strat.map]?.name || "") +
            " · " +
            cur
              .map(id => AGM[id]?.name)
              .filter(Boolean)
              .slice(0, 2)
              .join(", "),
        )}"><button type="submit">Save</button></form>`
      : `<div class="ch"><span>Comps</span><button data-csave ${cur.length ? "" : "disabled"} title="${cur.length ? "Save this roster" : "Add agents to the roster first"}">+ Save roster</button></div>`;
    const items = list.length
      ? list
          .map(
            c =>
              `<div class="ci" role="button" tabindex="0" data-capply="${esc(c.id)}" title="${esc(
                c.ids
                  .map(i => AGM[i]?.name)
                  .filter(Boolean)
                  .join(", "),
              )}"><span class="ims">${c.ids
                .filter(i => AGM[i])
                .map(i => `<img src="${asset.ag(i)}" alt="">`)
                .join(
                  "",
                )}</span><span class="n" data-noi18n>${esc(c.name)}</span><button class="d${compDel === c.id ? " confirm" : ""}" data-cdel="${esc(c.id)}" aria-label="Delete comp">${compDel === c.id ? "Delete?" : "×"}</button></div>`,
          )
          .join("")
      : `<div class="cempty">Pick your 5 agents and save them; next time they load in one click.</div>`;
    return `<div class="comps">${head}<div class="cl">${items}</div></div>`;
  }
  function applyComp(id) {
    const c = getComps().find(x => x.id === id);
    if (!c) return;
    S.picker = null;
    commit(() => {
      S.strat.comp[S.team] = c.ids.filter(i => AGM[i]).slice(0, 5);
    });
    toast(`${c.name} loaded ${S.team === "a" ? "to your team" : "as the enemy"}`);
  }
  function pickerHTML() {
    const used = new Set(comp(S.team));
    return `<div class="picker"><div class="pkh"><span class="t">${S.team === "a" ? "Pick an agent" : "Pick an enemy agent"}</span><button class="btn" data-pick-close style="height:28px">Cancel</button></div>
   <div class="rf"><button data-prole="" aria-pressed="${!S.pickRole}">All</button>${Object.entries(ROLE)
     .map(
       ([k, r]) =>
         `<button data-prole="${k}" aria-pressed="${S.pickRole === k}" title="${r.n}" aria-label="${r.n}"><img src="${asset.role(r.i)}" alt=""></button>`,
     )
     .join("")}</div>
   <div class="pgrid">${AG.filter(a => !S.pickRole || a.role === S.pickRole)
     .sort((a, b) => a.name.localeCompare(b.name))
     .map(
       a =>
         `<button data-choose="${a.id}" ${used.has(a.id) ? "disabled" : ""}><img src="${asset.ag(a.id)}" alt=""><span>${a.name}</span></button>`,
     )
     .join("")}</div></div>`;
  }
  function wireRoster() {
    const r = $("#roster");
    r.addEventListener("click", e => {
      if (e.target.closest("[data-csave]")) {
        compNaming = true;
        buildRoster();
        const i = $("#compName");
        i && (i.focus(), i.select());
        return;
      }
      const cd = e.target.closest("[data-cdel]");
      if (cd) {
        e.stopPropagation();
        const id = cd.dataset.cdel;
        if (compDel !== id) {
          compDel = id;
          buildRoster();
          setTimeout(() => {
            if (compDel === id) {
              compDel = null;
              buildRoster();
            }
          }, 3000);
          return;
        }
        compDel = null;
        ls.set(
          "siteline.comps",
          getComps().filter(x => x.id !== id),
        );
        buildRoster();
        toast("Comp deleted");
        return;
      }
      const ca = e.target.closest("[data-capply]");
      if (ca) {
        applyComp(ca.dataset.capply);
        return;
      }
      const tb = e.target.closest("[data-team]");
      if (tb) {
        S.team = tb.dataset.team;
        S.picker = null;
        S.armed = null;
        syncArmed();
        buildRoster();
        return;
      }
      const pk = e.target.closest("[data-pick]");
      if (pk) {
        S.picker = +pk.dataset.pick;
        buildRoster();
        return;
      }
      if (e.target.closest("[data-pick-close]")) {
        S.picker = null;
        buildRoster();
        return;
      }
      const pr = e.target.closest("[data-prole]");
      if (pr) {
        S.pickRole = pr.dataset.prole;
        buildRoster();
        return;
      }
      const ch = e.target.closest("[data-choose]");
      if (ch) {
        const id = ch.dataset.choose;
        S.picker = null;
        commit(() => {
          const c = comp(S.team);
          if (!c.includes(id) && c.length < 5) c.push(id);
        });
        return;
      }
      const rm = e.target.closest("[data-rm]");
      if (rm) {
        const i = +rm.dataset.rm,
          id = comp(S.team)[i],
          tm = S.team;
        const had = items().some(x => (x.t === "agent" || x.t === "abil") && x.agent === id && x.team === tm);
        commit(() => {
          comp(tm).splice(i, 1);
          ph().items = items().filter(x => !((x.t === "agent" || x.t === "abil") && x.agent === id && x.team === tm));
        });
        if (S.armed?.agent === id) {
          S.armed = null;
          syncArmed();
          syncDock();
        }
        if (had && AGM[id]) toast(AGM[id].name + " removed from the roster and the map");
        return;
      }
      const ab = e.target.closest("[data-slot]");
      if (ab) {
        const p = { t: "abil", agent: ab.dataset.ag, slot: ab.dataset.slot, team: S.team };
        if (
          S.armed &&
          S.armed.t === "abil" &&
          S.armed.agent === p.agent &&
          S.armed.slot === p.slot &&
          S.armed.team === p.team
        ) {
          S.armed = null;
          syncArmed();
          buildRoster();
          syncDock();
          return;
        }
        arm(p);
        return;
      }
      const av = e.target.closest(".av[data-ag]");
      if (av) arm({ t: "agent", agent: av.dataset.ag, team: S.team });
    });
    r.addEventListener("submit", e => {
      if (e.target.id !== "compForm") return;
      e.preventDefault();
      const n = $("#compName").value.trim() || "Kompozisyon",
        ids = [...comp(S.team)];
      if (!ids.length) return;
      const list = getComps();
      list.unshift({ id: rid(), name: n, ids, map: S.strat.map });
      ls.set("siteline.comps", list.slice(0, 40));
      compNaming = false;
      buildRoster();
      toast("Comp saved");
    });
    r.addEventListener("keydown", e => {
      if (e.target.id === "compName") {
        e.stopPropagation();
        if (e.key === "Escape") {
          compNaming = false;
          buildRoster();
        }
      } else if (
        (e.key === "Enter" || e.key === " ") &&
        e.target.closest("[data-capply]") &&
        !e.target.closest("[data-cdel]")
      ) {
        e.preventDefault();
        applyComp(e.target.closest("[data-capply]").dataset.capply);
      }
    });
    r.addEventListener("focusout", e => {
      if (e.target.id === "compName" && !e.relatedTarget?.closest?.("#compForm")) {
        setTimeout(() => {
          if (compNaming && !document.activeElement?.closest?.("#compForm")) {
            compNaming = false;
            buildRoster();
          }
        }, 150);
      }
    });
    r.addEventListener("dragstart", e => {
      const b = e.target.closest("[data-ag]");
      if (!b) return;
      const p = b.dataset.slot
        ? { t: "abil", agent: b.dataset.ag, slot: b.dataset.slot, team: S.team }
        : { t: "agent", agent: b.dataset.ag, team: S.team };
      e.dataTransfer.setData("text/plain", JSON.stringify(p));
      e.dataTransfer.effectAllowed = "copy";
    });
    svg.addEventListener("dragover", e => e.preventDefault());
    svg.addEventListener("drop", e => {
      e.preventDefault();
      let p;
      try {
        p = JSON.parse(e.dataTransfer.getData("text/plain"));
      } catch {
        return;
      }
      if (!p || !AGM[p.agent]) return;
      const w = toWorld(e);
      placeAt(p, Math.round(w.x), Math.round(w.y));
    });
  }
  function arm(p) {
    S.armed = p;
    S.tool = "select";
    S.sel = null;
    syncDock();
    syncArmed();
    buildRoster();
    renderSel();
    showBoard();
  }
  function showBoard() {
    if (innerWidth <= 900) {
      const r = $("#stagebox").getBoundingClientRect();
      if (r.top < -40 || r.top > innerHeight * 0.5)
        $("#stagebox").scrollIntoView({
          block: "start",
          behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
        });
    }
  }
  function syncArmed() {
    const el = $("#armed");
    if (!S.armed) {
      el.hidden = true;
      return;
    }
    const a = AGM[S.armed.agent];
    el.innerHTML =
      S.armed.t === "agent"
        ? `<img src="${asset.ag(a.id)}" alt=""><span>${esc(a.name)} · click the map</span><kbd>Esc</kbd>`
        : `<img src="${asset.ab(a.id, S.armed.slot)}" alt=""><span>${esc(a.ab[SI[S.armed.slot]])} · click to place</span><kbd>Esc</kbd>`;
    el.hidden = false;
  }

  /* ---------- render ---------- */
  const teamCol = t => (t === "e" ? "var(--enemy)" : "var(--ally)");
  function shapeSVG(sh, col, u) {
    if (!sh) return "";
    const { k, a, b } = sh;
    const f =
      k === "s"
        ? `fill="var(--smoke)" fill-opacity=".5" stroke="var(--smoke)" stroke-opacity=".9"`
        : `fill="${col}" fill-opacity=".14" stroke="${col}" stroke-opacity=".8"`;
    const th = Math.max(4, 1.3 * u);
    if (k === "c" || k === "s") return `<circle r="${r1(a * u)}" ${f} stroke-width="1.4"/>`;
    if (k === "w")
      return `<rect x="${r1((-a * u) / 2)}" y="${r1(-th / 2)}" width="${r1(a * u)}" height="${r1(th)}" rx="2" ${f} fill-opacity=".75"/>`;
    if (k === "r")
      return `<rect x="0" y="${r1((-b * u) / 2)}" width="${r1(a * u)}" height="${r1(Math.max(3, b * u))}" ${f} stroke-width="1.2"/>`;
    if (k === "n") {
      const g = (b * u) / 2;
      return `<rect y="${r1(-g - th / 2)}" width="${r1(a * u)}" height="${r1(th)}" ${f} fill-opacity=".75"/><rect y="${r1(g - th / 2)}" width="${r1(a * u)}" height="${r1(th)}" ${f} fill-opacity=".75"/>`;
    }
    if (k === "x") {
      const l = a * u;
      return `<rect x="${r1(-l / 2)}" y="${r1(-th / 2)}" width="${r1(l)}" height="${r1(th)}" ${f} fill-opacity=".75"/><rect y="${r1(-l / 2)}" x="${r1(-th / 2)}" height="${r1(l)}" width="${r1(th)}" ${f} fill-opacity=".75"/>`;
    }
    if (k === "k") {
      const R = a * u,
        h = (b * Math.PI) / 360;
      return `<path d="M0 0L${r1(Math.cos(-h) * R)} ${r1(Math.sin(-h) * R)}A${r1(R)} ${r1(R)} 0 0 1 ${r1(Math.cos(h) * R)} ${r1(Math.sin(h) * R)}Z" ${f} stroke-width="1.2"/>`;
    }
    return "";
  }
  const abShape = it => {
    const a = AGM[it.agent];
    return a ? parseShape(a.sh[SI[it.slot]]) : null;
  };
  function rotatable(it) {
    if (it.t === "vis") return true;
    if (it.t !== "abil") return false;
    const s = abShape(it);
    return !!s && "wrkxn".includes(s.k);
  }
  function iconGlyph(k) {
    if (k === "spike")
      return `<circle r="13" fill="#141006" stroke="var(--accent)" stroke-width="2"/><path d="M0 -7.5l6.5 3.7v7.6L0 7.5l-6.5-3.7v-7.6z" fill="none" stroke="var(--accent)" stroke-width="1.8"/><path d="M0 -3.5v7" stroke="var(--accent)" stroke-width="2"/>`;
    if (k === "danger")
      return `<path d="M0 -13L13 10H-13Z" fill="#1d0b0a" stroke="var(--enemy)" stroke-width="2" stroke-linejoin="round"/><path d="M0 -4v6M0 5.5v1.5" stroke="var(--enemy)" stroke-width="2.4" stroke-linecap="round"/>`;
    if (k === "eye")
      return `<circle r="13" fill="#0b0c0e" stroke="#8fb3ff" stroke-width="2"/><circle r="3" fill="#8fb3ff"/>`;
    if (k === "flag")
      return `<path d="M-4 13V-13H10l-3 5 3 5H-4" fill="#141006" stroke="var(--accent)" stroke-width="2" stroke-linejoin="round"/>`;
    return "";
  }
  const upr = () => `rotate(${-(S.strat.rot || 0)})`;
  function itemSVG(it, op) {
    const o = op != null ? ` opacity="${op}"` : "",
      tr = `translate(${r1(it.x)} ${r1(it.y)})`;
    if (it.t === "agent") {
      const col = teamCol(it.team);
      return {
        L: "icons",
        h: `<g class="it" data-id="${it.id}" transform="${tr}"${o}><g transform="${upr()}"><circle r="19" fill="#0f1923" stroke="${col}" stroke-width="2.6"/><image href="${asset.ag(it.agent)}" x="-16.5" y="-16.5" width="33" height="33" clip-path="url(#cpAg)"${it.team === "e" ? ' opacity=".8"' : ""}/></g></g>`,
      };
    }
    if (it.t === "abil") {
      const col = teamCol(it.team),
        sh = abShape(it);
      return {
        L: "icons",
        pre: sh
          ? {
              L: "shapes",
              h: `<g class="it" data-id="${it.id}" transform="${tr}"${o}><g transform="rotate(${it.rot || 0})">${shapeSVG(sh, col, upm())}</g></g>`,
            }
          : null,
        h: `<g class="it" data-id="${it.id}" transform="${tr}"${o}><g transform="${upr()}"><circle r="12" fill="#0f1923" stroke="${col}" stroke-width="1.8"/><image href="${asset.ab(it.agent, it.slot)}" x="-8" y="-8" width="16" height="16"/></g></g>`,
      };
    }
    if (it.t === "vis") {
      const R = 30 * upm(),
        h = Math.PI / 6,
        col = it.team === "e" ? "var(--enemy)" : "#ecebe8";
      return {
        L: "shapes",
        h: `<g class="it" data-id="${it.id}" transform="${tr}"${o}><g transform="rotate(${it.rot || 0})"><path d="M0 0L${r1(Math.cos(-h) * R)} ${r1(Math.sin(-h) * R)}A${r1(R)} ${r1(R)} 0 0 1 ${r1(Math.cos(h) * R)} ${r1(Math.sin(h) * R)}Z" fill="${col}" fill-opacity=".08" stroke="${col}" stroke-opacity=".4" stroke-dasharray="4 4"/><circle r="3.5" fill="${col}"/></g></g>`,
      };
    }
    if (it.t === "icon")
      return {
        L: "icons",
        h: `<g class="it" data-id="${it.id}" transform="${tr}"${o}><g transform="${upr()}">${iconGlyph(it.k)}</g></g>`,
      };
    if (it.t === "text")
      return {
        L: "icons",
        h: `<g class="it" data-id="${it.id}" transform="${tr}"${o}><g transform="${upr()}"><text class="tx" fill="${esc(it.c || "#ecebe8")}" text-anchor="middle" dominant-baseline="middle">${esc(it.s)}</text></g></g>`,
      };
    if (it.t === "pen") {
      const d = it.p.reduce((s, v, i) => s + (i % 2 ? " " : i ? " L" : "M") + v, "");
      return {
        L: "draw",
        h: `<g class="it" data-id="${it.id}"${o}><path d="${d}" fill="none" stroke="${esc(it.c)}" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="transparent" stroke-width="16"/></g>`,
      };
    }
    if (it.t === "arrow") return { L: "draw", h: `<g class="it" data-id="${it.id}"${o}>${arrowSVG(it)}</g>` };
    return { L: "icons", h: "" };
  }
  function arrowSVG(it) {
    const { x1, y1, x2, y2 } = it,
      c = esc(it.c || "#d8b46a"),
      a = Math.atan2(y2 - y1, x2 - x1),
      hl = 15,
      hw = 0.42;
    const p = `${r1(x2)},${r1(y2)} ${r1(x2 - Math.cos(a - hw) * hl * 1.1)},${r1(y2 - Math.sin(a - hw) * hl * 1.1)} ${r1(x2 - Math.cos(a + hw) * hl * 1.1)},${r1(y2 - Math.sin(a + hw) * hl * 1.1)}`;
    return `<line x1="${r1(x1)}" y1="${r1(y1)}" x2="${r1(x2 - Math.cos(a) * hl * 0.8)}" y2="${r1(y2 - Math.sin(a) * hl * 0.8)}" stroke="${c}" stroke-width="4" stroke-linecap="round"/><polygon points="${p}" fill="${c}" stroke="${c}" stroke-width="1.5" stroke-linejoin="round"/><line x1="${r1(x1)}" y1="${r1(y1)}" x2="${r1(x2)}" y2="${r1(y2)}" stroke="transparent" stroke-width="18"/>`;
  }
  function render(list) {
    list = list || items().map(it => ({ it }));
    const out = { shapes: [], draw: [], icons: [] },
      ord = { vis: 0, abil: 1, pen: 2, arrow: 2, icon: 3, agent: 4, text: 5 };
    for (const { it, op } of [...list].sort((a, b) => (ord[a.it.t] ?? 3) - (ord[b.it.t] ?? 3))) {
      const r = itemSVG(it, op);
      if (r.pre) out[r.pre.L].push(r.pre.h);
      out[r.L].push(r.h);
    }
    L.shapes.innerHTML = out.shapes.join("");
    L.draw.innerHTML = out.draw.join("");
    L.icons.innerHTML = out.icons.join("");
    renderSel();
  }
  function bbox(it) {
    if (it.t === "pen") {
      let a = 1e9,
        b = 1e9,
        c = -1e9,
        d = -1e9;
      for (let i = 0; i < it.p.length; i += 2) {
        a = Math.min(a, it.p[i]);
        c = Math.max(c, it.p[i]);
        b = Math.min(b, it.p[i + 1]);
        d = Math.max(d, it.p[i + 1]);
      }
      return [a - 8, b - 8, c + 8, d + 8];
    }
    if (it.t === "arrow")
      return [
        Math.min(it.x1, it.x2) - 10,
        Math.min(it.y1, it.y2) - 10,
        Math.max(it.x1, it.x2) + 10,
        Math.max(it.y1, it.y2) + 10,
      ];
    const r = it.t === "agent" ? 24 : it.t === "text" ? Math.max(30, it.s.length * 5.2) : 18;
    return [it.x - r, it.y - (it.t === "text" ? 15 : r), it.x + r, it.y + (it.t === "text" ? 15 : r)];
  }
  function renderSel() {
    const it = S.sel && find(S.sel);
    if (!it) {
      L.sel.innerHTML = "";
      return;
    }
    const [a, b, c, d] = bbox(it);
    let h = `<rect class="selbox" x="${a}" y="${b}" width="${c - a}" height="${d - b}" rx="6"/>`;
    if (rotatable(it)) {
      const D = it.t === "vis" ? 58 : 44,
        an = ((it.rot || 0) * Math.PI) / 180,
        hx = r1(it.x + Math.cos(an) * D),
        hy = r1(it.y + Math.sin(an) * D);
      h += `<line x1="${it.x}" y1="${it.y}" x2="${hx}" y2="${hy}" stroke="var(--accent)" stroke-width="1.2" stroke-dasharray="3 3" pointer-events="none"/><circle class="handle" data-handle="rot" cx="${hx}" cy="${hy}" r="6.5"/>`;
    }
    if (it.t === "arrow")
      h += `<circle class="handle" data-handle="a1" cx="${it.x1}" cy="${it.y1}" r="6"/><circle class="handle" data-handle="a2" cx="${it.x2}" cy="${it.y2}" r="6"/>`;
    L.sel.innerHTML = h;
  }
  function setView() {
    renderMapLabels && $("#layerMap") && renderMapLabels();
    world.setAttribute(
      "transform",
      `translate(${r1(S.px)} ${r1(S.py)}) scale(${S.z}) rotate(${S.strat.rot || 0} 500 500)`,
    );
    $("#zLbl").textContent = Math.round(S.z * 100) + "%";
  }
  function syncMap() {
    const m = MAPM[S.strat.map] || MAPS[0];
    $("#mapImg").setAttribute("href", asset.map(m.id));
    $("#mapName").textContent = m.name;
    renderMapLabels();
  }
  function renderMapLabels() {
    const p = SP[S.strat.map];
    if (!p) {
      $("#layerMap").innerHTML = "";
      return;
    }
    const t = (x, y, cls, txt) =>
      `<g transform="translate(${x} ${y}) ${upr()}"><text class="${cls}" text-anchor="middle" dominant-baseline="middle">${txt}</text></g>`;
    $("#layerMap").innerHTML =
      Object.entries(p.s)
        .map(([k, [x, y]]) => t(x, y, "site", k))
        .join("") +
      t(p.t[0], p.t[1], "spawn", "T SPAWN") +
      t(p.ct[0], p.ct[1], "spawn", "CT SPAWN");
  }

  /* ---------- coords ---------- */
  function toWorld(e) {
    const p = svg.createSVGPoint();
    p.x = e.clientX;
    p.y = e.clientY;
    const m = world.getScreenCTM();
    return m ? p.matrixTransform(m.inverse()) : { x: 0, y: 0 };
  }
  function toSvg(e) {
    const p = svg.createSVGPoint();
    p.x = e.clientX;
    p.y = e.clientY;
    return p.matrixTransform(svg.getScreenCTM().inverse());
  }
  function zoomAt(f, sx, sy) {
    const nz = Math.min(5, Math.max(0.5, S.z * f)),
      k = nz / S.z;
    S.px = sx - (sx - S.px) * k;
    S.py = sy - (sy - S.py) * k;
    S.z = nz;
    setView();
  }

  /* ---------- model ---------- */
  const find = id => items().find(i => i.id === id);
  const snapshot = () => JSON.stringify({ s: S.strat, ph: S.ph });
  function pushUndo(b) {
    S.undo.push(b);
    if (S.undo.length > 100) S.undo.shift();
    S.redo = [];
  }
  function commit(fn) {
    pushUndo(snapshot());
    fn();
    changed();
  }
  function changed() {
    S.ph = Math.min(S.ph, S.strat.phases.length - 1);
    if (S.sel && !find(S.sel)) S.sel = null;
    render();
    syncHistory();
    buildRoster();
    markDirty();
  }
  function restore(o) {
    const id = S.strat.id,
      keep = S.sel;
    S.strat = o.s;
    S.strat.id = id;
    S.ph = o.ph;
    S.sel = keep;
    setView();
    syncMap();
    syncHead();
    changed();
  }
  function undo() {
    if (!S.undo.length) return;
    S.redo.push(snapshot());
    restore(JSON.parse(S.undo.pop()));
  }
  function redo() {
    if (!S.redo.length) return;
    S.undo.push(snapshot());
    restore(JSON.parse(S.redo.pop()));
  }
  function placeAt(p, x, y) {
    const team = p.team || S.team;
    if (p.t === "agent") {
      const ex = items().find(i => i.t === "agent" && i.agent === p.agent && i.team === team);
      commit(() => {
        const c = comp(team);
        if (!c.includes(p.agent) && c.length < 5) c.push(p.agent);
        if (ex) {
          ex.x = x;
          ex.y = y;
          S.sel = ex.id;
        } else {
          const it = { id: rid(), t: "agent", agent: p.agent, team, x, y };
          items().push(it);
          S.sel = it.id;
        }
      });
      if (S.armed?.t === "agent") {
        S.armed = null;
        syncArmed();
        syncDock();
        buildRoster();
      }
      return;
    }
    const it = {
      id: rid(),
      t: "abil",
      agent: p.agent,
      slot: p.slot,
      team,
      x,
      y,
      rot: (S.lastRot || {})[p.agent + p.slot] || 0,
    };
    commit(() => {
      items().push(it);
      S.sel = it.id;
    });
  }
  function delSel() {
    if (!S.sel) return;
    const id = S.sel;
    commit(() => {
      ph().items = items().filter(i => i.id !== id);
      S.sel = null;
    });
  }
  function dupSel() {
    const it = S.sel && find(S.sel);
    if (!it) return;
    const n = clone(it);
    n.id = rid();
    moveItem(n, 20, 20);
    commit(() => {
      items().push(n);
      S.sel = n.id;
    });
  }
  function moveItem(it, dx, dy) {
    if (it.t === "pen") it.p = it.p.map((v, i) => Math.round(v + (i % 2 ? dy : dx)));
    else if (it.t === "arrow") {
      it.x1 += dx;
      it.y1 += dy;
      it.x2 += dx;
      it.y2 += dy;
    } else {
      it.x = Math.round(it.x + dx);
      it.y = Math.round(it.y + dy);
    }
  }

  /* ---------- pointer ---------- */
  let drag = null,
    spaceDown = false,
    lastTap = { id: null, t: 0 };
  svg.addEventListener("pointerdown", e => {
    {
      const ae = document.activeElement;
      if (ae && ae !== document.body && ae.tagName === "BUTTON") ae.blur();
    }
    if (e.button === 2) return;
    closeText();
    $("#cPop").hidden = true;
    $("#menu").hidden = true;
    const w = toWorld(e),
      sv = toSvg(e),
      handle = e.target.closest("[data-handle]"),
      g = e.target.closest(".it"),
      it = g && find(g.dataset.id);
    svg.setPointerCapture(e.pointerId);
    const pan = () => {
      drag = { m: "pan", sx: sv.x, sy: sv.y, px: S.px, py: S.py };
      svg.classList.add("dragging");
    };
    if (e.button === 1 || spaceDown) {
      pan();
      return;
    }
    if (S.armed) {
      placeAt(S.armed, Math.round(w.x), Math.round(w.y));
      return;
    }
    if (handle && S.sel) {
      drag = { m: "handle", h: handle.dataset.handle, before: snapshot() };
      return;
    }
    const X = Math.round(w.x),
      Y = Math.round(w.y);
    switch (S.tool) {
      case "select":
        if (it && it.t === "text" && lastTap.id === it.id && performance.now() - lastTap.t < 400) {
          lastTap = { id: null, t: 0 };
          e.preventDefault();
          openText(it.x, it.y, e, it);
          return;
        }
        lastTap = { id: it ? it.id : null, t: performance.now() };
        if (it) {
          S.sel = it.id;
          renderSel();
          drag = { m: "move", id: it.id, x0: w.x, y0: w.y, dx: 0, dy: 0, before: snapshot() };
        } else {
          S.sel = null;
          renderSel();
          pan();
        }
        break;
      case "pen": {
        const n = { id: rid(), t: "pen", c: S.color, p: [X, Y] };
        items().push(n);
        drag = { m: "pen", it: n, before: snapshot() };
        break;
      }
      case "arrow": {
        const n = { id: rid(), t: "arrow", c: S.color, x1: X, y1: Y, x2: X, y2: Y };
        items().push(n);
        drag = { m: "arrow", it: n, before: snapshot() };
        break;
      }
      case "text":
        e.preventDefault();
        openText(X, Y, e);
        break;
      case "vis": {
        const n = { id: rid(), t: "vis", team: S.team, x: X, y: Y, rot: 0 };
        commit(() => {
          items().push(n);
          S.sel = n.id;
        });
        drag = { m: "handle", h: "rot", before: null };
        S.tool = "select";
        syncDock();
        break;
      }
      case "spike":
      case "danger": {
        const k = S.tool,
          old = k === "spike" && items().find(i => i.t === "icon" && i.k === "spike");
        commit(() => {
          if (old) {
            old.x = X;
            old.y = Y;
            S.sel = old.id;
          } else {
            const n = { id: rid(), t: "icon", k, x: X, y: Y };
            items().push(n);
            S.sel = n.id;
          }
        });
        const keep = S.sel;
        setTool("select");
        S.sel = keep;
        renderSel();
        break;
      }
      case "eraser":
        drag = { m: "erase", before: snapshot(), hit: new Set() };
        if (it) eraseHit(it.id);
        break;
    }
  });
  function eraseHit(id) {
    if (drag.hit.has(id)) return;
    drag.hit.add(id);
    document.querySelectorAll(`.it[data-id="${CSS.escape(id)}"]`).forEach(n => n.remove());
  }
  svg.addEventListener("pointermove", e => {
    const w = toWorld(e);
    if (!drag) return;
    if (drag.m === "pan") {
      const sv = toSvg(e);
      S.px = drag.px + (sv.x - drag.sx);
      S.py = drag.py + (sv.y - drag.sy);
      setView();
      return;
    }
    if (drag.m === "move") {
      const it = find(drag.id);
      if (!it) return;
      drag.dx = w.x - drag.x0;
      drag.dy = w.y - drag.y0;
      document
        .querySelectorAll(`.it[data-id="${CSS.escape(drag.id)}"]`)
        .forEach(n =>
          n.setAttribute(
            "transform",
            it.t === "pen" || it.t === "arrow"
              ? `translate(${r1(drag.dx)} ${r1(drag.dy)})`
              : `translate(${r1(it.x + drag.dx)} ${r1(it.y + drag.dy)})`,
          ),
        );
      L.sel.setAttribute("transform", `translate(${r1(drag.dx)} ${r1(drag.dy)})`);
      return;
    }
    if (drag.m === "pen") {
      const p = drag.it.p;
      if (Math.hypot(w.x - p[p.length - 2], w.y - p[p.length - 1]) < 3) return;
      p.push(Math.round(w.x), Math.round(w.y));
      render();
      return;
    }
    if (drag.m === "arrow") {
      drag.it.x2 = Math.round(w.x);
      drag.it.y2 = Math.round(w.y);
      render();
      return;
    }
    if (drag.m === "handle") {
      const it = find(S.sel);
      if (!it) return;
      if (drag.h === "rot") {
        let a = (Math.atan2(w.y - it.y, w.x - it.x) * 180) / Math.PI;
        if (e.shiftKey) a = Math.round(a / 15) * 15;
        it.rot = Math.round(a);
        if (it.t === "abil") (S.lastRot ??= {})[it.agent + it.slot] = it.rot;
      } else if (drag.h === "a1") {
        it.x1 = Math.round(w.x);
        it.y1 = Math.round(w.y);
      } else {
        it.x2 = Math.round(w.x);
        it.y2 = Math.round(w.y);
      }
      render();
      return;
    }
    if (drag.m === "erase") {
      const el = document.elementFromPoint(e.clientX, e.clientY),
        g = el && el.closest && el.closest(".it");
      if (g) eraseHit(g.dataset.id);
    }
  });
  function endDrag() {
    if (!drag) return;
    const d = drag;
    drag = null;
    svg.classList.remove("dragging");
    L.sel.removeAttribute("transform");
    if (d.m === "move") {
      if (Math.abs(d.dx) + Math.abs(d.dy) < 1.5) {
        if (d.dx || d.dy) render();
        else renderSel();
        return;
      }
      pushUndo(d.before);
      moveItem(find(d.id), d.dx, d.dy);
      changed();
      return;
    }
    if (d.m === "pen") {
      if (d.it.p.length < 6) {
        ph().items = items().filter(i => i !== d.it);
        render();
        return;
      }
      pushUndo(d.before);
      changed();
      return;
    }
    if (d.m === "arrow") {
      if (Math.hypot(d.it.x2 - d.it.x1, d.it.y2 - d.it.y1) < 12) {
        ph().items = items().filter(i => i !== d.it);
        render();
        return;
      }
      pushUndo(d.before);
      S.sel = d.it.id;
      changed();
      return;
    }
    if (d.m === "handle") {
      if (d.before) pushUndo(d.before);
      changed();
      return;
    }
    if (d.m === "erase") {
      if (!d.hit.size) return;
      pushUndo(d.before);
      ph().items = items().filter(i => !d.hit.has(i.id));
      changed();
    }
  }
  svg.addEventListener("pointerup", endDrag);
  svg.addEventListener("pointercancel", endDrag);
  svg.addEventListener("dblclick", e => {
    const hit = document.elementFromPoint(e.clientX, e.clientY),
      g = (hit && hit.closest && hit.closest(".it")) || e.target.closest(".it"),
      it = g && find(g.dataset.id);
    if (it?.t === "text") openText(it.x, it.y, e, it);
  });
  svg.addEventListener(
    "wheel",
    e => {
      e.preventDefault();
      const sv = toSvg(e);
      zoomAt(e.deltaY < 0 ? 1.1 : 1 / 1.1, sv.x, sv.y);
    },
    { passive: false },
  );
  svg.addEventListener("contextmenu", e => {
    if (S.armed) {
      e.preventDefault();
      S.armed = null;
      syncArmed();
      buildRoster();
      syncDock();
    }
  });

  let txt = null;
  function openText(x, y, e, edit) {
    closeText();
    const box = $("#stagebox"),
      r = box.getBoundingClientRect(),
      inp = document.createElement("input");
    inp.className = "txin";
    inp.id = "txin";
    inp.maxLength = 60;
    inp.placeholder = "Type and press Enter";
    if (edit) inp.value = edit.s;
    inp.style.left = Math.min(r.width - 190, Math.max(6, e.clientX - r.left - 85)) + "px";
    inp.style.top = Math.max(6, e.clientY - r.top - 18) + "px";
    box.appendChild(inp);
    const t0 = performance.now();
    setTimeout(() => inp.focus(), 0);
    txt = { inp, x, y, edit };
    inp.addEventListener("keydown", ev => {
      ev.stopPropagation();
      if (ev.key === "Enter") closeText(true);
      if (ev.key === "Escape") closeText();
    });
    inp.addEventListener("blur", () => {
      if (performance.now() - t0 < 450 && txt && txt.inp === inp) {
        setTimeout(() => {
          if (txt && txt.inp === inp) inp.focus();
        }, 0);
        return;
      }
      closeText(true);
    });
  }
  function closeText(ok) {
    if (!txt) return;
    const t = txt;
    txt = null;
    const v = t.inp.value.trim();
    t.inp.remove();
    if (!ok) return;
    if (t.edit) {
      if (!v)
        commit(() => {
          ph().items = items().filter(i => i !== t.edit);
        });
      else if (v !== t.edit.s)
        commit(() => {
          t.edit.s = v;
        });
      return;
    }
    if (v)
      commit(() => {
        const n = { id: rid(), t: "text", s: v, c: S.color, x: t.x, y: t.y };
        items().push(n);
        S.sel = n.id;
      });
  }

  /* ---------- history bar ---------- */
  function syncHistory() {
    $("#undoBtn").disabled = !S.undo.length;
    $("#redoBtn").disabled = !S.redo.length;
  }
  $("#undoBtn").onclick = undo;
  $("#redoBtn").onclick = redo;
  let fBefore = null;
  {
    const el = $("#stratName");
    el.addEventListener("focus", () => {
      fBefore = snapshot();
    });
    el.addEventListener("input", () => {
      S.strat.name = el.value;
      markDirty();
    });
    el.addEventListener("blur", () => {
      if (fBefore && fBefore !== snapshot()) pushUndo(fBefore);
      fBefore = null;
      syncHistory();
    });
  }

  /* ---------- header ---------- */
  function syncHead() {
    if (document.activeElement !== $("#stratName")) $("#stratName").value = S.strat.name || "";
    $("#sideAtk").setAttribute("aria-pressed", S.strat.side === "atk");
    $("#sideDef").setAttribute("aria-pressed", S.strat.side === "def");
  }
  function setSide(side, map) {
    commit(() => {
      if (map) S.strat.map = map;
      S.strat.side = side;
      S.strat.rot = sideRot(S.strat.map, side);
      S.z = 1;
      S.px = 0;
      S.py = 0;
      setView();
      syncMap();
      syncHead();
    });
  }
  $("#sideAtk").onclick = () => setSide("atk");
  $("#sideDef").onclick = () => setSide("def");
  $("#rotL").onclick = () =>
    commit(() => {
      S.strat.rot = ((S.strat.rot || 0) + 270) % 360;
      setView();
      renderMapLabels();
    });
  $("#zIn").onclick = () => zoomAt(1.2, 500, 500);
  $("#zOut").onclick = () => zoomAt(1 / 1.2, 500, 500);
  $("#zFit").onclick = () => {
    S.z = 1;
    S.px = 0;
    S.py = 0;
    setView();
  };
  $("#moreBtn").onclick = e => {
    e.stopPropagation();
    $("#menu").hidden = !$("#menu").hidden;
  };
  document.addEventListener("click", e => {
    if (!e.target.closest("#menu") && !e.target.closest("#moreBtn")) $("#menu").hidden = true;
    if (!e.target.closest("#cPop") && !e.target.closest("#cBtn")) $("#cPop").hidden = true;
  });
  $("#keysBtn").onclick = () => {
    $("#menu").hidden = true;
    openModal("#keysModal");
  };
  $("#newBtn2").onclick = () => {
    $("#menu").hidden = true;
    newStrat();
  };
  function buildMapGrid() {
    const card = m =>
      `<button class="mc${m.pool ? "" : " off"}" data-map="${m.id}" aria-pressed="${m.id === S.strat.map}"><img src="${asset.mapL(m.id)}" alt="" loading="lazy"><span>${m.name}</span></button>`;
    $("#mapGrid").innerHTML = `<div class="mgh">Ranked pool · Patch 13.09</div><div class="maps">${MAPS.filter(
      m => m.pool,
    )
      .map(card)
      .join("")}</div><div class="mgh">Out of rotation</div><div class="maps">${MAPS.filter(m => !m.pool)
      .map(card)
      .join("")}</div>`;
  }
  $("#mapBtn").onclick = () => {
    buildMapGrid();
    openModal("#mapModal");
  };
  $("#mapGrid").addEventListener("click", e => {
    const b = e.target.closest("[data-map]");
    if (!b) return;
    closeModal("#mapModal");
    openSidePicker(b.dataset.map);
  });
  let pendingMap = null;
  function sidePreview(map, side) {
    const p = SP[map],
      r = sideRot(map, side),
      sp = p ? (side === "def" ? p.ct : p.t) : [500, 950];
    return `<svg viewBox="-90 -90 1180 1180" aria-hidden="true"><g transform="rotate(${r} 500 500)"><image href="${asset.map(map)}" width="1000" height="1000" opacity=".55"/><circle cx="${sp[0]}" cy="${sp[1]}" r="34" fill="${side === "def" ? "#5cc8bd" : "#e8776f"}"/><circle cx="${sp[0]}" cy="${sp[1]}" r="70" fill="none" stroke="${side === "def" ? "#5cc8bd" : "#e8776f"}" stroke-width="8" opacity=".4"/></g></svg>`;
  }
  function openSidePicker(map) {
    pendingMap = map;
    const m = MAPM[map];
    $("#sideSub").textContent = m.name + (m.pool ? " · in the ranked pool" : " · out of rotation");
    $("#sideOpts").innerHTML = [
      ["atk", "T", "Attack", "Attacking side. You take the site and plant the spike."],
      ["def", "CT", "Defense", "Defending side. You hold the sites and defuse the spike."],
    ]
      .map(
        ([k, c, n, d]) =>
          `<button class="sopt ${k}" data-side="${k}">${sidePreview(map, k)}<div class="sl"><b><span>${c}</span>${n}</b><small>${d}</small></div><kbd>${c === "T" ? "T" : "C"}</kbd></button>`,
      )
      .join("");
    openModal("#sideModal");
  }
  function pickSide(side) {
    if (!pendingMap) return;
    const m = pendingMap;
    pendingMap = null;
    closeModal("#sideModal");
    setSide(side, m);
  }
  $("#sideOpts").addEventListener("click", e => {
    const b = e.target.closest("[data-side]");
    if (b) pickSide(b.dataset.side);
  });
  function openModal(id) {
    $(id).hidden = false;
    const f = $(id).querySelector("input,button");
    f && f.focus();
  }
  function closeModal(id) {
    $(id).hidden = true;
  }
  document.querySelectorAll(".modal").forEach(m =>
    m.addEventListener("click", e => {
      if (e.target === m || e.target.closest("[data-close]")) m.hidden = true;
    }),
  );

  /* ---------- keyboard ---------- */
  document.addEventListener("keydown", e => {
    if (!$("#landing").hidden) return;
    const tag = (e.target.tagName || "").toLowerCase();
    if (tag === "input" || tag === "textarea" || tag === "select") return;
    const mod = e.ctrlKey || e.metaKey,
      k = e.key.toLowerCase();
    if (mod && k === "z") {
      e.preventDefault();
      e.shiftKey ? redo() : undo();
      return;
    }
    if (mod && k === "y") {
      e.preventDefault();
      redo();
      return;
    }
    if (mod && k === "d") {
      e.preventDefault();
      dupSel();
      return;
    }
    if (mod) return;
    if (!$("#sideModal").hidden) {
      if (k === "t" || k === "1") pickSide("atk");
      else if (k === "c" || k === "2") pickSide("def");
      else if (e.key === "Escape") {
        pendingMap = null;
        closeModal("#sideModal");
      }
      return;
    }
    const modalOpen = [...document.querySelectorAll(".modal")].some(m => !m.hidden);
    if (e.key === "Escape") {
      if (modalOpen) {
        document.querySelectorAll(".modal").forEach(m => (m.hidden = true));
        return;
      }
      S.armed = null;
      S.sel = null;
      S.picker = null;
      syncArmed();
      setTool("select");
      return;
    }
    if (modalOpen) return;
    if (
      e.target.closest &&
      e.target.closest("button,a,[role=button],[tabindex]") &&
      (e.code === "Space" || e.key === "Enter")
    )
      return;
    if (e.code === "Space") {
      e.preventDefault();
      spaceDown = true;
      return;
    }
    if (e.key === "Delete" || e.key === "Backspace") {
      e.preventDefault();
      delSel();
      return;
    }
    if (e.key === "?") {
      openModal("#keysModal");
      return;
    }
    if (/^[1-5]$/.test(e.key)) {
      const id = comp(S.team)[+e.key - 1];
      if (id) {
        S.slotKey = id;
        arm({ t: "agent", agent: id, team: S.team });
      }
      return;
    }
    if (S.slotKey && S.armed?.agent === S.slotKey && "qecx".includes(k)) {
      arm({
        t: "abil",
        agent: S.slotKey,
        slot: { q: "Ability1", e: "Ability2", c: "Grenade", x: "Ultimate" }[k],
        team: S.team,
      });
      return;
    }
    if (k === "r") {
      const it = S.sel && find(S.sel);
      if (it && rotatable(it))
        commit(() => {
          it.rot = ((it.rot || 0) + (e.shiftKey ? -15 : 15)) % 360;
        });
      else $("#rotL").click();
      return;
    }
    const map = { v: "select", p: "pen", a: "arrow", t: "text", g: "vis", s: "spike", e: "eraser" };
    if (map[k]) {
      S.slotKey = null;
      setTool(map[k]);
    }
  });
  document.addEventListener("keyup", e => {
    if (e.code === "Space") spaceDown = false;
  });

  /* ---------- persistence ---------- */
  function setStatus(t, ok) {
    $("#status").className = "status edit" + (ok ? " ok" : "");
    $("#status").innerHTML = `<i></i><span>${esc(t)}</span>`;
  }
  let draftT = null;
  function markDirty() {
    if (S.strat.id) {
      saveSoon();
      return;
    }
    setStatus("Draft");
    clearTimeout(draftT);
    draftT = setTimeout(() => ls.set("siteline.draft", { s: S.strat, ph: S.ph }), 400);
  }
  let saveT = null;
  function saveSoon() {
    clearTimeout(saveT);
    setStatus("Saving");
    saveT = setTimeout(saveNow, 900);
  }
  function payload() {
    const s = S.strat;
    return {
      name: s.name || "Untitled",
      map: s.map,
      side: s.side,
      rot: s.rot || 0,
      buy: s.buy || "",
      vs: s.vs || "",
      comp: s.comp || { a: [], e: [] },
      phases: s.phases,
      updatedAt: Date.now(),
    };
  }
  async function saveNow() {
    if (!S.strat.id) return;
    $("#saveBtn").textContent = "Saved";
    const body = payload();
    if (JSON.stringify(body).length > 4000000) {
      setStatus("Too large");
      toast("Strat is too large: remove some pen drawings.");
      return;
    }
    const L = ls.get("siteline.lib") || {};
    L[S.strat.id] = { id: S.strat.id, ...body };
    ls.set("siteline.lib", L);
    lib = Object.values(L);
    setStatus("In this browser", true);
  }
  $("#saveBtn").onclick = async () => {
    if (S.strat.id) {
      await saveNow();
      toast("Saved");
      return;
    }
    S.strat.id = rid();
    await saveNow();
    ls.set("siteline.draft", null);
    syncSaveBtn();
    setHash();
    toast("Saved · find it in your Playbook");
  };
  function syncSaveBtn() {
    $("#saveBtn").textContent = S.strat.id ? "Saved" : "Save";
    $("#saveBtn").classList.toggle("pri", !S.strat.id);
  }
  function setHash() {
    const h = S.strat.id ? "#s-" + S.strat.id : "";
    if (location.hash !== h) {
      try {
        history.replaceState(null, "", h || location.pathname + location.search);
      } catch {}
    }
  }
  // share: the whole strat is packed into the link (#d=...)
  const b64u = {
    enc: u8 => {
      let b = "";
      for (let i = 0; i < u8.length; i += 0x8000) b += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
      return btoa(b).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    },
    dec: t => {
      t = t.replace(/-/g, "+").replace(/_/g, "/");
      const b = atob(t + "===".slice((t.length + 3) % 4));
      return Uint8Array.from(b, c => c.charCodeAt(0));
    },
  };
  async function packStrat() {
    const st = S.strat;
    const o = {
      v: 3,
      n: st.name,
      m: st.map,
      s: st.side,
      r: st.rot || 0,
      c: st.comp,
      i: ph().items.map(({ id, ...x }) => x),
    };
    const txt = new TextEncoder().encode(JSON.stringify(o));
    if (window.CompressionStream) {
      const z = new Uint8Array(
        await new Response(new Blob([txt]).stream().pipeThrough(new CompressionStream("deflate-raw"))).arrayBuffer(),
      );
      return "z" + b64u.enc(z);
    }
    return "j" + b64u.enc(txt);
  }
  async function unpackStrat(code) {
    const raw = b64u.dec(code.slice(1));
    let bytes = raw;
    if (code[0] === "z")
      bytes = new Uint8Array(
        await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer(),
      );
    const o = JSON.parse(new TextDecoder().decode(bytes));
    if (!o || o.v !== 3) throw 0;
    return {
      name: o.n,
      map: o.m,
      side: o.s,
      rot: o.r,
      comp: o.c,
      phases: [{ name: "", t: "", note: "", items: (o.i || []).map(x => ({ id: rid(), ...x })) }],
    };
  }
  $("#linkBtn").onclick = async () => {
    let u;
    try {
      u = location.href.split("#")[0] + "#d=" + (await packStrat());
    } catch {
      toast("Couldn't create the link.");
      return;
    }
    try {
      await navigator.clipboard.writeText(u);
      toast(u.length > 1900 ? "Copied, send it to your team · it's long and may get cut off in Discord" : "Copied, send it to your team");
    } catch {
      toast("Couldn't copy. Link: " + u.slice(0, 80) + "…");
    }
  };
  async function openShared(code) {
    try {
      const o = await unpackStrat(code);
      loadStrat(o, null);
      try {
        history.replaceState(null, "", location.pathname + location.search);
      } catch {}
      markDirty();
      setStatus("Shared strat");
      toast("Shared strat opened");
    } catch {
      toast("This link is broken or incomplete.");
    }
  }
  function validItem(i) {
    if (!i || typeof i !== "object" || typeof i.id !== "string") return false;
    if (i.t === "agent" || i.t === "abil")
      return !!AGM[i.agent] && isFinite(i.x) && isFinite(i.y) && (i.t === "agent" || i.slot in SI);
    if (i.t === "pen") return Array.isArray(i.p) && i.p.every(Number.isFinite);
    if (i.t === "arrow") return [i.x1, i.y1, i.x2, i.y2].every(Number.isFinite);
    if (i.t === "text") return typeof i.s === "string" && isFinite(i.x);
    if (i.t === "icon") return i.k in ICONS && isFinite(i.x);
    return i.t === "vis" && isFinite(i.x);
  }
  function norm(o, id) {
    const phs =
      Array.isArray(o.phases) && o.phases.length
        ? o.phases.map(p => ({
            name: String(p.name || ""),
            t: String(p.t || ""),
            note: String(p.note || ""),
            items: Array.isArray(p.items) ? p.items.filter(validItem) : [],
          }))
        : [{ name: "Phase 1", t: "1:40", note: "", items: [] }];
    const cp = o.comp && typeof o.comp === "object" ? o.comp : {},
      cl = a => (Array.isArray(a) ? [...new Set(a.filter(x => AGM[x]))].slice(0, 5) : []);
    const c = { a: cl(cp.a), e: cl(cp.e) };
    for (const p of phs)
      for (const it of p.items)
        if (it.t === "agent") {
          const l = c[it.team === "e" ? "e" : "a"];
          if (!l.includes(it.agent) && l.length < 5) l.push(it.agent);
        }
    return {
      id,
      name: String(o.name || "Untitled"),
      map: MAPM[o.map] ? o.map : MAPS[0].id,
      side: o.side === "def" ? "def" : "atk",
      rot: +o.rot || 0,
      buy: BUYS.includes(o.buy) ? o.buy : "",
      vs: String(o.vs || ""),
      comp: c,
      phases: phs,
    };
  }
  function loadStrat(o, id) {
    S.strat = norm(o, id);
    S.ph = 0;
    S.sel = null;
    S.undo = [];
    S.redo = [];
    S.z = 1;
    S.px = 0;
    S.py = 0;
    S.armed = null;
    S.picker = null;
    setView();
    syncMap();
    syncHead();
    syncArmed();
    syncSaveBtn();
    render();
    syncHistory();
    buildRoster();
    setStatus(id ? "In this browser" : "Not saved", !!id);
    setHash();
  }
  function newStrat() {
    ls.set("siteline.draft", null);
    loadStrat(blankStrat(MAPM[S.strat.map]?.pool ? S.strat.map : "756da597", S.strat.side), null);
    buildMapGrid();
    openModal("#mapModal");
  }
  async function openById(id) {
    const L = ls.get("siteline.lib") || {};
    if (L[id]) {
      loadStrat(L[id], id);
      return;
    }
    toast("This strat wasn't found or you can't view it.");
  }
  window.addEventListener("hashchange", () => {
    const d = location.hash.match(/^#d=([A-Za-z0-9_-]+)$/);
    if (d) {
      openShared(d[1]);
      return;
    }
    const m = location.hash.match(/^#s-([a-z0-9]+)$/);
    if (m && m[1] !== S.strat.id) openById(m[1]);
  });

  /* ---------- playbook ---------- */
  $("#libBtn").onclick = () => {
    renderLib();
    openModal("#libModal");
  };
  $("#newBtn").onclick = () => {
    closeModal("#libModal");
    newStrat();
  };
  $("#libQ").addEventListener("input", renderLib);
  $("#libNav").addEventListener("click", e => {
    const b = e.target.closest("[data-lm]");
    if (b) {
      libMap = b.dataset.lm;
      renderLib();
    }
  });
  let delConfirm = null;
  async function renderLib() {
    $("#libScope").textContent =
      "Strats saved in this browser. Siteline isn't endorsed by Riot Games; VALORANT is a trademark of Riot Games, Inc. Ability areas are approximate.";
    const cnt = {};
    lib.forEach(s => (cnt[s.map] = (cnt[s.map] || 0) + 1));
    const nb = m =>
      `<button data-lm="${m.id}" aria-pressed="${libMap === m.id}">${m.name}<small>${cnt[m.id] || ""}</small></button>`;
    $("#libNav").innerHTML =
      `<button data-lm="" aria-pressed="${!libMap}">All<small>${lib.length}</small></button><div class="sub">Ranked pool</div>${MAPS.filter(
        m => m.pool,
      )
        .map(nb)
        .join("")}<div class="sub">Out of rotation</div>${MAPS.filter(m => !m.pool)
        .map(nb)
        .join("")}`;
    const q = $("#libQ").value.trim().toLowerCase();
    const rows = lib
      .filter(
        s =>
          (!libMap || s.map === libMap) &&
          (!libBuy || s.buy === libBuy) &&
          (!q || [s.name, s.vs, MAPM[s.map]?.name].filter(Boolean).join(" ").toLowerCase().includes(q)),
      )
      .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    if (!rows.length) {
      $("#libList").innerHTML =
        `<div class="empty">${lib.length ? "No strats match this filter." : "Your playbook is empty. Build a plan and press Save; it shows up here."}</div>`;
      return;
    }
    $("#libList").innerHTML = [
      ["atk", "Attack", "var(--enemy)"],
      ["def", "Defense", "var(--ally)"],
    ]
      .map(([k, t, c]) => {
        const r = rows.filter(s => (s.side === "def" ? "def" : "atk") === k);
        if (!r.length) return "";
        return `<div class="grp"><h4><i style="background:${c}"></i>${t} · ${r.length}</h4><div class="rows">${r
          .map(s => {
            const m = MAPM[s.map] || MAPS[0],
              ag = (s.comp?.a || []).filter(x => AGM[x]).slice(0, 5);
            return `<div class="row" data-open="${esc(s.id)}"><div class="nm" data-noi18n>${esc(s.name || "Untitled")}<small>${esc(m.name)} · ${s.side === "def" ? "CT" : "T"}</small></div>
       <div class="ags">${ag.map(a => `<img src="${asset.ag(a)}" alt="${AGM[a].name}">`).join("")}</div>
       <div class="who">${ago(s.updatedAt)}</div>
       <div class="acts"><button data-copy="${esc(s.id)}">Copy</button><button class="${delConfirm === s.id ? "confirm" : ""}" data-del="${esc(s.id)}">${delConfirm === s.id ? "Sure?" : "Delete"}</button></div></div>`;
          })
          .join("")}</div></div>`;
      })
      .join("");
  }
  function ago(t) {
    if (!t) return "";
    const s = (Date.now() - t) / 1e3;
    if (s < 60) return "just now";
    if (s < 3600) return Math.floor(s / 60) + " min ago";
    if (s < 86400) return Math.floor(s / 3600) + " h ago";
    return Math.floor(s / 86400) + " d ago";
  }
  $("#libList").addEventListener("click", async e => {
    const c = e.target.closest("[data-copy]"),
      d = e.target.closest("[data-del]"),
      o = e.target.closest("[data-open]");
    if (c) {
      const s = lib.find(x => x.id === c.dataset.copy);
      if (s) {
        loadStrat({ ...s, name: s.name + ` (${tr("copy")})` }, null);
        closeModal("#libModal");
        toast("Copy opened");
      }
      return;
    }
    if (d) {
      const id = d.dataset.del;
      if (delConfirm !== id) {
        delConfirm = id;
        renderLib();
        setTimeout(() => {
          if (delConfirm === id) {
            delConfirm = null;
            renderLib();
          }
        }, 3000);
        return;
      }
      delConfirm = null;
      const L = ls.get("siteline.lib") || {};
      delete L[id];
      ls.set("siteline.lib", L);
      lib = Object.values(L);
      if (S.strat.id === id) {
        ls.set("siteline.draft", null);
        loadStrat(blankStrat(S.strat.map, S.strat.side), null);
        setStatus("Deleted");
      }
      renderLib();
      toast("Deleted");
      return;
    }
    if (o) {
      const s = lib.find(x => x.id === o.dataset.open);
      if (s) {
        loadStrat(s, s.id);
        closeModal("#libModal");
      }
    }
  });

  /* ---------- export ---------- */
  const imgCache = {};
  async function dataURL(src) {
    if (imgCache[src]) return imgCache[src];
    const b = await (await fetch(src)).blob();
    return (imgCache[src] = await new Promise(r => {
      const f = new FileReader();
      f.onload = () => r(f.result);
      f.readAsDataURL(b);
    }));
  }
  function fname() {
    return (
      (S.strat.name || "strat")
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/ı/g, "i")
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "")
        .slice(0, 40) || "strat"
    );
  }
  async function saveFile(name, data) {
    const b = data instanceof Blob ? data : new Blob([data], { type: "application/json" }),
      u = URL.createObjectURL(b),
      a = document.createElement("a");
    a.href = u;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(u), 2000);
    return { status: "saved" };
  }
  async function renderPNG() {
    {
      let inner =
        $("#mapImg").outerHTML + $("#layerMap").outerHTML + L.shapes.outerHTML + L.draw.outerHTML + L.icons.outerHTML;
      for (const s of new Set([...inner.matchAll(/href="([^"]+)"/g)].map(m => m[1])))
        inner = inner.split(`href="${s}"`).join(`href="${await dataURL(s)}"`);
      const v = getComputedStyle(document.documentElement),
        fix = s => s.replace(/var\(--([a-z-]+)\)/g, (m, n) => v.getPropertyValue("--" + n).trim() || "#fff");
      const m = MAPM[S.strat.map] || MAPS[0],
        p = ph();
      const xml = `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="1760" viewBox="0 0 1000 1100"><style>.mapimg{opacity:.5}.site{font:700 46px Arial,sans-serif;fill:#fff;fill-opacity:.16}.spawn{font:600 10.5px monospace;letter-spacing:.12em;fill:#8f8e8a}.tx{font:600 17px Arial,sans-serif;paint-order:stroke;stroke:#0f1923;stroke-width:4px}</style>${fix(svg.querySelector("defs").outerHTML)}<rect width="1000" height="1100" fill="#0f1923"/><g transform="rotate(${S.strat.rot || 0} 500 500)">${fix(inner)}</g><text x="28" y="1052" fill="#ecebe8" font-family="Arial" font-weight="700" font-size="24">${esc(S.strat.name || "")}</text><text x="28" y="1080" fill="#8f8e8a" font-family="Arial" font-size="15">${esc(m.name)} · ${S.strat.side === "def" ? "CT" : "T"}</text></svg>`;
      const u = URL.createObjectURL(new Blob([xml], { type: "image/svg+xml" })),
        img = new Image();
      await new Promise((r, j) => {
        img.onload = r;
        img.onerror = j;
        img.src = u;
      });
      const c = document.createElement("canvas");
      c.width = 1600;
      c.height = 1760;
      c.getContext("2d").drawImage(img, 0, 0);
      URL.revokeObjectURL(u);
      return await new Promise(r => c.toBlob(r, "image/png"));
    }
  }
  $("#pngBtn").onclick = async () => {
    $("#menu").hidden = true;
    try {
      await saveFile(`${fname()}.png`, await renderPNG());
      toast("PNG ready");
    } catch {
      toast("Couldn't create the PNG.");
    }
  };
  $("#copyImgBtn").onclick = async () => {
    S.sel = null;
    renderSel();
    if (!window.ClipboardItem || !navigator.clipboard?.write) {
      toast("Your browser can't copy images; use Download PNG.");
      return;
    }
    try {
      await navigator.clipboard.write([new ClipboardItem({ "image/png": renderPNG() })]);
      toast("Image copied · paste it into Discord");
    } catch {
      toast("Couldn't copy the image; use Download PNG in the menu.");
    }
  };
  $("#jsonBtn").onclick = async () => {
    $("#menu").hidden = true;
    const { id, ...rest } = S.strat;
    try {
      await saveFile(fname() + ".siteline.json", JSON.stringify({ siteline: 2, ...rest }, null, 1));
      toast("JSON ready");
    } catch {
      toast("Download failed.");
    }
  };
  $("#importBtn").onclick = () => {
    $("#menu").hidden = true;
    $("#importFile").click();
  };
  $("#importFile").onchange = async e => {
    const f = e.target.files[0];
    e.target.value = "";
    if (!f) return;
    try {
      const o = JSON.parse(await f.text());
      if (!o || !Array.isArray(o.phases)) throw 0;
      loadStrat(o, null);
      toast("Imported");
    } catch {
      toast("This file isn't a Siteline strat.");
    }
  };

  function loadLib() {
    lib = Object.values(ls.get("siteline.lib") || {});
    const m = location.hash.match(/^#s-([a-z0-9]+)$/);
    if (m && !S.strat.id) openById(m[1]);
  }

  /* ---------- language toggle & landing ---------- */
  function flushDraft() {
    if (!S.strat.id) ls.set("siteline.draft", { s: S.strat, ph: S.ph });
  }
  const GLOBE =
    '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" stroke-width="1.3"/><path d="M2 8h12M8 2c1.8 1.7 2.6 3.7 2.6 6S9.8 12.3 8 14M8 2C6.2 3.7 5.4 5.7 5.4 8s.8 4.3 2.6 6" fill="none" stroke="currentColor" stroke-width="1.2"/></svg>';
  document.querySelectorAll("[data-lsel]").forEach(w => {
    const cur = LANGS.find(l => l[0] === LANG);
    w.innerHTML = `<button class="lb" aria-haspopup="menu" aria-label="Language" title="Language">${GLOBE}<span>${cur[2]}</span></button><div class="glass lmenu" role="menu" hidden>${LANGS.map(([c, n]) => `<button role="menuitemradio" aria-checked="${c === LANG}" data-setlang="${c}" lang="${c}" data-noi18n><span>${n}</span>${c === LANG ? '<i aria-hidden="true">✓</i>' : ""}</button>`).join("")}</div>`;
    const m = w.querySelector(".lmenu");
    w.querySelector(".lb").onclick = e => {
      e.stopPropagation();
      m.hidden = !m.hidden;
    };
    m.onclick = e => {
      const b = e.target.closest("[data-setlang]");
      if (!b) return;
      if (b.dataset.setlang === LANG) {
        m.hidden = true;
        return;
      }
      clearTimeout(draftT);
      flushDraft();
      ls.set("siteline.lang", b.dataset.setlang);
      location.reload();
    };
  });
  document.addEventListener("click", e => {
    if (!e.target.closest("[data-lsel]")) document.querySelectorAll(".lmenu").forEach(m => (m.hidden = true));
  });
  function showLanding(on) {
    $("#landing").hidden = !on;
    if (on) {
      Landing.render($("#demo"));
      $("#landing").scrollTop = 0;
    }
  }
  function leaveLanding() {
    ls.set("siteline.seen", 1);
    showLanding(false);
  }
  const boardIsEmpty = () => !S.strat.id && !items().length && !comp("a").length;
  Landing.enableDrag($("#demo"));
  Landing.renderMaps($("#landingMaps"), map => {
    leaveLanding();
    openSidePicker(map);
  });
  $("#demoOpen").onclick = () => {
    if (!S.strat.id && !boardIsEmpty() && !confirm(tr("Replace the unsaved plan on your board with this one?"))) return;
    leaveLanding();
    loadStrat(Landing.plan(), null);
    markDirty();
  };
  document.querySelectorAll("[data-start]").forEach(
    b =>
      (b.onclick = () => {
        leaveLanding();
        if (boardIsEmpty()) {
          buildMapGrid();
          openModal("#mapModal");
        }
      }),
  );
  $("#logoBtn").onclick = () => showLanding(true);
  $("#logoBtn").onkeydown = e => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      showLanding(true);
    }
  };

  /* ---------- boot ---------- */
  buildDock();
  wireRoster();
  const bootShared = (location.hash.match(/^#d=([A-Za-z0-9_-]+)$/) || [])[1];
  {
    const d = ls.get("siteline.draft");
    if (d && d.s && !/^#[sd][-=]/.test(location.hash)) {
      S.strat = norm(d.s, null);
      S.ph = Math.min(d.ph || 0, S.strat.phases.length - 1);
    }
  }
  setView();
  syncMap();
  syncHead();
  syncDock();
  render();
  syncHistory();
  buildRoster();
  syncSaveBtn();
  setStatus(ls.get("siteline.draft") ? "Draft" : "New");
  if (bootShared) openShared(bootShared);
  else if (!/^#s-/.test(location.hash)) {
    if (!ls.get("siteline.seen")) showLanding(true);
    else if (!ls.get("siteline.draft")) {
      buildMapGrid();
      openModal("#mapModal");
    }
  }
  i18n(document.body);
  loadLib();
})();
