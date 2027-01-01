import { createClient } from "./api-client.mjs";
const APP_VERSION = "v305";
const backend = await createClient();
const appStorage = backend.storage;
const backendBooks = new Map(backend.books.map(book => [book.slug, book]));
const chapterMedia = slug => backendBooks.get(slug)?.chapters || [];
const escapeHTML = value => String(value).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);

const C = "assets/covers/";
const coverFor = slug => backendBooks.get(slug)?.coverUrl || C+slug+".webp";

const books = [
  { slug:"pride-and-prejudice", t:"Pride and Prejudice", a:"Jane Austen", tags:["Classics","Romance"], c:"#7a563f", mins:720 },
  { slug:"the-richest-man-in-babylon", t:"The Richest Man in Babylon", a:"George S. Clason", tags:["Business","Finance"], c:"#10243a", mins:240 },
  { slug:"as-a-man-thinketh", t:"As a Man Thinketh", a:"James Allen", tags:["Motivation","Mindset"], c:"#c84a2f", mins:60 },
  { slug:"renegade-immortal", t:"Renegade Immortal", a:"Er Gen", tags:["Xianxia","Adventure"], c:"#3a6c50" },
  { slug:"the-science-of-getting-rich", t:"The Science of Getting Rich", a:"Wallace D. Wattles", tags:["Business","Wealth","Motivation"], c:"#0b2b27", mins:150 },
  { slug:"meditations", t:"Meditations", a:"Marcus Aurelius", tags:["Classics","Motivation","Stoicism"], c:"#6e4b3e", mins:450 },
  { slug:"my-vampire-system", t:"My Vampire System", a:"Jksmanga", tags:["Action","Sci-fi"], c:"#633d36" },
  { slug:"the-art-of-money-getting", t:"The Art of Money Getting", a:"P. T. Barnum", tags:["Business","Wealth"], c:"#5a351f", mins:180 },
  { slug:"the-great-gatsby", t:"The Great Gatsby", a:"F. Scott Fitzgerald", tags:["Classics","Fiction"], c:"#1d5c82", mins:285 },
  { slug:"the-prophet", t:"The Prophet", a:"Kahlil Gibran", tags:["Motivation","Poetry","Classics"], c:"#5c2b27", mins:120 },
  { slug:"frankenstein", t:"Frankenstein", a:"Mary Shelley", tags:["Classics","Sci-fi"], c:"#5b3140", mins:510 },
  { slug:"remarried-empress", t:"Remarried Empress", a:"Alpha Tart", tags:["Drama","Josei"], c:"#ae6b31" },
  { slug:"the-art-of-war", t:"The Art of War", a:"Sun Tzu", tags:["Business","Strategy","Classics"], c:"#a57634", mins:90 },
  { slug:"the-game-of-life-and-how-to-play-it", t:"The Game of Life and How to Play It", a:"Florence Scovel Shinn", tags:["Motivation","Mindset"], c:"#2a4265", mins:120 },
  { slug:"the-picture-of-dorian-gray", t:"The Picture of Dorian Gray", a:"Oscar Wilde", tags:["Classics","Philosophy"], c:"#59412f", mins:540 },
  { slug:"hidden-marriage", t:"Hidden Marriage", a:"Jiong Jiong You Yao", tags:["Drama","Mature"], c:"#364db5" },
  { slug:"acres-of-diamonds", t:"Acres of Diamonds", a:"Russell H. Conwell", tags:["Business","Motivation"], c:"#1f6f68", mins:75 },
  { slug:"essays", t:"Essays", a:"Ralph Waldo Emerson", tags:["Motivation","Philosophy","Classics"], c:"#657048", mins:600 },
  { slug:"damn-reincarnation", t:"Damn Reincarnation", a:"Mogma", tags:["Fantasy","Action"], c:"#835f1e" },
  { slug:"short-works", t:"Short Works", a:"Epictetus", tags:["Motivation","Stoicism","Classics"], c:"#7b5a43", mins:360 },
  { slug:"jane-eyre", t:"Jane Eyre", a:"Charlotte Brontë", tags:["Classics","Romance"], c:"#4d4f44", mins:1140 },
  { slug:"the-martial-unity", t:"The Martial Unity", a:"Lord_Streak", tags:["Martial Arts","Xuanhuan"], c:"#76523f" },
  { slug:"the-way-to-wealth", t:"The Way to Wealth", a:"Benjamin Franklin", tags:["Business","Finance","Strategy"], c:"#2b4058", mins:45 },
  { slug:"moby-dick", t:"Moby-Dick", a:"Herman Melville", tags:["Classics","Adventure"], c:"#71734d", mins:1260 },
  { slug:"armipotent", t:"Armipotent", a:"HotIce", tags:["Action","Adventure"], c:"#a94a25" },
  { slug:"the-adventures-of-sherlock-holmes", t:"The Adventures of Sherlock Holmes", a:"Arthur Conan Doyle", tags:["Classics","Mystery"], c:"#6d2c23", mins:660 },
  { slug:"master-of-none", t:"Master Of None", a:"1King_Rep1", tags:["Fantasy","Comedy"], c:"#854747" },
  { slug:"little-women", t:"Little Women", a:"Louisa May Alcott", tags:["Classics","Drama"], c:"#8b5a44", mins:1080 },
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

for (const entry of backend.books) {
  const item={slug:entry.slug,t:entry.t,a:entry.a,tags:entry.tags,c:entry.c,mins:entry.chapters.reduce((n,c)=>n+c.duration,0)/60};
  const index=books.findIndex(b=>b.slug===entry.slug);
  if(index<0)books.unshift(item);else if(entry.chapters.length||entry.coverUrl)books[index]=item;
}
const bySlug = Object.fromEntries(books.map(b => [b.slug, b]));

const synopses = {
  "pride-and-prejudice": "Elizabeth Bennet has a sharp wit and no patience for pride. Fitzwilliam Darcy has a fortune, a family name and a great deal to learn about first impressions.",
  "the-richest-man-in-babylon": "In ancient Babylon, a poor scribe asks a wealthy merchant a simple question: how does money work? The answer becomes a set of enduring lessons in saving, investing and living below your means.",
  "as-a-man-thinketh": "James Allen's 1903 essay on how thought shapes character, circumstance and purpose.",
  "renegade-immortal": "A boy with mediocre talent claws his way onto the path of immortality.",
  "the-science-of-getting-rich": "Wallace D. Wattles makes a New Thought case that clear thought, gratitude and purposeful action are the mechanics of getting rich.",
  "meditations": "Private notes from a Roman emperor to himself: practical reflections on discipline, mortality, duty and keeping the mind steady in a turbulent world.",
  "my-vampire-system": "Everyone gets a vampire-like system at sixteen. Quinn gets the weakest one on record.",
  "the-art-of-money-getting": "P. T. Barnum distills a lifetime of showmanship and enterprise into plain rules for choosing work, avoiding debt and building a reputation worth keeping.",
  "the-great-gatsby": "Jay Gatsby fills his Long Island mansion with music and strangers, all for a green light across the bay.",
  "the-prophet": "Kahlil Gibran's sequence of poems on love, work, freedom and loss, given as a farewell before a ship returns to sea.",
  "frankenstein": "Victor Frankenstein gives life to a creature made from death, then abandons it. What follows is less a monster story than a reckoning with creation and responsibility.",
  "remarried-empress": "Navier was the perfect empress: poised, dutiful and unloved. When the emperor brings a mistress into the palace, she accepts an offer of divorce and a new crown.",
  "the-art-of-war": "Sun Tzu's thirteen compact chapters on preparation, position and psychology remain a sharp manual for strategy far beyond the battlefield.",
  "the-game-of-life-and-how-to-play-it": "Florence Scovel Shinn's 1925 classic applies intuition, speech and faith to everyday life, arguing that what we habitually expect becomes the pattern we live.",
  "the-picture-of-dorian-gray": "A beautiful young man wishes that his portrait would age instead of him. As the painting records every choice, Dorian tests how far a charmed life can go.",
  "hidden-marriage": "A stay-at-home mother returns to the spotlight, hiding the father of her children from the entire entertainment industry.",
  "acres-of-diamonds": "Russell H. Conwell's famous lecture argues that opportunity is usually found by looking closely at the ground already under our feet.",
  "essays": "Ralph Waldo Emerson's essential essays, including ‘Self-Reliance’ and ‘Compensation’, on trusting conscience and living by principle.",
  "damn-reincarnation": "A demon king killed at the height of his power wakes in a body barely strong enough to lift a sword, and starts over.",
  "short-works": "George Long's translation of Epictetus gathers the Enchiridion and related writings into a practical manual for separating what is in our power from what is not.",
  "jane-eyre": "Orphaned and overlooked, Jane Eyre takes a post as a governess at Thornfield Hall, where she falls for a man with a secret locked in the attic.",
  "the-martial-unity": "A young fighter is reborn into a world where martial arts rule everything and experience is the only currency of survival.",
  "the-way-to-wealth": "Benjamin Franklin's Poor Richard turns thrift, industry and patience into a brisk set of maxims for getting ahead.",
  "moby-dick": "Ishmael signs aboard the Pequod under Captain Ahab, whose hunt for the white whale turns the open sea into an obsession with no horizon.",
  "armipotent": "A soldier killed in a doomed last stand wakes in a magical world with a system, a weapon and a second chance.",
  "the-adventures-of-sherlock-holmes": "Twelve cases from Baker Street: Holmes reads clues that others miss, while Dr. Watson turns each puzzle into one of literature's great adventures.",
  "master-of-none": "Rein solves other people's impossible quests for a price, and every price is paid in full.",
  "little-women": "Meg, Jo, Beth and Amy grow up poor, proud and close in a New England household, through work, art, friendship and loss.",
  "the-god-eater": "In a world devoured by gods, one boy is born to bite back.",
  "reborn-as-an-extra": "Reborn into the story he was reading, an overlooked extra starts changing the scenes he knows by heart.",
  "death-and-me": "Reincarnated as twins with a system built for two, death is the only thing they cannot outrun.",
  "the-first-legendary-beast-master": "Eusebio awakens the power to command beasts in a world that hunts them.",
  "reincarnated-as-a-fox-with-system": "A man dies and wakes as a fox in a world where only humans get stronger. Then his system says otherwise.",
  "warlock-of-the-magus-world": "A scientist's mind in a cruel magus world treats power as an experiment and every rival as a variable.",
  "the-knights-mysterious-maid": "A knight returns from war to find a maid who knows more about his estate than he does.",
  "sleeping-with-the-ceo": "One reckless contract, one ruthless CEO, and a deal that was never supposed to become a life.",
  "alchemy-emperor-of-the-divine-dao": "An alchemy emperor reborn in the body of a discarded heir turns pills into a kingdom.",
  "path-to-immortality-begins-with-marriage": "In a world where cultivation demands a partner, the weakest candidate proposes to the strongest enemy.",
  "reincarnation-of-the-strongest-sword-god": "The game that ruled a generation shuts down, and its greatest player wakes up ten years in the past."
};

function chaptersFor(slug){
  const actual=chapterMedia(slug);
  return actual.length?actual.map(c=>c.title):["Not yet available"];
}

const MOTION_KEY = "sdabnovel-motion";
function readMotionPref(){
  try { return appStorage.getItem(MOTION_KEY) === "reduce"; } catch { return false; }
}
const systemReduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
let reduceMotion = systemReduce || readMotionPref();
/* ?slow=8 stretches the player morph so it can be inspected frame by frame.
   Every duration in that transition reads --mo, so nothing is left running at
   normal speed while the rest is dragged out. */
const MOTION_SLOW = (() => {
  const v = new URLSearchParams(location.search).get("slow");
  if (v === null) return 1;
  const n = parseFloat(v);
  return Number.isFinite(n) && n > 0 ? Math.min(n, 40) : 8;
})();
const moMs = ms => Math.round(ms * MOTION_SLOW);
document.documentElement.style.setProperty("--mo", String(MOTION_SLOW));

/* ---------- saved library (localStorage) ---------- */
const SAVED_KEY = "sdabnovel-saved";
function readSaved(){
  try {
    const raw = JSON.parse(appStorage.getItem(SAVED_KEY) || "[]");
    return new Set(Array.isArray(raw) ? raw.filter(s => bySlug[s]) : []);
  } catch { return new Set(); }
}
const savedSlugs = readSaved();
function persistSaved(){
  try { appStorage.setItem(SAVED_KEY, JSON.stringify([...savedSlugs])); } catch {}
}

/* ---------- theme ---------- */
/* The head script has already applied the theme before first paint; this only
   owns switching and persistence. */
const root = document.body;
const themeRoot = document.documentElement;
const metaTheme = document.getElementById("metaTheme");
const statusBarMeta = document.getElementById("statusBarMeta");
const THEME_BAR = { light: "#f2f2f7", dark: "#000000" };
const paramTheme = new URLSearchParams(location.search).get("theme");
const hasParamTheme = paramTheme === "dark" || paramTheme === "light";
const systemTheme = matchMedia("(prefers-color-scheme: dark)");
systemTheme.addEventListener("change", event => {
  if (!hasParamTheme && !appStorage.getItem("sdabnovel-theme")) setTheme(event.matches, false);
});

/* The Qoder Sites host injects a bottom-right watermark. Reserve its strip only
   while the badge is actually visible: a dismissed badge stays in the DOM at
   zero size, so matching its presence left the dock floating permanently high. */
let hostBadge = null, hostBadgeRO = null;
function hostBadgeShown(){
  if (!hostBadge || !hostBadge.isConnected) return false;
  const r = hostBadge.getBoundingClientRect();
  if (r.width < 2 || r.height < 2) return false;
  const cs = getComputedStyle(hostBadge);
  return cs.display !== "none" && cs.visibility !== "hidden" && parseFloat(cs.opacity) > .05;
}
function syncHostBadge(){
  themeRoot.classList.toggle("has-host-badge", hostBadgeShown());
}
function watchHostBadge(){
  const el = document.getElementById("qoder-sites-watermark");
  if (el !== hostBadge){
    hostBadgeRO?.disconnect();
    hostBadge = el;
    if (el && typeof ResizeObserver === "function"){
      hostBadgeRO = new ResizeObserver(syncHostBadge);
      hostBadgeRO.observe(el);
    }
  }
  syncHostBadge();
}
new MutationObserver(() => {
  if (hostBadge && hostBadge.isConnected) return;
  watchHostBadge();
}).observe(document.documentElement, { childList: true, subtree: true });
document.addEventListener("click", e => {
  if (hostBadge && (e.target === hostBadge || e.composedPath?.().includes(hostBadge))) requestAnimationFrame(syncHostBadge);
}, true);
watchHostBadge();

function setTheme(dark, persist = true, origin){
  const apply = () => {
    themeRoot.classList.toggle("theme-dark", dark);
    themeRoot.classList.toggle("theme-light", !dark);
    themeRoot.style.colorScheme = dark ? "dark" : "light";
    metaTheme.content = THEME_BAR[dark ? "dark" : "light"];
    if (statusBarMeta) statusBarMeta.content = dark ? "black-translucent" : "default";
    if (persist) appStorage.setItem("sdabnovel-theme", dark ? "dark" : "light");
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
let booted = false;
let shortsOrigin = null;
const viewScroll = { home: 0, library: 0, community: 0, profile: 0 };
let currentBook = bySlug["renegade-immortal"];
let currentChapterNo = 1;

const drawer = document.getElementById("drawer");
const inner = document.getElementById("drawerInner");
const drawerScrim = document.getElementById("drawerScrim");
const barTitle = document.getElementById("barTitle");
const VIEW_TITLES = { home: "Home", library: "Library", community: "Community", profile: "Profile", shorts: "" };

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
let scrollLockY = 0;
/* the player is outside the modal stack, so it keeps its own history entry:
   back minimises it instead of leaving the app */
let npHistory = false;
/* inside a host frame (the Sites preview) history belongs to the host: pushing
   and popping entries there walks out of the app and reloads it on close */
const framedApp = (() => { try { return window.top !== window; } catch (e) { return true; } })();

function restoreDialogOpener(dialog){
  const opener = dialog.__opener;
  dialog.__opener = null;
  if (!opener || !opener.isConnected || typeof opener.focus !== "function") return;
  if (opener.closest("[hidden]")) return;
  requestAnimationFrame(() => {
    try { opener.focus({ preventScroll: true }); } catch {}
  });
}

function openSheet(dialog, opener){
  clearTimeout(dialog.__closeTimer);
  dialog.classList.remove("is-closing");
  if (!dialog.open){
    if (dialog !== np){
      dialog.__opener = opener instanceof HTMLElement ? opener : (document.activeElement instanceof HTMLElement ? document.activeElement : null);
    }
    // the player lives outside the modal layer: it has to rest as the mini
    // player while the page underneath stays interactive
    if (dialog === np) dialog.show(); else dialog.showModal();
  }
  if (!root.classList.contains("has-modal")){
    scrollLockY = window.scrollY;
    root.classList.add("has-modal");
  }
  if (dialog !== np){
    if (!modalStack.includes(dialog)) modalStack.push(dialog);
    clearTimeout(endSessionTimer);
    if (!modalSession){
      modalSession = true;
      if (!framedApp) history.pushState({ sdabModal: 1 }, "");
    }
  }
}
/* The parked mini player is still an open dialog, but it lives on the page
   rather than above it: it must not keep body scroll locked after a layer
   closes. Only a real modal (or the expanded player) blocks scroll. */
function modalBlocksScroll(){
  for (const d of document.querySelectorAll("dialog[open]")){
    if (d.id !== "np" || !d.classList.contains("is-bar")) return true;
  }
  return false;
}
function releaseScrollLock(){
  if (modalBlocksScroll()) return false;
  root.classList.remove("has-modal");
  root.style.paddingInlineEnd = "";
  /* the scroll lock must hand the page back exactly where it was left,
     or the feed jumps under the player as it closes */
  if (scrollLockY){ window.scrollTo(0, scrollLockY); scrollLockY = 0; }
  return true;
}
function closeSheet(dialog){
  const inStack = modalStack.indexOf(dialog);
  if (inStack >= 0) modalStack.splice(inStack, 1);
  if (dialog.open) dialog.close();
  /* the chapters picker is a mode of the toc dialog: reset it with the close
     itself, not only on the async `close` event */
  if (dialog === toc){
    tocPickerSlug = null;
    toc.classList.remove("is-picker");
  }
  releaseScrollLock();
  restoreDialogOpener(dialog);
  if (!modalStack.length && modalSession){
    // defer the history pop a tick so close-then-open (menu → sheet) reuses
    // the same entry instead of racing a traversal
    clearTimeout(endSessionTimer);
    endSessionTimer = setTimeout(() => {
      if (modalStack.length || !modalSession) return;
      if (framedApp){ modalSession = false; return; }
      // only ever pop the entry this session pushed: a blind back() can leave
      // the app and reload it when the entry is already gone
      if (!history.state || !history.state.sdabModal){ modalSession = false; return; }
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
  if (dialog === drawer) drawerReset();
  if (dialog === toc){
    tocPickerSlug = null;
    toc.classList.remove("is-picker");
  }
  if (dialog.open) dialog.close();
  releaseScrollLock();
  restoreDialogOpener(dialog);
}
window.addEventListener("popstate", ev => {
  if (suppressPop){
    suppressPop = false;
    modalSession = false;
    return;
  }
  const top = modalStack.pop();
  if (top){
    hardCloseDialog(top);
    if (modalStack.length){
      // more sheets are stacked under this one: leave a fresh checkpoint entry
      history.pushState({ sdabModal: 1 }, "");
      modalSession = true;
    } else {
      modalSession = false;
    }
    return;
  }
  if (np.open && npHistory && !np.classList.contains("is-bar")){
    npHistory = false;
    enterBar();
    return;
  }
  modalSession = false;
  // back walks the tabs: each view entry carries the tab it was left on
  const st = ev.state;
  if (st && st.sdabView && VIEW_TITLES.hasOwnProperty(st.sdabView) && st.sdabView !== currentView){
    setView(st.sdabView, { fromHistory: true });
  }
});
function animateClose(dialog, ms = 260){
  if (!dialog.open) return;
  if (dialog === drawer){ requestCloseDrawer(); return; }
  if (reduceMotion){ closeSheet(dialog); return; }
  dialog.classList.add("is-closing");
  clearTimeout(dialog.__closeTimer);
  dialog.__closeTimer = setTimeout(() => closeSheet(dialog), ms);
}

/* ---------- views + dock ---------- */
const views = document.querySelectorAll(".view");
/* views are history entries too: back walks the tabs, and the URL carries the
   tab so a refresh, share or home-screen shortcut opens where it points */
function syncViewUrl(name, replace){
  if (framedApp) return;
  try {
    const u = new URL(location.href);
    if (name === "home") u.searchParams.delete("view");
    else u.searchParams.set("view", name);
    const url = u.pathname + (u.search ? u.search : "") + u.hash;
    if (replace) history.replaceState({ sdabView: name, pushed: false }, "", url);
    else history.pushState({ sdabView: name, pushed: true }, "", url);
  } catch {}
}
function setView(name, opts){
  if (!VIEW_TITLES.hasOwnProperty(name)) name = "home";
  const prev = currentView;
  const prevY = window.scrollY; // read before hiding the old view clamps it
  currentView = name;
  const pushing = prev !== name && booted && !(opts && opts.fromHistory);
  if (pushing){
    if (name === "shorts" && !framedApp) shortsOrigin = prev;
    syncViewUrl(name, !!(opts && opts.replace));
  }
  // the bar title changes with the view: it must land, not animate as if the
  // page had scrolled under it
  themeRoot.classList.add("is-switching");
  views.forEach(v => v.classList.toggle("is-active", v.dataset.view === name));
  root.classList.toggle("view-home", name === "home");
  barTitle.textContent = VIEW_TITLES[name] || "";
  document.querySelectorAll(".dock-item, .desk-link").forEach(btn => {
    const active = btn.dataset.viewBtn === (name === "shorts" ? "community" : name);
    btn.classList.toggle("is-active", active);
    if (active) btn.setAttribute("aria-current", "page"); else btn.removeAttribute("aria-current");
    if (active && prev !== name) navigator.vibrate?.(8);
  });
  syncDockThumb();
  root.classList.toggle("shorts-open", name === "shorts");
  if (name === "library") renderLibrary();
  if (name === "community") renderCommunity();
  if (name === "profile"){ paintLibUser(); paintProfileGate(); }
  if (name === "shorts"){ buildShorts(); requestAnimationFrame(activateCurrentShort); }
  // tabs remember where you were, as on iOS — instant, never smooth
  if (prev !== name && prev in viewScroll) viewScroll[prev] = prevY;
  if (name !== "shorts") window.scrollTo({ top: viewScroll[name] || 0, behavior: "instant" });
  paintTitle();
  requestAnimationFrame(() => requestAnimationFrame(() => themeRoot.classList.remove("is-switching")));
}
document.querySelectorAll("[data-view-btn]").forEach(b => b.addEventListener("click", () => {
  const next = b.dataset.viewBtn;
  // tapping the active tab again returns to the top, as on iOS
  if (next === currentView){
    navigator.vibrate?.(6);
    window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" });
    return;
  }
  // Shorts is a branch off its origin tab, never a stop stacked on top of it
  if (currentView === "shorts"){
    const st = history.state;
    if (!framedApp && st && st.sdabView === "shorts" && st.pushed && next === shortsOrigin){
      history.back();
      return;
    }
    setView(next, { replace: true });
    return;
  }
  setView(next);
}));
/* Shorts is a branch off whichever tab opened it: back returns there, and a
   direct or cold launch falls back to Home */
function leaveShorts(){
  const st = history.state;
  if (!framedApp && st && st.sdabView === "shorts" && st.pushed && shortsOrigin){
    history.back();
    return;
  }
  shortsOrigin = null;
  setView("home", { fromHistory: true });
  syncViewUrl("home", true);
}
document.getElementById("shortsBack").addEventListener("click", leaveShorts);

/* iOS 26 tab selection: a tinted capsule slides between dock items */
const dockItemsEl = document.querySelector(".dock-items");
const dockThumb = document.createElement("span");
dockThumb.className = "dock-thumb";
if (typeof dockThumb.animate === "function") dockThumb.classList.add("has-waapi");
dockThumb.setAttribute("aria-hidden", "true");
dockItemsEl.insertBefore(dockThumb, dockItemsEl.firstChild);
function syncDockThumb(allowMotion = true){
  const on = dockItemsEl.querySelector('[aria-current="page"]');
  if (!on || !on.offsetWidth) return;
  const w = on.offsetWidth, x = on.offsetLeft;
  const ready = dockThumb.classList.contains("is-ready");
  const moving = ready && allowMotion && dockThumb.classList.contains("has-waapi") && !reduceMotion;
  let fromX = x, fromW = w;
  if (moving){
    const cs = getComputedStyle(dockThumb);
    try { const m = new DOMMatrixReadOnly(cs.transform); if (Number.isFinite(m.m41)) fromX = m.m41; } catch {}
    fromW = parseFloat(cs.inlineSize) || w;
  }
  dockThumb.getAnimations?.().forEach(a => a.cancel());
  dockThumb.style.inlineSize = w + "px";
  dockThumb.style.transform = `translateX(${x}px)`;
  if (moving && (Math.abs(fromX - x) > .5 || Math.abs(fromW - w) > .5)){
    const dist = Math.abs(x - fromX);
    const stretch = 1 + Math.min(.10, dist / 2800);
    dockThumb.animate([
      { transform: `translateX(${fromX}px) scaleX(${(fromW / w).toFixed(3)})` },
      { offset: .45, transform: `translateX(${(fromX + (x - fromX) * .55).toFixed(1)}px) scaleX(${stretch.toFixed(3)})` },
      { offset: .78, transform: `translateX(${(fromX + (x - fromX) * .92).toFixed(1)}px) scaleX(${(1 - (stretch - 1) * .35).toFixed(3)})` },
      { transform: `translateX(${x}px) scaleX(1)` }
    ], { duration: 460, easing: "cubic-bezier(.32,.72,0,1)" });
  }
}
syncDockThumb(false);
setTimeout(() => dockThumb.classList.add("is-ready"), 40);

/* ---------- pull to refresh (home) ---------- */
const workspace = document.querySelector(".workspace");
const ptrEl = document.getElementById("ptr");
const ptrLabel = document.getElementById("ptrLabel");
const PTR_MAX = 104;
const PTR_START = 18;
const PTR_TRIGGER = 150;
const PTR_SPAN = 280;
let ptrPull = null;

function ptrPaintVisual(o, r){
  ptrEl.style.setProperty("--ptr-o", o);
  ptrEl.style.setProperty("--ptr-r", r);
}
function ptrClear(){
  ptrPull = null;
  workspace.classList.remove("is-pulling");
  workspace.style.transform = "";
  ptrPaintVisual("0", "0");
  ptrEl.classList.remove("is-refreshing", "is-armed");
  if (ptrLabel) ptrLabel.textContent = "Pull to refresh";
}
document.getElementById("mainContent").addEventListener("touchstart", e => {
  if (currentView !== "home" || window.scrollY > 0 || e.touches.length !== 1) return;
  if (document.querySelector("dialog[open]")) return;
  ptrPull = { y: e.touches[0].clientY, dy: 0, armed: false };
}, { passive: true });
window.addEventListener("touchmove", e => {
  if (!ptrPull) return;
  const dy = e.touches[0].clientY - ptrPull.y;
  if (dy <= 0){
    if (!ptrPull.dy) ptrPull = null;
    else {
      ptrPull.dy = 0;
      ptrPull.armed = false;
      workspace.classList.remove("is-pulling");
      workspace.style.transform = "";
      ptrEl.classList.remove("is-armed");
      ptrPaintVisual("0", "0");
      if (ptrLabel) ptrLabel.textContent = "Pull to refresh";
    }
    return;
  }
  if (dy < PTR_START) return;
  const travel = dy - PTR_START;
  const progress = Math.min(1, travel / PTR_SPAN);
  const eased = 1 - (1 - progress) * (1 - progress);
  const pull = PTR_MAX * eased;
  ptrPull.dy = dy;
  workspace.classList.add("is-pulling");
  workspace.style.transform = `translateY(${pull.toFixed(1)}px)`;
  const ready = dy >= PTR_TRIGGER;
  if (ready !== ptrPull.armed){
    ptrPull.armed = ready;
    ptrEl.classList.toggle("is-armed", ready);
    if (ptrLabel) ptrLabel.textContent = ready ? "Release to refresh" : "Pull to refresh";
    if (ready) navigator.vibrate?.(8);
  }
  ptrPaintVisual(Math.min(1, travel / 90).toFixed(2), Math.min(180, (pull / PTR_MAX) * 180).toFixed(0));
}, { passive: true });
window.addEventListener("touchend", () => {
  if (!ptrPull) return;
  const dy = ptrPull.dy;
  ptrPull = null;
  workspace.classList.remove("is-pulling");
  ptrEl.classList.remove("is-armed");
  if (dy >= PTR_TRIGGER){
    ptrEl.classList.add("is-refreshing");
    if (ptrLabel) ptrLabel.textContent = "Refreshing";
    workspace.style.transform = "translateY(60px)";
    const wait = reduceMotion ? 80 : 650;
    setTimeout(() => {
      buildDiscovery();
      buildShelves();
      renderGrid();
      showToast("Up to date");
      workspace.style.transform = "";
      setTimeout(() => {
        ptrEl.classList.remove("is-refreshing");
        ptrPaintVisual("0", "0");
        if (ptrLabel) ptrLabel.textContent = "Pull to refresh";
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
    document.documentElement.classList.toggle("is-scrolled", window.scrollY > 6);
    paintTitle();
    scrollTick = false;
  });
}, { passive: true });
window.addEventListener("resize", () => {
  paintTitle();
  syncThumb();
  syncDockThumb(false);
  syncSegThumb(document.getElementById("libSeg"));
  syncSegThumb(document.getElementById("themeSeg"));
  updateRailFade();
});

/* ---------- genre browse: framed tab strip + column grid ---------- */
const genreRail = document.getElementById("genreTabs");
const genrePanel = document.getElementById("genrePanel");
const genreHead = document.querySelector(".genre-sec .sec-head");
const gridEl = document.getElementById("bookGrid");
const gridCount = document.getElementById("gridCount");
let activeTag = null;
const FEATURED_TAGS = ["Classics","Business","Motivation","Fantasy","Romance","Sci-fi","Action","Adventure"];

function genreBooks(tag){ return books.filter(b => b.tags.includes(tag)); }

/* one glyph per top genre; the long tail falls back to a bookmark */
const GENRE_ICONS = {
  Action: '<path d="M13 3 5 14h6l-1 7 8-11h-6z"/>',
  Fantasy: '<path d="M4 18h16M5 18l-1-9 5 4 3-7 3 7 5-4-1 9"/>',
  Adventure: '<circle cx="12" cy="12" r="8.5"/><path d="M15.2 8.8l-2 4.4-4.4 2 2-4.4z"/>',
  Drama: '<path d="M4 6h16v6a8 8 0 0 1-16 0z"/><path d="M9 10.4h.01M15 10.4h.01"/><path d="M9.5 13.6q2.5 2.4 5 0"/>',
  Romance: '<path d="M12 20s-6.5-4.2-8.4-8A4.9 4.9 0 0 1 12 7.6 4.9 4.9 0 0 1 20.4 12c-1.9 3.8-8.4 8-8.4 8z"/>',
  "Sci-fi": '<circle cx="12" cy="12" r="4.4"/><ellipse cx="12" cy="12" rx="9.2" ry="3.4" transform="rotate(-22 12 12)"/>',
  Xianxia: '<circle cx="12" cy="12" r="8.5"/><path d="M12 3.5a4.25 4.25 0 0 1 0 8.5 4.25 4.25 0 0 0 0 8.5"/><path d="M12 7.7h.01M12 16.3h.01"/>',
  Classics: '<path d="M4 5.5c2.7-.8 5.3-.2 8 1.2 2.7-1.4 5.3-2 8-1.2v12.5c-2.7-.7-5.3-.1-8 1.3-2.7-1.4-5.3-2-8-1.3z"/><path d="M12 6.7v12.6"/>',
  Business: '<rect x="3.5" y="7" width="17" height="12" rx="2"/><path d="M9 7V5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5V7M3.5 12h17"/>',
  Motivation: '<path d="M12 21c3.5 0 6-2.6 6-6 0-2.3-1.2-4.4-3.5-6.2-.2 1.5-.9 2.7-2 3.8.2-3.4-1.1-7.2-4.5-9.6.2 3.2-.8 5.6-2.1 7.4C5.1 11.9 5 13.8 5 15c0 3.4 2.7 6 7 6Z"/><path d="M12 17.5c1.5-.4 2.3-1.6 2.2-3.1"/>',
  Philosophy: '<path d="M8.8 17.5h6.4M9.8 20.5h4.4M8 15.8A6.2 6.2 0 1 1 16 15.8c-.7.6-1.1 1.4-1.2 2.2H9.2c-.1-.8-.5-1.6-1.2-2.2Z"/>',
  Stoicism: '<path d="M4 9.5 12 4l8 5.5M5.5 10v8.5M9.5 10v8.5M14.5 10v8.5M18.5 10v8.5M4 20h16"/>',
  Finance: '<circle cx="12" cy="12" r="8.5"/><path d="M14.8 9.2c-.5-.8-1.5-1.2-2.8-1.2-1.7 0-2.8.8-2.8 2 0 1.4 1.2 1.8 2.8 2.1 1.7.3 2.8.8 2.8 2.2 0 1.3-1.2 2.2-2.9 2.2-1.4 0-2.5-.5-3-1.4M12 6.4v11.2"/>',
  Wealth: '<path d="M4 8.5h16v11H4zM7 8.5V6.8A1.8 1.8 0 0 1 8.8 5h6.4A1.8 1.8 0 0 1 17 6.8v1.7M12 11.5v5M14.2 12.5c-.3-.5-.9-.8-1.8-.8-1 0-1.8.5-1.8 1.2 0 .9.7 1.2 1.8 1.4 1.1.2 1.8.6 1.8 1.4 0 .8-.8 1.3-1.8 1.3-.9 0-1.6-.3-1.9-.9"/>',
  Strategy: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><path d="M12 12l6-6"/>',
  Mindset: '<path d="M9.5 20v-3.1a7 7 0 1 1 6.8-8.9c.8.6 1.4 1.5 1.7 2.5l1.5.8-1.4 1.5.2 2.2h-2.7V18l-2 2z"/>',
  Mystery: '<circle cx="10.8" cy="10.8" r="6.8"/><path d="m15.8 15.8 4.4 4.4M8.7 10.8a2.1 2.1 0 1 1 3.4 1.6c-.8.6-1.1 1-1.1 1.9M10.9 16h.01"/>',
  Poetry: '<path d="M19 4c-7 1-11 5-12 11L4 20l5-3c5-1 9-5 10-13Z"/><path d="M8 16l7-7"/>',
  Economics: '<path d="M4 19h16M6 16l4-5 3 2 5-7"/><path d="M15 6h3v3"/>',
  Success: '<path d="M12 3.5l2.5 5.2 5.8.8-4.2 4 1 5.8-5.1-2.8-5.1 2.8 1-5.8-4.2-4 5.8-.8z"/>'
};
const GENRE_ICON_DEFAULT = '<path d="M6 4h12v16l-6-4-6 4z"/>';

function genreIcon(tag){
  return `<span class="genre-ic" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${Object.hasOwn(GENRE_ICONS,tag)?GENRE_ICONS[tag]:GENRE_ICON_DEFAULT}</svg></span>`;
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
  if (!tag || [...genreRail.querySelectorAll(".genre-tab")].some(el=>el.dataset.tag===tag)) return;
  const first = genreRail.querySelector(".genre-tab");
  genreRail.insertBefore(genreTab(tag, () => setGenre(tag === activeTag ? null : tag)), first ? first.nextSibling : null);
}

function buildGenreTabs(){
  genreRail.innerHTML = "";
  genreRail.appendChild(genreThumb);
  genreRail.appendChild(genreTab("", () => setGenre(null)));
  FEATURED_TAGS.forEach(tag => {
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

/* ---------- home front door: trending strip + genre shortcuts ----------
   The first screen answers "what do I read next": the top-ranked books carry
   live numbers and a one-tap Listen, and the chips jump straight into Browse. */
const trendRail = document.getElementById("trendRail");

const trendDots = document.getElementById("trendDots");
let trendIdx = 0;
let trendAuto = true;
let trendTimer = 0;
const TREND_DWELL = 5600;

function stopTrendAuto(){
  if (!trendAuto) return;
  trendAuto = false;
  clearTimeout(trendTimer);
  if (trendDots) trendDots.classList.add("is-manual");
}

function queueTrendAuto(){
  clearTimeout(trendTimer);
  if (!trendAuto || !trendRail) return;
  const panels = trendRail.querySelectorAll(".trend-panel");
  if (panels.length < 2) return;
  trendTimer = setTimeout(() => {
    if (!trendAuto) return;
    if (reduceMotion || document.hidden || currentView !== "home"){ queueTrendAuto(); return; }
    const first = panels[0];
    const gap = parseFloat(getComputedStyle(trendRail).columnGap) || 0;
    const s = first.offsetWidth + gap;
    if (!s){ queueTrendAuto(); return; }
    trendRail.scrollTo({ left: ((trendIdx + 1) % panels.length) * s, behavior: "smooth" });
    queueTrendAuto();
  }, TREND_DWELL);
}

/* the square panel crops the 3:4 cover, so its aura comes from the crop itself:
   draw the visible square (y 10%..85% of the source, like object-position 30%)
   into a tiny canvas, average the colourful pixels, lift enough to read */
function coverAuraFromImage(img){
  try {
    const N = 20;
    const c = document.createElement("canvas");
    c.width = N; c.height = N;
    const g = c.getContext("2d", { willReadFrequently: true });
    const sw = img.naturalWidth, sh = img.naturalHeight;
    if (!sw || !sh) return "";
    g.drawImage(img, 0, sh * 0.10, sw, sh * 0.75, 0, 0, N, N);
    const d = g.getImageData(0, 0, N, N).data;
    let r = 0, gr = 0, b = 0, n = 0;
    for (let i = 0; i < d.length; i += 4){
      const R = d[i], G = d[i + 1], B = d[i + 2];
      const mx = Math.max(R, G, B), mn = Math.min(R, G, B);
      const sat = mx ? (mx - mn) / mx : 0;
      const lum = (0.299 * R + 0.587 * G + 0.114 * B) / 255;
      const w = (0.18 + sat * 2.4) * (0.3 + Math.min(1, lum * 1.7));
      r += R * w; gr += G * w; b += B * w; n += w;
    }
    if (!n) return "";
    r /= n; gr /= n; b /= n;
    const m = (r + gr + b) / 3;
    r = m + (r - m) * 1.45; gr = m + (gr - m) * 1.45; b = m + (b - m) * 1.45;
    const hi = Math.max(r, gr, b);
    const lift = hi < 96 ? 96 / Math.max(1, hi) : hi > 190 ? 190 / hi : 1;
    r *= lift; gr *= lift; b *= lift;
    const hex = v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0");
    return "#" + hex(r) + hex(gr) + hex(b);
  } catch { return ""; }
}

function renderTrend(){
  if (!trendRail) return;
  const ranked = books.map(b => ({ b, s: catalogStats(b) }))
    .sort((x, y) => y.s.listensN - x.s.listensN)
    .slice(0, 4);
  if (!ranked.length) return;
  trendIdx = 0;
  root.style.setProperty("--home-aura", ranked[0].b.c);
  trendRail.innerHTML = ranked.map(({ b, s }, i) => {
    const first = i === 0;
    const meta = metaFor(b.slug);
    const quote = quoteFor(b.slug);
    return `<article class="trend-panel" data-slug="${b.slug}" style="--aura:${b.c};--art:url('${coverFor(b.slug)}')">
      <span class="trend-bloom" aria-hidden="true"></span>
      <span class="trend-stage">
        <img class="trend-bg" src="${coverFor(b.slug)}" alt="" loading="${first ? "eager" : "lazy"}"${first ? ' fetchpriority="high"' : ""} decoding="async" width="480" height="640" />
      </span>
      <span class="trend-shade" aria-hidden="true"></span>
      <button class="trend-hit" type="button" aria-label="${escapeHTML(b.t)} by ${escapeHTML(b.a)} — open details"></button>
      <div class="trend-body">
        <p class="trend-kicker"><span class="trend-kicker-dot" aria-hidden="true"></span>Trending · No. ${i + 1} today</p>
        <h3 class="trend-title">${escapeHTML(b.t)}</h3>
        <p class="trend-byline">${escapeHTML(b.a)}</p>
        <p class="trend-chips"><span class="t-chip">${s.rating} rating</span><span class="t-chip">${chapterMedia(b.slug).length} chapters</span><span class="t-chip">${chapterMedia(b.slug).length?fmtTotal(meta.total).replace(" ", "\u00a0"):"Not available"}</span><span class="t-chip">${s.listens} listens</span></p>
        <p class="trend-quote">“${escapeHTML(quote)}”</p>
        <button class="trend-cta" type="button" aria-label="Listen now: ${escapeHTML(b.t)}">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7.5 5.2v13.6L19 12 7.5 5.2Z" fill="currentColor" stroke="none"/></svg>
          <span>Listen now</span>
        </button>
      </div>
    </article>`;
  }).join("");
  if (trendDots){
    trendDots.innerHTML = ranked.map((_, i) => `<span class="trend-dot${i === 0 ? " is-on" : ""}"></span>`).join("");
    trendDots.classList.remove("is-manual");
  }
  const panels = [...trendRail.querySelectorAll(".trend-panel")];
  const dots = trendDots ? [...trendDots.querySelectorAll(".trend-dot")] : [];
  panels.forEach((panel, k) => {
    panel.classList.toggle("is-current", k === 0);
    const b = bySlug[panel.dataset.slug];
    const img = panel.querySelector(".trend-bg");
    const applyAura = () => {
      const col = coverAuraFromImage(img);
      if (!col) return;
      panel.style.setProperty("--aura", col);
      panel.dataset.aura = col;
      if (panel.classList.contains("is-current")) root.style.setProperty("--home-aura", col);
    };
    if (img.complete && img.naturalWidth) applyAura();
    else img.addEventListener("load", applyAura, { once: true });
    panel.querySelector(".trend-hit").addEventListener("click", () => openDrawer(b));
    panel.querySelector(".trend-cta").addEventListener("click", () => {
      startPlayback(b.slug, 1, true);
      openNpFromMini();
    });
  });
  const step = () => {
    const first = panels[0];
    if (!first) return 0;
    const gap = parseFloat(getComputedStyle(trendRail).columnGap) || 0;
    return first.offsetWidth + gap;
  };
  let raf = 0;
  trendRail.addEventListener("scroll", () => {
    if (raf) return;
    raf = requestAnimationFrame(() => {
      raf = 0;
      const s = step();
      if (!s) return;
      const i = Math.max(0, Math.min(panels.length - 1, Math.round(trendRail.scrollLeft / s)));
      if (i === trendIdx) return;
      trendIdx = i;
      panels.forEach((p, k) => p.classList.toggle("is-current", k === i));
      dots.forEach((dot, k) => dot.classList.toggle("is-on", k === i));
      root.style.setProperty("--home-aura", panels[i].dataset.aura || ranked[i].b.c);
    });
  }, { passive: true });
  ["pointerdown", "touchstart", "wheel"].forEach(ev => trendRail.addEventListener(ev, stopTrendAuto, { passive: true }));
  queueTrendAuto();
}

function gridCard(b, mark = false, resume = ""){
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
    <span class="grid-art is-loading" data-title="${escapeHTML(b.t)}">
      <img src="${coverFor(b.slug)}" alt="" loading="lazy" decoding="async" width="480" height="640" />
      <span class="grid-fade" aria-hidden="true"></span>
    </span>
    <span class="grid-title">${escapeHTML(b.t)}</span>
    <span class="grid-author">${escapeHTML(b.a)}</span>
    ${resume ? `<span class="grid-resume">${resume}</span>` : ""}`;
  el.addEventListener("click", () => openDrawer(b));
  el.addEventListener("keydown", e => {
    if (e.key === "Enter" || e.key === " "){
      e.preventDefault();
      openDrawer(b);
    }
  });
  return el;
}

let gridSig = "";
function renderGrid(){
  const list = activeTag ? genreBooks(activeTag) : books;
  if (gridCount) gridCount.textContent = list.length === 1 ? "1 book" : `${list.length} books`;
  // an unchanged shelf keeps its cards: rebuilding them replayed the stagger
  // and re-faded every cover
  const sig = (activeTag || "*") + "|" + list.length;
  if (sig === gridSig) return;
  gridSig = sig;
  gridEl.classList.remove("grid-entering");
  gridEl.innerHTML = "";
  list.forEach((b, i) => {
    const card = gridCard(b, true);
    card.style.setProperty("--i", Math.min(i, 8));
    gridEl.appendChild(card);
  });
  // the head never animates — only the covers ease in, briefly and staggered
  if (!reduceMotion){
    void gridEl.offsetWidth;
    gridEl.classList.add("grid-entering");
    setTimeout(() => gridEl.classList.remove("grid-entering"), 480);
  }
}

/* ---------- settings ---------- */
const settingsSheet = document.getElementById("settingsSheet");
document.getElementById("appVersion").textContent = APP_VERSION;
const themeSeg = document.getElementById("themeSeg");
const CLEAR_KEYS = {
  progress: "sdabnovel-progress",
  recents: "sdabnovel-recent-opened",
  bookmarks: "sdabnovel-bookmarks",
  saved: "sdabnovel-saved"
};

function paintThemeSeg(){
  const mode = appStorage.getItem("sdabnovel-theme") || "auto";
  themeSeg.querySelectorAll("[data-theme-mode]").forEach(btn => {
    btn.setAttribute("aria-pressed", String(btn.dataset.themeMode === mode));
  });
  syncSegThumb(themeSeg);
}

/* segmented thumbs: the selected plate slides between cells on the spring */
function syncSegThumb(seg){
  const thumb = seg && seg.__thumb;
  const on = seg && seg.querySelector('button[aria-pressed="true"]');
  if (!thumb || !on || !on.offsetWidth) return;
  thumb.style.inlineSize = on.offsetWidth + "px";
  thumb.style.transform = `translateX(${on.offsetLeft}px)`;
  // enable motion only after the plate has been placed once
  if (!thumb.classList.contains("is-ready")){
    setTimeout(() => thumb.classList.add("is-ready"), 40);
  }
}
function initSegThumb(seg){
  if (!seg || seg.__thumb) return;
  const thumb = document.createElement("span");
  thumb.className = "seg-thumb";
  thumb.setAttribute("aria-hidden", "true");
  seg.appendChild(thumb);
  seg.__thumb = thumb;
  syncSegThumb(seg);
}
initSegThumb(document.getElementById("libSeg"));
initSegThumb(themeSeg);

themeSeg.addEventListener("click", e => {
  const btn = e.target.closest("[data-theme-mode]");
  if (!btn) return;
  const mode = btn.dataset.themeMode;
  const r = btn.getBoundingClientRect();
  const origin = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  if (mode === "auto"){
    appStorage.removeItem("sdabnovel-theme");
    setTheme(systemTheme.matches, false, origin);
  } else {
    // persist before the transition run so the segment paints correctly
    appStorage.setItem("sdabnovel-theme", mode);
    setTheme(mode === "dark", false, origin);
  }
  paintThemeSeg();
});

function openSettings(){
  paintThemeSeg();
  openSheet(settingsSheet);
  setTimeout(() => syncSegThumb(themeSeg), 40);
}
document.getElementById("settingsBtn").addEventListener("click", openSettings);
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
  appStorage.removeItem(CLEAR_KEYS[key]);
  if (key === "progress"){
    appStorage.removeItem("sdabnovel-player");
    /* the day log is the listening story itself, so a reset clears it too */
    try { appStorage.removeItem(DAYS_KEY); } catch {}
    listenBuf = 0;
    stopEngine();
    keepAwake(false);
    player = null;
    playerEl.hidden = true;
    root.classList.remove("has-player");
    if (currentView === "library") renderLibrary();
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
  animateClose(genresSheet);
  genreHead.scrollIntoView({ block: "start", behavior: reduceMotion ? "auto" : "smooth" });
}

function openGenres(){
  const counts = tagCounts();
  genresMeta.textContent = counts.length + " genres, " + books.length + " books";
  genreList.innerHTML = "";
  counts.forEach(([tag]) => genreList.appendChild(genreRow(tag, () => selectGenre(tag))));
  openSheet(genresSheet);
}

document.getElementById("genresClose").addEventListener("click", () => animateClose(genresSheet));
{
  const genresOpenBtn = document.getElementById("genresOpen");
  if (genresOpenBtn) genresOpenBtn.addEventListener("click", openGenres);
}
genresSheet.addEventListener("click", e => { if (e.target === genresSheet) animateClose(genresSheet); });
genresSheet.addEventListener("cancel", e => { e.preventDefault(); animateClose(genresSheet); });

/* ---------- library ---------- */
let libTab = "saved";
let libSig = "", libSigTab = "";
const libSub = document.getElementById("libSub");
/* ---------- the reader's own numbers (all local, all real) ----------
   Listening time is counted from the playback clock itself: every frame the
   engine advances, the wall-clock delta is added to today's bucket, so a seek
   never inflates it and a paused player never earns it. */
const DAYS_KEY = "sdabnovel-days";
const GOAL_KEY = "sdabnovel-goal";
const GOALS = [15, 30, 60, 0];
function readDays(){
  try {
    const m = JSON.parse(appStorage.getItem(DAYS_KEY) || "{}");
    return m && typeof m === "object" ? m : {};
  } catch { return {}; }
}
function dayKey(t = Date.now()){
  const d = new Date(t);
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}
function readGoal(){
  const raw = appStorage.getItem(GOAL_KEY);
  if (raw == null) return 30;
  const v = Number(raw);
  return Number.isFinite(v) && v >= 0 ? v : 30;
}
let listenBuf = 0;
function addListened(sec){
  listenBuf += sec;
  if (listenBuf >= 10) flushListened();
}
function flushListened(){
  if (listenBuf < 1) return;
  const days = readDays();
  const k = dayKey();
  days[k] = Math.round((days[k] || 0) + listenBuf);
  listenBuf = 0;
  try { appStorage.setItem(DAYS_KEY, JSON.stringify(days)); } catch {}
  if (currentView === "library") paintLibUser();
}
window.addEventListener("pagehide", () => {flushListened();if(player?.playing)savePlayer();void backend.flush().catch(()=>{});});
function streakOf(days){
  const d = new Date();
  if (!((days[dayKey(d.getTime())] || 0) > 0)) d.setDate(d.getDate() - 1);
  let run = 0;
  while ((days[dayKey(d.getTime())] || 0) > 0){ run++; d.setDate(d.getDate() - 1); }
  return run;
}
function bestStreak(days){
  const dayNum = k => {
    const [y, m, d] = k.split("-").map(Number);
    return Date.UTC(y, m - 1, d) / 864e5;
  };
  const ks = Object.keys(days).filter(k => (days[k] || 0) > 0).sort();
  let best = 0, run = 0, prev = null;
  for (const k of ks){
    const t = dayNum(k);
    run = prev != null && t - prev === 1 ? run + 1 : 1;
    best = Math.max(best, run);
    prev = t;
  }
  return best;
}
const LV_MIN = 30; /* one level per half hour of listening */
const NAME_KEY = "sdabnovel-name";
function readName(){
  const v = (appStorage.getItem(NAME_KEY) || "").trim().slice(0, 24);
  return v || "Reader";
}
/* profile extras: cover ("art:<slug>" or an uploaded data URL), photo and bio */
const PROFILE_COVER_KEY = "sdabnovel-cover";
const PROFILE_AVATAR_KEY = "sdabnovel-avatar";
const PROFILE_BIO_KEY = "sdabnovel-bio";
const PROFILE_COVERS = ["the-god-eater", "renegade-immortal", "the-martial-unity", "warlock-of-the-magus-world", "frankenstein", "pride-and-prejudice", "my-vampire-system", "meditations"];
function readProfile(){
  let cover = "", avatar = "", bio = "";
  try {
    cover = appStorage.getItem(PROFILE_COVER_KEY) || "";
    avatar = appStorage.getItem(PROFILE_AVATAR_KEY) || "";
    bio = (appStorage.getItem(PROFILE_BIO_KEY) || "").trim();
  } catch {}
  return { cover, avatar, bio };
}
const libUserEls = {
  card: document.getElementById("libUser"),
  name: document.getElementById("libName"),
  monogram: document.getElementById("libMonogram"),
  photo: document.getElementById("libPhoto"),
  bio: document.getElementById("libBio"),
  seal: document.querySelector("#viewProfile .acct-seal"),
  saved: document.getElementById("libSaved"),
  progress: document.getElementById("libProgress"),
  listened: document.getElementById("libListened"),
  ring: document.getElementById("libRing"),
  level: document.getElementById("libLevel"),
  next: document.getElementById("libNext"),
  uid: document.getElementById("libUid"),
  streakDays: document.getElementById("libStreakDays"),
};
let libUserLast = "";
/* the reader's own hue: hashed from the display name, so the seal reads as
   personal without anything leaving the device */
const READER_AURAS = ["#e0aa26"];
function readerAura(name){
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.codePointAt(0)) | 0;
  return READER_AURAS[Math.abs(h) % READER_AURAS.length];
}
/* one bar per day of the current week (Mon–Sun): that day's listening measured
   against the reader's own goal */
function weekBars(){
  const now = new Date();
  const dow = (now.getDay() + 6) % 7;
  const days = readDays();
  const target = (readGoal() || 30) * 60;
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - dow + i);
    const sec = days[dayKey(d.getTime())] || 0;
    return { l: "MTWTFSS"[i], sec, today: i === dow, future: i > dow, h: Math.min(1, sec / target) };
  });
}
function fmtListened(sec){
  const m = Math.floor(Math.max(0, sec) / 60);
  if (m < 60) return m + "m";
  const h = Math.floor(m / 60);
  return h + "h" + (m % 60 ? " " + (m % 60) + "m" : "");
}
/* ---------- Top 4: four pinned favourites on the profile (Letterboxd-style) ---------- */
const TOP4_KEY = "sdabnovel-top4";
const top4Grid = document.getElementById("top4Grid");
const top4Sheet = document.getElementById("top4Sheet");
const top4PickGrid = document.getElementById("top4PickGrid");
const top4PickMeta = document.getElementById("top4PickMeta");
const top4Remove = document.getElementById("top4Remove");
let top4Slot = -1;
function readTop4(){
  let saved = null;
  try { saved = JSON.parse(appStorage.getItem(TOP4_KEY) || "null"); } catch {}
  if (Array.isArray(saved)) return [0, 1, 2, 3].map(i => bySlug[saved[i]] ? saved[i] : "");
  return [...savedSlugs].filter(s => bySlug[s]).slice(0, 4).concat(["", "", "", ""]).slice(0, 4);
}
function writeTop4(list){
  try { appStorage.setItem(TOP4_KEY, JSON.stringify(list)); } catch { announce("Storage is full, Top 4 not saved"); }
  paintTop4();
}
function paintTop4(){
  if (!top4Grid) return;
  const list = readTop4();
  top4Grid.innerHTML = "";
  list.forEach((slug, i) => {
    const b = bySlug[slug];
    const wrap = document.createElement("div");
    wrap.className = "top4-slot-wrap";
    if (b){
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "top4-slot";
      btn.setAttribute("aria-label", `${b.t} by ${b.a} — open details`);
      const img = document.createElement("img");
      img.src = coverFor(slug); img.alt = ""; img.loading = "lazy"; img.decoding = "async"; img.width = 480; img.height = 640;
      btn.appendChild(img);
      btn.addEventListener("click", () => openDrawer(b));
      const pick = document.createElement("button");
      pick.type = "button";
      pick.className = "top4-pick";
      pick.setAttribute("aria-label", `Change Top 4 book ${i + 1}`);
      pick.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4l10.5-10.5a2.1 2.1 0 0 0 0-3L17 5a2.1 2.1 0 0 0-3 0L3.5 15.5V20Z"/><path d="M12.5 6.5 17.5 11.5"/></svg>`;
      pick.addEventListener("click", () => openTop4Picker(i));
      wrap.append(btn, pick);
    } else {
      const add = document.createElement("button");
      add.type = "button";
      add.className = "top4-slot is-empty";
      add.setAttribute("aria-label", `Add a book to Top 4 slot ${i + 1}`);
      add.innerHTML = `<span class="top4-plus" aria-hidden="true">＋</span><span>Add</span>`;
      add.addEventListener("click", () => openTop4Picker(i));
      wrap.appendChild(add);
    }
    top4Grid.appendChild(wrap);
  });
}
function openTop4Picker(slot){
  if (!top4Sheet) return;
  top4Slot = slot;
  const list = readTop4();
  const current = list[slot];
  top4PickMeta.textContent = `Pick a book for slot ${slot + 1} of 4`;
  top4Remove.hidden = !current;
  const taken = new Set(list.filter((s, j) => s && j !== slot));
  top4PickGrid.innerHTML = "";
  books.forEach(b => {
    if (taken.has(b.slug)) return;
    const opt = document.createElement("button");
    opt.type = "button";
    opt.className = "top4-opt";
    opt.setAttribute("aria-pressed", String(b.slug === current));
    opt.setAttribute("aria-label", b.t + " by " + b.a);
    const img = document.createElement("img");
    img.src = coverFor(b.slug); img.alt = ""; img.loading = "lazy"; img.decoding = "async"; img.width = 480; img.height = 640;
    const name = document.createElement("span");
    name.textContent = b.t;
    opt.append(img, name);
    opt.addEventListener("click", () => {
      const cur = readTop4();
      cur[slot] = b.slug;
      writeTop4(cur);
      animateClose(top4Sheet);
      announce("Top 4 updated");
      navigator.vibrate?.(6);
    });
    top4PickGrid.appendChild(opt);
  });
  openSheet(top4Sheet);
}
if (top4Sheet){
  document.getElementById("top4Close").addEventListener("click", () => animateClose(top4Sheet));
  top4Remove.addEventListener("click", () => {
    if (top4Slot < 0) return;
    const cur = readTop4();
    cur[top4Slot] = "";
    writeTop4(cur);
    animateClose(top4Sheet);
    announce("Removed from Top 4");
  });
  top4Sheet.addEventListener("click", e => { if (e.target === top4Sheet) animateClose(top4Sheet); });
  top4Sheet.addEventListener("cancel", e => { e.preventDefault(); animateClose(top4Sheet); });
}
function paintLibUser(){
  let savedN = 0;
  for (const b of books) if (savedSlugs.has(b.slug)) savedN++;
  let progN = 0;
  for (const [slug, v] of Object.entries(readProgress())){
    if (bySlug[slug] && v && Number.isFinite(v.pos) && v.pos > 0) progN++;
  }
  const days = readDays();
  let total = 0;
  for (const k in days) total += days[k] || 0;
  const run = streakOf(days);
  const min = Math.floor(total / 60);
  const lv = 1 + Math.floor(min / LV_MIN);
  const into = min % LV_MIN;
  const name = readName();
  const prof = readProfile();
  const key = [name, prof.bio, prof.cover.length, prof.cover.slice(-24), prof.avatar.length, prof.avatar.slice(-24), savedN, progN, total, run, lv, [...savedSlugs].join(",")].join("/");
  if (key === libUserLast) return;
  libUserLast = key;
  const put = (el, v) => { if (el && el.textContent !== v) el.textContent = v; };
  put(libUserEls.name, name);
  put(libUserEls.monogram, Array.from(name)[0].toUpperCase());
  libUserEls.card.style.setProperty("--aura", readerAura(name));
  if (libUserEls.photo){
    if (prof.avatar){
      if (libUserEls.photo.getAttribute("src") !== prof.avatar) libUserEls.photo.src = prof.avatar;
      libUserEls.photo.hidden = false;
    } else {
      libUserEls.photo.hidden = true;
      libUserEls.photo.removeAttribute("src");
    }
    libUserEls.seal?.classList.toggle("has-photo", !!prof.avatar);
  }
  if (prof.cover.startsWith("art:")) libUserEls.card.style.setProperty("--cover", `url('${coverFor(prof.cover.slice(4))}')`);
  else if (prof.cover.startsWith("data:")) libUserEls.card.style.setProperty("--cover", `url('${prof.cover}')`);
  else libUserEls.card.style.removeProperty("--cover");
  libUserEls.card.classList.toggle("has-cover", !!prof.cover);
  if (libUserEls.bio){ libUserEls.bio.textContent = prof.bio; libUserEls.bio.hidden = !prof.bio; }
  put(libUserEls.saved, String(savedN));
  put(libUserEls.progress, String(progN));
  put(libUserEls.listened, fmtListened(total));
  put(libUserEls.level, "Level " + lv);
  put(libUserEls.next, (LV_MIN - into) + " min to Level " + (lv + 1));
  libUserEls.ring.style.setProperty("--p", (into / LV_MIN).toFixed(4));
  put(libUserEls.uid, "No. " + (1000 + hashStr(name.toLowerCase() + "uid") % 9000) + ",");
  put(libUserEls.streakDays, (run || 0) + "d");
  paintTop4();
}
/* ---------- edit profile sheet: cover, photo, name and bio ----------
   Draft edits stay local to the sheet; Save writes them to localStorage and
   repaints every reader-facing surface (profile hero, seal, library, comments). */
const editProfile = document.getElementById("editProfile");
const epAva = document.getElementById("epAva");
const epName = document.getElementById("epName");
const epBio = document.getElementById("epBio");
const epCoverPreview = document.getElementById("epCoverPreview");
const epCoverGrid = document.getElementById("epCoverGrid");
const epPhotoFile = document.getElementById("epPhotoFile");
const epCoverFile = document.getElementById("epCoverFile");
let epDraft = null;
function shrinkImage(file, maxW, maxH, square){
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onerror = () => reject(new Error("read"));
    fr.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("decode"));
      img.onload = () => {
        let sw = img.naturalWidth, sh = img.naturalHeight;
        if (!sw || !sh) return reject(new Error("empty"));
        let sx = 0, sy = 0;
        if (square){
          const s = Math.min(sw, sh);
          sx = (sw - s) / 2;
          sy = (sh - s) * 0.28;
          sw = sh = s;
        }
        const scale = Math.min(1, maxW / sw, maxH / sh);
        const w = Math.max(1, Math.round(sw * scale)), h = Math.max(1, Math.round(sh * scale));
        const cv = document.createElement("canvas");
        cv.width = w; cv.height = h;
        cv.getContext("2d").drawImage(img, sx, sy, sw, sh, 0, 0, w, h);
        resolve(cv.toDataURL("image/jpeg", square ? 0.78 : 0.72));
      };
      img.src = fr.result;
    };
    fr.readAsDataURL(file);
  });
}
function paintEpDraft(){
  if (!epDraft) return;
  const initial = Array.from(epDraft.name.trim() || "Reader")[0].toUpperCase();
  epAva.innerHTML = "";
  if (epDraft.avatar){
    const img = document.createElement("img");
    img.src = epDraft.avatar; img.alt = "";
    epAva.appendChild(img);
    epAva.classList.add("has-photo");
  } else {
    epAva.textContent = initial;
    epAva.classList.remove("has-photo");
  }
  const hasCover = !!epDraft.cover;
  epCoverPreview.classList.toggle("has-cover", hasCover);
  if (hasCover) epCoverPreview.style.setProperty("--cover", `url('${epDraft.cover.startsWith("art:") ? coverFor(epDraft.cover.slice(4)) : epDraft.cover}')`);
  else epCoverPreview.style.removeProperty("--cover");
  epCoverGrid.querySelectorAll("[data-cover]").forEach(btn => btn.setAttribute("aria-pressed", String(btn.dataset.cover === epDraft.cover)));
  const up = epCoverGrid.querySelector("[data-upload]");
  if (up) up.setAttribute("aria-pressed", String(epDraft.cover.startsWith("data:")));
}
function buildEpCoverGrid(){
  epCoverGrid.innerHTML = "";
  const add = (val, label, html) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "ep-cover";
    b.dataset.cover = val;
    b.setAttribute("aria-label", label);
    b.innerHTML = html;
    b.addEventListener("click", () => { if (epDraft){ epDraft.cover = val; paintEpDraft(); } });
    epCoverGrid.appendChild(b);
  };
  add("", "Default gold cover", `<span class="ep-cover-def" aria-hidden="true"></span>`);
  PROFILE_COVERS.forEach(slug => {
    const b = bySlug[slug];
    if (!b) return;
    add("art:" + slug, "Cover: " + b.t, `<img src="${coverFor(slug)}" alt="" loading="lazy" decoding="async" width="480" height="640" />`);
  });
  const up = document.createElement("button");
  up.type = "button";
  up.className = "ep-cover ep-cover-upload";
  up.dataset.upload = "1";
  up.setAttribute("aria-label", "Upload a cover photo");
  up.innerHTML = `<span aria-hidden="true">＋<br>Your photo</span>`;
  up.addEventListener("click", () => { epCoverFile.click(); });
  epCoverGrid.appendChild(up);
}
function openEditProfile(){
  const prof = readProfile();
  epDraft = { name: readName(), bio: prof.bio, cover: prof.cover, avatar: prof.avatar };
  epName.value = epDraft.name;
  epBio.value = epDraft.bio;
  buildEpCoverGrid();
  paintEpDraft();
  openSheet(editProfile);
  const box = document.getElementById("editProfInner");
  if (box) box.scrollTop = 0;
}
function saveEditProfile(){
  if (!epDraft) return;
  const name = epDraft.name.trim().slice(0, 24);
  const bio = epDraft.bio.trim().slice(0, 80);
  try {
    if (name) appStorage.setItem(NAME_KEY, name); else appStorage.removeItem(NAME_KEY);
    if (bio) appStorage.setItem(PROFILE_BIO_KEY, bio); else appStorage.removeItem(PROFILE_BIO_KEY);
    if (epDraft.cover) appStorage.setItem(PROFILE_COVER_KEY, epDraft.cover); else appStorage.removeItem(PROFILE_COVER_KEY);
    if (epDraft.avatar) appStorage.setItem(PROFILE_AVATAR_KEY, epDraft.avatar); else appStorage.removeItem(PROFILE_AVATAR_KEY);
  } catch {
    announce("Storage is full, profile not saved");
    return;
  }
  if (typeof setNameInput !== "undefined") setNameInput.value = name;
  epDraft = null;
  paintLibUser();
  animateClose(editProfile);
  announce("Profile saved");
  navigator.vibrate?.(8);
}
document.getElementById("libEdit").addEventListener("click", () => openEditProfile());
epName.addEventListener("input", () => { if (epDraft){ epDraft.name = epName.value; paintEpDraft(); } });
epBio.addEventListener("input", () => { if (epDraft) epDraft.bio = epBio.value; });
document.getElementById("epPhotoPick").addEventListener("click", () => epPhotoFile.click());
document.getElementById("epPhotoClear").addEventListener("click", () => { if (epDraft){ epDraft.avatar = ""; paintEpDraft(); } });
epPhotoFile.addEventListener("change", async () => {
  const f = epPhotoFile.files && epPhotoFile.files[0];
  epPhotoFile.value = "";
  if (!f || !epDraft) return;
  try { epDraft.avatar = await shrinkImage(f, 256, 256, true); paintEpDraft(); }
  catch { announce("Could not read that photo"); }
});
epCoverFile.addEventListener("change", async () => {
  const f = epCoverFile.files && epCoverFile.files[0];
  epCoverFile.value = "";
  if (!f || !epDraft) return;
  try { epDraft.cover = await shrinkImage(f, 1280, 720, false); paintEpDraft(); }
  catch { announce("Could not read that image"); }
});
document.getElementById("epSave").addEventListener("click", saveEditProfile);
document.getElementById("epCancel").addEventListener("click", () => animateClose(editProfile));
document.getElementById("editProfClose").addEventListener("click", () => animateClose(editProfile));
editProfile.addEventListener("click", e => { if (e.target === editProfile) animateClose(editProfile); });
editProfile.addEventListener("cancel", e => { e.preventDefault(); animateClose(editProfile); });
editProfile.addEventListener("close", () => { epDraft = null; });
/* the display name lives here, not in a cloud: the monogram follows it */
const setNameInput = document.getElementById("setName");
setNameInput.value = appStorage.getItem(NAME_KEY) || "";
setNameInput.addEventListener("input", () => {
  const v = setNameInput.value.trim().slice(0, 24);
  try {
    if (v) appStorage.setItem(NAME_KEY, v);
    else appStorage.removeItem(NAME_KEY);
  } catch {}
  paintLibUser();
});

/* ---------- authenticated account ---------- */
const profileSignin = document.getElementById("profileSignin");
const signinPosters = document.getElementById("signinPosters");
function buildSigninPosters(){
  if (!signinPosters || !books.length) return;
  let seed = 20261225;
  const rnd = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const order = [];
  while (order.length < 240){
    const deck = books.map((_, i) => i);
    for (let i = deck.length - 1; i > 0; i--){
      const j = Math.floor(rnd() * (i + 1));
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    order.push(...deck);
  }
  const frag = document.createDocumentFragment();
  for (let i = 0; i < 240; i++){
    const tile = document.createElement("span");
    tile.className = "signin-poster";
    tile.style.backgroundImage = `url("${coverFor(books[order[i]].slug)}")`;
    tile.style.setProperty("--rot", (rnd() * 11 - 5.5).toFixed(2) + "deg");
    tile.style.setProperty("--dx", (rnd() * 8 - 4).toFixed(1) + "px");
    tile.style.setProperty("--dy", (rnd() * 8 - 4).toFixed(1) + "px");
    const shape = i % 7;
    tile.style.setProperty("--rad", shape === 0 ? "16px" : (shape < 3 ? "5px" : "10px"));
    frag.appendChild(tile);
  }
  signinPosters.appendChild(frag);
}
buildSigninPosters();
const profileAccount = document.getElementById("profileAccount");
const signinForm = document.getElementById("signinForm");
const signinError = document.getElementById("signinError");
const signinTitle = document.getElementById("signinTitle");
const libEmail = document.getElementById("libEmail");
const libNameEl = document.getElementById("libName");
const libSignOut = document.getElementById("libSignOut");
function readAccount(){ return backend.user; }
function hasSession(){ return !!backend.user; }
function paintProfileGate(opts){
  const on = hasSession();
  if (profileSignin) profileSignin.hidden = on;
  if (profileAccount) profileAccount.hidden = !on;
  if (on){
    const acc = readAccount();
    if (libEmail) libEmail.textContent = acc && acc.email ? acc.email : "Local profile";
    paintLibUser();
  } else {
    if (libEmail) libEmail.textContent = "";
    if (signinError){ signinError.textContent = ""; signinError.hidden = true; }
  }
  if (opts && opts.focus){
    const target = on ? libNameEl : signinTitle;
    if (target) requestAnimationFrame(() => target.focus({ preventScroll: true }));
  }
}
function showSigninError(msg){
  if (!signinError) return;
  signinError.textContent = msg;
  signinError.hidden = !msg;
}
async function submitSignin(e){
  e.preventDefault();
  showSigninError("");
  if (!backend.connected){ showSigninError("The account service is unavailable. Please reconnect and reload."); return; }
  const email=document.getElementById("signinEmail").value.trim();
  const password=document.getElementById("signinPassword").value;
  const register=e.submitter?.id==="registerSubmit";
  const buttons=signinForm.querySelectorAll("button");
  buttons.forEach(b=>b.disabled=true);
  try{
    await backend.signIn(email,password,register);
    location.reload();
  }catch(error){showSigninError(error.message);buttons.forEach(b=>b.disabled=false);}
}
async function signOutProfile(){
  libSignOut.disabled=true;
  if(player?.playing)setPlaying(false);
  flushListened();
  try{ await backend.signOut(); location.reload(); }
  catch(error){showToast("Could not sign out: "+error.message);libSignOut.disabled=false;}
}
if (signinForm){
  signinForm.addEventListener("submit", submitSignin);
  libSignOut?.addEventListener("click", signOutProfile);
  paintProfileGate();
}
function renderLibrary(){
  const grid = document.getElementById("libraryGrid");
  paintLibUser();
  if (libSub){
    const savedN = books.filter(b => savedSlugs.has(b.slug)).length;
    const progN = Object.keys(readProgress()).filter(s => bySlug[s]).length;
    const parts = [];
    if (savedN) parts.push(`${savedN} saved`);
    if (progN) parts.push(`${progN} in progress`);
    libSub.textContent = parts.join(", ");
    libSub.hidden = parts.length === 0;
  }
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
  paintLibSeg();
  // a tab you come back to must look exactly as you left it
  const sig = libTab + "|" + entries.map(e => e.b.slug + ":" + (e.v ? Math.round(e.v.pos) : "")).join(",");
  if (sig === libSig) return;
  const animate = !reduceMotion && (libTab !== libSigTab || !grid.children.length);
  libSig = sig;
  libSigTab = libTab;
  grid.innerHTML = "";
  if (!entries.length){
    const savedTab = libTab === "saved";
    grid.innerHTML = `
      <div class="empty">
        <span class="empty-ic" aria-hidden="true">${savedTab
          ? `<svg viewBox="0 0 24 24"><path d="M6.5 3.5h11A1.5 1.5 0 0 1 19 5v16l-7-4.6L5 21V5a1.5 1.5 0 0 1 1.5-1.5Z"/></svg>`
          : `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>`}</span>
        <p class="empty-title">${savedTab ? "Nothing saved yet" : "No listening history yet"}</p>
        <p class="empty-copy">${savedTab ? "Tap the bookmark on any book and it will be here when you come back." : "Play a chapter and this page remembers where you stopped."}</p>
        <button class="btn" data-empty-home>Browse books</button>
      </div>`;
    grid.querySelector("[data-empty-home]").addEventListener("click", () => setView("home"));
    return;
  }
  entries.forEach(({ b, v }, i) => {
    let resume = "";
    if (v){
      const meta = metaFor(b.slug);
      const ch = progressPoint(meta, v).ch;
      resume = `Chapter ${ch.no} of ${meta.chapters.length}`;
    }
    const card = gridCard(b, false, resume);
    card.style.setProperty("--i", Math.min(i, 8));
    grid.appendChild(card);
  });
  // new content rises in; a refresh of what is already on screen does not
  if (animate){
    void grid.offsetWidth;
    grid.classList.add("grid-entering");
    setTimeout(() => grid.classList.remove("grid-entering"), 480);
  }
}
function paintLibSeg(){
  document.querySelectorAll("#libSeg [data-lib]").forEach(btn => {
    btn.setAttribute("aria-pressed", String(btn.dataset.lib === libTab));
  });
  syncSegThumb(document.getElementById("libSeg"));
}
document.querySelectorAll("#libSeg [data-lib]").forEach(btn => {
  btn.addEventListener("click", () => {
    libTab = btn.dataset.lib;
    navigator.vibrate?.(6);
    renderLibrary();
  });
});
/* ---------- community: reader notes across the catalogue ---------- */
const COMMUNITY_FEED = ["the-god-eater", "pride-and-prejudice", "renegade-immortal", "meditations", "my-vampire-system", "frankenstein", "the-richest-man-in-babylon", "damn-reincarnation", "as-a-man-thinketh", "reincarnated-as-a-fox-with-system"];
const COMMUNITY_READERS = ["Mina R.", "Dara K.", "Sovann", "Lena", "Marcus", "Aiko", "Priya", "Tomas", "Noor", "Elias"];
const COMMUNITY_WHEN = ["12m ago", "1h ago", "3h ago", "Yesterday", "2d ago", "4d ago", "Last week"];
const commFeed = document.getElementById("commFeed");
const commTrends = document.getElementById("commTrends");
function renderCommunityTrends(){
  if (!commTrends || commTrends.children.length) return;
  COMMUNITY_FEED.slice(0, 5).forEach((slug, i) => {
    const b = bySlug[slug];
    if (!b) return;
    const li = document.createElement("li");
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "comm-trend";
    btn.setAttribute("aria-label", `Open ${b.t} by ${b.a}`);
    const rank = document.createElement("span");
    rank.className = "comm-trend-rank";
    rank.textContent = String(i + 1);
    const cover = document.createElement("span");
    cover.className = "comm-trend-cover";
    cover.setAttribute("aria-hidden", "true");
    const img = document.createElement("img");
    img.src = `${coverFor(slug)}`; img.alt = ""; img.width = 480; img.height = 640; img.loading = "lazy"; img.decoding = "async";
    cover.appendChild(img);
    const copy = document.createElement("span");
    copy.className = "comm-trend-copy";
    const title = document.createElement("strong");
    title.textContent = b.t;
    const meta = document.createElement("small");
    meta.textContent = `${b.a} · ${b.tags[0]}`;
    copy.append(title, meta);
    btn.append(rank, cover, copy);
    btn.addEventListener("click", () => openDrawer(b));
    li.appendChild(btn);
    commTrends.appendChild(li);
  });
}
async function renderCommunity(){
  renderCommunityTrends();
  if(!commFeed)return;
  commFeed.replaceChildren();
  try{
    const result=await backend.request("/api/community");
    if(!result.comments.length){const li=document.createElement("li");li.textContent="No reader comments yet. Open a book to start the discussion.";commFeed.append(li);return;}
    for(const comment of result.comments){
      const b=bySlug[comment.slug];if(!b)continue;
      const li=document.createElement("li"),btn=document.createElement("button");
      btn.className="comm-post";btn.type="button";btn.dataset.slug=b.slug;
      const author=document.createElement("strong");author.textContent=comment.n||"Reader";
      const text=document.createElement("span");text.className="comm-quote";text.textContent=comment.t;
      const book=document.createElement("small");book.textContent=b.t+" · "+agoFrom(comment.at);
      btn.append(author,text,book);btn.addEventListener("click",()=>openDrawer(b));li.append(btn);commFeed.append(li);
    }
  }catch{const li=document.createElement("li");li.textContent="Community is unavailable offline.";commFeed.append(li);}
}
/* ---------- home rails: your own activity, nothing invented ---------- */
const RECENT_BOOKS_KEY = "sdabnovel-recent-opened";
function readRecentBooks(){
  try {
    const arr = JSON.parse(appStorage.getItem(RECENT_BOOKS_KEY) || "[]");
    return Array.isArray(arr) ? arr.filter(s => bySlug[s]).slice(0, 6) : [];
  } catch { return []; }
}
function rememberOpened(slug){
  if (!bySlug[slug]) return;
  const list = [slug, ...readRecentBooks().filter(s => s !== slug)].slice(0, 6);
  try { appStorage.setItem(RECENT_BOOKS_KEY, JSON.stringify(list)); } catch {}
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
    <span class="mini-art"><img src="${coverFor(b.slug)}" alt="" loading="lazy" decoding="async" width="480" height="640" /></span>
    <span class="mini-title">${escapeHTML(b.t)}</span>
    <span class="mini-author">${escapeHTML(b.a)}</span>`;
  el.addEventListener("click", () => openDrawer(b));
  return el;
}

const moreSec = document.getElementById("moreSec");
const moreRail = document.getElementById("moreRail");
const moreTitle = document.getElementById("moreTitle");
let moreSig = "";

function renderHomeRows(){
  if (!recentSec || !moreSec) return;
  const recent = readRecentBooks();
  recentSec.hidden = recent.length === 0;
  recentRow.innerHTML = "";
  recent.forEach(s => recentRow.appendChild(recentRowCard(bySlug[s])));
  /* because you opened <book>: the newest arrival in your history picks the
     next shelf, the way a bookseller would hand you the neighbour of what you
     just picked up */
  const seed = recent.length ? bySlug[recent[0]] : null;
  const sig = seed ? seed.slug : "";
  if (sig === moreSig) return;
  moreSig = sig;
  const more = seed
    ? books.filter(x => x.slug !== seed.slug && x.tags.some(t => seed.tags.includes(t)))
        .sort((a, b) => catalogStats(b).listensN - catalogStats(a).listensN)
        .slice(0, 8)
    : [];
  moreSec.hidden = more.length === 0;
  moreRail.innerHTML = "";
  if (more.length){
    moreTitle.textContent = "More like " + seed.t;
    more.forEach(b => moreRail.appendChild(miniCard(b)));
    enableDragScroll(moreRail);
  }
}

/* ---------- home shelves: fresh chapters ---------- */
const freshRail = document.getElementById("freshRail");

function coverCard(b, s){
  const el = document.createElement("button");
  el.type = "button";
  el.className = "cover-card";
  el.dataset.slug = b.slug;
  el.setAttribute("aria-label", `${b.t} by ${b.a} — open details`);
  el.innerHTML = `
    <span class="cover-art"><img src="${coverFor(b.slug)}" alt="" loading="lazy" decoding="async" width="480" height="640" /></span>
    <span class="cover-title">${escapeHTML(b.t)}</span>
    <span class="cover-update">${s.newCh} available chapters</span>`;
  el.addEventListener("click", () => openDrawer(b));
  return el;
}

function buildShelves(){
  if (!freshRail) return;
  const shelf = books.map(b => ({ b, s: catalogStats(b) }));
  /* latest updates: up to ten fresh cards, led by one from each lead shelf so
     a single category never fills the rail */
  const fresh = shelf.filter(x => x.s.fresh <= 2).sort((a, b) => a.s.fresh - b.s.fresh || b.s.listensN - a.s.listensN);
  const freshPicked = [];
  FEATURED_TAGS.forEach(tag => {
    const hit = fresh.find(x => x.b.tags.includes(tag) && !freshPicked.includes(x));
    if (hit) freshPicked.push(hit);
  });
  for (const item of fresh){
    if (freshPicked.length >= 10) break;
    if (!freshPicked.includes(item)) freshPicked.push(item);
  }
  freshRail.innerHTML = "";
  freshPicked.slice(0, 10).forEach(({ b, s }) => freshRail.appendChild(coverCard(b, s)));
}

/* Recently opened uses the Settings row rhythm: thumb, title, value */
function recentRowCard(b){
  const saved = readProgress()[b.slug];
  const val = saved && Number.isFinite(saved.pos)
    ? "Ch " + progressPoint(metaFor(b.slug), saved).ch.no
    : "";
  const el = document.createElement("button");
  el.type = "button";
  el.className = "recent-row";
  el.dataset.slug = b.slug;
  el.setAttribute("aria-label", `${b.t} by ${b.a} — open details`);
  el.innerHTML = `
    <span class="recent-thumb"><img src="${coverFor(b.slug)}" alt="" loading="lazy" decoding="async" width="480" height="640" /></span>
    <span class="recent-main"><span class="recent-title">${escapeHTML(b.t)}</span><span class="recent-sub">${escapeHTML(b.a)}</span></span>
    ${val ? `<span class="recent-val">${val}</span>` : ""}`;
  el.addEventListener("click", () => openDrawer(b));
  return el;
}

/* ---------- discovery: the weekly chart ----------
   Ranks by recorded listens the details sheets show. */
const topList = document.getElementById("topList");

function buildDiscovery(){
  const ranked = books
    .map(b => ({ b, s: catalogStats(b) }))
    .sort((x, y) => y.s.listensN - x.s.listensN)
    .slice(0, 10);
  topList.innerHTML = ranked.map(({ b, s }, i) => `
    <li${i >= 5 ? " hidden" : ""}><button class="chart-row" data-slug="${b.slug}" aria-label="Rank ${i + 1} — ${escapeHTML(b.t)} by ${escapeHTML(b.a)}, ${s.listens} listens">
      <span class="chart-rank${i < 3 ? " is-top" : ""}" aria-hidden="true">${i + 1}</span>
      <span class="chart-thumb"><img src="${coverFor(b.slug)}" alt="" loading="lazy" decoding="async" width="480" height="640" /></span>
      <span class="chart-main"><strong>${escapeHTML(b.t)}</strong><small>${escapeHTML(b.a)}</small></span>
      <span class="chart-listens" aria-hidden="true">${s.listens}</span>
    </button></li>`).join("");
  topList.querySelectorAll(".chart-row").forEach(row => {
    row.addEventListener("click", () => openDrawer(bySlug[row.dataset.slug]));
  });
  const topMore = document.getElementById("topMore");
  if (topMore){
    topMore.onclick = () => {
      const expanded = topMore.getAttribute("aria-expanded") === "true";
      topList.querySelectorAll("li").forEach((li, i) => { if (i >= 5) li.hidden = expanded; });
      topMore.setAttribute("aria-expanded", String(!expanded));
      topMore.textContent = expanded ? "Show all 10" : "Show fewer";
    };
  }
}

/* ---------- featured collections: editorial ways into the catalogue ----------
   Each card is a small curated shelf drawn from the real 39-book catalogue; the
   sheet lists exactly those titles and hands off to the details sheet. */
const featuredRail = document.getElementById("featuredRail");
const collectionSheet = document.getElementById("collectionSheet");
const collectionList = document.getElementById("collectionList");
const collectionTitle = document.getElementById("collectionTitle");
const collectionBlurb = document.getElementById("collectionBlurb");
const collectionKicker = document.getElementById("collectionKicker");

const COLLECTIONS = [
  {
    id: "classics-weekend",
    title: "Classics for a weekend",
    blurb: "Four short classics that still start arguments.",
    slugs: ["the-great-gatsby", "frankenstein", "the-picture-of-dorian-gray", "the-prophet"]
  },
  {
    id: "business-course",
    title: "Business in six hours",
    blurb: "Franklin, Conwell, Sun Tzu and Wattles on thrift, timing and strategy.",
    slugs: ["the-way-to-wealth", "acres-of-diamonds", "the-art-of-war", "the-science-of-getting-rich"]
  },
  {
    id: "motivation-reset",
    title: "Four short books on starting",
    blurb: "Allen, Shinn, Gibran and Wattles on thought, nerve and getting going.",
    slugs: ["as-a-man-thinketh", "the-game-of-life-and-how-to-play-it", "the-prophet", "the-science-of-getting-rich"]
  },
  {
    id: "serials",
    title: "Serials to disappear into",
    blurb: "Four web novels with a cliffhanger at the end of every chapter.",
    slugs: ["renegade-immortal", "the-martial-unity", "reincarnated-as-a-fox-with-system", "the-knights-mysterious-maid"]
  }
];

function fmtTotal(sec){
  const h = Math.floor(sec / 3600), m = Math.round((sec % 3600) / 60);
  if (m === 60) return (h + 1) + "h";
  return h ? h + "h " + String(m).padStart(2, "0") + "m" : m + "m";
}
function collectionTotal(c){
  return c.slugs.reduce((sum, s) => sum + (bySlug[s] ? metaFor(s).total : 0), 0);
}

function featureCard(c){
  const el = document.createElement("button");
  el.type = "button";
  el.className = "feature-card";
  el.dataset.collection = c.id;
  el.style.setProperty("--aura", bySlug[c.slugs[0]].c);
  el.style.setProperty("--art", `url('${coverFor(c.slugs[0])}')`);
  el.setAttribute("aria-label", c.title + " — collection of " + c.slugs.length + " books");
  const art = c.slugs.map(s => `<span class="feature-cover"><img src="${coverFor(s)}" alt="" loading="lazy" decoding="async" width="480" height="640" /></span>`).join("");
  el.innerHTML = `
    <span class="feature-art" aria-hidden="true">${art}</span>
    <span class="feature-title">${c.title}</span>
    <span class="feature-blurb">${c.blurb}</span>
    <span class="feature-foot"><span>${c.slugs.length} books, ${collectionTotal(c)>0?fmtTotal(collectionTotal(c)):"No audio yet"}</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></span>`;
  el.addEventListener("click", () => openCollection(c));
  return el;
}

function buildFeatured(){
  if (!featuredRail) return;
  featuredRail.innerHTML = "";
  COLLECTIONS.forEach(c => featuredRail.appendChild(featureCard(c)));
}

function openCollection(c){
  collectionKicker.textContent = c.slugs.length + " books, " + (collectionTotal(c)>0?fmtTotal(collectionTotal(c)):"No audio yet");
  collectionTitle.textContent = c.title;
  collectionBlurb.textContent = c.blurb;
  collectionList.innerHTML = "";
  c.slugs.forEach(slug => {
    const b = bySlug[slug];
    if (!b) return;
    const row = document.createElement("button");
    row.type = "button";
    row.className = "collection-row";
    row.setAttribute("aria-label", b.t + " by " + b.a + " — open details");
    row.innerHTML = `
      <span class="collection-art"><img src="${coverFor(b.slug)}" alt="" loading="lazy" decoding="async" width="480" height="640" /></span>
      <span class="collection-main"><strong>${escapeHTML(b.t)}</strong><small>${escapeHTML(b.a)}, ${escapeHTML(b.tags[0])}, ${chapterMedia(slug).length?fmtTotal(metaFor(slug).total):"Audio unavailable"}</small></span>
      <svg class="collection-chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>`;
    row.addEventListener("click", () => {
      closeSheet(collectionSheet);
      openDrawer(b);
    });
    collectionList.appendChild(row);
  });
  openSheet(collectionSheet);
}

if (collectionSheet){
  document.getElementById("collectionClose").addEventListener("click", () => animateClose(collectionSheet));
  collectionSheet.addEventListener("click", e => { if (e.target === collectionSheet) animateClose(collectionSheet); });
  collectionSheet.addEventListener("cancel", e => { e.preventDefault(); animateClose(collectionSheet); });
}

/* ---------- search ---------- */
const searchOverlay = document.getElementById("searchOverlay");
const searchInput = document.getElementById("searchInput");
const searchResults = document.getElementById("searchResults");
const searchClear = document.getElementById("searchClear");
let searchHits = [];
let searchHl = -1;

function syncSearchClear(){
  if (searchClear) searchClear.hidden = searchInput.value.length === 0;
}

function openSearch(){
  if (drawer.open) return;
  openSheet(searchOverlay);
  searchInput.value = "";
  syncSearchClear();
  searchHits = [];
  searchHl = -1;
  searchEnter = true;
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
    b.tags.some(t => t.toLowerCase().includes(s)) ||
    (synopses[b.slug] || "").toLowerCase().includes(s)
  ).slice(0, 8);
}

/* results enter once, on the first hit set after the field opens: replaying a
   stagger on every keystroke made the list flicker as you typed */
let searchEnter = true;
function renderSearch(){
  const q = searchInput.value;
  syncSearchClear();
  searchHits = matchBooks(q);
  searchHl = -1;
  searchInput.setAttribute("aria-expanded", String(!!q.trim()));
  if (!q.trim()){ renderSearchEmpty(); searchEnter = true; return; }
  const query = q.trim();
  const hi = text => {
    const i = text.toLowerCase().indexOf(query.toLowerCase());
    if (i < 0) return escapeHTML(text);
    return escapeHTML(text.slice(0, i)) + "<mark>" + escapeHTML(text.slice(i, i + query.length)) + "</mark>" + escapeHTML(text.slice(i + query.length));
  };
  /* suggestions: matching genres and authors as chips above the book rows */
  const ql = query.toLowerCase();
  const tagSet = new Set();
  books.forEach(b => b.tags.forEach(t => tagSet.add(t)));
  const tagHits = [...tagSet].filter(t => t.toLowerCase().includes(ql)).slice(0, 4);
  const authorHits = [...new Set(books.map(b => b.a))].filter(a => a.toLowerCase().includes(ql)).slice(0, 2);
  const sugHTML = (tagHits.length || authorHits.length) ? `
    <div class="search-sug">
      ${tagHits.length ? `<div class="sug-row"><span class="sug-label">Categories</span>${tagHits.map(t => `<button type="button" class="chip sug-chip" data-sug-tag="${escapeHTML(t)}">${escapeHTML(t)}</button>`).join("")}</div>` : ""}
      ${authorHits.length ? `<div class="sug-row"><span class="sug-label">Authors</span>${authorHits.map(a => `<button type="button" class="chip sug-chip" data-sug-author="${escapeHTML(a)}">${escapeHTML(a)}</button>`).join("")}</div>` : ""}
    </div>` : "";
  const rowsHTML = searchHits.map((b, i) => `
    <button class="search-row" role="option" data-search="${b.slug}" id="searchOpt${i}" aria-selected="false" style="--i:${Math.min(i, 8)}">
      <span class="search-thumb"><img src="${coverFor(b.slug)}" alt="" decoding="async" /></span>
      <span class="search-main"><strong>${hi(b.t)}</strong><small>${escapeHTML(b.a)} · ${escapeHTML(b.tags.join(" · "))}</small></span>
      <svg class="search-row-go" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>
    </button>`).join("");
  searchResults.classList.toggle("is-entering", searchEnter);
  searchEnter = false;
  if (searchHits.length){
    searchResults.innerHTML = `${sugHTML}<p class="search-meta"><span>${searchHits.length} ${searchHits.length === 1 ? "title" : "titles"}</span><span class="search-meta-q"></span></p><div class="search-list">${rowsHTML}</div>`;
    searchResults.querySelector(".search-meta-q").textContent = `for “${query}”`;
  } else {
    searchResults.innerHTML = sugHTML;
    // the query is user input: it never travels through innerHTML
    const empty = document.createElement("div");
    empty.className = "search-empty";
    empty.setAttribute("role", "status");
    const title = document.createElement("strong");
    title.textContent = `Nothing for “${query}” yet.`;
    const sub = document.createElement("span");
    sub.textContent = "Try an author, a genre or a shorter title.";
    empty.append(title, sub);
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
    const arr = JSON.parse(appStorage.getItem(RECENT_KEY) || "[]");
    return Array.isArray(arr) ? arr.filter(x => typeof x === "string").slice(0, 5) : [];
  } catch { return []; }
}
function rememberQuery(q){
  const s = q.trim().slice(0,120);
  if (!s) return;
  try {
    appStorage.setItem(RECENT_KEY, JSON.stringify([s, ...readRecent().filter(x => x !== s)].slice(0, 5)));
  } catch {}
}

function searchChipRow(title, items, onPick, tail){
  const wrap = document.createElement("div");
  wrap.className = "recent";
  const head = document.createElement("div");
  head.className = "recent-head";
  const label = document.createElement("span");
  label.textContent = title;
  head.append(label);
  if (tail) head.append(tail);
  const chips = document.createElement("div");
  chips.className = "recent-chips";
  items.forEach(text => {
    const chip = document.createElement("button");
    chip.type = "button";
    chip.className = "chip";
    chip.textContent = text;
    chip.addEventListener("click", () => onPick(text));
    chips.appendChild(chip);
  });
  wrap.append(head, chips);
  return wrap;
}

function searchGenreIndex(onPick){
  const wrap = document.createElement("div");
  wrap.className = "recent search-genres";
  const head = document.createElement("div");
  head.className = "recent-head";
  const label = document.createElement("span");
  label.textContent = "Browse genres";
  head.append(label);
  const grid = document.createElement("div");
  grid.className = "genre-index";
  tagCounts().slice(0, 8).forEach(([name, count]) => {
    const row = document.createElement("button");
    row.type = "button";
    row.className = "genre-row";
    const t = document.createElement("span");
    t.className = "genre-name";
    t.textContent = name;
    const n = document.createElement("span");
    n.className = "genre-count";
    n.textContent = count;
    row.append(t, n);
    row.addEventListener("click", () => onPick(name));
    grid.appendChild(row);
  });
  wrap.append(head, grid);
  return wrap;
}

function renderSearchEmpty(){
  searchResults.innerHTML = "";
  const intro = document.createElement("div");
  intro.className = "search-intro";
  intro.innerHTML = `<h2 class="search-intro-title">Search the <em>shelves</em>.</h2><p class="search-intro-sub">${books.length} titles. Find them by name, author, genre or opening line.</p>`;
  searchResults.appendChild(intro);
  const pick = q => {
    searchInput.value = q;
    renderSearch();
    searchInput.focus();
  };
  const recent = readRecent();
  if (recent.length){
    const clear = document.createElement("button");
    clear.type = "button";
    clear.className = "text-btn recent-clear";
    clear.textContent = "Clear";
    clear.addEventListener("click", () => {
      try { appStorage.removeItem(RECENT_KEY); } catch {}
      renderSearch();
      searchInput.focus();
    });
    searchResults.appendChild(searchChipRow("Recent", recent, pick, clear));
  }
  /* a first-open search has nothing to show without history, so the catalogue
     itself becomes the starting point */
  searchResults.appendChild(searchGenreIndex(pick));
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
searchClear.addEventListener("click", () => {
  searchInput.value = "";
  renderSearch();
  searchInput.focus();
});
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
document.getElementById("barSearch").addEventListener("click", openSearch);
document.addEventListener("keydown", e => {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k"){ e.preventDefault(); openSearch(); }
});
searchOverlay.addEventListener("cancel", e => { e.preventDefault(); closeSearch(); });
searchOverlay.addEventListener("close", () => {
  searchInput.value = "";
  syncSearchClear();
  searchResults.innerHTML = "";
  searchInput.setAttribute("aria-expanded", "false");
  searchInput.removeAttribute("aria-activedescendant");
  searchOverlay.style.setProperty("--kb", "0px");
  releaseScrollLock();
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
/* a value that changed in place gives one soft pop */
function bumpValue(el){
  if (!el || reduceMotion) return;
  el.classList.remove("is-bumped");
  void el.offsetWidth;
  el.classList.add("is-bumped");
  setTimeout(() => el.classList.remove("is-bumped"), 300);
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
  if(!chapterMedia(slug).length){showToast("No available chapter to bookmark.");return;}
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
  if (currentView === "profile") paintLibUser();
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

/* ---------- media playback ---------- */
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
  const actual = chapterMedia(slug);
  if (actual.length){
    let acc = 0;
    const chapters = actual.map(c=>{const item={no:c.no,t:c.title,start:acc,dur:c.duration,audioUrl:c.audioUrl,hasText:c.hasText,price:c.price??0};acc+=c.duration;return item;});
    const meta={total:acc,chapters};
    metaCache.set(slug,meta);
    return meta;
  }
  const meta={total:0,chapters:[{no:1,t:"Not yet available",start:0,dur:0}]};
  metaCache.set(slug,meta);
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
/* Playback is one chapter at a time: a position is stored on the book
   timeline (so progress and bookmarks stay compatible), the active chapter
   number keeps the boundary chapter explicit instead of guessing from pos. */
function savedChapter(meta, saved){
  const no = saved && Number.isFinite(saved.ch)
    ? Math.round(saved.ch)
    : chapterAt(meta, Math.min(meta.total, Math.max(0, saved && Number.isFinite(saved.pos) ? saved.pos : 0))).no;
  return meta.chapters[Math.min(meta.chapters.length, Math.max(1, no)) - 1];
}
function progressPoint(meta, saved){
  const ch = savedChapter(meta, saved);
  const end = ch.start + ch.dur;
  let pos = Math.min(end, Math.max(ch.start, saved && Number.isFinite(saved.pos) ? saved.pos : ch.start));
  if (pos >= end - .5){
    const next = meta.chapters[ch.no];
    if (next) return { ch: next, pos: next.start };
    pos = ch.start;
  }
  return { ch, pos };
}
function activeChapter(meta){
  const a = meta || metaFor(player.slug);
  const no = Math.min(a.chapters.length, Math.max(1, player && Number.isFinite(player.ch) ? Math.round(player.ch) : chapterAt(a, player ? player.pos : 0).no));
  const ch = a.chapters[no - 1];
  return { ch, start: ch.start, dur: ch.dur, end: ch.start + ch.dur };
}

let player = (() => {
  try {
    const p = JSON.parse(appStorage.getItem(PLAYER_KEY) || "null");
    if (p && bySlug[p.slug] && chapterMedia(p.slug).length && Number.isFinite(p.pos)){
      const meta = metaFor(p.slug);
      const ch = savedChapter(meta, p);
      return { slug: p.slug, ch: ch.no, pos: Math.min(ch.start + ch.dur, Math.max(ch.start, p.pos)), speed: p.speed || 1, playing: false };
    }
  } catch {}
  return null;
})();
const PROGRESS_KEY = "sdabnovel-progress";
function readProgress(){
  try {
    const m = JSON.parse(appStorage.getItem(PROGRESS_KEY) || "{}");
    return m && typeof m === "object" ? Object.fromEntries(Object.entries(m).filter(([slug])=>chapterMedia(slug).length)) : {};
  } catch { return {}; }
}
function writeProgress(slug, pos, speed, ch){
  const m = readProgress();
  m[slug] = { pos, speed, ch, updated: Date.now() };
  try { appStorage.setItem(PROGRESS_KEY, JSON.stringify(m)); } catch {}
}
function savePlayer(){
  if (!player) return;
  try { appStorage.setItem(PLAYER_KEY, JSON.stringify({ slug: player.slug, ch: player.ch, pos: player.pos, speed: player.speed })); } catch {}
  writeProgress(player.slug, player.pos, player.speed, player.ch);
  flushListened();
}

/* Native audio is authoritative; animation only paints its actual position. */
let engineId=0,hiddenId=0,engineLast=0,clockLast=0,saveLast=0;
const audio=new Audio();
audio.preload="metadata";
let audioKey="",audioAttempt=0,lastMediaTime=0,seekPending=null;
function activeMedia(){
  if(!player)return null;
  const active=activeChapter();
  return active.ch.audioUrl ? active : null;
}
function stopClock(){
  if(engineId)cancelAnimationFrame(engineId);
  engineId=0;
  if(hiddenId)clearInterval(hiddenId);
  hiddenId=0;
}
function playbackError(message){
  if(!player)return;
  player.playing=false;
  stopEngine();keepAwake(false);savePlayer();paintPlayer();showToast(message);
}
function finishChapter(){
  if(!player||!player.playing)return;
  const active=activeChapter();
  player.pos=active.end;
  player.playing=false;
  stopEngine();savePlayer();paintPlayer();keepAwake(false);
  announce("Chapter "+active.ch.no+" finished");
}
function applyMediaSeek(seconds){
  seekPending=Math.max(0,seconds);
  if(audio.readyState>=1){
    try{ audio.currentTime=Math.min(seekPending,Number.isFinite(audio.duration)?audio.duration:seekPending);lastMediaTime=audio.currentTime;seekPending=null; }catch{}
  }
}
audio.addEventListener("loadedmetadata",()=>{if(seekPending!==null)applyMediaSeek(seekPending);});
audio.addEventListener("ended",finishChapter);
audio.addEventListener("error",()=>{if(player?.playing)playbackError("Audio could not load. Try again.");});
function advance(now){
  if(!player||!player.playing)return false;
  if(timerEnd&&Date.now()>=timerEnd){timerEnd=0;setPlaying(false);announce("Sleep timer ended");return false;}
  const active=activeMedia();
  if(!active)return false;
  const t=audio.currentTime;
  if(seekPending===null&&!scrubbing&&audio.readyState>=2){
    const delta=t-lastMediaTime;
    if(!audio.paused&&!audio.seeking&&delta>0&&delta<=5*player.speed)addListened(delta/player.speed);
    lastMediaTime=t;
    player.pos=Math.min(active.end,active.start+t);
  }
  if(audio.ended){finishChapter();return false;}
  paintProgress();
  if(now-clockLast>=250){clockLast=now;paintClock();}
  if(now-saveLast>=2000){saveLast=now;savePlayer();}
  return true;
}
function frame(now){if(!advance(now)){engineId=0;return;}engineId=requestAnimationFrame(frame);}
function startClock(){
  stopClock();clockLast=0;saveLast=performance.now();engineLast=saveLast;
  if(document.hidden)hiddenId=setInterval(()=>{if(!advance(performance.now()))stopClock();},500);
  else engineId=requestAnimationFrame(frame);
}
async function startEngine(){
  if(!player?.playing)return;
  const active=activeMedia();
  if(!active){playbackError("Audio is not available for this title yet.");return;}
  const key=player.slug+":"+active.ch.no;
  const attempt=++audioAttempt;
  if(active.ch.price>0){
    const slug=player.slug;
    const allowed=await unlockContent(slug,active.ch.no);
    if(attempt!==audioAttempt||!player?.playing)return;
    if(!allowed){playbackError("Chapter is locked. Unlock it to listen.");return;}
  }
  if(key!==audioKey){
    audio.pause();audioKey=key;audio.src=active.ch.audioUrl;lastMediaTime=0;
  }
  audio.playbackRate=player.speed;
  applyMediaSeek(player.pos-active.start);
  audio.play().then(()=>{
    if(attempt!==audioAttempt||!player?.playing)return;
    startClock();
    if(backend.user)void backend.request("/api/books/"+player.slug+"/listens",{method:"POST",data:{chapter:player.ch}}).catch(()=>{});
  }).catch(()=>{if(attempt===audioAttempt&&player?.playing)playbackError("Playback could not start. Tap play to retry.");});
}
function stopEngine(){audioAttempt++;stopClock();audio.pause();}
document.addEventListener("visibilitychange",()=>{if(player?.playing&&!audio.paused)startClock();else stopClock();});

const playerEl = document.getElementById("player");
const playerOpen = document.getElementById("playerOpen");
const pArt = document.getElementById("pArt");
const pTitle = document.getElementById("pTitle");
const pSub = document.getElementById("pSub");
const pPlay = document.getElementById("pPlay");
const playerFill = document.getElementById("playerFill");
let cloneLive = null;
const np = document.getElementById("np");
const npPlate = document.getElementById("npPlate");
const npCardTop = np.querySelector(".np-card-top");
const npCardBody = np.querySelector(".np-card-body");
const npCardBottom = np.querySelector(".np-card-bottom");
const npSurf = document.getElementById("npSurf");
const npBg = document.getElementById("npBg");
const npScrim = document.getElementById("npScrim");
const npBarClone = document.getElementById("npBarClone");
const npTop = np.querySelector(".np-top");
const npFly = document.getElementById("npFly");
const npArt = document.getElementById("npArt");
const npTitle = document.getElementById("npTitle");
const npAuthor = document.getElementById("npAuthor");
const npChapter = document.getElementById("npChapter");
const npPassage = document.getElementById("npPassage");
const npPassageBase = document.getElementById("npPassageBase");
const npPassageRead = document.getElementById("npPassageRead");
const npLabel = document.getElementById("npLabel");
const npPages = document.getElementById("npPages");
const npDots = document.getElementById("npDots");
const pagePoster = document.getElementById("pagePoster");
const pageText = document.getElementById("pageText");
const npQuote = document.getElementById("npQuote");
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
    const m = JSON.parse(appStorage.getItem(BOOKMARKS_KEY) || "{}");
    return m && typeof m === "object" ? m : {};
  } catch { return {}; }
}
function writeBookmarks(m){
  try { appStorage.setItem(BOOKMARKS_KEY, JSON.stringify(m)); } catch {}
}
const bmList = document.getElementById("bmList");
const tocBookmark = document.getElementById("tocBookmark");

function renderBookmarks(){
  if (!bmList || !player) return;
  const meta = metaFor(player.slug);
  const list = (readBookmarks()[player.slug] || []).slice().sort((a, b) => b.pos - a.pos);
  bmList.innerHTML = list.length
    ? list.map((bm, i) => {
        const ch = savedChapter(meta, bm);
        const t = Math.min(ch.dur, Math.max(0, bm.pos - ch.start));
        return `
      <div class="bm-row">
        <button class="bm-jump" data-bm="${i}">
          <span class="bm-ch">Chapter ${ch.no}</span>
          <span class="bm-time">${fmt(t)}</span>
        </button>
        <button class="bm-del" data-bmdel="${i}" aria-label="Remove bookmark"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7L7 17"/></svg></button>
      </div>`;
      }).join("")
    : `<p class="bm-empty">Bookmark a position from the player.</p>`;
  bmList.querySelectorAll("[data-bm]").forEach(row => row.addEventListener("click", () => {
    const bm = list[+row.dataset.bm];
    if (!bm) return;
    const ch = savedChapter(meta, bm);
    goToChapter(ch.no, bm.pos, true);
    animateClose(toc);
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
    const ch = activeChapter(meta).ch.no;
    map[player.slug] = [{ pos: player.pos, ch, at: Date.now() }, ...list].slice(0, 20);
    writeBookmarks(map);
    renderBookmarks();
    tocBookmark.textContent = "Bookmarked";
    setTimeout(() => { tocBookmark.textContent = "Bookmark this position"; }, 1200);
    announce("Bookmark added");
  });
}
let listBuiltFor = "";
let tocPickerSlug = null;
let scrubbing = false;
let timerMin = 0;
let timerEnd = 0;

function startPlayback(slug, chNo, resume){
  const b = bySlug[slug];
  if (!b) return;
  if (!chapterMedia(slug).length){showToast("Audio not available yet. Licensed narration must be added.");return;}
  stopEngine();
  const meta = metaFor(slug);
  const requested = meta.chapters[Math.min(meta.chapters.length, Math.max(1, chNo || 1)) - 1];
  const same = player && player.slug === slug;
  const saved = readProgress()[slug];
  let ch = requested, start = requested.start, speed = 1;
  if (resume && same){
    const pt = progressPoint(meta, { ch: player.ch, pos: player.pos });
    ch = pt.ch; start = pt.pos; speed = player.speed;
  } else if (resume && saved && Number.isFinite(saved.pos)){
    const pt = progressPoint(meta, saved);
    ch = pt.ch; start = pt.pos; speed = saved.speed || 1;
  } else if (same){
    speed = player.speed;
  }
  player = { slug, ch: ch.no, pos: start, speed, playing: true };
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
  if (on){
    const meta = metaFor(player.slug);
    const active = activeChapter(meta);
    if (player.pos >= active.end - .25){
      const next = meta.chapters[active.ch.no];
      if (next){ player.ch = next.no; player.pos = next.start; }
      else player.pos = active.start;
    }
  }
  player.playing = on;
  savePlayer();
  paintPlayer();
  if (on) startEngine(); else stopEngine();
  keepAwake(on);
}
function togglePlay(){ if (player) setPlaying(!player.playing); }

/* keep the screen awake while narration plays */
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
  const active = activeChapter(meta);
  player.pos = Math.max(active.start, Math.min(active.end, pos));
  if(audioKey===player.slug+":"+active.ch.no)applyMediaSeek(player.pos-active.start);
  if (light){ paintProgress(); paintClock(); return; }
  savePlayer();
  paintPlayer();
}
function skip(sec){ if (player) seek(player.pos + sec); }
function goToChapter(no, pos, play){
  if (!player) return;
  const meta = metaFor(player.slug);
  const idx = Math.min(meta.chapters.length - 1, Math.max(0, Math.round(no || 1) - 1));
  const target = meta.chapters[idx];
  stopEngine();
  player.playing=false;
  player.ch = target.no;
  player.pos = Math.min(target.start + target.dur, Math.max(target.start, Number.isFinite(pos) ? pos : target.start));
  if (play){
    player.playing = true;
    startEngine();
    keepAwake(true);
  }
  savePlayer();
  paintPlayer();
}

let npShownCh = 0;
let paintedSlug = "";
const setText = (el, v) => { if (el.textContent !== v) el.textContent = v; };
function paintPlayer(){
  if (!player) return;
  const b = bySlug[player.slug];
  const meta = metaFor(player.slug);
  const active = activeChapter(meta);
  const ch = active.ch;
  const elapsed = Math.min(active.dur, Math.max(0, player.pos - active.start));
  const pct = active.dur ? elapsed / active.dur * 100 : 0;
  // a new book slides its meta in instead of swapping instantly
  if (paintedSlug && paintedSlug !== player.slug){
    playerEl.classList.remove("is-swapping");
    void playerEl.offsetWidth;
    playerEl.classList.add("is-swapping");
    setTimeout(() => playerEl.classList.remove("is-swapping"), 260);
  }
  paintedSlug = player.slug;
  pArt.src = `${coverFor(b.slug)}`;
  /* the flyer is the same book: keeping its source set and decoded while the
     sheet is at rest means the cover changes hands at either end of the trip
     without waiting for a load, which is a blink on the first frame otherwise */
  if (npFly.getAttribute("src") !== pArt.src) npFly.src = pArt.src;
  pTitle.textContent = b.t;
  pSub.textContent = `Chapter ${ch.no}, ${fmtLeft(active.dur - elapsed)}`;
  playerOpen.setAttribute("aria-label", `Open now playing: ${b.t}`);
  // the player surfaces take their palette from the cover's chroma
  playerEl.style.setProperty("--aura", b.c);
  np.style.setProperty("--aura", b.c);
  setBarProgress(pct / 100);
  cloneSync();
  playerEl.classList.toggle("is-playing", player.playing);
  pPlay.setAttribute("aria-label", player.playing ? "Pause" : "Play");
  npPlay.setAttribute("aria-label", player.playing ? "Pause" : "Play");

  if (np.open){
    /* Re-writing the same cover or title replaces the image source and the text
       node, which repaints the poster and the heading for nothing — on the frame
       the sheet lifts off, that reads as the title and the poster refreshing. */
    const cover = `${coverFor(b.slug)}`;
    if (npArt.getAttribute("src") !== cover){
      npArt.src = cover;
      npArt.alt = `${b.t} cover`;
    }
    setText(npTitle, b.t);
    setText(npAuthor, b.a);
    setText(npChapter, `Chapter ${ch.no} of ${meta.chapters.length}`);
    if (ch.no !== npShownCh){
      npShownCh = ch.no;
      np.classList.remove("is-turning");
      void np.offsetWidth;
      np.classList.add("is-turning");
      setTimeout(() => np.classList.remove("is-turning"), 320);
    }
    setText(npLabel, `Chapter ${ch.no}, ${ch.t}`);
    const quote = active.ch.hasText ? (transcripts.get(b.slug+":"+ch.no)||"Loading chapter text…") : "Chapter text is not available.";
    if(active.ch.hasText&&!transcripts.has(b.slug+":"+ch.no))void loadTranscript(b.slug,ch.no).then(()=>{if(player?.slug===b.slug&&player.ch===ch.no)paintPlayer();}).catch(()=>{});
    setText(npPassageBase, quote);
    setText(npPassageRead, quote);
    if (npQuote) setText(npQuote, `“${quote}”`);
    npPassageRead.style.setProperty("--read", "0%");
    npRange.max = String(Math.max(1, Math.round(active.dur)));
    if (!scrubbing) npRange.value = String(Math.round(elapsed));
    npRange.setAttribute("aria-valuetext", `${fmt(elapsed)} of ${fmt(active.dur)}, chapter ${ch.no}`);
    npRange.style.setProperty("--fill", pct.toFixed(2) + "%");
    npPos.textContent = fmt(elapsed);
    npDur.textContent = fmt(active.dur);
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

  if (toc.open && !tocPickerSlug){
    if (listBuiltFor !== player.slug){
      listBuiltFor = player.slug;
      npList.innerHTML = meta.chapters.map(c => `
        <button class="np-ch" data-ch="${c.no}" role="listitem" style="--i:${Math.min(c.no, 8)}">
          <span class="np-ch-fill" aria-hidden="true"></span>
          <span class="np-ch-no">${c.no}</span>
          <span class="np-ch-name">${escapeHTML(c.t)}</span>
          <span class="np-ch-dur">${fmt(c.dur)}${c.price>0?` · ${c.price} coins`:" · Free"}</span>
        </button>`).join("");
      npList.querySelectorAll(".np-ch").forEach(row => row.addEventListener("click", () => {
        const no = +row.dataset.ch;
        goToChapter(no, meta.chapters[no - 1].start, true);
        animateClose(toc);
      }));
    }
    if (toc.open){
      tocMeta.textContent = `${b.t}, ${meta.chapters.length} chapters`;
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

/* the mini player's progress lives as a ring around its play button: --p runs
   0..1 on the bar and on the morph clone, which copies the button markup */
function setBarProgress(p){
  const v = Math.max(0, Math.min(1, p || 0)).toFixed(4);
  if (playerEl.style.getPropertyValue("--p") !== v) playerEl.style.setProperty("--p", v);
  if (npBarClone && npBarClone.style.getPropertyValue("--p") !== v) npBarClone.style.setProperty("--p", v);
  playerFill.style.transform = `scaleX(${v})`;
}
/* per-frame and per-quarter-second paints: the engine touches only these */
function paintProgress(){
  if (!player) return;
  const meta = metaFor(player.slug);
  const active = activeChapter(meta);
  const elapsed = Math.min(active.dur, Math.max(0, player.pos - active.start));
  const pct = active.dur ? elapsed / active.dur : 0;
  setBarProgress(pct);
  if (np.open){
    npRange.style.setProperty("--fill", (pct * 100).toFixed(2) + "%");
    if (!scrubbing) npRange.value = String(Math.round(elapsed));
  }
}
function paintClock(){
  if (!player) return;
  const meta = metaFor(player.slug);
  const active = activeChapter(meta);
  const elapsed = Math.min(active.dur, Math.max(0, player.pos - active.start));
  pSub.textContent = `Chapter ${active.ch.no}, ${fmtLeft(active.dur - elapsed)}`;
  if (np.open){
    npPos.textContent = fmt(elapsed);
    npRange.setAttribute("aria-valuetext", `${fmt(elapsed)} of ${fmt(active.dur)}, chapter ${active.ch.no}`);
    // No word-level highlighting without timestamped narration metadata.
    npPassageRead.style.setProperty("--read","0%");
    npTimerVal.textContent = timerEnd
      ? `${Math.max(1, Math.ceil((timerEnd - Date.now()) / 60000))}m`
      : "Timer";
  }
}

/* the player never tears down to reach the mini player: the same surface just
   parks on the bar's box, so there is no second thing to fade in */
function enterBar(){
  if (!np.open) return;
  /* a surface with nothing to show is debris: with no player there is no bar
     to rest on, so the dialog simply goes away */
  if (playerEl.hidden){ dismissNp(); return; }
  cancelSpring();
  const r = np.getBoundingClientRect();
  const b = barBox();
  if (!npBarClone.innerHTML || cloneSlug !== (player && player.slug)) cloneSetup(b, r);
  else clonePlace(b, r);
  npBarClone.style.borderRadius = "";
  resetPlayerContent(npBarClone);
  np.classList.add("is-bar", "is-morph");
  np.classList.remove("is-morph-in", "is-morph-out", "is-npdrag", "is-artflying");
  npPlate.style.transition = "none";
  applyPlate(r, b, barRadius(), 1);
  // at rest the bar's copy is the only visible player
  npInner.style.transition = "none";
  npInner.style.opacity = "0";
  weldRelease();
  root.style.setProperty("--npdim", "0");
  npScrim.style.opacity = "";
  npBarClone.style.transition = "none";
  npBarClone.style.opacity = "";
  npBarClone.style.translate = "";
  npBarClone.classList.add("is-up");
  cloneSync();
  // gesture springs need the base transition back
  npBarClone.style.transition = "";
  npFly.hidden = true;
  releaseScrollLock();
  root.classList.add("np-bar");
  npInner.inert = true;
  if (npInner.contains(document.activeElement)) document.querySelector(".dock-item.is-active")?.focus({ preventScroll: true });
  npScrim.style.transition = "";
  popNpEntry();
  /* parked on the bar: the next grab reads its start from the plate's live box,
     so the progress bookkeeping has to agree with where the surface now is */
  plateP = 1;
}
/* reopening is the collapse played backwards: the same surface, the same spring,
   the same painter, pointed at the other end */
function expandFromBar(){
  if (!np.open || !np.classList.contains("is-bar")) return;
  np.classList.remove("is-bar");
  npInner.inert = false;
  scrollLockY = window.scrollY;
  root.classList.remove("np-bar");
  root.classList.add("has-modal");
  if (!refuseNpEntry()){ npHistory = true; history.pushState({ sdabModal: 1 }, ""); }
  if (!canMorph()){ openNp(); return; }
  morphTo(0);
  npInner.focus({ preventScroll: true });
}
function dismissNp(){
  if (!np.open) return;
  popNpEntry();
  /* while the surface is parked, the bar on screen is the dialog's copy and the
     page's own bar is stood down. Taking the parked state off here would bring
     that bar back for the length of the dismissal, sliding out from under the
     dock after the copy the finger was holding had already gone */
  if (np.classList.contains("is-bar")) playerEl.hidden = true;
  root.classList.remove("np-bar");
  np.classList.remove("is-bar");
  /* the bar the user was holding is the one that leaves: without this the page's
     own bar blinked back in at the dock as the surface went, which read as a
     second mini player waiting underneath the whole time */
  dismissMiniPlayer();
  closeSheet(np);
  endMorph();
}
/* One entry per surface. The player does not push its own while a modal sheet
   already owns the current entry, and never pushes inside a host frame. */
function refuseNpEntry(){
  /* The player keeps no history entry at all. Its own pop was the only thing in
     the whole app that could ever call history.back(), and in a host preview or a
     reloading tab that pop lands on whatever entry is underneath — which reloads
     or leaves the app. A surface that never writes history can never navigate. */
  return true;
}

/* The player only ever pops an entry it pushed itself. Opening it from a book
   drawer used to leave two competing entries: the drawer's deferred pop took the
   player's entry, and the player's own close then walked back past the app's base
   entry — the browser left the app, and coming back looked like a reload. */
function popNpEntry(){
  if (!npHistory) return;
  npHistory = false;
  if (framedApp) return;
  if (!history.state || !history.state.sdabModal) return;
  suppressPop = true;
  history.back();
  setTimeout(() => { suppressPop = false; }, 500);
}

function openNp(keepClone){
  if (!player) return;
  if (np.open && np.classList.contains("is-bar")){ expandFromBar(); return; }
  if (!np.open){
    const op = document.activeElement;
    np.__opener = op && op !== document.body && !np.contains(op) ? op : null;
  }
  npInner.inert = false;
  cancelSpring();
  np.style.removeProperty("--npdrag");
  np.style.removeProperty("--npprog");
  root.style.setProperty("--npdim", "1");
  npScrim.style.opacity = "";
  npInner.style.opacity = "";
  weldRelease();
  /* the sheet opens at the whole screen: whatever box a trip left on the card
     would otherwise be the box it opens in */
  npPlate.style.transform = "";
  npPlate.style.width = "";
  npPlate.style.height = "";
  npPlate.style.borderRadius = "";
  npInner.style.clipPath = "";
  npInner.style.transition = "";
  np.classList.remove("is-artflying");
  if (!keepClone) cloneEnd();
  openSheet(np);
  if (!refuseNpEntry()){ npHistory = true; history.pushState({ sdabModal: 1 }, ""); }
  paintPlayer();
  // the poster must never cross-fade: the flyer hands over to it at the exact
  // same rect, and a fade there reads as the cover flickering
  npArt.style.transition = "none";
  // the player always opens at the top: a remembered scroll would put the
  // poster off-screen and break the cover's flight out of the mini bar
  npInner.scrollTop = 0;
  npInner.focus({ preventScroll: true });
  nativeQueue();
}

/* ---------- mini ⇄ full: the player expands out of the mini bar ---------- */
let plateLast = "";
let flyLast = "";
/* how far down the pull the sheet currently is, 0 = the full player. The gesture
   and the release spring share it so an interrupted spring hands its exact
   position and speed back to the next grab */
let plateP = 0;
let innerLast = "";
let dimLast = "";
let plateSpring = null;
function cancelSpring(){
  nativeStop(true);
  if (plateSpring){
    const sp = plateSpring;
    sp.stop = true;
    if (sp.animations){
      sp.sample();
      plateP = sp.x;
      for (const anim of sp.animations) anim.cancel();
      compositorClear();
      dragPaint(sp.g, plateP);
    } else cancelAnimationFrame(sp.raf);
    plateSpring = null;
    np.classList.remove("is-springing");
  }
}

function endMorph(){
  cancelSpring();
  plateP = 0;
  morphG = null;
  /* the inline geometry goes with the classes, so the frame caches have to go
     with it or the next pull would start from a stale box */
  plateLast = "";
  flyLast = "";
  innerLast = "";
  dimLast = "";
  cloneLast = "";
  np.classList.remove("is-morph", "is-morph-in", "is-morph-out", "is-artflying");
  for (const el of [npPlate, npBg]){
    el.style.transition = "";
    el.style.opacity = "";
  }
  npPlate.style.transform = "";
  npPlate.style.borderRadius = "";
  npPlate.style.left = "";
  npPlate.style.top = "";
  npPlate.style.right = "";
  npPlate.style.bottom = "";
  npPlate.style.width = "";
  npPlate.style.height = "";
  npInner.style.transition = "";
  npInner.style.opacity = "";
  weldRelease();
  npInner.style.clipPath = "";
  /* the sheet is the whole screen here, so the dim behind it stays where the
     painter left it: taking the property away would hand the scrim to its own
     transition and fade the room out under a full-screen card */
  root.style.setProperty("--npdim", "1");
  npScrim.style.opacity = "";
  npScrim.style.transition = "";
  npFly.hidden = true;
  npFly.style.transition = "";
  npFly.style.transform = "";
  npFly.style.inlineSize = "";
  npFly.style.blockSize = "";
  npFly.style.borderRadius = "";
  npFly.style.opacity = "";
  npTop.style.opacity = "";
  playerEl.classList.remove("is-hiding", "is-morphing");
  playerEl.style.translate = "";
  playerEl.style.transform = "";
  np.classList.remove("is-npdrag", "is-springing");
  cloneEnd();
  nativeQueue();
}

let cloneSlug = "";
/* a true copy of the bar, laid out at the bar's own box: the surface carries
   the bar the whole way, so the pull never ends with two different things */
function clonePlace(b, d){
  const l = (b.left - d.left) + "px", t = (b.top - d.top) + "px",
        w = b.width + "px", h = b.height + "px";
  if (npBarClone.style.left !== l) npBarClone.style.left = l;
  if (npBarClone.style.top !== t) npBarClone.style.top = t;
  if (npBarClone.style.width !== w) npBarClone.style.width = w;
  if (npBarClone.style.height !== h) npBarClone.style.height = h;
}
function cloneSetup(b, d){
  npBarClone.className = "player np-barclone" +
    (playerEl.classList.contains("is-playing") ? " is-playing" : "");
  npBarClone.innerHTML = playerEl.innerHTML.replace(/\sid="[^"]*"/g, "");
  cloneSlug = player ? player.slug : "";
  clonePlace(b, d);
  cloneLive = {
    title: npBarClone.querySelector("strong"),
    sub: npBarClone.querySelector("small"),
    fill: npBarClone.querySelector(".player-fill span"),
  };
  npBarClone.classList.remove("is-up");
  npBarClone.style.translate = "";
  npBarClone.style.transform = "";
}
function cloneSync(){
  if (!cloneLive) return;
  if (cloneLive.title) setText(cloneLive.title, pTitle.textContent);
  if (cloneLive.sub) setText(cloneLive.sub, pSub.textContent);
  if (cloneLive.fill && cloneLive.fill.style.transform !== playerFill.style.transform) cloneLive.fill.style.transform = playerFill.style.transform;
  npBarClone.classList.toggle("is-playing", playerEl.classList.contains("is-playing"));
}
function cloneEnd(){
  /* disarmed, not erased: clearing the markup reloads the copy's cover and
     rewrites its title on the next trip, which is the bar's book visibly
     reloading as the surface lands */
  npBarClone.style.transition = `opacity ${moMs(110)}ms linear`;
  npBarClone.style.opacity = "";
  npBarClone.classList.remove("is-up");
  npBarClone.style.translate = "";
}

/* the surface box and the content clip are one thing: while the surface is
   reshaping, nothing may paint outside it.
   Geometry is quantised to a tenth of a pixel and cached: whole pixels made the
   shrink stair-step on a high-density screen, and a finger that creeps by a third
   of a pixel used to re-run layout for the sheet, the flyer and the page behind
   them, which is most of what made the pull feel heavy. */
const DPR = Math.max(1, Math.min(3, window.devicePixelRatio || 1));
/* Every painted box snaps to whole DEVICE pixels. A tenth of a CSS pixel is
   often a fraction of a device pixel, so at fractional display scaling the card's
   edge and corner antialiasing were recomputed at a slightly different phase on
   every frame of a trip — a shimmer on the very edge the eye is following. */
function q1(v){ return Math.round(v * DPR) / DPR; }

/* The sheet's content is a child of the surface, so the card's box is what moves
   it. Pinned to the screen size for the length of a trip, the controls ride the
   card and are cut by it; unpinned they would be re-laid out into the bar's shape
   on every frame, which is what made a pull look like scattered widgets. */
function weldPin(dR){
  npInner.style.width = q1(dR.width) + "px";
  npInner.style.height = q1(dR.height) + "px";
  /* the block keeps the place it has on the screen: its own auto margins would
     re-centre it inside a card that is folding under it */
  npInner.style.marginInline = "0";
  npInner.style.left = q1((dR.width - npInner.offsetWidth) / 2) + "px";
  /* the material is pinned to the screen as well, so the card can fold without
     the gradient being re-rastered at a new size */
  npSurf.style.width = q1(dR.width) + "px";
  npSurf.style.height = q1(dR.height) + "px";
}
function weldRelease(){
  npInner.style.width = "";
  npInner.style.height = "";
  npInner.style.transform = "";
  npInner.style.left = "";
  npInner.style.marginInline = "";
  npSurf.style.width = "";
  npSurf.style.height = "";
  npSurf.style.transform = "";
}

function applyPlate(r, box, radius, opacity){
  const l = q1(box.left - r.left);
  const t = q1(box.top - r.top);
  const w = q1(box.width);
  const h = q1(box.height);
  const rad = q1(radius);
  const key = [l, t, w, h, rad, Math.round(opacity * 100)].join('/');
  if (key === plateLast) return;
  plateLast = key;
  /* The card is a box, not a clip. It travels by transform, so a frame that only
     moves the sheet is work the compositor does on its own; a frame that folds it
     lays out an empty box, because both the content and the material are pinned
     to the screen size and ride the card. Nothing is masked and nothing behind
     the card is re-rastered. */
  const tf = 'translate(' + l + 'px, ' + t + 'px)';
  if (npPlate.style.transform !== tf) npPlate.style.transform = tf;
  const ws = w + 'px', hs = h + 'px', rs = rad + 'px';
  if (npPlate.style.width !== ws) npPlate.style.width = ws;
  if (npPlate.style.height !== hs) npPlate.style.height = hs;
  if (npPlate.style.borderRadius !== rs) npPlate.style.borderRadius = rs;
  /* the material stays where the screen put it, pulled back by exactly the card's
     own travel, so the gradient the card shows never slides under the finger */
  const back = 'translate(' + (-l) + 'px, ' + (-t) + 'px)';
  if (npSurf.style.transform !== back) npSurf.style.transform = back;
  npPlate.style.opacity = String(opacity);
}

function placeFlyer(card, box, radius){
  /* the box is resized, never scaled: a non-uniform scale squashes the cover,
     while object-fit only crops when the box itself changes. The cover lives
     inside the card, so the card's own edge is what cuts it */
  const l = q1(box.left - card.left);
  const t = q1(box.top - card.top);
  const w = q1(box.width);
  const h = q1(box.height);
  const rad = q1(radius);
  const key = [l, t, w, h, rad].join("/");
  if (key === flyLast) return;
  flyLast = key;
  npFly.style.transform = `translate(${l}px, ${t}px)`;
  npFly.style.inlineSize = w + "px";
  npFly.style.blockSize = h + "px";
  npFly.style.borderRadius = rad + "px";
}

function canMorph(){  return !reduceMotion && !!player && !playerEl.hidden &&
    !playerEl.classList.contains("is-dismissing");
}

/* ---------- mini ⇄ full: one container, one progress, one spring ----------
   The surface is the only thing that moves. Everything on screen is a pure
   function of one progress value — plateP, 0 the whole screen and 1 the mini
   bar — painted by dragPaint(): the card's box and corner, the content's alpha,
   the dim, the room's depth, the bar's copy and the cover. A finger writes that
   value directly and the release springs it; a tap springs it from wherever the
   surface already is. There is no second clock on any path, so nothing can
   arrive before or after the thing it belongs to, and a tap that lands in the
   middle of a trip turns it around instead of restarting it. */

let morphG = null;
let cloneLast = "";
let cloneOx = null;
let cloneOy = null;

/* The bar's box as it rests. Its own entrance animation and the settle after a
   swipe both move it by transform, and a morph aimed at the box it happens to be
   drawn at would land off the dock and snap onto it. The offset box is immune to
   both, so the surface always travels to where the bar is going to be. */
function barBox(){
  const s = playerEl.offsetParent.getBoundingClientRect();
  return {
    left: s.left + playerEl.offsetLeft,
    top: s.top + playerEl.offsetTop,
    width: playerEl.offsetWidth,
    height: playerEl.offsetHeight,
  };
}
/* the cover's slot in the bar, re-based on the same resting box */
function barThumb(){
  const t = pArt.getBoundingClientRect(), live = playerEl.getBoundingClientRect(), b = barBox();
  return {
    left: b.left + (t.left - live.left),
    top: b.top + (t.top - live.top),
    width: t.width,
    height: t.height,
  };
}

/* One progress drives the whole trip. The card contracts toward the dock while
   the poster centre follows one quadratic path from the full-bleed cover to the
   bar's thumb slot: it stays centred early, then arcs left into the dock. */
const DOCK_SETTLE = .5;
function barRadius(){
  const r = parseFloat(getComputedStyle(playerEl).borderTopLeftRadius);
  return Number.isFinite(r) ? r : 20;
}
function shapeFrame(g, p){
  const pc = Math.max(0, Math.min(1, p));
  const drop = g.b.top - g.r.top;
  const width = g.r.width + (g.b.width - g.r.width) * pc;
  const height = g.r.height + (g.b.height - g.r.height) * pc;
  const fadeT = Math.min(1, pc / .15);
  const contentOut = fadeT * fadeT * (3 - 2 * fadeT);
  const flyT = pc ** 1.2;
  const cw = g.art.width + (g.thumb.width - g.art.width) * flyT;
  const ch = g.art.height + (g.thumb.height - g.art.height) * flyT;
  /* Both coordinates are smooth polynomials of the same progress; y passes
     through the shrinking card's centre at half-way, so there is no bound
     between a settle phase and a slide phase to stall or kink. */
  const artCx = g.art.left + g.art.width / 2;
  const artCy = g.art.top + g.art.height / 2;
  const thumbCx = g.thumb.left + g.thumb.width / 2;
  const thumbCy = g.thumb.top + g.thumb.height / 2;
  const midCy = g.r.top + drop * .5 + (g.r.height + (g.b.height - g.r.height) * .5) / 2;
  const ctrlY = 2 * midCy - (artCy + thumbCy) / 2;
  const inv = 1 - pc;
  const cx = artCx + (thumbCx - artCx) * pc * pc;
  const cy = inv * inv * artCy + 2 * inv * pc * ctrlY + pc * pc * thumbCy;
  return {
    p: pc,
    x: (g.b.left - g.r.left) * pc,
    y: drop * pc + (p > 1 ? Math.min(.02, p - 1) * drop * DOCK_SETTLE : 0),
    width, height,
    radius: g.radius * (1 - (1 - pc) ** 2),
    content: 1 - contentOut,
    shift: (width - g.r.width) / 2,
    fly: flyT,
    flyBox: {
      left: cx - cw / 2, top: cy - ch / 2,
      width: cw, height: ch, radius: 10 * flyT,
    },
  };
}

/* The geometry of a trip, measured once. The poster's rect is taken as its offset
   inside the content block rather than off the screen, so it stays the expanded
   slot wherever the card has got to: measured live, a sheet caught half way down
   would send the cover flying from the wrong place. The block is pinned first, so
   the poster is laid out at the size it has on the full screen. */
function morphGeo(){
  /* a pull that starts while the sheet is still sliding in would measure its box
     through that transform, and the whole trip would be built on a dialog that is
     not where it is about to be */
  if (np.getAnimations){
    for (const anim of np.getAnimations()){ try { anim.finish(); } catch {} }
  }
  const r = np.getBoundingClientRect();
  weldPin(r);
  const i = npInner.getBoundingClientRect();
  const a = npArt.getBoundingClientRect();
  const pages = npPages.getBoundingClientRect(), poster = pagePoster.getBoundingClientRect();
  return {
    r,
    b: barBox(),
    /* the poster's offset inside the block, which is pinned to the card: the slot
       travels with the card and the flyer reads its place off this */
    art: {
      left: r.left + (pages.left - i.left) + (a.left - poster.left),
      top: r.top + (a.top - i.top),
      width: a.width,
      height: a.height,
    },
    thumb: barThumb(),
    radius: barRadius(),
    /* the cover only flies while the slot it leaves is on screen: a sheet scrolled
       past the poster has nowhere to fly from, and there the poster simply rides
       the card out */
    fly: pageIdx === 0 && a.height > 8 && a.top >= i.top - 2 && a.bottom <= i.bottom + 2,
  };
}

/* What has to be true before the first painted frame, in either direction: no CSS
   transition anywhere on the path (the painter owns every property), the content
   pinned to the screen box so the card carries and cuts it, the room frozen at
   the depth it is actually at, and the bar's copy built and in step with the
   page's own bar. */
function morphBegin(g){
  cancelSpring();
  np.classList.add("is-morph");
  np.classList.remove("is-morph-in", "is-morph-out", "is-artflying", "is-npdrag");
  np.style.removeProperty("--npdrag");
  np.style.removeProperty("--npprog");
  for (const el of [npPlate, npSurf, npInner, npScrim, npBarClone, npFly]) el.style.transition = "none";
  /* the page's own bar leaves before the first painted frame, not on the frame
     that happens to leave a parked p of 1: a trip that starts on the dock would
     otherwise show the page bar under the surface for one frame and blink it out */
  playerEl.classList.add("is-morphing");
  weldPin(g.r);
  /* the block is solid for the whole trip — only the chrome row fades — and a
     trip that starts on the dock finds it parked at zero */
  npInner.style.opacity = "1";
  plateLast = innerLast = dimLast = flyLast = cloneLast = "";
  cloneOx = cloneOy = null;
  /* the copy is re-laid out, not rebuilt: replacing its markup mid-trip reloads
     the thumbnail and rewrites the title, which shows up as the bar's book
     refreshing on the first frame */
  if (!npBarClone.innerHTML || cloneSlug !== (player && player.slug)) cloneSetup(g.b, g.r);
  else clonePlace(g.b, g.r);
  cloneSync();
  if (g.fly){
    const fsrc = pArt.currentSrc || pArt.src;
    if (npFly.src !== fsrc) npFly.src = fsrc;
    npFly.style.opacity = "1";
  }
}

const npScroll = document.getElementById("npScroll");
const npScrollTrack = document.getElementById("npScrollTrack");
const npFlyCrop = document.getElementById("npFlyCrop");
let nativeFlight = null;

function compositorCapable(){
  /* One morph path for every device. The phone-only ScrollTimeline/WAAPI path
     diverged from the desktop painter and broke on Android; the JS painter
     every desktop browser already runs is the source of truth now. */
  return false;
}

/* Keyframes are sampled where the arc bends instead of at fixed 1/200 steps,
   and each element gets one track carrying all of its properties. That keeps
   nativeArm and every spring release to a few hundred keyframes instead of
   rebuilding thousands on the main thread. */
const NATIVE_P = [0, .01, .02, .035, .055, .08, .105, .13, .15, .175, .205, .24, .28, .325, .375, .43, .485, .54, .595, .65, .705, .76, .81, .855, .895, .925, .95, .968, .98, .988, .994, 1];

function compositorFrames(g, samples, scrollDist = 0){
  const { r, b, art } = g;
  const geometry = p => shapeFrame(g, p);
  const tracks = [];
  const track = (el, build) => tracks.push({ el, frames: samples.map(s => ({ offset: s.offset, ...build(geometry(s.p)) })) });
  track(npPlate, f => ({
    transform: `translate(${f.x}px, ${f.y + scrollDist * (1 - f.p)}px)`,
  }));
  /* the card face is three transform-only slices, so the crop never falls back
     to main-thread clip-path animation while the finger moves it */
  const sx = f => (f.width / r.width).toFixed(5);
  track(npCardTop, f => ({ transform: `scaleX(${sx(f)})` }));
  track(npCardBody, f => ({ transform: `scale(${sx(f)}, ${(Math.max(0, f.height - 38) / 40).toFixed(5)})` }));
  track(npCardBottom, f => ({ transform: `translateY(${(f.height - 20).toFixed(2)}px) scaleX(${sx(f)})` }));
  track(npInner, f => ({ opacity: String(f.content), transform: `translateX(${f.shift}px)` }));
  track(npScrim, f => ({ opacity: String(1 - f.p) }));
  track(npBarClone, f => ({
    opacity: String(Math.max(0, Math.min(1, (f.p - .98) / .02))),
    transform: `translate(${r.left + f.x - b.left}px, ${r.top + f.y - b.top}px)`,
  }));
  if (g.fly && !FX.has("fly")){
    const flyer = f => {
      const box = f.flyBox;
      return {
        x: box.left - (r.left + f.x),
        y: box.top - (r.top + (b.top - r.top) * f.p),
        sx: box.width / art.width, sy: box.height / art.height,
      };
    };
    track(npFlyCrop, f => {
      const q = flyer(f);
      return { transform: `translate(${q.x}px, ${q.y}px) scale(${q.sx}, ${q.sy})` };
    });
    track(npFly, f => {
      const q = flyer(f), scale = q.sx / q.sy;
      return { transform: `translateY(${art.height * (1 - scale) * .26}px) scaleY(${scale})` };
    });
  }
  return tracks;
}

function compositorSetup(g){
  np.classList.add("is-compositor");
  npBarClone.style.translate = "";
  if (g.fly && !FX.has("fly")){
    npFlyCrop.style.width = g.art.width + "px";
    npFlyCrop.style.height = g.art.height + "px";
    npFly.style.inlineSize = g.art.width + "px";
    npFly.style.blockSize = g.art.height + "px";
    npFly.hidden = false;
    np.classList.add("is-artflying");
  }
}

function compositorClear(){
  np.classList.remove("is-compositor", "is-native");
  npPlate.style.clipPath = "";
  npPlate.style.left = "";
  npPlate.style.top = "";
  npFlyCrop.style.width = "";
  npFlyCrop.style.height = "";
  npBarClone.style.transform = "";
  npScrollTrack.style.height = "";
}

function nativeStop(paint){
  const d = nativeFlight;
  if (!d) return;
  if (d.springing){ d.springing = false; cancelAnimationFrame(d.raf); d.raf = 0; }
  const p = Math.max(0, Math.min(1, 1 - npScroll.scrollTop / d.dist));
  nativeFlight = null;
  for (const anim of d.animations) anim.cancel();
  compositorClear();
  plateP = p;
  if (paint) dragPaint(d.g, p);
}

function nativeArm(){
  if (!compositorCapable() || !np.open || np.classList.contains("is-bar") || plateSpring || npDrag || barMorph || pagerDrag?.locked || pagePoster.getAnimations().some(a => a.transitionProperty === "transform" && a.playState === "running") || nativeFlight) return;
  const g = morphGeo();
  morphG = g;
  plateP = 0;
  morphBegin(g);
  dragPaint(g, 0);
  compositorSetup(g);
  np.classList.add("is-native");
  npPlate.style.left = "0px";
  npPlate.style.top = "0px";
  const dist = Math.max(240, Math.round(g.b.top - g.r.top));
  npScrollTrack.style.height = (npScroll.clientHeight + dist) + "px";
  npScroll.scrollTop = dist;
  const timeline = new ScrollTimeline({ source: npScroll, axis: "y" });
  const samples = NATIVE_P.map(p => ({ offset: 1 - p, p })).sort((a, b) => a.offset - b.offset);
  const animations = compositorFrames(g, samples, dist).map(t => t.el.animate(t.frames, { timeline, fill: "both" }));
  nativeFlight = { g, dist, animations, p: 0, v: 0, lastT: performance.now(), touching: false, touchActive: false, touchV: null, lastY: 0 };
}

function nativeQueue(){ requestAnimationFrame(nativeArm); }
pagePoster.addEventListener("transitionend", e => { if (e.target === pagePoster && e.propertyName === "transform") nativeQueue(); });

function compositorSpring(g, to, dur, bounce, v, end){
  cancelSpring();
  compositorSetup(g);
  np.classList.add("is-springing");
  const w = 2 * Math.PI / (dur * (MOTION_SLOW || 1)), k = w * w, c = 2 * (1 - bounce) * w;
  const samples = [{ p: plateP, offset: 0 }];
  let x = plateP, vel = v;
  const h = 1 / 240;
  for (let i = 1; i <= 2400; i++){
    vel += (-k * (x - to) - c * vel) * h;
    x += vel * h;
    let done = false;
    if (to === 1){
      /* the dock receipt keeps its underdamped overshoot: the card dips a few
         pixels past the bar and springs back instead of stopping dead on the
         crossing frame. Its size stays the bar's (shapeFrame), so the plate and
         the bar copy never disagree. */
      if (i > 8 && Math.abs(x - to) < .0007 && Math.abs(vel) < .015){ x = to; done = true; }
    } else {
      const landed = x <= 0;
      if (landed || (Math.abs(x - to) < .0015 && Math.abs(vel) < .02)){ x = to; done = true; }
    }
    samples.push({ p: x, offset: i * h });
    if (done) break;
  }
  const seconds = samples[samples.length - 1].offset;
  for (const s of samples) s.offset /= seconds;
  /* 60 Hz keyframes are enough for a sub-second spring; the compositor
     interpolates them at display rate without rebuilding 150 frames per track */
  const keys = [];
  let lastKey = -1;
  for (const s of samples){
    if (lastKey < 0 || s.offset - lastKey >= 1 / 60 - 1e-6 || s === samples[samples.length - 1]){
      keys.push(s);
      lastKey = s.offset;
    }
  }
  const animations = compositorFrames(g, keys).map(t => t.el.animate(t.frames, { duration: seconds * 1000, fill: "both", easing: "linear" }));
  const sp = { g, to, v, x: plateP, stop: false, animations, samples };
  sp.sample = () => {
    const u = Math.max(0, Math.min(1, (animations[0].currentTime || 0) / (seconds * 1000)));
    const j = Math.min(samples.length - 2, Math.floor(u * (samples.length - 1)));
    const a = samples[j], b = samples[j + 1], f = (u - a.offset) / (b.offset - a.offset);
    sp.x = a.p + (b.p - a.p) * f;
    sp.v = (b.p - a.p) / h;
  };
  plateSpring = sp;
  animations[0].onfinish = () => {
    if (plateSpring !== sp) return;
    plateP = to;
    cancelSpring();
    plateP = to;
    end();
  };
}

npScroll.addEventListener("scroll", () => {
  const d = nativeFlight;
  if (!d) return;
  const p = Math.max(0, Math.min(1, 1 - npScroll.scrollTop / d.dist));
  const now = performance.now(), dt = now - d.lastT;
  if (!d.touchActive && !d.springing && dt > 0) d.v = d.v * .6 + ((p - d.p) * d.dist / dt) * .4;
  d.p = p;
  d.lastT = now;
  plateP = p;
}, { passive: true });

npScroll.addEventListener("touchstart", e => {
  const d = nativeFlight;
  if (!d) return;
  if (d.springing){ d.caughtTarget = d.springTarget ?? null; d.springing = false; cancelAnimationFrame(d.raf); d.raf = 0; }
  else d.caughtTarget = null;
  d.touching = true;
  d.touchActive = true;
  d.touchV = null;
  d.v = 0;
  d.p = Math.max(0, Math.min(1, 1 - npScroll.scrollTop / d.dist));
  d.caughtP = d.p;
  const t = e.touches[0];
  if (t){ d.lastT = performance.now(); d.lastY = t.clientY; }
}, { passive: true });

npScroll.addEventListener("touchmove", e => {
  const d = nativeFlight;
  if (!d || !d.touchActive) return;
  const t = e.touches[0];
  if (!t) return;
  const now = performance.now();
  const dt = Math.max(8, now - d.lastT);
  const inst = (t.clientY - d.lastY) / dt;
  d.touchV = d.touchV == null ? inst : d.touchV * .55 + inst * .45;
  d.v = d.touchV;
  d.lastY = t.clientY;
  d.lastT = now;
}, { passive: true });

/* The release stays on the scroller the finger was moving: spring the scroll
   offset itself, so the existing ScrollTimeline animations keep running with no
   teardown or keyframe rebuild on the main thread. */
function nativeSpring(d, to, v){
  if (!d || !d.dist) return false;
  const p0 = Math.max(0, Math.min(1, 1 - npScroll.scrollTop / d.dist));
  if (Math.abs(v) < .01 && ((to === 1 && p0 > .999) || (to === 0 && p0 < .001))) return false;
  if (d.springing){ cancelAnimationFrame(d.raf); d.springing = false; }
  d.springing = true;
  d.springTarget = to;
  d.touching = true;
  d.touchActive = false;
  d.lastT = performance.now();
  const dur = to ? .46 : .42;
  const w = 2 * Math.PI / (dur * (MOTION_SLOW || 1));
  const k = w * w, c = 2 * w;
  let x = p0, vel = v, last = performance.now();
  const step = now => {
    if (nativeFlight !== d || !d.springing) return;
    let dt = Math.min(.064, (now - last) / 1000);
    last = now;
    let landed = false;
    while (dt > 0 && !landed){
      const h = Math.min(1 / 240, dt);
      dt -= h;
      vel += (-k * (x - to) - c * vel) * h;
      x += vel * h;
      if (to === 0 && x <= 0) landed = true;
    }
    if (to === 0 && landed) x = 0;
    const done = to === 1
      ? Math.abs(x - to) < .0007 && Math.abs(vel) < .015
      : landed || (Math.abs(x - to) < .0015 && Math.abs(vel) < .02);
    if (done) x = to;
    x = Math.max(0, Math.min(1, x));
    npScroll.scrollTop = (1 - x) * d.dist;
    plateP = x;
    d.p = x;
    if (done){
      d.springing = false;
      d.raf = 0;
      d.touching = false;
      nativeStop(true);
      np.classList.remove("is-npdrag");
      if (to) enterBar();
      else endMorph();
      return;
    }
    d.raf = requestAnimationFrame(step);
  };
  d.raf = requestAnimationFrame(step);
  return true;
}

function nativeRelease(cancelled){
  const d = nativeFlight;
  if (!d || !d.touching) return;
  d.touching = false;
  d.touchActive = false;
  const p = Math.max(0, Math.min(1, 1 - npScroll.scrollTop / d.dist));
  if (p < .001) return;
  const idle = performance.now() - d.lastT;
  const vraw = idle > 120 ? d.v * Math.max(0, 1 - (idle - 120) / 200) : d.v;
  /* A deliberate downward swipe should commit without needing a long drag or a
     hard flick; a tap that only catches a moving spring keeps that spring's
     direction instead of reversing it. */
  const caughtClose = d.caughtTarget === 1 && p >= (d.caughtP ?? 0) - .02 && vraw > -.15;
  const caughtOpen = d.caughtTarget === 0 && p <= (d.caughtP ?? 1) + .02 && vraw < .15;
  d.caughtTarget = null;
  d.caughtP = null;
  const to = !cancelled && !caughtOpen && (p > .14 || (p > .05 && vraw > .35) || caughtClose) ? 1 : 0;
  pagerSwallowedAt = Date.now();
  const v = Math.max(-3.2, Math.min(3.2, vraw * 1000 / d.dist));
  if (to) navigator.vibrate?.(10);
  if (nativeSpring(d, to, v)) return;
  nativeStop(true);
  np.classList.remove("is-npdrag");
  morphSpring(d.g, to, v);
}
npScroll.addEventListener("touchend", e => { if (!e.touches.length) nativeRelease(false); }, { passive: true });
npScroll.addEventListener("touchcancel", () => nativeRelease(true), { passive: true });
npScroll.addEventListener("scrollend", () => {
  if (!nativeFlight || nativeFlight.touching || nativeFlight.springing || nativeFlight.p < .001) return;
  nativeFlight.touching = true;
  nativeRelease(false);
});
window.addEventListener("resize", () => {
  if (!np.open || (!nativeFlight && !plateSpring)) return;
  nativeStop(false);
  endMorph(true);
});

/* the one spring: a flick and a tap are the same motion, the flick only starts
   with the speed the finger gave it */
function morphSpring(g, to, v){
  springSheet(g, to, to ? .46 : .42, to ? .16 : 0, v, to ? enterBar : () => endMorph(true));
}

function morphTo(to){
  /* a trip caught in flight keeps the geometry it started with, so the cover stays
     on the path it is already on instead of jumping to a new one */
  const flying = !!plateSpring;
  if (plateSpring?.sample) plateSpring.sample();
  const g = flying && morphG ? morphG : morphGeo();
  morphG = g;
  /* and it keeps the speed it already has: a reversal that starts from rest stops
     the surface dead and then crawls the rest of the way, which under a run of
     taps turns one trip into a string of restarts */
  const v = flying ? plateSpring.v : 0;
  morphBegin(g);
  if (!flying) plateP = to ? 0 : 1;
  dragPaint(g, plateP);
  morphSpring(g, to, v);
}

/* the page's own bar, dialog closed: the sheet is opened on the bar's box and
   sprung out of it, so the bar is the same surface the player was parked on */
function openNpFromMini(){
  if (!player) return;
  if (np.open){ expandFromBar(); return; }
  if (!canMorph()){ openNp(); return; }
  np.classList.add("is-morph");
  openNp(true);
  morphTo(0);
}

/* and the mirror: the surface is sprung onto the bar and parks there */
function closeNpToMini(){
  if (!np.open) return;
  if (!canMorph()){ animateClose(np); return; }
  if (nativeFlight && !nativeFlight.touching && !nativeFlight.springing && nativeSpring(nativeFlight, 1, 0)){
    pagerSwallowedAt = Date.now();
    return;
  }
  morphTo(1);
}

np.addEventListener("close", () => {
  root.classList.remove("np-bar");
  np.classList.remove("is-bar");
  npInner.inert = false;
  /* the dim is a page sibling now, so it does not go away with the dialog:
     it has to be put back on the page's own clock or the room stays dark */
  root.style.setProperty("--npdim", "0");
  np.style.removeProperty("--npdrag");
  np.style.removeProperty("--npprog");
  releaseScrollLock();
  const op = np.__opener;
  np.__opener = null;
  if (op && op.isConnected && op.getClientRects().length) op.focus({ preventScroll: true });
});
np.addEventListener("click", e => {
  if (np.classList.contains("is-bar")) return;
  if (!e.target.closest(".np-inner")) closeNpToMini();
});
/* on desktop the card leaves the room visible around it, and the dim is the only
   thing a tap outside the sheet can land on: it puts the player away the same way
   the dialog box does on a phone */
npScrim.addEventListener("click", () => {
  if (!np.open || np.classList.contains("is-bar")) return;
  closeNpToMini();
});
/* resting as the bar: a tap reopens the player, a pull down puts it away */
/* the resting bar is an object again: swipe it down, left or right to dismiss,
   or pull it up to reopen the full player */
let barDrag = null;
let barDragAt = 0;
npBarClone.addEventListener("click", e => {
  // the dialog also listens for clicks to collapse; a tap on the resting bar
  // must not fall through to it
  e.stopPropagation();
  if (Date.now() - barDragAt < 350) return;
  if (e.target.closest(".player-btn")){ togglePlay(); return; }
  expandFromBar();
});
npBarClone.addEventListener("pointerdown", e => {
  if (e.target.closest(".player-btn")) return;
  if (e.pointerType === "mouse" && e.button !== 0) return;
  barDrag = { pid: e.pointerId, x: e.clientX, y: e.clientY, lastX: e.clientX, lastY: e.clientY, lastT: performance.now(), axis: null, dx: 0, dy: 0, vx: 0, vy: 0 };
});
function barCloneSnapBack(){
  npBarClone.classList.remove("is-pdrag");
  npBarClone.style.transition = "";
  void npBarClone.offsetWidth;
  npBarClone.style.translate = "";
  npBarClone.style.transform = "";
  npBarClone.style.borderRadius = "";
  resetPlayerContent(npBarClone);
}
/* swipe the parked bar down, left or right to dismiss it; the bar leaves the
   screen in the swipe direction, then the mini player is cleaned up */
function dismissBarClone(mode, startDx, startDy, velocityX){
  barDragAt = Date.now();
  const clone = npBarClone;
  clone.classList.add("is-leaving");
  clone.style.transition = "none";
  clone.style.translate = "";
  clone.style.transform = "";
  clone.style.borderRadius = "";
  const w = window.innerWidth || 390, h = window.innerHeight || 844;
  const horizontal = mode === "left" || mode === "right";
  const ddx = startDx, ddy = Math.max(0, startDy);
  const tx = Math.min(1, Math.abs(ddx) / 150), ty = Math.min(1, ddy / 110);
  const s0 = `scale(${Math.max(.62, 1 - .24 * tx - .16 * ty).toFixed(3)}, ${Math.max(.60, 1 - .16 * tx - .24 * ty).toFixed(3)})`;
  const r0 = Math.min(34, 20 + 14 * tx + 10 * ty);
  const toX = horizontal ? (mode === "left" ? -1 : 1) * (w * .7 + Math.abs(ddx)) : ddx;
  const baseTop = clone.offsetTop || 0;
  const toY = horizontal ? ddy : Math.max(120, h - baseTop + 24);
  const dur = horizontal ? Math.max(170, Math.min(280, 260 - Math.abs(velocityX) * 60)) : 230;
  let anim = null;
  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    try { anim?.cancel(); } catch {}
    clone.classList.remove("is-leaving");
    clone.style.transition = "";
    clone.style.borderRadius = "";
    resetPlayerContent(clone);
    dismissNp();
  };
  if (reduceMotion || typeof clone.animate !== "function"){ finish(); return; }
  anim = clone.animate([
    { transform: `translate3d(${ddx.toFixed(1)}px, ${ddy.toFixed(1)}px, 0) ${s0}`, borderRadius: r0.toFixed(1) + "px", opacity: 1 },
    { transform: `translate3d(${toX.toFixed(1)}px, ${toY}px, 0) scale(.72, .68)`, borderRadius: "32px", opacity: 0 }
  ], { duration: dur, easing: horizontal ? "cubic-bezier(.22,.72,.28,1)" : "cubic-bezier(.4,0,.7,1)", fill: "forwards" });
  anim.onfinish = finish;
  setTimeout(finish, dur + 150);
}
/* ---------- the bar pulled up is the morph under the finger ----------
   Same painter, same progress, same spring as the sheet's own pull-down, run
   from the dock: the finger writes plateP and the bar reshapes into the player
   as it travels, instead of rubber-banding and then playing a canned trip. */
let barMorph = null;

/* the bar's live on-screen box while a finger is dragging it, so a turn from a
   side/down swipe into the upward morph starts from that exact displaced,
   scaled and rounded frame instead of snapping back to the dock first */
function dragOriginFor(el, art){
  const b = el.getBoundingClientRect();
  const t = art ? art.getBoundingClientRect() : null;
  return {
    box: { left: b.left, top: b.top, width: b.width, height: b.height },
    thumb: t ? { left: t.left, top: t.top, width: t.width, height: t.height } : null,
    radius: parseFloat(getComputedStyle(el).borderTopLeftRadius) || 20,
  };
}
/* content motion is one continuous function of both drag components, so
   changing direction through a diagonal never flips the text/art/button
   between two different presets and never snaps them mid-swipe */
function paintPlayerContent(el, dx, ddy, tx, ty){
  const meta = el.querySelector(".player-meta");
  const art = el.querySelector(".player-art");
  const btn = el.querySelector(".player-btn");
  const dir = dx < 0 ? -1 : 1;
  if (meta){
    meta.style.opacity = Math.max(.08, 1 - .86 * tx - .62 * ty).toFixed(3);
    meta.style.transform = `translate3d(${(-dir * 16 * tx).toFixed(2)}px, ${(7 * ty - 4 * tx).toFixed(2)}px, 0)`;
  }
  if (art){
    art.style.opacity = Math.max(.32, 1 - .5 * tx - .45 * ty).toFixed(3);
    art.style.transform = `translate3d(${(dir * 5 * tx).toFixed(2)}px, 0, 0) scale(${(1 - .1 * tx - .1 * ty).toFixed(4)})`;
  }
  if (btn){
    btn.style.opacity = Math.max(.12, 1 - .8 * tx - .6 * ty).toFixed(3);
    btn.style.transform = `translate3d(${(dir * 9 * tx).toFixed(2)}px, 0, 0) scale(${(1 - .14 * tx - .1 * ty).toFixed(4)})`;
  }
}
function resetPlayerContent(el){
  if (!el) return;
  for (const c of el.querySelectorAll(".player-art, .player-meta, .player-btn")){
    c.style.opacity = "";
    c.style.transform = "";
  }
}
/* one 2D drag painter for the mini bar: horizontal and vertical travel both
   feed the same box, scale, radius and content so the bar follows the finger
   along any path without an axis lock */
function paintBarDrag(el, dx, dy){
  const tx = Math.min(1, Math.abs(dx) / 150);
  const ddy = Math.max(0, dy);
  const ty = Math.min(1, ddy / 110);
  const sx = Math.max(.62, 1 - .24 * tx - .16 * ty);
  const sy = Math.max(.60, 1 - .16 * tx - .24 * ty);
  const rad = Math.min(34, 20 + 14 * tx + 10 * ty);
  el.style.translate = "";
  el.style.transform = `translate3d(${dx.toFixed(1)}px, ${ddy.toFixed(1)}px, 0) scale(${sx.toFixed(3)}, ${sy.toFixed(3)})`;
  el.style.borderRadius = rad.toFixed(1) + "px";
  paintPlayerContent(el, dx, ddy, tx, ty);
}
function barMorphStart(pid, y, origin, x){
  if (barMorph || !canMorph()) return null;
  /* the dialog is the surface, so it has to exist to be measured: on the very
     first pull the page's own bar stands in for the parked one */
  if (!np.open) openNp();
  if (np.classList.contains("is-bar")){
    np.classList.remove("is-bar");
    npInner.inert = false;
    scrollLockY = window.scrollY;
    root.classList.remove("np-bar");
    root.classList.add("has-modal");
    if (!refuseNpEntry()){ npHistory = true; history.pushState({ sdabModal: 1 }, ""); }
  }
  const g = morphGeo();
  if (origin && origin.box){
    g.b = origin.box;
    if (origin.thumb) g.thumb = origin.thumb;
    g.radius = origin.radius || g.radius;
  }
  morphG = g;
  morphBegin(g);
  npBarClone.style.translate = "";
  npBarClone.style.transform = "";
  npBarClone.style.borderRadius = "";
  /* the bar copy keeps the dragged fade at p=1 so the handoff frame matches
     the finger's bar instead of snapping text back to full opacity */
  if (origin && (Math.abs(origin.dx || 0) > .5 || (origin.dy || 0) > .5)){
    const cdx = origin.dx || 0, cdy = Math.max(0, origin.dy || 0);
    paintPlayerContent(npBarClone, cdx, cdy, Math.min(1, Math.abs(cdx) / 150), Math.min(1, cdy / 110));
  } else resetPlayerContent(npBarClone);
  dragPaint(g, 1);
  const rest = origin && origin.rest ? origin.rest : barBox();
  const origBox = { left: g.b.left, top: g.b.top, width: g.b.width, height: g.b.height };
  const origThumb = g.thumb ? { left: g.thumb.left, top: g.thumb.top, width: g.thumb.width, height: g.thumb.height } : null;
  return {
    g, pid, startY: y, startX: x == null ? null : x,
    anchorX: origin && origin.anchorX != null ? origin.anchorX : (x == null ? null : x),
    anchorY: origin && origin.anchorY != null ? origin.anchorY : y,
    dx0: origin && origin.dx ? origin.dx : 0,
    dy0: origin && origin.dy ? origin.dy : 0,
    rest, origBox, origThumb,
    lastY: y, lastT: performance.now(), v: null, p: 1,
    dist: Math.max(240, g.b.top - g.r.top),
  };
}
/* sideways travel while the card is mid-morph reshapes the trip's origin with
   the same 2D drag geometry, so the surface follows the finger in both axes
   and a diagonal return reverses into a bar drag with no size pop */
function barMorphTrackX(d, x){
  if (!d || d.startX == null || x == null || !d.g) return;
  const dx = d.dx0 + (x - d.startX);
  const ddy = Math.max(0, d.dy0);
  const tx = Math.min(1, Math.abs(dx) / 150);
  const ty = Math.min(1, ddy / 110);
  const sx = Math.max(.62, 1 - .24 * tx - .16 * ty);
  const sy = Math.max(.60, 1 - .16 * tx - .24 * ty);
  const rad = Math.min(34, 20 + 14 * tx + 10 * ty);
  const rest = d.rest;
  const left = rest.left + dx + rest.width * (1 - sx) / 2;
  const top = rest.top + ddy + rest.height * (1 - sy) / 2;
  const w = rest.width * sx, h = rest.height * sy;
  d.g.b.left = left;
  d.g.b.top = top;
  d.g.b.width = w;
  d.g.b.height = h;
  d.g.radius = rad;
  if (d.g.thumb && d.origThumb && d.origBox){
    const rx = w / d.origBox.width, ry = h / d.origBox.height;
    d.g.thumb.left = left + (d.origThumb.left - d.origBox.left) * rx;
    d.g.thumb.top = top + (d.origThumb.top - d.origBox.top) * ry;
    d.g.thumb.width = d.origThumb.width * rx;
    d.g.thumb.height = d.origThumb.height * ry;
  }
}
function barMorphMove(d, y, x){
  barMorphTrackX(d, x);
  d.p = Math.max(0, Math.min(1, 1 - Math.max(0, d.startY - y) / d.dist));
  const now = performance.now();
  const inst = (y - d.lastY) / Math.max(16, now - d.lastT);
  d.v = d.v == null ? inst : d.v * .6 + inst * .4;
  d.lastY = y;
  d.lastT = now;
  if (!d.queued){
    d.queued = true;
    requestAnimationFrame(() => {
      d.queued = false;
      if (barMorph === d) dragPaint(d.g, d.p);
    });
  }
}
function barMorphEnd(d){
  barMorph = null;
  /* a flick can be released inside a single frame: paint the last finger value
     first, or the spring starts from the pre-drag progress and the sheet snaps
     back and replays its whole trip */
  if (d.p != null) dragPaint(d.g, d.p);
  const idle = performance.now() - d.lastT;
  const vraw = d.v == null ? 0 : (idle > 90 ? d.v * Math.max(0, 1 - (idle - 90) / 150) : d.v);
  /* the finger's speed is screen px/s, up negative here; the spring wants
     progress per second, where up is toward zero */
  const v = Math.max(-3.2, Math.min(3.2, (vraw * 1000) / d.dist));
  /* a short deliberate pull up or an upward flick opens; only a barely moved
     finger falls back to the bar */
  if (d.p < .88 || (d.p < .97 && vraw < -.35)){
    navigator.vibrate?.(6);
    morphSpring(d.g, 0, v);
  } else {
    morphSpring(d.g, 1, v);
  }
}

/* pulling back down through the bar end exits the morph into a live bar drag
   at the same visual box, so the same finger can turn sideways or push back
   down again — the bar and the full player are one reversible gesture */
function reverseBarMorph(e, source){
  const d = barMorph;
  if (!d) return;
  barMorph = null;
  const g = d.g;
  const rest = barBox();
  if (source === "parked"){
    endMorph();
    enterBar();
    clonePlace(rest, np.getBoundingClientRect());
  } else {
    endMorph();
    closeSheet(np);
    root.classList.remove("has-modal");
    root.style.setProperty("--npdim", "0");
    npBarClone.style.transform = "";
    npBarClone.style.borderRadius = "";
    npBarClone.style.opacity = "";
  }
  const el = source === "parked" ? npBarClone : playerEl;
  const ax = d.anchorX == null ? e.clientX : d.anchorX;
  const ay = d.anchorY == null ? e.clientY : d.anchorY;
  const dx = e.clientX - ax;
  const ddy = Math.max(0, e.clientY - ay);
  const axis = (dx === 0 && ddy === 0) ? null : (Math.abs(dx) >= ddy ? "x" : "y");
  const drag = { pid: d.pid, x: ax, y: ay, lastX: e.clientX, lastY: e.clientY, lastT: performance.now(), axis, dx, dy: ddy, vx: 0, vy: 0, lowY: e.clientY };
  if (source === "parked"){
    barDrag = drag;
    npBarClone.style.transition = "none";
    npBarClone.classList.add("is-pdrag");
  } else {
    playerSwipe = drag;
    playerEl.classList.add("is-pdrag");
    if (playerSlot){ clearTimeout(playerXBackTimer); playerSlot.classList.add("is-xdrag"); }
  }
  paintBarDrag(el, dx, ddy);
}

npBarClone.addEventListener("pointermove", e => {
  if (barMorph && e.pointerId === barMorph.pid){
    e.preventDefault();
    barMorphTrackX(barMorph, e.clientX);
    if (e.clientY >= barMorph.startY){ reverseBarMorph(e, "parked"); return; }
    barMorphMove(barMorph, e.clientY, e.clientX);
    return;
  }
  const d = barDrag;
  if (!d || e.pointerId !== d.pid) return;
  const dx = e.clientX - d.x, dy = e.clientY - d.y;
  if (!d.axis){
    if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
    d.axis = Math.abs(dy) >= Math.abs(dx) ? "y" : "x";
    npBarClone.style.transition = "none";
    npBarClone.classList.add("is-pdrag");
    try { npBarClone.setPointerCapture(e.pointerId); } catch (err) {}
  }
  e.preventDefault();
  const nowT = performance.now();
  const dt = Math.max(16, nowT - d.lastT);
  d.vx = (e.clientX - d.lastX) / dt;
  d.vy = (e.clientY - d.lastY) / dt;
  d.lastX = e.clientX;
  d.lastY = e.clientY;
  d.lastT = nowT;
  d.lowY = d.lowY == null ? Math.max(d.y, e.clientY) : Math.max(d.lowY, e.clientY);
  const rise = d.lowY - e.clientY;
  /* same finger, new intent: turning upward hands the drag over to the player
     morph from wherever the bar currently is — reversible from any direction */
  if (rise >= 9 && (-d.vy > Math.abs(d.vx) * 1.1 || (rise >= 24 && -d.vy > Math.abs(d.vx) * .9)) && canMorph()){
    const origin = dragOriginFor(npBarClone, npBarClone.querySelector(".player-art"));
    origin.anchorX = d.x; origin.anchorY = d.y; origin.dx = d.dx || 0; origin.dy = d.dy || 0; origin.rest = barBox();
    barDrag = null;
    npBarClone.classList.remove("is-pdrag");
    npBarClone.style.transition = "";
    npBarClone.style.translate = "";
    npBarClone.style.transform = "";
    npBarClone.style.borderRadius = "";
    resetPlayerContent(npBarClone);
    barMorph = barMorphStart(d.pid, e.clientY, origin, e.clientX);
    if (barMorph){ barMorphMove(barMorph, e.clientY, e.clientX); return; }
    barDrag = d;
    npBarClone.style.transition = "none";
    npBarClone.classList.add("is-pdrag");
  }
  const w = window.innerWidth || 390;
  d.dx = Math.max(-w, Math.min(w, dx));
  d.dy = Math.min(130, Math.max(0, dy));
  d.axis = Math.abs(dx) >= d.dy ? "x" : "y";
  paintBarDrag(npBarClone, d.dx, d.dy);
});
function releaseVelocities(d){
  const idle = Math.max(0, performance.now() - (d.lastT || 0));
  const k = idle > 70 ? Math.max(0, 1 - (idle - 70) / 150) : 1;
  return { vx: (d.vx || 0) * k, vy: (d.vy || 0) * k };
}
function endBarDrag(e){
  if (barMorph && e.pointerId === barMorph.pid){
    barDragAt = Date.now();
    barMorphEnd(barMorph);
    return;
  }
  const d = barDrag;
  if (!d || e.pointerId !== d.pid) return;
  barDrag = null;
  npBarClone.classList.remove("is-pdrag");
  if (!d.axis){ barCloneSnapBack(); return; }
  barDragAt = Date.now();
  const v = releaseVelocities(d);
  if (d.axis === "y"){
    if (d.dy >= 36 || (d.dy >= 14 && v.vy > .5)){
      navigator.vibrate?.(8);
      dismissBarClone("down", d.dx, d.dy, 0);
    } else if (d.dy <= -12){
      navigator.vibrate?.(6);
      barCloneSnapBack();
      expandFromBar();
    } else {
      barCloneSnapBack();
    }
  } else {
    const dir = d.dx < 0 ? "left" : "right";
    if (Math.abs(d.dx) >= 44 || (Math.abs(d.dx) >= 16 && Math.abs(v.vx) > .38)){
      navigator.vibrate?.(8);
      dismissBarClone(dir, d.dx, d.dy, v.vx);
    } else {
      barCloneSnapBack();
    }
  }
}
npBarClone.addEventListener("pointerup", endBarDrag);
npBarClone.addEventListener("pointercancel", endBarDrag);
np.addEventListener("keydown", e => {
  if (e.key === "Escape"){
    if (np.classList.contains("is-bar")) expandFromBar(); else closeNpToMini();
    return;
  }
  if (e.key !== "Tab" || np.classList.contains("is-bar")) return;
  const items = [...np.querySelectorAll('button:not([disabled]), input:not([disabled]), [href], [tabindex]:not([tabindex="-1"])')]
    .filter(el => el.getClientRects().length && !el.closest("[hidden]"));
  if (!items.length) return;
  const first = items[0], last = items[items.length - 1];
  if (e.shiftKey && (document.activeElement === first || document.activeElement === npInner)){ e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && document.activeElement === last){ e.preventDefault(); first.focus(); }
});
np.addEventListener("cancel", e => { e.preventDefault(); closeNpToMini(); });

toc.addEventListener("close", () => {
  tocPickerSlug = null;
  toc.classList.remove("is-picker");
  releaseScrollLock();
});
toc.addEventListener("click", e => { if (e.target === toc) animateClose(toc); });
toc.addEventListener("cancel", e => { e.preventDefault(); animateClose(toc); });
document.getElementById("tocClose").addEventListener("click", () => animateClose(toc));

/* mini player as a direct-manipulation object: pull up to open; swipe down,
   left or right to dismiss it off-screen */
let playerSwipeAt = 0;
let playerSwipe = null;
const playerSlot = playerEl.parentElement;
let playerXBackTimer = 0;
function playerSlideBackX(){
  if (!playerSlot) return;
  clearTimeout(playerXBackTimer);
  playerXBackTimer = setTimeout(() => playerSlot.classList.remove("is-xdrag"), 360);
}
playerEl.addEventListener("pointerdown", e => {
  if (e.target.closest(".player-btn")) return;
  if (e.pointerType === "mouse" && e.button !== 0) return;
  // no capture yet: a plain tap must still reach the track button as a click
  playerSwipe = { pid: e.pointerId, x: e.clientX, y: e.clientY, lastX: e.clientX, lastY: e.clientY, lastT: performance.now(), axis: null, dx: 0, dy: 0, vx: 0, vy: 0 };
});
playerEl.addEventListener("pointermove", e => {
  if (barMorph && e.pointerId === barMorph.pid){
    e.preventDefault();
    barMorphTrackX(barMorph, e.clientX);
    if (e.clientY >= barMorph.startY){ reverseBarMorph(e, "page"); return; }
    barMorphMove(barMorph, e.clientY, e.clientX);
    return;
  }
  const d = playerSwipe;
  if (!d || e.pointerId !== d.pid) return;
  const dx = e.clientX - d.x;
  const dy = e.clientY - d.y;
  if (!d.axis){
    if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
    d.axis = Math.abs(dy) >= Math.abs(dx) ? "y" : "x";
    playerEl.classList.add("is-pdrag");
    if (d.axis === "x" && playerSlot){ clearTimeout(playerXBackTimer); playerSlot.classList.add("is-xdrag"); }
    try { playerEl.setPointerCapture(e.pointerId); } catch {}
  }
  e.preventDefault();
  const nowT = performance.now();
  const dt = Math.max(16, nowT - d.lastT);
  d.vx = (e.clientX - d.lastX) / dt;
  d.vy = (e.clientY - d.lastY) / dt;
  d.lastX = e.clientX;
  d.lastY = e.clientY;
  d.lastT = nowT;
  d.lowY = d.lowY == null ? Math.max(d.y, e.clientY) : Math.max(d.lowY, e.clientY);
  const rise = d.lowY - e.clientY;
  /* same finger, new intent: turning upward hands the drag over to the player
     morph from wherever the bar currently is — reversible from any direction */
  if (rise >= 9 && (-d.vy > Math.abs(d.vx) * 1.1 || (rise >= 24 && -d.vy > Math.abs(d.vx) * .9)) && canMorph()){
    const origin = dragOriginFor(playerEl, pArt);
    origin.anchorX = d.x; origin.anchorY = d.y; origin.dx = d.dx || 0; origin.dy = d.dy || 0; origin.rest = barBox();
    playerSwipe = null;
    playerEl.classList.remove("is-pdrag");
    playerEl.style.translate = "";
    playerEl.style.transform = "";
    playerEl.style.borderRadius = "";
    resetPlayerContent(playerEl);
    if (playerSlot) playerSlot.classList.remove("is-xdrag");
    barMorph = barMorphStart(d.pid, e.clientY, origin, e.clientX);
    if (barMorph){ barMorphMove(barMorph, e.clientY, e.clientX); return; }
    playerEl.classList.add("is-pdrag");
    playerSwipe = d;
  }
  const w = window.innerWidth || 390;
  d.dx = Math.max(-w, Math.min(w, dx));
  d.dy = Math.min(130, Math.max(0, dy));
  d.axis = Math.abs(dx) >= d.dy ? "x" : "y";
  paintBarDrag(playerEl, d.dx, d.dy);
});
function endPlayerSwipe(e){
  if (barMorph && e.pointerId === barMorph.pid){
    playerSwipeAt = Date.now();
    barMorphEnd(barMorph);
    return;
  }
  const d = playerSwipe;
  if (!d || e.pointerId !== d.pid) return;
  playerSwipe = null;
  playerEl.classList.remove("is-pdrag");
  if (!d.axis){
    playerEl.style.translate = "";
    playerEl.style.transform = "";
    playerEl.style.borderRadius = "";
    resetPlayerContent(playerEl);
    return;
  }
  playerSwipeAt = Date.now();
  const v = releaseVelocities(d);
  if (d.axis === "y"){
    if (d.dy >= 36 || (d.dy >= 14 && v.vy > .5)){
      navigator.vibrate?.(8);
      dismissMiniPlayer("down", d.dx, d.dy, 0);
    } else {
      // springs back through the base translate transition
      playerEl.style.translate = "";
      playerEl.style.transform = "";
      playerEl.style.borderRadius = "";
      resetPlayerContent(playerEl);
      if (d.dy <= -14){
        navigator.vibrate?.(6);
        openNpFromMini();
      }
    }
  } else {
    const dir = d.dx < 0 ? "left" : "right";
    if (Math.abs(d.dx) >= 44 || (Math.abs(d.dx) >= 16 && Math.abs(v.vx) > .38)){
      navigator.vibrate?.(8);
      dismissMiniPlayer(dir, d.dx, d.dy, v.vx);
    } else {
      playerEl.style.transform = "";
      playerEl.style.borderRadius = "";
      resetPlayerContent(playerEl);
      playerSlideBackX();
    }
  }
}
/* swipe the bar down, left or right to dismiss it; the card follows the finger
   and leaves the screen in that direction, then playback state is cleared */
function dismissMiniPlayer(mode = "down", startDx = 0, startDy = 0, velocityX = 0){
  const wasHidden = playerEl.hidden;
  setPlaying(false);
  try { appStorage.removeItem(PLAYER_KEY); } catch {}
  player = null;
  paintedSlug = "";
  npShownCh = 0;
  let finished = false;
  const finish = () => {
    if (finished) return;
    finished = true;
    playerEl.hidden = true;
    playerEl.classList.remove("is-dismissing", "is-pdrag");
    playerEl.style.translate = "";
    playerEl.style.transform = "";
    playerEl.style.borderRadius = "";
    resetPlayerContent(playerEl);
    clearTimeout(playerXBackTimer);
    if (playerSlot) playerSlot.classList.remove("is-xdrag");
    root.classList.remove("has-player");
    announce("Player closed");
  };
  if (reduceMotion || wasHidden || typeof playerEl.animate !== "function"){ finish(); return; }
  const w = window.innerWidth || 390;
  const horizontal = mode === "left" || mode === "right";
  if (horizontal && playerSlot) playerSlot.classList.add("is-xdrag");
  const sign = mode === "left" ? -1 : 1;
  const ddx = startDx, ddy = Math.max(0, startDy);
  const tx = Math.min(1, Math.abs(ddx) / 150), ty = Math.min(1, ddy / 110);
  const s0 = `scale(${Math.max(.62, 1 - .24 * tx - .16 * ty).toFixed(3)}, ${Math.max(.60, 1 - .16 * tx - .24 * ty).toFixed(3)})`;
  const r0 = Math.min(34, 20 + 14 * tx + 10 * ty);
  const toX = horizontal ? sign * (w * .7 + Math.abs(ddx)) : ddx;
  const toY = horizontal ? ddy : 96;
  const dur = horizontal ? Math.max(170, Math.min(280, 260 - Math.abs(velocityX) * 60)) : 230;
  playerEl.classList.add("is-dismissing");
  playerEl.style.translate = "";
  playerEl.style.transform = "";
  playerEl.style.borderRadius = "";
  const anim = playerEl.animate([
    { transform: `translate3d(${ddx.toFixed(1)}px, ${ddy.toFixed(1)}px, 0) ${s0}`, borderRadius: r0.toFixed(1) + "px", opacity: 1 },
    { transform: `translate3d(${toX.toFixed(1)}px, ${toY}px, 0) scale(.72, .68)`, borderRadius: "32px", opacity: 0 }
  ], { duration: dur, easing: horizontal ? "cubic-bezier(.22,.72,.28,1)" : "cubic-bezier(.4,0,.7,1)", fill: "forwards" });
  anim.onfinish = () => { try { anim.cancel(); } catch {} finish(); };
  setTimeout(finish, dur + 150);
}
playerEl.addEventListener("pointerup", endPlayerSwipe);
playerEl.addEventListener("pointercancel", endPlayerSwipe);

document.getElementById("playerOpen").addEventListener("click", () => {
  if (Date.now() - playerSwipeAt < 400) return;
  openNpFromMini();
});
document.getElementById("npClose").addEventListener("click", () => closeNpToMini());

/* pull the player down anywhere it isn't a control — header strip, title,
   artwork — and it minimizes with a spring, the way music apps behave */
let npDrag = null;
const npInner = np.querySelector(".np-inner");
npInner.addEventListener("pointerdown", e => {
  if (nativeFlight){
    if (e.pointerType !== "mouse") return;
    nativeStop(true);
  }
  // the pages area is a pager/scroller now — pull-to-minimize starts from
  // the header strip and the title block only
  if (e.target.closest("button, input, label, .np-passage")) return;
  if (e.pointerType === "mouse" && e.button !== 0) return;
  /* one sheet, one finger: a second pointer down takes over the drag would make
     the surface jump to the new hand, so it is ignored until the first is up */
  if (npDrag) return;
  // capture only once a drag actually locks, so plain taps still deliver
  // their click to the artwork/controls underneath
  /* A touch that never travels is not a grab, so it leaves the flight it landed
     on alone: stopping the spring on touch-down and handing it back on release
     turned a run of taps into a run of holds, and the surface spent the whole
     spam test standing still. The lock below still picks the sheet up exactly
     where the finger finds it. */
  const d = { pid: e.pointerId, x: e.clientX, y: e.clientY, lastY: e.clientY, lastT: performance.now(), dy: 0, v: null, p: 0, active: false };
  /* iOS refreshes the page on a downward pull and decides at touch-down, so
     the touch stream has to be claimed before the drag even locks */
  d.block = ev => { if (ev.cancelable) ev.preventDefault(); };
  /* the pager owns horizontal pointer gestures inside np-pages: claiming the
     touch stream there swallowed those swipes on touchscreens */
  if (!e.target.closest(".np-pages")) document.addEventListener("touchmove", d.block, { passive: false });
  /* the drag has to end wherever the finger comes up: without capture a release
     outside the sheet never reaches it, and the stale drag then swallows every
     later touch on the surface */
  d.end = ev => { if (ev.pointerId === d.pid) endNpDrag(ev); };
  window.addEventListener("pointerup", d.end);
  window.addEventListener("pointercancel", d.end);
  npDrag = d;
});
/* one painter for one frame of the trip. The finger, the release spring and a tap
   all go through it, so a sheet caught mid-flight keeps the geometry it actually
   has instead of snapping back to wherever the last transition left it. */
/* Diagnostic switches: ?fx=clip,depth,fly,fade turns one paint layer off at a
   time so a visual defect can be attributed to it instead of guessed at. */
const FX = new Set((new URLSearchParams(location.search).get("fx") || "").split(",").filter(Boolean));

function dragPaint(g, p){
  plateP = Math.max(-.012, Math.min(1.06, p));
  const { r, b } = g;
  const f = shapeFrame(g, plateP);
  const cardLeft = r.left + f.x;
  const cardTop = r.top + f.y;
  /* the pull contracts and travels the sheet as one body toward the dock; the
     plate carries and cuts its own poster, heading, transport and pills */
  applyPlate(r, {
    left: cardLeft,
    top: cardTop,
    width: f.width,
    height: f.height,
  }, f.radius, 1);
  /* One alpha for the whole block while the card contracts: the content
     condenses as one piece before the bar copy arrives, so no full-size chrome
     shows through the glass bar and nothing reads as a per-row reload.
     Centring the block keeps the clipping even on both sides.
     A trip without the flying cover (the Text page, or a scrolled-away poster)
     keeps its content until late: fading it on the cover timeline left a huge
     empty dark card, which read as a black screen when swiping repeatedly. */
  let contentA = f.content;
  if (!g.fly){
    const keepT = Math.max(0, Math.min(1, (plateP - .55) / .40));
    contentA = 1 - keepT * keepT * (3 - 2 * keepT);
  }
  const innerA = contentA.toFixed(3);
  if (innerA !== innerLast){
    innerLast = innerA;
    npInner.style.opacity = innerA;
  }
  const innerShift = Math.abs(f.shift) < .01 ? "" : `translateX(${q1(f.shift)}px)`;
  if (npInner.style.transform !== innerShift) npInner.style.transform = innerShift;
  /* The dim goes straight onto the scrim rather than through a custom property on
     the dialog: a variable write invalidates the style of every descendant, so the
     plate, the block, the copy and the flyer were all being recalculated each
     frame of the trip for a value only the scrim reads. */
  const dim = Math.max(0, 1 - f.p).toFixed(3);
  if (dim !== dimLast){
    dimLast = dim;
    npScrim.style.opacity = dim;
  }
  /* The bar copy fades in only as the card becomes the bar, while riding the
     card's remaining offset so the hand-off lands on identical pixels */
  const ca = Math.max(0, Math.min(1, (f.p - .98) / .02)).toFixed(2);
  if (ca !== cloneLast){
    cloneLast = ca;
    npBarClone.style.transition = "none";
    npBarClone.style.opacity = ca;
  }
  const ox = q1(cardLeft - b.left), oy = q1(cardTop - b.top);
  if (ca !== "0.00" && (ox !== cloneOx || oy !== cloneOy)){
    cloneOx = ox;
    cloneOy = oy;
    npBarClone.style.transition = "none";
    npBarClone.style.translate = ox + "px " + oy + "px";
  }
  /* the surface carries the bar's own gradient, rim and shadow for the whole
     trip: the page's bar is stood down in morphBegin and only returns in
     endMorph, so the frame that paints the copy never also paints the bar
     underneath it mid-entrance */
  if (g.fly && !FX.has("fly")){
    /* the flyer and the bar's copy are the same book in the same slot, so they
       swap at one progress and never share a frame */
    const onBar = plateP >= 1;
    if (npFly.hidden !== onBar) npFly.hidden = onBar;
    /* the class is the poster's only guard against a second book on screen, and
       every path that starts a trip takes it off first: it has to be re-asserted
       from the state, not only when the state happens to change, or a trip turned
       around in flight leaves the poster painted under the cover that is still
       flying to the thumb */
    np.classList.toggle("is-artflying", !onBar);
    /* the flyer box is composed in the same frame as the surface: centred
       while it collapses, then tucked into the thumb slot near the end */
    const fb = f.flyBox;
    placeFlyer({ left: cardLeft, top: cardTop }, fb, fb.radius);
  } else if (!npFly.hidden || np.classList.contains("is-artflying")){
    /* a trip that does not fly the cover has no cover to show: a page turned in
       the middle of a flight would otherwise leave the last one painted on top of
       a sheet that no longer has a slot for it */
    npFly.hidden = true;
    np.classList.remove("is-artflying");
  }
}

/* the release is a spring, not a duration: a flicked sheet has to leave at the
   speed it was let go at, which is the whole difference between a native sheet
   and a CSS transition that starts from standing still every time */
function springSheet(g, to, dur, bounce, v, end){
  if (compositorCapable()){ compositorSpring(g, to, dur, bounce, v, end); return; }
  cancelSpring();
  if (reduceMotion){ plateP = to; end(); return; }
  np.classList.add("is-springing");
  const w = 2 * Math.PI / (dur * (MOTION_SLOW || 1));
  const k = w * w;
  const c = 2 * (1 - bounce) * w;
  let x = plateP, vel = v, last = performance.now();
  const sp = { raf: 0, stop: false, g, to, end, dur, bounce, v: vel, x };
  plateSpring = sp;
  const tick = now => {
    if (sp.stop) return;
    let dt = Math.min(.064, (now - last) / 1000);
    last = now;
    let landed = false;
    while (dt > 0 && !landed){
      const h = Math.min(1 / 240, dt);
      dt -= h;
      vel += (-k * (x - to) - c * vel) * h;
      x += vel * h;
      if (to === 0 && x <= 0) landed = true;
    }
    if (to === 0 && landed) x = 0;
    const done = to === 1
      ? Math.abs(x - to) < .0007 && Math.abs(vel) < .015
      : landed || (Math.abs(x - to) < .0015 && Math.abs(vel) < .02);
    if (done) x = to;
    sp.v = vel;
    sp.x = x;
    dragPaint(g, x);
    if (done){
      plateSpring = null;
      np.classList.remove("is-springing");
      end();
      return;
    }
    sp.raf = requestAnimationFrame(tick);
  };
  sp.raf = requestAnimationFrame(tick);
}
npInner.addEventListener("pointermove", e => {
  const d = npDrag;
  if (!d || e.pointerId !== d.pid) return;
  const travel = e.clientY - d.y;
  if (!d.active){
    if (Math.abs(travel) < 6 || Math.abs(travel) <= Math.abs(e.clientX - d.x)) return;
    /* upward drags only grab a sheet that is already moving (a closing spring);
       at rest there is nowhere above the full player to pull it */
    if (travel < 0 && plateP < .01 && !plateSpring) return;
    d.active = true;
    cancelSpring();
    np.classList.remove("is-npdrag");
    np.style.removeProperty("--npdrag");
    np.style.removeProperty("--npprog");
    try { npInner.setPointerCapture(e.pointerId); } catch {}
    /* the same geometry a tap would use, so a sheet grabbed in the middle of a
       trip keeps the cover on the curve it is already on and a sheet at rest
       starts from the slot: both are the one path, measured the one way */
    d.geo = morphGeo();
    morphBegin(d.geo);
    np.classList.add("is-npdrag");
    /* how far the surface has already gone, read off its live box: a grab in the
       middle of a morph or a spring picks the sheet up where the finger finds it */
    d.dist = Math.max(240, d.geo.b.top - d.geo.r.top);
    /* the grab picks the sheet up where the finger finds it, which is the progress
       of the last painted frame. The plate is a full-bleed layer that only changes
       shape, so its box never moves: a box reading reset every mid-flight grab to
       the top of the screen, and a touch during the spring tail snapped the whole
       surface back up under the finger */
    d.base = Math.max(0, Math.min(1, plateP)) * d.dist;
    morphG = null;
  }
  e.preventDefault();
  const now = performance.now();
  /* one event is a sample, not a speed: a single stuttered frame used to be handed
     straight to the release, so a slow pull could throw the sheet like a flick */
  const inst = (e.clientY - d.lastY) / Math.max(16, now - d.lastT);
  d.v = d.v == null ? inst : d.v * .6 + inst * .4;
  d.lastY = e.clientY;
  d.lastT = now;
  /* friction, not a wall: past the travel the sheet keeps moving but slows, so a
     long pull reads as the surface resisting rather than as a clamp */
  const total = travel + d.base;
  d.dy = total < d.dist ? total : d.dist + (total - d.dist) * .25;
  d.p = Math.max(0, Math.min(1, d.dy / d.dist));
  /* one write per frame: pointermove arrives faster than the display does, and
     every extra write re-runs layout for the whole sheet */
  if (!d.queued){
    d.queued = true;
    requestAnimationFrame(() => {
      d.queued = false;
      if (npDrag === d && d.active) dragPaint(d.geo, d.p);
    });
  }
});
function endNpDrag(e){
  const d = npDrag;
  if (!d || e.pointerId !== d.pid) return;
  npDrag = null;
  if (pagerDrag && pagerDrag.id === e.pointerId && !pagerDrag.locked) pagerDrag = null;
  document.removeEventListener("touchmove", d.block);
  window.removeEventListener("pointerup", d.end);
  window.removeEventListener("pointercancel", d.end);
  /* a touch that never travelled is not a grab: the flight it landed on was never
     stopped, so there is nothing to hand back */
  if (!d.active) return;
  pagerSwallowedAt = Date.now();
  /* the release springs from the finger, not from the last painted frame: a
     flick that ended inside one frame would otherwise spring from the pre-drag
     progress, snap back and replay the whole trip. Paint first, then read. */
  if (d.p != null) dragPaint(d.geo, d.p);
  const p = plateP;
  /* a finger that rests on the sheet before letting go has no speed to hand over:
     the last sample was taken a while ago, and throwing it forward is what made a
     parked release lurch */
  const idle = performance.now() - d.lastT;
  const vraw = d.v == null ? 0 : (idle > 180 ? d.v * Math.max(0, 1 - (idle - 180) / 300) : d.v);
  // a flick dismisses as surely as a distance does
  const dismiss = p > .14 || (p > .05 && vraw > .35);
  np.classList.remove("is-npdrag");
  /* a hard flick tops out near two thousand px/s; past that a bigger number only
     inflates the overshoot, it cannot read as faster */
  const v = Math.max(-3.2, Math.min(3.2, (vraw * 1000) / d.dist));
  if (dismiss){
    navigator.vibrate?.(10);
    // the touch that ended the drag must not also click through to the page
    const swallow = ev => { ev.preventDefault(); ev.stopPropagation(); };
    document.addEventListener("click", swallow, true);
    setTimeout(() => document.removeEventListener("click", swallow, true), 400);
    morphG = d.geo;
    morphSpring(d.geo, 1, v);
  } else {
    morphG = d.geo;
    morphSpring(d.geo, 0, v);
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
function paintPagerAt(p){
  pagePoster.style.transform = `translateX(${(-p * 100).toFixed(3)}%)`;
  pageText.style.transform = `translateX(${((1 - p) * 100).toFixed(3)}%)`;
}
function pagerProgress(){
  const w = npPages.clientWidth || 1;
  let tx = 0;
  try { tx = new DOMMatrixReadOnly(getComputedStyle(pagePoster).transform).m41 || 0; }
  catch { tx = pagePoster.getBoundingClientRect().left - npPages.getBoundingClientRect().left; }
  return Math.max(0, Math.min(1, -tx / w));
}
function setNpPage(name){
  if (nativeFlight){ nativeStop(false); endMorph(true); }
  pageIdx = name === "text" ? 1 : 0;
  npPages.classList.remove("is-dragging");
  paintPages();
  if (pageIdx === 1) paintPlayer();
  nativeQueue();
}
npDots.addEventListener("click", e => {
  const dot = e.target.closest(".np-dot");
  if (!dot) return;
  setNpPage(+dot.dataset.page === 1 ? "text" : "poster");
});
npArt.addEventListener("click", () => {
  if (Date.now() - pagerSwallowedAt < 350) return;
  /* a tap that lands on the cover while the surface is travelling is a tap on a
     moving card, not a request for the text page: the page would slide away under
     a card that is still on its way somewhere else */
  if (plateSpring || np.classList.contains("is-npdrag")) return;
  setNpPage("text");
});
paintPages();

npPages.addEventListener("pointerdown", e => {
  if (pagerDrag){
    /* a press that never committed (a vertical drag took the pointer) must not
       block every later swipe */
    if (pagerDrag.locked === null) pagerDrag = null;
    else return;
  }
  if (e.pointerType === "mouse" && e.button !== 0) return;
  if (e.target.closest("button, input")) return;
  // capture deferred to the horizontal lock so a tap can still become a click
  pagerDrag = { id: e.pointerId, x: e.clientX, y: e.clientY, start: 0, p: 0, locked: null, vx: 0, lastX: e.clientX, lastT: performance.now() };
});
npPages.addEventListener("pointermove", e => {
  const d = pagerDrag;
  if (!d || e.pointerId !== d.id) return;
  const dx = e.clientX - d.x;
  const dy = e.clientY - d.y;
  if (d.locked === null){
    if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
    if (Math.abs(dy) > Math.abs(dx)){ pagerDrag = null; return; }
    if (nativeFlight){ nativeStop(false); endMorph(true); }
    d.start = pagerProgress();
    d.locked = "x";
    npPages.classList.add("is-dragging");
    try { npPages.setPointerCapture(e.pointerId); } catch {}
  }
  const nowT = performance.now();
  d.vx = (e.clientX - d.lastX) / Math.max(8, nowT - d.lastT);
  d.lastX = e.clientX;
  d.lastT = nowT;
  const w = npPages.clientWidth || 1;
  let p = d.start - dx / w;
  if (p > 1) p = d.start >= 1 ? 1 + (p - 1) * .35 : 1;
  else if (p < 0) p = d.start <= 0 ? p * .35 : 0;
  d.p = p;
  paintPagerAt(p);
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
  const moved = (d.p - d.start) * w;
  const flick = d.vx || 0;
  let target = d.start >= .5 ? 1 : 0;
  if (moved > threshold || flick < -0.35) target = 1;
  else if (moved < -threshold || flick > 0.35) target = 0;
  pageIdx = target;
  paintPages();
  if (pageIdx === 1) paintPlayer();
  nativeQueue();
}
npPages.addEventListener("pointerup", endPager);
npPages.addEventListener("pointercancel", endPager);

function jumpChapter(dir){
  if (!player) return;
  const meta = metaFor(player.slug);
  const current = activeChapter(meta);
  const idx = Math.min(meta.chapters.length - 1, Math.max(0, current.ch.no - 1 + dir));
  const next = meta.chapters[idx];
  goToChapter(next.no, next.start, true);
  announce(`Chapter ${next.no} of ${meta.chapters.length}: ${next.t}`);
}
document.getElementById("npPrevCh").addEventListener("click", () => jumpChapter(-1));
document.getElementById("npNextCh").addEventListener("click", () => jumpChapter(1));
document.getElementById("npBack15").addEventListener("click", () => skip(-15));
document.getElementById("npFwd15").addEventListener("click", () => skip(15));

npRange.addEventListener("input", () => {
  scrubbing = true;
  if (!player) return;
  const active = activeChapter(metaFor(player.slug));
  seek(active.start + (+npRange.value || 0), true);
});
npRange.addEventListener("change", () => {
  scrubbing = false;
  savePlayer();
  paintPlayer();
});

npToc.addEventListener("click", () => {
  if (!player) return;
  tocPickerSlug = null;
  toc.classList.remove("is-picker");
  toc.style.setProperty("--aura", bySlug[player.slug].c);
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
  bumpValue(npTimerVal);
  announce(timerMin ? `Sleep timer ${timerMin} minutes` : "Sleep timer off");
});
npSpeed.addEventListener("click", () => {
  if (!player) return;
  const i = SPEEDS.indexOf(player.speed);
  player.speed = SPEEDS[(i + 1) % SPEEDS.length];
  audio.playbackRate=player.speed;
  savePlayer();
  paintPlayer();
  bumpValue(npSpeedVal);
  announce("Speed " + player.speed + "×");
});

function restorePlayer(){
  if (!player) return;
  playerEl.hidden = false;
  root.classList.add("has-player");
  paintPlayer();
}

/* ---------- book details sheet ---------- */
function resumeLine(slug){
  if(!chapterMedia(slug).length)return "Audio not yet available";
  const saved = readProgress()[slug];
  if (!saved || !Number.isFinite(saved.pos)) return "Starts at Chapter 1";
  const pt = progressPoint(metaFor(slug), saved);
  const elapsed = pt.pos - pt.ch.start;
  return elapsed >= 1 ? "Resume at Chapter " + pt.ch.no + ", " + fmt(elapsed) : "Starts at Chapter " + pt.ch.no;
}

function relatedBooks(b){
  return books.filter(x => x.slug !== b.slug && x.tags.includes(b.tags[0])).slice(0, 3);
}

/* ---------- shared book comments ---------- */
function agoFrom(ms){
  const s = Math.max(0, Math.round((Date.now() - ms) / 1000));
  if (s < 60) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return m + "m ago";
  const h = Math.round(m / 60);
  if (h < 24) return h + "h ago";
  const d = Math.round(h / 24);
  if (d === 1) return "Yesterday";
  if (d < 7) return d + "d ago";
  return Math.round(d / 7) + "w ago";
}
/* Counts come from actual authenticated playback starts, deduplicated per day. */
function catalogStats(b){
  const book=backendBooks.get(b.slug);
  const listens=book?.listens||0;
  return {rating:book?.rating==null?"—":Number(book.rating).toFixed(1),listensN:listens,listens:String(listens),fresh:book?.chapters?.length?0:7,newCh:book?.chapters?.length||0};
}
function renderSheet(b){
  const isSaved = savedSlugs.has(b.slug);
  inner.style.setProperty("--aura", b.c);
  const stats = catalogStats(b);
  const chapterList = chapterMedia(b.slug);
  const synopsis = backendBooks.get(b.slug)?.description || synopses[b.slug] || `A ${b.tags.join(" / ")} book by ${b.a}. A full synopsis has not been added.`;
  inner.innerHTML = `
    <div class="sheet-grab" aria-hidden="true"><span></span></div>
    <div class="sheet-tools">
      <button class="sheet-close" id="drawerClose" aria-label="Close details">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>
      </button>
      <button class="seal" id="drawerSave" aria-pressed="${isSaved}" aria-label="${isSaved ? "Remove from library" : "Save to library"}">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 3.5h11A1.5 1.5 0 0 1 19 5v16l-7-4.6L5 21V5a1.5 1.5 0 0 1 1.5-1.5Z"/></svg>
      </button>
      <button class="sheet-copy" id="drawerShare" aria-label="Share">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V3.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path d="m8 7 4-3.5L16 7" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><path d="M6.5 11H5.3A1.8 1.8 0 0 0 3.5 12.8v6.4a1.8 1.8 0 0 0 1.8 1.8h13.4a1.8 1.8 0 0 0 1.8-1.8v-6.4a1.8 1.8 0 0 0-1.8-1.8h-1.2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>
      </button>
    </div>
    <div class="sheet-hero" style="--aura:${b.c}">
      <div class="sheet-art"><img src="${coverFor(b.slug)}" alt="${escapeHTML(b.t)} cover" /></div>
      <div class="sheet-meta">
        <p class="sheet-tags">${b.tags.map(t => `<span>${escapeHTML(t)}</span>`).join("")}</p>
        <h2 id="bookDetailTitle">${escapeHTML(b.t)}</h2>
        <p class="sheet-author">${escapeHTML(b.a)}</p>
      </div>
    </div>
    <div class="sheet-stats" role="group" aria-label="Book statistics">
      <div class="sheet-stat"><b id="bookRating">${stats.rating}</b><span>Rating / 10</span></div>
      <div class="sheet-stat"><b>${stats.listens}</b><span>Listens</span></div>
      <div class="sheet-stat"><b>${chapterList.length}</b><span>Chapters</span></div>
    </div>
    <div class="sheet-actions">
      <button class="btn-demo" id="drawerPlay">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5-11-6.5Z" fill="currentColor" stroke="none"/></svg>
        Listen
      </button>
      <button class="sheet-read" id="drawerRead" type="button" aria-haspopup="dialog" aria-label="Read chapter">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 6.5C10.4 5.4 8.3 5 6 5c-.9 0-1.7.1-2.5.3v13c.8-.2 1.6-.3 2.5-.3 2.3 0 4.4.4 6 1.5 1.6-1.1 3.7-1.5 6-1.5.9 0 1.7.1 2.5.3v-13c-.8-.2-1.6-.3-2.5-.3-2.3 0-4.4.4-6 1.5Z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M12 6.5v13" fill="none" stroke="currentColor" stroke-width="1.7"/></svg>
        <span>Read</span>
      </button>
    </div>
    <p class="resume-note">${resumeLine(b.slug)}</p>
    <div class="pass-entry" id="drawerPassEntry" hidden></div>
    ${chapterList.length&&Number.isInteger(backendBooks.get(b.slug)?.bookPrice)?`<button type="button" class="wallet-bundle" id="buyNovel">Unlock entire novel · ${backendBooks.get(b.slug).bookPrice} coins</button>`:""}
    <form class="book-rating" id="bookRatingForm">
      <label for="bookRatingSelect">Your rating</label>
      <select id="bookRatingSelect" aria-label="Rating out of 10"><option value="">Choose</option>${Array.from({length:10},(_,i)=>'<option value="'+(i+1)+'">'+(i+1)+' / 10</option>').join("")}</select>
      <button type="submit">Rate</button>
    </form>
    <p class="blurb">${escapeHTML(synopsis)}</p>
    <section class="book-comments" aria-label="Comments">
      <h3 class="sub-head">Comments <span class="bc-count" id="bookCommentCount"></span></h3>
      <div class="bc-list" id="bookCommentList"></div>
      <form class="bc-compose" id="bookCommentForm">
        <input class="bc-input" id="bookCommentInput" type="text" maxlength="240" placeholder="Add a comment…" aria-label="Add a comment" enterkeyhint="send" autocomplete="off" />
        <button class="bc-send" id="bookCommentSend" type="submit" aria-label="Post comment">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h13M12.5 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>
        </button>
      </form>
    </section>
    ${relatedBooks(b).length ? `<h3 class="sub-head">More in ${escapeHTML(b.tags[0])}</h3>
    <div class="mini-rail sheet-rail" id="relatedRail"></div>` : ""}`;

  inner.querySelector("#drawerClose").addEventListener("click", () => requestCloseDrawer());
  inner.querySelector("#drawerRead").addEventListener("click", () => openReader(b.slug, currentChapterNo));
  const bundle=inner.querySelector("#buyNovel");
  const drawerPassEntry=inner.querySelector("#drawerPassEntry");
  const hasPaidContent=chapterList.some(c=>c.price>0)||(Number.isInteger(backendBooks.get(b.slug)?.bookPrice)&&backendBooks.get(b.slug).bookPrice>0);
  if(bundle){
    bundle.addEventListener("click",async()=>{bundle.disabled=true;try{if(await unlockContent(b.slug,0)){bundle.textContent="Novel unlocked";paintDrawerPass(b,chapterList,null);}}finally{bundle.disabled=false;}});
  }
  if(hasPaidContent||subscriptionData?.subscription?.active){
    paintDrawerPass(b,chapterList,null);
  }
  if(chapterList.length){
    void backend.request("/api/books/"+b.slug+"/access").then(a=>{
      if(bundle&&a.bookOwned){bundle.textContent="Novel unlocked";bundle.disabled=true;}
      if(drawerPassEntry?.isConnected&&(hasPaidContent||a.passActive)){
        paintDrawerPass(b,chapterList,a);
      }
    }).catch(()=>{});
  }
  const listenButton=inner.querySelector("#drawerPlay");
  listenButton.addEventListener("click",()=>{if(chapterMedia(b.slug).length)openChapterPicker(b);else showToast("Audio is not available for this title yet.");});
  if(!chapterMedia(b.slug).length){listenButton.setAttribute("aria-disabled","true");listenButton.textContent="Audio unavailable";}
  inner.querySelector("#drawerSave").addEventListener("click", () => {
    const nowSaved = toggleSaved(b.slug);
    const seal = inner.querySelector("#drawerSave");
    if (nowSaved && !reduceMotion){
      seal.classList.remove("is-stamping");
      void seal.offsetWidth;
      seal.classList.add("is-stamping");
    }
  });
  const ratingForm=inner.querySelector("#bookRatingForm"),ratingSelect=inner.querySelector("#bookRatingSelect");
  const ratingValue=inner.querySelector("#bookRating");
  const paintRating=result=>{
    if(!ratingForm.isConnected)return;
    ratingValue.textContent=result.average==null?"—":Number(result.average).toFixed(1);
    if(result.mine!=null)ratingSelect.value=String(result.mine);
    const book=backendBooks.get(b.slug);if(book){book.rating=result.average;book.ratingCount=result.count;}
  };
  // GET rating includes the signed-in user's choice. Fetch with POST session
  // state protection in the new worker; old workers are not used for mutations.
  void backend.request("/api/books/"+b.slug+"/rating",{method:"POST",data:{}}).then(paintRating).catch(()=>{});
  ratingForm.addEventListener("submit",async e=>{
    e.preventDefault();
    if(!backend.user){showToast("Sign in to rate a book.");return;}
    const rating=Number(ratingSelect.value);
    if(!rating){showToast("Select a rating from 1 to 10.");return;}
    const button=ratingForm.querySelector("button");button.disabled=true;
    try{paintRating(await backend.request("/api/books/"+b.slug+"/rating",{method:"PUT",data:{rating}}));showToast("Rating saved");}
    catch(error){showToast(error.message);}finally{button.disabled=false;}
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
      startPlayback(b.slug, currentChapterNo);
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

  const commentList = inner.querySelector("#bookCommentList");
  const commentCount = inner.querySelector("#bookCommentCount");
  const commentForm = inner.querySelector("#bookCommentForm");
  const commentInput = inner.querySelector("#bookCommentInput");
  if (commentList && commentForm && commentInput){
    const paintComments = (list) => {
      if(!commentList.isConnected)return;
      commentCount.textContent = String(list.length);
      commentList.innerHTML = "";
      list.forEach(c => {
        const row = document.createElement("div");
        row.className = "bc-item";
        const ava = document.createElement("span");
        ava.className = "bc-ava";
        ava.setAttribute("aria-hidden", "true");
        ava.textContent = Array.from(c.n || "?")[0].toUpperCase();
        const body = document.createElement("div");
        body.className = "bc-body";
        const head = document.createElement("p");
        head.className = "bc-head";
        const who = document.createElement("strong");
        who.textContent = c.n || "Reader";
        const when = document.createElement("small");
        when.textContent = agoFrom(c.at);
        head.append(who, when);
        const text = document.createElement("p");
        text.className = "bc-text";
        text.textContent = c.t;
        body.append(head, text);
        row.append(ava, body);
        commentList.appendChild(row);
      });
    };
    commentList.textContent="Loading comments…";
    void backend.request("/api/books/"+b.slug+"/comments").then(result=>paintComments(result.comments)).catch(()=>{commentList.textContent="Comments unavailable.";});
    commentForm.addEventListener("submit", async e => {
      e.preventDefault();
      const text=commentInput.value.trim();
      if(!text)return;
      if(!backend.user){showToast("Sign in to post a comment.");return;}
      const send=commentForm.querySelector("button");send.disabled=true;
      try{
        const result=await backend.request("/api/books/"+b.slug+"/comments",{method:"POST",data:{text}});
        commentInput.value="";paintComments(result.comments);announce("Comment posted");
      }catch(error){showToast(error.message);}finally{send.disabled=false;}
    });
  }
}

function buildTocRows(slug, pickMode){
  const meta = metaFor(slug);
  npList.innerHTML = meta.chapters.map(c => `
    <button class="np-ch" data-ch="${c.no}" role="listitem" style="--i:${Math.min(c.no, 8)}">
      <span class="np-ch-fill" aria-hidden="true"></span>
      <span class="np-ch-no">${c.no}</span>
      <span class="np-ch-name">${escapeHTML(c.t)}</span>
      <span class="np-ch-dur">${fmt(c.dur)}${c.price>0?` · ${c.price} coins`:" · Free"}</span>
    </button>`).join("");
  npList.querySelectorAll(".np-ch").forEach(row => row.addEventListener("click", () => {
    const no = +row.dataset.ch;
    if (pickMode){
      tocPickerSlug = null;
      startPlayback(slug, no, false);
      animateClose(toc);
      if (drawer.open) animateClose(drawer);
      openNpFromMini();
    } else {
      goToChapter(no, meta.chapters[no - 1].start, true);
      animateClose(toc);
    }
  }));
  paintTocAccess(slug);
}
function openChapterPicker(b){
  if (!b) return;
  tocPickerSlug = b.slug;
  listBuiltFor = "";
  toc.classList.add("is-picker");
  toc.style.setProperty("--aura", b.c);
  const meta = metaFor(b.slug);
  tocMeta.textContent = `${b.t}, ${meta.chapters.length} chapters`;
  buildTocRows(b.slug, true);
  openSheet(toc);
}

function openDrawer(b){
  if (!b) return;
  if (currentBook.slug !== b.slug){ currentBook = b; currentChapterNo = 1; }
  drawer.dataset.slug = b.slug;
  const wasOpen = drawer.open;
  renderSheet(b);
  openSheet(drawer);
  rememberOpened(b.slug);
  renderHomeRows();
  /* land inside the sheet rather than on its close glyph: focusing a button makes
     the accent ring paint on the first thing the user sees, and Tab from here
     reaches that same control in order */
  if (inner.tabIndex < 0) inner.tabIndex = -1;
  inner.focus({ preventScroll: true });
  drawerScrim.classList.add("is-on");
  drawerMeasure();
  if (!wasOpen){
    drawerCancelClose();
    drawerNoTransition();
    drawerP = 0;
    drawerPaint(0);
    drawerSpringIn();
  } else if (drawer.classList.contains("is-closing") || drawerCurrentY() > 0){
    /* caught while closing: glide back up from wherever the sheet is */
    const y = drawerCurrentY();
    drawerCancelClose();
    drawerMeasure();
    drawerNoTransition();
    drawerP = Math.max(0, 1 - y / drawerTravel);
    drawerPaint(drawerP);
    drawerSpringIn();
  } else {
    drawerNoTransition();
    drawerPaint(1);
  }
}

function closeDrawerNow(){
  drawerCancelClose();
  closeSheet(drawer);
  drawerReset();
}
function requestCloseDrawer(){
  if (!drawer.open) return;
  if (drawer.classList.contains("is-closing")) return;
  drawerMeasure();
  drawerCancelClose();
  drawer.classList.add("is-closing");
  drawer.classList.remove("is-dragging");
  if (reduceMotion){ closeDrawerNow(); return; }
  /* start from wherever the sheet is on screen */
  const y = drawerCurrentY();
  drawerNoTransition();
  drawerP = Math.max(0, 1 - Math.min(1, y / drawerTravel));
  drawerPaint(drawerP);
  void drawer.offsetHeight;
  const dur = drawerMs(320);
  drawerTransition(0, dur, DR_OUT, DR_FADE);
  drawerCloseTimer = setTimeout(() => { if (drawer.classList.contains("is-closing")) closeDrawerNow(); }, dur + 90);
}
drawer.addEventListener("transitionend", e => {
  if (e.target === drawer && e.propertyName === "transform" && drawer.classList.contains("is-closing")) closeDrawerNow();
});

drawer.addEventListener("cancel", e => {
  e.preventDefault();
  requestCloseDrawer();
});

drawer.addEventListener("close", () => {
  releaseScrollLock();
  drawerReset();
  if (new URLSearchParams(location.search).has("book")){
    const u = new URL(location.href);
    u.searchParams.delete("book");
    history.replaceState(history.state, "", u.pathname + (u.search ? u.search : "") + u.hash);
  }
});
drawer.addEventListener("click", e => {
  if (e.target === drawer) requestCloseDrawer();
});

/* Details sheet motion: compositor transitions, finger tracking in JS.
   Open, close and the release after a drag are CSS transitions on the dialog's
   transform and the scrim's opacity, so they run on the compositor at the
   display's refresh rate — including iOS Safari, where a scripted rAF loop is
   held to 60Hz on a 120Hz screen. JS only follows the finger during a drag and
   picks the transition on release, starting from wherever the sheet is on
   screen (a grab mid-flight picks it up mid-flight). A downward pull anywhere
   on the sheet (outside controls and horizontal rails) drags it once the
   scroll is at the top; past a third of the travel or a quick flick it
   dismisses, otherwise it springs back to rest. */
let drawerP = 1;
let drawerTravel = 0;
let drawerCloseTimer = 0;
let drawerLastY = "";
let drawerLastBd = "";
/* a critically damped spring (w = 7.5 over its run), fitted as a cubic-bezier
   within ~1% so it stays a native compositor timing function on every engine
   (WebKit does not promise compositor support for linear() curves) */
const DR_SPRING = "cubic-bezier(.3,.44,.18,1)";
const DR_SPRING_MS = 420;
const DR_OUT = "cubic-bezier(.32,.72,0,1)";
const DR_FADE = "cubic-bezier(.16,1,.3,1)";
function drawerMs(ms){
  return Math.round(ms * (MOTION_SLOW || 1));
}
function drawerMeasure(){
  drawerTravel = Math.max(1, drawer.offsetHeight || inner.offsetHeight || Math.round(window.innerHeight * .6));
}
function drawerPaint(p){
  const q = Math.max(0, Math.min(1, p));
  const y = Math.round((1 - q) * drawerTravel * 100) / 100;
  if (y !== drawerLastY){
    drawerLastY = y;
    drawer.style.transform = `translate3d(0, ${y}px, 0)`;
  }
  /* the dim goes straight onto its own scrim element: a custom property written
     on the dialog invalidates the style of the whole sheet subtree every frame */
  const o = q.toFixed(3);
  if (o !== drawerLastBd){
    drawerLastBd = o;
    drawerScrim.style.opacity = o;
  }
}
function drawerNoTransition(){
  drawer.style.transition = "none";
  drawerScrim.style.transition = "none";
}
/* hand the move to the compositor: target value plus its own clock and curve */
function drawerTransition(toP, dur, ease, scrimEase){
  const q = Math.max(0, Math.min(1, toP));
  const y = Math.round((1 - q) * drawerTravel * 100) / 100;
  drawer.style.transition = `transform ${dur}ms ${ease}`;
  drawer.style.transform = `translate3d(0, ${y}px, 0)`;
  drawerScrim.style.transition = `opacity ${dur}ms ${scrimEase || ease}`;
  drawerScrim.style.opacity = q.toFixed(3);
  drawerLastY = "";
  drawerLastBd = "";
  drawerP = q;
}
/* where the sheet is on screen right now, including mid-transition */
function drawerCurrentY(){
  const t = getComputedStyle(drawer).transform;
  if (!t || t === "none") return 0;
  try { const y = new DOMMatrixReadOnly(t).m42; return isFinite(y) ? Math.max(0, y) : 0; }
  catch (e) { return 0; }
}
function drawerCancelClose(){
  clearTimeout(drawerCloseTimer);
  drawerCloseTimer = 0;
  drawer.classList.remove("is-closing");
}
function drawerSpringIn(dur){
  if (reduceMotion){ drawerNoTransition(); drawerP = 1; drawerPaint(1); return; }
  void drawer.offsetHeight;   /* commit the start position before the transition */
  drawerTransition(1, dur || drawerMs(DR_SPRING_MS), DR_SPRING, DR_FADE);
}
function drawerReset(){
  drawerCancelClose();
  drawerP = 1;
  drawer.classList.remove("is-dragging");
  drawer.style.removeProperty("transform");
  drawer.style.removeProperty("transition");
  drawerScrim.classList.remove("is-on");
  drawerScrim.style.opacity = "";
  drawerScrim.style.transition = "";
  drawerLastY = "";
  drawerLastBd = "";
}

let sheetDrag = null;
const SHEET_DRAG_SKIP = "button, a, input, textarea, select, label, .mini-rail, .chapter-wrap";
function sheetDragStart(src, id, x, y, target){
  if (sheetDrag) return;
  if (!target || target.closest(SHEET_DRAG_SKIP)) return;
  sheetDrag = { src, id, x, y, lastY: y, lastT: performance.now(), v: null, active: false, base: drawerP, dy: 0, p: drawerP };
}
function sheetDragLock(d, y){
  d.active = true;
  drawerMeasure();
  /* freeze the sheet where it is on screen — at rest or mid-transition */
  const curY = drawerCurrentY();
  drawerCancelClose();
  drawerNoTransition();
  drawerP = Math.max(0, Math.min(1, 1 - curY / drawerTravel));
  drawerLastY = "";
  drawerLastBd = "";
  drawerPaint(drawerP);
  /* the pull starts from where it locks: a hand-off from a scroll that reached
     the top mid-gesture must not hand the sheet the whole gesture's distance */
  d.y = y;
  d.lastY = y;
  d.lastT = performance.now();
  d.v = null;
  d.base = drawerP;
  drawer.classList.add("is-dragging");
  try { window.getSelection()?.removeAllRanges(); } catch {}
}
function sheetDragMove(d, y){
  const now = performance.now();
  const inst = (y - d.lastY) / Math.max(16, now - d.lastT);
  d.v = d.v == null ? inst : d.v * .6 + inst * .4;
  d.lastY = y;
  d.lastT = now;
  const H = drawerTravel;
  const raw = Math.max(0, y - d.y);
  /* past the travel the sheet keeps moving but slows: a long pull reads as the
     surface resisting instead of hitting a wall */
  const eff = raw < H ? raw : H + (raw - H) * .25;
  d.dy = eff;
  d.p = Math.max(0, d.base - eff / H);
  drawerP = d.p;
  drawerPaint(d.p);
}
function sheetDragEnd(d){
  if (!d.active) return;
  drawer.classList.remove("is-dragging");
  drawerP = d.p;
  drawerLastY = "";
  drawerLastBd = "";
  drawerNoTransition();
  drawerPaint(d.p);
  const H = drawerTravel || 1;
  /* a finger that rested before letting go has no speed to hand over */
  const idle = performance.now() - d.lastT;
  const vraw = d.v == null ? 0 : (idle > 90 ? d.v * Math.max(0, 1 - (idle - 90) / 150) : d.v);
  const q = 1 - drawerP;
  const dismiss = q > .32 || (q > .12 && vraw > .6);
  if (dismiss){
    navigator.vibrate?.(10);
    const swallow = ev => { ev.preventDefault(); ev.stopPropagation(); };
    document.addEventListener("click", swallow, true);
    setTimeout(() => document.removeEventListener("click", swallow, true), 400);
    if (reduceMotion){ closeDrawerNow(); return; }
    drawer.classList.add("is-closing");
    /* a flick leaves fast; a slow pull glides home */
    const dur = drawerMs(Math.max(200, Math.min(320, 320 - vraw * 80)));
    void drawer.offsetHeight;
    drawerTransition(0, dur, DR_OUT, DR_FADE);
    clearTimeout(drawerCloseTimer);
    drawerCloseTimer = setTimeout(() => { if (drawer.classList.contains("is-closing")) closeDrawerNow(); }, dur + 90);
  } else {
    const dur = drawerMs(vraw < -.5 ? 260 : DR_SPRING_MS);
    void drawer.offsetHeight;
    drawerTransition(1, dur, DR_SPRING, DR_FADE);
  }
}

/* touch: a non-passive touchmove decides whether this gesture belongs to the
   sheet (downward pull at the top) or to the scroller (everything else) */
function touchById(list, id){
  for (const t of list) if (t.identifier === id) return t;
  return null;
}
inner.addEventListener("touchstart", e => {
  if (e.touches.length !== 1){ sheetDrag = null; return; }
  const t = e.touches[0];
  sheetDragStart("touch", t.identifier, t.clientX, t.clientY, e.target);
}, { passive: true });
inner.addEventListener("touchmove", e => {
  const d = sheetDrag;
  if (!d || d.src !== "touch") return;
  if (e.touches.length > 1){ sheetDrag = null; return; }
  const t = touchById(e.changedTouches, d.id) || touchById(e.touches, d.id);
  if (!t) return;
  if (!d.active){
    const dx = t.clientX - d.x, dy = t.clientY - d.y;
    if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy)){ sheetDrag = null; return; }
    if (dy <= 6 || dy <= Math.abs(dx)) return;
    /* scrolled content scrolls up first; once it reaches the top a continued
       pull hands the gesture to the sheet */
    if (inner.scrollTop > 0) return;
    if (e.cancelable) e.preventDefault();
    sheetDragLock(d, t.clientY);
  } else if (e.cancelable){
    e.preventDefault();
  }
  sheetDragMove(d, t.clientY);
}, { passive: false });
function endTouchDrag(e){
  const d = sheetDrag;
  if (!d || d.src !== "touch") return;
  if (!touchById(e.changedTouches, d.id)) return;
  sheetDrag = null;
  sheetDragEnd(d);
}
inner.addEventListener("touchend", endTouchDrag, { passive: true });
inner.addEventListener("touchcancel", endTouchDrag, { passive: true });

/* mouse/pen: pointer events; touch is handled above so the scroller stays native */
inner.addEventListener("pointerdown", e => {
  if (e.pointerType === "touch") return;
  if (e.pointerType === "mouse" && e.button !== 0) return;
  sheetDragStart("pointer", e.pointerId, e.clientX, e.clientY, e.target);
});
inner.addEventListener("pointermove", e => {
  const d = sheetDrag;
  if (!d || d.src !== "pointer" || e.pointerId !== d.id) return;
  if (!d.active){
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy)){ sheetDrag = null; return; }
    if (dy <= 6 || dy <= Math.abs(dx)) return;
    if (inner.scrollTop > 0) return;
    sheetDragLock(d, e.clientY);
    try { inner.setPointerCapture(e.pointerId); } catch {}
  }
  e.preventDefault();
  sheetDragMove(d, e.clientY);
});
function endPointerDrag(e){
  const d = sheetDrag;
  if (!d || d.src !== "pointer" || e.pointerId !== d.id) return;
  sheetDrag = null;
  sheetDragEnd(d);
}
inner.addEventListener("pointerup", endPointerDrag);
inner.addEventListener("pointercancel", endPointerDrag);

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
[toc, settingsSheet, genresSheet, collectionSheet, document.getElementById("passSheet")].forEach(bindSheetDismissDrag);

/* ---------- long-press context menu (iOS action sheet) ---------- */
const ctxMenu = document.getElementById("ctxMenu");
let ctxSlug = null;
let lpTimer = 0, lpStart = null, lpSuppressClick = false;
const LP_TARGETS = ".grid-card, .cover-card, .chart-row, .mini-card";

function openCtx(slug){
  const b = bySlug[slug];
  if (!b) return;
  ctxSlug = slug;
  const art = document.getElementById("ctxArt");
  art.src = `${coverFor(b.slug)}`;
  document.getElementById("ctxTitle").textContent = b.t;
  document.getElementById("ctxAuthor").textContent = b.a;
  ctxMenu.querySelector('[data-ctx="save"]').textContent = savedSlugs.has(slug) ? "Remove from library" : "Save to library";
  openSheet(ctxMenu);
}
function closeCtx(){ animateClose(ctxMenu); }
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
const shortQuotes = {
  "renegade-immortal": "A village boy with no talent for cultivation walks up the mountain anyway.",
  "remarried-empress": "Navier spent ten years as the perfect empress. The emperor chose another woman.",
  "my-vampire-system": "At sixteen everyone gets a system. Quinn gets the weakest one, and it wants blood.",
  "hidden-marriage": "She returns to acting with two children and one secret the whole industry is hunting.",
  "damn-reincarnation": "The demon king dies at the height of his power and wakes in a body too weak to lift a sword.",
  "the-martial-unity": "Reborn into a world ruled by martial arts, he starts again from the first lesson.",
  "armipotent": "A dead soldier wakes in another world with a system, a weapon and a second chance.",
  "master-of-none": "Rein takes other people's impossible jobs for a fee. He always collects.",
  "the-god-eater": "In a world devoured by gods, a boy is born with the hunger to bite back.",
  "reborn-as-an-extra": "He wakes inside the story he was reading, as an extra with one scene to his name.",
  "death-and-me": "Twins reincarnated with one shared system learn that death is the only thing they cannot outrun.",
  "the-first-legendary-beast-master": "In a world that hunts beasts, a boy is born with the power to command them.",
  "reincarnated-as-a-fox-with-system": "He dies a man and wakes a fox in a world where only humans get stronger. His system says otherwise.",
  "warlock-of-the-magus-world": "A scientist wakes in a magus's world and treats magic like an experiment.",
  "the-knights-mysterious-maid": "A knight comes home from the war to find a maid who knows his estate better than he does.",
  "sleeping-with-the-ceo": "One reckless contract, one ruthless CEO. It was only supposed to be a deal.",
  "alchemy-emperor-of-the-divine-dao": "An alchemy emperor is reborn as a discarded heir with nothing but a furnace.",
  "path-to-immortality-begins-with-marriage": "In a world where cultivation requires a partner, the weakest candidate proposes to the strongest enemy.",
  "reincarnation-of-the-strongest-sword-god": "The game that ruled a generation shuts down, and its best player wakes ten years in the past.",
  "pride-and-prejudice": "It is a truth universally acknowledged, that a single man in possession of a good fortune, must be in want of a wife.",
  "the-richest-man-in-babylon": "A part of all you earn is yours to keep.",
  "as-a-man-thinketh": "Mind is the master-weaver, both of the inner garment of character and the outer garment of circumstance.",
  "the-science-of-getting-rich": "There is a thinking stuff from which all things are made.",
  "meditations": "Waste no more time arguing about what a good man should be. Be one.",
  "the-art-of-money-getting": "Politeness and civility are the best capital ever invested in business.",
  "the-great-gatsby": "So we beat on, boats against the current, borne back ceaselessly into the past.",
  "the-prophet": "Work is love made visible.",
  "frankenstein": "Beware; for I am fearless, and therefore powerful.",
  "the-art-of-war": "Every battle is won before it is fought.",
  "the-game-of-life-and-how-to-play-it": "Man's word is his wand filled with magic and power.",
  "the-picture-of-dorian-gray": "Behind every exquisite thing that existed, there was something tragic.",
  "acres-of-diamonds": "Your diamonds are not in far-away mountains or in distant seas; they are in your own back yard, if you will but dig for them.",
  "essays": "To be yourself in a world that is constantly trying to make you something else is the greatest accomplishment.",
  "short-works": "Some things are in our control, and others are not.",
  "jane-eyre": "I am no bird; and no net ensnares me: I am a free human being with an independent will.",
  "the-way-to-wealth": "Beware of little expenses; a small leak will sink a great ship.",
  "moby-dick": "Call me Ishmael.",
  "the-adventures-of-sherlock-holmes": "You see, but you do not observe.",
  "little-women": "I am not afraid of storms, for I am learning how to sail my ship."
};
function quoteFor(slug){ return shortQuotes[slug] || backendBooks.get(slug)?.description || synopses[slug] || ""; }
const shortsFeed = document.getElementById("shortsFeed");
const shortTotal = document.getElementById("shortTotal");
if (shortTotal) shortTotal.textContent = "of " + books.length;
const shortSlugs = books.map(b => b.slug).sort(() => Math.random() - 0.5);

function buildShort(slug, i){
  const b = bySlug[slug];
  const el = document.createElement("section");
  el.className = "short";
  el.dataset.slug = b.slug;
  el.setAttribute("aria-label", `${b.t} — story ${i + 1}`);
  el.style.setProperty("--aura", b.c);
  el.innerHTML = `
    <img class="short-bg" src="${coverFor(b.slug)}" alt="" loading="lazy" decoding="async" />
    <div class="short-shade" aria-hidden="true"></div>
    <img class="short-art" src="${coverFor(b.slug)}" alt="" loading="lazy" decoding="async" width="480" height="640" />
    <div class="short-copy">
      <p class="short-kicker">${chapterMedia(b.slug).length?"Narration available":"Audio unavailable"}</p>
      <p class="short-quote">${escapeHTML(quoteFor(b.slug))}</p>
      <button class="short-book" data-act="info" aria-label="${escapeHTML(b.t)} by ${escapeHTML(b.a)} — open details">
        <span class="short-book-meta"><strong>${escapeHTML(b.t)}</strong><small>${escapeHTML(b.a)}, ${escapeHTML(b.tags[0])}</small></span>
        <span class="short-chev" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="m9 6 6 6-6 6" fill="none" stroke="currentColor" stroke-width="2"/></svg></span>
      </button>
    </div>
    <div class="short-actions">
      <button class="short-act" data-act="save" aria-label="Save to library" aria-pressed="${savedSlugs.has(b.slug)}">
        <span class="short-act-ic"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 3.5h11A1.5 1.5 0 0 1 19 5v16l-7-4.6L5 21V5a1.5 1.5 0 0 1 1.5-1.5Z"/></svg></span>
        <span class="act-label">${savedSlugs.has(b.slug) ? "Saved" : "Save"}</span>
      </button>
      <button class="short-act" data-act="listen" aria-label="Play audio for ${escapeHTML(b.t)}">
        <span class="short-act-ic"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5-11-6.5Z" fill="currentColor" stroke="none"/></svg></span>
        <span class="act-label">Listen</span>
      </button>
    </div>`;

  el.querySelector('[data-act="save"]').addEventListener("click", () => toggleSaved(b.slug));
  el.querySelector('[data-act="listen"]').addEventListener("click", () => startPlayback(b.slug, 1, true));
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
    if (pos) pos.textContent = String([...shortsFeed.children].indexOf(best) + 1);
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
    if (dx > 72 && Math.abs(dx) > Math.abs(dy) * 1.3) leaveShorts();
  }, { passive: true });
  shortsFeed.addEventListener("pointercancel", () => { homeSwipe = null; }, { passive: true });
  const total = document.querySelector(".short-total");
  if (total) total.textContent = "of " + shortSlugs.length;
}

document.getElementById("shortsShuffle").addEventListener("click", () => {
  buildShorts();
  const order = [...shortsFeed.querySelectorAll(".short")];
  order.sort(() => Math.random() - 0.5).forEach(s => shortsFeed.appendChild(s));
  order.forEach((s, idx) => {
    const b = bySlug[s.dataset.slug];
    if (b) s.setAttribute("aria-label", `${b.t} — story ${idx + 1}`);
  });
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

/* ---------- sample reader: chapter opening in book typography with
   text-size and paper/sepia/night themes, saved on this device ---------- */
const reader = document.getElementById("reader");
const readerScroll = document.getElementById("readerScroll");
const readerRun = document.getElementById("readerRun");
const readerChapter = document.getElementById("readerChapter");
const readerChTitle = document.getElementById("readerChTitle");
const readerPassage = document.getElementById("readerPassage");
const readerPos = document.getElementById("readerPos");
const readerAa = document.getElementById("readerAa");
const readerPanel = document.getElementById("readerPanel");
const readerSize = document.getElementById("readerSize");
const readerTheme = document.getElementById("readerTheme");
const READER_KEY = "sdabnovel-reader";
const READER_THEMES = ["paper", "sepia", "night"];
let readerBook = null, readerChNo = 1;
function readReaderPrefs(){
  const fallback = themeRoot.classList.contains("theme-dark") ? "night" : "paper";
  try {
    const p = JSON.parse(appStorage.getItem(READER_KEY) || "null") || {};
    return {
      theme: READER_THEMES.includes(p.theme) ? p.theme : fallback,
      size: [0, 1, 2].includes(p.size) ? p.size : 1
    };
  } catch { return { theme: fallback, size: 1 }; }
}
let readerPrefs = readReaderPrefs();
function paintReaderPrefs(){
  reader.dataset.theme = readerPrefs.theme;
  reader.dataset.size = String(readerPrefs.size);
  readerSize.querySelectorAll("[data-rsize]").forEach(b => b.setAttribute("aria-pressed", String(+b.dataset.rsize === readerPrefs.size)));
  readerTheme.querySelectorAll("[data-rtheme]").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.rtheme === readerPrefs.theme)));
}
function saveReaderPrefs(){
  try { appStorage.setItem(READER_KEY, JSON.stringify(readerPrefs)); } catch {}
  paintReaderPrefs();
}
const transcripts=new Map();
const transcriptPromises=new Map();
async function loadTranscript(slug,no){
  const key=slug+":"+no;
  if(transcripts.has(key))return transcripts.get(key);
  if(!transcriptPromises.has(key)){
    transcriptPromises.set(key,backend.request("/api/text/"+slug+"/"+no).then(r=>{
      transcripts.set(key,r.text);return r.text;
    }).finally(()=>transcriptPromises.delete(key)));
  }
  try{return await transcriptPromises.get(key);}
  catch(error){return error.message||"Chapter text could not load. Reopen the reader when connected."; }
}
const readerLockCard = document.getElementById("readerLockCard");
function renderReader(){
  if(!readerBook)return;
  const b=bySlug[readerBook],slug=b.slug;
  const list=chaptersFor(slug);
  readerChNo=Math.min(list.length,Math.max(1,readerChNo||1));
  const no=readerChNo;
  readerRun.textContent=b.t;
  readerChapter.textContent="Chapter "+no;
  readerChTitle.textContent=list[no-1];
  readerPos.textContent="Chapter "+no+" of "+list.length;
  document.getElementById("readerPrev").disabled=no<=1;
  document.getElementById("readerNext").disabled=no>=list.length;
  readerScroll.scrollTop=0;
  readerLockCard.hidden=true;
  readerLockCard.replaceChildren();
  readerPassage.textContent="Chapter text is not available yet.";
  if(chapterMedia(slug)[no-1]?.hasText){
    readerPassage.textContent="Loading chapter…";
    void (async()=>{
      const c=chapterMedia(slug)[no-1];
      let unlocked=c.price===0;
      if(!unlocked&&backend.user){
        try{
          const a=await backend.request("/api/books/"+slug+"/access");
          unlocked=!!a.chapters?.find(x=>x.no===no)?.unlocked;
        }catch{}
      }
      if(readerBook!==slug||readerChNo!==no)return;
      if(unlocked){
        const text=await loadTranscript(slug,no);
        if(readerBook===slug&&readerChNo===no){
          readerLockCard.hidden=true;
          readerPassage.textContent=text;
        }
        return;
      }
      readerPassage.textContent="";
      paintReaderLockCard(b,c);
    })();
  }
}
function openReader(slug, chNo){
  const b = bySlug[slug];
  if (!b) return;
  readerBook = slug;
  readerChNo = chNo || 1;
  readerPrefs = readReaderPrefs();
  paintReaderPrefs();
  readerPanel.hidden = true;
  readerAa.setAttribute("aria-expanded", "false");
  renderReader();
  openSheet(reader);
  readerScroll.focus({ preventScroll: true });
}
document.getElementById("readerPrev").addEventListener("click",()=>{if(readerChNo>1){readerChNo--;renderReader();}});
document.getElementById("readerNext").addEventListener("click",()=>{if(readerBook&&readerChNo<chaptersFor(readerBook).length){readerChNo++;renderReader();}});
readerSize.addEventListener("click", e => {
  const btn = e.target.closest("[data-rsize]");
  if (!btn) return;
  readerPrefs = { ...readerPrefs, size: +btn.dataset.rsize };
  saveReaderPrefs();
});
readerTheme.addEventListener("click", e => {
  const btn = e.target.closest("[data-rtheme]");
  if (!btn) return;
  readerPrefs = { ...readerPrefs, theme: btn.dataset.rtheme };
  saveReaderPrefs();
});
readerAa.addEventListener("click", () => {
  const show = readerPanel.hidden;
  readerPanel.hidden = !show;
  readerAa.setAttribute("aria-expanded", String(show));
});
document.getElementById("readerClose").addEventListener("click", () => animateClose(reader));
reader.addEventListener("cancel", e => { e.preventDefault(); animateClose(reader); });
reader.addEventListener("click", e => { if (e.target === reader) animateClose(reader); });
document.getElementById("readerListen").addEventListener("click", () => {
  if (!readerBook) return;
  const b = bySlug[readerBook];
  if (!chapterMedia(b.slug).length){showToast("Audio is not available yet.");return;}
  if (player && player.slug === b.slug && player.ch === (readerChNo || 1)) setPlaying(true);
  else if (player && player.slug === b.slug) goToChapter(readerChNo, metaFor(b.slug).chapters[(readerChNo || 1) - 1].start, true);
  else startPlayback(b.slug, readerChNo, false);
  animateClose(reader);
  openNpFromMini();
});

/* ---------- install app ---------- */
const installSheet = document.getElementById("installSheet");
let installEvt = null;
window.addEventListener("beforeinstallprompt", e => {
  e.preventDefault();
  installEvt = e;
});
window.addEventListener("appinstalled", () => { installEvt = null; themeRoot.classList.add("is-standalone"); });
const standaloneMq = matchMedia("(display-mode: standalone)");
function paintStandalone(){
  themeRoot.classList.toggle("is-standalone", standaloneMq.matches || navigator.standalone === true);
}
paintStandalone();
standaloneMq.addEventListener?.("change", paintStandalone);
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

window.addEventListener("offline", () => showToast("You're offline. The app still works."));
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
  try { appStorage.setItem(MOTION_KEY, readMotionPref() ? "full" : "reduce"); } catch {}
  reduceMotion = readMotionPref();
  paintMotion();
  if (np.open && !np.classList.contains("is-bar")) endMorph(true);
  navigator.vibrate?.(6);
});
paintMotion();

window.addEventListener("sdab-sync-error",e=>showToast(e.detail));
/* ---------- coin wallet ---------- */
const walletDialog=document.getElementById("walletSheet");
const walletStatus=document.getElementById("walletStatus");
const walletBalance=document.getElementById("walletBalance");
const headerCoins=document.getElementById("headerCoins");
const heroCoins=document.getElementById("heroCoins");
const headerWallet=document.getElementById("walletOpen");
const heroWallet=document.getElementById("heroWalletOpen");
const profileCoins=document.getElementById("profileCoins");
const walletPackages=document.getElementById("walletPackages");
const walletOrders=document.getElementById("walletOrders");
const walletHistory=document.getElementById("walletHistory");
let walletData=null,walletRequest=0,topupBusy=false,walletPolling=false,walletNotice="";
let customTopupAmount="";
const coinFormat=n=>Number(n).toLocaleString();
function setBalance(n){
  const value=coinFormat(n),label=value+" coins";
  for(const node of [walletBalance,headerCoins,profileCoins])node.textContent=label;
  heroCoins.textContent=value;
  for(const button of [headerWallet,heroWallet])button.setAttribute("aria-label","Open wallet, "+label+" available");
}
function walletRow(parent,label,detail){
  const row=document.createElement("div");row.className="wallet-row";
  const name=document.createElement("span");name.textContent=label;
  const value=document.createElement("strong");value.textContent=detail;
  row.append(name,value);parent.append(row);return row;
}
function paintWallet(data){
  walletData=data;setBalance(data.balance);
  if(data.subscription||data.subscriptionPlan){
    subscriptionData={
      ...(subscriptionData||{}),
      paymentsEnabled:data.paymentsEnabled,
      paymentMode:data.paymentMode,
      ...(data.subscriptionPlan?{subscriptionPlan:data.subscriptionPlan}:{}),
      ...(data.subscription?{subscription:data.subscription}:{})
    };
    paintProfilePass();
  }
  if(!walletDialog.open)return;
  walletStatus.textContent=walletNotice||(data.paymentMode==="payway-qr"?"100 coins = $1 USD. Choose an amount, scan the unique ABA QR, and wait for automatic payment confirmation.":data.paymentMode==="payway-manual"?"100 coins = $1 USD. Pay the exact order amount in ABA PayWay and submit the transaction reference. Coins are credited after staff review.":data.paymentsEnabled?"Coins are credited only after verified payment.":"Top-ups are not available yet. Payment setup is pending.");
  walletPackages.replaceChildren();
  for(const p of data.packages){
    const button=document.createElement("button");button.type="button";button.className="wallet-package";
    const icon=document.createElement("span");icon.className="wallet-coin";icon.setAttribute("aria-hidden","true");
    const copy=document.createElement("span");copy.className="wallet-package-copy";
    const count=document.createElement("strong");count.textContent=coinFormat(p.coins)+" coins";
    const amount=document.createElement("small");amount.textContent="$"+(p.amountCents/100).toFixed(2);
    copy.append(count,amount);button.append(icon,copy);
    button.disabled=!data.paymentsEnabled||topupBusy;
    button.addEventListener("click",()=>void createTopup(p));walletPackages.append(button);
  }
  if(data.paymentMode==="payway-qr"){
    const form=document.createElement("form");form.className="wallet-custom";
    const label=document.createElement("label");label.textContent="Custom amount (USD)";label.htmlFor="walletCustomAmount";
    const input=document.createElement("input");input.id="walletCustomAmount";input.type="text";input.inputMode="decimal";input.placeholder="e.g. 2.50";input.value=customTopupAmount;input.required=true;
    const button=document.createElement("button");button.type="submit";button.textContent="Generate QR";button.disabled=topupBusy;
    const hint=document.createElement("small");
    const parse=()=>{const m=input.value.trim().match(/^(\d{1,3})(?:\.(\d{1,2}))?$/);return m?Number(m[1])*100+Number((m[2]||"").padEnd(2,"0")):0;};
    const update=()=>{customTopupAmount=input.value;const cents=parse();hint.textContent=cents>=100&&cents<=10000?coinFormat(cents)+" coins":"$1–$100 · 100 coins per dollar";};
    input.addEventListener("input",update);update();
    form.append(label,input,button,hint);form.addEventListener("submit",e=>{e.preventDefault();const cents=parse();if(cents<100||cents>10000){walletStatus.textContent="Enter a USD amount from $1 to $100, with up to two decimal places.";return;}void createTopup({id:"custom",coins:cents,amountCents:cents});});walletPackages.append(form);
  }
  walletOrders.replaceChildren();
  if(!data.orders.length)walletOrders.textContent="No top-ups yet.";
  for(const o of data.orders){
    const manual=o.channel==="payway-manual";
    const qr=o.channel==="payway-qr";
    const qrLabels={creating:"Creating QR…",pending:"Waiting for payment",scanned:"QR scanned",processing:"Processing",verifying:"Verifying payment",expired:"QR expired",failed:"QR unavailable"};
    const status=o.status==="paid"?"Paid":qr?(qrLabels[o.qrStatus]||"Pending"):o.reviewStatus==="submitted"?"Under review":o.reviewStatus==="rejected"?"Reference rejected":"Pending";
    const row=walletRow(walletOrders,coinFormat(o.coins)+" coins · $"+(o.amountCents/100).toFixed(2),status);
    if(qr&&o.status==="pending"){
      if(o.qrImage&&o.expiresAt>Date.now()&&data.paymentMode==="payway-qr"){
        const card=document.createElement("div");card.className="wallet-qr-card";
        const title=document.createElement("strong");title.textContent="ABA KHQR · $"+(o.amountCents/100).toFixed(2);
        const img=document.createElement("img");img.src=o.qrImage;img.width=248;img.height=248;img.alt="Unique ABA KHQR for this top-up";
        const seconds=Math.max(0,Math.ceil((o.expiresAt-Date.now())/1000));
        const expiry=document.createElement("small");expiry.textContent="Expires in "+Math.floor(seconds/60)+":"+String(seconds%60).padStart(2,"0");
        const instructions=document.createElement("small");instructions.textContent="Scan using ABA Mobile. Your balance updates automatically after verified payment.";
        card.append(title,img,expiry,instructions);row.append(card);
      }else if(o.qrStatus==="verifying"||o.qrStatus==="expired"||o.qrStatus==="failed"){
        const note=document.createElement("small");note.className="wallet-claim-note";note.textContent=o.qrStatus==="verifying"?"Checkout approved. Waiting for verified settlement.":o.qrStatus==="expired"?"Generate a new QR if you have not paid. If you already paid, wait for verification or contact support.":"No usable QR was created. Try again or contact support if you paid.";row.append(note);
      }
    }
    if(o.status==="pending"&&o.checkoutUrl&&data.paymentsEnabled&&o.channel===data.paymentMode&&(!manual||!o.reviewStatus)&&(!qr||!!o.qrImage)){
      const link=document.createElement("a");link.href=o.checkoutUrl;link.target="_blank";link.rel="noopener noreferrer";link.textContent=manual?"Pay $"+(o.amountCents/100).toFixed(2)+" via ABA PayWay":qr?"Open secure ABA checkout":"Open payment";row.append(link);
    }
    const qrFallback=qr&&["verifying","expired","failed"].includes(o.qrStatus);
    if(o.status==="pending"&&(manual||qrFallback)){
      if(o.reviewStatus==="submitted"){
        const details=document.createElement("small");details.className="wallet-claim-note";details.textContent="Reference "+o.transactionRef+" · Awaiting merchant verification";row.append(details);
      }else{
        const form=document.createElement("form");form.className="wallet-claim";
        const instructions=document.createElement("small");instructions.textContent=o.reviewStatus==="rejected"?"Reference rejected. Contact support if you paid; you may submit a corrected reference.":qrFallback?"Already paid for this QR and auto-verification did not complete? Enter the transaction reference from your ABA receipt.":"Already paid the exact USD amount? Enter the transaction reference from your ABA receipt.";
        const input=document.createElement("input");input.type="text";input.name="transactionRef";input.placeholder="ABA transaction reference";input.setAttribute("aria-label","ABA transaction reference");input.autocomplete="off";input.required=true;input.minLength=4;input.maxLength=160;input.pattern="[A-Za-z0-9_.:\\-]{4,160}";
        const submit=document.createElement("button");submit.type="submit";submit.textContent="Submit for review";
        form.append(instructions,input,submit);row.append(form);
        form.addEventListener("submit",async e=>{
          e.preventDefault();submit.disabled=true;
          try{
            await backend.request("/api/wallet/topups/"+o.id+"/claim",{method:"POST",data:{transactionRef:input.value.trim()}});
            await refreshWallet();walletStatus.textContent="Reference submitted. Your balance will update after staff verifies the actual payment.";
          }catch(error){walletStatus.textContent=error.message;submit.disabled=false;}
        });
      }
    }
  }
  walletHistory.replaceChildren();
  if(!data.transactions.length)walletHistory.textContent="No transactions yet.";
  for(const t of data.transactions){
    const label=({"topup":"Top-up","chapter_purchase":"Chapter unlock","novel_purchase":"Novel unlock"})[t.kind]||"Transaction";
    walletRow(walletHistory,label+" · "+new Date(t.created).toLocaleDateString(),(t.delta>0?"+":"")+coinFormat(t.delta));
  }
}
async function refreshWallet(){
  if(!backend.user)return null;
  const request=++walletRequest;
  try{const data=await backend.request("/api/wallet");if(request===walletRequest)paintWallet(data);return data;}
  catch(error){if(walletDialog.open)walletStatus.textContent=error.message;throw error;}
}
function openWallet(notice=""){
  if(!backend.user){showToast("Sign in to use your coin wallet.");setView("profile");return;}
  walletNotice=typeof notice==="string"?notice:"";
  openSheet(walletDialog);walletStatus.textContent=walletNotice||"Loading wallet…";
  if(walletData)paintWallet(walletData);
  void refreshWallet().catch(()=>{});
}
async function createTopup(p){
  if(topupBusy||(walletData?.paymentMode!=="payway-qr"&&!confirm("Top up "+coinFormat(p.coins)+" coins for $"+(p.amountCents/100).toFixed(2)+"?")))return;
  topupBusy=true;walletNotice="";
  if(walletData)paintWallet(walletData);
  try{
    await backend.request("/api/wallet/topups",{method:"POST",data:{packageId:p.id,...(p.id==="custom"?{amountCents:p.amountCents}:{})},timeout:50000});
    topupBusy=false;await refreshWallet();walletStatus.textContent=walletData?.paymentMode==="payway-qr"?"Your QR is ready below. Scan it to pay; no transaction reference is needed.":walletData?.paymentMode==="payway-manual"?"Open the ABA PayWay link below, pay exactly $"+(p.amountCents/100).toFixed(2)+" USD, then submit the transaction reference.":"Open the pending payment below. Refresh after completing payment.";
  }catch(error){topupBusy=false;try{await refreshWallet();}catch{}walletStatus.textContent=error.message;}
}
const unlockFlights=new Map();
async function unlockContent(slug,no){
  const key=slug+":"+no;
  if(unlockFlights.has(key))return unlockFlights.get(key);
  const run=(async()=>{
    try{
      const a=await backend.request("/api/books/"+slug+"/access");
      const item=no===0?{price:a.bookPrice,unlocked:a.bookOwned}:a.chapters.find(c=>c.no===no);
      if(!item||item.price===null){showToast("Purchase unavailable.");return false;}
      if(item.unlocked)return true;
      if(!backend.user){showToast("Sign in to unlock paid chapters.");return false;}
      const data=await refreshWallet();
      if(data.balance<item.price){
        const shortfall=item.price-data.balance;
        if(data.paymentMode==="payway-qr")customTopupAmount=(Math.max(100,shortfall)/100).toFixed(2);
        openWallet("You need "+coinFormat(item.price)+" coins to unlock this content.");
        return false;
      }
      const label=no===0?"the entire novel, including future chapters":"chapter "+no;
      if(!confirm("Unlock "+label+" of "+bySlug[slug].t+" for "+coinFormat(item.price)+" coins?"))return false;
      const result=await backend.request("/api/purchases",{method:"POST",data:{slug,chapter:no,expectedPrice:item.price}});
      setBalance(result.balance);walletData=null;showToast("Content unlocked.");return true;
    }catch(error){showToast(error.message);if(error.status===402)openWallet();return false;}
  })();
  unlockFlights.set(key,run);try{return await run;}finally{unlockFlights.delete(key);}
}
headerWallet.addEventListener("click",openWallet);
heroWallet.addEventListener("click",openWallet);
document.getElementById("profileWallet").addEventListener("click",openWallet);
document.getElementById("walletClose").addEventListener("click",()=>closeSheet(walletDialog));
document.getElementById("walletRefresh").addEventListener("click",()=>{walletNotice="";void refreshWallet().catch(()=>{});});
walletDialog.addEventListener("cancel",e=>{e.preventDefault();closeSheet(walletDialog);});
walletDialog.addEventListener("click",e=>{if(e.target===walletDialog)closeSheet(walletDialog);});
// The server continues polling after the dialog or browser is closed.
setInterval(async ()=>{
  if(!backend.user||walletPolling||topupBusy||walletData?.paymentMode!=="payway-qr"||!walletData.orders.some(o=>o.channel==="payway-qr"&&o.status==="pending"&&o.qrStatus!=="failed"&&Date.now()-o.created<86400000))return;
  // Don't interrupt custom amount typing; refresh as soon as the field loses focus.
  if(document.activeElement?.id==="walletCustomAmount")return;
  if(!walletDialog.open&&document.hidden)return;
  walletPolling=true;try{await refreshWallet();}catch{}finally{walletPolling=false;}
},3000);
window.addEventListener("focus",()=>{if(backend.user){void refreshWallet().catch(()=>{});void refreshSubscription().catch(()=>{});}});
if(backend.user)void refreshWallet().catch(()=>{});
else {
  headerCoins.textContent="Coins";
  heroCoins.textContent="—";
  for(const button of [headerWallet,heroWallet])button.setAttribute("aria-label","Sign in to view your coin balance");
}

/* ---------- monthly pass & two-step PayWay checkout ---------- */
const profilePassBadge=document.getElementById("profilePassBadge");
const profilePassDetail=document.getElementById("profilePassDetail");
const profilePassTerms=document.getElementById("profilePassTerms");
const profilePassBtn=document.getElementById("profilePassBtn");
const passSheet=document.getElementById("passSheet");
const passClose=document.getElementById("passClose");
const passStepPill=document.getElementById("passStepPill");
const passDialogTitle=document.getElementById("passDialogTitle");
const passLiveStatus=document.getElementById("passLiveStatus");
const passBody=document.getElementById("passBody");
const tocPassBanner=document.getElementById("tocPassBanner");

let subscriptionData=null,passPollBusy=false,passRequestSeq=0;
const passState={
  step:1,
  orderId:null,
  orderSnapshot:null,
  orderBusy:false,
  settleBusy:false,
  claimBusy:false,
  error:"",
  claimDraft:"",
  settledSuccess:false,
  lastRenderKey:"",
  lastAnnounced:"",
  countdownTimer:0
};

function formatPassDate(ms){
  if(!Number.isFinite(ms))return "—";
  const d=new Date(ms);
  const datePart=new Intl.DateTimeFormat("en-US",{month:"short",day:"numeric",year:"numeric",timeZone:"UTC"}).format(d);
  const timePart=new Intl.DateTimeFormat("en-US",{hour:"2-digit",minute:"2-digit",hour12:false,timeZone:"UTC"}).format(d);
  return datePart+" · "+timePart+" UTC";
}
function getPassPlan(){
  return subscriptionData?.subscriptionPlan||{
    id:"monthly-pass",
    name:"SdabNovel Monthly Pass",
    amountCents:200,
    priceUsd:"2.00",
    currency:"USD",
    manualRenewal:true,
    renewalNote:"Manual renewal — expires 1 calendar month after payment unless you pay again.",
    merchantName:"SdabNovel",
    eligibleBooks:subscriptionData?.eligibleBooks||[],
    eligibilitySummary:subscriptionData?.eligibilitySummary||{summaryText:"Includes all playable books and chapters while active. Free chapters stay free."}
  };
}
function getEligibleBooks(){
  return subscriptionData?.eligibleBooks||subscriptionData?.subscriptionPlan?.eligibleBooks||[];
}
function getEligibilitySummary(){
  return subscriptionData?.eligibilitySummary||subscriptionData?.subscriptionPlan?.eligibilitySummary||null;
}
function getPassOrders(){
  return Array.isArray(subscriptionData?.orders)?subscriptionData.orders:[];
}
function getCurrentPassOrder(){
  const orders=getPassOrders();
  if(passState.orderId){
    const found=orders.find(o=>o.id===passState.orderId);
    if(found)return found;
  }
  if(passState.orderSnapshot&&(!passState.orderId||passState.orderSnapshot.id===passState.orderId)){
    return passState.orderSnapshot;
  }
  return null;
}
function getLatestPendingPassOrder(){
  return getPassOrders().find(o=>o.status==="pending"&&o.qrStatus!=="failed"&&Date.now()-o.created<86400000)||null;
}
function announcePass(text){
  if(!passLiveStatus)return;
  if(passLiveStatus.textContent!==text)passLiveStatus.textContent=text;
}
function passLink(href,label){
  const a=document.createElement("a");a.className="pass-inline-link";a.href=href;a.target="_blank";a.rel="noopener noreferrer";a.textContent=label;return a;
}
function appendPassLegalLinks(parent,prefix="By continuing, you agree to our "){
  const row=document.createElement("p");row.className="pass-legal-row";
  if(prefix){const span=document.createElement("span");span.textContent=prefix;row.append(span);}
  row.append(passLink("/terms","Terms"),document.createTextNode(" · "),passLink("/privacy","Privacy"),document.createTextNode(" · "),passLink("/refund","Refund Policy"),document.createTextNode(" · "),passLink("/support","Support"));
  parent.append(row);
}
function clearPassTimers(){
  if(passState.countdownTimer){clearInterval(passState.countdownTimer);passState.countdownTimer=0;}
}
function getOrderEffectiveQrStatus(order){
  if(!order)return null;
  if(order.status==="paid")return "paid";
  if(order.qrStatus==="creating"&&Date.now()-order.created>30000)return "failed";
  if(Number.isFinite(order.expiresAt)&&order.expiresAt<=Date.now()&&["pending","scanned","processing"].includes(order.qrStatus))return "expired";
  return order.qrStatus||null;
}
function getPassStep2Phase(order){
  if(passState.orderBusy)return "loading";
  if(passState.error)return "error";
  if(order?.status==="paid"||passState.settledSuccess)return "success";
  const eff=getOrderEffectiveQrStatus(order);
  if(passState.settleBusy||eff==="verifying")return "verifying";
  if(eff==="expired")return "expired";
  if(eff==="failed")return "error";
  if(order)return "awaiting";
  return "error";
}
function paintProfilePass(){
  if(!profilePassBadge||!profilePassDetail||!profilePassTerms||!profilePassBtn)return;
  const sub=subscriptionData?.subscription||{status:"none",active:false,expiresAt:null};
  const summary=getEligibilitySummary();
  const summaryText=summary?.summaryText||"Includes all playable books & chapters while active. Free chapters stay free.";
  const plan=getPassPlan();
  profilePassBadge.classList.remove("is-active","is-expired","is-revoked");
  if(sub.active){
    profilePassBadge.textContent="Active";
    profilePassBadge.classList.add("is-active");
    profilePassDetail.textContent="Access active until "+formatPassDate(sub.expiresAt)+". "+summaryText;
    profilePassTerms.textContent="Manual renewal — extends 1 month from current end date if renewed early.";
    profilePassBtn.textContent="Renew pass · $"+plan.priceUsd;
  }else if(sub.status==="expired"){
    profilePassBadge.textContent="Expired";
    profilePassBadge.classList.add("is-expired");
    profilePassDetail.textContent=(sub.expiresAt?"Expired on "+formatPassDate(sub.expiresAt)+". ":"Pass expired. ")+summaryText;
    profilePassTerms.textContent=plan.renewalNote||"Manual renewal — expires after 1 month unless you pay again.";
    profilePassBtn.textContent="Renew pass · $"+plan.priceUsd;
  }else if(sub.status==="revoked"){
    profilePassBadge.textContent="Revoked";
    profilePassBadge.classList.add("is-revoked");
    profilePassDetail.textContent="Your previous pass was revoked. "+summaryText;
    profilePassTerms.textContent=plan.renewalNote||"Manual renewal — expires after 1 month unless you pay again.";
    profilePassBtn.textContent="Subscribe · $"+plan.priceUsd;
  }else{
    profilePassBadge.textContent="$"+plan.priceUsd+" / mo";
    profilePassDetail.textContent=summaryText;
    profilePassTerms.textContent=plan.renewalNote||"Manual renewal — expires after 1 month unless you pay again.";
    profilePassBtn.textContent="Get Monthly Pass · $"+plan.priceUsd;
  }
}
function paintDrawerPass(b,chapterList,access){
  const host=inner.querySelector("#drawerPassEntry");
  if(!host)return;
  const sub=subscriptionData?.subscription||{status:"none",active:false,expiresAt:null};
  const plan=getPassPlan();
  const summary=getEligibilitySummary();
  const isPassActive=!!(access?.passActive||sub.active);
  const hasPaid=chapterList.some(c=>c.price>0)||(Number.isInteger(backendBooks.get(b.slug)?.bookPrice)&&backendBooks.get(b.slug).bookPrice>0);
  if(!isPassActive&&!hasPaid){host.hidden=true;host.replaceChildren();return;}
  host.hidden=false;
  host.replaceChildren();
  const head=document.createElement("div");head.className="pass-entry-head";
  const title=document.createElement("strong");title.textContent=plan.name+" · $"+plan.priceUsd+" "+plan.currency+" / month";
  const pill=document.createElement("span");pill.className="pass-status-pill"+(isPassActive?" is-active":sub.status==="expired"?" is-expired":"");
  pill.textContent=isPassActive?"Active":sub.status==="expired"?"Expired":"Pass";
  head.append(title,pill);
  const copy=document.createElement("p");copy.className="pass-entry-copy";
  if(isPassActive){
    copy.textContent="Unlocked with your Monthly Pass"+(sub.expiresAt?" until "+formatPassDate(sub.expiresAt):"")+". Free chapters remain free.";
  }else{
    copy.textContent=(summary?.summaryText||"Includes all playable books and chapters while active. Free chapters stay free.")+(sub.status==="expired"&&sub.expiresAt?" (Previous pass expired "+formatPassDate(sub.expiresAt)+".)":"");
  }
  const terms=document.createElement("p");terms.className="pass-entry-terms";
  terms.textContent="Manual renewal — expires after 1 month unless you pay again.";
  const btn=document.createElement("button");btn.type="button";btn.className="pass-entry-btn";btn.setAttribute("aria-haspopup","dialog");
  btn.textContent=isPassActive?"Manage or renew pass · $"+plan.priceUsd:sub.status==="expired"?"Renew Monthly Pass · $"+plan.priceUsd:"Get Monthly Pass · $"+plan.priceUsd;
  btn.addEventListener("click",()=>openPassDialog({opener:btn}));
  host.append(head,copy,terms,btn);
}
function paintTocAccess(slug){
  if(!tocPassBanner)return;
  const meta=metaFor(slug);
  const hasPaid=meta.chapters.some(c=>c.price>0);
  if(!hasPaid){tocPassBanner.hidden=true;tocPassBanner.replaceChildren();return;}
  void backend.request("/api/books/"+slug+"/access").then(a=>{
    if(!toc.open)return;
    const rows=npList.querySelectorAll(".np-ch");
    rows.forEach(row=>{
      const no=+row.dataset.ch;
      const ch=meta.chapters.find(x=>x.no===no);
      const item=a.chapters?.find(x=>x.no===no);
      const durEl=row.querySelector(".np-ch-dur");
      if(ch&&durEl){
        if(ch.price===0)durEl.textContent=fmt(ch.dur)+" · Free";
        else if(item?.unlocked)durEl.textContent=fmt(ch.dur)+(item.viaPass?" · Pass":" · Unlocked");
        else durEl.textContent=fmt(ch.dur)+" · "+ch.price+" coins";
      }
    });
    const anyLocked=a.chapters?.some(c=>c.price>0&&!c.unlocked);
    tocPassBanner.replaceChildren();
    if(a.passActive){
      const sub=subscriptionData?.subscription;
      tocPassBanner.hidden=false;
      const p=document.createElement("p");
      p.textContent="Monthly Pass active"+(sub?.expiresAt?" until "+formatPassDate(sub.expiresAt):"")+" · All chapters unlocked.";
      tocPassBanner.append(p);
    }else if(anyLocked){
      const plan=getPassPlan();
      const sub=subscriptionData?.subscription;
      tocPassBanner.hidden=false;
      const text=document.createElement("div");text.className="pass-toc-copy";
      const strong=document.createElement("strong");strong.textContent="Unlock all playable chapters · $"+plan.priceUsd+" USD / month";
      const small=document.createElement("small");small.textContent=(getEligibilitySummary()?.summaryText||"Includes all playable books & chapters.")+" Manual renewal.";
      text.append(strong,small);
      const btn=document.createElement("button");btn.type="button";btn.className="pass-toc-btn";btn.setAttribute("aria-haspopup","dialog");
      btn.textContent=sub?.status==="expired"?"Renew Pass":"Get Pass";
      btn.addEventListener("click",()=>openPassDialog({opener:btn}));
      tocPassBanner.append(text,btn);
    }else{
      tocPassBanner.hidden=true;
    }
  }).catch(()=>{});
}
function paintReaderLockCard(b,chapter){
  if(!readerLockCard)return;
  readerLockCard.replaceChildren();
  readerLockCard.hidden=false;
  const plan=getPassPlan();
  const sub=subscriptionData?.subscription||{status:"none",active:false,expiresAt:null};
  const summary=getEligibilitySummary();
  const title=document.createElement("h3");title.className="pass-lock-title";
  title.textContent="Chapter "+chapter.no+" is locked";
  const subtext=document.createElement("p");subtext.className="pass-lock-sub";
  subtext.textContent="Unlock all playable books & chapters with a Monthly Pass, or unlock this chapter individually with coins.";
  const passBox=document.createElement("div");passBox.className="pass-lock-box";
  const passHead=document.createElement("div");passHead.className="pass-entry-head";
  const passName=document.createElement("strong");passName.textContent=plan.name+" · $"+plan.priceUsd+" "+plan.currency+" / month";
  const badge=document.createElement("span");badge.className="pass-status-pill"+(sub.status==="expired"?" is-expired":"");
  badge.textContent=sub.status==="expired"?"Expired":"Recommended";
  passHead.append(passName,badge);
  const inc=document.createElement("p");inc.className="pass-entry-copy";
  inc.textContent=(summary?.summaryText||"Includes all playable books and chapters while active. Free chapters stay free.")+(sub.status==="expired"&&sub.expiresAt?" Expired on "+formatPassDate(sub.expiresAt)+".":"");
  const terms=document.createElement("p");terms.className="pass-entry-terms";
  terms.textContent="Manual renewal — expires after 1 month unless you pay again.";
  const passBtn=document.createElement("button");passBtn.type="button";passBtn.className="pass-primary-btn";passBtn.setAttribute("aria-haspopup","dialog");
  passBtn.textContent=sub.status==="expired"?"Renew Monthly Pass · $"+plan.priceUsd:"Get Monthly Pass · $"+plan.priceUsd;
  passBtn.addEventListener("click",()=>openPassDialog({opener:passBtn}));
  passBox.append(passHead,inc,terms,passBtn);
  const coinBox=document.createElement("div");coinBox.className="pass-lock-coin";
  const coinNote=document.createElement("p");coinNote.textContent="Prefer single-chapter access? Coins stay separate from the Monthly Pass.";
  const coinBtn=document.createElement("button");coinBtn.type="button";coinBtn.className="pass-secondary-btn";
  coinBtn.textContent="Unlock Chapter "+chapter.no+" · "+coinFormat(chapter.price)+" coins";
  coinBtn.addEventListener("click",async()=>{
    coinBtn.disabled=true;
    try{
      if(await unlockContent(b.slug,chapter.no)){renderReader();}
    }finally{if(coinBtn.isConnected)coinBtn.disabled=false;}
  });
  coinBox.append(coinNote,coinBtn);
  readerLockCard.append(title,subtext,passBox,coinBox);
}
function refreshOpenContentPassUI(){
  paintProfilePass();
  if(drawer.open&&drawer.dataset.slug&&bySlug[drawer.dataset.slug]){
    const b=bySlug[drawer.dataset.slug];
    const chapterList=chapterMedia(b.slug);
    if(chapterList.length){
      void backend.request("/api/books/"+b.slug+"/access").then(a=>{
        const bundle=inner.querySelector("#buyNovel");
        if(bundle&&a.bookOwned){bundle.textContent="Novel unlocked";bundle.disabled=true;}
        paintDrawerPass(b,chapterList,a);
      }).catch(()=>paintDrawerPass(b,chapterList,null));
    }else{
      paintDrawerPass(b,chapterList,null);
    }
  }
  if(toc.open){
    const slug=tocPickerSlug||currentBook?.slug;
    if(slug)paintTocAccess(slug);
  }
  if(reader.open&&readerBook&&readerLockCard&&!readerLockCard.hidden){
    renderReader();
  }
}
function updatePassStep2LiveFields(order){
  const cd=document.getElementById("passStep2Countdown");
  if(cd){
    if(Number.isFinite(order?.expiresAt)&&order.status==="pending"){
      const rem=Math.max(0,Math.ceil((order.expiresAt-Date.now())/1000));
      cd.textContent=rem>0?"Expires in "+Math.floor(rem/60)+":"+String(rem%60).padStart(2,"0"):"QR expired";
    }else{
      cd.textContent="";
    }
  }
  const badge=document.getElementById("passStep2StatusBadge");
  const subnote=document.getElementById("passStep2Subnote");
  if(badge&&order){
    const eff=getOrderEffectiveQrStatus(order);
    const labels={creating:"Creating QR…",pending:"Waiting for payment",scanned:"QR scanned",processing:"Processing payment",verifying:"Verifying payment",expired:"QR expired",failed:"QR unavailable",paid:"Paid"};
    badge.textContent=order.channel==="payway-manual"?(order.reviewStatus==="submitted"?"Under review":order.reviewStatus==="rejected"?"Reference rejected":"Awaiting payment"):(labels[eff]||"Awaiting payment");
    if(subnote&&order.channel==="payway-qr"){
      subnote.textContent=eff==="scanned"?"QR scanned in ABA Mobile — confirm $2.00 USD to complete.":eff==="processing"?"Processing your ABA PayWay payment…":"Open ABA Mobile (or any KHQR banking app), scan the QR code, and confirm $2.00 USD to SdabNovel.";
    }
  }
}
function buildClaimForm(order){
  const wrap=document.createElement("div");wrap.className="pass-claim-box";
  if(order.reviewStatus==="submitted"){
    const p=document.createElement("p");p.className="pass-claim-submitted";
    p.textContent="Transaction reference "+order.transactionRef+" submitted — awaiting merchant verification. Do not pay again.";
    wrap.append(p);
    return wrap;
  }
  const form=document.createElement("form");form.className="pass-claim-form";form.id="passClaimForm";
  const label=document.createElement("label");label.htmlFor="passClaimInput";
  label.textContent=order.reviewStatus==="rejected"?"Reference rejected. Contact support if you paid, or enter a corrected ABA transaction reference:":"Already paid? Submit your ABA transaction reference so staff can verify your original order:";
  const row=document.createElement("div");row.className="pass-claim-row";
  const input=document.createElement("input");input.id="passClaimInput";input.type="text";input.name="transactionRef";
  input.placeholder="ABA transaction reference";input.autocomplete="off";input.required=true;
  input.minLength=4;input.maxLength=160;input.pattern="[A-Za-z0-9_.:\\-]{4,160}";
  input.value=passState.claimDraft;
  input.addEventListener("input",()=>{passState.claimDraft=input.value;});
  const btn=document.createElement("button");btn.type="submit";btn.className="pass-secondary-btn";
  btn.textContent=passState.claimBusy?"Submitting…":"Submit reference";btn.disabled=passState.claimBusy;
  row.append(input,btn);
  form.append(label,row);
  form.addEventListener("submit",async e=>{
    e.preventDefault();
    const ref=input.value.trim();
    if(!ref)return;
    passState.claimBusy=true;btn.disabled=true;btn.textContent="Submitting…";
    try{
      await backend.claimSubscriptionOrder(order.id,ref);
      passState.claimDraft="";
      await refreshSubscription({silent:false});
      announcePass("Transaction reference submitted for review.");
    }catch(error){
      announcePass(error.message);
      btn.disabled=false;btn.textContent="Submit reference";
    }finally{passState.claimBusy=false;}
  });
  wrap.append(form);
  const help=document.createElement("p");help.className="pass-claim-help";
  help.append(document.createTextNode("Need help? "),passLink("/support","Contact support"),document.createTextNode(" · "),passLink("/refund","Refund Policy"));
  wrap.append(help);
  return wrap;
}
function renderPassDialog(opts={}){
  if(!passSheet||!passBody)return;
  const plan=getPassPlan();
  const sub=subscriptionData?.subscription||{status:"none",active:false,expiresAt:null};
  const paymentMode=subscriptionData?.paymentMode||walletData?.paymentMode||"disabled";
  const paymentsEnabled=subscriptionData?.paymentsEnabled??(paymentMode!=="disabled");
  const eligibleBooks=getEligibleBooks();
  const summary=getEligibilitySummary();
  if(passState.step===1){
    clearPassTimers();
    const pendingOrder=getLatestPendingPassOrder();
    const key="step1|"+(backend.user?backend.user.id:"guest")+"|"+paymentMode+"|"+sub.status+"|"+(sub.expiresAt||0)+"|"+(pendingOrder?.id||"")+"|"+eligibleBooks.length;
    if(key===passState.lastRenderKey&&!opts.force)return;
    passState.lastRenderKey=key;
    passStepPill.textContent="Step 1 of 2";
    passDialogTitle.textContent=plan.name;
    announcePass(sub.active?"Monthly Pass active until "+formatPassDate(sub.expiresAt):"$"+plan.priceUsd+" "+plan.currency+" per month · Manual renewal");
    passBody.replaceChildren();
    const priceBanner=document.createElement("div");priceBanner.className="pass-plan-banner";
    const priceMain=document.createElement("div");priceMain.className="pass-plan-price";
    const amountStrong=document.createElement("strong");amountStrong.textContent="$"+plan.priceUsd+" "+plan.currency;
    const perSpan=document.createElement("span");perSpan.textContent="/ month";
    priceMain.append(amountStrong,perSpan);
    const statusPill=document.createElement("span");
    statusPill.className="pass-status-pill"+(sub.active?" is-active":sub.status==="expired"?" is-expired":sub.status==="revoked"?" is-revoked":"");
    statusPill.textContent=sub.active?"Active":sub.status==="expired"?"Expired":sub.status==="revoked"?"Revoked":"1-month pass";
    priceBanner.append(priceMain,statusPill);
    passBody.append(priceBanner);
    if(sub.active&&sub.expiresAt){
      const statusBox=document.createElement("div");statusBox.className="pass-info-box is-active";
      statusBox.textContent="Current pass is active until "+formatPassDate(sub.expiresAt)+". Renewing now extends your access by 1 calendar month from that end date.";
      passBody.append(statusBox);
    }else if(sub.status==="expired"&&sub.expiresAt){
      const statusBox=document.createElement("div");statusBox.className="pass-info-box is-expired";
      statusBox.textContent="Your previous pass expired on "+formatPassDate(sub.expiresAt)+". Subscribe again to restore access for 1 calendar month.";
      passBody.append(statusBox);
    }
    const incSec=document.createElement("section");incSec.className="pass-section";incSec.setAttribute("aria-label","Included content");
    const incHead=document.createElement("h3");incHead.textContent="What this pass includes";
    const incSum=document.createElement("p");incSum.className="pass-section-sub";
    incSum.textContent=summary?.summaryText||"Unlocks all playable books and chapters while active. Free chapters always stay free.";
    incSec.append(incHead,incSum);
    const list=document.createElement("ul");list.className="pass-eligible-list";
    if(eligibleBooks.length){
      for(const eb of eligibleBooks){
        const li=document.createElement("li");
        const name=document.createElement("strong");name.textContent=eb.title;
        const meta=document.createElement("span");
        const parts=[eb.chapterCount+" chapter"+(eb.chapterCount===1?"":"s")];
        if(eb.paidChapterCount>0)parts.push(eb.paidChapterCount+" paid");
        if(eb.freeChapterCount>0)parts.push(eb.freeChapterCount+" free");
        const coinParts=[];
        if(eb.bookPrice)coinParts.push("whole novel "+eb.bookPrice+" coins");
        if(eb.paidChapterCount>0){
          if(eb.minPaidChapterPrice!=null&&eb.maxPaidChapterPrice!=null&&eb.minPaidChapterPrice!==eb.maxPaidChapterPrice)coinParts.push("chapters "+eb.minPaidChapterPrice+"–"+eb.maxPaidChapterPrice+" coins");
          else if(eb.minPaidChapterPrice!=null)coinParts.push("paid chapters "+eb.minPaidChapterPrice+" coins");
          else coinParts.push("paid chapters");
        }
        if(coinParts.length)parts.push("permanent coin option: "+coinParts.join(" / "));
        meta.textContent=parts.join(" · ");
        li.append(name,meta);list.append(li);
      }
    }else{
      const li=document.createElement("li");
      const name=document.createElement("strong");name.textContent="All playable catalog titles";
      const meta=document.createElement("span");meta.textContent="Includes every book with playable chapters";
      li.append(name,meta);list.append(li);
    }
    incSec.append(list);
    passBody.append(incSec);
    const termsBox=document.createElement("section");termsBox.className="pass-terms-box";termsBox.setAttribute("aria-label","Renewal terms");
    const termsTitle=document.createElement("h3");termsTitle.textContent="Manual renewal terms";
    const termsCopy=document.createElement("p");
    termsCopy.textContent=plan.renewalNote||"This pass does not auto-renew. Your access lasts 1 calendar month from verified payment and expires unless you pay again.";
    termsBox.append(termsTitle,termsCopy);
    if(plan.refundPolicy?.summary){
      const refundCopy=document.createElement("p");refundCopy.className="pass-refund-note";
      refundCopy.textContent=plan.refundPolicy.summary;
      termsBox.append(refundCopy);
    }
    appendPassLegalLinks(termsBox);
    passBody.append(termsBox);
    const summaryBox=document.createElement("dl");summaryBox.className="pass-summary-grid";
    const rows=[
      ["Plan",plan.name+" (1 month)"],
      ["Payment method",paymentMode==="sandbox"?"ABA KHQR / PayWay (Sandbox)":"ABA KHQR / PayWay"],
      ["Total due","$"+plan.priceUsd+" "+plan.currency]
    ];
    for(const [k,v] of rows){
      const dt=document.createElement("dt");dt.textContent=k;
      const dd=document.createElement("dd");dd.textContent=v;
      summaryBox.append(dt,dd);
    }
    passBody.append(summaryBox);
    if(pendingOrder){
      const pendingBox=document.createElement("div");pendingBox.className="pass-pending-notice";
      const p=document.createElement("p");
      p.textContent="You have an existing pending checkout order ("+pendingOrder.id.slice(0,8)+"…). Check it before paying again.";
      const resumeBtn=document.createElement("button");resumeBtn.type="button";resumeBtn.className="pass-secondary-btn";
      resumeBtn.textContent="View pending order";
      resumeBtn.addEventListener("click",()=>{
        passState.orderId=pendingOrder.id;
        passState.orderSnapshot=pendingOrder;
        passState.error="";
        passState.settledSuccess=false;
        passState.step=2;
        renderPassDialog({force:true,moveFocus:true});
      });
      pendingBox.append(p,resumeBtn);
      passBody.append(pendingBox);
    }
    const actions=document.createElement("div");actions.className="pass-actions";
    if(!backend.user){
      const signBtn=document.createElement("button");signBtn.type="button";signBtn.className="pass-primary-btn";
      signBtn.textContent="Sign in to subscribe · $"+plan.priceUsd+" "+plan.currency;
      signBtn.addEventListener("click",()=>{
        passSheet.__opener=null;
        closeSheet(passSheet);
        setView("profile");
        requestAnimationFrame(()=>document.getElementById("signinEmail")?.focus({preventScroll:true}));
      });
      actions.append(signBtn);
    }else if(!paymentsEnabled){
      const disabledBtn=document.createElement("button");disabledBtn.type="button";disabledBtn.className="pass-primary-btn";
      disabledBtn.disabled=true;disabledBtn.textContent="Payments unavailable";
      const note=document.createElement("p");note.className="pass-muted-note";
      note.textContent="Online payments are not configured yet. Coin balances and free chapters remain available.";
      actions.append(disabledBtn,note);
    }else{
      const payBtn=document.createElement("button");payBtn.type="button";payBtn.className="pass-primary-btn";
      payBtn.textContent=sub.active?"Continue to renew · $"+plan.priceUsd+" "+plan.currency:"Continue to ABA PayWay · $"+plan.priceUsd+" "+plan.currency;
      payBtn.addEventListener("click",()=>void startPassCheckout());
      actions.append(payBtn);
    }
    passBody.append(actions);
    if(opts.moveFocus)requestAnimationFrame(()=>passDialogTitle.focus({preventScroll:true}));
    return;
  }

  // Step 2: ABA PayWay QR & settlement states
  const order=getCurrentPassOrder();
  const phase=getPassStep2Phase(order);
  const effQr=getOrderEffectiveQrStatus(order);
  const renderKey=["step2",phase,order?.id||"none",order?.status||"",effQr||"",order?.reviewStatus||"",order?.qrImage?"qr":"noqr",order?.checkoutUrl||"",paymentMode,passState.error,sub.active?1:0,sub.expiresAt||0,passState.orderBusy?1:0,passState.settleBusy?1:0,passState.claimBusy?1:0].join("|");
  if(renderKey===passState.lastRenderKey&&!opts.force){
    updatePassStep2LiveFields(order);
    return;
  }
  const activeTag=document.activeElement?.tagName;
  const keepInputFocus=passSheet.contains(document.activeElement)&&(activeTag==="INPUT"||activeTag==="TEXTAREA");
  const activeInputId=keepInputFocus?document.activeElement.id:"";
  passState.lastRenderKey=renderKey;
  passStepPill.textContent="Step 2 of 2";
  passDialogTitle.textContent="ABA PayWay Checkout";
  clearPassTimers();
  passBody.replaceChildren();

  // Top nav back to Step 1 (unless success or in-flight request)
  if(phase!=="success"){
    const navRow=document.createElement("div");navRow.className="pass-step2-nav";
    const backBtn=document.createElement("button");backBtn.type="button";backBtn.className="pass-back-btn";
    backBtn.textContent="← Back to plan";
    backBtn.disabled=phase==="loading"||passState.settleBusy;
    backBtn.addEventListener("click",()=>{
      passState.step=1;passState.error="";
      renderPassDialog({force:true,moveFocus:true});
    });
    navRow.append(backBtn);
    passBody.append(navRow);
  }

  // Merchant, Amount, Currency header card (explicitly required on Step 2)
  const merchantName=order?.merchantName||plan.merchantName||"SdabNovel";
  const amountUsd=((order?.amountCents??plan.amountCents)/100).toFixed(2);
  const currency=order?.currency||plan.currency||"USD";
  const merchantCard=document.createElement("div");merchantCard.className="pass-merchant-card";
  const mCol=document.createElement("div");
  const mLabel=document.createElement("small");mLabel.textContent="Merchant";
  const mVal=document.createElement("strong");mVal.textContent=merchantName;
  mCol.append(mLabel,mVal);
  const aCol=document.createElement("div");aCol.className="pass-merchant-amount";
  const aLabel=document.createElement("small");aLabel.textContent="Amount ("+currency+")";
  const aVal=document.createElement("strong");aVal.textContent="$"+amountUsd+" "+currency;
  aCol.append(aLabel,aVal);
  merchantCard.append(mCol,aCol);
  passBody.append(merchantCard);

  if(phase==="loading"){
    announcePass("Creating ABA PayWay checkout for $"+amountUsd+" "+currency+".");
    const box=document.createElement("div");box.className="pass-state-box";
    const spin=document.createElement("span");spin.className="pass-spinner";spin.setAttribute("aria-hidden","true");
    const p=document.createElement("strong");p.textContent="Creating your ABA PayWay QR…";
    const small=document.createElement("p");small.textContent="Generating a unique $"+amountUsd+" "+currency+" checkout for "+merchantName+".";
    box.append(spin,p,small);
    passBody.append(box);
  }else if(phase==="success"){
    const endMs=sub.expiresAt||order?.periodEnd||null;
    const endLabel=endMs?formatPassDate(endMs):"1 calendar month";
    announcePass("Payment confirmed. Monthly Pass active until "+endLabel+".");
    const box=document.createElement("div");box.className="pass-state-box is-success";
    const title=document.createElement("strong");title.textContent="Monthly Pass active";
    const endText=document.createElement("p");endText.className="pass-success-date";
    endText.textContent="Access active until "+endLabel;
    const note=document.createElement("p");
    note.textContent="Manual renewal: your pass will expire on this date unless you renew. All playable chapters are now unlocked.";
    const doneBtn=document.createElement("button");doneBtn.type="button";doneBtn.className="pass-primary-btn";
    doneBtn.textContent="Done";
    doneBtn.addEventListener("click",()=>closePassDialog());
    box.append(title,endText,note,doneBtn);
    passBody.append(box);
  }else if(phase==="verifying"){
    announcePass("Payment approved. Verifying settlement with ABA PayWay.");
    const box=document.createElement("div");box.className="pass-state-box is-verifying";
    const spin=document.createElement("span");spin.className="pass-spinner";spin.setAttribute("aria-hidden","true");
    const title=document.createElement("strong");title.textContent="Verifying payment…";
    const note=document.createElement("p");
    note.textContent="Your checkout was approved and is awaiting verified settlement. Please wait — do not pay a second time.";
    const checkBtn=document.createElement("button");checkBtn.type="button";checkBtn.className="pass-secondary-btn";
    checkBtn.textContent="Check payment status";
    checkBtn.addEventListener("click",()=>void refreshSubscription({silent:false}));
    box.append(spin,title,note,checkBtn);
    passBody.append(box);
    if(order)passBody.append(buildClaimForm(order));
  }else if(phase==="expired"){
    announcePass("QR expired. Check your original order or submit your transaction reference before paying again.");
    const box=document.createElement("div");box.className="pass-state-box is-expired";
    const title=document.createElement("strong");title.textContent="This QR code has expired";
    const guide=document.createElement("p");
    guide.textContent="Before paying again, check whether your payment went through in ABA Mobile so you are not charged twice.";
    const checkBtn=document.createElement("button");checkBtn.type="button";checkBtn.className="pass-primary-btn";
    checkBtn.textContent="Check original order";
    checkBtn.addEventListener("click",()=>void refreshSubscription({silent:false}));
    const supportNote=document.createElement("p");supportNote.className="pass-support-note";
    supportNote.append(
      document.createTextNode("If funds were deducted, submit your ABA transaction reference below or "),
      passLink("/support","contact support"),
      document.createTextNode(" with Order ID: "+order.id)
    );
    box.append(title,guide,checkBtn,supportNote);
    passBody.append(box);
    passBody.append(buildClaimForm(order));
    const retryWrap=document.createElement("div");retryWrap.className="pass-retry-wrap";
    const retryHint=document.createElement("small");retryHint.textContent="Did not complete payment on the expired QR?";
    const retryBtn=document.createElement("button");retryBtn.type="button";retryBtn.className="pass-secondary-btn";
    retryBtn.textContent="Create new QR · $"+amountUsd+" "+currency;
    retryBtn.addEventListener("click",()=>void startPassCheckout());
    retryWrap.append(retryHint,retryBtn);
    passBody.append(retryWrap);
  }else if(phase==="error"){
    const errMsg=passState.error||(effQr==="failed"?"Could not generate an ABA PayWay QR code.":"Checkout failed.");
    announcePass("Error: "+errMsg);
    const box=document.createElement("div");box.className="pass-state-box is-error";
    const title=document.createElement("strong");title.textContent="Payment checkout error";
    const msg=document.createElement("p");msg.textContent=errMsg;
    const guide=document.createElement("p");guide.className="pass-support-note";
    if(order){
      guide.append(
        document.createTextNode("Check your original order ("+order.id+") or "),
        passLink("/support","contact support"),
        document.createTextNode(" if you already paid before trying again.")
      );
    }else{
      guide.append(
        document.createTextNode("No payment was charged. You can try again or "),
        passLink("/support","contact support"),
        document.createTextNode(" if needed.")
      );
    }
    const row=document.createElement("div");row.className="pass-error-actions";
    const retryBtn=document.createElement("button");retryBtn.type="button";retryBtn.className="pass-primary-btn";
    retryBtn.textContent="Try again";
    retryBtn.addEventListener("click",()=>void startPassCheckout());
    row.append(retryBtn);
    if(order){
      const checkBtn=document.createElement("button");checkBtn.type="button";checkBtn.className="pass-secondary-btn";
      checkBtn.textContent="Check order status";
      checkBtn.addEventListener("click",()=>{passState.error="";void refreshSubscription({silent:false});});
      row.append(checkBtn);
    }
    box.append(title,msg,guide,row);
    passBody.append(box);
    if(order)passBody.append(buildClaimForm(order));
  }else{
    // awaiting payment
    announcePass("ABA PayWay checkout ready for "+merchantName+", $"+amountUsd+" "+currency+".");
    const qrCard=document.createElement("div");qrCard.className="pass-qr-card";
    const badge=document.createElement("span");badge.className="pass-qr-status";badge.id="passStep2StatusBadge";
    qrCard.append(badge);
    if(order.qrImage){
      const img=document.createElement("img");img.className="pass-qr-img";img.src=order.qrImage;
      img.width=240;img.height=240;img.alt="ABA PayWay KHQR for "+merchantName+" Monthly Pass ($"+amountUsd+" "+currency+")";
      qrCard.append(img);
    }
    if(Number.isFinite(order.expiresAt)){
      const cd=document.createElement("p");cd.className="pass-countdown";cd.id="passStep2Countdown";
      qrCard.append(cd);
      passState.countdownTimer=setInterval(()=>{
        if(!passSheet.open||passState.step!==2){clearPassTimers();return;}
        const current=getCurrentPassOrder();
        if(!current)return;
        updatePassStep2LiveFields(current);
        if(Number.isFinite(current.expiresAt)&&current.expiresAt<=Date.now()&&current.status==="pending"){
          clearPassTimers();
          renderPassDialog({force:true});
        }
      },1000);
    }
    const inst=document.createElement("p");inst.className="pass-scan-inst";inst.id="passStep2Subnote";
    inst.textContent=order.channel==="payway-manual"
      ?"Open the ABA PayWay link below, pay exactly $"+amountUsd+" "+currency+" to "+merchantName+", then submit your transaction reference."
      :"Open ABA Mobile (or any KHQR banking app), scan this QR code, and confirm $"+amountUsd+" "+currency+" to "+merchantName+".";
    qrCard.append(inst);
    if(order.checkoutUrl){
      const link=document.createElement("a");link.className="pass-checkout-link";
      link.href=order.checkoutUrl;link.target="_blank";link.rel="noopener noreferrer";
      link.textContent=order.channel==="payway-manual"?"Pay $"+amountUsd+" "+currency+" via ABA PayWay":"Open in ABA PayWay";
      qrCard.append(link);
    }
    passBody.append(qrCard);
    updatePassStep2LiveFields(order);

    if(paymentMode==="sandbox"){
      const sbBox=document.createElement("div");sbBox.className="pass-sandbox-box";
      const sbTag=document.createElement("small");sbTag.textContent="Sandbox / Dev mode";
      const sbBtn=document.createElement("button");sbBtn.type="button";sbBtn.className="pass-sandbox-btn";sbBtn.id="passSandboxSettle";
      sbBtn.textContent="Simulate sandbox payment";
      sbBtn.addEventListener("click",()=>void simulateSandboxPassPayment(order.id));
      sbBox.append(sbTag,sbBtn);
      passBody.append(sbBox);
    }

    const foot=document.createElement("div");foot.className="pass-step2-foot";
    const refreshBtn=document.createElement("button");refreshBtn.type="button";refreshBtn.className="pass-secondary-btn";
    refreshBtn.textContent="Check payment status";
    refreshBtn.addEventListener("click",()=>void refreshSubscription({silent:false}));
    foot.append(refreshBtn);
    passBody.append(foot);

    if(order.channel==="payway-manual"){
      passBody.append(buildClaimForm(order));
    }
  }

  if(keepInputFocus&&activeInputId){
    const restore=document.getElementById(activeInputId);
    if(restore)restore.focus({preventScroll:true});
  }else if(opts.moveFocus){
    requestAnimationFrame(()=>passDialogTitle.focus({preventScroll:true}));
  }
}

async function refreshSubscription({silent=true}={}){
  const req=++passRequestSeq;
  try{
    const data=await backend.getSubscription();
    if(req!==passRequestSeq)return data;
    const wasActive=!!subscriptionData?.subscription?.active;
    const prevOrder=getCurrentPassOrder();
    const wasPaid=prevOrder?.status==="paid";
    subscriptionData=data;
    if(passState.orderId){
      const latest=data.orders?.find(o=>o.id===passState.orderId);
      if(latest)passState.orderSnapshot=latest;
    }
    const nowOrder=getCurrentPassOrder();
    if(nowOrder?.status==="paid"&&!wasPaid){
      passState.settledSuccess=true;
    }
    paintProfilePass();
    if((!wasActive&&data.subscription?.active)||(nowOrder?.status==="paid"&&!wasPaid)){
      refreshOpenContentPassUI();
    }
    if(passSheet.open){
      renderPassDialog({force:false});
    }
    return data;
  }catch(error){
    if(!silent&&passSheet.open){
      announcePass(error.message||"Could not refresh pass status.");
    }
    throw error;
  }
}

async function startPassCheckout(){
  if(!backend.user||passState.orderBusy)return;
  passState.step=2;
  passState.orderBusy=true;
  passState.error="";
  passState.settledSuccess=false;
  passState.claimDraft="";
  passState.orderId=null;
  passState.orderSnapshot=null;
  renderPassDialog({force:true,moveFocus:true});
  try{
    const res=await backend.createSubscriptionOrder();
    const orderId=res.orderId||res.id;
    passState.orderId=orderId;
    passState.orderSnapshot={...res,id:orderId,created:res.created||Date.now()};
    passState.orderBusy=false;
    await refreshSubscription({silent:true}).catch(()=>{});
    renderPassDialog({force:true,moveFocus:false});
  }catch(error){
    passState.orderBusy=false;
    passState.error=error.message||"Could not start ABA PayWay checkout.";
    renderPassDialog({force:true,moveFocus:false});
  }
}

async function simulateSandboxPassPayment(orderId){
  if(!orderId||passState.settleBusy)return;
  passState.settleBusy=true;
  passState.error="";
  renderPassDialog({force:true,moveFocus:false});
  try{
    const res=await backend.sandboxSettleSubscriptionOrder(orderId);
    passState.settleBusy=false;
    passState.settledSuccess=true;
    if(res?.order)passState.orderSnapshot={...res.order,id:res.order.id||orderId};
    if(res?.subscription&&subscriptionData){
      subscriptionData={...subscriptionData,subscription:res.subscription};
    }
    await refreshSubscription({silent:true}).catch(()=>{});
    refreshOpenContentPassUI();
    renderPassDialog({force:true,moveFocus:true});
  }catch(error){
    passState.settleBusy=false;
    passState.error=error.message||"Sandbox payment could not be completed.";
    renderPassDialog({force:true,moveFocus:false});
  }
}

function openPassDialog({opener}={}){
  passState.step=1;
  passState.error="";
  passState.orderBusy=false;
  passState.settleBusy=false;
  passState.settledSuccess=false;
  passState.lastRenderKey="";
  openSheet(passSheet,opener||document.activeElement);
  renderPassDialog({force:true,moveFocus:true});
  void refreshSubscription({silent:true}).catch(()=>{});
}

function closePassDialog(){
  clearPassTimers();
  animateClose(passSheet);
}

profilePassBtn?.addEventListener("click",()=>openPassDialog({opener:profilePassBtn}));
passClose?.addEventListener("click",closePassDialog);
passSheet?.addEventListener("cancel",e=>{e.preventDefault();closePassDialog();});
passSheet?.addEventListener("click",e=>{if(e.target===passSheet)closePassDialog();});
passSheet?.addEventListener("close",()=>{clearPassTimers();passState.lastRenderKey="";});
passSheet?.addEventListener("keydown",e=>{
  if(e.key!=="Tab")return;
  const focusables=[...passSheet.querySelectorAll('button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')].filter(el=>el.offsetParent!==null&&!el.closest("[hidden]"));
  if(!focusables.length)return;
  const first=focusables[0],last=focusables[focusables.length-1];
  if(e.shiftKey&&(document.activeElement===first||!passSheet.contains(document.activeElement))){
    e.preventDefault();last.focus();
  }else if(!e.shiftKey&&document.activeElement===last){
    e.preventDefault();first.focus();
  }
});

// Background polling for pending pass QR / sandbox checkouts — never steals focus or interrupts inputs.
setInterval(async ()=>{
  const mode=subscriptionData?.paymentMode;
  if(!backend.user||passPollBusy||passState.orderBusy||passState.settleBusy||passState.claimBusy)return;
  if(!["payway-qr","sandbox"].includes(mode))return;
  const hasPending=getPassOrders().some(o=>o.status==="pending"&&o.qrStatus!=="failed"&&Date.now()-o.created<86400000);
  if(!hasPending)return;
  if(document.activeElement?.id==="passClaimInput")return;
  if(!passSheet.open&&document.hidden)return;
  passPollBusy=true;
  try{await refreshSubscription({silent:true});}catch{}finally{passPollBusy=false;}
},3000);

void refreshSubscription({silent:true}).catch(()=>{});

/* ---------- boot ---------- */
watchImages();
buildGenreTabs();
renderGrid();
buildShelves();
buildDiscovery();
buildFeatured();
renderTrend();
renderHomeRows();
restorePlayer();
const bootView = new URLSearchParams(location.search).get("view");
setView(VIEW_TITLES.hasOwnProperty(bootView) ? bootView : "home");
booted = true;
syncViewUrl(currentView, true);
// deep link: ?book=slug opens that details sheet once; the URL is cleaned
// before the sheet pushes its own history entry, so back → clean home
const deepBook = new URLSearchParams(location.search).get("book");
if (deepBook && bySlug[deepBook]){
  const u = new URL(location.href);
  u.searchParams.delete("book");
  history.replaceState(history.state, "", u.pathname + (u.search ? u.search : "") + u.hash);
  openDrawer(bySlug[deepBook]);
}
// one orchestrated entrance: shelf, then the genre picker (rAF is paused in hidden tabs)
if (document.hidden) themeRoot.classList.add("boot-in");
else requestAnimationFrame(() => requestAnimationFrame(() => themeRoot.classList.add("boot-in")));

/* ---------- installable app: offline shell ---------- */
if ("serviceWorker" in navigator && location.protocol.startsWith("http")){
  /* the shell itself loads fresh (see sw.js), so nothing here reloads the page:
     a reload fired from a worker taking over lands in the middle of whatever the
     user is doing and reads as the app blinking out */
  const registerWorker=()=>navigator.serviceWorker.register("sw.js").catch(()=>{});
  if(document.readyState==="complete")registerWorker();else addEventListener("load",registerWorker);
  /* an installed reading app should not lose its shelf to storage pressure */
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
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
if (freshRail) enableDragScroll(freshRail);
enableDragScroll(genreRail);

/* ?player opens the player straight away, used for layout screenshots */
if (new URLSearchParams(location.search).has("player")){
  window.__playerShot = 1;
  setTimeout(() => {
    try { startPlayback("lantern-at-dawn", 1, true); } catch (e) {}
    setTimeout(() => { try { openNp(); } catch (e) {} }, 250);
  }, 350);
}

/* ?fps puts a small live badge in the corner: build token and the page's own
   frame cadence (avg fps and worst gap over each half second), so a phone can
   report what it is actually running. Kept in step with CACHE in sw.js. */
if (new URLSearchParams(location.search).has("fps")){
  const badge = document.createElement("div");
  badge.style.cssText = "position:fixed;left:10px;bottom:10px;z-index:2147483647;padding:6px 10px;border-radius:10px;background:rgba(0,0,0,.78);color:#f5c84b;font:700 13px/1.3 ui-monospace,SFMono-Regular,Menlo,monospace;pointer-events:none;white-space:pre;letter-spacing:.02em";
  document.body.appendChild(badge);
  let n = 0, t0 = performance.now(), last = t0, gapMax = 0;
  const loop = now => {
    n++;
    const gap = now - last;
    last = now;
    if (gap > gapMax) gapMax = gap;
    if (now - t0 >= 500){
      const fps = Math.round(n * 1000 / (now - t0));
      badge.textContent = APP_VERSION + " · " + fps + " fps · worst " + Math.round(gapMax) + "ms";
      n = 0; t0 = now; gapMax = 0;
    }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}
