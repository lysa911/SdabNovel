const C = "assets/covers/";

const books = [
  { slug:"renegade-immortal", t:"Renegade Immortal", a:"Er Gen", n:"Lin Wei", tags:["Xianxia","Adventure"], hrs:"34h 12m" },
  { slug:"remarried-empress", t:"Remarried Empress", a:"Alpha Tart", n:"Sora Elin", tags:["Drama","Josei"], hrs:"18h 40m" },
  { slug:"my-vampire-system", t:"My Vampire System", a:"Jksmanga", n:"Dorian Kade", tags:["Action","Sci-fi"], hrs:"61h 05m" },
  { slug:"hidden-marriage", t:"Hidden Marriage", a:"Jiong Jiong You Yao", n:"Mei Lin", tags:["Drama","Mature"], hrs:"44h 18m" },
  { slug:"damn-reincarnation", t:"Damn Reincarnation", a:"Mogma", n:"Tobias March", tags:["Fantasy","Action"], hrs:"12h 22m" },
  { slug:"the-martial-unity", t:"The Martial Unity", a:"Lord_Streak", n:"Kai Normann", tags:["Martial Arts","Xuanhuan"], hrs:"70h 40m" },
  { slug:"armipotent", t:"Armipotent", a:"HotIce", n:"Rafael Soto", tags:["Action","Adventure"], hrs:"58h 10m" },
  { slug:"master-of-none", t:"Master Of None", a:"1King_Rep1", n:"Ivo Brandt", tags:["Fantasy","Comedy"], hrs:"66h 24m" },
  { slug:"the-god-eater", t:"The God Eater", a:"DMadLord", n:"Hana Sørensen", tags:["Sci-fi","Dark"], hrs:"40h 02m" },
  { slug:"reborn-as-an-extra", t:"Reborn as an Extra", a:"Calm_Mountains", n:"Kai Normann", tags:["Action","School Life"], hrs:"21h 55m" },
  { slug:"death-and-me", t:"Death… And Me", a:"Suiyan", n:"Amir Fadel", tags:["Fantasy","Reincarnation"], hrs:"63h 12m" },
  { slug:"the-first-legendary-beast-master", t:"The First Legendary Beast Master", a:"Aoki_Aku", n:"Ruth Ackerly", tags:["Adventure","Beasts"], hrs:"55h 30m" },
  { slug:"reincarnated-as-a-fox-with-system", t:"Reincarnated As a Fox With System", a:"Godadi", n:"Priya Raman", tags:["Fantasy","System"], hrs:"30h 48m" },
  { slug:"warlock-of-the-magus-world", t:"Warlock of the Magus World", a:"Wen Chao Gong", n:"Tobias March", tags:["Sci-fi","Cultivation"], hrs:"33h 16m" },
  { slug:"the-knights-mysterious-maid", t:"The Knight's Mysterious Maid", a:"Violet_167", n:"Sora Elin", tags:["Romance","Historical"], hrs:"14h 05m" },
  { slug:"sleeping-with-the-ceo", t:"Sleeping With The CEO", a:"cai_hong", n:"Mei Lin", tags:["Romance","Drama"], hrs:"11h 30m" },
  { slug:"alchemy-emperor-of-the-divine-dao", t:"Alchemy Emperor of the Divine Dao", a:"Flying Alone", n:"Lin Wei", tags:["Xianxia","Alchemy"], hrs:"80h 44m" },
  { slug:"path-to-immortality-begins-with-marriage", t:"Path to Immortality Begins With Marriage", a:"imakeussob", n:"Chidi Eze", tags:["Xianxia","Romance"], hrs:"9h 58m" },
  { slug:"reincarnation-of-the-strongest-sword-god", t:"Reincarnation of the Strongest Sword God", a:"Lucky Old Cat", n:"Ivo Brandt", tags:["Action","VRMMO"], hrs:"72h 00m" }
];

const bySlug = Object.fromEntries(books.map(b => [b.slug, b]));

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

const trending = ["renegade-immortal","my-vampire-system","remarried-empress","hidden-marriage","damn-reincarnation","the-martial-unity","armipotent","master-of-none"];

const updates = [
  { slug:"the-martial-unity", ch:"Chapter 3388 · Destroyed Balance", time:"2h" },
  { slug:"death-and-me", ch:"Chapter 2634 · No Control", time:"3h" },
  { slug:"reborn-as-an-extra", ch:"Chapter 928 · Road to New Heights", time:"5h" },
  { slug:"the-god-eater", ch:"Chapter 1527 · Black Sun Prevailed", time:"8h" },
  { slug:"armipotent", ch:"Chapter 2341 · I'm Not Trapped With You", time:"11h" },
  { slug:"master-of-none", ch:"Chapter 3092 · Purer Races", time:"14h" },
  { slug:"reincarnated-as-a-fox-with-system", ch:"Chapter 1229 · High-Speed Boat", time:"18h" },
  { slug:"the-first-legendary-beast-master", ch:"Chapter 2163 · Protection Under Stress", time:"21h" }
];

const narrators = [
  { name:"Lin Wei", role:"Xianxia · 40 titles", c:"#6c3f5e" },
  { name:"Sora Elin", role:"Romance · 32 titles", c:"#b4552f" },
  { name:"Tobias March", role:"Fantasy · 28 titles", c:"#1f2a44" },
  { name:"Mei Lin", role:"Drama · 24 titles", c:"#123a3a" },
  { name:"Kai Normann", role:"Action · 21 titles", c:"#3c5741" },
  { name:"Priya Raman", role:"System · 19 titles", c:"#2b1f3d" },
  { name:"Hana Sørensen", role:"Sci-fi · 17 titles", c:"#8a6b2f" }
];

const chapters = [
  "The Boy Who Would Not Die","A Debt of Rice and Blood","The First Taste of Qi","Mount Hua's Hidden Gate",
  "A Letter From the Capital","The Price of Silence","Sword Beneath Snow","Ten Years in a Breath",
  "The Long Way Home","Ash of the Old Sect","A Name Spoken Twice","What the River Remembers",
  "The Heavens Look Away","The Long Way Home","Two Kinds of Mercy","A Debt Repaid"
];

const playIcon = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5-11-6.5Z" fill="currentColor" stroke="none"/></svg>`;

/* ---------- render: trending rail ---------- */
const trendRail = document.getElementById("trendRail");
const railNotice = document.getElementById("railNotice");

// one book card, reused by the trending rail, narrator filter, library and collections
function bookCard(b){
  const card = document.createElement("button");
  card.className = "book";
  card.setAttribute("aria-label", `${b.t} by ${b.a} — open details`);
  card.innerHTML = `
    <div class="book-cover">
      <img src="${C}${b.slug}.webp" alt="${b.t} cover" loading="lazy" width="480" height="640" />
      <span class="book-hover-play">${playIcon}</span>
    </div>
    <div class="book-info">
      <p class="book-title">${b.t}</p>
      <p class="book-author">${b.a}</p>
    </div>
    <span class="book-play" data-play="${b.slug}" role="button" tabindex="0" aria-label="Play ${b.t}">${playIcon}</span>`;
  card.addEventListener("click", () => openDrawer(b));
  const pb = card.querySelector(".book-play");
  pb.addEventListener("click", e => { e.stopPropagation(); loadBook(b); });
  pb.addEventListener("keydown", e => {
    if (e.key === "Enter" || e.key === " "){ e.preventDefault(); e.stopPropagation(); loadBook(b); }
  });
  return card;
}

function renderTrendRail(list){
  trendRail.innerHTML = "";
  list.forEach(b => trendRail.appendChild(bookCard(b)));
}

function filterRailByNarrator(name){
  const list = books.filter(b => b.n === name);
  renderTrendRail(list);
  if (railNotice){
    railNotice.hidden = false;
    railNotice.innerHTML = `<span class="rail-notice-label">Narrated by <strong>${name}</strong> · ${list.length} titles</span>
      <button class="rail-notice-clear" id="railNoticeClear">Show trending</button>`;
    railNotice.querySelector("#railNoticeClear").addEventListener("click", clearRailFilter);
  }
  document.getElementById("trending-sec")?.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
}
function clearRailFilter(){
  renderTrendRail(trending.map(s => bySlug[s]));
  if (railNotice){ railNotice.hidden = true; railNotice.innerHTML = ""; }
}
renderTrendRail(trending.map(s => bySlug[s]));

/* ---------- render: feature moment ---------- */
document.querySelectorAll("[data-play-book]").forEach(btn => {
  if (btn.closest("#player") || btn.closest(".drawer")) return;
  btn.addEventListener("click", () => loadBook(bySlug[btn.dataset.playBook]));
});

/* ---------- render: updates ---------- */
const upd = document.getElementById("updates");
updates.forEach((u, i) => {
  const b = bySlug[u.slug];
  const row = document.createElement("button");
  row.className = "update-row";
  row.innerHTML = `
    <span class="update-idx">${i + 1}</span>
    <span class="update-thumb"><img src="${C}${b.slug}.webp" alt="" loading="lazy" />
      <span class="update-play">${playIcon}</span>
    </span>
    <span class="update-main"><strong>${b.t}</strong><span>${u.ch}</span></span>
    <span class="update-time">${u.time}</span>`;
  row.addEventListener("click", () => openDrawer(b));
  upd.appendChild(row);
});

/* ---------- render: narrators ---------- */
const narr = document.getElementById("narrators");
narrators.forEach(n => {
  const el = document.createElement("button");
  el.className = "narrator";
  el.setAttribute("aria-label", `${n.name} — ${n.role}. View their books.`);
  el.innerHTML = `
    <span class="narrator-avatar" style="background:${n.c}">${n.name[0]}</span>
    <span><strong>${n.name}</strong><small>${n.role}</small></span>`;
  el.addEventListener("click", () => openNarrator(n));
  narr.appendChild(el);
});

/* ---------- drawer ---------- */
const drawer = document.getElementById("drawer");
const scrim = document.getElementById("drawerScrim");
const inner = document.getElementById("drawerInner");

function openDrawer(b){
  const isSaved = savedSlugs.has(b.slug);
  inner.innerHTML = `
    <div class="drawer-top">
      <button class="icon-btn" id="drawerClose" aria-label="Close details">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>
      </button>
    </div>
    <div class="drawer-hero">
      <div class="drawer-cover"><img src="${C}${b.slug}.webp" alt="${b.t} cover" /></div>
      <div>
        <p class="drawer-kicker">${b.tags[0]} · ${b.hrs}</p>
        <h2>${b.t}</h2>
        <p class="drawer-author">by ${b.a} · narrated by ${b.n}</p>
      </div>
    </div>
    <div class="drawer-chips">${b.tags.map(t => `<span class="chip">${t}</span>`).join("")}</div>
    <p class="drawer-blurb">A long-running web novel brought to audio — full chapters, one narrator, no abridging.</p>
    <div class="drawer-actions">
      <button class="btn btn-primary" data-play-book="${b.slug}">Play book</button>
      <button class="round-btn drawer-save ${isSaved ? "is-saved" : ""}" id="drawerSave" aria-label="${isSaved ? "Remove from library" : "Save to library"}" aria-pressed="${isSaved}">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4h12v17l-6-4-6 4V4Z"/></svg>
      </button>
    </div>
    <div class="drawer-sec">
      <h4>Chapters · newest first</h4>
      <div class="chapter-list">
        ${chapters.map((c, i) => {
          const no = chapters.length - i;
          const now = currentBook.slug === b.slug && currentChapterNo === no;
          return `
          <button class="chapter ${now ? "is-now" : ""}" data-chapter="${no}" data-chapter-name="${c}" ${now ? 'aria-current="true"' : ""}>
            <span class="chapter-no">${no}</span>
            <span class="chapter-name">${c}</span>
            <span class="chapter-dur">${(18 + (i % 5) * 3)}m</span>
          </button>`;
        }).join("")}
      </div>
    </div>`;

  inner.querySelector("#drawerClose").addEventListener("click", closeDrawer);
  inner.querySelectorAll("[data-play-book]").forEach(btn => {
    btn.addEventListener("click", () => { loadBook(bySlug[btn.dataset.playBook]); closeDrawer(); });
  });
  inner.querySelector("#drawerSave").addEventListener("click", () => toggleSaved(b.slug, inner.querySelector("#drawerSave")));
  inner.querySelectorAll(".chapter").forEach(ch => {
    ch.addEventListener("click", () => loadChapter(b, +ch.dataset.chapter, ch.dataset.chapterName));
  });
  drawer.classList.add("open");
  drawer.setAttribute("aria-hidden", "false");
  scrim.hidden = false;
  requestAnimationFrame(() => scrim.classList.add("show"));
  document.body.style.overflow = "hidden";
}

function openNarrator(n){
  const list = books.filter(b => b.n === n.name);
  inner.innerHTML = `
    <div class="drawer-top">
      <button class="icon-btn" id="drawerClose" aria-label="Close details">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>
      </button>
    </div>
    <div class="narrator-head">
      <span class="narrator-avatar" style="background:${n.c}">${n.name[0]}</span>
      <div>
        <p class="drawer-kicker">Narrator</p>
        <h2>${n.name}</h2>
        <p class="drawer-author">${n.role}</p>
      </div>
    </div>
    <div class="drawer-sec">
      <h4>${list.length} titles in this demo</h4>
      <div class="narrator-books">
        ${list.map(b => `
          <button class="narrator-book" data-narrator-book="${b.slug}">
            <span class="narrator-book-cover"><img src="${C}${b.slug}.webp" alt="" /></span>
            <span><strong>${b.t}</strong><small>${b.a} · ${b.hrs}</small></span>
          </button>`).join("")}
      </div>
    </div>`;

  inner.querySelector("#drawerClose").addEventListener("click", closeDrawer);
  inner.querySelectorAll("[data-narrator-book]").forEach(btn => {
    btn.addEventListener("click", () => openDrawer(bySlug[btn.dataset.narratorBook]));
  });
  drawer.classList.add("open");
  drawer.setAttribute("aria-hidden", "false");
  scrim.hidden = false;
  requestAnimationFrame(() => scrim.classList.add("show"));
  document.body.style.overflow = "hidden";
}
function closeDrawer(){
  drawer.classList.remove("open");
  drawer.setAttribute("aria-hidden", "true");
  scrim.classList.remove("show");
  document.body.style.overflow = "";
  setTimeout(() => { scrim.hidden = true; }, 350);
}
scrim.addEventListener("click", closeDrawer);
document.addEventListener("keydown", e => {
  if (e.key !== "Escape") return;
  const queue = document.getElementById("queuePop");
  if (queue && !queue.hidden){ toggleQueue(false); return; }
  if (searchPanel && !searchPanel.hidden){ closeSearch(); return; }
  closeDrawer();
});

document.querySelectorAll("[data-open-book]").forEach(btn => {
  btn.addEventListener("click", e => {
    e.preventDefault();
    openDrawer(bySlug[btn.dataset.openBook]);
  });
});

/* ---------- theme ---------- */
const root = document.body;
const stored = localStorage.getItem("sdabnovel-theme");
const paramTheme = new URLSearchParams(location.search).get("theme");
// explicit ?theme wins, then the saved choice, then the OS preference on first visit
const prefersDark = matchMedia("(prefers-color-scheme: dark)").matches;
const startDark = paramTheme === "dark" || paramTheme === "light"
  ? paramTheme === "dark"
  : stored ? stored === "dark" : prefersDark;
if (startDark) root.classList.replace("theme-light", "theme-dark");

function setTheme(dark){
  const docEl = document.documentElement;
  const apply = () => {
    root.classList.toggle("theme-dark", dark);
    root.classList.toggle("theme-light", !dark);
    localStorage.setItem("sdabnovel-theme", dark ? "dark" : "light");
  };
  if (document.startViewTransition && !reduceMotion){
    docEl.classList.add("theme-switching");
    const vt = document.startViewTransition(apply);
    vt.finished.finally(() => docEl.classList.remove("theme-switching"));
  } else {
    docEl.classList.add("theme-switching");
    apply();
    setTimeout(() => docEl.classList.remove("theme-switching"), 500);
  }
}
document.getElementById("themeToggle").addEventListener("click", () => {
  setTheme(!root.classList.contains("theme-dark"));
});

/* ---------- player ---------- */
let playing = false, pct = 62;
let currentBook = bySlug["renegade-immortal"];
let currentChapterNo = 1;
let totalSec = parseHrs(currentBook.hrs);
const CHAPTERS_PER_BOOK = 16;
const toggle = document.getElementById("playerToggle");
const fill = document.getElementById("playerSliderFill");
const knob = document.getElementById("playerSliderKnob");
const slider = document.getElementById("playerSlider");
const elapsed = document.getElementById("playerElapsed");
const totalEl = document.getElementById("playerTotal");
const heroBar = document.getElementById("heroBarFill");
const heroPct = document.getElementById("heroPct");
const heroPlay = document.getElementById("heroPlay");
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

function parseHrs(hrs){
  const m = /(\d+)h\s*(\d+)m/.exec(hrs || "");
  return m ? (+m[1]) * 3600 + (+m[2]) * 60 : 34 * 3600 + 12 * 60;
}

function fmt(sec){
  sec = Math.max(0, Math.round(sec));
  const h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60);
  return h ? `${h}:${String(m).padStart(2,"0")}` : `${m}m`;
}
function paint(){
  const p = Math.min(100, Math.max(0, pct));
  fill.style.width = p + "%";
  knob.style.left = p + "%";
  slider.setAttribute("aria-valuenow", Math.round(p));
  slider.setAttribute("aria-valuetext", `${Math.round(p)}% · ${fmt(totalSec * p / 100)} elapsed`);
  elapsed.textContent = fmt(totalSec * p / 100);
  totalEl.textContent = fmt(totalSec);
  if (heroBar) heroBar.style.width = p + "%";
  if (heroPct) heroPct.textContent = `${Math.round(p)}% complete`;
}

let timer = null;
function setPlaying(on){
  playing = on;
  toggle.classList.toggle("is-playing", on);
  toggle.setAttribute("aria-label", on ? "Pause" : "Play");
  heroPlay.textContent = on ? "Pause" : "Listen now";
  heroPlay.setAttribute("aria-pressed", String(on));
  clearInterval(timer);
  if (on) timer = setInterval(() => {
    pct += 0.02;
    if (pct >= 100){ pct = 100; setPlaying(false); }
    paint();
  }, 200);
}
toggle.addEventListener("click", () => setPlaying(!playing));
heroPlay.addEventListener("click", () => setPlaying(!playing));
heroPlay.setAttribute("aria-pressed", "false");
setPlaying(false);

slider.addEventListener("click", e => {
  const r = slider.getBoundingClientRect();
  pct = Math.min(100, Math.max(0, ((e.clientX - r.left) / r.width) * 100));
  paint();
});
slider.addEventListener("keydown", e => {
  if (e.key === "ArrowRight"){ pct = Math.min(100, pct + 2); paint(); }
  if (e.key === "ArrowLeft"){ pct = Math.max(0, pct - 2); paint(); }
});
function stepChapter(dir){
  const step = 100 / CHAPTERS_PER_BOOK;
  const target = (Math.floor(pct / step) + dir) * step;
  pct = Math.min(100, Math.max(0, target));
  paint();
}
document.getElementById("playerFwd").addEventListener("click", () => stepChapter(1));
document.getElementById("playerBack").addEventListener("click", () => stepChapter(-1));

function paintSavedButtons(){
  const on = savedSlugs.has(currentBook.slug);
  const likeBtn = document.getElementById("playerLike");
  likeBtn.classList.toggle("is-liked", on);
  likeBtn.setAttribute("aria-pressed", String(on));
  likeBtn.setAttribute("aria-label", on ? "Remove from library" : "Save to library");
  document.querySelectorAll(".short").forEach(s => {
    if (s.dataset.slug !== currentBook.slug) return;
    s.querySelectorAll('[data-act="like"], [data-act="bookmark"]').forEach(b => {
      b.classList.toggle("is-liked", on);
      if (b.hasAttribute("aria-pressed")) b.setAttribute("aria-pressed", String(on));
    });
  });
}
function toggleSaved(slug, btn){
  if (savedSlugs.has(slug)) savedSlugs.delete(slug); else savedSlugs.add(slug);
  persistSaved();
  if (btn){
    const on = savedSlugs.has(slug);
    btn.classList.toggle("is-saved", on);
    btn.setAttribute("aria-pressed", String(on));
    btn.setAttribute("aria-label", on ? "Remove from library" : "Save to library");
  }
  paintSavedButtons();
  if (document.getElementById("viewLibrary").classList.contains("is-active")) renderLibrary();
}

function loadBook(b){
  currentBook = b;
  currentChapterNo = 1;
  totalSec = parseHrs(b.hrs);
  pct = 0;
  document.getElementById("playerTitle").textContent = b.t;
  document.getElementById("playerAuthor").textContent = `${b.a} · ${b.n}`;
  const pc = document.getElementById("playerCover");
  pc.innerHTML = `<img src="${C}${b.slug}.webp" alt="" />`;
  pc.classList.remove("swap");
  void pc.offsetWidth;
  pc.classList.add("swap");
  paintSavedButtons();
  paint();
  setPlaying(true);
}
function loadChapter(b, no, name){
  currentBook = b;
  currentChapterNo = no;
  totalSec = parseHrs(b.hrs);
  pct = ((CHAPTERS_PER_BOOK - no) / CHAPTERS_PER_BOOK) * 100;
  document.getElementById("playerTitle").textContent = b.t;
  document.getElementById("playerAuthor").textContent = `${b.a} · Ch. ${no} · ${name}`;
  const pc = document.getElementById("playerCover");
  pc.innerHTML = `<img src="${C}${b.slug}.webp" alt="" />`;
  paintSavedButtons();
  paint();
  setPlaying(true);
  inner.querySelectorAll(".chapter").forEach(ch => {
    const now = +ch.dataset.chapter === no;
    ch.classList.toggle("is-now", now);
    if (now) ch.setAttribute("aria-current", "true"); else ch.removeAttribute("aria-current");
  });
}
document.getElementById("playerCover").innerHTML = `<img src="${C}renegade-immortal.webp" alt="" />`;
paint();
paintSavedButtons();

/* ---------- rail scroll + keyboard ---------- */
document.querySelectorAll("[data-rail]").forEach(btn => {
  btn.addEventListener("click", () => {
    const rail = document.getElementById(btn.dataset.rail);
    rail.scrollBy({ left: (+btn.dataset.dir) * rail.clientWidth * 0.8, behavior: "smooth" });
  });
});
/* ---------- search: live filtering ---------- */
const searchInput = document.getElementById("searchInput");
const searchPanel = document.getElementById("searchPanel");
const searchResults = document.getElementById("searchResults");
let searchHits = [];

function matchBooks(q){
  const s = q.trim().toLowerCase();
  if (!s) return [];
  return books.filter(b =>
    b.t.toLowerCase().includes(s) ||
    b.a.toLowerCase().includes(s) ||
    b.n.toLowerCase().includes(s) ||
    b.tags.some(t => t.toLowerCase().includes(s))
  ).slice(0, 7);
}
function renderSearch(){
  const q = searchInput.value;
  searchHits = matchBooks(q);
  if (!q.trim()){ searchPanel.hidden = true; searchResults.innerHTML = ""; return; }
  searchPanel.hidden = false;
  searchResults.innerHTML = searchHits.length
    ? searchHits.map((b, i) => `
      <button class="search-row" role="option" data-search="${b.slug}" id="searchOpt${i}" aria-selected="false">
        <span class="search-thumb"><img src="${C}${b.slug}.webp" alt="" /></span>
        <span class="search-main"><strong>${b.t}</strong><small>${b.a} · ${b.n} · ${b.tags.join(", ")}</small></span>
        <span class="search-hrs">${b.hrs}</span>
      </button>`).join("")
    : `<p class="search-empty">No books match “${q.trim()}”.</p>`;
  searchResults.querySelectorAll("[data-search]").forEach((row, i) => {
    row.addEventListener("click", () => { openDrawer(bySlug[row.dataset.search]); closeSearch(); });
    row.addEventListener("mouseenter", () => highlightSearch(i));
  });
  searchInput.setAttribute("aria-expanded", "true");
}
function highlightSearch(i){
  const rows = searchResults.querySelectorAll("[data-search]");
  rows.forEach((r, j) => {
    const on = j === i;
    r.classList.toggle("is-hl", on);
    r.setAttribute("aria-selected", String(on));
    if (on) searchInput.setAttribute("aria-activedescendant", r.id);
  });
}
function closeSearch(){
  searchPanel.hidden = true;
  searchResults.innerHTML = "";
  searchInput.setAttribute("aria-expanded", "false");
  searchInput.removeAttribute("aria-activedescendant");
}
searchInput.addEventListener("input", renderSearch);
searchInput.addEventListener("keydown", e => {
  if (e.key === "Escape"){ searchInput.value = ""; closeSearch(); searchInput.blur(); return; }
  const rows = [...searchResults.querySelectorAll("[data-search]")];
  if (!rows.length) return;
  const cur = rows.findIndex(r => r.classList.contains("is-hl"));
  if (e.key === "ArrowDown"){ e.preventDefault(); highlightSearch((cur + 1) % rows.length); }
  else if (e.key === "ArrowUp"){ e.preventDefault(); highlightSearch((cur - 1 + rows.length) % rows.length); }
  else if (e.key === "Enter"){
    e.preventDefault();
    const pick = rows[Math.max(0, cur)];
    openDrawer(bySlug[pick.dataset.search]);
    closeSearch();
  }
});
document.addEventListener("click", e => {
  if (searchPanel.hidden) return;
  if (e.target.closest(".nav-search") || e.target.closest("#searchPanel")) return;
  closeSearch();
});
document.addEventListener("keydown", e => {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k"){
    e.preventDefault();
    focusSearch();
  }
});

/* ---------- motion: reveal + hero tilt ---------- */
const revealEls = document.querySelectorAll(".reveal");
if ("IntersectionObserver" in window){
  const io = new IntersectionObserver(entries => {
    entries.forEach(en => {
      if (en.isIntersecting){ en.target.classList.add("in"); io.unobserve(en.target); }
    });
  }, { rootMargin: "0px 0px -8% 0px", threshold: 0.12 });
  revealEls.forEach(el => io.observe(el));
  // Safety: never leave content hidden if the observer can't fire (print, odd viewports).
  setTimeout(() => revealEls.forEach(el => el.classList.add("in")), 2500);
} else {
  revealEls.forEach(el => el.classList.add("in"));
}

/* hero tilt */
const heroArt = document.getElementById("heroArt");
const heroCover = heroArt?.querySelector(".hero-cover");
if (heroArt && heroCover){
  heroArt.addEventListener("pointermove", e => {
    const r = heroArt.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5;
    const y = (e.clientY - r.top) / r.height - 0.5;
    heroCover.style.transform = `rotateY(${x * 12}deg) rotateX(${-y * 12}deg) translateZ(0)`;
  });
  heroArt.addEventListener("pointerleave", () => { heroCover.style.transform = ""; });
}

/* ---------- motion utilities ---------- */
/* count-up numbers */
function countUp(el){
  const target = parseFloat(el.dataset.count);
  const dec = +(el.dataset.dec || 0);
  if (reduceMotion || isNaN(target)) return;
  const dur = 1100, t0 = performance.now();
  const fmtN = v => dec ? v.toFixed(dec) : Math.round(v).toLocaleString("en-US");
  function step(now){
    const k = Math.min(1, (now - t0) / dur);
    const eased = 1 - Math.pow(1 - k, 3);
    el.textContent = fmtN(target * eased);
    if (k < 1) requestAnimationFrame(step);
  }
  el.textContent = fmtN(0);
  requestAnimationFrame(step);
}
const countEls = document.querySelectorAll("[data-count]");
if ("IntersectionObserver" in window){
  const cio = new IntersectionObserver(es => es.forEach(e => {
    if (e.isIntersecting){ countUp(e.target); cio.unobserve(e.target); }
  }), { threshold: .5 });
  countEls.forEach(el => cio.observe(el));
} else countEls.forEach(countUp);

/* hero cover parallax on scroll */
const heroStage = document.querySelector(".hero-stage");
if (heroStage && !reduceMotion){
  let ticking = false;
  const onScroll = () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      const y = Math.min(window.scrollY, 600);
      heroStage.style.setProperty("--parallax", (y * 0.06).toFixed(1));
      ticking = false;
    });
  };
  window.addEventListener("scroll", onScroll, { passive:true });
}

/* kick the hero entrance (double rAF so the initial state paints first) */
requestAnimationFrame(() => requestAnimationFrame(() => {
  document.documentElement.classList.add("hero-in");
}));
/* rAF is paused in hidden tabs; never leave the hero un-choreographed */
setTimeout(() => document.documentElement.classList.add("hero-in"), 400);

/* like button: same persisted set as the drawer's save */
document.getElementById("playerLike").addEventListener("click", () => toggleSaved(currentBook.slug));

/* volume: mute toggle + clickable/keyboard track */
const volMute = document.getElementById("volMute");
const volTrack = document.getElementById("volTrack");
const volFill = document.getElementById("volFill");
let volume = 70, lastVolume = 70;
function paintVolume(){
  volFill.style.width = volume + "%";
  volTrack.setAttribute("aria-valuenow", volume);
  const muted = volume === 0;
  volMute.setAttribute("aria-pressed", String(muted));
  volMute.setAttribute("aria-label", muted ? "Unmute" : "Mute");
  volMute.classList.toggle("is-muted", muted);
}
volMute.addEventListener("click", () => {
  if (volume === 0){ volume = lastVolume || 70; }
  else { lastVolume = volume; volume = 0; }
  paintVolume();
});
volTrack.addEventListener("click", e => {
  const r = volTrack.getBoundingClientRect();
  volume = Math.round(Math.min(100, Math.max(0, (e.clientX - r.left) / r.width * 100)));
  if (volume > 0) lastVolume = volume;
  paintVolume();
});
volTrack.addEventListener("keydown", e => {
  const step = 5;
  if (e.key === "ArrowRight" || e.key === "ArrowUp"){ volume = Math.min(100, volume + step); }
  else if (e.key === "ArrowLeft" || e.key === "ArrowDown"){ volume = Math.max(0, volume - step); }
  else if (e.key === "Home"){ volume = 0; }
  else if (e.key === "End"){ volume = 100; }
  else return;
  e.preventDefault();
  if (volume > 0) lastVolume = volume;
  paintVolume();
});
paintVolume();

/* queue: trending books, click to play */
const queuePop = document.getElementById("queuePop");
const queueBtn = document.getElementById("queueBtn");
const queueList = document.getElementById("queueList");
trending.forEach(slug => {
  const b = bySlug[slug];
  const row = document.createElement("button");
  row.className = "queue-row";
  row.innerHTML = `
    <span class="queue-thumb"><img src="${C}${b.slug}.webp" alt="" /></span>
    <span class="queue-main"><strong>${b.t}</strong><small>${b.a} · ${b.hrs}</small></span>
    <span class="queue-play">${playIcon}</span>`;
  row.addEventListener("click", () => { loadBook(b); toggleQueue(false); });
  queueList.appendChild(row);
});
function toggleQueue(open){
  queuePop.hidden = !open;
  queueBtn.setAttribute("aria-expanded", String(open));
}
queueBtn.addEventListener("click", () => toggleQueue(queuePop.hidden));
document.addEventListener("click", e => {
  if (queuePop.hidden) return;
  if (e.target.closest("#queuePop") || e.target.closest("#queueBtn")) return;
  toggleQueue(false);
});

/* toast for demo-only links */
let toastEl = null, toastTimer = null;
function showToast(msg){
  if (!toastEl){
    toastEl = document.createElement("div");
    toastEl.className = "toast";
    toastEl.setAttribute("role", "status");
    toastEl.setAttribute("aria-live", "polite");
    document.body.appendChild(toastEl);
  }
  toastEl.textContent = msg;
  toastEl.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove("show"), 2600);
}
document.querySelectorAll("[data-toast]").forEach(a => {
  a.addEventListener("click", e => { e.preventDefault(); showToast(a.dataset.toast); });
});
document.getElementById("accountBtn")?.addEventListener("click", () => showToast("Signed in as SL · demo account"));

/* footer / brand links: switch view, then optionally scroll to a section */
document.querySelectorAll("[data-goto]").forEach(a => {
  a.addEventListener("click", e => {
    e.preventDefault();
    const view = a.dataset.goto;
    setView(view, { keepScroll: !!a.dataset.scroll });
    const target = a.dataset.scroll && document.getElementById(a.dataset.scroll);
    if (target) requestAnimationFrame(() => target.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" }));
  });
});

/* updates: first 4 by default, "View all" toggles the rest */
const updatesToggle = document.getElementById("updatesToggle");
const updList = document.getElementById("updates");
updList.classList.add("is-collapsed");
updatesToggle.addEventListener("click", () => {
  const expanded = updList.classList.toggle("is-expanded");
  updList.classList.toggle("is-collapsed", !expanded);
  updatesToggle.setAttribute("aria-expanded", String(expanded));
  updatesToggle.firstChild.textContent = expanded ? "Show less " : "View all ";
});

/* ---------- views: home ⇄ shorts ---------- */
const views = document.querySelectorAll(".view");
const viewBtns = document.querySelectorAll("[data-view-btn]");

function setView(name, opts = {}){
  views.forEach(v => v.classList.toggle("is-active", v.dataset.view === name));
  viewBtns.forEach(b => b.classList.toggle("is-active", b.dataset.viewBtn === name && b.classList.contains("nav-link")));
  // the dock has no "library" item; keep Home lit while browsing other page views
  document.querySelectorAll(".dock-item").forEach(d => {
    d.classList.toggle("is-active", d.dataset.viewBtn === name || (name !== "shorts" && d.dataset.viewBtn === "home" && !document.querySelector(`.dock-item[data-view-btn="${name}"]`)));
  });
  document.querySelector(".view-shorts")?.classList.toggle("is-active", name === "shorts");
  document.body.classList.toggle("shorts-open", name === "shorts");
  if (name === "shorts"){
    // wait for the view to be laid out before measuring the centred card
    requestAnimationFrame(() => activateCurrentShort());
  }
  if (name === "library") renderLibrary();
  if (name === "collections") renderCollections();
  if (!opts.keepScroll && name !== "shorts") window.scrollTo(0, 0);
  moveDockPill();
}
viewBtns.forEach(b => b.addEventListener("click", () => setView(b.dataset.viewBtn)));

/* ---------- library + collections views ---------- */
function renderLibrary(){
  const grid = document.getElementById("libraryGrid");
  const list = books.filter(b => savedSlugs.has(b.slug));
  grid.innerHTML = "";
  if (!list.length){
    grid.innerHTML = `
      <div class="library-empty">
        <p>Nothing saved yet. Tap the bookmark on any book, or like a track in the player.</p>
        <button class="btn btn-primary" data-view-btn="home">Browse books</button>
      </div>`;
    grid.querySelector("[data-view-btn]").addEventListener("click", () => setView("home"));
    return;
  }
  list.forEach(b => grid.appendChild(bookCard(b)));
}
function renderCollections(){
  const grid = document.getElementById("collectionsGrid");
  const groups = new Map();
  books.forEach(b => {
    const tag = b.tags[0] || "Other";
    if (!groups.has(tag)) groups.set(tag, []);
    groups.get(tag).push(b);
  });
  grid.innerHTML = "";
  [...groups.entries()].sort((a, b) => b[1].length - a[1].length).forEach(([tag, list]) => {
    const sec = document.createElement("section");
    sec.className = "coll-group";
    sec.innerHTML = `<div class="coll-head"><h3>${tag}</h3><span>${list.length} ${list.length === 1 ? "title" : "titles"}</span></div>`;
    const rail = document.createElement("div");
    rail.className = "book-grid";
    list.forEach(b => rail.appendChild(bookCard(b)));
    sec.appendChild(rail);
    grid.appendChild(sec);
  });
}

/* dock sliding pill */
function moveDockPill(){
  const pill = document.getElementById("dockPill");
  const item = document.querySelector(".dock-item.is-active");
  if (!pill || !item) return;
  pill.style.width = item.offsetWidth + "px";
  pill.style.transform = `translateX(${item.offsetLeft}px)`;
}
window.addEventListener("resize", moveDockPill);
window.addEventListener("load", moveDockPill);
document.fonts?.ready.then(moveDockPill);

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
  el.style.setProperty("--sb", "#0c0c0e");
  el.innerHTML = `
    <div class="short-bg" aria-hidden="true"><img src="${C}${b.slug}.webp" alt="" loading="lazy" /></div>
    <div class="short-shade" aria-hidden="true"></div>
    <div class="short-inner">
      <div class="short-copy">
        <p class="short-kicker"><span class="short-idx">${String(i + 1).padStart(2, "0")}</span> SdabNovel · For you</p>
        <p class="short-quote">${shortsQuotes[i % shortsQuotes.length]}</p>
        <div class="short-book">
          <span class="short-thumb"><img src="${C}${b.slug}.webp" alt="" loading="lazy" /></span>
          <div class="short-book-meta">
            <p class="short-title">${b.t}</p>
            <p class="short-author">${b.a} · ${b.hrs}</p>
            <div class="short-chips">${b.tags.map(t => `<span>${t}</span>`).join("")}</div>
          </div>
        </div>
      </div>
      <div class="short-cover-stage">
        <div class="short-cover"><img src="${C}${b.slug}.webp" alt="${b.t} cover" loading="lazy" /></div>
      </div>
    </div>
    <div class="short-actions">
      <button class="short-act" data-act="like" aria-label="Like" aria-pressed="${savedSlugs.has(b.slug)}">
        <span class="short-act-ic"><svg viewBox="0 0 24 24"><path d="M12 20.3 4.9 13.2a4.6 4.6 0 0 1 0-6.5 4.6 4.6 0 0 1 6.5 0l.6.6.6-.6a4.6 4.6 0 0 1 6.5 0 4.6 4.6 0 0 1 0 6.5L12 20.3Z"/></svg></span>
        Like
      </button>
      <button class="short-act" data-act="bookmark" aria-label="Save" aria-pressed="${savedSlugs.has(b.slug)}">
        <span class="short-act-ic"><svg viewBox="0 0 24 24"><path d="M6 4h12v17l-6-4-6 4V4Z"/></svg></span>
        Save
      </button>
      <button class="short-act" data-act="listen" aria-label="Listen to ${b.t}">
        <span class="short-act-ic"><svg viewBox="0 0 24 24"><path d="M8 5.5v13l11-6.5-11-6.5Z" fill="currentColor" stroke="none"/></svg></span>
        Listen
      </button>
      <button class="short-act" data-act="details" aria-label="Open details">
        <span class="short-act-ic"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5M12 7.8v.2"/></svg></span>
        Info
      </button>
    </div>`;

  el.querySelectorAll('[data-act="like"], [data-act="bookmark"]').forEach(btn => {
    btn.classList.toggle("is-liked", savedSlugs.has(b.slug));
    btn.addEventListener("click", () => toggleSaved(b.slug, btn));
  });
  el.querySelector('[data-act="listen"]').addEventListener("click", () => loadBook(b));
  el.querySelector('[data-act="details"]').addEventListener("click", () => openDrawer(b));
  return el;
}

if (shortsFeed){
  shortSlugs.forEach((s, i) => shortsFeed.appendChild(buildShort(s, i)));

  let currentShort = null;
  function activateCurrentShort(){
    if (!shortsFeed) return;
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
    }
  }
  shortsFeed.addEventListener("scroll", () => requestAnimationFrame(activateCurrentShort), { passive: true });
  requestAnimationFrame(activateCurrentShort);
  setTimeout(activateCurrentShort, 60);

  document.getElementById("shortsShuffle")?.addEventListener("click", () => {
    const order = [...shortsFeed.querySelectorAll(".short")];
    order.sort(() => Math.random() - 0.5).forEach(s => shortsFeed.appendChild(s));
    shortsFeed.scrollTo({ top: 0 });
    currentShort = null;
    shortsFeed.querySelectorAll(".short").forEach(s => s.classList.remove("is-active"));
    requestAnimationFrame(activateCurrentShort);
  });

  /* keyboard navigation while the feed is open */
  document.addEventListener("keydown", e => {
    if (!document.body.classList.contains("shorts-open")) return;
    if (drawer.classList.contains("open")) return;
    if (e.target.closest("input, textarea, select")) return;
    const down = e.key === "ArrowDown" || e.key === "j" || e.key === "J";
    const up = e.key === "ArrowUp" || e.key === "k" || e.key === "K";
    if (!down && !up) return;
    e.preventDefault();
    const short = currentShort || shortsFeed.querySelector(".short");
    const target = down ? short?.nextElementSibling : short?.previousElementSibling;
    if (target) target.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
  });
}

/* mobile search shortcut: the field is hidden on small screens, so reveal it first */
function focusSearch(){
  if (!document.getElementById("viewShorts").classList.contains("is-active")) setView("home");
  const wrap = document.querySelector(".nav-search");
  const input = document.getElementById("searchInput");
  if (!wrap || !input) return;
  wrap.classList.add("is-expanded");
  input.focus();
  input.select();
  if (!wrap.dataset.boundHide){
    wrap.dataset.boundHide = "1";
    input.addEventListener("blur", () => {
      input.value === "" && wrap.classList.remove("is-expanded");
    });
  }
}
document.getElementById("searchBtn")?.addEventListener("click", focusSearch);
document.getElementById("dockSearch")?.addEventListener("click", focusSearch);

/* deep link: ?view=shorts (after everything it depends on exists) */
if (new URLSearchParams(location.search).get("view") === "shorts") setView("shorts");

/* initial dock pill position (was only updated on resize/view change) */
moveDockPill();
