const C = "assets/covers/";

const books = [
  { slug:"renegade-immortal", t:"Renegade Immortal", a:"Er Gen", tags:["Xianxia","Adventure"], c:"#3a6c50" },
  { slug:"remarried-empress", t:"Remarried Empress", a:"Alpha Tart", tags:["Drama","Josei"], c:"#ae6b31" },
  { slug:"my-vampire-system", t:"My Vampire System", a:"Jksmanga", tags:["Action","Sci-fi"], c:"#633d36" },
  { slug:"hidden-marriage", t:"Hidden Marriage", a:"Jiong Jiong You Yao", tags:["Drama","Mature"], c:"#364db5" },
  { slug:"damn-reincarnation", t:"Damn Reincarnation", a:"Mogma", tags:["Fantasy","Action"], c:"#835f1e" },
  { slug:"the-martial-unity", t:"The Martial Unity", a:"Lord_Streak", tags:["Martial Arts","Xuanhuan"], c:"#76523f" },
  { slug:"armipotent", t:"Armipotent", a:"HotIce", tags:["Action","Adventure"], c:"#a94a25" },
  { slug:"master-of-none", t:"Master Of None", a:"1King_Rep1", tags:["Fantasy","Comedy"], c:"#854747" },
  { slug:"the-god-eater", t:"The God Eater", a:"DMadLord", tags:["Sci-fi","Dark"], c:"#ca4f21" },
  { slug:"reborn-as-an-extra", t:"Reborn as an Extra", a:"Calm_Mountains", tags:["Action","School Life"], c:"#ae4b20" },
  { slug:"death-and-me", t:"Death… And Me", a:"Suiyan", tags:["Fantasy","Reincarnation"], c:"#824846" },
  { slug:"the-first-legendary-beast-master", t:"The First Legendary Beast Master", a:"Aoki_Aku", tags:["Adventure","Beasts"], c:"#7f4744" },
  { slug:"reincarnated-as-a-fox-with-system", t:"Reincarnated As a Fox With System", a:"Godadi", tags:["Fantasy","System"], c:"#1a1da0" },
  { slug:"warlock-of-the-magus-world", t:"Warlock of the Magus World", a:"Wen Chao Gong", tags:["Sci-fi","Cultivation"], c:"#2e2e6b" },
  { slug:"the-knights-mysterious-maid", t:"The Knight's Mysterious Maid", a:"Violet_167", tags:["Romance","Historical"], c:"#703829" },
  { slug:"sleeping-with-the-ceo", t:"Sleeping With The CEO", a:"cai_hong", tags:["Romance","Drama"], c:"#a47045" },
  { slug:"alchemy-emperor-of-the-divine-dao", t:"Alchemy Emperor of the Divine Dao", a:"Flying Alone", tags:["Xianxia","Alchemy"], c:"#804e91" },
  { slug:"path-to-immortality-begins-with-marriage", t:"Path to Immortality Begins With Marriage", a:"imakeussob", tags:["Xianxia","Romance"], c:"#633654" },
  { slug:"reincarnation-of-the-strongest-sword-god", t:"Reincarnation of the Strongest Sword God", a:"Lucky Old Cat", tags:["Action","VRMMO"], c:"#8f4c33" }
];

const bySlug = Object.fromEntries(books.map(b => [b.slug, b]));
const trending = ["renegade-immortal","my-vampire-system","remarried-empress","hidden-marriage","the-god-eater","damn-reincarnation"];

const synopses = {
  "renegade-immortal": "A boy with mediocre talent claws his way onto the path of immortality.",
  "remarried-empress": "Navier was the perfect empress. The Emperor wanted a wife, not a colleague — and so began the slow, deliberate unraveling."
};

const chapters = [
  "The Boy Who Would Not Die","A Debt of Rice and Blood","The First Taste of Qi","Mount Hua's Hidden Gate",
  "A Letter From the Capital","The Price of Silence","Sword Beneath Snow","Ten Years in a Breath",
  "The Long Way Home","Ash of the Old Sect","A Name Spoken Twice","What the River Remembers",
  "The Heavens Look Away","The Long Way Home","Two Kinds of Mercy","A Debt Repaid"
];

const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

/* ---------- saved library (localStorage) ---------- */
const SAVED_KEY = "sdabnovel-saved";
function readSaved(){
  try {
    const raw = JSON.parse(localStorage.getItem(SAVED_KEY) || "[]");
    return new Set(Array.isArray(raw) ? raw.filter(s => bySlug[s]) : []);
  } catch { return new Set(); }
}
const savedSlugs = readSaved();
function persistSaved(){
  try { localStorage.setItem(SAVED_KEY, JSON.stringify([...savedSlugs])); } catch {}
}

/* ---------- theme ---------- */
/* The head script has already applied the theme before first paint; this only
   owns switching and persistence. */
const root = document.body;
const themeRoot = document.documentElement;
const metaTheme = document.getElementById("metaTheme");
const THEME_BAR = { light: "#f2f2f7", dark: "#000000" };
const paramTheme = new URLSearchParams(location.search).get("theme");
const hasParamTheme = paramTheme === "dark" || paramTheme === "light";
const systemTheme = matchMedia("(prefers-color-scheme: dark)");
systemTheme.addEventListener("change", event => {
  if (!hasParamTheme && !localStorage.getItem("sdabnovel-theme")) setTheme(event.matches, false);
});

function setTheme(dark, persist = true, origin){
  const apply = () => {
    themeRoot.classList.toggle("theme-dark", dark);
    themeRoot.classList.toggle("theme-light", !dark);
    themeRoot.style.colorScheme = dark ? "dark" : "light";
    metaTheme.content = THEME_BAR[dark ? "dark" : "light"];
    if (persist) localStorage.setItem("sdabnovel-theme", dark ? "dark" : "light");
  };
  if (document.startViewTransition && !reduceMotion){
    const vt = document.startViewTransition(apply);
    if (origin){
      const r = Math.hypot(Math.max(origin.x, innerWidth - origin.x), Math.max(origin.y, innerHeight - origin.y));
      vt.ready.then(() => {
        document.documentElement.animate(
          { clipPath: [`circle(0px at ${origin.x}px ${origin.y}px)`, `circle(${r}px at ${origin.x}px ${origin.y}px)`] },
          { duration: 520, easing: "cubic-bezier(.4,0,.2,1)", pseudoElement: "::view-transition-new(root)" }
        );
      }).catch(() => {});
    }
  } else {
    apply();
  }
}
document.getElementById("themeToggle").addEventListener("click", e => {
  const btn = e.currentTarget;
  const b = btn.getBoundingClientRect();
  btn.classList.remove("is-switching");
  void btn.offsetWidth;
  btn.classList.add("is-switching");
  setTimeout(() => btn.classList.remove("is-switching"), 460);
  setTheme(!themeRoot.classList.contains("theme-dark"), true, { x: b.left + b.width / 2, y: b.top + b.height / 2 });
});

/* ---------- shared state ---------- */
let currentView = "home";
let currentBook = bySlug["renegade-immortal"];
let currentChapterNo = 1;

const drawer = document.getElementById("drawer");
const inner = document.getElementById("drawerInner");
const barTitle = document.getElementById("barTitle");
const VIEW_TITLES = { home: "Discover", library: "Library", shorts: "" };

/* scrollbar width is cached: reading clientWidth inside the view-transition
   callback forces a synchronous layout right when the snapshot is taken */
let sbw = Math.max(0, window.innerWidth - document.documentElement.clientWidth);
window.addEventListener("resize", () => {
  sbw = Math.max(0, window.innerWidth - document.documentElement.clientWidth);
});

function openSheet(dialog, opener){
  if (!dialog.open) dialog.showModal();
  if (!root.classList.contains("has-modal")){
    if (sbw > 0) root.style.paddingInlineEnd = sbw + "px";
    root.classList.add("has-modal");
  }
}
function closeSheet(dialog){
  if (dialog.open) dialog.close();
  if (!document.querySelector("dialog[open]")){
    root.classList.remove("has-modal");
    root.style.paddingInlineEnd = "";
  }
}

/* ---------- views + dock ---------- */
const views = document.querySelectorAll(".view");
function setView(name){
  if (!VIEW_TITLES.hasOwnProperty(name)) name = "home";
  const prev = currentView;
  currentView = name;
  views.forEach(v => v.classList.toggle("is-active", v.dataset.view === name));
  barTitle.textContent = VIEW_TITLES[name] || "";
  document.querySelectorAll(".dock-item").forEach(btn => {
    const active = btn.dataset.viewBtn === name;
    btn.classList.toggle("is-active", active);
    if (active) btn.setAttribute("aria-current", "page"); else btn.removeAttribute("aria-current");
    if (active && prev !== name && !reduceMotion){
      btn.classList.remove("is-popping");
      void btn.offsetWidth;
      btn.classList.add("is-popping");
      setTimeout(() => btn.classList.remove("is-popping"), 460);
    }
  });
  root.classList.toggle("shorts-open", name === "shorts");
  if (name === "library") renderLibrary();
  if (name === "shorts"){ buildShorts(); requestAnimationFrame(activateCurrentShort); }
  if (name !== "shorts") window.scrollTo(0, 0);
}
document.querySelectorAll("[data-view-btn]").forEach(b => b.addEventListener("click", () => setView(b.dataset.viewBtn)));

/* compact title once the page scrolls */
let scrollTick = false;
window.addEventListener("scroll", () => {
  if (scrollTick) return;
  scrollTick = true;
  requestAnimationFrame(() => {
    document.documentElement.classList.toggle("is-scrolled", window.scrollY > 28);
    scrollTick = false;
  });
}, { passive: true });

/* ---------- hero: paged cover shelf ---------- */
const hero = document.getElementById("hero");
const heroTrack = document.getElementById("heroTrack");
const heroDots = document.getElementById("heroDots");
let heroCards = [];

function buildHero(){
  heroTrack.innerHTML = "";
  heroDots.innerHTML = "";
  heroCards = trending.map(s => bySlug[s]).map((b, i) => {
    const el = document.createElement("button");
    el.type = "button";
    el.className = "hero-card";
    el.dataset.slug = b.slug;
    el.style.setProperty("--aura", b.c);
    el.setAttribute("aria-label", `${b.t} by ${b.a} — open details`);
    el.innerHTML = `
      <img src="${C}${b.slug}.webp" alt="" ${i === 0 ? 'loading="eager" fetchpriority="high"' : 'loading="lazy"'} decoding="async" width="480" height="640" />
      <span class="hero-scrim" aria-hidden="true"></span>
      <span class="hero-copy">
        <span class="hero-tag">${b.tags[0]}</span>
        <span class="hero-title">${b.t}</span>
        <span class="hero-author">${b.a}</span>
      </span>`;
    el.addEventListener("click", () => openDrawer(b, el.querySelector("img")));
    el.addEventListener("focus", () => el.scrollIntoView({ inline: "center", block: "nearest", behavior: reduceMotion ? "auto" : "smooth" }));
    heroTrack.appendChild(el);
    const dot = document.createElement("span");
    dot.className = "hero-dot";
    heroDots.appendChild(dot);
    return el;
  });
  paintHero(true);
  heroTrack.addEventListener("scroll", () => requestAnimationFrame(() => paintHero()), { passive: true });
}

let auraNow = "", auraTimer = 0;
function paintHero(immediate){
  if (!heroCards.length) return;
  const mid = heroTrack.scrollLeft + heroTrack.clientWidth / 2;
  let best = 0, bestD = Infinity;
  heroCards.forEach((card, i) => {
    const c = card.offsetLeft + card.offsetWidth / 2;
    const d = Math.abs(c - mid);
    if (d < bestD){ bestD = d; best = i; }
  });
  if (!reduceMotion){
    const span = Math.max(1, heroCards[0].offsetWidth * 1.35);
    const half = Math.max(1, heroTrack.clientWidth / 2);
    heroCards.forEach(card => {
      const c = card.offsetLeft + card.offsetWidth / 2;
      card.style.setProperty("--shrink", Math.min(1, Math.abs(c - mid) / span).toFixed(3));
      // the cover drifts inside its card, so swiping reads as depth
      const off = Math.max(-1, Math.min(1, (c - mid) / half));
      const img = card.querySelector("img");
      if (img) img.style.transform = `translate3d(${(-off * 12).toFixed(1)}px, 0, 0) scale(1.055)`;
    });
  }
  [...heroDots.children].forEach((d, i) => d.classList.toggle("is-on", i === best));
  const want = heroCards[best].style.getPropertyValue("--aura").trim();
  if (!want || want === auraNow) return;
  auraNow = want;
  // One repaint per settled swipe, not one per scroll frame.
  clearTimeout(auraTimer);
  if (immediate) hero.style.setProperty("--aura", want);
  else auraTimer = setTimeout(() => hero.style.setProperty("--aura", want), 90);
}

/* ---------- genre chips + catalogue ---------- */
const chipsEl = document.getElementById("genreChips");
const gridEl = document.getElementById("bookGrid");
const gridCount = document.getElementById("gridCount");
let activeTag = null;

function topTags(n){
  const counts = new Map();
  books.forEach(b => b.tags.forEach(t => counts.set(t, (counts.get(t) || 0) + 1)));
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, n).map(e => e[0]);
}

function buildChips(){
  chipsEl.innerHTML = "";
  ["All", ...topTags(7)].forEach(tag => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "chip";
    btn.textContent = tag;
    btn.setAttribute("aria-pressed", String((tag === "All" && !activeTag) || tag === activeTag));
    btn.addEventListener("click", () => {
      activeTag = tag === "All" || tag === activeTag ? null : tag;
      [...chipsEl.children].forEach(c => c.setAttribute("aria-pressed", String((c.textContent === "All" && !activeTag) || c.textContent === activeTag)));
      renderGrid();
    });
    chipsEl.appendChild(btn);
  });
}

function gridCard(b, mark = false){
  const el = document.createElement("button");
  el.type = "button";
  el.className = "grid-card";
  el.dataset.slug = b.slug;
  if (mark) el.dataset.mark = "1";
  el.style.setProperty("--aura", b.c);
  el.setAttribute("aria-label", `${b.t} by ${b.a} — open details${savedSlugs.has(b.slug) ? ", saved" : ""}`);
  el.innerHTML = `
    <span class="grid-art">
      <img src="${C}${b.slug}.webp" alt="" loading="lazy" decoding="async" width="480" height="640" />
      ${mark ? `<span class="save-mark${savedSlugs.has(b.slug) ? " is-on" : ""}" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M6.5 3.5h11A1.5 1.5 0 0 1 19 5v16l-7-4.6L5 21V5a1.5 1.5 0 0 1 1.5-1.5Z"/></svg></span>` : ""}
    </span>
    <span class="grid-title">${b.t}</span>
    <span class="grid-author">${b.a}</span>`;
  el.addEventListener("click", () => openDrawer(b, el.querySelector("img")));
  return el;
}

function renderGrid(){
  const list = activeTag ? books.filter(b => b.tags.includes(activeTag)) : books;
  gridEl.classList.remove("is-swapping");
  gridEl.innerHTML = "";
  list.forEach(b => gridEl.appendChild(gridCard(b, true)));
  gridCount.textContent = list.length === 1 ? "1 book" : `${list.length} books`;
  if (!reduceMotion){
    void gridEl.offsetWidth;
    gridEl.classList.add("is-swapping");
    setTimeout(() => gridEl.classList.remove("is-swapping"), 320);
  }
}

/* ---------- library ---------- */
function renderLibrary(){
  const grid = document.getElementById("libraryGrid");
  const list = books.filter(b => savedSlugs.has(b.slug));
  grid.innerHTML = "";
  if (!list.length){
    grid.innerHTML = `
      <div class="empty">
        <p class="empty-title">Nothing saved yet</p>
        <p class="empty-copy">Open a story and press the seal. Everything you save waits here.</p>
        <button class="btn" data-empty-home>Browse books</button>
      </div>`;
    grid.querySelector("[data-empty-home]").addEventListener("click", () => setView("home"));
    return;
  }
  list.forEach(b => grid.appendChild(gridCard(b)));
}
/* ---------- home rails: your own activity, nothing invented ---------- */
const RECENT_BOOKS_KEY = "sdabnovel-recent-opened";
function readRecentBooks(){
  try {
    const arr = JSON.parse(localStorage.getItem(RECENT_BOOKS_KEY) || "[]");
    return Array.isArray(arr) ? arr.filter(s => bySlug[s]).slice(0, 6) : [];
  } catch { return []; }
}
function rememberOpened(slug){
  if (!bySlug[slug]) return;
  const list = [slug, ...readRecentBooks().filter(s => s !== slug)].slice(0, 6);
  try { localStorage.setItem(RECENT_BOOKS_KEY, JSON.stringify(list)); } catch {}
}

const recentSec = document.getElementById("recentSec");
const recentRow = document.getElementById("recentRow");
const savedSec = document.getElementById("savedSec");
const savedRow = document.getElementById("savedRow");

function miniCard(b){
  const el = document.createElement("button");
  el.type = "button";
  el.className = "mini-card";
  el.dataset.slug = b.slug;
  el.style.setProperty("--aura", b.c);
  el.setAttribute("aria-label", `${b.t} by ${b.a} — open details`);
  el.innerHTML = `
    <span class="mini-art"><img src="${C}${b.slug}.webp" alt="" loading="lazy" decoding="async" width="480" height="640" /></span>
    <span class="mini-title">${b.t}</span>`;
  el.addEventListener("click", () => openDrawer(b, el.querySelector("img")));
  return el;
}

function renderHomeRows(){
  const recent = readRecentBooks();
  recentSec.hidden = recent.length === 0;
  recentRow.innerHTML = "";
  recent.forEach(s => recentRow.appendChild(miniCard(bySlug[s])));
  const saved = books.filter(b => savedSlugs.has(b.slug));
  savedSec.hidden = saved.length === 0;
  savedRow.innerHTML = "";
  saved.forEach(b => savedRow.appendChild(miniCard(b)));
}

document.getElementById("savedSeeAll").addEventListener("click", () => setView("library"));

/* ---------- search ---------- */
const searchOverlay = document.getElementById("searchOverlay");
const searchInput = document.getElementById("searchInput");
const searchResults = document.getElementById("searchResults");
let searchHits = [];
let searchHl = -1;

function openSearch(){
  if (drawer.open) return;
  openSheet(searchOverlay);
  searchInput.value = "";
  searchHits = [];
  searchHl = -1;
  searchInput.setAttribute("aria-expanded", "false");
  renderSearch();
  requestAnimationFrame(() => searchInput.focus());
}
function closeSearch(){ closeSheet(searchOverlay); }

function matchBooks(q){
  const s = q.trim().toLowerCase();
  if (!s) return [];
  return books.filter(b =>
    b.t.toLowerCase().includes(s) ||
    b.a.toLowerCase().includes(s) ||
    b.tags.some(t => t.toLowerCase().includes(s))
  ).slice(0, 8);
}

function renderSearch(){
  const q = searchInput.value;
  searchHits = matchBooks(q);
  searchHl = -1;
  searchInput.setAttribute("aria-expanded", String(!!q.trim()));
  if (!q.trim()){ renderSearchEmpty(); return; }
  if (!searchHits.length){
    const p = document.createElement("p");
    p.className = "search-empty";
    p.setAttribute("role", "status");
    p.textContent = `No books match “${q.trim()}”.`;
    searchResults.innerHTML = "";
    searchResults.appendChild(p);
    return;
  }
  searchResults.innerHTML = searchHits.map((b, i) => `
    <button class="search-row" role="option" data-search="${b.slug}" id="searchOpt${i}" aria-selected="false" style="--i:${Math.min(i, 10)}">
      <span class="search-thumb"><img src="${C}${b.slug}.webp" alt="" decoding="async" /></span>
      <span class="search-main"><strong>${b.t}</strong><small>${b.a} · ${b.tags.join(", ")}</small></span>
    </button>`).join("");
  searchResults.querySelectorAll("[data-search]").forEach(row => {
    row.addEventListener("click", () => {
      const b = bySlug[row.dataset.search];
      rememberQuery(searchInput.value);
      closeSearch();
      openDrawer(b);
    });
  });
}

/* ---------- recent searches ---------- */
const RECENT_KEY = "sdabnovel-recent";
function readRecent(){
  try {
    const arr = JSON.parse(localStorage.getItem(RECENT_KEY) || "[]");
    return Array.isArray(arr) ? arr.filter(x => typeof x === "string").slice(0, 5) : [];
  } catch { return []; }
}
function rememberQuery(q){
  const s = q.trim();
  if (!s) return;
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify([s, ...readRecent().filter(x => x !== s)].slice(0, 5)));
  } catch {}
}

function renderSearchEmpty(){
  searchResults.innerHTML = "";
  const hint = document.createElement("p");
  hint.className = "search-hint";
  hint.textContent = "Search by title, author, or genre.";
  searchResults.appendChild(hint);
  const recent = readRecent();
  if (!recent.length) return;
  const wrap = document.createElement("div");
  wrap.className = "recent";
  const head = document.createElement("div");
  head.className = "recent-head";
  const label = document.createElement("span");
  label.textContent = "Recent";
  const clear = document.createElement("button");
  clear.type = "button";
  clear.className = "text-btn recent-clear";
  clear.textContent = "Clear";
  clear.addEventListener("click", () => {
    try { localStorage.removeItem(RECENT_KEY); } catch {}
    renderSearch();
    searchInput.focus();
  });
  head.append(label, clear);
  const chips = document.createElement("div");
  chips.className = "recent-chips";
  recent.forEach(q => {
    const chip = document.createElement("button");
    chip.type = "button";
    chip.className = "chip";
    chip.textContent = q;
    chip.addEventListener("click", () => {
      searchInput.value = q;
      renderSearch();
      searchInput.focus();
    });
    chips.appendChild(chip);
  });
  wrap.append(head, chips);
  searchResults.appendChild(wrap);
}

function highlightSearch(i){
  searchHl = i;
  [...searchResults.querySelectorAll("[data-search]")].forEach((r, j) => {
    r.classList.toggle("is-hl", j === i);
    r.setAttribute("aria-selected", String(j === i));
  });
  const hit = searchResults.querySelector(".is-hl");
  if (hit) searchInput.setAttribute("aria-activedescendant", hit.id);
}

searchInput.addEventListener("input", renderSearch);
searchInput.addEventListener("keydown", e => {
  if (!searchHits.length) return;
  if (e.key === "ArrowDown"){ e.preventDefault(); highlightSearch((searchHl + 1) % searchHits.length); }
  else if (e.key === "ArrowUp"){ e.preventDefault(); highlightSearch((searchHl - 1 + searchHits.length) % searchHits.length); }
  else if (e.key === "Enter"){
    e.preventDefault();
    const b = searchHits[Math.max(0, searchHl)];
    if (b){ rememberQuery(searchInput.value); closeSearch(); openDrawer(b); }
  }
});
document.getElementById("searchCancel").addEventListener("click", closeSearch);
document.getElementById("dockSearch").addEventListener("click", openSearch);
document.addEventListener("keydown", e => {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k"){ e.preventDefault(); openSearch(); }
});
searchOverlay.addEventListener("close", () => {
  searchInput.value = "";
  searchResults.innerHTML = "";
  searchInput.setAttribute("aria-expanded", "false");
  searchInput.removeAttribute("aria-activedescendant");
  if (!document.querySelector("dialog[open]")){
    root.classList.remove("has-modal");
    root.style.paddingInlineEnd = "";
  }
});

/* ---------- saved state ---------- */
const statusEl = document.getElementById("status");
function announce(msg){
  if (!statusEl) return;
  statusEl.textContent = "";
  setTimeout(() => { statusEl.textContent = msg; }, 30);
}
function paintSeal(el, saved){
  el.classList.toggle("is-saved", saved);
  el.setAttribute("aria-pressed", String(saved));
  el.setAttribute("aria-label", saved ? "Remove from library" : "Save to library");
}
function paintSaved(){
  const seal = inner.querySelector("#drawerSave");
  if (seal && drawer.dataset.slug) paintSeal(seal, savedSlugs.has(drawer.dataset.slug));
  document.querySelectorAll('.grid-card[data-mark="1"]').forEach(card => {
    const b = bySlug[card.dataset.slug];
    if (!b) return;
    const on = savedSlugs.has(b.slug);
    const mark = card.querySelector(".save-mark");
    if (mark) mark.classList.toggle("is-on", on);
    card.setAttribute("aria-label", `${b.t} by ${b.a} — open details${on ? ", saved" : ""}`);
  });
  document.querySelectorAll(".short").forEach(s => {
    const on = savedSlugs.has(s.dataset.slug);
    s.querySelectorAll('[data-act="save"]').forEach(btn => {
      btn.classList.toggle("is-saved", on);
      btn.setAttribute("aria-pressed", String(on));
      btn.setAttribute("aria-label", on ? "Remove from library" : "Save to library");
      const label = btn.querySelector(".act-label");
      if (label) label.textContent = on ? "Saved" : "Save";
    });
  });
}
function toggleSaved(slug){
  if (!bySlug[slug]) return false;
  const saved = !savedSlugs.has(slug);
  if (saved) savedSlugs.add(slug); else savedSlugs.delete(slug);
  persistSaved();
  paintSaved();
  renderHomeRows();
  if (currentView === "library") renderLibrary();
  announce(saved ? "Saved to library" : "Removed from library");
  return saved;
}

/* ---------- demo playback ----------
   Everything here is simulated for the demo and labelled as such in the UI.
   No audio file exists; the timeline is deterministic per book. */
const PLAYER_KEY = "sdabnovel-player";
const SPEEDS = [0.75, 1, 1.25, 1.5, 2];

function hashStr(s){
  let h = 2166136261;
  for (let i = 0; i < s.length; i++){ h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
const metaCache = new Map();
function metaFor(slug){
  if (metaCache.has(slug)) return metaCache.get(slug);
  const total = 5 * 3600 + (hashStr(slug + "dur") % (4 * 3600));
  const raw = chapters.map((_, i) => 1 + (hashStr(slug + "c" + i) % 1000) / 1000);
  const sum = raw.reduce((a, b) => a + b, 0);
  let acc = 0;
  const list = chapters.map((t, i) => {
    const dur = Math.round(raw[i] / sum * total);
    const ch = { no: i + 1, t, start: acc, dur };
    acc += dur;
    return ch;
  });
  const meta = { total: acc, chapters: list };
  metaCache.set(slug, meta);
  return meta;
}
function fmt(sec){
  sec = Math.max(0, Math.round(sec));
  const h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60), s = sec % 60;
  return h ? `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}` : `${m}:${String(s).padStart(2, "0")}`;
}
function chapterAt(meta, pos){
  for (let i = meta.chapters.length - 1; i >= 0; i--) if (pos >= meta.chapters[i].start) return meta.chapters[i];
  return meta.chapters[0];
}

let player = (() => {
  try {
    const p = JSON.parse(localStorage.getItem(PLAYER_KEY) || "null");
    if (p && bySlug[p.slug] && Number.isFinite(p.pos)) return { slug: p.slug, pos: p.pos, speed: p.speed || 1, playing: false };
  } catch {}
  return null;
})();
let ticker = null;

function savePlayer(){
  if (!player) return;
  try { localStorage.setItem(PLAYER_KEY, JSON.stringify({ slug: player.slug, pos: player.pos, speed: player.speed })); } catch {}
}
function startTicker(){
  clearInterval(ticker);
  ticker = setInterval(() => {
    if (!player || !player.playing) return;
    if (timerEnd && Date.now() >= timerEnd){
      timerEnd = 0;
      player.playing = false;
      announce("Sleep timer ended");
    }
    const meta = metaFor(player.slug);
    player.pos = Math.min(meta.total, player.pos + 0.5 * player.speed);
    if (player.pos >= meta.total) player.playing = false;
    savePlayer();
    paintPlayer();
  }, 500);
}

const playerEl = document.getElementById("player");
const pArt = document.getElementById("pArt");
const pTitle = document.getElementById("pTitle");
const pSub = document.getElementById("pSub");
const pPlay = document.getElementById("pPlay");
const playerFill = document.getElementById("playerFill");
const continueSec = document.getElementById("continueSec");
const continueCard = document.getElementById("continueCard");
const np = document.getElementById("np");
const npArt = document.getElementById("npArt");
const npTitle = document.getElementById("npTitle");
const npAuthor = document.getElementById("npAuthor");
const npChapter = document.getElementById("npChapter");
const npPassage = document.getElementById("npPassage");
const npLabel = document.getElementById("npLabel");
const npBlurb = document.getElementById("npBlurb");
const npPages = document.getElementById("npPages");
const npDots = document.getElementById("npDots");
const pagePoster = document.getElementById("pagePoster");
const pageText = document.getElementById("pageText");
const npRange = document.getElementById("npRange");
const npList = document.getElementById("npList");
const npPos = document.getElementById("npPos");
const npDur = document.getElementById("npDur");
const npPlay = document.getElementById("npPlay");
const npSpeed = document.getElementById("npSpeed");
const npSpeedVal = document.getElementById("npSpeedVal");
const npTimer = document.getElementById("npTimer");
const npTimerVal = document.getElementById("npTimerVal");
const npToc = document.getElementById("npToc");
const toc = document.getElementById("toc");
const tocMeta = document.getElementById("tocMeta");
let listBuiltFor = "";
let continueBuiltFor = "";
let scrubbing = false;
let timerMin = 0;
let timerEnd = 0;

function startDemo(slug, chNo){
  const b = bySlug[slug];
  if (!b) return;
  const meta = metaFor(slug);
  const ch = meta.chapters[Math.min(meta.chapters.length, Math.max(1, chNo || 1)) - 1];
  const same = player && player.slug === slug;
  player = { slug, pos: ch.start, speed: same ? player.speed : 1, playing: true };
  savePlayer();
  playerEl.hidden = false;
  root.classList.add("has-player");
  stripBuiltFor = "";
  paintPlayer();
  startTicker();
  announce(`Demo audio: ${b.t}, chapter ${ch.no}`);
}

function setPlaying(on){
  if (!player) return;
  player.playing = on;
  savePlayer();
  paintPlayer();
  startTicker();
}
function togglePlay(){ if (player) setPlaying(!player.playing); }
function seek(pos){
  if (!player) return;
  const meta = metaFor(player.slug);
  player.pos = Math.max(0, Math.min(meta.total, pos));
  savePlayer();
  paintPlayer();
}
function skip(sec){ if (player) seek(player.pos + sec); }

function paintPlayer(){
  if (!player) return;
  const b = bySlug[player.slug];
  const meta = metaFor(player.slug);
  const ch = chapterAt(meta, player.pos);
  const pct = meta.total ? player.pos / meta.total * 100 : 0;
  pArt.src = `${C}${b.slug}.webp`;
  pTitle.textContent = b.t;
  pSub.textContent = `Chapter ${ch.no} · demo · ${fmt(meta.total - player.pos)} left`;
  playerFill.style.width = pct.toFixed(2) + "%";
  playerEl.classList.toggle("is-playing", player.playing);
  pPlay.setAttribute("aria-label", player.playing ? "Pause demo playback" : "Play demo");
  npPlay.setAttribute("aria-label", player.playing ? "Pause demo playback" : "Play demo");

  if (np.open){
    npArt.src = `${C}${b.slug}.webp`;
    npArt.alt = `${b.t} cover`;
    npTitle.textContent = b.t;
    npAuthor.textContent = b.a;
    npChapter.textContent = `Chapter ${ch.no} of ${meta.chapters.length}`;
    npLabel.textContent = `Chapter ${ch.no} · ${ch.t}`;
    const bookIdx = books.findIndex(x => x.slug === b.slug);
    npPassage.textContent = shortsQuotes[(bookIdx < 0 ? 0 : bookIdx) % shortsQuotes.length];
    npBlurb.textContent = synopses[b.slug] || `A ${b.tags.join(" / ")} web novel by ${b.a}.`;
    const readPct = Math.min(100, Math.max(0, (player.pos - ch.start) / ch.dur * 100));
    npPassage.style.setProperty("--read", readPct.toFixed(2) + "%");
    npRange.max = String(Math.round(meta.total));
    if (!scrubbing) npRange.value = String(Math.round(player.pos));
    npRange.style.setProperty("--fill", pct.toFixed(2) + "%");
    npPos.textContent = fmt(player.pos);
    npDur.textContent = fmt(meta.total);
    npSpeedVal.textContent = `${player.speed}×`;
    npTimerVal.textContent = timerEnd
      ? `${Math.max(1, Math.ceil((timerEnd - Date.now()) / 60000))}m`
      : "Timer";
    if (drawer.open){
      inner.querySelectorAll(".chapter").forEach(row => {
        const now = +row.dataset.chapter === ch.no;
        row.classList.toggle("is-now", now);
        if (now) row.setAttribute("aria-current", "true"); else row.removeAttribute("aria-current");
      });
    }
  }

  if (toc.open){
    if (listBuiltFor !== player.slug){
      listBuiltFor = player.slug;
      npList.innerHTML = meta.chapters.map(c => `
        <button class="np-ch" data-ch="${c.no}" role="listitem" style="--i:${Math.min(c.no, 10)}">
          <span class="np-ch-fill" aria-hidden="true"></span>
          <span class="np-ch-no">${c.no}</span>
          <span class="np-ch-name">${c.t}</span>
          <span class="np-ch-dur">${fmt(c.dur)}</span>
        </button>`).join("");
      npList.querySelectorAll(".np-ch").forEach(row => row.addEventListener("click", () => {
        const no = +row.dataset.ch;
        seek(metaFor(player.slug).chapters[no - 1].start);
        if (!player.playing) setPlaying(true);
        closeSheet(toc);
      }));
    }
    if (toc.open) tocMeta.textContent = `${b.t} · ${meta.chapters.length} chapters`;
    npList.querySelectorAll(".np-ch").forEach((row, i) => {
      const c = meta.chapters[i];
      row.classList.toggle("is-past", c.no < ch.no);
      row.classList.toggle("is-now", c.no === ch.no);
      if (c.no === ch.no){
        const frac = Math.min(1, Math.max(0, (player.pos - c.start) / c.dur));
        row.querySelector(".np-ch-fill").style.width = (frac * 100).toFixed(2) + "%";
      } else {
        row.querySelector(".np-ch-fill").style.width = "0%";
      }
    });
  }

  continueSec.hidden = false;
  if (continueBuiltFor !== player.slug){
    continueBuiltFor = player.slug;
    continueCard.innerHTML = `
      <button class="continue-card" id="continuePlay" aria-label="Open now playing">
        <span class="continue-art"><img src="${C}${b.slug}.webp" alt="" /></span>
        <span class="continue-meta">
          <span class="continue-eyebrow"></span>
          <strong class="continue-title"></strong>
          <span class="continue-rail"><span></span></span>
          <small class="continue-left"></small>
        </span>
        <span class="continue-play" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M8 5.5v13l11-6.5-11-6.5Z" fill="currentColor"/></svg></span>
      </button>`;
    continueCard.querySelector("#continuePlay").addEventListener("click", () => {
      if (!player.playing) setPlaying(true);
      openNp(continueCard.querySelector(".continue-art img"));
    });
  }
  continueCard.querySelector(".continue-eyebrow").textContent = `Chapter ${ch.no}`;
  continueCard.querySelector(".continue-title").textContent = b.t;
  continueCard.querySelector(".continue-rail span").style.width = pct.toFixed(2) + "%";
  continueCard.querySelector(".continue-left").textContent = `${fmt(meta.total - player.pos)} left`;
}

function openNp(srcImg){
  if (!player) return;
  const canMorph = !!srcImg && !!document.startViewTransition && !reduceMotion
    && pageIdx === 0 && onScreen(srcImg);
  if (!canMorph){
    openSheet(np);
    paintPlayer();
    return;
  }
  let opened = false;
  const swap = () => {
    if (opened) return;
    opened = true;
    srcImg.style.viewTransitionName = "";
    np.classList.add("is-morph");
    openSheet(np);
    paintPlayer();
    npArt.style.viewTransitionName = "bookArt";
  };
  try {
    const vt = document.startViewTransition(swap);
    vt.finished.finally(() => {
      // is-morph stays until close, otherwise npIn restarts
      npArt.style.viewTransitionName = "";
    });
  } catch {
    swap();
  }
  setTimeout(() => { if (!opened) swap(); }, 500);
}
np.addEventListener("close", () => {
  if (!document.querySelector("dialog[open]")){
    root.classList.remove("has-modal");
    root.style.paddingInlineEnd = "";
  }
  np.classList.remove("is-morph");
  npArt.style.viewTransitionName = "";
});
np.addEventListener("click", e => { if (e.target === np) closeSheet(np); });

toc.addEventListener("close", () => {
  if (!document.querySelector("dialog[open]")){
    root.classList.remove("has-modal");
    root.style.paddingInlineEnd = "";
  }
});
toc.addEventListener("click", e => { if (e.target === toc) closeSheet(toc); });
document.getElementById("tocClose").addEventListener("click", () => closeSheet(toc));

document.getElementById("playerOpen").addEventListener("click", () => openNp());
document.getElementById("npClose").addEventListener("click", () => closeSheet(np));
pPlay.addEventListener("click", togglePlay);
npPlay.addEventListener("click", togglePlay);

/* two-page pager: poster ⇄ text, dots + horizontal swipe */
let pageIdx = 0;
let pagerDrag = null;
let pagerSwallowedAt = 0;

function paintPages(){
  pagePoster.style.transform = `translateX(${-pageIdx * 100}%)`;
  pageText.style.transform = `translateX(${(1 - pageIdx) * 100}%)`;
  pagePoster.setAttribute("aria-hidden", String(pageIdx !== 0));
  pageText.setAttribute("aria-hidden", String(pageIdx !== 1));
  [...npDots.children].forEach((dot, i) => {
    dot.classList.toggle("is-on", i === pageIdx);
    dot.setAttribute("aria-pressed", String(i === pageIdx));
  });
}
function setNpPage(name){
  pageIdx = name === "text" ? 1 : 0;
  npPages.classList.remove("is-dragging");
  paintPages();
  if (pageIdx === 1) paintPlayer();
}
npDots.addEventListener("click", e => {
  const dot = e.target.closest(".np-dot");
  if (!dot) return;
  setNpPage(+dot.dataset.page === 1 ? "text" : "poster");
});
npArt.addEventListener("click", () => {
  if (Date.now() - pagerSwallowedAt < 350) return;
  setNpPage("text");
});
paintPages();

npPages.addEventListener("pointerdown", e => {
  if (e.target.closest("button, input")) return;
  pagerDrag = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, locked: null };
  try { npPages.setPointerCapture(e.pointerId); } catch {}
});
npPages.addEventListener("pointermove", e => {
  const d = pagerDrag;
  if (!d || e.pointerId !== d.id) return;
  const dx = e.clientX - d.x;
  const dy = e.clientY - d.y;
  if (d.locked === null){
    if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
    if (Math.abs(dy) > Math.abs(dx)){ pagerDrag = null; return; }
    d.locked = "x";
    npPages.classList.add("is-dragging");
  }
  const w = npPages.clientWidth || 1;
  let frac = dx / w;
  if ((pageIdx === 0 && frac > 0) || (pageIdx === 1 && frac < 0)) frac *= .35;
  frac = Math.max(-1, Math.min(1, frac));
  d.dx = frac;
  pagePoster.style.transform = `translateX(${(-pageIdx + frac) * 100}%)`;
  pageText.style.transform = `translateX(${(1 - pageIdx + frac) * 100}%)`;
});
function endPager(e){
  const d = pagerDrag;
  if (!d || e.pointerId !== d.id) return;
  pagerDrag = null;
  if (!d.locked) return;
  pagerSwallowedAt = Date.now();
  npPages.classList.remove("is-dragging");
  const w = npPages.clientWidth || 1;
  const threshold = Math.max(44, w * 0.22);
  if (pageIdx === 0 && d.dx * w < -threshold) pageIdx = 1;
  else if (pageIdx === 1 && d.dx * w > threshold) pageIdx = 0;
  paintPages();
  if (pageIdx === 1) paintPlayer();
}
npPages.addEventListener("pointerup", endPager);
npPages.addEventListener("pointercancel", endPager);

function jumpChapter(dir){
  if (!player) return;
  const meta = metaFor(player.slug);
  const ch = chapterAt(meta, player.pos);
  const idx = Math.min(meta.chapters.length - 1, Math.max(0, ch.no - 1 + dir));
  seek(meta.chapters[idx].start);
  if (!player.playing) setPlaying(true);
}
document.getElementById("npPrevCh").addEventListener("click", () => jumpChapter(-1));
document.getElementById("npNextCh").addEventListener("click", () => jumpChapter(1));

npRange.addEventListener("input", () => {
  scrubbing = true;
  seek(+npRange.value);
});
npRange.addEventListener("change", () => {
  scrubbing = false;
  paintPlayer();
});

npToc.addEventListener("click", () => {
  if (!player) return;
  listBuiltFor = "";
  openSheet(toc);
  paintPlayer();
  const row = npList.querySelector(".np-ch.is-now");
  if (row) requestAnimationFrame(() => row.scrollIntoView({ block: "nearest" }));
});

npTimer.addEventListener("click", () => {
  const cycle = [0, 15, 30, 60];
  timerMin = cycle[(cycle.indexOf(timerMin) + 1) % cycle.length];
  timerEnd = timerMin ? Date.now() + timerMin * 60000 : 0;
  paintPlayer();
  announce(timerMin ? `Sleep timer ${timerMin} minutes` : "Sleep timer off");
});
npSpeed.addEventListener("click", () => {
  if (!player) return;
  const i = SPEEDS.indexOf(player.speed);
  player.speed = SPEEDS[(i + 1) % SPEEDS.length];
  savePlayer();
  paintPlayer();
});

function restorePlayer(){
  if (!player) return;
  playerEl.hidden = false;
  root.classList.add("has-player");
  paintPlayer();
}

/* ---------- book details sheet ---------- */
function renderSheet(b, morph){
  const isSaved = savedSlugs.has(b.slug);
  const synopsis = synopses[b.slug] || `A ${b.tags.join(" / ")} web novel by ${b.a}. A full synopsis has not been added.`;
  inner.innerHTML = `
    <div class="sheet-grab" aria-hidden="true"><span></span></div>
    <button class="sheet-close" id="drawerClose" aria-label="Close details">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7L7 17"/></svg>
    </button>
    <div class="sheet-hero" style="--aura:${b.c}">
      <div class="sheet-art"><img src="${C}${b.slug}.webp" alt="${b.t} cover" ${morph ? 'style="view-transition-name:bookArt"' : ""} /></div>
      <div class="sheet-meta">
        <p class="sheet-tags">${b.tags.join(" · ")}</p>
        <h2 id="bookDetailTitle">${b.t}</h2>
        <p class="sheet-author">${b.a}</p>
      </div>
    </div>
    <div class="sheet-actions">
      <button class="btn-demo" id="drawerPlay">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5-11-6.5Z" fill="currentColor" stroke="none"/></svg>
        Play demo
      </button>
      <button class="seal" id="drawerSave" aria-pressed="${isSaved}" aria-label="${isSaved ? "Remove from library" : "Save to library"}">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 3.5h11A1.5 1.5 0 0 1 19 5v16l-7-4.6L5 21V5a1.5 1.5 0 0 1 1.5-1.5Z"/></svg>
      </button>
    </div>
    <p class="demo-note">Simulated playback · no real recording</p>
    <p class="blurb">${synopsis}</p>
    <h3 class="sub-head">Sample chapters</h3>
    <div class="chapter-list">
      ${chapters.map((c, i) => {
        const no = i + 1;
        const now = currentBook.slug === b.slug && currentChapterNo === no;
        return `
        <button class="chapter ${now ? "is-now" : ""}" data-chapter="${no}" data-chapter-name="${c}" aria-label="Select sample chapter ${no}: ${c}" ${now ? 'aria-current="true"' : ""}>
          <span class="chapter-no">${no}</span>
          <span class="chapter-name">${c}</span>
        </button>`;
      }).join("")}
    </div>`;

  inner.querySelector("#drawerClose").addEventListener("click", () => requestCloseDrawer());
  inner.querySelector("#drawerPlay").addEventListener("click", () => {
    if (player && player.slug === b.slug){ setPlaying(true); openNp(); return; }
    startDemo(b.slug, currentChapterNo);
  });
  inner.querySelector("#drawerSave").addEventListener("click", () => {
    const nowSaved = toggleSaved(b.slug);
    const seal = inner.querySelector("#drawerSave");
    if (nowSaved && !reduceMotion){
      seal.classList.remove("is-stamping");
      void seal.offsetWidth;
      seal.classList.add("is-stamping");
    }
  });
  inner.querySelectorAll(".chapter").forEach(ch => {
    ch.addEventListener("click", () => {
      currentBook = b;
      currentChapterNo = +ch.dataset.chapter;
      inner.querySelectorAll(".chapter").forEach(row => {
        const now = +row.dataset.chapter === currentChapterNo;
        row.classList.toggle("is-now", now);
        if (now) row.setAttribute("aria-current", "true"); else row.removeAttribute("aria-current");
      });
      startDemo(b.slug, currentChapterNo);
    });
  });
}

function onScreen(el){
  if (!el || !document.contains(el)) return false;
  const r = el.getBoundingClientRect();
  return r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth;
}

function openDrawer(b, srcImg){
  if (!b) return;
  if (currentBook.slug !== b.slug){ currentBook = b; currentChapterNo = 1; }
  drawer.dataset.slug = b.slug;
  drawerSource = srcImg || null;
  drawer.classList.remove("is-dragging", "is-springing", "is-closing", "is-entering");
  drawer.style.removeProperty("--drag");
  drawer.style.removeProperty("--bd");

  const canMorph = !!srcImg && !!document.startViewTransition && !reduceMotion && onScreen(srcImg);
  if (!canMorph){
    renderSheet(b, false);
    openSheet(drawer);
    rememberOpened(b.slug);
    renderHomeRows();
    inner.querySelector("#drawerClose").focus({ preventScroll: true });
    return;
  }

  // build the sheet while the dialog is still closed, so the snapshot callback
  // does nothing but open it — no DOM churn between capture and paint
  srcImg.style.viewTransitionName = "bookArt";
  renderSheet(b, true);

  let opened = false;
  let synced = false;
  const syncHome = () => {
    if (synced) return;
    synced = true;
    rememberOpened(b.slug);
    renderHomeRows();
  };
  const swap = () => {
    if (opened) return;
    opened = true;
    srcImg.style.viewTransitionName = "";
    drawer.classList.add("is-morph");
    openSheet(drawer);
    inner.querySelector("#drawerClose").focus({ preventScroll: true });
  };
  try {
    const vt = document.startViewTransition(swap);
    vt.finished.finally(() => {
      // is-morph stays until close, otherwise sheetUp restarts
      const art = inner.querySelector(".sheet-art img");
      if (art) art.style.viewTransitionName = "";
      syncHome();
    });
  } catch {
    swap();
    syncHome();
  }
  // never leave the sheet unopened if the transition cannot start
  setTimeout(() => {
    if (!opened) swap();
    syncHome();
  }, 500);
}

let drawerSource = null;

/* Close by button, backdrop or Escape morphs back into the cover when it is
   still on screen; drag-dismiss keeps its own slide-down. */
function requestCloseDrawer(){
  if (!drawer.open) return;
  const src = drawerSource && document.contains(drawerSource)
    ? drawerSource
    : document.querySelector(`[data-slug="${drawer.dataset.slug}"] img`);
  if (!onScreen(src) || !document.startViewTransition || reduceMotion){
    closeSheet(drawer);
    return;
  }
  const art = inner.querySelector(".sheet-art img");
  if (art) art.style.viewTransitionName = "bookArt";
  let closed = false;
  const swap = () => {
    if (closed) return;
    closed = true;
    closeSheet(drawer);
    src.style.viewTransitionName = "bookArt";
  };
  try {
    const vt = document.startViewTransition(swap);
    vt.finished.finally(() => {
      src.style.viewTransitionName = "";
      drawer.classList.remove("is-morph");
      const a = inner.querySelector(".sheet-art img");
      if (a) a.style.viewTransitionName = "";
    });
  } catch {
    swap();
  }
  setTimeout(() => { if (!closed) swap(); }, 500);
}

drawer.addEventListener("cancel", e => {
  e.preventDefault();
  requestCloseDrawer();
});

drawer.addEventListener("close", () => {
  if (!document.querySelector("dialog[open]")){
    root.classList.remove("has-modal");
    root.style.paddingInlineEnd = "";
  }
  drawer.classList.remove("is-dragging", "is-springing", "is-closing", "is-morph", "is-entering");
  drawer.style.removeProperty("--drag");
  drawer.style.removeProperty("--bd");
  const art = inner.querySelector(".sheet-art img");
  if (art) art.style.viewTransitionName = "";
});
drawer.addEventListener("click", e => {
  if (e.target === drawer) requestCloseDrawer();
});

/* Drag the grabber down to dismiss; release past 120px or with downward
   velocity, otherwise spring back. */
let sheetDrag = null;
inner.addEventListener("pointerdown", e => {
  if (!e.target.closest(".sheet-grab")) return;
  if (e.pointerType === "mouse" && e.button !== 0) return;
  sheetDrag = { pid: e.pointerId, x: e.clientX, y: e.clientY, lastY: e.clientY, lastT: performance.now(), dy: 0, v: 0, active: false };
  try { e.target.setPointerCapture(e.pointerId); } catch {}
});
inner.addEventListener("pointermove", e => {
  const d = sheetDrag;
  if (!d || e.pointerId !== d.pid) return;
  const total = e.clientY - d.y;
  if (!d.active){
    if (Math.abs(total) < 6 || Math.abs(total) <= Math.abs(e.clientX - d.x)) return;
    if (total <= 0) return;
    d.active = true;
    drawer.classList.remove("is-springing", "is-closing");
    drawer.classList.add("is-dragging");
  }
  e.preventDefault();
  const now = performance.now();
  d.v = (e.clientY - d.lastY) / Math.max(16, now - d.lastT);
  d.lastY = e.clientY;
  d.lastT = now;
  d.dy = total < 220 ? total : 220 + (total - 220) * .4;
  drawer.style.setProperty("--drag", d.dy + "px");
  drawer.style.setProperty("--bd", String(Math.max(.15, 1 - d.dy / 420)));
});
function endSheetDrag(e){
  const d = sheetDrag;
  if (!d || e.pointerId !== d.pid) return;
  sheetDrag = null;
  if (!d.active) return;
  const dismiss = d.dy > 140 || (d.dy > 70 && d.v > .9);
  if (dismiss && !reduceMotion){
    drawer.classList.remove("is-dragging");
    drawer.classList.add("is-closing");
    drawer.style.setProperty("--drag", (inner.offsetHeight + 24) + "px");
    drawer.style.setProperty("--bd", "0");
    setTimeout(() => closeSheet(drawer), 240);
  } else if (dismiss){
    closeSheet(drawer);
  } else {
    drawer.classList.remove("is-dragging");
    drawer.classList.add("is-springing");
    drawer.style.setProperty("--drag", "0px");
    drawer.style.setProperty("--bd", "1");
    setTimeout(() => {
      drawer.classList.remove("is-springing");
      drawer.style.removeProperty("--drag");
      drawer.style.removeProperty("--bd");
    }, 320);
  }
}
inner.addEventListener("pointerup", endSheetDrag);
inner.addEventListener("pointercancel", endSheetDrag);
/* ---------- shorts feed ---------- */
const shortsQuotes = [
  "He had nothing but a name, and even that the mountain tried to take.",
  "Every immortal was once someone who refused to stay on their knees.",
  "The sword does not remember who forged it. The hand does.",
  "She married an emperor and learned the throne was a cage with golden bars.",
  "Power is patient. It waits inside the quiet ones.",
  "The system offered him a second life. It did not say whose.",
  "They called it alchemy. He called it listening to the fire.",
  "The fox counted its tails like years, and each one had a story.",
  "A warlock trades everything he loves for one more page of the forbidden.",
  "The beast master spoke once, and the whole forest answered.",
  "Death came for him twice. The second time, he asked for tea.",
  "He was born an extra in someone else's story. Then he rewrote the ending.",
  "The vampire within him kept a ledger of every drop.",
  "Some paths to immortality begin with a marriage, not a sword.",
  "The hidden wife wore no crown, and outshone the court.",
  "The sword god remembered every life he had lost. That was the blade.",
  "She read the last page first. It said: you are not done.",
  "The emperor's favorite poison was silence. He drank it daily."
];
const shortsFeed = document.getElementById("shortsFeed");
const shortSlugs = books.map(b => b.slug).sort(() => Math.random() - 0.5);

function buildShort(slug, i){
  const b = bySlug[slug];
  const el = document.createElement("section");
  el.className = "short";
  el.dataset.slug = b.slug;
  el.setAttribute("aria-label", `${b.t} — story ${i + 1}`);
  el.style.setProperty("--aura", b.c);
  el.innerHTML = `
    <img class="short-bg" src="${C}${b.slug}.webp" alt="" loading="lazy" decoding="async" />
    <div class="short-shade" aria-hidden="true"></div>
    <div class="short-copy">
      <p class="short-kicker"><span class="short-idx">${String(i + 1).padStart(2, "0")}</span>Sample text · not an excerpt</p>
      <p class="short-quote">${shortsQuotes[i % shortsQuotes.length]}</p>
      <button class="short-book" data-act="info" aria-label="${b.t} by ${b.a} — open details">
        <span class="short-thumb"><img src="${C}${b.slug}.webp" alt="" loading="lazy" decoding="async" /></span>
        <span class="short-book-meta"><strong>${b.t}</strong><small>${b.a}</small></span>
        <span class="short-chev" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="m9 6 6 6-6 6" fill="none" stroke="currentColor" stroke-width="2"/></svg></span>
      </button>
      <p class="short-tags">${b.tags.join(" · ")}</p>
    </div>
    <div class="short-actions">
      <button class="short-act" data-act="save" aria-label="Save to library" aria-pressed="${savedSlugs.has(b.slug)}">
        <span class="short-act-ic"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 3.5h11A1.5 1.5 0 0 1 19 5v16l-7-4.6L5 21V5a1.5 1.5 0 0 1 1.5-1.5Z"/></svg></span>
        <span class="act-label">${savedSlugs.has(b.slug) ? "Saved" : "Save"}</span>
      </button>
      <button class="short-act" data-act="listen" aria-label="Play demo audio for ${b.t}">
        <span class="short-act-ic"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5-11-6.5Z" fill="currentColor" stroke="none"/></svg></span>
        <span class="act-label">Listen</span>
      </button>
    </div>`;

  el.querySelector('[data-act="save"]').addEventListener("click", () => toggleSaved(b.slug));
  el.querySelector('[data-act="listen"]').addEventListener("click", () => startDemo(b.slug, 1));
  el.querySelectorAll('[data-act="info"]').forEach(btn => btn.addEventListener("click", () => openDrawer(b)));
  if (savedSlugs.has(b.slug)) el.querySelector('[data-act="save"]').classList.add("is-saved");
  return el;
}

let currentShort = null, shortsBuilt = false;
function activateCurrentShort(){
  if (!shortsFeed.children.length) return;
  const mid = shortsFeed.scrollTop + shortsFeed.clientHeight / 2;
  let best = null, bestD = Infinity;
  shortsFeed.querySelectorAll(".short").forEach(s => {
    const c = s.offsetTop + s.offsetHeight / 2;
    const d = Math.abs(c - mid);
    if (d < bestD){ bestD = d; best = s; }
  });
  if (best && best !== currentShort){
    currentShort = best;
    shortsFeed.querySelectorAll(".short").forEach(s => s.classList.toggle("is-active", s === best));
    const pos = document.getElementById("shortPos");
    if (pos) pos.textContent = String([...shortsFeed.children].indexOf(best) + 1).padStart(2, "0");
  }
}

/* 19 full-viewport cards (each with a cover) cost real layout and memory, so
   they are built on the first visit to the feed, not at boot. */
function buildShorts(){
  if (shortsBuilt) return;
  shortsBuilt = true;
  shortSlugs.forEach((s, i) => shortsFeed.appendChild(buildShort(s, i)));
  shortsFeed.addEventListener("scroll", () => requestAnimationFrame(activateCurrentShort), { passive: true });
  const total = document.querySelector(".short-total");
  if (total) total.textContent = "/ " + shortSlugs.length;
}

document.getElementById("shortsShuffle").addEventListener("click", () => {
  buildShorts();
  const order = [...shortsFeed.querySelectorAll(".short")];
  order.sort(() => Math.random() - 0.5).forEach(s => shortsFeed.appendChild(s));
  shortsFeed.scrollTo({ top: 0 });
  currentShort = null;
  shortsFeed.querySelectorAll(".short").forEach(s => s.classList.remove("is-active"));
  requestAnimationFrame(activateCurrentShort);
});

/* double-tap a card to save it — the seal stamps where you tapped */
let lastTapT = 0, lastTapSlug = null;
shortsFeed.addEventListener("click", e => {
  if (e.target.closest("button")) return;
  const short = e.target.closest(".short");
  if (!short) return;
  const now = performance.now();
  const isDouble = now - lastTapT < 320 && lastTapSlug === short.dataset.slug;
  lastTapT = now;
  lastTapSlug = short.dataset.slug;
  if (!isDouble) return;
  lastTapT = 0;
  lastTapSlug = null;
  const b = bySlug[short.dataset.slug];
  if (!b) return;
  if (!savedSlugs.has(b.slug)) toggleSaved(b.slug);
  if (!reduceMotion) shortBurst(short, e.clientX, e.clientY);
});

function shortBurst(short, x, y){
  const r = short.getBoundingClientRect();
  const el = document.createElement("span");
  el.className = "tap-burst";
  el.setAttribute("aria-hidden", "true");
  el.style.left = (x - r.left) + "px";
  el.style.top = (y - r.top) + "px";
  el.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 3.5h11A1.5 1.5 0 0 1 19 5v16l-7-4.6L5 21V5a1.5 1.5 0 0 1 1.5-1.5Z"/></svg>`;
  short.appendChild(el);
  setTimeout(() => el.remove(), 720);
}

document.addEventListener("keydown", e => {
  if (!root.classList.contains("shorts-open")) return;
  if (drawer.open || searchOverlay.open) return;
  if (e.target.closest("input, textarea, select")) return;
  const down = e.key === "ArrowDown" || e.key === "j" || e.key === "J";
  const up = e.key === "ArrowUp" || e.key === "k" || e.key === "K";
  if (!down && !up) return;
  e.preventDefault();
  const short = currentShort || shortsFeed.querySelector(".short");
  const target = down ? short?.nextElementSibling : short?.previousElementSibling;
  if (target) target.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
});

/* ---------- boot ---------- */
buildHero();
buildChips();
renderGrid();
renderHomeRows();
restorePlayer();
setView(new URLSearchParams(location.search).get("view") === "shorts" ? "shorts" : "home");
// one orchestrated entrance: shelf, then chips (rAF is paused in hidden tabs)
if (document.hidden) themeRoot.classList.add("boot-in");
else requestAnimationFrame(() => requestAnimationFrame(() => themeRoot.classList.add("boot-in")));

/* ---------- installable app: offline shell ---------- */
if ("serviceWorker" in navigator && location.protocol.startsWith("http")){
  addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
}
