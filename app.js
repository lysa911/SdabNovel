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

const synopses = {
  "renegade-immortal": "A boy with mediocre talent claws his way onto the path of immortality.",
  "remarried-empress": "Navier was the perfect empress. The Emperor wanted a wife, not a colleague — and so began the slow, deliberate unraveling.",
  "my-vampire-system": "Everyone gains a vampire-like system at sixteen. Quinn gets the weakest one — and makes it terrifying.",
  "hidden-marriage": "A stay-at-home mother returns to the spotlight, hiding the father of her children from the entire entertainment industry.",
  "damn-reincarnation": "A demon king, killed at the height of his power, wakes in a body barely able to hold a blade — and trains it into a legend.",
  "the-martial-unity": "A young fighter is reborn into a world where martial arts rule everything and experience is the only currency of survival.",
  "armipotent": "A soldier thrown into a doomed second life picks the one path the world forgot — and gets the last laugh.",
  "master-of-none": "Rein solves other people's impossible quests for a price, and every price is paid in full.",
  "the-god-eater": "In a world devoured by gods, one boy is born to bite back.",
  "death-and-me": "Reincarnated as twins with a system built for two, death is the only thing they cannot outrun.",
  "the-first-legendary-beast-master": "Eusebio awakens the power to command beasts in a world that hunts them — and the first legend answers his call.",
  "reincarnated-as-a-fox-with-system": "A man dies and wakes as a fox in a world where only humans get stronger — until his system says otherwise.",
  "warlock-of-the-magus-world": "A scientist's mind in a cruel magus world treats power as an experiment and every rival as a variable.",
  "the-knights-mysterious-maid": "A knight returns from war to find a maid who knows more about his estate than he does.",
  "sleeping-with-the-ceo": "One reckless contract, one ruthless CEO, and a deal that was never supposed to become a life.",
  "alchemy-emperor-of-the-divine-dao": "An alchemy emperor reborn in the body of a discarded heir turns pills into a kingdom.",
  "path-to-immortality-begins-with-marriage": "In a world where cultivation demands a partner, the weakest candidate proposes to the strongest enemy.",
  "reincarnation-of-the-strongest-sword-god": "The game that ruled a generation shuts down — and its greatest player wakes up ten years in the past."
};

const chapters = [
  "The Boy Who Would Not Die","A Debt of Rice and Blood","The First Taste of Qi","Mount Hua's Hidden Gate",
  "A Letter From the Capital","The Price of Silence","Sword Beneath Snow","Ten Years in a Breath",
  "The Long Way Home","Ash of the Old Sect","A Name Spoken Twice","What the River Remembers",
  "The Heavens Look Away","The Long Way Home","Two Kinds of Mercy","A Debt Repaid"
];

const MOTION_KEY = "sdabnovel-motion";
function readMotionPref(){
  try { return localStorage.getItem(MOTION_KEY) === "reduce"; } catch { return false; }
}
const systemReduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
let reduceMotion = systemReduce || readMotionPref();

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
const THEME_BAR = { light: "#f5efe4", dark: "#0c0a09" };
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
    themeRoot.classList.add("theme-vt");
    const vt = document.startViewTransition(apply);
    vt.finished.finally(() => themeRoot.classList.remove("theme-vt"));
    setTimeout(() => themeRoot.classList.remove("theme-vt"), 1200);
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
/* ---------- shared state ---------- */
let currentView = "home";
const viewScroll = { home: 0, library: 0 };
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

/* dialogs are history-aware: browser/Android back (and the iOS edge swipe)
   dismisses the top surface instead of leaving the app */
const modalStack = [];
let modalSession = false;
let suppressPop = false;
let endSessionTimer = 0;

function openSheet(dialog, opener){
  clearTimeout(dialog.__closeTimer);
  dialog.classList.remove("is-closing");
  if (!dialog.open) dialog.showModal();
  if (!root.classList.contains("has-modal")){
    if (sbw > 0) root.style.paddingInlineEnd = sbw + "px";
    root.classList.add("has-modal");
  }
  if (!modalStack.includes(dialog)) modalStack.push(dialog);
  clearTimeout(endSessionTimer);
  if (!modalSession){
    modalSession = true;
    history.pushState({ sdabModal: 1 }, "");
  }
}
function closeSheet(dialog){
  const inStack = modalStack.indexOf(dialog);
  if (inStack >= 0) modalStack.splice(inStack, 1);
  if (dialog.open) dialog.close();
  if (!document.querySelector("dialog[open]")){
    root.classList.remove("has-modal");
    root.style.paddingInlineEnd = "";
  }
  if (!modalStack.length && modalSession){
    // defer the history pop a tick so close-then-open (menu → sheet) reuses
    // the same entry instead of racing a traversal
    clearTimeout(endSessionTimer);
    endSessionTimer = setTimeout(() => {
      if (modalStack.length || !modalSession) return;
      suppressPop = true;
      history.back();
      setTimeout(() => { suppressPop = false; }, 500);
    }, 0);
  }
}
function hardCloseDialog(dialog){
  dialog.__closeTimer = clearTimeout(dialog.__closeTimer);
  dialog.classList.remove("is-dragging", "is-springing", "is-closing");
  dialog.style.removeProperty("--drag");
  dialog.style.removeProperty("--bd");
  if (dialog === np){
    np.style.removeProperty("--npdrag");
    np.style.removeProperty("--npprog");
  }
  if (dialog === drawer) resetSheetOffset();
  if (dialog.open) dialog.close();
  if (!document.querySelector("dialog[open]")){
    root.classList.remove("has-modal");
    root.style.paddingInlineEnd = "";
  }
}
window.addEventListener("popstate", () => {
  if (suppressPop){
    suppressPop = false;
    modalSession = false;
    return;
  }
  const top = modalStack.pop();
  if (!top){
    modalSession = false;
    return;
  }
  hardCloseDialog(top);
  if (modalStack.length){
    // more sheets are stacked under this one: leave a fresh checkpoint entry
    history.pushState({ sdabModal: 1 }, "");
    modalSession = true;
  } else {
    modalSession = false;
  }
});
function animateClose(dialog, ms = 240){
  if (!dialog.open) return;
  if (reduceMotion){ closeSheet(dialog); return; }
  dialog.classList.add("is-closing");
  clearTimeout(dialog.__closeTimer);
  dialog.__closeTimer = setTimeout(() => closeSheet(dialog), ms);
}

/* ---------- views + dock ---------- */
const views = document.querySelectorAll(".view");
function setView(name){
  if (!VIEW_TITLES.hasOwnProperty(name)) name = "home";
  const prev = currentView;
  const prevY = window.scrollY; // read before hiding the old view clamps it
  currentView = name;
  views.forEach(v => v.classList.toggle("is-active", v.dataset.view === name));
  root.classList.toggle("view-home", name === "home");
  barTitle.textContent = VIEW_TITLES[name] || "";
  document.querySelectorAll(".dock-item").forEach(btn => {
    const active = btn.dataset.viewBtn === name;
    btn.classList.toggle("is-active", active);
    if (active) btn.setAttribute("aria-current", "page"); else btn.removeAttribute("aria-current");
    if (active && prev !== name) navigator.vibrate?.(8);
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
  // tabs remember where you were, as on iOS — instant, never smooth
  if (prev !== name && prev in viewScroll) viewScroll[prev] = prevY;
  if (name !== "shorts") window.scrollTo({ top: viewScroll[name] || 0, behavior: "instant" });
  paintTitle();
}
document.querySelectorAll("[data-view-btn]").forEach(b => b.addEventListener("click", () => {
  // tapping the active tab again returns to the top, as on iOS
  if (b.dataset.viewBtn === currentView){
    navigator.vibrate?.(6);
    window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" });
    return;
  }
  setView(b.dataset.viewBtn);
}));

/* ---------- pull to refresh (home) ---------- */
const workspace = document.querySelector(".workspace");
const ptrEl = document.getElementById("ptr");
const PTR_MAX = 96;
const PTR_TRIGGER = 68;
let ptrPull = null;

function ptrClear(){
  ptrPull = null;
  workspace.classList.remove("is-pulling");
  workspace.style.transform = "";
  ptrEl.style.removeProperty("--ptr-o");
  ptrEl.style.removeProperty("--ptr-r");
  ptrEl.classList.remove("is-refreshing");
}
document.getElementById("mainContent").addEventListener("touchstart", e => {
  if (currentView !== "home" || window.scrollY > 0 || e.touches.length !== 1) return;
  if (document.querySelector("dialog[open]")) return;
  ptrPull = { y: e.touches[0].clientY, dy: 0 };
}, { passive: true });
window.addEventListener("touchmove", e => {
  if (!ptrPull) return;
  const dy = e.touches[0].clientY - ptrPull.y;
  if (dy <= 0){ if (!ptrPull.dy) ptrPull = null; return; }
  ptrPull.dy = dy;
  const pull = Math.min(PTR_MAX, dy * .55);
  workspace.classList.add("is-pulling");
  workspace.style.transform = `translateY(${pull.toFixed(1)}px)`;
  ptrEl.style.setProperty("--ptr-o", Math.min(1, dy / 70).toFixed(2));
  ptrEl.style.setProperty("--ptr-r", Math.min(180, dy * 2.4).toFixed(0));
}, { passive: true });
window.addEventListener("touchend", () => {
  if (!ptrPull) return;
  const dy = ptrPull.dy;
  ptrPull = null;
  workspace.classList.remove("is-pulling");
  if (dy >= PTR_TRIGGER){
    ptrEl.classList.add("is-refreshing");
    workspace.style.transform = "translateY(58px)";
    const wait = reduceMotion ? 80 : 650;
    setTimeout(() => {
      buildDiscovery();
      renderGrid();
      showToast("Up to date");
      workspace.style.transform = "";
      setTimeout(() => {
        ptrEl.classList.remove("is-refreshing");
        ptrEl.style.removeProperty("--ptr-o");
        ptrEl.style.removeProperty("--ptr-r");
      }, 380);
    }, wait);
  } else {
    ptrClear();
  }
}, { passive: true });
window.addEventListener("touchcancel", () => { if (ptrPull) ptrClear(); }, { passive: true });

/* the bar title takes over once the large title scrolls under the bar */
const appBar = document.getElementById("appBar");
function paintTitle(){
  const large = document.querySelector(".view.is-active .large-title");
  if (!large){ themeRoot.classList.add("title-inline"); return; }
  themeRoot.classList.toggle("title-inline", large.getBoundingClientRect().bottom <= appBar.getBoundingClientRect().bottom + 4);
}
let scrollTick = false;
window.addEventListener("scroll", () => {
  if (scrollTick) return;
  scrollTick = true;
  requestAnimationFrame(() => {
    document.documentElement.classList.toggle("is-scrolled", window.scrollY > 28);
    paintTitle();
    scrollTick = false;
  });
}, { passive: true });
window.addEventListener("resize", () => {
  paintTitle();
  syncThumb();
  updateRailFade();
});

/* ---------- genre browse: framed tab strip + column grid ---------- */
const genreRail = document.getElementById("genreTabs");
const genrePanel = document.getElementById("genrePanel");
const genreHead = document.querySelector(".genre-sec .sec-head");
const gridEl = document.getElementById("bookGrid");
const gridCount = document.getElementById("gridCount");
let activeTag = null;

function topTags(n){
  const counts = new Map();
  books.forEach(b => b.tags.forEach(t => counts.set(t, (counts.get(t) || 0) + 1)));
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, n).map(e => e[0]);
}

function genreBooks(tag){ return books.filter(b => b.tags.includes(tag)); }

/* one glyph per top genre; the long tail falls back to a bookmark */
const GENRE_ICONS = {
  Action: '<path d="M13 3 5 14h6l-1 7 8-11h-6z"/>',
  Fantasy: '<path d="M12 3l1.9 5.6L19.5 10l-5.6 1.4L12 17l-1.9-5.6L4.5 10l5.6-1.4z"/><path d="M18.4 15.6l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7z"/>',
  Adventure: '<circle cx="12" cy="12" r="8.5"/><path d="M15.2 8.8l-2 4.4-4.4 2 2-4.4z"/>',
  Drama: '<path d="M4 6h16v6a8 8 0 0 1-16 0z"/><path d="M9 10.4h.01M15 10.4h.01"/><path d="M9.5 13.6q2.5 2.4 5 0"/>',
  Romance: '<path d="M12 20s-6.5-4.2-8.4-8A4.9 4.9 0 0 1 12 7.6 4.9 4.9 0 0 1 20.4 12c-1.9 3.8-8.4 8-8.4 8z"/>',
  "Sci-fi": '<circle cx="12" cy="12" r="4.4"/><ellipse cx="12" cy="12" rx="9.2" ry="3.4" transform="rotate(-22 12 12)"/>',
  Xianxia: '<circle cx="12" cy="12" r="8.5"/><path d="M12 3.5a4.25 4.25 0 0 1 0 8.5 4.25 4.25 0 0 0 0 8.5"/><path d="M12 7.7h.01M12 16.3h.01"/>'
};
const GENRE_ICON_DEFAULT = '<path d="M6 4h12v16l-6-4-6 4z"/>';

function genreIcon(tag){
  return `<span class="genre-ic" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${GENRE_ICONS[tag] || GENRE_ICON_DEFAULT}</svg></span>`;
}
function genreAura(tag){
  const list = genreBooks(tag);
  return list.length ? list[0].c : "#2e2e6b";
}
function genreCountText(n){ return n === 1 ? "1 book" : n + " books"; }

function genreTab(tag, onPick){
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "genre-tab";
  btn.dataset.tag = tag || "";
  btn.setAttribute("aria-pressed", String((tag || null) === activeTag));
  btn.setAttribute("aria-label", tag ? `${tag}, ${genreCountText(genreBooks(tag).length)}` : `All books, ${genreCountText(books.length)}`);
  const label = document.createElement("span");
  label.textContent = tag || "All books";
  btn.appendChild(label);
  btn.addEventListener("click", onPick);
  return btn;
}

function genreRow(tag, onPick){
  const row = document.createElement("button");
  row.type = "button";
  row.className = "genre-row";
  row.dataset.tag = tag;
  row.style.setProperty("--aura", genreAura(tag));
  row.setAttribute("aria-pressed", String(tag === activeTag));
  row.innerHTML = `
    ${genreIcon(tag)}
    <span class="genre-name"></span>
    <span class="genre-tail"><span class="genre-count">${genreCountText(genreBooks(tag).length)}</span><svg class="genre-chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></span>`;
  row.querySelector(".genre-name").textContent = tag;
  row.addEventListener("click", onPick);
  return row;
}

function updateRailFade(){
  genrePanel.classList.toggle("is-end", genreRail.scrollLeft + genreRail.clientWidth >= genreRail.scrollWidth - 2);
}

/* scroll the row itself: scrollIntoView also moves the page and fights the
   finger when the row is mid-swipe. Keep 12px clearance so the picked segment
   never parks under the panel's edge fade. */
function revealTab(on){
  const box = genreRail.getBoundingClientRect();
  const cell = on.getBoundingClientRect();
  const pad = Math.max(parseFloat(getComputedStyle(genreRail).paddingInlineStart) || 0, 12);
  let left = genreRail.scrollLeft;
  if (cell.left < box.left + pad) left -= box.left + pad - cell.left;
  else if (cell.right > box.right - pad) left += cell.right - (box.right - pad);
  if (left === genreRail.scrollLeft) return;
  genreRail.scrollTo({ left, behavior: reduceMotion ? "auto" : "smooth" });
}

/* the raised thumb follows the selected cell; it rides the scroller, so it scrolls with the row */
const genreThumb = document.createElement("span");
genreThumb.className = "genre-thumb";
genreThumb.setAttribute("aria-hidden", "true");

function syncThumb(){
  const on = genreRail.querySelector('.genre-tab[aria-pressed="true"]');
  if (!on) return;
  const cell = on.getBoundingClientRect();
  if (!cell.width) return;
  const rail = genreRail.getBoundingClientRect();
  genreThumb.style.inlineSize = cell.width + "px";
  genreThumb.style.transform = `translateX(${cell.left - rail.left + genreRail.scrollLeft}px)`;
}

/* a genre picked in the All-genres sheet joins the strip, right after All books */
function ensureTab(tag){
  if (!tag || genreRail.querySelector(`.genre-tab[data-tag="${tag}"]`)) return;
  const first = genreRail.querySelector(".genre-tab");
  genreRail.insertBefore(genreTab(tag, () => setGenre(tag === activeTag ? null : tag)), first ? first.nextSibling : null);
}

function buildGenreTabs(){
  genreRail.innerHTML = "";
  genreRail.appendChild(genreThumb);
  genreRail.appendChild(genreTab("", () => setGenre(null)));
  topTags(7).forEach(tag => {
    genreRail.appendChild(genreTab(tag, () => setGenre(tag === activeTag ? null : tag)));
  });
  genreRail.addEventListener("scroll", updateRailFade, { passive: true });
  updateRailFade();
  syncThumb();
}

function setGenre(tag){
  activeTag = tag;
  ensureTab(tag);
  document.querySelectorAll(".genre-tab[data-tag], .genre-row[data-tag]").forEach(el => {
    el.setAttribute("aria-pressed", String((el.dataset.tag || null) === activeTag));
  });
  syncThumb();
  renderGrid();
  const on = genreRail.querySelector('.genre-tab[aria-pressed="true"]');
  if (on) revealTab(on);
}

/* home top: the search field opens the Search overlay */
const homeSearchBtn = document.getElementById("homeSearch");
homeSearchBtn.addEventListener("click", () => openSearch());

/* ---------- featured banner: a compact, rotating shelf of wide cards ---------- */
const featured = ["renegade-immortal", "my-vampire-system", "remarried-empress", "hidden-marriage", "the-god-eater"];
const bannerTrack = document.getElementById("bannerTrack");
const bannerDots = document.getElementById("bannerDots");
let bannerIdx = 0;
let bannerTick = false;
let bannerStopped = false;
let bannerTimerId = 0;

function stopBanner(){
  bannerStopped = true;
  clearInterval(bannerTimerId);
}

function bannerStep(){
  const cards = bannerTrack.children;
  if (cards.length > 1) return cards[1].offsetLeft - cards[0].offsetLeft;
  return cards[0] ? cards[0].offsetWidth + 40 : 0;
}

function syncBannerDots(){
  [...bannerDots.children].forEach((dot, i) => {
    const on = i === bannerIdx;
    dot.classList.toggle("is-on", on);
    if (on) dot.setAttribute("aria-current", "true"); else dot.removeAttribute("aria-current");
  });
}

function goBanner(i, smooth){
  const n = bannerTrack.children.length;
  if (!n) return;
  bannerIdx = ((i % n) + n) % n;
  bannerTick = true;
  bannerTrack.scrollTo({ left: bannerIdx * bannerStep(), behavior: smooth && !reduceMotion ? "smooth" : "auto" });
  syncBannerDots();
  clearTimeout(goBanner.t);
  goBanner.t = setTimeout(() => { bannerTick = false; }, smooth && !reduceMotion ? 650 : 60);
}

function buildBanner(){
  bannerTrack.innerHTML = "";
  bannerDots.innerHTML = "";
  featured.map(s => bySlug[s]).filter(Boolean).forEach((b, i) => {
    const s = sampleStats(b);
    const card = document.createElement("article");
    card.className = "banner-card";
    card.style.setProperty("--aura", b.c);
    card.dataset.slug = b.slug;
    card.innerHTML = `
      <span class="banner-bg" aria-hidden="true"><img src="${C}${b.slug}.webp" alt="" loading="lazy" decoding="async" /></span>
      <span class="banner-shade" aria-hidden="true"></span>
      <span class="banner-art"><img src="${C}${b.slug}.webp" alt="" loading="lazy" decoding="async" width="480" height="640" /></span>
      <span class="banner-copy">
        <span class="banner-kicker">${b.tags[0]} · ${b.a}</span>
        <strong class="banner-title">${b.t}</strong>
        <span class="banner-meta">${s.rating} <span class="star">★</span> · ${s.listens} listens</span>
        <button class="banner-play" type="button" aria-label="Play simulated audio for ${b.t}">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5-11-6.5Z" fill="currentColor" stroke="none"/></svg>
          Listen
        </button>
      </span>
      <button class="banner-hit" type="button" aria-label="${b.t} by ${b.a} — open details"></button>`;
    card.querySelector(".banner-hit").addEventListener("click", () => openDrawer(b));
    card.querySelector(".banner-play").addEventListener("click", () => {
      if (player && player.slug === b.slug) setPlaying(true);
      else startDemo(b.slug, 1, true);
      openNp();
    });
    bannerTrack.appendChild(card);

    const dot = document.createElement("button");
    dot.type = "button";
    dot.className = "banner-dot";
    dot.setAttribute("aria-label", `Show ${b.t}`);
    dot.addEventListener("click", () => { stopBanner(); goBanner(i, true); });
    bannerDots.appendChild(dot);
  });

  bannerTrack.addEventListener("scroll", () => {
    if (bannerTick) return;
    requestAnimationFrame(() => {
      const i = Math.round(bannerTrack.scrollLeft / Math.max(1, bannerStep()));
      if (i !== bannerIdx){ bannerIdx = i; syncBannerDots(); }
    });
  }, { passive: true });
  bannerTrack.addEventListener("pointerdown", stopBanner, { passive: true });
  bannerTrack.addEventListener("wheel", stopBanner, { passive: true });

  syncBannerDots();
  if (!reduceMotion){
    bannerTimerId = setInterval(() => {
      if (bannerStopped || reduceMotion || document.hidden || document.querySelector("dialog[open]")) return;
      goBanner(bannerIdx + 1, true);
    }, 5200);
  }
}

function gridCard(b, mark = false, resume = ""){
  const s = sampleStats(b);
  const on = savedSlugs.has(b.slug);
  const el = document.createElement("div");
  el.className = "grid-card";
  el.dataset.slug = b.slug;
  if (mark) el.dataset.mark = "1";
  el.style.setProperty("--aura", b.c);
  el.setAttribute("role", "button");
  el.tabIndex = 0;
  el.setAttribute("aria-label", `${b.t} by ${b.a} — open details${on ? ", saved" : ""}${resume ? ", " + resume : ""}`);
  el.innerHTML = `
    <span class="grid-art is-loading" data-title="${b.t}">
      <img src="${C}${b.slug}.webp" alt="" loading="lazy" decoding="async" width="480" height="640" />
      <span class="grid-fade" aria-hidden="true"></span>
    </span>
    <button class="save-btn${on ? " is-on" : ""}" type="button" aria-label="${on ? "Remove from library" : "Save to library"}" aria-pressed="${on}">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 3.5h11A1.5 1.5 0 0 1 19 5v16l-7-4.6L5 21V5a1.5 1.5 0 0 1 1.5-1.5Z"/></svg>
    </button>
    <span class="grid-title">${b.t}</span>
    <span class="grid-author">${b.a}</span>
    <span class="grid-meta"><span class="star">★</span> ${s.rating} · ${s.listens}</span>
    ${resume ? `<span class="grid-resume">${resume}</span>` : ""}`;
  const saveBtn = el.querySelector(".save-btn");
  saveBtn.addEventListener("click", e => {
    e.stopPropagation();
    const now = toggleSaved(b.slug);
    saveBtn.classList.toggle("is-on", now);
    saveBtn.setAttribute("aria-pressed", String(now));
    saveBtn.setAttribute("aria-label", now ? "Remove from library" : "Save to library");
  });
  el.addEventListener("click", e => {
    if (e.target.closest(".save-btn")) return;
    openDrawer(b);
  });
  el.addEventListener("keydown", e => {
    if (e.key === "Enter" || e.key === " "){
      e.preventDefault();
      openDrawer(b);
    }
  });
  return el;
}

function renderGrid(){
  const list = activeTag ? genreBooks(activeTag) : books;
  gridEl.classList.remove("grid-entering");
  gridEl.innerHTML = "";
  list.forEach((b, i) => {
    const card = gridCard(b, true);
    card.style.setProperty("--i", Math.min(i, 8));
    gridEl.appendChild(card);
  });
  gridCount.textContent = list.length === 1 ? "1 book" : `${list.length} books`;
  // the head never animates — only the covers ease in, briefly and staggered
  if (!reduceMotion){
    void gridEl.offsetWidth;
    gridEl.classList.add("grid-entering");
    setTimeout(() => gridEl.classList.remove("grid-entering"), 480);
  }
}

/* ---------- settings ---------- */
const settingsSheet = document.getElementById("settingsSheet");
const themeSeg = document.getElementById("themeSeg");
const CLEAR_KEYS = {
  progress: "sdabnovel-progress",
  recents: "sdabnovel-recent-opened",
  bookmarks: "sdabnovel-bookmarks",
  saved: "sdabnovel-saved"
};

function paintThemeSeg(){
  const mode = localStorage.getItem("sdabnovel-theme") || "auto";
  themeSeg.querySelectorAll("[data-theme-mode]").forEach(btn => {
    btn.setAttribute("aria-pressed", String(btn.dataset.themeMode === mode));
  });
}

themeSeg.addEventListener("click", e => {
  const btn = e.target.closest("[data-theme-mode]");
  if (!btn) return;
  const mode = btn.dataset.themeMode;
  const r = btn.getBoundingClientRect();
  const origin = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  if (mode === "auto"){
    localStorage.removeItem("sdabnovel-theme");
    setTheme(systemTheme.matches, false, origin);
  } else {
    // persist before the transition run so the segment paints correctly
    localStorage.setItem("sdabnovel-theme", mode);
    setTheme(mode === "dark", false, origin);
  }
  paintThemeSeg();
});

document.getElementById("settingsBtn").addEventListener("click", () => {
  paintThemeSeg();
  openSheet(settingsSheet);
});
document.getElementById("settingsClose").addEventListener("click", () => animateClose(settingsSheet));
settingsSheet.addEventListener("click", e => { if (e.target === settingsSheet) animateClose(settingsSheet); });
settingsSheet.addEventListener("cancel", e => { e.preventDefault(); animateClose(settingsSheet); });

let clearTimer = 0;
document.getElementById("setList").addEventListener("click", e => {
  const row = e.target.closest(".set-row");
  if (!row || !row.dataset.clear) return;
  const label = row.querySelector("span");
  if (!row.dataset.label) row.dataset.label = label.textContent;
  if (!row.classList.contains("is-confirm")){
    row.classList.add("is-confirm");
    label.textContent = "Tap again to clear";
    clearTimeout(clearTimer);
    clearTimer = setTimeout(() => {
      row.classList.remove("is-confirm");
      label.textContent = row.dataset.label;
    }, 3000);
    return;
  }
  const key = row.dataset.clear;
  localStorage.removeItem(CLEAR_KEYS[key]);
  if (key === "progress"){
    localStorage.removeItem("sdabnovel-player");
    stopEngine();
    keepAwake(false);
    player = null;
    playerEl.hidden = true;
    root.classList.remove("has-player");
  }
  if (key === "saved"){
    savedSlugs.clear();
    persistSaved();
    paintSaved();
    renderHomeRows();
    if (currentView === "library") renderLibrary();
  }
  if (key === "recents") renderHomeRows();
  if (key === "bookmarks") renderBookmarks();
  row.classList.remove("is-confirm");
  label.textContent = row.dataset.label;
  showToast("Cleared");
});

/* keyboard transport: only with a player, never inside fields or dialogs */
document.addEventListener("keydown", e => {
  if (document.querySelector("dialog[open]")) return;
  const t = e.target;
  if (t && t.closest && t.closest("input, textarea, select")) return;
  if (!player || e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.code === "Space"){ e.preventDefault(); togglePlay(); }
  else if (e.key === "ArrowLeft"){ e.preventDefault(); skip(-15); }
  else if (e.key === "ArrowRight"){ e.preventDefault(); skip(15); }
});

/* ---------- genre index ---------- */
const genresSheet = document.getElementById("genresSheet");
const genreList = document.getElementById("genreList");
const genresMeta = document.getElementById("genresMeta");

function tagCounts(){
  const counts = new Map();
  books.forEach(b => b.tags.forEach(t => counts.set(t, (counts.get(t) || 0) + 1)));
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

function selectGenre(tag){
  setGenre(tag);
  animateClose(genresSheet, 180);
  genreHead.scrollIntoView({ block: "start", behavior: reduceMotion ? "auto" : "smooth" });
}

function openGenres(){
  const counts = tagCounts();
  genresMeta.textContent = counts.length + " genres · " + books.length + " books";
  genreList.innerHTML = "";
  counts.forEach(([tag]) => genreList.appendChild(genreRow(tag, () => selectGenre(tag))));
  openSheet(genresSheet);
}

document.getElementById("genresClose").addEventListener("click", () => animateClose(genresSheet));
document.getElementById("genresOpen").addEventListener("click", openGenres);
genresSheet.addEventListener("click", e => { if (e.target === genresSheet) animateClose(genresSheet); });
genresSheet.addEventListener("cancel", e => { e.preventDefault(); animateClose(genresSheet); });

/* ---------- library ---------- */
let libTab = "saved";
function renderLibrary(){
  const grid = document.getElementById("libraryGrid");
  grid.innerHTML = "";
  let entries = [];
  if (libTab === "history"){
    const prog = readProgress();
    entries = Object.entries(prog)
      .filter(([slug, v]) => bySlug[slug] && v && Number.isFinite(v.pos))
      .sort((a, b) => (b[1].updated || 0) - (a[1].updated || 0))
      .map(([slug, v]) => ({ b: bySlug[slug], v }));
  } else {
    entries = books.filter(b => savedSlugs.has(b.slug)).map(b => ({ b }));
  }
  if (!entries.length){
    const savedTab = libTab === "saved";
    grid.innerHTML = `
      <div class="empty">
        <p class="empty-title">${savedTab ? "Nothing saved yet" : "No listening history yet"}</p>
        <p class="empty-copy">${savedTab ? "Open a story and press the seal. Everything you save waits here." : "Start any player and it appears here with the chapter you left off."}</p>
        <button class="btn" data-empty-home>Browse books</button>
      </div>`;
    grid.querySelector("[data-empty-home]").addEventListener("click", () => setView("home"));
    paintLibSeg();
    return;
  }
  entries.forEach(({ b, v }) => {
    let resume = "";
    if (v){
      const meta = metaFor(b.slug);
      const ch = chapterAt(meta, v.pos);
      resume = `Chapter ${ch.no} of ${meta.chapters.length}`;
    }
    grid.appendChild(gridCard(b, false, resume));
  });
  paintLibSeg();
}
function paintLibSeg(){
  document.querySelectorAll("#libSeg [data-lib]").forEach(btn => {
    btn.setAttribute("aria-pressed", String(btn.dataset.lib === libTab));
  });
}
document.querySelectorAll("#libSeg [data-lib]").forEach(btn => {
  btn.addEventListener("click", () => {
    libTab = btn.dataset.lib;
    navigator.vibrate?.(6);
    renderLibrary();
  });
});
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

function miniCard(b){
  const el = document.createElement("button");
  el.type = "button";
  el.className = "mini-card";
  el.dataset.slug = b.slug;
  el.style.setProperty("--aura", b.c);
  el.setAttribute("aria-label", `${b.t} by ${b.a} — open details`);
  el.innerHTML = `
    <span class="mini-art"><img src="${C}${b.slug}.webp" alt="" loading="lazy" decoding="async" width="480" height="640" /></span>
    <span class="mini-title">${b.t}</span>
    <span class="mini-author">${b.a}</span>`;
  el.addEventListener("click", () => openDrawer(b));
  return el;
}

function renderHomeRows(){
  const recent = readRecentBooks();
  recentSec.hidden = recent.length === 0;
  recentRow.innerHTML = "";
  recent.forEach(s => recentRow.appendChild(recentRowCard(bySlug[s])));
}

/* Recently opened uses the Settings row rhythm: thumb, title, value */
function recentRowCard(b){
  const saved = readProgress()[b.slug];
  const val = saved && Number.isFinite(saved.pos)
    ? "Ch " + chapterAt(metaFor(b.slug), saved.pos).no
    : "";
  const el = document.createElement("button");
  el.type = "button";
  el.className = "recent-row";
  el.dataset.slug = b.slug;
  el.setAttribute("aria-label", `${b.t} by ${b.a} — open details`);
  el.innerHTML = `
    <span class="recent-thumb"><img src="${C}${b.slug}.webp" alt="" loading="lazy" decoding="async" width="480" height="640" /></span>
    <span class="recent-main"><span class="recent-title">${b.t}</span><span class="recent-sub">${b.a}</span></span>
    ${val ? `<span class="recent-val">${val}</span>` : ""}`;
  el.addEventListener("click", () => openDrawer(b));
  return el;
}

/* ---------- discovery: today's pick + the weekly chart ----------
   Both derive from catalogue data: the pick rotates by calendar day, and the
   chart ranks by the same sample listens the details sheets show. */
const pickWrap = document.getElementById("pickCardWrap");
const topList = document.getElementById("topList");

function buildDiscovery(){
  const day = Math.floor(Date.now() / 86400000);
  const pick = books[day % books.length];
  const ps = sampleStats(pick);
  pickWrap.innerHTML = `
    <button class="pick-card" aria-label="Editor's pick: ${pick.t} by ${pick.a} — open details">
      <span class="pick-art"><img src="${C}${pick.slug}.webp" alt="" loading="eager" fetchpriority="high" decoding="async" width="480" height="640" /></span>
      <span class="pick-main">
        <span class="pick-kicker"><b>Editor's pick</b> · ${pick.tags[0]}</span>
        <strong class="pick-title">${pick.t}</strong>
        <span class="pick-blurb">${synopses[pick.slug] || `A ${pick.tags.join(" / ")} web novel by ${pick.a}.`}</span>
        <span class="pick-meta"><span class="star">★</span> ${ps.rating} · ${ps.listens} listens</span>
      </span>
    </button>`;
  pickWrap.querySelector(".pick-card").addEventListener("click", () => openDrawer(pick));

  const ranked = books
    .map(b => ({ b, s: sampleStats(b) }))
    .sort((x, y) => y.s.listensN - x.s.listensN)
    .slice(0, 6);
  topList.innerHTML = ranked.map(({ b, s }, i) => `
    <li><button class="chart-row${i === 0 ? " is-first" : ""}" data-slug="${b.slug}" aria-label="Rank ${i + 1} — ${b.t} by ${b.a}, ${s.listens} listens">
      <span class="chart-rank${i < 3 ? " is-top" : ""}" aria-hidden="true">${i + 1}</span>
      <span class="chart-thumb"><img src="${C}${b.slug}.webp" alt="" loading="lazy" decoding="async" width="480" height="640" /></span>
      <span class="chart-main"><strong>${b.t}</strong><small>${b.a} · ${b.tags[0]}</small></span>
      <span class="chart-listens" aria-hidden="true">${s.listens}</span>
    </button></li>`).join("");
  topList.querySelectorAll(".chart-row").forEach(row => {
    row.addEventListener("click", () => openDrawer(bySlug[row.dataset.slug]));
  });
}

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
function closeSearch(){ animateClose(searchOverlay, 180); }

/* the keyboard overlays the fixed search dialog on iOS: shrink the results
   viewport by the visual-viewport inset so the last row stays reachable */
function paintKeyboardInset(){
  const vv = window.visualViewport;
  if (!vv) return;
  const inset = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
  searchOverlay.style.setProperty("--kb", Math.round(inset) + "px");
}
if (window.visualViewport){
  window.visualViewport.addEventListener("resize", paintKeyboardInset);
  window.visualViewport.addEventListener("scroll", paintKeyboardInset);
}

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
  const query = q.trim();
  const hi = text => {
    const i = text.toLowerCase().indexOf(query.toLowerCase());
    if (i < 0) return text;
    return text.slice(0, i) + "<mark>" + text.slice(i, i + query.length) + "</mark>" + text.slice(i + query.length);
  };
  /* suggestions: matching genres and authors as chips above the book rows */
  const ql = query.toLowerCase();
  const tagSet = new Set();
  books.forEach(b => b.tags.forEach(t => tagSet.add(t)));
  const tagHits = [...tagSet].filter(t => t.toLowerCase().includes(ql)).slice(0, 4);
  const authorHits = [...new Set(books.map(b => b.a))].filter(a => a.toLowerCase().includes(ql)).slice(0, 2);
  const sugHTML = (tagHits.length || authorHits.length) ? `
    <div class="search-sug">
      ${tagHits.length ? `<div class="sug-row"><span class="sug-label">Categories</span>${tagHits.map(t => `<button type="button" class="chip sug-chip" data-sug-tag="${t}">${t}</button>`).join("")}</div>` : ""}
      ${authorHits.length ? `<div class="sug-row"><span class="sug-label">Authors</span>${authorHits.map(a => `<button type="button" class="chip sug-chip" data-sug-author="${a}">${a}</button>`).join("")}</div>` : ""}
    </div>` : "";
  const rowsHTML = searchHits.map((b, i) => `
    <button class="search-row" role="option" data-search="${b.slug}" id="searchOpt${i}" aria-selected="false" style="--i:${Math.min(i, 8)}">
      <span class="search-thumb"><img src="${C}${b.slug}.webp" alt="" decoding="async" /></span>
      <span class="search-main"><strong>${hi(b.t)}</strong><small>${b.a} · ${b.tags.join(", ")}</small></span>
    </button>`).join("");
  if (searchHits.length){
    searchResults.innerHTML = sugHTML + rowsHTML;
  } else {
    searchResults.innerHTML = sugHTML;
    // the query is user input: it never travels through innerHTML
    const empty = document.createElement("p");
    empty.className = "search-empty";
    empty.setAttribute("role", "status");
    empty.textContent = `No books match “${query}”.`;
    searchResults.appendChild(empty);
  }
  searchResults.querySelectorAll("[data-search]").forEach(row => {
    row.addEventListener("click", () => {
      const b = bySlug[row.dataset.search];
      rememberQuery(searchInput.value);
      closeSearch();
      openDrawer(b);
    });
  });
  searchResults.querySelectorAll("[data-sug-tag]").forEach(btn => {
    btn.addEventListener("click", () => {
      setGenre(btn.dataset.sugTag);
      closeSearch();
      setView("home");
      document.querySelector(".genre-sec").scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
    });
  });
  searchResults.querySelectorAll("[data-sug-author]").forEach(btn => {
    btn.addEventListener("click", () => {
      searchInput.value = btn.dataset.sugAuthor;
      renderSearch();
      searchInput.focus();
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
searchOverlay.addEventListener("cancel", e => { e.preventDefault(); closeSearch(); });
searchOverlay.addEventListener("close", () => {
  searchInput.value = "";
  searchResults.innerHTML = "";
  searchInput.setAttribute("aria-expanded", "false");
  searchInput.removeAttribute("aria-activedescendant");
  searchOverlay.style.setProperty("--kb", "0px");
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
let toastEl = null, toastTimer = 0;
function showToast(msg){
  if (!toastEl){
    toastEl = document.createElement("div");
    toastEl.className = "toast";
    toastEl.setAttribute("role", "status");
    document.body.appendChild(toastEl);
  }
  toastEl.textContent = msg;
  toastEl.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove("show"), 2400);
}
async function copyBookLink(slug){
  const url = location.origin + location.pathname + "?book=" + encodeURIComponent(slug);
  try {
    await navigator.clipboard.writeText(url);
    showToast("Link copied");
  } catch {
    showToast("Copy failed");
  }
}
function bookmarkChapterAt(slug, no){
  const meta = metaFor(slug);
  const ch = meta.chapters[no - 1];
  if (!ch) return;
  const map = readBookmarks();
  const list = map[slug] || [];
  if (list.some(x => x.pos === ch.start)){
    showToast("Already bookmarked");
    return;
  }
  map[slug] = [{ pos: ch.start, ch: no, at: Date.now() }, ...list].slice(0, 20);
  writeBookmarks(map);
  showToast(`Chapter ${no} bookmarked`);
}

function paintSeal(el, saved){
  el.classList.toggle("is-saved", saved);
  el.setAttribute("aria-pressed", String(saved));
  el.setAttribute("aria-label", saved ? "Remove from library" : "Save to library");
}
function paintSaved(){
  const seal = inner.querySelector("#drawerSave");
  if (seal && drawer.dataset.slug) paintSeal(seal, savedSlugs.has(drawer.dataset.slug));
  document.querySelectorAll('.grid-card[data-mark="1"], .grid-card').forEach(card => {
    const b = bySlug[card.dataset.slug];
    if (!b) return;
    const on = savedSlugs.has(b.slug);
    const btn = card.querySelector(".save-btn");
    if (btn){
      btn.classList.toggle("is-on", on);
      btn.setAttribute("aria-pressed", String(on));
      btn.setAttribute("aria-label", on ? "Remove from library" : "Save to library");
    }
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

/* covers fade in when decoded: mark early, reveal on load (finished ones
   resolve immediately so nothing stays hidden) */
function watchImages(){
  const mark = img => {
    if (img.dataset.faded) return;
    img.dataset.faded = "1";
    img.classList.add("img-fade");
    const art = img.closest(".grid-art");
    if (img.complete && img.naturalWidth){
      img.classList.add("is-loaded");
      art?.classList.remove("is-loading");
    } else if (img.complete){
      art?.classList.add("is-broken");
      art?.classList.remove("is-loading");
    }
  };
  document.querySelectorAll("img").forEach(mark);
  document.addEventListener("load", e => {
    if (e.target && e.target.tagName === "IMG"){
      e.target.classList.add("is-loaded");
      e.target.closest(".grid-art")?.classList.remove("is-loading");
    }
  }, true);
  document.addEventListener("error", e => {
    if (e.target && e.target.tagName === "IMG"){
      const art = e.target.closest(".grid-art");
      if (art){
        art.classList.add("is-broken");
        art.classList.remove("is-loading");
      }
    }
  }, true);
  new MutationObserver(muts => {
    for (const m of muts) for (const n of m.addedNodes){
      if (n.nodeType === 1 && n.tagName === "IMG") mark(n);
      else if (n.nodeType === 1) n.querySelectorAll && n.querySelectorAll("img").forEach(mark);
    }
  }).observe(document.body, { childList: true, subtree: true });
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
/* the mini bar speaks in coarse durations: 6h 55m, never 6:55:55 */
function fmtLeft(sec){
  sec = Math.max(0, Math.round(sec));
  let h = Math.floor(sec / 3600);
  let m = Math.round((sec % 3600) / 60);
  if (m === 60){ h += 1; m = 0; }
  if (h) return `${h}h ${String(m).padStart(2, "0")}m left`;
  if (m) return `${m}m left`;
  return `${sec}s left`;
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
const PROGRESS_KEY = "sdabnovel-progress";
function readProgress(){
  try {
    const m = JSON.parse(localStorage.getItem(PROGRESS_KEY) || "{}");
    return m && typeof m === "object" ? m : {};
  } catch { return {}; }
}
function writeProgress(slug, pos, speed){
  const m = readProgress();
  m[slug] = { pos, speed, updated: Date.now() };
  try { localStorage.setItem(PROGRESS_KEY, JSON.stringify(m)); } catch {}
}
function savePlayer(){
  if (!player) return;
  try { localStorage.setItem(PLAYER_KEY, JSON.stringify({ slug: player.slug, pos: player.pos, speed: player.speed })); } catch {}
  writeProgress(player.slug, player.pos, player.speed);
}

/* one clock for the demo: rAF while visible, a 1s interval while hidden —
   both advance by wall-clock delta, and nothing runs when paused */
let engineId = 0;
let hiddenId = 0;
let engineLast = 0;
let clockLast = 0;
let saveLast = 0;

function advance(now){
  const dt = Math.min(3600, Math.max(0, (now - engineLast) / 1000));
  engineLast = now;
  if (!player || !player.playing) return false;
  if (timerEnd && Date.now() >= timerEnd){
    timerEnd = 0;
    player.playing = false;
    savePlayer();
    paintPlayer();
    announce("Sleep timer ended");
    return false;
  }
  const meta = metaFor(player.slug);
  player.pos = Math.min(meta.total, player.pos + dt * player.speed);
  if (player.pos >= meta.total){
    player.playing = false;
    savePlayer();
    paintPlayer();
    announce("Playback ended");
    return false;
  }
  paintProgress();
  if (now - clockLast >= 250){ clockLast = now; paintClock(); }
  if (now - saveLast >= 2000){ saveLast = now; savePlayer(); }
  return true;
}
function frame(now){
  if (!advance(now)){ engineId = 0; return; }
  engineId = requestAnimationFrame(frame);
}
function startEngine(){
  if (!player || !player.playing) return;
  engineLast = performance.now();
  clockLast = 0;
  saveLast = 0;
  if (document.hidden){
    if (hiddenId) return;
    hiddenId = setInterval(() => {
      if (!advance(performance.now())) stopEngine();
    }, 1000);
  } else if (!engineId){
    engineId = requestAnimationFrame(frame);
  }
}
function stopEngine(){
  if (engineId) cancelAnimationFrame(engineId);
  engineId = 0;
  if (hiddenId) clearInterval(hiddenId);
  hiddenId = 0;
}
document.addEventListener("visibilitychange", () => {
  engineLast = performance.now();
  if (!player || !player.playing){ stopEngine(); return; }
  if (document.hidden){
    if (engineId) cancelAnimationFrame(engineId);
    engineId = 0;
    if (!hiddenId) hiddenId = setInterval(() => { if (!advance(performance.now())) stopEngine(); }, 1000);
  } else {
    if (hiddenId) clearInterval(hiddenId);
    hiddenId = 0;
    if (!engineId) engineId = requestAnimationFrame(frame);
  }
});

const playerEl = document.getElementById("player");
const playerOpen = document.getElementById("playerOpen");
const pArt = document.getElementById("pArt");
const pTitle = document.getElementById("pTitle");
const pSub = document.getElementById("pSub");
const pPlay = document.getElementById("pPlay");
const playerFill = document.getElementById("playerFill");
const np = document.getElementById("np");
const npArt = document.getElementById("npArt");
const npTitle = document.getElementById("npTitle");
const npAuthor = document.getElementById("npAuthor");
const npChapter = document.getElementById("npChapter");
const npPassage = document.getElementById("npPassage");
const npPassageBase = document.getElementById("npPassageBase");
const npPassageRead = document.getElementById("npPassageRead");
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

/* ---------- bookmarks ---------- */
const BOOKMARKS_KEY = "sdabnovel-bookmarks";
function readBookmarks(){
  try {
    const m = JSON.parse(localStorage.getItem(BOOKMARKS_KEY) || "{}");
    return m && typeof m === "object" ? m : {};
  } catch { return {}; }
}
function writeBookmarks(m){
  try { localStorage.setItem(BOOKMARKS_KEY, JSON.stringify(m)); } catch {}
}
const bmList = document.getElementById("bmList");
const tocBookmark = document.getElementById("tocBookmark");

function renderBookmarks(){
  if (!bmList || !player) return;
  const list = (readBookmarks()[player.slug] || []).slice().sort((a, b) => b.pos - a.pos);
  bmList.innerHTML = list.length
    ? list.map((bm, i) => `
      <div class="bm-row">
        <button class="bm-jump" data-bm="${i}">
          <span class="bm-ch">Chapter ${bm.ch}</span>
          <span class="bm-time">${fmt(bm.pos)}</span>
        </button>
        <button class="bm-del" data-bmdel="${i}" aria-label="Remove bookmark">×</button>
      </div>`).join("")
    : `<p class="bm-empty">Bookmark a position from the player.</p>`;
  bmList.querySelectorAll("[data-bm]").forEach(row => row.addEventListener("click", () => {
    const bm = list[+row.dataset.bm];
    if (!bm) return;
    seek(bm.pos);
    if (!player.playing) setPlaying(true);
    animateClose(toc, 180);
  }));
  bmList.querySelectorAll("[data-bmdel]").forEach(btn => btn.addEventListener("click", () => {
    const bm = list[+btn.dataset.bmdel];
    if (!bm) return;
    const map = readBookmarks();
    map[player.slug] = (map[player.slug] || []).filter(x => !(x.pos === bm.pos && x.at === bm.at));
    writeBookmarks(map);
    renderBookmarks();
    announce("Bookmark removed");
  }));
}
if (tocBookmark){
  tocBookmark.addEventListener("click", () => {
    if (!player) return;
    const meta = metaFor(player.slug);
    const map = readBookmarks();
    const list = map[player.slug] || [];
    if (list.some(x => Math.abs(x.pos - player.pos) < 5)){
      announce("Already bookmarked here");
      return;
    }
    const ch = chapterAt(meta, player.pos).no;
    map[player.slug] = [{ pos: player.pos, ch, at: Date.now() }, ...list].slice(0, 20);
    writeBookmarks(map);
    renderBookmarks();
    tocBookmark.textContent = "Bookmarked";
    setTimeout(() => { tocBookmark.textContent = "Bookmark this position"; }, 1200);
    announce("Bookmark added");
  });
}
let listBuiltFor = "";
let scrubbing = false;
let timerMin = 0;
let timerEnd = 0;

function startDemo(slug, chNo, resume){
  const b = bySlug[slug];
  if (!b) return;
  const meta = metaFor(slug);
  const ch = meta.chapters[Math.min(meta.chapters.length, Math.max(1, chNo || 1)) - 1];
  const same = player && player.slug === slug;
  const saved = readProgress()[slug];
  const canResume = resume && saved && Number.isFinite(saved.pos);
  const start = same ? player.pos : canResume ? Math.min(meta.total, saved.pos) : ch.start;
  player = { slug, pos: start, speed: same ? player.speed : canResume ? (saved.speed || 1) : 1, playing: true };
  savePlayer();
  playerEl.hidden = false;
  root.classList.add("has-player");
  listBuiltFor = "";
  paintPlayer();
  startEngine();
  announce(`Now playing: ${b.t}, chapter ${ch.no}`);
}

function setPlaying(on){
  if (!player) return;
  player.playing = on;
  savePlayer();
  paintPlayer();
  if (on) startEngine(); else stopEngine();
  keepAwake(on);
}
function togglePlay(){ if (player) setPlaying(!player.playing); }

/* keep the screen awake while the demo "plays", like a real audiobook app */
let wakeLock = null;
async function keepAwake(on){
  if (!("wakeLock" in navigator)) return;
  try {
    if (on && !wakeLock){
      wakeLock = await navigator.wakeLock.request("screen");
      wakeLock.addEventListener("release", () => { wakeLock = null; });
    } else if (!on && wakeLock){
      await wakeLock.release();
      wakeLock = null;
    }
  } catch { wakeLock = null; }
}
document.addEventListener("visibilitychange", () => {
  if (!document.hidden && player && player.playing && !wakeLock) keepAwake(true);
});
function seek(pos, light){
  if (!player) return;
  const meta = metaFor(player.slug);
  player.pos = Math.max(0, Math.min(meta.total, pos));
  if (light){ paintProgress(); paintClock(); return; }
  savePlayer();
  paintPlayer();
}
function skip(sec){ if (player) seek(player.pos + sec); }

let npShownCh = 0;
let paintedSlug = "";
function paintPlayer(){
  if (!player) return;
  const b = bySlug[player.slug];
  const meta = metaFor(player.slug);
  const ch = chapterAt(meta, player.pos);
  const pct = meta.total ? player.pos / meta.total * 100 : 0;
  // a new book slides its meta in instead of swapping instantly
  if (paintedSlug && paintedSlug !== player.slug){
    playerEl.classList.remove("is-swapping");
    void playerEl.offsetWidth;
    playerEl.classList.add("is-swapping");
    setTimeout(() => playerEl.classList.remove("is-swapping"), 260);
  }
  paintedSlug = player.slug;
  pArt.src = `${C}${b.slug}.webp`;
  pTitle.textContent = b.t;
  pSub.textContent = `Chapter ${ch.no} · ${fmtLeft(meta.total - player.pos)}`;
  playerOpen.setAttribute("aria-label", `Open now playing: ${b.t}`);
  // the player surfaces take their palette from the cover's chroma
  playerEl.style.setProperty("--aura", b.c);
  np.style.setProperty("--aura", b.c);
  playerFill.style.transform = `scaleX(${(pct / 100).toFixed(4)})`;
  playerEl.classList.toggle("is-playing", player.playing);
  pPlay.setAttribute("aria-label", player.playing ? "Pause" : "Play");
  npPlay.setAttribute("aria-label", player.playing ? "Pause" : "Play");

  if (np.open){
    npArt.src = `${C}${b.slug}.webp`;
    npArt.alt = `${b.t} cover`;
    npTitle.textContent = b.t;
    npAuthor.textContent = b.a;
    npChapter.textContent = `Chapter ${ch.no} of ${meta.chapters.length}`;
    if (ch.no !== npShownCh){
      npShownCh = ch.no;
      np.classList.remove("is-turning");
      void np.offsetWidth;
      np.classList.add("is-turning");
      setTimeout(() => np.classList.remove("is-turning"), 320);
    }
    npLabel.textContent = `Chapter ${ch.no} · ${ch.t}`;
    const bookIdx = books.findIndex(x => x.slug === b.slug);
    const quote = shortsQuotes[(bookIdx < 0 ? 0 : bookIdx) % shortsQuotes.length];
    npPassageBase.textContent = quote;
    npPassageRead.textContent = quote;
    npBlurb.textContent = synopses[b.slug] || `A ${b.tags.join(" / ")} web novel by ${b.a}.`;
    const readPct = Math.min(100, Math.max(0, (player.pos - ch.start) / ch.dur * 100));
    npPassageRead.style.setProperty("--read", readPct.toFixed(2) + "%");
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
        <button class="np-ch" data-ch="${c.no}" role="listitem" style="--i:${Math.min(c.no, 8)}">
          <span class="np-ch-fill" aria-hidden="true"></span>
          <span class="np-ch-no">${c.no}</span>
          <span class="np-ch-name">${c.t}</span>
          <span class="np-ch-dur">${fmt(c.dur)}</span>
        </button>`).join("");
      npList.querySelectorAll(".np-ch").forEach(row => row.addEventListener("click", () => {
        const no = +row.dataset.ch;
        seek(metaFor(player.slug).chapters[no - 1].start);
        if (!player.playing) setPlaying(true);
        animateClose(toc, 180);
      }));
    }
    if (toc.open){
      tocMeta.textContent = `${b.t} · ${meta.chapters.length} chapters`;
      renderBookmarks();
    }
    npList.querySelectorAll(".np-ch").forEach((row, i) => {
      const c = meta.chapters[i];
      row.classList.toggle("is-past", c.no < ch.no);
      row.classList.toggle("is-now", c.no === ch.no);
      if (c.no === ch.no){
        const frac = Math.min(1, Math.max(0, (player.pos - c.start) / c.dur));
        row.querySelector(".np-ch-fill").style.transform = `scaleX(${frac.toFixed(4)})`;
      } else {
        row.querySelector(".np-ch-fill").style.transform = "scaleX(0)";
      }
    });
  }
}

/* per-frame and per-quarter-second paints: the engine touches only these */
function paintProgress(){
  if (!player) return;
  const meta = metaFor(player.slug);
  const pct = meta.total ? player.pos / meta.total : 0;
  playerFill.style.transform = `scaleX(${pct.toFixed(4)})`;
  if (np.open){
    npRange.style.setProperty("--fill", (pct * 100).toFixed(2) + "%");
    if (!scrubbing) npRange.value = String(Math.round(player.pos));
  }
}
function paintClock(){
  if (!player) return;
  const meta = metaFor(player.slug);
  const ch = chapterAt(meta, player.pos);
  pSub.textContent = `Chapter ${ch.no} · ${fmtLeft(meta.total - player.pos)}`;
  if (np.open){
    npPos.textContent = fmt(player.pos);
    if (pageIdx === 1){
      const chNow = chapterAt(meta, player.pos);
      const rp = Math.min(100, Math.max(0, (player.pos - chNow.start) / chNow.dur * 100));
      npPassageRead.style.setProperty("--read", rp.toFixed(2) + "%");
    }
    npTimerVal.textContent = timerEnd
      ? `${Math.max(1, Math.ceil((timerEnd - Date.now()) / 60000))}m`
      : "Timer";
  }
}

function openNp(){
  if (!player) return;
  np.style.removeProperty("--npdrag");
  np.style.removeProperty("--npprog");
  openSheet(np);
  paintPlayer();
}

np.addEventListener("close", () => {
  np.style.removeProperty("--npdrag");
  np.style.removeProperty("--npprog");
  if (!document.querySelector("dialog[open]")){
    root.classList.remove("has-modal");
    root.style.paddingInlineEnd = "";
  }
  const op = np.__opener;
  if (op && op.isConnected) op.focus({ preventScroll: true });
});
np.addEventListener("click", e => { if (e.target === np) animateClose(np); });
np.addEventListener("cancel", e => { e.preventDefault(); animateClose(np); });

toc.addEventListener("close", () => {
  if (!document.querySelector("dialog[open]")){
    root.classList.remove("has-modal");
    root.style.paddingInlineEnd = "";
  }
});
toc.addEventListener("click", e => { if (e.target === toc) animateClose(toc); });
toc.addEventListener("cancel", e => { e.preventDefault(); animateClose(toc); });
document.getElementById("tocClose").addEventListener("click", () => animateClose(toc));

/* mini player as a direct-manipulation object: pull up to open the player,
   flick left for the next chapter, right for the previous one */
let playerSwipeAt = 0;
let playerSwipe = null;
playerEl.addEventListener("pointerdown", e => {
  if (e.target.closest(".player-btn")) return;
  if (e.pointerType === "mouse" && e.button !== 0) return;
  // no capture yet: a plain tap must still reach the track button as a click
  playerSwipe = { pid: e.pointerId, x: e.clientX, y: e.clientY, axis: null, dx: 0, dy: 0, lastY: e.clientY, lastT: performance.now(), vy: 0 };
});
playerEl.addEventListener("pointermove", e => {
  const d = playerSwipe;
  if (!d || e.pointerId !== d.pid) return;
  const dx = e.clientX - d.x;
  const dy = e.clientY - d.y;
  if (!d.axis){
    if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
    d.axis = Math.abs(dy) >= Math.abs(dx) ? "y" : "x";
    playerEl.classList.add("is-pdrag");
    try { playerEl.setPointerCapture(e.pointerId); } catch {}
  }
  e.preventDefault();
  if (d.axis === "y"){
    // up = hint toward the full player (clamped); down = sink toward the
    // dock's top edge — the clip keeps it from ever entering the dock body
    d.dy = dy < 0
      ? Math.max(-22, dy * .5)
      : Math.min(68, dy * .5);
    playerEl.style.setProperty("--sink", d.dy.toFixed(1) + "px");
    const nowT = performance.now();
    d.vy = (e.clientY - d.lastY) / Math.max(16, nowT - d.lastT);
    d.lastY = e.clientY;
    d.lastT = nowT;
  } else {
    d.dx = Math.max(-30, Math.min(30, dx * .65));
    playerEl.style.transform = `translateX(${d.dx.toFixed(1)}px)`;
  }
});
function endPlayerSwipe(e){
  const d = playerSwipe;
  if (!d || e.pointerId !== d.pid) return;
  playerSwipe = null;
  playerEl.classList.remove("is-pdrag");
  if (!d.axis){
    playerEl.style.removeProperty("--sink");
    playerEl.style.transform = "";
    return;
  }
  playerSwipeAt = Date.now();
  if (d.axis === "y"){
    // a committed pull or a quick downward flick sinks into the dock
    if (d.dy >= 30 || (d.dy > 12 && d.vy > .6)){
      playerEl.style.removeProperty("--sink");
      navigator.vibrate?.(8);
      dismissMiniPlayer();
    } else {
      // springs back through the base --sink transition
      playerEl.style.removeProperty("--sink");
      if (d.dy <= -14){
        navigator.vibrate?.(6);
        openNp();
      }
    }
  } else {
    playerEl.style.transform = "";
    if (Math.abs(d.dx) >= 16){
      navigator.vibrate?.(8);
      jumpChapter(d.dx < 0 ? 1 : -1);
    }
  }
}
/* swipe the bar down to dismiss it: it sinks into the dock's upper lip and
   vanishes there; playback stops and the book keeps its resume position */
function dismissMiniPlayer(){
  playerEl.classList.add("is-dismissing");
  setPlaying(false);
  try { localStorage.removeItem(PLAYER_KEY); } catch {}
  player = null;
  paintedSlug = "";
  npShownCh = 0;
  setTimeout(() => {
    playerEl.hidden = true;
    playerEl.classList.remove("is-dismissing");
    playerEl.style.removeProperty("--sink");
    playerEl.style.transform = "";
    root.classList.remove("has-player");
    announce("Player closed");
  }, reduceMotion ? 0 : 330);
}
playerEl.addEventListener("pointerup", endPlayerSwipe);
playerEl.addEventListener("pointercancel", endPlayerSwipe);

document.getElementById("playerOpen").addEventListener("click", () => {
  if (Date.now() - playerSwipeAt < 400) return;
  openNp();
});
document.getElementById("npClose").addEventListener("click", () => animateClose(np));

/* pull the player down anywhere it isn't a control — header strip, title,
   artwork — and it minimizes with a spring, the way music apps behave */
let npDrag = null;
const npInner = np.querySelector(".np-inner");
npInner.addEventListener("pointerdown", e => {
  // the pages area is a pager/scroller now — pull-to-minimize starts from
  // the header strip and the title block only
  if (e.target.closest("button, input, label, .np-pages")) return;
  if (e.pointerType === "mouse" && e.button !== 0) return;
  // capture only once a drag actually locks, so plain taps still deliver
  // their click to the artwork/controls underneath
  npDrag = { pid: e.pointerId, x: e.clientX, y: e.clientY, lastY: e.clientY, lastT: performance.now(), dy: 0, v: 0, active: false };
});
npInner.addEventListener("pointermove", e => {
  const d = npDrag;
  if (!d || e.pointerId !== d.pid) return;
  const total = e.clientY - d.y;
  if (!d.active){
    if (total < 6 || total <= Math.abs(e.clientX - d.x)) return;
    d.active = true;
    np.classList.add("is-npdrag");
    try { npInner.setPointerCapture(e.pointerId); } catch {}
  }
  e.preventDefault();
  const now = performance.now();
  d.v = (e.clientY - d.lastY) / Math.max(16, now - d.lastT);
  d.lastY = e.clientY;
  d.lastT = now;
  d.dy = total < 180 ? total : 180 + (total - 180) * .35;
  np.style.setProperty("--npdrag", d.dy.toFixed(1) + "px");
  np.style.setProperty("--npprog", Math.min(1, d.dy / 240).toFixed(3));
});
function endNpDrag(e){
  const d = npDrag;
  if (!d || e.pointerId !== d.pid) return;
  npDrag = null;
  if (!d.active) return;
  np.classList.remove("is-npdrag");
  // a drag over the artwork must not also register as a tap-to-flip
  pagerSwallowedAt = Date.now();
  const dismiss = d.dy > 120 || (d.dy > 60 && d.v > .9);
  if (dismiss){
    navigator.vibrate?.(10);
    np.classList.add("is-closing");
    np.style.removeProperty("--npdrag");
    setTimeout(() => {
      closeSheet(np);
      np.classList.remove("is-closing");
    }, 260);
  } else {
    np.style.removeProperty("--npdrag");
    np.style.removeProperty("--npprog");
  }
}
npInner.addEventListener("pointerup", endNpDrag);
npInner.addEventListener("pointercancel", endNpDrag);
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
  // capture deferred to the horizontal lock so a tap can still become a click
  pagerDrag = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, locked: null, vx: 0, lastX: e.clientX, lastT: performance.now() };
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
    try { npPages.setPointerCapture(e.pointerId); } catch {}
  }
  const nowT = performance.now();
  d.vx = (e.clientX - d.lastX) / Math.max(8, nowT - d.lastT);
  d.lastX = e.clientX;
  d.lastT = nowT;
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
  const flick = d.vx || 0;
  if (pageIdx === 0 && (d.dx * w < -threshold || flick < -0.35)) pageIdx = 1;
  else if (pageIdx === 1 && (d.dx * w > threshold || flick > 0.35)) pageIdx = 0;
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
  seek(+npRange.value, true);
});
npRange.addEventListener("change", () => {
  scrubbing = false;
  savePlayer();
  paintPlayer();
});

npToc.addEventListener("click", () => {
  if (!player) return;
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
function resumeLine(slug){
  const saved = readProgress()[slug];
  if (!saved || !Number.isFinite(saved.pos)) return "Starts at Chapter 1";
  const meta = metaFor(slug);
  const ch = chapterAt(meta, saved.pos);
  return "Resume at Chapter " + ch.no + " · " + fmt(saved.pos);
}

function relatedBooks(b){
  return books.filter(x => x.slug !== b.slug && x.tags.includes(b.tags[0])).slice(0, 3);
}

/* deterministic sample figures for the stat strip — labelled as such under the
   actions; a slug always shows the same numbers */
function sampleStats(b){
  let h = 0;
  for (const ch of b.slug) h = (h * 31 + ch.charCodeAt(0)) | 0;
  h = Math.abs(h);
  const listensN = 12 + ((h >> 4) % 380) + ((h >> 9) % 10) / 10;
  return {
    rank: 3 + (h % 97),
    rating: (9 + (h % 9) / 10).toFixed(1),
    listensN,
    listens: listensN.toFixed(1) + "K"
  };
}

function renderSheet(b){
  const isSaved = savedSlugs.has(b.slug);
  const stats = sampleStats(b);
  const synopsis = synopses[b.slug] || `A ${b.tags.join(" / ")} web novel by ${b.a}. A full synopsis has not been added.`;
  inner.innerHTML = `
    <div class="sheet-grab" aria-hidden="true"><span></span></div>
    <button class="sheet-close" id="drawerClose" aria-label="Close details">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7L7 17"/></svg>
    </button>
    <div class="sheet-hero" style="--aura:${b.c}">
      <div class="sheet-art"><img src="${C}${b.slug}.webp" alt="${b.t} cover" /></div>
      <div class="sheet-meta">
        <p class="sheet-tags"><span class="sheet-rank">NO.${stats.rank}</span> ${b.tags.join(" · ")}</p>
        <h2 id="bookDetailTitle">${b.t}</h2>
        <p class="sheet-author">${b.a}</p>
      </div>
    </div>
    <div class="sheet-stats" role="group" aria-label="Sample figures">
      <div class="sheet-stat"><b>${stats.rating}</b><span>Rating</span></div>
      <div class="sheet-stat"><b>${stats.listens}</b><span>Listens</span></div>
      <div class="sheet-stat"><b>${chapters.length}</b><span>Chapters</span></div>
    </div>
    <div class="sheet-actions">
      <button class="btn-demo" id="drawerPlay">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5-11-6.5Z" fill="currentColor" stroke="none"/></svg>
        Listen
      </button>
      <button class="seal" id="drawerSave" aria-pressed="${isSaved}" aria-label="${isSaved ? "Remove from library" : "Save to library"}">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 3.5h11A1.5 1.5 0 0 1 19 5v16l-7-4.6L5 21V5a1.5 1.5 0 0 1 1.5-1.5Z"/></svg>
      </button>
      <button class="sheet-copy" id="drawerShare" aria-label="Share">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V3.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path d="m8 7 4-3.5L16 7" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><path d="M6.5 11H5.3A1.8 1.8 0 0 0 3.5 12.8v6.4a1.8 1.8 0 0 0 1.8 1.8h13.4a1.8 1.8 0 0 0 1.8-1.8v-6.4a1.8 1.8 0 0 0-1.8-1.8h-1.2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>
      </button>
    </div>
    
    <p class="resume-note">${resumeLine(b.slug)}</p>
    <p class="blurb">${synopsis}</p>
    ${relatedBooks(b).length ? `<h3 class="sub-head">More in ${b.tags[0]}</h3>
    <div class="mini-rail sheet-rail" id="relatedRail"></div>` : ""}
    <h3 class="sub-head">Sample chapters</h3>
    <div class="chapter-list">
      ${chapters.map((c, i) => {
        const no = i + 1;
        const now = currentBook.slug === b.slug && currentChapterNo === no;
        return `
        <div class="chapter-wrap">
          <span class="chapter-bm" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M6.5 3.5h11A1.5 1.5 0 0 1 19 5v16l-7-4.6L5 21V5a1.5 1.5 0 0 1 1.5-1.5Z"/></svg></span>
          <button class="chapter ${now ? "is-now" : ""}" data-chapter="${no}" data-chapter-name="${c}" aria-label="Select sample chapter ${no}: ${c}. Swipe left to bookmark" ${now ? 'aria-current="true"' : ""}>
            <span class="chapter-no">${no}</span>
            <span class="chapter-name">${c}</span>
          </button>
        </div>`;
      }).join("")}
    </div>`;

  inner.querySelector("#drawerClose").addEventListener("click", () => requestCloseDrawer());
  inner.querySelector("#drawerPlay").addEventListener("click", () => {
    if (player && player.slug === b.slug) setPlaying(true);
    else startDemo(b.slug, currentChapterNo, true);
    animateClose(drawer);
    openNp();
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
  inner.querySelector("#drawerShare").addEventListener("click", async () => {
    const url = location.origin + location.pathname + "?book=" + encodeURIComponent(b.slug);
    if (navigator.share){
      try {
        await navigator.share({ title: b.t, text: `${b.t} by ${b.a}`, url });
        return;
      } catch (err) {
        if (err && err.name === "AbortError") return;
      }
    }
    copyBookLink(b.slug);
  });
  /* swipe a chapter row left to bookmark that chapter's position */
  let chapterSwiped = false;
  inner.querySelectorAll(".chapter-wrap").forEach(wrap => {
    const btn = wrap.querySelector(".chapter");
    let sw = null;
    wrap.addEventListener("pointerdown", e => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      sw = { pid: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, active: false };
    });
    wrap.addEventListener("pointermove", e => {
      if (!sw || e.pointerId !== sw.pid) return;
      const dx = e.clientX - sw.x;
      if (!sw.active){
        if (dx > -8 || Math.abs(dx) <= Math.abs(e.clientY - sw.y)) return;
        sw.active = true;
        wrap.classList.add("is-swiping");
      }
      e.preventDefault();
      sw.dx = Math.max(-88, dx);
      btn.style.transform = `translateX(${sw.dx}px)`;
    });
    const end = e => {
      if (!sw || e.pointerId !== sw.pid) return;
      const done = sw;
      sw = null;
      wrap.classList.remove("is-swiping");
      btn.style.transform = "";
      if (!done.active) return;
      if (done.dx <= -64){
        chapterSwiped = true;
        navigator.vibrate?.(10);
        bookmarkChapterAt(b.slug, +btn.dataset.chapter);
      }
    };
    wrap.addEventListener("pointerup", end);
    wrap.addEventListener("pointercancel", end);
  });
  inner.querySelectorAll(".chapter").forEach(ch => {
    ch.addEventListener("click", () => {
      if (chapterSwiped){ chapterSwiped = false; return; }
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

  const rail = inner.querySelector("#relatedRail");
  if (rail){
    relatedBooks(b).forEach(x => {
      const card = miniCard(x).cloneNode(true);
      card.addEventListener("click", () => {
        openDrawer(x);
        inner.classList.remove("content-in");
        void inner.offsetWidth;
        inner.classList.add("content-in");
        setTimeout(() => inner.classList.remove("content-in"), 300);
      });
      rail.appendChild(card);
    });
    enableDragScroll(rail);
  }
}

function openDrawer(b){
  if (!b) return;
  if (currentBook.slug !== b.slug){ currentBook = b; currentChapterNo = 1; }
  drawer.dataset.slug = b.slug;
  drawer.classList.remove("is-dragging", "is-springing", "is-closing");
  drawer.style.removeProperty("--drag");
  drawer.style.removeProperty("--bd");
  renderSheet(b);
  openSheet(drawer);
  resetSheetOffset();
  rememberOpened(b.slug);
  renderHomeRows();
  inner.querySelector("#drawerClose").focus({ preventScroll: true });
}

function requestCloseDrawer(){
  animateClose(drawer);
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
  drawer.classList.remove("is-dragging", "is-closing");
  resetSheetOffset();
  if (new URLSearchParams(location.search).has("book")){
    const u = new URL(location.href);
    u.searchParams.delete("book");
    history.replaceState(null, "", u.pathname + (u.search ? u.search : "") + u.hash);
  }
});
drawer.addEventListener("click", e => {
  if (e.target === drawer) requestCloseDrawer();
});

/* Drag the grabber: two detents (full ↔ half) with a spring snap; a long
   downward pull (or a downward fling past the half point) dismisses. */
let sheetDrag = null;
let sheetOffset = 0;
function sheetHalfPx(){ return Math.round(Math.min(window.innerHeight * .34, 320)); }
function applySheetOffset(px, animate){
  sheetOffset = Math.max(0, px);
  drawer.classList.toggle("is-half", sheetOffset > sheetHalfPx() * .5);
  drawer.classList.toggle("is-springing", !!animate);
  drawer.style.setProperty("--drag", sheetOffset.toFixed(1) + "px");
  drawer.style.setProperty("--bd", Math.max(.25, 1 - sheetOffset / (window.innerHeight * .8)).toFixed(3));
  if (animate) setTimeout(() => drawer.classList.remove("is-springing"), 360);
}
function resetSheetOffset(){
  sheetOffset = 0;
  drawer.classList.remove("is-half", "is-springing");
  drawer.style.removeProperty("--drag");
  drawer.style.setProperty("--bd", "1");
}
inner.addEventListener("pointerdown", e => {
  const onGrab = e.target.closest(".sheet-grab");
  // the cover hero works as a second grabber while the sheet sits at its top
  const onHero = !onGrab && sheetOffset <= 0 && inner.scrollTop <= 0 &&
    e.target.closest(".sheet-hero") && !e.target.closest("button, a");
  if (!onGrab && !onHero) return;
  if (e.pointerType === "mouse" && e.button !== 0) return;
  sheetDrag = { pid: e.pointerId, x: e.clientX, y: e.clientY, lastY: e.clientY, lastT: performance.now(), start: sheetOffset, dy: 0, v: 0, active: false };
  try { e.target.setPointerCapture(e.pointerId); } catch {}
});
inner.addEventListener("pointermove", e => {
  const d = sheetDrag;
  if (!d || e.pointerId !== d.pid) return;
  const total = e.clientY - d.y;
  if (!d.active){
    if (Math.abs(total) < 6 || Math.abs(total) <= Math.abs(e.clientX - d.x)) return;
    d.active = true;
    drawer.classList.remove("is-springing", "is-closing");
    drawer.classList.add("is-dragging");
  }
  e.preventDefault();
  const now = performance.now();
  d.v = (e.clientY - d.lastY) / Math.max(16, now - d.lastT);
  d.lastY = e.clientY;
  d.lastT = now;
  let px = d.start + total;
  const half = sheetHalfPx();
  if (px < 0) px *= .35;
  if (px > half + 120) px = half + 120 + (px - half - 120) * .35;
  d.dy = px;
  drawer.style.setProperty("--drag", px.toFixed(1) + "px");
  drawer.style.setProperty("--bd", Math.max(.15, 1 - px / (window.innerHeight * .8)).toFixed(3));
});
function endSheetDrag(e){
  const d = sheetDrag;
  if (!d || e.pointerId !== d.pid) return;
  sheetDrag = null;
  if (!d.active) return;
  drawer.classList.remove("is-dragging");
  const half = sheetHalfPx();
  const dismiss = d.dy > half + 120 || (d.dy > half + 60 && d.v > .9);
  if (dismiss && !reduceMotion){
    drawer.classList.add("is-closing");
    drawer.style.setProperty("--drag", (inner.offsetHeight + 24) + "px");
    drawer.style.setProperty("--bd", "0");
    setTimeout(() => closeSheet(drawer), 240);
  } else if (dismiss){
    closeSheet(drawer);
  } else {
    let target;
    if (d.v < -.35) target = 0;
    else if (d.v > .35) target = half;
    else target = d.dy > half / 2 ? half : 0;
    applySheetOffset(target, !reduceMotion);
  }
}
inner.addEventListener("pointerup", endSheetDrag);
inner.addEventListener("pointercancel", endSheetDrag);

/* every regular sheet pulls down by its grabber and springs back or dismisses */
function bindSheetDismissDrag(dialog){
  const box = dialog.querySelector(".sheet-inner");
  if (!box) return;
  let d = null;
  box.addEventListener("pointerdown", e => {
    if (!e.target.closest(".sheet-grab")) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    d = { pid: e.pointerId, x: e.clientX, y: e.clientY, lastY: e.clientY, lastT: performance.now(), dy: 0, v: 0, active: false };
    try { e.target.setPointerCapture(e.pointerId); } catch {}
  });
  box.addEventListener("pointermove", e => {
    if (!d || e.pointerId !== d.pid) return;
    const total = e.clientY - d.y;
    if (!d.active){
      if (total < 6 || total <= Math.abs(e.clientX - d.x)) return;
      d.active = true;
      dialog.classList.add("is-dragging");
    }
    e.preventDefault();
    const now = performance.now();
    d.v = (e.clientY - d.lastY) / Math.max(16, now - d.lastT);
    d.lastY = e.clientY;
    d.lastT = now;
    d.dy = total < 150 ? total : 150 + (total - 150) * .4;
    dialog.style.setProperty("--drag", d.dy.toFixed(1) + "px");
    dialog.style.setProperty("--bd", Math.max(.3, 1 - d.dy / 420).toFixed(3));
  });
  const end = e => {
    if (!d || e.pointerId !== d.pid) return;
    const done = d;
    d = null;
    if (!done.active) return;
    dialog.classList.remove("is-dragging");
    if (done.dy > 110 || (done.dy > 56 && done.v > .9)){
      navigator.vibrate?.(8);
      dialog.style.setProperty("--bd", "0");
      animateClose(dialog);
      setTimeout(() => {
        dialog.style.removeProperty("--drag");
        dialog.style.removeProperty("--bd");
      }, 320);
    } else {
      dialog.classList.add("is-springing");
      dialog.style.removeProperty("--drag");
      dialog.style.setProperty("--bd", "1");
      setTimeout(() => {
        dialog.classList.remove("is-springing");
        dialog.style.removeProperty("--bd");
      }, 470);
    }
  };
  box.addEventListener("pointerup", end);
  box.addEventListener("pointercancel", end);
}
[toc, settingsSheet, genresSheet].forEach(bindSheetDismissDrag);

/* ---------- long-press context menu (iOS action sheet) ---------- */
const ctxMenu = document.getElementById("ctxMenu");
let ctxSlug = null;
let lpTimer = 0, lpStart = null, lpSuppressClick = false;
const LP_TARGETS = ".grid-card, .banner-card, .chart-row, .mini-card";

function openCtx(slug){
  const b = bySlug[slug];
  if (!b) return;
  ctxSlug = slug;
  const art = document.getElementById("ctxArt");
  art.src = `${C}${b.slug}.webp`;
  document.getElementById("ctxTitle").textContent = b.t;
  document.getElementById("ctxAuthor").textContent = b.a;
  ctxMenu.querySelector('[data-ctx="save"]').textContent = savedSlugs.has(slug) ? "Remove from library" : "Save to library";
  openSheet(ctxMenu);
}
function closeCtx(){ closeSheet(ctxMenu); }
ctxMenu.addEventListener("cancel", e => { e.preventDefault(); closeCtx(); });
ctxMenu.addEventListener("click", e => {
  const act = e.target.closest("[data-ctx]")?.dataset.ctx;
  if (!act){ if (e.target === ctxMenu) closeCtx(); return; }
  const slug = ctxSlug;
  closeCtx();
  if (!slug || act === "cancel") return;
  if (act === "open") openDrawer(bySlug[slug]);
  if (act === "save") toggleSaved(slug);
  if (act === "copy") copyBookLink(slug);
});
function cancelLp(){
  clearTimeout(lpTimer);
  lpStart = null;
}
document.addEventListener("pointerdown", e => {
  if (e.pointerType === "mouse" && e.button !== 0) return;
  const hit = e.target.closest(LP_TARGETS);
  if (!hit || document.querySelector("dialog[open]")) return;
  const slug = hit.dataset.slug || hit.closest("[data-slug]")?.dataset.slug;
  if (!slug) return;
  cancelLp();
  lpStart = { x: e.clientX, y: e.clientY };
  lpTimer = setTimeout(() => {
    lpStart = null;
    lpSuppressClick = true;
    navigator.vibrate?.(12);
    openCtx(slug);
    setTimeout(() => { lpSuppressClick = false; }, 700);
  }, 430);
}, { passive: true });
document.addEventListener("pointermove", e => {
  if (!lpStart) return;
  if (Math.abs(e.clientX - lpStart.x) > 9 || Math.abs(e.clientY - lpStart.y) > 9) cancelLp();
}, { passive: true });
document.addEventListener("pointerup", cancelLp, { passive: true });
document.addEventListener("pointercancel", cancelLp, { passive: true });
document.addEventListener("click", e => {
  if (!lpSuppressClick) return;
  // only the synthetic click on the long-pressed card is swallowed —
  // taps on the action sheet must pass through
  if (!e.target.closest(LP_TARGETS)) return;
  lpSuppressClick = false;
  e.preventDefault();
  e.stopPropagation();
}, true);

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
      <button class="short-act" data-act="listen" aria-label="Play simulated audio for ${b.t}">
        <span class="short-act-ic"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5-11-6.5Z" fill="currentColor" stroke="none"/></svg></span>
        <span class="act-label">Listen</span>
      </button>
    </div>`;

  el.querySelector('[data-act="save"]').addEventListener("click", () => toggleSaved(b.slug));
  el.querySelector('[data-act="listen"]').addEventListener("click", () => startDemo(b.slug, 1, true));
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
  /* swipe right anywhere in the feed to go home */
  let homeSwipe = null;
  shortsFeed.addEventListener("pointerdown", e => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    homeSwipe = { pid: e.pointerId, x: e.clientX, y: e.clientY };
  }, { passive: true });
  shortsFeed.addEventListener("pointerup", e => {
    if (!homeSwipe || e.pointerId !== homeSwipe.pid) return;
    const dx = e.clientX - homeSwipe.x;
    const dy = e.clientY - homeSwipe.y;
    homeSwipe = null;
    if (dx > 72 && Math.abs(dx) > Math.abs(dy) * 1.3) setView("home");
  }, { passive: true });
  shortsFeed.addEventListener("pointercancel", () => { homeSwipe = null; }, { passive: true });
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

/* ---------- install app ---------- */
const installSheet = document.getElementById("installSheet");
let installEvt = null;
window.addEventListener("beforeinstallprompt", e => {
  e.preventDefault();
  installEvt = e;
});
window.addEventListener("appinstalled", () => { installEvt = null; });
document.getElementById("installApp").addEventListener("click", async () => {
  if (installEvt){
    installEvt.prompt();
    try { await installEvt.userChoice; } catch {}
    installEvt = null;
    return;
  }
  openSheet(installSheet);
});
document.getElementById("installClose").addEventListener("click", () => animateClose(installSheet));
installSheet.addEventListener("cancel", e => { e.preventDefault(); animateClose(installSheet); });
installSheet.addEventListener("click", e => { if (e.target === installSheet) animateClose(installSheet); });

window.addEventListener("offline", () => showToast("You're offline — the app shell still works"));
window.addEventListener("online", () => showToast("Back online"));

/* ---------- reduce motion (system + in-app toggle) ---------- */
const motionRow = document.getElementById("motionToggle");
function paintMotion(){
  const on = systemReduce || readMotionPref();
  motionRow.setAttribute("aria-pressed", String(on));
  document.documentElement.classList.toggle("reduce-motion", on);
}
motionRow.addEventListener("click", () => {
  if (systemReduce){
    showToast("Your system already reduces motion");
    return;
  }
  try { localStorage.setItem(MOTION_KEY, readMotionPref() ? "full" : "reduce"); } catch {}
  reduceMotion = readMotionPref();
  paintMotion();
  navigator.vibrate?.(6);
});
paintMotion();

/* ---------- boot ---------- */
watchImages();
buildGenreTabs();
renderGrid();
buildBanner();
buildDiscovery();
renderHomeRows();
restorePlayer();
setView(new URLSearchParams(location.search).get("view") === "shorts" ? "shorts" : "home");
// deep link: ?book=slug opens that details sheet once; the URL is cleaned
// before the sheet pushes its own history entry, so back → clean home
const deepBook = new URLSearchParams(location.search).get("book");
if (deepBook && bySlug[deepBook]){
  const u = new URL(location.href);
  u.searchParams.delete("book");
  history.replaceState(null, "", u.pathname + (u.search ? u.search : "") + u.hash);
  openDrawer(bySlug[deepBook]);
}
// one orchestrated entrance: shelf, then the genre picker (rAF is paused in hidden tabs)
if (document.hidden) themeRoot.classList.add("boot-in");
else requestAnimationFrame(() => requestAnimationFrame(() => themeRoot.classList.add("boot-in")));

/* ---------- installable app: offline shell ---------- */
if ("serviceWorker" in navigator && location.protocol.startsWith("http")){
  addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
}

/* ---------- mouse/pen flick-scrolling for horizontal shelves ----------
   Touch pans natively; with a mouse or pen a shelf is untouchable unless we
   drive scrollLeft directly. The banner commits to the nearest card; free
   shelves glide with the release velocity. */
function enableDragScroll(el, snapStep){
  if (!el || el.dataset.dragscroll) return;
  el.dataset.dragscroll = "on";
  let d = null, v = 0, raf = 0, lastX = 0, lastT = 0, moved = 0;
  el.addEventListener("pointerdown", e => {
    if (e.pointerType === "touch") return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    cancelAnimationFrame(raf);
    raf = 0;
    d = { pid: e.pointerId, x: e.clientX, y: e.clientY, sl: el.scrollLeft, axis: null };
    v = 0; moved = 0;
    lastX = e.clientX;
    lastT = performance.now();
  });
  el.addEventListener("pointermove", e => {
    if (!d || e.pointerId !== d.pid) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    if (!d.axis){
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      if (Math.abs(dy) > Math.abs(dx)){ d = null; return; }
      d.axis = "x";
      el.classList.add("is-dragscroll");
      el.style.scrollSnapType = "none";
      try { el.setPointerCapture(e.pointerId); } catch {}
    }
    e.preventDefault();
    const now = performance.now();
    v = (e.clientX - lastX) / Math.max(8, now - lastT);
    lastX = e.clientX;
    lastT = now;
    moved = Math.max(moved, Math.abs(dx));
    el.scrollLeft = d.sl - dx;
  });
  const end = e => {
    if (!d || e.pointerId !== d.pid) return;
    const wasDrag = d.axis;
    d = null;
    el.classList.remove("is-dragscroll");
    if (!wasDrag) return;
    // a flick that ends on a card must not also open it
    if (moved > 6){
      const eat = ev => { ev.preventDefault(); ev.stopPropagation(); };
      window.addEventListener("click", eat, { capture: true });
      setTimeout(() => window.removeEventListener("click", eat, true), 350);
    }
    const step = snapStep ? snapStep() : 0;
    if (step){
      const target = Math.round(el.scrollLeft / step) * step;
      if (!reduceMotion) el.classList.add("is-settling");
      el.scrollTo({ left: target, behavior: reduceMotion ? "auto" : "smooth" });
      setTimeout(() => { el.style.scrollSnapType = ""; el.classList.remove("is-settling"); }, reduceMotion ? 0 : 420);
    } else {
      // pointer velocity is opposite to scrollLeft direction
      let speed = -v * 16;
      const glide = () => {
        speed *= .94;
        const max = el.scrollWidth - el.clientWidth;
        el.scrollLeft = Math.min(max, Math.max(0, el.scrollLeft + speed));
        if (Math.abs(speed) > .3) raf = requestAnimationFrame(glide);
        else { el.style.scrollSnapType = ""; raf = 0; }
      };
      if (Math.abs(speed) > .5) raf = requestAnimationFrame(glide);
      else el.style.scrollSnapType = "";
    }
  };
  el.addEventListener("pointerup", end);
  el.addEventListener("pointercancel", end);
}
enableDragScroll(bannerTrack, bannerStep);
enableDragScroll(genreRail);
