const C = "assets/covers/";

const books = [
  { slug:"renegade-immortal", t:"Renegade Immortal", a:"Er Gen", tags:["Xianxia","Adventure"] },
  { slug:"remarried-empress", t:"Remarried Empress", a:"Alpha Tart", tags:["Drama","Josei"] },
  { slug:"my-vampire-system", t:"My Vampire System", a:"Jksmanga", tags:["Action","Sci-fi"] },
  { slug:"hidden-marriage", t:"Hidden Marriage", a:"Jiong Jiong You Yao", tags:["Drama","Mature"] },
  { slug:"damn-reincarnation", t:"Damn Reincarnation", a:"Mogma", tags:["Fantasy","Action"] },
  { slug:"the-martial-unity", t:"The Martial Unity", a:"Lord_Streak", tags:["Martial Arts","Xuanhuan"] },
  { slug:"armipotent", t:"Armipotent", a:"HotIce", tags:["Action","Adventure"] },
  { slug:"master-of-none", t:"Master Of None", a:"1King_Rep1", tags:["Fantasy","Comedy"] },
  { slug:"the-god-eater", t:"The God Eater", a:"DMadLord", tags:["Sci-fi","Dark"] },
  { slug:"reborn-as-an-extra", t:"Reborn as an Extra", a:"Calm_Mountains", tags:["Action","School Life"] },
  { slug:"death-and-me", t:"Death… And Me", a:"Suiyan", tags:["Fantasy","Reincarnation"] },
  { slug:"the-first-legendary-beast-master", t:"The First Legendary Beast Master", a:"Aoki_Aku", tags:["Adventure","Beasts"] },
  { slug:"reincarnated-as-a-fox-with-system", t:"Reincarnated As a Fox With System", a:"Godadi", tags:["Fantasy","System"] },
  { slug:"warlock-of-the-magus-world", t:"Warlock of the Magus World", a:"Wen Chao Gong", tags:["Sci-fi","Cultivation"] },
  { slug:"the-knights-mysterious-maid", t:"The Knight's Mysterious Maid", a:"Violet_167", tags:["Romance","Historical"] },
  { slug:"sleeping-with-the-ceo", t:"Sleeping With The CEO", a:"cai_hong", tags:["Romance","Drama"] },
  { slug:"alchemy-emperor-of-the-divine-dao", t:"Alchemy Emperor of the Divine Dao", a:"Flying Alone", tags:["Xianxia","Alchemy"] },
  { slug:"path-to-immortality-begins-with-marriage", t:"Path to Immortality Begins With Marriage", a:"imakeussob", tags:["Xianxia","Romance"] },
  { slug:"reincarnation-of-the-strongest-sword-god", t:"Reincarnation of the Strongest Sword God", a:"Lucky Old Cat", tags:["Action","VRMMO"] }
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

const quickPickSlugs = ["my-vampire-system","damn-reincarnation","the-martial-unity","hidden-marriage","armipotent","master-of-none"];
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

const chevronIcon = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6" fill="none" stroke="currentColor" stroke-width="2"/></svg>`;

/* ---------- render: trending rail ---------- */
const trendRail = document.getElementById("trendRail");

// One whole-button card, reused by the trending rail, library and collections.
function bookCard(b){
  const card = document.createElement("button");
  card.type = "button";
  card.className = "book";
  card.setAttribute("aria-label", `${b.t} by ${b.a} — open details`);
  card.innerHTML = `
    <div class="book-cover">
      <img src="${C}${b.slug}.webp" alt="${b.t} cover" loading="lazy" width="480" height="640" />
      <span class="book-hover-play" aria-hidden="true">${chevronIcon}</span>
    </div>
    <div class="book-info">
      <p class="book-title">${b.t}</p>
      <p class="book-author">${b.a}</p>
    </div>`;
  card.addEventListener("click", () => openDrawer(b));
  return card;
}

function renderTrendRail(list){
  trendRail.innerHTML = "";
  list.forEach(b => trendRail.appendChild(bookCard(b)));
}
renderTrendRail(trending.map(s => bySlug[s]));

/* ---------- render: quick picks ---------- */
const quickPicks = document.getElementById("quickPicks");
quickPickSlugs.forEach(slug => {
  const b = bySlug[slug];
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "quick-pick";
  btn.innerHTML = `
    <img src="${C}${b.slug}.webp" alt="" loading="lazy" />
    <span class="quick-pick-copy"><strong>${b.t}</strong><small>${b.a}</small></span>
    ${chevronIcon}`;
  btn.addEventListener("click", () => openDrawer(b));
  quickPicks?.appendChild(btn);
});

/* ---------- render: explore the catalogue ---------- */
const catalogueGrid = document.getElementById("catalogueGrid");
books.forEach(b => catalogueGrid.appendChild(bookCard(b)));

/* ---------- render: genre rail ---------- */
function genreGroups(){
  const groups = new Map();
  books.forEach(b => {
    const tag = b.tags[0] || "Other";
    if (!groups.has(tag)) groups.set(tag, []);
    groups.get(tag).push(b);
  });
  return [...groups.entries()].sort((a, b) => b[1].length - a[1].length);
}
const genreRail = document.getElementById("genreRail");
const genreCount = document.getElementById("genreCount");
const genres = genreGroups();
if (genreCount) genreCount.textContent = `${genres.length} genres`;
genres.forEach(([tag, list]) => {
  if (!genreRail) return;
  const b = list[0];
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "genre";
  btn.setAttribute("aria-label", `${tag} — ${list.length} ${list.length === 1 ? "title" : "titles"}`);
  btn.innerHTML = `
    <img src="${C}${b.slug}.webp" alt="" loading="lazy" width="480" height="640" />
    <span class="genre-copy"><strong>${tag}</strong><small>${list.length} ${list.length === 1 ? "title" : "titles"}</small></span>`;
  btn.addEventListener("click", () => setView("collections"));
  genreRail.appendChild(btn);
});

/* ---------- native book details dialog ---------- */
const drawer = document.getElementById("drawer");
const inner = document.getElementById("drawerInner");

function openDrawer(b){
  if (!b) return;
  if (currentBook.slug !== b.slug) loadBook(b);
  drawer.dataset.slug = b.slug;
  // The player bar is not permanent chrome: with no recording connected it only
  // appears once someone actually picks a title to look at.
  const bar = document.getElementById("player");
  if (bar) bar.removeAttribute("hidden");
  const isSaved = savedSlugs.has(b.slug);
  const synopsis = synopses[b.slug] || `A ${b.tags.join(" / ")} web novel by ${b.a}. A full synopsis has not been added.`;
  inner.innerHTML = `
    <div class="drawer-top">
      <button class="icon-btn" id="drawerClose" aria-label="Close details" autofocus>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7L7 17"/></svg>
      </button>
    </div>
    <div class="drawer-hero">
      <div class="drawer-cover"><img src="${C}${b.slug}.webp" alt="${b.t} cover" /></div>
      <div>
        <p class="drawer-kicker">${b.tags.join(" · ")}</p>
        <h2 id="bookDetailTitle">${b.t}</h2>
        <p class="drawer-author">by ${b.a}</p>
      </div>
    </div>
    <div class="drawer-chips">${b.tags.map(t => `<span class="chip">${t}</span>`).join("")}</div>
    <p class="drawer-blurb">${synopsis}</p>
    <div class="drawer-actions">
      <button class="btn btn-primary" disabled>Audio unavailable</button>
      <button class="round-btn drawer-save ${isSaved ? "is-saved" : ""}" id="drawerSave" aria-label="${isSaved ? "Remove from library" : "Save to library"}" aria-pressed="${isSaved}">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4h12v17l-6-4-6 4V4Z"/></svg>
      </button>
    </div>
    <div class="drawer-sec">
      <h4>Sample chapters</h4>
      <p class="drawer-note">Recordings aren't connected yet.</p>
      <div class="chapter-list">
        ${chapters.map((c, i) => {
          const no = i + 1;
          const now = currentBook.slug === b.slug && currentChapterNo === no;
          return `
          <button class="chapter ${now ? "is-now" : ""}" data-chapter="${no}" data-chapter-name="${c}" aria-label="Select sample chapter ${no}: ${c}" ${now ? 'aria-current="true"' : ""}>
            <span class="chapter-no">${no}</span>
            <span class="chapter-name">${c}</span>
            <span class="chapter-dur">—</span>
          </button>`;
        }).join("")}
      </div>
    </div>`;

  inner.querySelector("#drawerClose").addEventListener("click", closeDrawer);
  inner.querySelector("#drawerSave").addEventListener("click", () => toggleSaved(b.slug));
  inner.querySelectorAll(".chapter").forEach(ch => {
    ch.addEventListener("click", () => loadChapter(b, +ch.dataset.chapter, ch.dataset.chapterName));
  });
  drawer.classList.add("open");
  if (!drawer.open) drawer.showModal();
  inner.querySelector("#drawerClose").focus();
}

function closeDrawer(){
  if (drawer.open) drawer.close();
}
drawer.addEventListener("close", () => {
  // Native Escape and the close button share cleanup; focus returns natively.
  if (!drawer.open) drawer.classList.remove("open");
  drawer.returnValue = "";
});
drawer.addEventListener("click", e => {
  if (e.target === drawer) closeDrawer();
});
document.addEventListener("keydown", e => {
  if (e.key !== "Escape" || drawer.open) return;
  const queue = document.getElementById("queuePop");
  if (queue && !queue.hidden){ toggleQueue(false); return; }
  if (searchPanel && !searchPanel.hidden) closeSearch();
});

document.querySelectorAll("[data-open-book]").forEach(btn => {
  btn.addEventListener("click", e => {
    e.preventDefault();
    openDrawer(bySlug[btn.dataset.openBook]);
  });
});

/* ---------- theme ---------- */
const root = document.body;
const metaTheme = document.getElementById("metaTheme");
const THEME_BAR = { light: "#f5f6f8", dark: "#000000" };
const stored = localStorage.getItem("sdabnovel-theme");
const paramTheme = new URLSearchParams(location.search).get("theme");
// explicit ?theme wins, then the saved choice, then the OS preference on first visit
const systemTheme = matchMedia("(prefers-color-scheme: dark)");
const hasParamTheme = paramTheme === "dark" || paramTheme === "light";
const startDark = hasParamTheme ? paramTheme === "dark" : stored ? stored === "dark" : systemTheme.matches;
if (startDark) root.classList.replace("theme-light", "theme-dark");
document.documentElement.style.colorScheme = startDark ? "dark" : "light";
metaTheme.content = THEME_BAR[startDark ? "dark" : "light"];
systemTheme.addEventListener("change", event => {
  if (!hasParamTheme && !localStorage.getItem("sdabnovel-theme")) setTheme(event.matches, false);
});

function setTheme(dark, persist = true){
  const docEl = document.documentElement;
  const apply = () => {
    root.classList.toggle("theme-dark", dark);
    root.classList.toggle("theme-light", !dark);
    docEl.style.colorScheme = dark ? "dark" : "light";
    metaTheme.content = THEME_BAR[dark ? "dark" : "light"];
    if (persist) localStorage.setItem("sdabnovel-theme", dark ? "dark" : "light");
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

/* ---------- selected book preview (no recordings connected) ---------- */
let currentBook = bySlug["renegade-immortal"];
let currentChapterNo = 1;
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
["playerToggle", "playerBack", "playerFwd"].forEach(id => {
  document.getElementById(id).disabled = true;
});

function paintSavedButtons(){
  const on = savedSlugs.has(currentBook.slug);
  const likeBtn = document.getElementById("playerLike");
  likeBtn.classList.toggle("is-liked", on);
  likeBtn.setAttribute("aria-pressed", String(on));
  likeBtn.setAttribute("aria-label", on ? "Remove from library" : "Save to library");
  const drawerSave = inner.querySelector("#drawerSave");
  if (drawerSave){
    const saved = savedSlugs.has(drawer.dataset.slug);
    drawerSave.classList.toggle("is-saved", saved);
    drawerSave.setAttribute("aria-pressed", String(saved));
    drawerSave.setAttribute("aria-label", saved ? "Remove from library" : "Save to library");
  }
  document.querySelectorAll(".short").forEach(s => {
    const saved = savedSlugs.has(s.dataset.slug);
    s.querySelectorAll('[data-act="like"], [data-act="bookmark"]').forEach(btn => {
      btn.classList.toggle("is-liked", saved);
      btn.setAttribute("aria-pressed", String(saved));
      btn.setAttribute("aria-label", saved ? "Remove from library" : "Save to library");
    });
  });
}
function toggleSaved(slug){
  if (!bySlug[slug]) return;
  if (savedSlugs.has(slug)) savedSlugs.delete(slug); else savedSlugs.add(slug);
  persistSaved();
  paintSavedButtons();
  if (document.getElementById("viewLibrary").classList.contains("is-active")) renderLibrary();
}

function paintSelectedChapter(){
  inner.querySelectorAll(".chapter").forEach(ch => {
    const now = drawer.dataset.slug === currentBook.slug && +ch.dataset.chapter === currentChapterNo;
    ch.classList.toggle("is-now", now);
    if (now) ch.setAttribute("aria-current", "true"); else ch.removeAttribute("aria-current");
  });
}
const playerSegments = document.getElementById("playerSegments");
const playerChapterNo = document.getElementById("playerChapterNo");
if (playerSegments) playerSegments.innerHTML = chapters.map(() => "<i></i>").join("");

const nowPlaying = document.getElementById("nowPlaying");
const nowArt = document.getElementById("nowArt");
const nowChapters = document.getElementById("nowChapters");
const nowStatus = document.getElementById("nowStatus");
nowChapters.innerHTML = chapters.map(() => "<i></i>").join("");

function paintPlayerChapter(){
  if (playerSegments){
    const segs = playerSegments.children;
    for (let i = 0; i < segs.length; i++){
      segs[i].classList.toggle("is-current", i + 1 === currentChapterNo);
    }
    if (playerChapterNo) playerChapterNo.textContent = `Chapter ${currentChapterNo} of ${chapters.length}`;
    playerSegments.parentElement.style.setProperty("--ch-progress", String(currentChapterNo / chapters.length));
  }
  const nsegs = nowChapters.children;
  for (let i = 0; i < nsegs.length; i++){
    nsegs[i].classList.toggle("is-current", i + 1 === currentChapterNo);
  }
  nowStatus.textContent = `Chapter ${currentChapterNo} of ${chapters.length} · no recording connected`;
}

function updatePreview(b, detail){
  document.getElementById("playerTitle").textContent = b.t;
  document.getElementById("playerAuthor").textContent = detail;
  const src = `${C}${b.slug}.webp`;
  const pc = document.getElementById("playerCover");
  pc.innerHTML = `<img src="${src}" alt="" />`;
  pc.classList.remove("swap");
  void pc.offsetWidth;
  pc.classList.add("swap");
  nowArt.innerHTML = `<img src="${src}" alt="${b.t} cover" />`;
  nowArt.style.setProperty("--now-art", `url("${src}")`);
  document.getElementById("nowTitle").textContent = b.t;
  document.getElementById("nowAuthor").textContent = detail;
  paintSavedButtons();
  paintSelectedChapter();
  paintPlayerChapter();
}
function loadBook(b){
  if (!b) return;
  currentBook = b;
  currentChapterNo = 1;
  updatePreview(b, b.a);
}
function loadChapter(b, no, name){
  if (!b || !Number.isInteger(no) || no < 1 || no > chapters.length) return;
  currentBook = b;
  currentChapterNo = no;
  updatePreview(b, `${b.a} · Sample chapter ${no} · ${name}`);
}
loadBook(currentBook);

/* ---------- rail scroll + keyboard ---------- */
document.querySelectorAll("[data-rail]").forEach(btn => {
  btn.addEventListener("click", () => {
    const rail = document.getElementById(btn.dataset.rail);
    rail.scrollBy({ left: (+btn.dataset.dir) * rail.clientWidth * 0.8, behavior: reduceMotion ? "auto" : "smooth" });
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
    b.tags.some(t => t.toLowerCase().includes(s))
  ).slice(0, 7);
}
function renderSearch(){
  const q = searchInput.value;
  searchHits = matchBooks(q);
  if (!q.trim()){ closeSearch(); return; }
  searchPanel.hidden = false;
  searchPanel.querySelector(".search-empty")?.remove();
  searchInput.removeAttribute("aria-activedescendant");
  searchResults.hidden = searchHits.length === 0;
  searchResults.innerHTML = "";
  if (searchHits.length){
    searchResults.innerHTML = searchHits.map((b, i) => `
      <button class="search-row" role="option" data-search="${b.slug}" id="searchOpt${i}" aria-selected="false">
        <span class="search-thumb"><img src="${C}${b.slug}.webp" alt="" /></span>
        <span class="search-main"><strong>${b.t}</strong><small>${b.a} · ${b.tags.join(", ")}</small></span>
      </button>`).join("");
  } else {
    const empty = document.createElement("p");
    empty.className = "search-empty";
    empty.setAttribute("role", "status");
    empty.textContent = `No books match “${q.trim()}”.`;
    searchPanel.appendChild(empty);
  }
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
  searchPanel.querySelector(".search-empty")?.remove();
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

/* browse titles: the former queue is a catalogue shortcut, not playback */
const queuePop = document.getElementById("queuePop");
const queueBtn = document.getElementById("queueBtn");
const queueList = document.getElementById("queueList");
queueBtn.setAttribute("aria-label", "Browse titles");
queuePop.setAttribute("aria-label", "Browse titles");
const queueHeading = queuePop.querySelector(".queue-head strong");
if (queueHeading) queueHeading.textContent = "Browse titles";
trending.forEach(slug => {
  const b = bySlug[slug];
  const row = document.createElement("button");
  row.className = "queue-row";
  row.innerHTML = `
    <span class="queue-thumb"><img src="${C}${b.slug}.webp" alt="" /></span>
    <span class="queue-main"><strong>${b.t}</strong><small>${b.a} · ${b.tags[0]}</small></span>
    <span class="queue-play" aria-hidden="true">${chevronIcon}</span>`;
  row.addEventListener("click", () => { openDrawer(b); toggleQueue(false); });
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

/* now-playing sheet: the expanded player. Same state as the bar, no new data. */
document.getElementById("playerOpen").addEventListener("click", () => nowPlaying.showModal());
document.getElementById("nowClose").addEventListener("click", () => nowPlaying.close());
document.getElementById("nowQueue").addEventListener("click", () => { nowPlaying.close(); toggleQueue(true); });
document.getElementById("nowOpenBook").addEventListener("click", () => { nowPlaying.close(); openDrawer(currentBook); });
nowPlaying.addEventListener("click", e => {
  if (e.target !== nowPlaying) return;
  const r = nowPlaying.getBoundingClientRect();
  const inside = e.clientX > r.left && e.clientX < r.right && e.clientY > r.top && e.clientY < r.bottom;
  if (!inside) nowPlaying.close();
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

/* catalogue: the first rows by default, "View all" reveals the rest */
const catalogueToggle = document.getElementById("catalogueToggle");
catalogueToggle.addEventListener("click", () => {
  const expanded = catalogueGrid.classList.toggle("is-expanded");
  catalogueGrid.classList.toggle("is-collapsed", !expanded);
  catalogueToggle.setAttribute("aria-expanded", String(expanded));
  catalogueToggle.firstChild.textContent = expanded ? "Show less " : "View all ";
});

/* ---------- views: home, shorts, library, collections ---------- */
const views = document.querySelectorAll(".view");
const viewBtns = document.querySelectorAll("[data-view-btn]");

function setView(name, opts = {}){
  if (![...views].some(v => v.dataset.view === name)) return;
  closeSearch();
  toggleQueue(false);
  searchInput.value = "";
  searchInput.closest(".nav-search").classList.remove("is-expanded");
  views.forEach(v => v.classList.toggle("is-active", v.dataset.view === name));
  document.querySelectorAll(".dock-item").forEach(btn => {
    const active = btn.dataset.viewBtn === name;
    btn.classList.toggle("is-active", active);
    if (active) btn.setAttribute("aria-current", "page"); else btn.removeAttribute("aria-current");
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
        <h3>Nothing saved yet</h3>
        <p>Open a story and press Save, from its details or from Shorts. Everything you save waits here.</p>
        <button class="btn btn-primary" data-view-btn="home">Browse books</button>
      </div>`;
    grid.querySelector("[data-view-btn]").addEventListener("click", () => setView("home"));
    return;
  }
  list.forEach(b => grid.appendChild(bookCard(b)));
}
function renderCollections(){
  const grid = document.getElementById("collectionsGrid");
  grid.innerHTML = "";
  genreGroups().forEach(([tag, list]) => {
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
  if (!pill) return;
  pill.hidden = !item;
  if (!item) return;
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
        <p class="short-kicker"><span class="short-idx">${String(i + 1).padStart(2, "0")}</span> Sample text · not an excerpt</p>
        <p class="short-quote">${shortsQuotes[i % shortsQuotes.length]}</p>
        <div class="short-book">
          <span class="short-thumb"><img src="${C}${b.slug}.webp" alt="" loading="lazy" /></span>
          <div class="short-book-meta">
            <p class="short-title">${b.t}</p>
            <p class="short-author">${b.a}</p>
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
      <button class="short-act" data-act="listen" aria-label="Audio unavailable for ${b.t}" disabled>
        <span class="short-act-ic"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5-11-6.5Z" fill="currentColor" stroke="none"/></svg></span>
        No audio
      </button>
      <button class="short-act" data-act="details" aria-label="Open details">
        <span class="short-act-ic"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5M12 7.8v.2"/></svg></span>
        Info
      </button>
    </div>`;

  el.querySelectorAll('[data-act="like"], [data-act="bookmark"]').forEach(btn => {
    btn.classList.toggle("is-liked", savedSlugs.has(b.slug));
    btn.setAttribute("aria-label", savedSlugs.has(b.slug) ? "Remove from library" : "Save to library");
    btn.addEventListener("click", () => toggleSaved(b.slug));
  });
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
  if (drawer.open) return;
  setView("home");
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
setView(new URLSearchParams(location.search).get("view") === "shorts" ? "shorts" : "home", { keepScroll: true });

/* initial dock pill position (was only updated on resize/view change) */
moveDockPill();


/* ---------- installable app: offline shell ---------- */
if ("serviceWorker" in navigator && location.protocol.startsWith("http")){
  addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
}
