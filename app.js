import { createClient } from "./api-client.mjs";
import { initI18n, setStorageAdapter, t, tText, plural, pluralText, setLanguage, getLanguage, formatDate, formatDateTime, formatCurrency, LANG_STORAGE_KEY, LANG_EVENT, syncAccountLanguage, onLanguageChange } from "./i18n/index.mjs";
const APP_VERSION = "v317";
const backend = await createClient({ progressive: true });
const appStorage = backend.storage;
setStorageAdapter(appStorage);
await initI18n({ storage: appStorage });
let accountLangSyncedFor = null;
function syncAccountLanguageOnSession(){
  if (!backend.user) return;
  const uid = backend.user.id ?? backend.user.email ?? "user";
  if (accountLangSyncedFor === uid) return;
  accountLangSyncedFor = uid;
  let savedAccountLang = null;
  try { savedAccountLang = appStorage.getItem(LANG_STORAGE_KEY); } catch {}
  if (savedAccountLang === "en" || savedAccountLang === "km"){
    if (savedAccountLang !== getLanguage()){
      try { setLanguage(savedAccountLang, { persist: false, source: "account" }); } catch {}
    }
    try { if (localStorage.getItem(LANG_STORAGE_KEY) !== savedAccountLang) localStorage.setItem(LANG_STORAGE_KEY, savedAccountLang); } catch {}
  } else {
    /* Existing signed-in reader with no saved language: persist the resolved
       default to account state so it follows them across devices. */
    try { appStorage.setItem(LANG_STORAGE_KEY, getLanguage()); } catch {}
    try { if (localStorage.getItem(LANG_STORAGE_KEY) !== getLanguage()) localStorage.setItem(LANG_STORAGE_KEY, getLanguage()); } catch {}
  }
}
let catalogAppliedVersion = -1;
let sessionAppliedKey = "";
let profileRetryBusy = false, homeRetryBusy = false, libRetryBusy = false;
let homeFallbackRendered = false;
let pendingDeepBook = null, deepBookOpened = false;
let pendingAuthReturn = null, pendingAuthWaiter = null;
let audioBuffering = false;
let profilePassError = null, subscriptionFlight = null;
let commentErrors = new Set(), commentPromises = new Map(), commentTokenSeq = 0;
const backendBooks = new Map();
const chapterMedia = slug => Array.isArray(backendBooks.get(slug)?.chapters) ? backendBooks.get(slug).chapters : [];
const escapeHTML = value => String(value).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
function rebuildBySlug(){
  for (const key of Object.keys(bySlug)) delete bySlug[key];
  for (const b of books) bySlug[b.slug] = b;
  if (typeof currentBook !== "undefined" && currentBook){
    currentBook = bySlug[currentBook.slug] || currentBook;
  }
}
function mergeCatalogIntoBooks(list){
  backendBooks.clear();
  for (const entry of Array.isArray(list) ? list : []){
    if (!entry || typeof entry !== "object" || typeof entry.slug !== "string") continue;
    const chapters = Array.isArray(entry.chapters) ? entry.chapters : [];
    backendBooks.set(entry.slug, entry);
    const item = {
      slug: entry.slug, t: entry.t, a: entry.a,
      tags: Array.isArray(entry.tags) ? entry.tags : [],
      c: entry.c,
      mins: chapters.reduce((n, c) => n + (Number(c && c.duration) || 0), 0) / 60,
      titleKm: entry.titleKm || "",
      descriptionKm: entry.descriptionKm || "",
      synopsisKm: entry.synopsisKm || "",
      tagsKm: Array.isArray(entry.tagsKm) ? entry.tagsKm : [],
      description: entry.description || ""
    };
    const index = books.findIndex(b => b.slug === entry.slug);
    if (index < 0) books.unshift(item);
    else if (chapters.length || entry.coverUrl) books[index] = item;
  }
  rebuildBySlug();
}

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

for (const entry of (Array.isArray(backend.books) ? backend.books : [])) {
  const chapters = Array.isArray(entry.chapters) ? entry.chapters : [];
  backendBooks.set(entry.slug, entry);
  const item={slug:entry.slug,t:entry.t,a:entry.a,tags:entry.tags,c:entry.c,mins:chapters.reduce((n,c)=>n+c.duration,0)/60,titleKm:entry.titleKm||"",descriptionKm:entry.descriptionKm||"",synopsisKm:entry.synopsisKm||"",tagsKm:Array.isArray(entry.tagsKm)?entry.tagsKm:[],description:entry.description||""};
  const index=books.findIndex(b=>b.slug===entry.slug);
  if(index<0)books.unshift(item);else if(chapters.length||entry.coverUrl)books[index]=item;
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
  return actual.length?actual.map(c=>chapterTitleText(c.title,c.titleKm)):[T("book.notYetAvailable",undefined,"Not yet available")];
}

/* ---------- localization helpers ---------- */
const isKm = () => getLanguage() === "km";
const T = (key, params, fallback) => tText(key, params, fallback === undefined ? undefined : { fallback });
const TH = (key, params, fallback) => t(key, params, fallback === undefined ? undefined : { fallback });
const TN = (key, count, params, one, other) => {
  const swap = s => s.replace(/\{(\w+)\}/g, (m, k) => k === "count" ? String(count) : (params && params[k] !== undefined ? String(params[k]) : m));
  return pluralText(key, count, params, { fallback: swap(count === 1 ? one : other) });
};
function chapterTitleText(en, km){
  return isKm() && km ? km : (en || km || "");
}
function bookTitle(b){
  if (!b) return "";
  return isKm() && b.titleKm ? b.titleKm : b.t;
}
function bookAuthorSubtitle(title, author){
  return T("book.byAuthor", { title, author }, `${title} by ${author}`);
}
function uiGenreLabel(tag){
  if (!isKm()) return tag;
  return genreI18nLabel(tag);
}
const GENRE_KEY_BY_TAG = {};
function genreSlugKey(tag){
  const words = String(tag || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().split(" ");
  return words.filter(Boolean).map((w, i) => i ? w.charAt(0).toUpperCase() + w.slice(1) : w).join("");
}
function genreI18nLabel(tag){
  const label = String(tag || "");
  const slug = genreSlugKey(label);
  if (!slug) return label;
  const key = GENRE_KEY_BY_TAG[label] || ("genres.tag." + slug);
  return T(key, undefined, label);
}
function displayTags(b){
  if (!b) return [];
  if (isKm()){
    if (Array.isArray(b.tagsKm) && b.tagsKm.length) return b.tagsKm;
    return (b.tags || []).map(uiGenreLabel);
  }
  return b.tags || [];
}
function bookDescription(slug){
  const b = bySlug[slug] || backendBooks.get(slug);
  const en = backendBooks.get(slug)?.description || synopses[slug] || "";
  if (isKm()){
    const km = b?.synopsisKm || b?.descriptionKm || "";
    if (km) return km;
  }
  return en;
}
function bookFallbackSynopsis(b){
  if (isKm() && (b.synopsisKm || b.descriptionKm)) return b.synopsisKm || b.descriptionKm;
  return T("book.generatedSynopsis", { genres: displayTags(b).join(" / "), author: b.a }, `A ${b.tags.join(" / ")} book by ${b.a}. A full synopsis has not been added.`);
}
function chapterLabel(c){
  if (!c) return "";
  return chapterTitleText(c.t ?? c.title ?? "", c.titleKm);
}
let langQuiet = false;
function openDetailsAria(title, author, extra){
  return T("book.openDetailsAria", { title, author }, `${title} by ${author} — open details`) + (extra || "");
}
function savedAria(on){
  return on ? T("book.removeFromLibrary", undefined, "Remove from library") : T("book.saveToLibrary", undefined, "Save to library");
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
function refreshSavedFromStorage(){
  const fresh = readSaved();
  savedSlugs.clear();
  for (const slug of fresh) savedSlugs.add(slug);
}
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
    if (document.documentElement.dataset.sdabAuthReady === "1") syncTurnstileTheme();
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
function viewTitle(name){
  if (name === "home") return T("nav.home", undefined, "Home");
  if (name === "library") return T("nav.library", undefined, "Library");
  if (name === "community") return T("nav.community", undefined, "Community");
  if (name === "profile") return T("nav.profile", undefined, "Profile");
  return "";
}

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
  // native showModal can focus its first control and scroll the document
  // before the scroll lock is applied, so remember the page position first
  const beforeScroll = window.scrollY;
  if (!dialog.open){
    if (dialog !== np){
      dialog.__opener = opener instanceof HTMLElement ? opener : (document.activeElement instanceof HTMLElement ? document.activeElement : null);
    }
    // the player lives outside the modal layer: it has to rest as the mini
    // player while the page underneath stays interactive
    if (dialog === np) dialog.show(); else dialog.showModal();
  }
  if (!root.classList.contains("has-modal")){
    scrollLockY = beforeScroll;
    root.classList.add("has-modal");
    if (window.scrollY !== beforeScroll) window.scrollTo(0, beforeScroll);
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
  barTitle.textContent = viewTitle(name);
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
  if (name === "profile"){ paintLibUser(); showAuthError(signinError, null); paintProfileGate(); }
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
  if (ptrLabel) ptrLabel.textContent = T("home.pullToRefresh", undefined, "Pull to refresh");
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
      if (ptrLabel) ptrLabel.textContent = T("home.pullToRefresh", undefined, "Pull to refresh");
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
    if (ptrLabel) ptrLabel.textContent = ready ? T("home.releaseToRefresh", undefined, "Release to refresh") : T("home.pullToRefresh", undefined, "Pull to refresh");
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
    if (ptrLabel) ptrLabel.textContent = T("home.refreshing", undefined, "Refreshing");
    workspace.style.transform = "translateY(60px)";
    const wait = reduceMotion ? 80 : 650;
    setTimeout(() => {
      buildDiscovery();
      buildShelves();
      renderGrid();
      toast("toast.upToDate", undefined, "Up to date");
      workspace.style.transform = "";
      setTimeout(() => {
        ptrEl.classList.remove("is-refreshing");
        ptrPaintVisual("0", "0");
        if (ptrLabel) ptrLabel.textContent = T("home.pullToRefresh", undefined, "Pull to refresh");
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
  syncSegThumb(document.getElementById("langSeg"));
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
function genreCountText(n){ return TN("common.booksCount", n, {}, "{count} book", "{count} books"); }

function genreTab(tag, onPick){
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "genre-tab";
  btn.dataset.tag = tag || "";
  btn.setAttribute("aria-pressed", String((tag || null) === activeTag));
  const count = genreCountText(genreBooks(tag).length);
  btn.setAttribute("aria-label", tag ? T("genres.tabAria", { genre: uiGenreLabel(tag), count }, `${tag}, ${count}`) : T("genres.allAria", { count }, `All books, ${count}`));
  const label = document.createElement("span");
  label.textContent = tag ? uiGenreLabel(tag) : T("genres.allBooks", undefined, "All books");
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
  row.querySelector(".genre-name").textContent = uiGenreLabel(tag);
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

let genreRailBound = false;
function buildGenreTabs(){
  const left = genreRail.scrollLeft;
  genreRail.removeAttribute("aria-hidden");
  genreRail.innerHTML = "";
  genreRail.appendChild(genreThumb);
  genreRail.appendChild(genreTab("", () => setGenre(null)));
  FEATURED_TAGS.forEach(tag => {
    genreRail.appendChild(genreTab(tag, () => setGenre(tag === activeTag ? null : tag)));
  });
  if (!genreRailBound){
    genreRailBound = true;
    genreRail.addEventListener("scroll", updateRailFade, { passive: true });
  }
  genreRail.scrollLeft = left;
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

let trendAbort = null;
function renderTrend(){
  if (!trendRail) return;
  const ranked = books.map(b => ({ b, s: catalogStats(b) }))
    .sort((x, y) => y.s.listensN - x.s.listensN)
    .slice(0, 4);
  if (!ranked.length) return;
  const hadPanels = !!trendRail.querySelector(".trend-panel");
  const keepIdx = hadPanels ? Math.min(trendIdx, ranked.length - 1) : 0;
  const keepLeft = hadPanels ? trendRail.scrollLeft : 0;
  trendIdx = keepIdx;
  root.style.setProperty("--home-aura", ranked[0].b.c);
  trendRail.removeAttribute("aria-hidden");
  trendRail.innerHTML = ranked.map(({ b, s }, i) => {
    const first = i === 0;
    const meta = metaFor(b.slug);
    const quote = quoteFor(b.slug);
    const title = bookTitle(b);
    const chapters = chapterMedia(b.slug).length;
    return `<article class="trend-panel" data-slug="${b.slug}" style="--aura:${b.c};--art:url('${coverFor(b.slug)}')">
      <span class="trend-bloom" aria-hidden="true"></span>
      <span class="trend-stage">
        <img class="trend-bg" src="${coverFor(b.slug)}" alt="" loading="${first ? "eager" : "lazy"}"${first ? ' fetchpriority="high"' : ""} decoding="async" width="480" height="640" />
      </span>
      <span class="trend-shade" aria-hidden="true"></span>
      <button class="trend-hit" type="button" aria-label="${escapeHTML(T("book.openDetailsAria", { title, author: b.a }, `${b.t} by ${b.a} — open details`))}"></button>
      <div class="trend-body">
        <p class="trend-kicker"><span class="trend-kicker-dot" aria-hidden="true"></span>${escapeHTML(T("home.trendKicker", { n: i + 1 }, `Trending · No. ${i + 1} today`))}</p>
        <h3 class="trend-title">${escapeHTML(title)}</h3>
        <p class="trend-byline">${escapeHTML(b.a)}</p>
        <p class="trend-chips"><span class="t-chip">${escapeHTML(T("home.ratingChip", { rating: s.rating }, `${s.rating} rating`))}</span><span class="t-chip">${escapeHTML(TN("common.chaptersCount", chapters, {}, "{count} chapter", "{count} chapters"))}</span><span class="t-chip">${chapters?escapeHTML(fmtTotal(meta.total).replace(" ", "\u00a0")):escapeHTML(T("book.notAvailable", undefined, "Not available"))}</span><span class="t-chip">${escapeHTML(TN("common.listensCount", s.listensN, {}, "{count} listen", "{count} listens"))}</span></p>
        <p class="trend-quote">“${escapeHTML(quote)}”</p>
        <button class="trend-cta" type="button" aria-label="${escapeHTML(T("home.listenNowAria", { title }, `Listen now: ${title}`))}">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7.5 5.2v13.6L19 12 7.5 5.2Z" fill="currentColor" stroke="none"/></svg>
          <span>${escapeHTML(T("home.listenNow", undefined, "Listen now"))}</span>
        </button>
      </div>
    </article>`;
  }).join("");
  if (trendDots){
    trendDots.innerHTML = ranked.map((_, i) => `<span class="trend-dot${i === trendIdx ? " is-on" : ""}"></span>`).join("");
    trendDots.classList.toggle("is-manual", !trendAuto);
  }
  trendRail.scrollLeft = keepLeft;
  const panels = [...trendRail.querySelectorAll(".trend-panel")];
  const dots = trendDots ? [...trendDots.querySelectorAll(".trend-dot")] : [];
  panels.forEach((panel, k) => {
    panel.classList.toggle("is-current", k === trendIdx);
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
    panel.querySelector(".trend-cta").addEventListener("click", async () => {
      if (!backend.user){ void startPlaybackWhenReady(b.slug, 1, true, true); return; }
      const cta = panel.querySelector(".trend-cta");
      if (cta.__busy) return;
      cta.__busy = true;
      cta.setAttribute("aria-busy", "true");
      try { await startPlaybackWhenReady(b.slug, 1, true, true, () => openNpFromMini()); }
      finally { cta.__busy = false; cta.removeAttribute("aria-busy"); }
    });
  });
  if (trendIdx && panels[trendIdx]) root.style.setProperty("--home-aura", panels[trendIdx].dataset.aura || ranked[trendIdx].b.c);
  const step = () => {
    const first = panels[0];
    if (!first) return 0;
    const gap = parseFloat(getComputedStyle(trendRail).columnGap) || 0;
    return first.offsetWidth + gap;
  };
  trendAbort?.abort();
  trendAbort = new AbortController();
  const signal = trendAbort.signal;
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
  }, { passive: true, signal });
  ["pointerdown", "touchstart", "wheel"].forEach(ev => trendRail.addEventListener(ev, stopTrendAuto, { passive: true, signal }));
  queueTrendAuto();
}

function gridCard(b, mark = false, resume = ""){
  const on = savedSlugs.has(b.slug);
  const title = bookTitle(b);
  const el = document.createElement("div");
  el.className = "grid-card";
  el.dataset.slug = b.slug;
  if (mark) el.dataset.mark = "1";
  el.style.setProperty("--aura", b.c);
  el.setAttribute("role", "button");
  el.tabIndex = 0;
  el.setAttribute("aria-label", openDetailsAria(title, b.a, (on ? T("book.ariaSavedSuffix", undefined, ", saved") : "") + (resume ? ", " + resume : "")));
  el.innerHTML = `
    <span class="grid-art is-loading" data-title="${escapeHTML(title)}">
      <img src="${coverFor(b.slug)}" alt="" loading="lazy" decoding="async" width="480" height="640" />
      <span class="grid-fade" aria-hidden="true"></span>
    </span>
    <span class="grid-title">${escapeHTML(title)}</span>
    <span class="grid-author">${escapeHTML(b.a)}</span>
    ${resume ? `<span class="grid-resume">${escapeHTML(resume)}</span>` : ""}`;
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
  if (gridCount) gridCount.textContent = TN("common.booksCount", list.length, {}, "{count} book", "{count} books");
  // an unchanged shelf keeps its cards: rebuilding them replayed the stagger
  // and re-faded every cover
  const sig = getLanguage() + "|" + (activeTag || "*") + "|" + list.length;
  if (sig === gridSig) return;
  gridSig = sig;
  gridEl.classList.remove("grid-entering");
  gridEl.removeAttribute("aria-hidden");
  gridEl.innerHTML = "";
  list.forEach((b, i) => {
    const card = gridCard(b, true);
    card.style.setProperty("--i", Math.min(i, 8));
    gridEl.appendChild(card);
  });
  // the head never animates — only the covers ease in, briefly and staggered
  if (!reduceMotion && !langQuiet){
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
const langSeg = document.getElementById("langSeg");
initSegThumb(langSeg);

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
  setTimeout(() => { syncSegThumb(themeSeg); syncSegThumb(document.getElementById("langSeg")); }, 40);
  requestAnimationFrame(() => { syncSegThumb(themeSeg); syncSegThumb(document.getElementById("langSeg")); });
}
document.getElementById("settingsBtn").addEventListener("click", openSettings);
document.getElementById("settingsClose").addEventListener("click", () => animateClose(settingsSheet));
settingsSheet.addEventListener("click", e => { if (e.target === settingsSheet) animateClose(settingsSheet); });
settingsSheet.addEventListener("cancel", e => { e.preventDefault(); animateClose(settingsSheet); });

let clearTimer = 0;
function cancelClearConfirm(){
  clearTimeout(clearTimer);
  clearTimer = 0;
  document.querySelectorAll("#setList .set-row.is-confirm").forEach(row => {
    row.classList.remove("is-confirm");
    const label = row.querySelector("span");
    const key = row.dataset.labelKey;
    if (label) label.textContent = key ? T(key, undefined, row.dataset.label || "") : (row.dataset.label || label.textContent);
    delete row.dataset.label;
    delete row.dataset.labelKey;
  });
}
document.getElementById("setList").addEventListener("click", e => {
  const row = e.target.closest(".set-row");
  if (!row || !row.dataset.clear) return;
  const label = row.querySelector("span");
  if (!row.dataset.label){
    row.dataset.label = label.textContent;
    const i18nKey = label.getAttribute && label.getAttribute("data-i18n");
    if (i18nKey) row.dataset.labelKey = i18nKey;
  }
  const restoreClearLabel = () => {
    label.textContent = row.dataset.labelKey ? T(row.dataset.labelKey, undefined, row.dataset.label || "") : (row.dataset.label || label.textContent);
    delete row.dataset.label;
    delete row.dataset.labelKey;
  };
  if (!row.classList.contains("is-confirm")){
    row.classList.add("is-confirm");
    label.textContent = T("settings.tapAgainToClear", undefined, "Tap again to clear");
    clearTimeout(clearTimer);
    clearTimer = setTimeout(() => {
      row.classList.remove("is-confirm");
      restoreClearLabel();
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
  restoreClearLabel();
  toast("toast.cleared", undefined, "Cleared");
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
  paintGenresList();
  openSheet(genresSheet);
}
function paintGenresList(){
  const counts = tagCounts();
  genresMeta.textContent = T("genres.sheetMeta", { genres: counts.length, bookCount: books.length }, `${counts.length} genres, ${books.length} books`);
  genreList.innerHTML = "";
  counts.forEach(([tag]) => genreList.appendChild(genreRow(tag, () => selectGenre(tag))));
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
function readNameRaw(){
  try { return (appStorage.getItem(NAME_KEY) || "").trim().slice(0, 24); } catch { return ""; }
}
function readName(){
  return readNameRaw() || T("profile.defaultName", undefined, "Reader");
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
  if (m < 60) return T("time.listenedMinutes", { m }, m + "m");
  const h = Math.floor(m / 60);
  return m % 60 ? T("time.listenedHoursMinutes", { h, m: m % 60 }, h + "h " + (m % 60) + "m") : T("time.listenedHours", { h }, h + "h");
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
  try { appStorage.setItem(TOP4_KEY, JSON.stringify(list)); } catch { announce(T("profile.storageFullTop4", undefined, "Storage is full, Top 4 not saved")); }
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
      const title = bookTitle(b);
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "top4-slot";
      btn.setAttribute("aria-label", openDetailsAria(title, b.a));
      const img = document.createElement("img");
      img.src = coverFor(slug); img.alt = ""; img.loading = "lazy"; img.decoding = "async"; img.width = 480; img.height = 640;
      btn.appendChild(img);
      btn.addEventListener("click", () => openDrawer(b));
      const pick = document.createElement("button");
      pick.type = "button";
      pick.className = "top4-pick";
      pick.setAttribute("aria-label", T("top4.changeAria", { n: i + 1 }, `Change Top 4 book ${i + 1}`));
      pick.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4l10.5-10.5a2.1 2.1 0 0 0 0-3L17 5a2.1 2.1 0 0 0-3 0L3.5 15.5V20Z"/><path d="M12.5 6.5 17.5 11.5"/></svg>`;
      pick.addEventListener("click", () => openTop4Picker(i));
      wrap.append(btn, pick);
    } else {
      const add = document.createElement("button");
      add.type = "button";
      add.className = "top4-slot is-empty";
      add.setAttribute("aria-label", T("top4.addAria", { n: i + 1 }, `Add a book to Top 4 slot ${i + 1}`));
      add.innerHTML = `<span class="top4-plus" aria-hidden="true">＋</span><span>${escapeHTML(T("top4.add", undefined, "Add"))}</span>`;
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
  top4PickMeta.textContent = T("top4.pickMeta", { n: slot + 1 }, `Pick a book for slot ${slot + 1} of 4`);
  top4Remove.hidden = !current;
  const taken = new Set(list.filter((s, j) => s && j !== slot));
  top4PickGrid.innerHTML = "";
  books.forEach(b => {
    if (taken.has(b.slug)) return;
    const title = bookTitle(b);
    const opt = document.createElement("button");
    opt.type = "button";
    opt.className = "top4-opt";
    opt.setAttribute("aria-pressed", String(b.slug === current));
    opt.setAttribute("aria-label", T("book.byAuthor", { title, author: b.a }, title + " by " + b.a));
    const img = document.createElement("img");
    img.src = coverFor(b.slug); img.alt = ""; img.loading = "lazy"; img.decoding = "async"; img.width = 480; img.height = 640;
    const name = document.createElement("span");
    name.textContent = title;
    opt.append(img, name);
    opt.addEventListener("click", () => {
      const cur = readTop4();
      cur[slot] = b.slug;
      writeTop4(cur);
      animateClose(top4Sheet);
      announce(T("top4.updated", undefined, "Top 4 updated"));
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
    announce(T("top4.removed", undefined, "Removed from Top 4"));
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
  const key = [getLanguage(), name, prof.bio, prof.cover.length, prof.cover.slice(-24), prof.avatar.length, prof.avatar.slice(-24), savedN, progN, total, run, lv, [...savedSlugs].join(",")].join("/");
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
  put(libUserEls.level, T("profile.level", { level: lv }, "Level " + lv));
  put(libUserEls.next, T("profile.nextLevel", { min: LV_MIN - into, level: lv + 1 }, (LV_MIN - into) + " min to Level " + (lv + 1)));
  libUserEls.ring.style.setProperty("--p", (into / LV_MIN).toFixed(4));
  const uid = 1000 + hashStr((readNameRaw() || "reader").toLowerCase() + "uid") % 9000;
  put(libUserEls.uid, T("profile.uid", { id: uid }, "No. " + uid + ","));
  put(libUserEls.streakDays, T("profile.streakDays", { dayCount: run || 0 }, (run || 0) + "d"));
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
  const initial = Array.from(epDraft.name.trim() || T("profile.defaultName", undefined, "Reader"))[0].toUpperCase();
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
  add("", T("profile.coverDefault", undefined, "Default gold cover"), `<span class="ep-cover-def" aria-hidden="true"></span>`);
  PROFILE_COVERS.forEach(slug => {
    const b = bySlug[slug];
    if (!b) return;
    add("art:" + slug, T("profile.coverAria", { title: bookTitle(b) }, "Cover: " + bookTitle(b)), `<img src="${coverFor(slug)}" alt="" loading="lazy" decoding="async" width="480" height="640" />`);
  });
  const up = document.createElement("button");
  up.type = "button";
  up.className = "ep-cover ep-cover-upload";
  up.dataset.upload = "1";
  up.setAttribute("aria-label", T("profile.coverUploadAria", undefined, "Upload a cover photo"));
  up.innerHTML = `<span aria-hidden="true">＋<br>${escapeHTML(T("profile.coverUpload", undefined, "Your photo"))}</span>`;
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
    announce(T("profile.storageFull", undefined, "Storage is full, profile not saved"));
    return;
  }
  if (typeof setNameInput !== "undefined") setNameInput.value = name;
  epDraft = null;
  paintLibUser();
  animateClose(editProfile);
  announce(T("profile.saved", undefined, "Profile saved"));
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
  catch { announce(T("profile.photoReadFailed", undefined, "Could not read that photo")); }
});
epCoverFile.addEventListener("change", async () => {
  const f = epCoverFile.files && epCoverFile.files[0];
  epCoverFile.value = "";
  if (!f || !epDraft) return;
  try { epDraft.cover = await shrinkImage(f, 1280, 720, false); paintEpDraft(); }
  catch { announce(T("profile.imageReadFailed", undefined, "Could not read that image")); }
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
const profileLoading = document.getElementById("profileLoading");
const profileRecoveryText = document.getElementById("profileRecoveryText");
const profileRecoveryRetry = document.getElementById("profileRecoveryRetry");
const homeRecovery = document.getElementById("homeRecovery");
const homeRecoveryText = document.getElementById("homeRecoveryText");
const homeRecoveryRetry = document.getElementById("homeRecoveryRetry");
const profilePassRecovery = document.getElementById("profilePassRecovery");
const profilePassRetry = document.getElementById("profilePassRetry");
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
const signinEmail = document.getElementById("signinEmail");
const signinPassword = document.getElementById("signinPassword");
const signinRemember = document.getElementById("signinRemember");
const signinSubmit = document.getElementById("signinSubmit");
const registerSubmit = document.getElementById("registerSubmit");
const signinGoogle = document.getElementById("signinGoogle");
const authSheet = document.getElementById("authSheet");
const authSheetCard = document.getElementById("authSheetCard");
const authSheetClose = document.getElementById("authSheetClose");
const authSheetForm = document.getElementById("authSheetForm");
const authSheetEmail = document.getElementById("authSheetEmail");
const authSheetPassword = document.getElementById("authSheetPassword");
const authSheetRemember = document.getElementById("authSheetRemember");
const authSheetError = document.getElementById("authSheetError");
const authSheetSubmit = document.getElementById("authSheetSubmit");
const authSheetRegister = document.getElementById("authSheetRegister");
const authSheetGoogle = document.getElementById("authSheetGoogle");
const signupSheet = document.getElementById("signupSheet");
const signupSheetCard = document.getElementById("signupSheetCard");
const signupSheetClose = document.getElementById("signupSheetClose");
const signupForm = document.getElementById("signupForm");
const signupFirstName = document.getElementById("signupFirstName");
const signupLastName = document.getElementById("signupLastName");
const signupEmail = document.getElementById("signupEmail");
const signupPassword = document.getElementById("signupPassword");
const signupSheetPwToggle = document.getElementById("signupSheetPwToggle");
const signupSheetError = document.getElementById("signupSheetError");
const signupSheetSubmit = document.getElementById("signupSheetSubmit");
const signupSheetSignin = document.getElementById("signupSheetSignin");
const signupSheetGoogle = document.getElementById("signupSheetGoogle");
const signupSheetStrength = document.getElementById("signupSheetStrength");
const signupSheetStrengthFill = document.getElementById("signupSheetStrengthFill");
const signupSheetStrengthText = document.getElementById("signupSheetStrengthText");
const libEmail = document.getElementById("libEmail");
const libNameEl = document.getElementById("libName");
const libSignOut = document.getElementById("libSignOut");
/* ---------- Cloudflare Turnstile (enabled only when the server exposes keys) ---------- */
const TURNSTILE_SCRIPT_SRC = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
const TURNSTILE_TARGETS = {
  signin: { containerId: "signinTurnstile", action: "signin" },
  authSheet: { containerId: "authSheetTurnstile", action: "signin" },
  signup: { containerId: "signupTurnstile", action: "signup" },
  checkout: { containerId: "passTurnstile", action: "checkout" }
};
const turnstileRuntime = { scriptPromise: null, lastScriptFailureAt: 0, widgets: new Map() };
document.documentElement.dataset.sdabAuthReady = "1";
function turnstileActive(){ return !!(backend.turnstileEnabled && backend.turnstileSiteKey); }
function turnstileProtectedCheckout(){ return !!(turnstileActive() && backend.turnstileProtectPayment); }
function turnstileTheme(){ return themeRoot.classList.contains("theme-dark") ? "dark" : "light"; }
function turnstileTarget(key){ return TURNSTILE_TARGETS[key] || null; }
function turnstileEntry(key){
  let runtime = turnstileRuntime.widgets.get(key);
  if (!runtime){
    runtime = { widgetId: null, token: "", theme: "", size: "", status: "idle", error: false, pending: null, tokenWait: null, resolveToken: null, tokenTimer: 0 };
    turnstileRuntime.widgets.set(key, runtime);
  }
  return runtime;
}
function turnstileWidgetSize(container){
  if (!container) return "flexible";
  const cs = window.getComputedStyle(container);
  const padX = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
  const available = Math.max(0, (container.clientWidth || 0) - padX);
  return available > 0 && available < 300 ? "compact" : "flexible";
}
function loadTurnstileScript(){
  if (window.turnstile && typeof window.turnstile.render === "function") return Promise.resolve(window.turnstile);
  if (turnstileRuntime.scriptPromise) return turnstileRuntime.scriptPromise;
  if (Date.now() - turnstileRuntime.lastScriptFailureAt < 3000) return Promise.reject(new Error("Turnstile unavailable"));
  turnstileRuntime.scriptPromise = new Promise((resolve, reject) => {
    let settled = false;
    const script = document.createElement("script");
    const finish = error => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (!error && window.turnstile && typeof window.turnstile.render === "function"){
        resolve(window.turnstile);
        return;
      }
      try { script.remove(); } catch {}
      reject(error || new Error("Turnstile unavailable"));
    };
    const timer = setTimeout(() => finish(new Error("Turnstile load timed out")), 15000);
    script.src = TURNSTILE_SCRIPT_SRC;
    script.async = true;
    script.dataset.sdabTurnstile = "1";
    script.addEventListener("load", () => finish(), { once: true });
    script.addEventListener("error", () => finish(new Error("Turnstile failed to load")), { once: true });
    document.head.appendChild(script);
  }).catch(error => {
    turnstileRuntime.scriptPromise = null;
    turnstileRuntime.lastScriptFailureAt = Date.now();
    throw error;
  });
  return turnstileRuntime.scriptPromise;
}
function settleTurnstileWait(runtime, token = ""){
  if (runtime && typeof runtime.resolveToken === "function") runtime.resolveToken(token);
}
function waitForTurnstileToken(key, timeoutMs = 2500){
  const runtime = turnstileRuntime.widgets.get(key);
  if (!runtime) return Promise.resolve("");
  const existing = getTurnstileToken(key);
  if (existing) return Promise.resolve(existing);
  if (runtime.error || runtime.status === "error" || runtime.status === "expired" || runtime.status === "timeout") return Promise.resolve("");
  if (runtime.tokenWait) return runtime.tokenWait;
  runtime.tokenWait = new Promise(resolve => {
    let settled = false;
    const finish = token => {
      if (settled) return;
      settled = true;
      clearTimeout(runtime.tokenTimer);
      runtime.tokenTimer = 0;
      runtime.tokenWait = null;
      runtime.resolveToken = null;
      resolve(typeof token === "string" ? token : "");
    };
    runtime.resolveToken = finish;
    runtime.tokenTimer = setTimeout(() => finish(""), timeoutMs);
  });
  return runtime.tokenWait;
}
function clearTurnstileWidget(key, { hide = false } = {}){
  const runtime = turnstileRuntime.widgets.get(key);
  const target = turnstileTarget(key);
  const container = target ? document.getElementById(target.containerId) : null;
  if (runtime) settleTurnstileWait(runtime, "");
  if (runtime && runtime.widgetId !== null && window.turnstile && typeof window.turnstile.remove === "function"){
    try { window.turnstile.remove(runtime.widgetId); } catch {}
  }
  if (runtime){
    runtime.widgetId = null;
    runtime.token = "";
    runtime.theme = "";
    runtime.size = "";
    runtime.status = "idle";
    runtime.error = false;
  }
  if (container){
    container.replaceChildren();
    container.classList.remove("is-loading", "is-compact");
    if (hide) container.hidden = true;
  }
}
function resetTurnstileWidget(key){
  const runtime = turnstileRuntime.widgets.get(key);
  if (!runtime) return;
  settleTurnstileWait(runtime, "");
  runtime.token = "";
  runtime.error = false;
  if (runtime.widgetId !== null){
    runtime.status = "idle";
    if (window.turnstile && typeof window.turnstile.reset === "function"){
      try { window.turnstile.reset(runtime.widgetId); } catch {}
    }
  }
}
function getTurnstileToken(key){
  const runtime = turnstileRuntime.widgets.get(key);
  if (!runtime) return "";
  if (runtime.widgetId !== null && window.turnstile && typeof window.turnstile.getResponse === "function"){
    try {
      const fresh = window.turnstile.getResponse(runtime.widgetId);
      runtime.token = typeof fresh === "string" ? fresh : "";
    } catch {}
  }
  return runtime.token || "";
}
async function ensureTurnstileWidget(key, { reset = false } = {}){
  const target = turnstileTarget(key);
  if (!target) return false;
  const container = document.getElementById(target.containerId);
  if (!container) return false;
  if (!turnstileActive()){
    clearTurnstileWidget(key, { hide: true });
    return false;
  }
  const runtime = turnstileEntry(key);
  if (runtime.pending){
    try { await runtime.pending; } catch {}
    if (!turnstileActive()) return false;
    return ensureTurnstileWidget(key, { reset });
  }
  const theme = turnstileTheme();
  container.hidden = false;
  const currentSize = turnstileWidgetSize(container);
  if (runtime.widgetId !== null && runtime.theme === theme && runtime.size === currentSize && window.turnstile){
    container.classList.remove("is-loading", "is-compact");
    if (reset) resetTurnstileWidget(key);
    return true;
  }
  if (runtime.widgetId !== null){
    clearTurnstileWidget(key);
    container.hidden = false;
  }
  const run = async () => {
    container.hidden = false;
    let renderSize = turnstileWidgetSize(container);
    container.classList.add("is-loading");
    container.classList.toggle("is-compact", renderSize === "compact");
    let ts = null;
    try { ts = await loadTurnstileScript(); }
    catch{
      runtime.status = "error";
      runtime.error = true;
      runtime.token = "";
      settleTurnstileWait(runtime, "");
      container.classList.remove("is-loading", "is-compact");
      container.hidden = true;
      return false;
    }
    if (!turnstileActive()){
      clearTurnstileWidget(key, { hide: true });
      return false;
    }
    const renderTheme = turnstileTheme();
    renderSize = turnstileWidgetSize(container);
    container.classList.toggle("is-compact", renderSize === "compact");
    if (runtime.widgetId !== null && runtime.theme === renderTheme && runtime.size === renderSize){
      container.classList.remove("is-loading", "is-compact");
      return true;
    }
    if (runtime.widgetId !== null) clearTurnstileWidget(key);
    container.hidden = false;
    container.replaceChildren();
    runtime.token = "";
    runtime.status = "loading";
    runtime.error = false;
    runtime.theme = renderTheme;
    runtime.size = renderSize;
    try {
      const widgetId = ts.render(container, {
        sitekey: backend.turnstileSiteKey,
        action: target.action,
        theme: renderTheme,
        size: renderSize,
        appearance: "always",
        retry: "auto",
        "retry-interval": 8000,
        callback: token => {
          if (turnstileRuntime.widgets.get(key) !== runtime) return;
          runtime.token = typeof token === "string" ? token : "";
          runtime.status = runtime.token ? "ready" : "idle";
          runtime.error = false;
          container.classList.remove("is-loading");
          settleTurnstileWait(runtime, runtime.token);
        },
        "expired-callback": () => {
          if (turnstileRuntime.widgets.get(key) !== runtime) return;
          runtime.token = "";
          runtime.status = "expired";
          settleTurnstileWait(runtime, "");
        },
        "timeout-callback": () => {
          if (turnstileRuntime.widgets.get(key) !== runtime) return;
          runtime.token = "";
          runtime.status = "timeout";
          settleTurnstileWait(runtime, "");
        },
        "error-callback": () => {
          if (turnstileRuntime.widgets.get(key) !== runtime) return;
          runtime.token = "";
          runtime.status = "error";
          runtime.error = true;
          settleTurnstileWait(runtime, "");
          return true;
        },
        "unsupported-callback": () => {
          if (turnstileRuntime.widgets.get(key) !== runtime) return;
          runtime.token = "";
          runtime.status = "error";
          runtime.error = true;
          settleTurnstileWait(runtime, "");
        }
      });
      if (typeof widgetId !== "string" && typeof widgetId !== "number"){
        throw new Error("Turnstile widget did not render");
      }
      runtime.widgetId = widgetId;
      container.classList.remove("is-loading", "is-compact");
      return true;
    } catch {
      runtime.widgetId = null;
      runtime.size = "";
      runtime.status = "error";
      runtime.error = true;
      runtime.token = "";
      settleTurnstileWait(runtime, "");
      container.replaceChildren();
      container.classList.remove("is-loading", "is-compact");
      container.hidden = true;
      return false;
    }
  };
  runtime.pending = run();
  try { return await runtime.pending; }
  finally { runtime.pending = null; }
}
async function prepareTurnstileWidget(key, opts = {}){
  const { wait = false } = opts || {};
  try {
    const ready = await ensureTurnstileWidget(key, opts);
    if (!ready) return "";
  } catch { return ""; }
  const token = getTurnstileToken(key);
  if (token || !wait) return token;
  return waitForTurnstileToken(key);
}
let turnstileResizeRaf = 0;
window.addEventListener("resize", () => {
  if (!turnstileActive() || turnstileResizeRaf) return;
  turnstileResizeRaf = requestAnimationFrame(() => {
    turnstileResizeRaf = 0;
    if (!turnstileActive()) return;
    for (const key of [...turnstileRuntime.widgets.keys()]){
      const target = turnstileTarget(key);
      const container = target ? document.getElementById(target.containerId) : null;
      if (!container || container.hidden) continue;
      const runtime = turnstileRuntime.widgets.get(key);
      if (runtime && runtime.widgetId !== null && runtime.size && runtime.size !== turnstileWidgetSize(container)){
        void ensureTurnstileWidget(key, { reset: true }).catch(() => {});
      }
    }
  });
}, { passive: true });
function turnstileMissingDetail(key){
  const runtime = turnstileRuntime.widgets.get(key);
  if (!runtime || runtime.error || runtime.status === "error"){
    return { key: "auth.captchaUnavailable", fallback: "Verification is temporarily unavailable. Please try again." };
  }
  return { key: "auth.captchaRequired", fallback: "Complete the verification check and try again." };
}
function syncTurnstileTheme(){
  if (!turnstileActive()) return;
  for (const key of [...turnstileRuntime.widgets.keys()]){
    const target = turnstileTarget(key);
    const container = target ? document.getElementById(target.containerId) : null;
    if (!container || container.hidden) continue;
    const runtime = turnstileRuntime.widgets.get(key);
    if (runtime && runtime.widgetId !== null && runtime.theme && runtime.theme !== turnstileTheme()){
      void ensureTurnstileWidget(key, { reset: true }).catch(() => {});
    }
  }
}
const AUTH_PENDING_KEY = "sdabnovel-pending-play";
const AUTH_PENDING_TTL = 5 * 60 * 1000;
const GOOGLE_MODE_KEY = "sdabnovel-google-mode";
let pendingPlayIntent = null;
let authIntentSlug = null;
let authRememberChoice = true;
let authModalOpener = null;
let authSwitchGuard = false;
function readAccount(){ return backend.user; }
function hasSession(){ return !!backend.user; }
function sessionFailedState(){
  return !backend.sessionResolved && (backend.sessionState === "error" || backend.sessionState === "offline");
}
function paintProfileGate(opts){
  const on = hasSession();
  const resolved = !!backend.sessionResolved;
  const failed = !on && !resolved && sessionFailedState();
  const loading = !on && !resolved && !failed;
  if (profileLoading){
    profileLoading.hidden = !loading && !failed;
    profileLoading.classList.toggle("is-error", failed);
    profileLoading.setAttribute("aria-busy", loading ? "true" : "false");
  }
  if (failed && profileRecoveryText && profileRecoveryRetry){
    profileRecoveryText.textContent = T("errors.connectionUnavailable", undefined, "Connection unavailable.");
    profileRecoveryRetry.textContent = T("errors.retry", undefined, "Retry");
    profileRecoveryRetry.disabled = profileRetryBusy;
  }
  if (profileSignin) profileSignin.hidden = on || !resolved;
  if (!on && resolved && currentView === "profile") void prepareTurnstileWidget("signin");
  if (profileAccount) profileAccount.hidden = !on;
  if (on){
    const acc = readAccount();
    if (libEmail) libEmail.textContent = acc && acc.email ? acc.email : T("profile.localProfile", undefined, "Local profile");
    paintLibUser();
  } else {
    if (libEmail) libEmail.textContent = "";
  }
  if (opts && opts.focus && (on || resolved)){
    const target = on ? libNameEl : signinTitle;
    if (target) requestAnimationFrame(() => target.focus({ preventScroll: true }));
  }
}
async function ensureAccountServiceReady(){
  if (!backend.sessionResolved){
    try { await backend.sessionPromise; } catch {}
  }
  return !!backend.sessionResolved && !!backend.connected;
}
function freeChapterCountFor(slug){
  const list = slug ? chapterMedia(slug) : [];
  if (list.length) return list.filter(c => !c.paid).length;
  const first = !slug && backend.books.map(b => chapterMedia(b.slug)).find(l => l.length);
  return first ? first.filter(c => !c.paid).length : 2;
}
function authFreeNote(slug){
  const count = freeChapterCountFor(slug);
  return TN("auth.freeChaptersNote", count, {}, "Note: Only {count} chapter is free. Sign in or create an account to start listening.", "Note: Only {count} chapters are free. Sign in or create an account to start listening.");
}
function syncAuthLinks(){
  const href = "/support?lang=" + encodeURIComponent(getLanguage());
  document.querySelectorAll("[data-auth-forgot]").forEach(a => a.setAttribute("href", href));
}
function syncAuthEyeLabels(){
  [["signinPwToggle", "signinPassword"], ["authSheetPwToggle", "authSheetPassword"], ["signupSheetPwToggle", "signupPassword"]].forEach(([btnId, inputId]) => {
    const btn = document.getElementById(btnId);
    const input = document.getElementById(inputId);
    if (!btn) return;
    const shown = !!input && input.type === "text";
    btn.setAttribute("aria-pressed", String(shown));
    btn.setAttribute("aria-label", shown
      ? T("auth.hidePassword", undefined, "Hide password")
      : T("auth.showPassword", undefined, "Show password"));
  });
}
function refreshAuthErrors(){
  [signinError, authSheetError, signupSheetError].forEach(el => {
    if (el && !el.hidden && el.__authError) el.textContent = T(el.__authError.key, el.__authError.params, el.__authError.fallback);
  });
}
function paintAuthNotes(slug){
  if (slug !== undefined) authIntentSlug = slug || null;
  const profileText = authFreeNote(null);
  const modalText = authFreeNote(authIntentSlug);
  document.querySelectorAll("[data-auth-free-note]").forEach(el => {
    el.textContent = el.getAttribute("data-auth-free-note") === "profile" ? profileText : modalText;
  });
  syncAuthLinks();
  syncAuthEyeLabels();
  refreshAuthErrors();
  paintSignupStrength();
}
function showAuthError(el, key, params, fallback){
  if (!el) return;
  if (!key){
    el.textContent = "";
    el.hidden = true;
    el.__authError = null;
    return;
  }
  el.__authError = { key, params, fallback };
  el.textContent = T(key, params, fallback);
  el.hidden = false;
}
function authErrorDetail(error){
  const raw = error && error.message ? String(error.message) : "";
  if (/already exists/i.test(raw)) return { key: "auth.accountExists", fallback: "Account already exists. Sign in instead." };
  if (/incorrect email or password/i.test(raw)) return { key: "auth.invalidCredentials", fallback: "Incorrect email or password" };
  if (/invalid name/i.test(raw)) return { key: "auth.nameTooLong", fallback: "Name must be 80 characters or fewer." };
  if (/12\s*[–-]\s*128|enter an email/i.test(raw)) return { key: "auth.validation", fallback: "Enter an email and a password of 12–128 characters" };
  if (/too many/i.test(raw)) return { key: "errors.tooMany", fallback: "Too many requests. Try again later." };
  if (/verification service unavailable/i.test(raw)) return { key: "auth.captchaUnavailable", fallback: "Verification is temporarily unavailable. Please try again." };
  if (/verification required/i.test(raw)) return { key: "auth.captchaRequired", fallback: "Complete the verification check and try again." };
  if (/verification failed/i.test(raw)) return { key: "auth.captchaFailed", fallback: "Verification failed. Please try again." };
  if (/unavailable|network|failed to fetch/i.test(raw)) return { key: "auth.serviceUnavailable", fallback: "The account service is unavailable. Please reconnect and reload." };
  return { key: "errors.generic", fallback: "Something went wrong. Please try again." };
}
const GOOGLE_ERROR_MAP = {
  not_configured: ["auth.googleNotConfigured", "Google sign-in isn't configured yet. Please continue with email."],
  access_denied: ["auth.googleDenied", "Google sign-in was cancelled."],
  invalid_state: ["auth.googleInvalidState", "Your Google sign-in session expired. Please try again."],
  email_unverified: ["auth.googleEmailUnverified", "Your Google email isn't verified. Please use email sign-up instead."],
  unavailable: ["auth.googleUnavailable", "Google sign-in is temporarily unavailable. Please try again or use email."]
};
function googleErrorDetail(code){
  const entry = GOOGLE_ERROR_MAP[code];
  if (entry) return { key: entry[0], fallback: entry[1] };
  return { key: "auth.googleFailed", fallback: "We couldn't sign you in with Google. Please try again." };
}
const STRENGTH_KEYS = [
  null,
  ["auth.passwordWeak", "Weak"],
  ["auth.passwordFair", "Fair"],
  ["auth.passwordGood", "Good"],
  ["auth.passwordStrong", "Strong"]
];
function passwordStrengthScore(value){
  if (!value) return 0;
  if (value.length < 12) return 1;
  let variety = 0;
  if (/[a-z]/.test(value)) variety++;
  if (/[A-Z]/.test(value)) variety++;
  if (/\d/.test(value)) variety++;
  if (/[^A-Za-z0-9]/.test(value)) variety++;
  if (variety <= 1) return 1;
  if (value.length >= 16 && variety >= 3) return 4;
  if (variety >= 3) return 3;
  return 2;
}
function paintSignupStrength(){
  if (!signupSheetStrength || !signupPassword) return;
  const score = passwordStrengthScore(signupPassword.value);
  signupSheetStrength.dataset.score = String(score);
  signupSheetStrength.setAttribute("aria-valuenow", String(score * 25));
  if (signupSheetStrengthFill) signupSheetStrengthFill.style.setProperty("inline-size", (score * 25) + "%");
  if (signupSheetStrengthText){
    const entry = score > 0 ? STRENGTH_KEYS[score] : null;
    if (entry){
      const label = T(entry[0], undefined, entry[1]);
      signupSheetStrengthText.textContent = label;
      signupSheetStrengthText.hidden = false;
      signupSheetStrength.setAttribute("aria-valuetext", label);
    } else {
      signupSheetStrengthText.textContent = "";
      signupSheetStrengthText.hidden = true;
      signupSheetStrength.removeAttribute("aria-valuetext");
    }
  }
}
function bindPasswordToggle(btnId, inputId){
  const btn = document.getElementById(btnId);
  const input = document.getElementById(inputId);
  if (!btn || !input) return;
  btn.addEventListener("click", () => {
    input.type = input.type === "password" ? "text" : "password";
    syncAuthEyeLabels();
    input.focus({ preventScroll: true });
  });
}
function savePendingPlay(intent){
  if (!intent) return;
  try { sessionStorage.setItem(AUTH_PENDING_KEY, JSON.stringify({ ...intent, ts: Date.now() })); } catch {}
}
function pendingPlayBase(raw){
  if (!raw) return null;
  try {
    const intent = JSON.parse(raw);
    if (!intent || typeof intent !== "object") return null;
    if (!Number.isFinite(intent.ts) || Date.now() - intent.ts > AUTH_PENDING_TTL) return null;
    if (typeof intent.slug !== "string" || !intent.slug || intent.slug.length > 200) return null;
    return intent;
  } catch { return null; }
}
function parsePendingPlay(raw, { allowUnresolved = false } = {}){
  const intent = pendingPlayBase(raw);
  if (!intent) return null;
  if (!allowUnresolved){
    if (!bySlug[intent.slug] || !chapterMedia(intent.slug).length) return null;
  }
  return intent;
}
function readPendingPlayRaw(){
  try { return sessionStorage.getItem(AUTH_PENDING_KEY); } catch { return null; }
}
function clearPendingPlay(){
  try { sessionStorage.removeItem(AUTH_PENDING_KEY); } catch {}
}
function peekPendingPlay(){
  return parsePendingPlay(readPendingPlayRaw(), { allowUnresolved: true });
}
function takePendingPlay(){
  const raw = readPendingPlayRaw();
  if (!raw) return null;
  const base = pendingPlayBase(raw);
  if (!base){ clearPendingPlay(); return null; }
  if (!bySlug[base.slug] || !chapterMedia(base.slug).length){
    if (backend.catalogAvailable) clearPendingPlay();
    return null;
  }
  clearPendingPlay();
  return base;
}
function validateSigninEmail(email, errorEl, emailEl){
  if (!email){ showAuthError(errorEl, "auth.emailRequired", undefined, "Enter your email address."); emailEl?.focus(); return false; }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254){ showAuthError(errorEl, "auth.invalidEmail", undefined, "Enter a valid email address."); emailEl?.focus(); return false; }
  return true;
}
function validatePasswordLength(password, errorEl, passwordEl){
  if (password.length < 12 || password.length > 128){ showAuthError(errorEl, "auth.passwordLength", undefined, "Password must be 12–128 characters."); passwordEl?.focus(); return false; }
  return true;
}
function setAuthControlsDisabled(controls, disabled){
  controls.forEach(el => { if (el) el.disabled = disabled; });
}
function initSigninForm({ form, emailEl, passwordEl, rememberEl, errorEl, modal, googleBtn, turnstileKey }){
  if (!form) return;
  form.addEventListener("submit", async e => {
    e.preventDefault();
    if (form.__busy) return;
    showAuthError(errorEl, null);
    const email = emailEl ? emailEl.value.trim() : "";
    const password = passwordEl ? passwordEl.value : "";
    if (!validateSigninEmail(email, errorEl, emailEl)) return;
    if (!validatePasswordLength(password, errorEl, passwordEl)) return;
    const remember = rememberEl ? rememberEl.checked : authRememberChoice;
    authRememberChoice = remember;
    const controls = [...form.querySelectorAll("button, input"), googleBtn].filter(el => el && !(el.closest && el.closest(".auth-turnstile")));
    const submitBtn = form.querySelector('button[type="submit"]');
    const setBusy = busy => {
      form.__busy = busy;
      if (busy) form.setAttribute("aria-busy", "true"); else form.removeAttribute("aria-busy");
      if (submitBtn) submitBtn.classList.toggle("is-busy", busy);
      setAuthControlsDisabled(controls, busy);
    };
    setBusy(true);
    try {
      const ready = await ensureAccountServiceReady();
      if (!ready){
        showAuthError(errorEl, "auth.serviceUnavailable", undefined, "The account service is unavailable. Please reconnect and reload.");
        setBusy(false);
        return;
      }
      let turnstileToken = "";
      if (turnstileActive()){
        turnstileToken = await prepareTurnstileWidget(turnstileKey, { wait: true });
        if (!turnstileToken){
          const detail = turnstileMissingDetail(turnstileKey);
          showAuthError(errorEl, detail.key, undefined, detail.fallback);
          setBusy(false);
          return;
        }
      }
      await backend.signIn(email, password, false, remember, turnstileToken);
      if (modal && pendingPlayIntent) savePendingPlay(pendingPlayIntent);
      location.reload();
    } catch (error) {
      if (turnstileActive()) resetTurnstileWidget(turnstileKey);
      const detail = authErrorDetail(error);
      showAuthError(errorEl, detail.key, undefined, detail.fallback);
      setBusy(false);
    }
  });
}
function initSignupForm(){
  if (!signupForm) return;
  signupForm.addEventListener("submit", async e => {
    e.preventDefault();
    if (signupForm.__busy) return;
    showAuthError(signupSheetError, null);
    const firstName = signupFirstName ? signupFirstName.value.trim().replace(/\s+/g, " ") : "";
    const lastName = signupLastName ? signupLastName.value.trim().replace(/\s+/g, " ") : "";
    const email = signupEmail ? signupEmail.value.trim() : "";
    const password = signupPassword ? signupPassword.value : "";
    if (!firstName){ showAuthError(signupSheetError, "auth.firstNameRequired", undefined, "Enter your first name."); signupFirstName?.focus(); return; }
    if (!lastName){ showAuthError(signupSheetError, "auth.lastNameRequired", undefined, "Enter your last name."); signupLastName?.focus(); return; }
    if (firstName.length > 80 || lastName.length > 80){
      showAuthError(signupSheetError, "auth.nameTooLong", undefined, "Name must be 80 characters or fewer.");
      (firstName.length > 80 ? signupFirstName : signupLastName)?.focus();
      return;
    }
    if (!validateSigninEmail(email, signupSheetError, signupEmail)) return;
    if (!validatePasswordLength(password, signupSheetError, signupPassword)) return;
    const controls = [...signupForm.querySelectorAll("button, input"), signupSheetGoogle].filter(el => el && !(el.closest && el.closest(".auth-turnstile")));
    const submitBtn = signupForm.querySelector('button[type="submit"]');
    const setBusy = busy => {
      signupForm.__busy = busy;
      if (busy) signupForm.setAttribute("aria-busy", "true"); else signupForm.removeAttribute("aria-busy");
      if (submitBtn) submitBtn.classList.toggle("is-busy", busy);
      setAuthControlsDisabled(controls, busy);
    };
    setBusy(true);
    try {
      const ready = await ensureAccountServiceReady();
      if (!ready){
        showAuthError(signupSheetError, "auth.serviceUnavailable", undefined, "The account service is unavailable. Please reconnect and reload.");
        setBusy(false);
        return;
      }
      let turnstileToken = "";
      if (turnstileActive()){
        turnstileToken = await prepareTurnstileWidget("signup", { wait: true });
        if (!turnstileToken){
          const detail = turnstileMissingDetail("signup");
          showAuthError(signupSheetError, detail.key, undefined, detail.fallback);
          setBusy(false);
          return;
        }
      }
      await backend.signUp({ firstName, lastName, email, password, remember: authRememberChoice, turnstileToken });
      if (pendingPlayIntent) savePendingPlay(pendingPlayIntent);
      location.reload();
    } catch (error) {
      if (turnstileActive()) resetTurnstileWidget("signup");
      const detail = authErrorDetail(error);
      showAuthError(signupSheetError, detail.key, undefined, detail.fallback);
      setBusy(false);
    }
  });
}
function currentAuthNext(){
  try {
    const u = new URL(location.href);
    u.searchParams.delete("auth");
    u.searchParams.delete("authError");
    return u.pathname + u.search;
  } catch { return location.pathname || "/"; }
}
function bindGoogleButton(btn, { mode, errorEl, modal, getRemember }){
  if (!btn) return;
  btn.addEventListener("click", async () => {
    if (btn.__busy) return;
    btn.__busy = true;
    btn.classList.add("is-busy");
    btn.setAttribute("aria-busy", "true");
    showAuthError(errorEl, null);
    try {
      const ready = await ensureAccountServiceReady();
      if (!ready){
        showAuthError(errorEl, "auth.serviceUnavailable", undefined, "The account service is unavailable. Please reconnect and reload.");
        return;
      }
      if (!backend.googleConfigured){
        showAuthError(errorEl, "auth.googleNotConfigured", undefined, "Google sign-in isn't configured yet. Please continue with email.");
        return;
      }
      if (modal && pendingPlayIntent) savePendingPlay(pendingPlayIntent);
      try { sessionStorage.setItem(GOOGLE_MODE_KEY, mode || "signin"); } catch {}
      const params = new URLSearchParams({ next: currentAuthNext() });
      const remember = getRemember ? !!getRemember() : true;
      if (!remember) params.set("remember", "0");
      location.assign("/api/auth/google/start?" + params.toString());
    } finally {
      btn.__busy = false;
      btn.classList.remove("is-busy");
      btn.removeAttribute("aria-busy");
    }
  });
}
function openAuthSheet(opener, intent, opts = {}){
  if (!authSheet) return;
  const switching = !!opts.switch;
  if (!switching){
    pendingPlayIntent = intent || null;
    authIntentSlug = intent && intent.slug ? intent.slug : null;
    authModalOpener = opener instanceof HTMLElement ? opener : null;
    authRememberChoice = true;
    if (authSheetForm) authSheetForm.reset();
    if (authSheetEmail) authSheetEmail.value = "";
    if (authSheetPassword){ authSheetPassword.value = ""; authSheetPassword.type = "password"; }
    if (authSheetRemember) authSheetRemember.checked = true;
    showAuthError(authSheetError, null);
  } else {
    if (authSheetPassword) authSheetPassword.type = "password";
    if (authSheetRemember) authSheetRemember.checked = authRememberChoice;
    showAuthError(authSheetError, null);
    if (authSheetEmail && signupEmail && signupEmail.value) authSheetEmail.value = signupEmail.value.trim();
  }
  if (signupSheet && signupSheet.open){
    authSwitchGuard = true;
    closeSheet(signupSheet);
  }
  paintAuthNotes();
  openSheet(authSheet, authModalOpener || (opener instanceof HTMLElement ? opener : null));
  authSwitchGuard = false;
  if (turnstileActive()) void prepareTurnstileWidget("authSheet", { reset: true });
  requestAnimationFrame(() => { if (authSheetEmail) authSheetEmail.focus({ preventScroll: true }); });
}
function openSignupSheet(opener, opts = {}){
  if (!signupSheet) return;
  const switching = !!opts.switch;
  if (!switching){
    authModalOpener = opener instanceof HTMLElement ? opener : null;
    if (signupForm) signupForm.reset();
    if (signupFirstName) signupFirstName.value = "";
    if (signupLastName) signupLastName.value = "";
    if (signupEmail) signupEmail.value = "";
    if (signupPassword){ signupPassword.value = ""; signupPassword.type = "password"; }
    showAuthError(signupSheetError, null);
  } else {
    if (signupPassword) signupPassword.type = "password";
    if (authSheetRemember) authRememberChoice = authSheetRemember.checked;
    showAuthError(signupSheetError, null);
    if (signupEmail && authSheetEmail && authSheetEmail.value) signupEmail.value = authSheetEmail.value.trim();
  }
  if (authSheet && authSheet.open){
    authSwitchGuard = true;
    closeSheet(authSheet);
  }
  paintAuthNotes();
  paintSignupStrength();
  openSheet(signupSheet, authModalOpener || (opener instanceof HTMLElement ? opener : null));
  authSwitchGuard = false;
  if (turnstileActive()) void prepareTurnstileWidget("signup", { reset: true });
  requestAnimationFrame(() => {
    if (signupFirstName) signupFirstName.focus({ preventScroll: true });
    else if (signupEmail) signupEmail.focus({ preventScroll: true });
  });
}
function authDialogOpen(){
  return !!((authSheet && authSheet.open) || (signupSheet && signupSheet.open));
}
function dismissAuthDialog(dialog){
  if (!dialog || !dialog.open) return;
  animateClose(dialog);
}
function closeAuthSheet(){ dismissAuthDialog(authSheet); }
function onAuthDialogClosed(){
  if (authSwitchGuard || authDialogOpen()) return;
  for (const key of ["authSheet", "signup"]){
    const target = turnstileTarget(key);
    const container = target ? document.getElementById(target.containerId) : null;
    if (container) container.hidden = true;
  }
  pendingPlayIntent = null;
  authIntentSlug = null;
  authModalOpener = null;
  showAuthError(authSheetError, null);
  showAuthError(signupSheetError, null);
}
function readAuthReturn(){
  const params = new URLSearchParams(location.search);
  if (params.get("auth") !== "google") return null;
  const code = params.get("authError") || "";
  try {
    const u = new URL(location.href);
    u.searchParams.delete("auth");
    u.searchParams.delete("authError");
    history.replaceState(history.state, "", u.pathname + (u.search ? u.search : "") + u.hash);
  } catch {}
  return { error: code };
}
function handleAuthReturn(info){
  let mode = "";
  try { mode = sessionStorage.getItem(GOOGLE_MODE_KEY) || ""; sessionStorage.removeItem(GOOGLE_MODE_KEY); } catch {}
  if (backend.user) return;
  const pending = peekPendingPlay();
  pendingPlayIntent = pending;
  authIntentSlug = pending && pending.slug ? pending.slug : null;
  const detail = googleErrorDetail(info && info.error ? info.error : "");
  if (pending){
    openAuthSheet(null, pending);
    showAuthError(authSheetError, detail.key, undefined, detail.fallback);
    return;
  }
  if (mode === "signup"){
    openSignupSheet(null);
    showAuthError(signupSheetError, detail.key, undefined, detail.fallback);
    return;
  }
  if (currentView === "profile" && profileSignin && !profileSignin.hidden){
    showAuthError(signinError, detail.key, undefined, detail.fallback);
    return;
  }
  openAuthSheet(null, null);
  showAuthError(authSheetError, detail.key, undefined, detail.fallback);
}
function consumePendingAuthReturn(){
  if (!pendingAuthReturn || !backend.sessionResolved) return;
  const info = pendingAuthReturn;
  pendingAuthReturn = null;
  if (!backend.user) paintProfileGate();
  handleAuthReturn(info);
}
function ensurePlaybackAuth(intent, opener){
  if (backend.user) return true;
  const next = intent || { action: "play", slug: "lantern-at-dawn", chNo: 1, resume: true, openPlayer: true };
  const openerEl = opener instanceof HTMLElement ? opener : (document.activeElement instanceof HTMLElement ? document.activeElement : null);
  if (backend.sessionResolved && backend.connected){
    openAuthSheet(openerEl, next);
    return false;
  }
  if (backend.sessionResolved && !backend.connected){
    toast("errors.connectionUnavailable", undefined, "Connection unavailable.");
    return false;
  }
  if (sessionFailedState()){
    toast("errors.connectionUnavailable", undefined, "Connection unavailable.");
    return false;
  }
  /* Session verification is still in flight: keep the intent and surface the
     auth gate once the account service answers. */
  pendingAuthWaiter = { intent: next, opener: openerEl };
  Promise.resolve(backend.sessionPromise).then(() => {
    const waiter = pendingAuthWaiter;
    pendingAuthWaiter = null;
    if (!waiter) return;
    if (backend.user){
      savePendingPlay(waiter.intent);
      resumePendingPlay();
      return;
    }
    if (backend.sessionResolved && backend.connected) openAuthSheet(waiter.opener || null, waiter.intent);
    else if (sessionFailedState() || (backend.sessionResolved && !backend.connected)) toast("errors.connectionUnavailable", undefined, "Connection unavailable.");
  }).catch(() => {
    pendingAuthWaiter = null;
    toast("errors.connectionUnavailable", undefined, "Connection unavailable.");
  });
  return false;
}
function resumePendingPlay(){
  if (!backend.user || !backend.sessionResolved) return;
  const intent = takePendingPlay();
  if (!intent) return;
  const b = bySlug[intent.slug];
  if (!b) return;
  if (intent.action === "picker"){
    openChapterPicker(b);
    return;
  }
  const chNo = Number.isFinite(+intent.chNo) ? Math.max(1, +intent.chNo) : 1;
  const started = startPlayback(intent.slug, chNo, intent.resume !== false, intent.openPlayer !== false);
  if (started && intent.openPlayer !== false) openNpFromMini();
}
async function signOutProfile(){
  libSignOut.disabled=true;
  if(player?.playing)setPlaying(false);
  flushListened();
  try{ await backend.signOut(); location.reload(); }
  catch(error){showToast(T("auth.signOutFailed", { message: error.message }, "Could not sign out: " + error.message));libSignOut.disabled=false;}
}
if (signinForm){
  initSigninForm({ form: signinForm, emailEl: signinEmail, passwordEl: signinPassword, rememberEl: signinRemember, errorEl: signinError, modal: false, googleBtn: signinGoogle, turnstileKey: "signin" });
  libSignOut?.addEventListener("click", signOutProfile);
  paintProfileGate();
}
profileRecoveryRetry?.addEventListener("click", async () => {
  if (profileRetryBusy) return;
  profileRetryBusy = true;
  paintProfileGate();
  try { await backend.loadSession({ force: true, background: true }); } catch {}
  profileRetryBusy = false;
  syncClientState("session-retry");
});
if (authSheetForm){
  initSigninForm({ form: authSheetForm, emailEl: authSheetEmail, passwordEl: authSheetPassword, rememberEl: authSheetRemember, errorEl: authSheetError, modal: true, googleBtn: authSheetGoogle, turnstileKey: "authSheet" });
  authSheetClose?.addEventListener("click", () => dismissAuthDialog(authSheet));
  authSheet.addEventListener("cancel", e => { e.preventDefault(); dismissAuthDialog(authSheet); });
  authSheet.addEventListener("click", e => { if (e.target === authSheet) dismissAuthDialog(authSheet); });
  authSheet.addEventListener("close", onAuthDialogClosed);
}
if (signupForm){
  initSignupForm();
  signupSheetClose?.addEventListener("click", () => dismissAuthDialog(signupSheet));
  signupSheet?.addEventListener("cancel", e => { e.preventDefault(); dismissAuthDialog(signupSheet); });
  signupSheet?.addEventListener("click", e => { if (e.target === signupSheet) dismissAuthDialog(signupSheet); });
  signupSheet?.addEventListener("close", onAuthDialogClosed);
}
bindPasswordToggle("signinPwToggle", "signinPassword");
bindPasswordToggle("authSheetPwToggle", "authSheetPassword");
bindPasswordToggle("signupSheetPwToggle", "signupPassword");
signupPassword?.addEventListener("input", paintSignupStrength);
authSheetRemember?.addEventListener("change", () => { authRememberChoice = authSheetRemember.checked; });
signinRemember?.addEventListener("change", () => { authRememberChoice = signinRemember.checked; });
bindGoogleButton(signinGoogle, { mode: "signin", errorEl: signinError, modal: false, getRemember: () => signinRemember ? signinRemember.checked : true });
bindGoogleButton(authSheetGoogle, { mode: "signin", errorEl: authSheetError, modal: true, getRemember: () => authSheetRemember ? authSheetRemember.checked : true });
bindGoogleButton(signupSheetGoogle, { mode: "signup", errorEl: signupSheetError, modal: true, getRemember: () => authRememberChoice });
registerSubmit?.addEventListener("click", () => {
  pendingPlayIntent = null;
  authIntentSlug = null;
  openSignupSheet(registerSubmit);
});
authSheetRegister?.addEventListener("click", () => openSignupSheet(authSheetRegister, { switch: true }));
signupSheetSignin?.addEventListener("click", () => openAuthSheet(signupSheetSignin, null, { switch: true }));
paintAuthNotes();
if (backend.user){
  try { sessionStorage.removeItem(GOOGLE_MODE_KEY); } catch {}
}
function renderLibrary(){
  const grid = document.getElementById("libraryGrid");
  paintLibUser();
  if (libSub){
    const savedN = books.filter(b => savedSlugs.has(b.slug)).length;
    const progN = Object.keys(readProgress()).filter(s => bySlug[s]).length;
    const parts = [];
    if (savedN) parts.push(T("library.savedCount", { count: savedN }, `${savedN} saved`));
    if (progN) parts.push(T("library.inProgressCount", { count: progN }, `${progN} in progress`));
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
  const resolved = !!backend.sessionResolved;
  const sessionFailed = !resolved && sessionFailedState();
  const loadingState = !entries.length && !resolved && !sessionFailed;
  const errorState = !entries.length && sessionFailed;
  const stateKey = loadingState ? "loading" : errorState ? "error" : "ready";
  // a tab you come back to must look exactly as you left it
  const sig = getLanguage() + "|" + libTab + "|" + stateKey + "|" + (libRetryBusy ? "1" : "0") + "|" + entries.map(e => e.b.slug + ":" + (e.v ? Math.round(e.v.pos) : "")).join(",");
  if (sig === libSig) return;
  const animate = !reduceMotion && !langQuiet && stateKey === "ready" && (libTab !== libSigTab || !grid.children.length);
  libSig = sig;
  libSigTab = libTab;
  if (loadingState){
    grid.setAttribute("aria-hidden", "true");
    grid.innerHTML = [78, 64, 86, 58, 72, 66].map((w, i) => `
      <div class="sk-card sk-reveal" aria-hidden="true">
        <span class="sk sk-cover"></span>
        <span class="sk sk-line" style="--sk-line-w:${w}%"></span>
        <span class="sk sk-line sk-line--sm" style="--sk-line-w:${Math.max(36, w - 30)}%"></span>
      </div>`).join("");
    return;
  }
  grid.removeAttribute("aria-hidden");
  grid.innerHTML = "";
  if (errorState){
    grid.innerHTML = `
      <div class="empty" role="status">
        <p class="empty-title">${escapeHTML(T("errors.connectionUnavailable", undefined, "Connection unavailable."))}</p>
        <button class="recovery-btn" type="button" data-lib-retry ${libRetryBusy ? "disabled" : ""}>${escapeHTML(T("errors.retry", undefined, "Retry"))}</button>
      </div>`;
    grid.querySelector("[data-lib-retry]")?.addEventListener("click", async () => {
      if (libRetryBusy) return;
      libRetryBusy = true;
      libSig = "";
      renderLibrary();
      try { await backend.loadSession({ force: true, background: true }); } catch {}
      libRetryBusy = false;
      libSig = "";
      syncClientState("session-retry");
      if (currentView === "library") renderLibrary();
    });
    return;
  }
  if (!entries.length){
    const savedTab = libTab === "saved";
    grid.innerHTML = `
      <div class="empty">
        <span class="empty-ic" aria-hidden="true">${savedTab
          ? `<svg viewBox="0 0 24 24"><path d="M6.5 3.5h11A1.5 1.5 0 0 1 19 5v16l-7-4.6L5 21V5a1.5 1.5 0 0 1 1.5-1.5Z"/></svg>`
          : `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>`}</span>
        <p class="empty-title">${escapeHTML(savedTab ? T("library.emptySavedTitle", undefined, "Nothing saved yet") : T("library.emptyHistoryTitle", undefined, "No listening history yet"))}</p>
        <p class="empty-copy">${escapeHTML(savedTab ? T("library.emptySavedCopy", undefined, "Tap the bookmark on any book and it will be here when you come back.") : T("library.emptyHistoryCopy", undefined, "Play a chapter and this page remembers where you stopped."))}</p>
        <button class="btn" data-empty-home>${escapeHTML(T("library.browseBooks", undefined, "Browse books"))}</button>
      </div>`;
    grid.querySelector("[data-empty-home]").addEventListener("click", () => setView("home"));
    return;
  }
  entries.forEach(({ b, v }, i) => {
    let resume = "";
    if (v){
      const meta = metaFor(b.slug);
      const ch = progressPoint(meta, v).ch;
      resume = T("library.resumeChapter", { ch: ch.no, total: meta.chapters.length }, `Chapter ${ch.no} of ${meta.chapters.length}`);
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
let communitySeq = 0;
function renderCommunityTrends(){
  if (!commTrends) return;
  commTrends.replaceChildren();
  let added = 0;
  COMMUNITY_FEED.slice(0, 5).forEach((slug, i) => {
    const b = bySlug[slug];
    if (!b) return;
    added++;
    const title = bookTitle(b);
    const li = document.createElement("li");
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "comm-trend";
    btn.setAttribute("aria-label", T("community.openBookAria", { title, author: b.a }, `Open ${title} by ${b.a}`));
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
    const titleEl = document.createElement("strong");
    titleEl.textContent = title;
    const meta = document.createElement("small");
    meta.textContent = `${b.a} · ${uiGenreLabel(b.tags[0])}`;
    copy.append(titleEl, meta);
    btn.append(rank, cover, copy);
    btn.addEventListener("click", () => openDrawer(b));
    li.appendChild(btn);
    commTrends.appendChild(li);
  });
  if (added) commTrends.removeAttribute("aria-hidden");
}
let communityData = null, communityError = false, communityFlight = null;
function paintCommunitySkeleton(){
  if (!commFeed) return;
  commFeed.setAttribute("aria-hidden", "true");
  commFeed.innerHTML = [30, 38, 26, 34].map((w, i) => `
    <li class="sk-post sk-reveal" aria-hidden="true">
      <span class="sk sk-line" style="--sk-line-w:${w}%"></span>
      <span class="sk sk-line sk-post-quote" style="--sk-line-w:${[96, 88, 94, 90][i]}%"></span>
      <span class="sk sk-line sk-post-quote" style="--sk-line-w:${[74, 82, 66, 78][i]}%"></span>
      <span class="sk sk-line sk-line--sm" style="--sk-line-w:44%"></span>
    </li>`).join("");
}
function paintCommunityFeed(){
  if (!commFeed) return;
  commFeed.removeAttribute("aria-hidden");
  commFeed.replaceChildren();
  const list = Array.isArray(communityData) ? communityData : [];
  if (!list.length){
    const li = document.createElement("li");
    li.textContent = T("community.empty", undefined, "No reader comments yet. Open a book to start the discussion.");
    commFeed.append(li);
    return;
  }
  for (const comment of list){
    const b = bySlug[comment.slug];
    if (!b) continue;
    const li = document.createElement("li"), btn = document.createElement("button");
    btn.className = "comm-post"; btn.type = "button"; btn.dataset.slug = b.slug;
    const author = document.createElement("strong"); author.textContent = comment.n || T("profile.defaultName", undefined, "Reader");
    const text = document.createElement("span"); text.className = "comm-quote"; text.textContent = comment.t;
    const book = document.createElement("small"); book.textContent = bookTitle(b) + " · " + agoFrom(comment.at);
    btn.append(author, text, book); btn.addEventListener("click", () => openDrawer(b));
    li.append(btn); commFeed.append(li);
  }
}
function paintCommunityError(){
  if (!commFeed) return;
  commFeed.removeAttribute("aria-hidden");
  commFeed.replaceChildren();
  const li = document.createElement("li");
  li.className = "comm-recovery";
  const row = document.createElement("div");
  row.className = "recovery-inline";
  const msg = document.createElement("span");
  const offline = typeof navigator !== "undefined" && navigator.onLine === false;
  msg.textContent = offline
    ? T("community.offline", undefined, "Community is unavailable offline.")
    : T("errors.connectionUnavailable", undefined, "Connection unavailable.");
  const btn = document.createElement("button");
  btn.type = "button"; btn.className = "recovery-btn";
  btn.textContent = T("errors.retry", undefined, "Retry");
  btn.addEventListener("click", () => { communityError = false; void renderCommunity({ force: true }); });
  row.append(msg, btn);
  li.append(row);
  commFeed.append(li);
}
function loadCommunity({ force = false } = {}){
  if (communityFlight) return communityFlight;
  if (!force && communityData) return Promise.resolve();
  const seq = ++communitySeq;
  communityFlight = backend.request("/api/community").then(result => {
    if (seq !== communitySeq) return;
    communityData = Array.isArray(result?.comments) ? result.comments : [];
    communityError = false;
    if (currentView === "community") paintCommunityFeed();
  }).catch(() => {
    if (seq !== communitySeq) return;
    if (communityData) { if (currentView === "community") paintCommunityFeed(); }
    else { communityError = true; if (currentView === "community") paintCommunityError(); }
  }).finally(() => { communityFlight = null; });
  return communityFlight;
}
function renderCommunity(opts = {}){
  renderCommunityTrends();
  if (!commFeed) return Promise.resolve();
  if (communityData){ paintCommunityFeed(); return Promise.resolve(); }
  if (communityError && !opts.force){ paintCommunityError(); return Promise.resolve(); }
  if (opts.force) communityError = false;
  paintCommunitySkeleton();
  return loadCommunity({ force: true });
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
  const title = bookTitle(b);
  const el = document.createElement("button");
  el.type = "button";
  el.className = "mini-card";
  el.dataset.slug = b.slug;
  el.style.setProperty("--aura", b.c);
  el.setAttribute("aria-label", openDetailsAria(title, b.a));
  el.innerHTML = `
    <span class="mini-art"><img src="${coverFor(b.slug)}" alt="" loading="lazy" decoding="async" width="480" height="640" /></span>
    <span class="mini-title">${escapeHTML(title)}</span>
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
  const sig = (seed ? seed.slug : "") + "|" + getLanguage();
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
    moreTitle.textContent = T("home.moreLike", { title: bookTitle(seed) }, "More like " + bookTitle(seed));
    more.forEach(b => moreRail.appendChild(miniCard(b)));
    enableDragScroll(moreRail);
  }
}

/* ---------- home shelves: fresh chapters ---------- */
const freshRail = document.getElementById("freshRail");

function coverCard(b, s){
  const title = bookTitle(b);
  const el = document.createElement("button");
  el.type = "button";
  el.className = "cover-card";
  el.dataset.slug = b.slug;
  el.setAttribute("aria-label", openDetailsAria(title, b.a));
  el.innerHTML = `
    <span class="cover-art"><img src="${coverFor(b.slug)}" alt="" loading="lazy" decoding="async" width="480" height="640" /></span>
    <span class="cover-title">${escapeHTML(title)}</span>
    <span class="cover-update">${escapeHTML(T("home.availableChapters", { count: s.newCh }, s.newCh + " available chapters"))}</span>`;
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
  const pt = saved && Number.isFinite(saved.pos) ? progressPoint(metaFor(b.slug), saved) : null;
  const val = pt ? T("home.chapterShort", { n: pt.ch.no }, "Ch " + pt.ch.no) : "";
  const title = bookTitle(b);
  const el = document.createElement("button");
  el.type = "button";
  el.className = "recent-row";
  el.dataset.slug = b.slug;
  el.setAttribute("aria-label", openDetailsAria(title, b.a));
  el.innerHTML = `
    <span class="recent-thumb"><img src="${coverFor(b.slug)}" alt="" loading="lazy" decoding="async" width="480" height="640" /></span>
    <span class="recent-main"><span class="recent-title">${escapeHTML(title)}</span><span class="recent-sub">${escapeHTML(b.a)}</span></span>
    ${val ? `<span class="recent-val">${escapeHTML(val)}</span>` : ""}`;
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
  const topMore = document.getElementById("topMore");
  const expanded = !!topMore && topMore.getAttribute("aria-expanded") === "true";
  topList.removeAttribute("aria-hidden");
  topList.innerHTML = ranked.map(({ b, s }, i) => {
    const title = bookTitle(b);
    const listensText = TN("common.listensCount", s.listensN, {}, "{count} listen", "{count} listens");
    const aria = T("home.chartRowAria", { rank: i + 1, title, author: b.a, listens: listensText }, `Rank ${i + 1} — ${title} by ${b.a}, ${listensText}`);
    return `
    <li${i >= 5 && !expanded ? " hidden" : ""}><button class="chart-row" data-slug="${b.slug}" aria-label="${escapeHTML(aria)}">
      <span class="chart-rank${i < 3 ? " is-top" : ""}" aria-hidden="true">${i + 1}</span>
      <span class="chart-thumb"><img src="${coverFor(b.slug)}" alt="" loading="lazy" decoding="async" width="480" height="640" /></span>
      <span class="chart-main"><strong>${escapeHTML(title)}</strong><small>${escapeHTML(b.a)}</small></span>
      <span class="chart-listens" aria-hidden="true">${s.listens}</span>
    </button></li>`;
  }).join("");
  topList.querySelectorAll(".chart-row").forEach(row => {
    row.addEventListener("click", () => openDrawer(bySlug[row.dataset.slug]));
  });
  if (topMore){
    topMore.textContent = expanded
      ? T("home.showFewer", undefined, "Show fewer")
      : T("home.showAllTitles", { count: 10 }, "Show all 10");
    topMore.onclick = () => {
      const nowExpanded = topMore.getAttribute("aria-expanded") === "true";
      topList.querySelectorAll("li").forEach((li, i) => { if (i >= 5) li.hidden = nowExpanded; });
      topMore.setAttribute("aria-expanded", String(!nowExpanded));
      topMore.textContent = nowExpanded ? T("home.showAllTitles", { count: 10 }, "Show all 10") : T("home.showFewer", undefined, "Show fewer");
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
  if (m === 60) return T("time.durationHours", { h: h + 1 }, (h + 1) + "h");
  return h
    ? T("time.durationHoursMinutes", { h, m: String(m).padStart(2, "0") }, h + "h " + String(m).padStart(2, "0") + "m")
    : T("time.durationMinutes", { m }, m + "m");
}
function collectionTotal(c){
  return c.slugs.reduce((sum, s) => sum + (bySlug[s] ? metaFor(s).total : 0), 0);
}
const COLLECTION_KEY = { "classics-weekend": "classicsWeekend", "business-course": "businessCourse", "motivation-reset": "motivationReset", "serials": "serials" };
function collectionText(c){
  const key = "collections." + (COLLECTION_KEY[c.id] || c.id);
  return {
    title: T(key + ".title", undefined, c.title),
    blurb: T(key + ".blurb", undefined, c.blurb)
  };
}
function collectionMetaText(c){
  const total = collectionTotal(c);
  const duration = total > 0 ? fmtTotal(total) : T("collections.noAudio", undefined, "No audio yet");
  return T("collections.meta", { count: c.slugs.length, duration }, `${c.slugs.length} books, ${duration}`);
}

function featureCard(c){
  const { title, blurb } = collectionText(c);
  const el = document.createElement("button");
  el.type = "button";
  el.className = "feature-card";
  el.dataset.collection = c.id;
  el.style.setProperty("--aura", bySlug[c.slugs[0]].c);
  el.style.setProperty("--art", `url('${coverFor(c.slugs[0])}')`);
  el.setAttribute("aria-label", T("collections.cardAria", { title, count: c.slugs.length }, title + " — collection of " + c.slugs.length + " books"));
  const art = c.slugs.map(s => `<span class="feature-cover"><img src="${coverFor(s)}" alt="" loading="lazy" decoding="async" width="480" height="640" /></span>`).join("");
  el.innerHTML = `
    <span class="feature-art" aria-hidden="true">${art}</span>
    <span class="feature-title">${escapeHTML(title)}</span>
    <span class="feature-blurb">${escapeHTML(blurb)}</span>
    <span class="feature-foot"><span>${escapeHTML(collectionMetaText(c))}</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></span>`;
  el.addEventListener("click", () => openCollection(c));
  return el;
}

function buildFeatured(){
  if (!featuredRail) return;
  featuredRail.innerHTML = "";
  COLLECTIONS.forEach(c => featuredRail.appendChild(featureCard(c)));
}

let openCollectionId = null;
function paintCollection(c){
  const { title, blurb } = collectionText(c);
  collectionKicker.textContent = collectionMetaText(c);
  collectionTitle.textContent = title;
  collectionBlurb.textContent = blurb;
  collectionList.innerHTML = "";
  c.slugs.forEach(slug => {
    const b = bySlug[slug];
    if (!b) return;
    const row = document.createElement("button");
    row.type = "button";
    row.className = "collection-row";
    const book = bookTitle(b);
    row.setAttribute("aria-label", openDetailsAria(book, b.a));
    const duration = chapterMedia(slug).length ? fmtTotal(metaFor(slug).total) : T("collections.audioUnavailable", undefined, "Audio unavailable");
    row.innerHTML = `
      <span class="collection-art"><img src="${coverFor(b.slug)}" alt="" loading="lazy" decoding="async" width="480" height="640" /></span>
      <span class="collection-main"><strong>${escapeHTML(book)}</strong><small>${escapeHTML(b.a)}, ${escapeHTML(uiGenreLabel(b.tags[0]))}, ${escapeHTML(duration)}</small></span>
      <svg class="collection-chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>`;
    row.addEventListener("click", () => {
      closeSheet(collectionSheet);
      openDrawer(b);
    });
    collectionList.appendChild(row);
  });
}
function openCollection(c){
  openCollectionId = c.id;
  paintCollection(c);
  openSheet(collectionSheet);
}
if (collectionSheet){
  collectionSheet.addEventListener("close", () => { if (!collectionSheet.open) openCollectionId = null; });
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

function bookSearchBlob(b){
  const entry = backendBooks.get(b.slug);
  const parts = [
    b.t, b.titleKm, b.a,
    ...(b.tags || []), ...(b.tagsKm || []), ...(b.tags || []).map(tag => genreI18nLabel(tag)),
    synopses[b.slug] || "", b.description || "", b.descriptionKm || "", b.synopsisKm || "",
    entry?.description || "", entry?.descriptionKm || "", entry?.synopsisKm || ""
  ];
  return parts.filter(Boolean).join("\n").toLowerCase();
}
function matchBooks(q){
  const s = q.trim().toLowerCase();
  if (!s) return [];
  return books.filter(b => bookSearchBlob(b).includes(s)).slice(0, 8);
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
  books.forEach(b => (b.tagsKm || []).forEach(t => tagSet.add(t)));
  const tagHits = [...tagSet].filter(t => t.toLowerCase().includes(ql) || genreI18nLabel(t).toLowerCase().includes(ql)).slice(0, 4);
  const authorHits = [...new Set(books.map(b => b.a))].filter(a => a.toLowerCase().includes(ql)).slice(0, 2);
  const sugHTML = (tagHits.length || authorHits.length) ? `
    <div class="search-sug">
      ${tagHits.length ? `<div class="sug-row"><span class="sug-label">${escapeHTML(T("search.categories", undefined, "Categories"))}</span>${tagHits.map(t => `<button type="button" class="chip sug-chip" data-sug-tag="${escapeHTML(t)}">${escapeHTML(uiGenreLabel(t))}</button>`).join("")}</div>` : ""}
      ${authorHits.length ? `<div class="sug-row"><span class="sug-label">${escapeHTML(T("search.authors", undefined, "Authors"))}</span>${authorHits.map(a => `<button type="button" class="chip sug-chip" data-sug-author="${escapeHTML(a)}">${escapeHTML(a)}</button>`).join("")}</div>` : ""}
    </div>` : "";
  const rowsHTML = searchHits.map((b, i) => `
    <button class="search-row" role="option" data-search="${b.slug}" id="searchOpt${i}" aria-selected="false" style="--i:${Math.min(i, 8)}">
      <span class="search-thumb"><img src="${coverFor(b.slug)}" alt="" decoding="async" /></span>
      <span class="search-main"><strong>${hi(bookTitle(b))}</strong><small>${escapeHTML(b.a)} · ${escapeHTML(displayTags(b).join(" · "))}</small></span>
      <svg class="search-row-go" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>
    </button>`).join("");
  searchResults.classList.toggle("is-entering", searchEnter);
  searchEnter = false;
  if (searchHits.length){
    searchResults.innerHTML = `${sugHTML}<p class="search-meta"><span>${escapeHTML(TN("search.titlesCount", searchHits.length, {}, "{count} title", "{count} titles"))}</span><span class="search-meta-q"></span></p><div class="search-list">${rowsHTML}</div>`;
    searchResults.querySelector(".search-meta-q").textContent = T("search.forQuery", { query }, `for “${query}”`);
  } else if (!backend.catalogAvailable){
    const failed = backend.catalogState === "error" || backend.catalogState === "offline";
    if (failed){
      const offline = backend.catalogState === "offline" || backend.catalogError?.status === 0 || (typeof navigator !== "undefined" && navigator.onLine === false);
      searchResults.innerHTML = sugHTML;
      const box = document.createElement("div");
      box.className = "search-recovery";
      box.setAttribute("role", "status");
      const msg = document.createElement("span");
      msg.textContent = offline
        ? T("errors.connectionUnavailable", undefined, "Connection unavailable.")
        : T("errors.unableLoadBooks", undefined, "Unable to load books.");
      const retry = document.createElement("button");
      retry.type = "button"; retry.className = "recovery-btn";
      retry.textContent = T("errors.retry", undefined, "Retry");
      retry.addEventListener("click", async () => {
        if (retry.disabled) return;
        retry.disabled = true;
        try { await backend.loadCatalog({ force: true }); } catch {}
        syncClientState("catalog-retry");
        if (searchOverlay.open) renderSearch();
      });
      box.append(msg, retry);
      searchResults.appendChild(box);
      return;
    }
    searchResults.innerHTML = sugHTML + `<div class="search-list" aria-hidden="true">${[72, 64, 80].map((w, i) => `
      <div class="search-sk-row sk-reveal" aria-hidden="true">
        <span class="sk search-sk-thumb"></span>
        <span class="search-sk-copy">
          <span class="sk sk-line" style="--sk-line-w:${w}%"></span>
          <span class="sk sk-line sk-line--sm" style="--sk-line-w:${Math.max(36, w - 28)}%"></span>
        </span>
      </div>`).join("")}</div>`;
    return;
  } else {
    searchResults.innerHTML = sugHTML;
    // the query is user input: it never travels through innerHTML
    const empty = document.createElement("div");
    empty.className = "search-empty";
    empty.setAttribute("role", "status");
    const title = document.createElement("strong");
    title.textContent = T("search.noResultsTitle", { query }, `Nothing for “${query}” yet.`);
    const sub = document.createElement("span");
    sub.textContent = T("search.noResultsHint", undefined, "Try an author, a genre or a shorter title.");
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
  label.textContent = T("search.browseGenres", undefined, "Browse genres");
  head.append(label);
  const grid = document.createElement("div");
  grid.className = "genre-index";
  tagCounts().slice(0, 8).forEach(([name, count]) => {
    const row = document.createElement("button");
    row.type = "button";
    row.className = "genre-row";
    const t = document.createElement("span");
    t.className = "genre-name";
    t.textContent = uiGenreLabel(name);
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
  intro.innerHTML = `<h2 class="search-intro-title">${TH("search.introTitle", undefined, "Search the <em>shelves</em>.")}</h2><p class="search-intro-sub">${TH("search.introSub", { count: books.length }, `${books.length} titles. Find them by name, author, genre or opening line.`)}</p>`;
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
    clear.textContent = T("search.clear", undefined, "Clear");
    clear.addEventListener("click", () => {
      try { appStorage.removeItem(RECENT_KEY); } catch {}
      renderSearch();
      searchInput.focus();
    });
    searchResults.appendChild(searchChipRow(T("search.recent", undefined, "Recent"), recent, pick, clear));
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
  if (e.key === "Escape"){ e.preventDefault(); closeSearch(); return; }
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
let toastEl = null, toastTimer = 0, lastToast = null;
function showToast(msg){
  if (!toastEl){
    toastEl = document.createElement("div");
    toastEl.className = "toast";
    toastEl.setAttribute("role", "status");
    document.body.appendChild(toastEl);
  }
  lastToast = null;
  toastEl.textContent = msg;
  toastEl.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove("show"), 2400);
}
function toast(key, params, fallback){
  const msg = T(key, params, fallback);
  showToast(msg);
  lastToast = { key, params, fallback };
  return msg;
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
    toast("toast.linkCopied", undefined, "Link copied");
  } catch {
    toast("toast.copyFailed", undefined, "Copy failed");
  }
}
function bookmarkChapterAt(slug, no){
  if(!chapterMedia(slug).length){toast("toast.noChapterToBookmark", undefined, "No available chapter to bookmark.");return;}
  const meta = metaFor(slug);
  const ch = meta.chapters[no - 1];
  if (!ch) return;
  const map = readBookmarks();
  const list = map[slug] || [];
  if (list.some(x => x.pos === ch.start)){
    toast("toast.alreadyBookmarked", undefined, "Already bookmarked");
    return;
  }
  map[slug] = [{ pos: ch.start, ch: no, at: Date.now() }, ...list].slice(0, 20);
  writeBookmarks(map);
  toast("toast.chapterBookmarked", { no }, `Chapter ${no} bookmarked`);
}

function paintSeal(el, saved){
  el.classList.toggle("is-saved", saved);
  el.setAttribute("aria-pressed", String(saved));
  el.setAttribute("aria-label", savedAria(saved));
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
      btn.setAttribute("aria-label", savedAria(on));
    }
    card.setAttribute("aria-label", openDetailsAria(bookTitle(b), b.a, on ? T("book.ariaSavedSuffix", undefined, ", saved") : ""));
  });
  document.querySelectorAll(".short").forEach(s => {
    const on = savedSlugs.has(s.dataset.slug);
    s.querySelectorAll('[data-act="save"]').forEach(btn => {
      btn.classList.toggle("is-saved", on);
      btn.setAttribute("aria-pressed", String(on));
      btn.setAttribute("aria-label", savedAria(on));
      const label = btn.querySelector(".act-label");
      if (label) label.textContent = on ? T("book.savedLabel", undefined, "Saved") : T("book.saveLabel", undefined, "Save");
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
  announce(saved ? T("book.savedAnnounce", undefined, "Saved to library") : T("book.removedAnnounce", undefined, "Removed from library"));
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
    const chapters = actual.map(c=>{const item={no:c.no,t:chapterTitleText(c.title,c.titleKm),titleKm:c.titleKm||"",start:acc,dur:c.duration,audioUrl:c.audioUrl,hasText:c.hasText,paid:!!c.paid};acc+=c.duration;return item;});
    const meta={total:acc,chapters};
    metaCache.set(slug,meta);
    return meta;
  }
  const meta={total:0,chapters:[{no:1,t:T("book.notYetAvailable",undefined,"Not yet available"),start:0,dur:0}]};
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
  if (h){ const mm = String(m).padStart(2, "0"); return T("time.leftHoursMinutes", { h, m: mm }, `${h}h ${mm}m left`); }
  if (m) return T("time.leftMinutes", { m }, `${m}m left`);
  return T("time.leftSeconds", { s: sec }, `${sec}s left`);
}
function miniSubText(no, left){
  return T("player.miniSub", { n: no, left }, `Chapter ${no}, ${left}`);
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

let deferredPlayer = null;
const transcriptFailures = new Set();
function readStoredPlayer(){
  try {
    const p = JSON.parse(appStorage.getItem(PLAYER_KEY) || "null");
    if (!p || typeof p.slug !== "string" || !Number.isFinite(p.pos)) return null;
    if (bySlug[p.slug] && chapterMedia(p.slug).length){
      const meta = metaFor(p.slug);
      const ch = savedChapter(meta, p);
      return { slug: p.slug, ch: ch.no, pos: Math.min(ch.start + ch.dur, Math.max(ch.start, p.pos)), speed: p.speed || 1, playing: false };
    }
    if (bySlug[p.slug] || !backend.catalogAvailable){
      return {
        slug: p.slug,
        ch: Number.isFinite(p.ch) ? Math.max(1, Math.round(p.ch)) : 1,
        pos: Math.max(0, p.pos),
        speed: p.speed || 1,
        playing: false
      };
    }
  } catch {}
  return null;
}
let player = (() => {
  const p = readStoredPlayer();
  if (!p) return null;
  if (bySlug[p.slug] && chapterMedia(p.slug).length) return p;
  deferredPlayer = p;
  return null;
})();
function rehydratePlayerFromStorage(){
  if (player || !deferredPlayer) return;
  const slug = deferredPlayer.slug;
  if (!bySlug[slug]){
    if (backend.catalogAvailable) deferredPlayer = null;
    return;
  }
  if (!chapterMedia(slug).length){
    if (backend.catalogAvailable) deferredPlayer = null;
    return;
  }
  const meta = metaFor(slug);
  const ch = savedChapter(meta, deferredPlayer);
  player = {
    slug,
    ch: ch.no,
    pos: Math.min(ch.start + ch.dur, Math.max(ch.start, deferredPlayer.pos)),
    speed: deferredPlayer.speed || 1,
    playing: false
  };
  deferredPlayer = null;
  if (playerEl){
    playerEl.hidden = false;
    root.classList.add("has-player");
    paintPlayer();
  }
}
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
function setBuffering(on){
  on = !!on;
  if (audioBuffering === on) return;
  audioBuffering = on;
  if (playerEl) playerEl.classList.toggle("is-buffering", on);
  if (np) np.classList.toggle("is-buffering", on);
  if (pPlay) pPlay.setAttribute("aria-busy", on ? "true" : "false");
  if (npPlay) npPlay.setAttribute("aria-busy", on ? "true" : "false");
  if (on && pSub && player){
    pSub.textContent = T("player.audioBuffering", undefined, "Audio buffering");
  } else if (!on && pSub && player){
    const meta = metaFor(player.slug);
    const active = activeChapter(meta);
    const elapsed = Math.min(active.dur, Math.max(0, player.pos - active.start));
    pSub.textContent = miniSubText(active.ch.no, fmtLeft(active.dur - elapsed));
  }
  cloneSync();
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
  announce(T("player.chapterFinished", { no: active.ch.no }, "Chapter "+active.ch.no+" finished"));
}
function applyMediaSeek(seconds){
  seekPending=Math.max(0,seconds);
  if(audio.readyState>=1){
    try{ audio.currentTime=Math.min(seekPending,Number.isFinite(audio.duration)?audio.duration:seekPending);lastMediaTime=audio.currentTime;seekPending=null; }catch{}
  }
}
audio.addEventListener("loadedmetadata",()=>{if(seekPending!==null)applyMediaSeek(seekPending);});
audio.addEventListener("ended",()=>{setBuffering(false);finishChapter();});
audio.addEventListener("error",()=>{setBuffering(false);if(player?.playing)playbackError(T("player.audioLoadError",undefined,"Audio could not load. Try again."));});
audio.addEventListener("waiting",()=>{if(player?.playing)setBuffering(true);});
audio.addEventListener("stalled",()=>{if(player?.playing)setBuffering(true);});
audio.addEventListener("loadstart",()=>{if(player?.playing)setBuffering(true);});
audio.addEventListener("playing",()=>{setBuffering(false);});
audio.addEventListener("canplay",()=>{setBuffering(false);});
function advance(now){
  if(!player||!player.playing)return false;
  if(timerEnd&&Date.now()>=timerEnd){timerEnd=0;setPlaying(false);announce(T("player.sleepTimerEnded",undefined,"Sleep timer ended"));return false;}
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
  if(!backend.user){
    stopEngine();
    if(player){player.playing=false;savePlayer();paintPlayer();}
    ensurePlaybackAuth({ action:"play", slug:player.slug, chNo:player.ch, resume:true, openPlayer:true });
    return;
  }
  const active=activeMedia();
  if(!active){playbackError(T("player.audioUnavailable",undefined,"Audio is not available for this title yet."));return;}
  const key=player.slug+":"+active.ch.no;
  const attempt=++audioAttempt;
  if(active.ch.paid){
    const slug=player.slug;
    const allowed=await ensureChapterAccess(slug,active.ch.no);
    if(attempt!==audioAttempt||!player?.playing)return;
    if(allowed===null){playbackError(T("errors.connectionUnavailable",undefined,"Connection unavailable."));return;}
    if(!allowed){playbackError(T("player.chapterLocked",undefined,"Chapter is locked. Subscribe to the Monthly Pass to listen."));return;}
  }
  if(key!==audioKey){
    audio.pause();audioKey=key;audio.src=active.ch.audioUrl;lastMediaTime=0;
  }
  if(audio.readyState<3)setBuffering(true);
  audio.playbackRate=player.speed;
  applyMediaSeek(player.pos-active.start);
  audio.play().then(()=>{
    if(attempt!==audioAttempt||!player?.playing)return;
    setBuffering(false);
    startClock();
    if(backend.user)void backend.request("/api/books/"+player.slug+"/listens",{method:"POST",data:{chapter:player.ch}}).catch(()=>{});
  }).catch(()=>{if(attempt===audioAttempt&&player?.playing)playbackError(T("player.playbackStartFailed",undefined,"Playback could not start. Tap play to retry."));});
}
function stopEngine(){audioAttempt++;stopClock();audio.pause();if(audioBuffering)setBuffering(false);}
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
          <span class="bm-ch">${escapeHTML(T("player.chapterShort", { n: ch.no }, `Chapter ${ch.no}`))}</span>
          <span class="bm-time">${fmt(t)}</span>
        </button>
        <button class="bm-del" data-bmdel="${i}" aria-label="${escapeHTML(T("player.removeBookmarkAria", undefined, "Remove bookmark"))}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7L7 17"/></svg></button>
      </div>`;
      }).join("")
    : `<p class="bm-empty">${escapeHTML(T("player.bookmarkEmpty", undefined, "Bookmark a position from the player."))}</p>`;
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
    announce(T("player.bookmarkRemoved", undefined, "Bookmark removed"));
  }));
}
if (tocBookmark){
  tocBookmark.addEventListener("click", () => {
    if (!player) return;
    const meta = metaFor(player.slug);
    const map = readBookmarks();
    const list = map[player.slug] || [];
    if (list.some(x => Math.abs(x.pos - player.pos) < 5)){
      announce(T("player.alreadyBookmarkedHere", undefined, "Already bookmarked here"));
      return;
    }
    const ch = activeChapter(meta).ch.no;
    map[player.slug] = [{ pos: player.pos, ch, at: Date.now() }, ...list].slice(0, 20);
    writeBookmarks(map);
    renderBookmarks();
    tocBookmark.textContent = T("player.bookmarked", undefined, "Bookmarked");
    setTimeout(() => { tocBookmark.textContent = T("player.bookmarkPosition", undefined, "Bookmark this position"); }, 1200);
    announce(T("player.bookmarkAdded", undefined, "Bookmark added"));
  });
}
let listBuiltFor = "";
let tocPickerSlug = null;
let scrubbing = false;
let timerMin = 0;
let timerEnd = 0;

function startPlayback(slug, chNo, resume, openPlayer = true){
  const b = bySlug[slug];
  if (!backend.user){
    ensurePlaybackAuth({ action: "play", slug, chNo: Math.max(1, chNo || 1), resume: !!resume, openPlayer: openPlayer !== false });
    return false;
  }
  if (!b) return false;
  if (!chapterMedia(slug).length){toast("player.audioNotAvailable", undefined, "Audio is not available for this title yet.");return false;}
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
  announce(T("player.nowPlaying", { title: bookTitle(b), ch: ch.no }, "Now playing: " + bookTitle(b) + ", chapter " + ch.no));
  return true;
}

async function startPlaybackWhenReady(slug, chNo, resume, openPlayer = true, after){
  const requestedNo = Number.isFinite(+chNo) ? Math.max(1, Math.round(+chNo)) : 1;
  if (!backend.user){
    ensurePlaybackAuth({ action: "play", slug, chNo: requestedNo, resume: !!resume, openPlayer: openPlayer !== false });
    return false;
  }
  if (!bySlug[slug] || !chapterMedia(slug).length){
    if (!backend.catalogAvailable){
      if (backend.catalogState === "error" || backend.catalogState === "offline"){
        toast("errors.connectionUnavailable", undefined, "Connection unavailable.");
        return false;
      }
      try { await backend.catalogPromise; } catch {}
      syncClientState("catalog");
      if (!bySlug[slug] || !chapterMedia(slug).length){
        if (backend.catalogAvailable){
          toast("player.audioNotAvailable", undefined, "Audio is not available for this title yet.");
        } else {
          const offline = backend.catalogState === "offline" || backend.catalogError?.status === 0 || (typeof navigator !== "undefined" && navigator.onLine === false);
          toast(offline ? "errors.connectionUnavailable" : "errors.unableLoadBooks", undefined, offline ? "Connection unavailable." : "Unable to load books.");
        }
        return false;
      }
    } else {
      if (!bySlug[slug]) return false;
      toast("player.audioNotAvailable", undefined, "Audio is not available for this title yet.");
      return false;
    }
  }
  const started = startPlayback(slug, requestedNo, resume, openPlayer);
  if (started && typeof after === "function") after();
  return started;
}

function setPlaying(on){
  if (!player) return;
  if (on && !backend.user){
    ensurePlaybackAuth({ action: "play", slug: player.slug, chNo: player.ch, resume: true, openPlayer: true });
    return;
  }
  if (on){
    const meta = metaFor(player.slug);
    const active = activeChapter(meta);
    if (player.pos >= active.end - .25){
      const next = meta.chapters[active.ch.no];
      if (next){ player.ch = next.no; player.pos = next.start; }
      else player.pos = active.start;
    }
  }
  if (!on) setBuffering(false);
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
  if (play && !backend.user){
    stopEngine();
    player.playing = false;
    savePlayer();
    paintPlayer();
    ensurePlaybackAuth({ action: "play", slug: player.slug, chNo: Math.max(1, no || 1), resume: false, openPlayer: true });
    return;
  }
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
  pTitle.textContent = bookTitle(b);
  pSub.textContent = audioBuffering ? T("player.audioBuffering", undefined, "Audio buffering") : miniSubText(ch.no, fmtLeft(active.dur - elapsed));
  playerOpen.setAttribute("aria-label", T("player.openNowPlaying", { title: bookTitle(b) }, `Open now playing: ${bookTitle(b)}`));
  // the player surfaces take their palette from the cover's chroma
  playerEl.style.setProperty("--aura", b.c);
  np.style.setProperty("--aura", b.c);
  setBarProgress(pct / 100);
  playerEl.classList.toggle("is-playing", player.playing);
  playerEl.classList.toggle("is-buffering", audioBuffering);
  np.classList.toggle("is-buffering", audioBuffering);
  pPlay.setAttribute("aria-label", player.playing ? T("player.pause", undefined, "Pause") : T("player.play", undefined, "Play"));
  npPlay.setAttribute("aria-label", pPlay.getAttribute("aria-label"));
  cloneSync();

  if (np.open){
    /* Re-writing the same cover or title replaces the image source and the text
       node, which repaints the poster and the heading for nothing — on the frame
       the sheet lifts off, that reads as the title and the poster refreshing. */
    const cover = `${coverFor(b.slug)}`;
    if (npArt.getAttribute("src") !== cover){
      npArt.src = cover;
    }
    npArt.alt = T("book.coverAlt", { title: bookTitle(b) }, `${bookTitle(b)} cover`);
    setText(npTitle, bookTitle(b));
    setText(npAuthor, b.a);
    setText(npChapter, T("player.chapterOfTotal", { n: ch.no, total: meta.chapters.length }, `Chapter ${ch.no} of ${meta.chapters.length}`));
    if (ch.no !== npShownCh){
      npShownCh = ch.no;
      np.classList.remove("is-turning");
      void np.offsetWidth;
      np.classList.add("is-turning");
      setTimeout(() => np.classList.remove("is-turning"), 320);
    }
    setText(npLabel, T("player.chapterLabel", { n: ch.no, title: chapterLabel(ch) }, `Chapter ${ch.no}, ${chapterLabel(ch)}`));
    const loadingText = T("player.loadingChapterText", undefined, "Loading chapter text…");
    const noText = T("player.chapterTextUnavailable", undefined, "Chapter text is not available.");
    const tkey = b.slug + ":" + ch.no;
    const tErr = T("reader.textLoadFailed", undefined, "Chapter text could not load. Reopen the reader when connected.");
    const quote = active.ch.hasText ? (transcripts.get(tkey) || (transcriptFailures.has(tkey) ? tErr : loadingText)) : noText;
    if(active.ch.hasText && !transcripts.has(tkey) && !transcriptPromises.has(tkey) && !transcriptFailures.has(tkey)){
      void loadTranscript(b.slug,ch.no).then(()=>{if(player?.slug===b.slug&&player.ch===ch.no)paintPlayer();}).catch(()=>{transcriptFailures.add(tkey);if(player?.slug===b.slug&&player.ch===ch.no)paintPlayer();});
    }
    setText(npPassageBase, quote);
    setText(npPassageRead, quote);
    if (npQuote) setText(npQuote, `“${quote}”`);
    npPassageRead.style.setProperty("--read", "0%");
    npRange.max = String(Math.max(1, Math.round(active.dur)));
    if (!scrubbing) npRange.value = String(Math.round(elapsed));
    npRange.setAttribute("aria-valuetext", T("player.rangeAria", { pos: fmt(elapsed), dur: fmt(active.dur), n: ch.no }, `${fmt(elapsed)} of ${fmt(active.dur)}, chapter ${ch.no}`));
    npRange.style.setProperty("--fill", pct.toFixed(2) + "%");
    npPos.textContent = fmt(elapsed);
    npDur.textContent = fmt(active.dur);
    npSpeedVal.textContent = `${player.speed}×`;
    npTimerVal.textContent = timerEnd
      ? T("time.minutesShort", { m: Math.max(1, Math.ceil((timerEnd - Date.now()) / 60000)) }, `${Math.max(1, Math.ceil((timerEnd - Date.now()) / 60000))}m`)
      : T("player.timer", undefined, "Timer");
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
          <span class="np-ch-name">${escapeHTML(chapterLabel(c))}</span>
          <span class="np-ch-dur">${fmt(c.dur)}${c.paid?"":" · "+escapeHTML(T("toc.free", undefined, "Free"))}</span>
        </button>`).join("");
      npList.querySelectorAll(".np-ch").forEach(row => row.addEventListener("click", () => {
        const no = +row.dataset.ch;
        goToChapter(no, meta.chapters[no - 1].start, true);
        animateClose(toc);
      }));
    }
    if (toc.open){
      tocMeta.textContent = TN("player.tocMeta", meta.chapters.length, { title: bookTitle(b) }, `${bookTitle(b)}, {count} chapter`, `${bookTitle(b)}, {count} chapters`);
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
  if (!audioBuffering) pSub.textContent = miniSubText(active.ch.no, fmtLeft(active.dur - elapsed));
  if (np.open){
    npPos.textContent = fmt(elapsed);
    npRange.setAttribute("aria-valuetext", T("player.rangeAria", { pos: fmt(elapsed), dur: fmt(active.dur), n: active.ch.no }, `${fmt(elapsed)} of ${fmt(active.dur)}, chapter ${active.ch.no}`));
    // No word-level highlighting without timestamped narration metadata.
    npPassageRead.style.setProperty("--read","0%");
    npTimerVal.textContent = timerEnd
      ? T("time.minutesShort", { m: Math.max(1, Math.ceil((timerEnd - Date.now()) / 60000)) }, `${Math.max(1, Math.ceil((timerEnd - Date.now()) / 60000))}m`)
      : T("player.timer", undefined, "Timer");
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
    (playerEl.classList.contains("is-playing") ? " is-playing" : "") +
    (playerEl.classList.contains("is-buffering") ? " is-buffering" : "");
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
  npBarClone.classList.toggle("is-buffering", playerEl.classList.contains("is-buffering"));
  const cloneTrack = npBarClone.querySelector(".player-track");
  if (cloneTrack && playerOpen) cloneTrack.setAttribute("aria-label", playerOpen.getAttribute("aria-label") || "");
  const clonePlay = npBarClone.querySelector(".player-btn");
  if (clonePlay && pPlay){
    clonePlay.setAttribute("aria-label", pPlay.getAttribute("aria-label") || "");
    clonePlay.setAttribute("aria-busy", playerEl.classList.contains("is-buffering") ? "true" : "false");
  }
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
    announce(T("player.closed", undefined, "Player closed"));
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
  announce(T("player.jumpedChapter", { n: next.no, total: meta.chapters.length, title: chapterLabel(next) }, `Chapter ${next.no} of ${meta.chapters.length}: ${chapterLabel(next)}`));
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
  announce(timerMin ? T("player.sleepTimerSet", { m: timerMin }, `Sleep timer ${timerMin} minutes`) : T("player.sleepTimerOff", undefined, "Sleep timer off"));
});
npSpeed.addEventListener("click", () => {
  if (!player) return;
  const i = SPEEDS.indexOf(player.speed);
  player.speed = SPEEDS[(i + 1) % SPEEDS.length];
  audio.playbackRate=player.speed;
  savePlayer();
  paintPlayer();
  bumpValue(npSpeedVal);
  announce(T("player.speedChanged", { speed: player.speed }, "Speed " + player.speed + "×"));
});

function restorePlayer(){
  rehydratePlayerFromStorage();
  if (!player) return;
  playerEl.hidden = false;
  root.classList.add("has-player");
  paintPlayer();
}

/* ---------- book details sheet ---------- */
function resumeLine(slug){
  if(!chapterMedia(slug).length){
    if(!backend.catalogAvailable){
      if(backend.catalogState==="error"||backend.catalogState==="offline"){
        const offline=backend.catalogState==="offline"||backend.catalogError?.status===0||(typeof navigator!=="undefined"&&navigator.onLine===false);
        return offline?T("errors.connectionUnavailable",undefined,"Connection unavailable."):T("errors.unableLoadBooks",undefined,"Unable to load books.");
      }
      return T("common.loading", undefined, "Loading…");
    }
    return T("book.audioNotYetAvailable", undefined, "Audio not yet available");
  }
  const saved = readProgress()[slug];
  if (!saved || !Number.isFinite(saved.pos)) return T("book.startsAtChapter", { n: 1 }, "Starts at Chapter 1");
  const pt = progressPoint(metaFor(slug), saved);
  const elapsed = pt.pos - pt.ch.start;
  return elapsed >= 1
    ? T("book.resumeAtChapter", { n: pt.ch.no, time: fmt(elapsed) }, "Resume at Chapter " + pt.ch.no + ", " + fmt(elapsed))
    : T("book.startsAtChapter", { n: pt.ch.no }, "Starts at Chapter " + pt.ch.no);
}

function relatedBooks(b){
  return books.filter(x => x.slug !== b.slug && x.tags.includes(b.tags[0])).slice(0, 3);
}

/* ---------- shared book comments ---------- */
function agoFrom(ms){
  const s = Math.max(0, Math.round((Date.now() - ms) / 1000));
  if (s < 60) return T("time.justNow", undefined, "just now");
  const m = Math.round(s / 60);
  if (m < 60) return T("time.minutesAgo", { m }, m + "m ago");
  const h = Math.round(m / 60);
  if (h < 24) return T("time.hoursAgo", { h }, h + "h ago");
  const d = Math.round(h / 24);
  if (d === 1) return T("time.yesterday", undefined, "Yesterday");
  if (d < 7) return T("time.daysAgo", { d }, d + "d ago");
  const w = Math.round(d / 7);
  return T("time.weeksAgo", { w }, w + "w ago");
}
/* Counts come from actual authenticated playback starts, deduplicated per day. */
function catalogStats(b){
  const book=backendBooks.get(b.slug);
  const listens=book?.listens||0;
  return {rating:book?.rating==null?"—":Number(book.rating).toFixed(1),listensN:listens,listens:String(listens),fresh:book?.chapters?.length?0:7,newCh:book?.chapters?.length||0};
}
let sheetShownSlug = "";
const commentCache = new Map();
function loadBookComments(slug, { force = false } = {}){
  if (!force && commentCache.has(slug)) return Promise.resolve(commentCache.get(slug));
  if (commentPromises.has(slug)) return commentPromises.get(slug);
  if (!force && commentErrors.has(slug)) return Promise.reject(new Error("comments-unavailable"));
  if (force) commentErrors.delete(slug);
  const p = backend.request("/api/books/" + slug + "/comments").then(result => {
    const list = Array.isArray(result?.comments) ? result.comments : [];
    commentCache.set(slug, list);
    commentErrors.delete(slug);
    return list;
  }).catch(error => {
    commentErrors.add(slug);
    throw error || new Error("comments-unavailable");
  }).finally(() => { commentPromises.delete(slug); });
  commentPromises.set(slug, p);
  return p;
}
const sheetAccessCache = new Map();
const sheetRatingCache = new Map();
function renderSheet(b, opts){
  const sameOpen = sheetShownSlug === b.slug && drawer.open;
  const keepScroll = sameOpen ? inner.scrollTop : 0;
  const prevRating = sameOpen ? (inner.querySelector("#bookRatingSelect")?.value || "") : "";
  const prevComment = sameOpen ? (inner.querySelector("#bookCommentInput")?.value || "") : "";
  const prevActive = sameOpen && document.activeElement && inner.contains(document.activeElement) ? document.activeElement.id : "";
  sheetShownSlug = b.slug;
  const isSaved = savedSlugs.has(b.slug);
  inner.style.setProperty("--aura", b.c);
  const stats = catalogStats(b);
  const chapterList = chapterMedia(b.slug);
  const title = bookTitle(b);
  const tags = displayTags(b);
  const synopsis = bookDescription(b.slug) || bookFallbackSynopsis(b);
  const genreLabel = uiGenreLabel(b.tags[0]);
  inner.innerHTML = `
    <div class="sheet-grab" aria-hidden="true"><span></span></div>
    <div class="sheet-tools">
      <button class="sheet-close" id="drawerClose" aria-label="${escapeHTML(T("book.closeDetails", undefined, "Close details"))}">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>
      </button>
      <button class="seal" id="drawerSave" aria-pressed="${isSaved}" aria-label="${escapeHTML(savedAria(isSaved))}">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 3.5h11A1.5 1.5 0 0 1 19 5v16l-7-4.6L5 21V5a1.5 1.5 0 0 1 1.5-1.5Z"/></svg>
      </button>
      <button class="sheet-copy" id="drawerShare" aria-label="${escapeHTML(T("book.share", undefined, "Share"))}">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V3.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path d="m8 7 4-3.5L16 7" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><path d="M6.5 11H5.3A1.8 1.8 0 0 0 3.5 12.8v6.4a1.8 1.8 0 0 0 1.8 1.8h13.4a1.8 1.8 0 0 0 1.8-1.8v-6.4a1.8 1.8 0 0 0-1.8-1.8h-1.2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>
      </button>
    </div>
    <div class="sheet-hero" style="--aura:${b.c}">
      <div class="sheet-art"><img src="${coverFor(b.slug)}" alt="${escapeHTML(T("book.coverAlt", { title }, `${title} cover`))}" /></div>
      <div class="sheet-meta">
        <p class="sheet-tags">${tags.map(t => `<span>${escapeHTML(t)}</span>`).join("")}</p>
        <h2 id="bookDetailTitle">${escapeHTML(title)}</h2>
        <p class="sheet-author">${escapeHTML(b.a)}</p>
      </div>
    </div>
    <div class="sheet-stats" role="group" aria-label="${escapeHTML(T("book.statsAria", undefined, "Book statistics"))}">
      <div class="sheet-stat"><b id="bookRating">${stats.rating}</b><span>${escapeHTML(T("book.ratingLabel", undefined, "Rating / 10"))}</span></div>
      <div class="sheet-stat"><b>${stats.listens}</b><span>${escapeHTML(T("book.listensLabel", undefined, "Listens"))}</span></div>
      <div class="sheet-stat"><b>${chapterList.length}</b><span>${escapeHTML(T("book.chaptersLabel", undefined, "Chapters"))}</span></div>
    </div>
    <div class="sheet-actions">
      <button class="btn-demo" id="drawerPlay">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5-11-6.5Z" fill="currentColor" stroke="none"/></svg>
        ${escapeHTML(T("book.listen", undefined, "Listen"))}
      </button>
      <button class="sheet-read" id="drawerRead" type="button" aria-haspopup="dialog" aria-label="${escapeHTML(T("book.readChapter", undefined, "Read chapter"))}">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 6.5C10.4 5.4 8.3 5 6 5c-.9 0-1.7.1-2.5.3v13c.8-.2 1.6-.3 2.5-.3 2.3 0 4.4.4 6 1.5 1.6-1.1 3.7-1.5 6-1.5.9 0 1.7.1 2.5.3v-13c-.8-.2-1.6-.3-2.5-.3-2.3 0-4.4.4-6 1.5Z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M12 6.5v13" fill="none" stroke="currentColor" stroke-width="1.7"/></svg>
        <span>${escapeHTML(T("book.read", undefined, "Read"))}</span>
      </button>
    </div>
    <p class="resume-note">${escapeHTML(resumeLine(b.slug))}</p>
    <div class="pass-entry" id="drawerPassEntry" hidden></div>
    <form class="book-rating" id="bookRatingForm">
      <label for="bookRatingSelect">${escapeHTML(T("book.yourRating", undefined, "Your rating"))}</label>
      <select id="bookRatingSelect" aria-label="${escapeHTML(T("book.ratingAria", undefined, "Rating out of 10"))}"><option value="">${escapeHTML(T("book.choose", undefined, "Choose"))}</option>${Array.from({length:10},(_,i)=>'<option value="'+(i+1)+'">'+(i+1)+' / 10</option>').join("")}</select>
      <button type="submit">${escapeHTML(T("book.rate", undefined, "Rate"))}</button>
    </form>
    <p class="blurb">${escapeHTML(synopsis)}</p>
    <section class="book-comments" aria-label="${escapeHTML(T("book.comments", undefined, "Comments"))}">
      <h3 class="sub-head">${escapeHTML(T("book.comments", undefined, "Comments"))} <span class="bc-count" id="bookCommentCount"></span></h3>
      <div class="bc-list" id="bookCommentList"></div>
      <form class="bc-compose" id="bookCommentForm">
        <input class="bc-input" id="bookCommentInput" type="text" maxlength="240" placeholder="${escapeHTML(T("book.commentPlaceholder", undefined, "Add a comment…"))}" aria-label="${escapeHTML(T("book.addComment", undefined, "Add a comment"))}" enterkeyhint="send" autocomplete="off" />
        <button class="bc-send" id="bookCommentSend" type="submit" aria-label="${escapeHTML(T("book.postComment", undefined, "Post comment"))}">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h13M12.5 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>
        </button>
      </form>
    </section>
    ${relatedBooks(b).length ? `<h3 class="sub-head">${escapeHTML(T("book.moreIn", { genre: genreLabel }, `More in ${b.tags[0]}`))}</h3>
    <div class="mini-rail sheet-rail" id="relatedRail"></div>` : ""}`;

  inner.querySelector("#drawerClose").addEventListener("click", () => requestCloseDrawer());
  inner.querySelector("#drawerRead").addEventListener("click", () => openReader(b.slug, currentChapterNo));
  const drawerPassEntry=inner.querySelector("#drawerPassEntry");
  const hasPaidContent=chapterList.some(c=>c.paid);
  if(hasPaidContent||subscriptionData?.subscription?.active){
    paintDrawerPass(b,chapterList,null);
  }
  const cachedAccess = sheetAccessCache.get(b.slug);
  if (cachedAccess){
    if (hasPaidContent || cachedAccess.passActive) paintDrawerPass(b, chapterList, cachedAccess);
    else if (drawerPassEntry){ drawerPassEntry.hidden = true; drawerPassEntry.replaceChildren(); }
  } else if(chapterList.length){
    void backend.request("/api/books/"+b.slug+"/access").then(a=>{
      sheetAccessCache.set(b.slug, a);
      if(drawerPassEntry?.isConnected&&(hasPaidContent||a.passActive)){
        paintDrawerPass(b,chapterList,a);
      }
    }).catch(()=>{});
  }
  const listenButton=inner.querySelector("#drawerPlay");
  listenButton.addEventListener("click", async () => {
    if (!ensurePlaybackAuth({ action:"picker", slug:b.slug }, listenButton)) return;
    let book = bySlug[b.slug] || b;
    if (!chapterMedia(book.slug).length){
      if (!backend.catalogAvailable){
        if (backend.catalogState === "error" || backend.catalogState === "offline"){
          toast("errors.connectionUnavailable", undefined, "Connection unavailable.");
          return;
        }
        if (listenButton.__busy) return;
        listenButton.__busy = true;
        listenButton.classList.add("is-busy");
        listenButton.setAttribute("aria-busy", "true");
        try { await backend.catalogPromise; } catch {}
        listenButton.__busy = false;
        listenButton.classList.remove("is-busy");
        listenButton.removeAttribute("aria-busy");
        syncClientState("catalog");
        book = bySlug[book.slug] || book;
        if (!listenButton.isConnected) return;
        if (!chapterMedia(book.slug).length){
          if (backend.catalogAvailable){
            listenButton.setAttribute("aria-disabled", "true");
            listenButton.textContent = T("book.audioUnavailable", undefined, "Audio unavailable");
            toast("book.audioUnavailable", undefined, "Audio is not available for this title yet.");
          } else {
            const offline = backend.catalogState === "offline" || backend.catalogError?.status === 0 || (typeof navigator !== "undefined" && navigator.onLine === false);
            toast(offline ? "errors.connectionUnavailable" : "errors.unableLoadBooks", undefined, offline ? "Connection unavailable." : "Unable to load books.");
          }
          return;
        }
      } else {
        listenButton.setAttribute("aria-disabled", "true");
        listenButton.textContent = T("book.audioUnavailable", undefined, "Audio unavailable");
        toast("book.audioUnavailable", undefined, "Audio is not available for this title yet.");
        return;
      }
    }
    openChapterPicker(book);
  });
  if(!chapterMedia(b.slug).length && backend.catalogAvailable){
    listenButton.setAttribute("aria-disabled","true");
    listenButton.textContent=T("book.audioUnavailable", undefined, "Audio unavailable");
  }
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
  if (prevRating) ratingSelect.value = prevRating;
  const ratingValue=inner.querySelector("#bookRating");
  const paintRating=result=>{
    if(!ratingForm.isConnected)return;
    if(result)sheetRatingCache.set(b.slug,result);
    ratingValue.textContent=result.average==null?"—":Number(result.average).toFixed(1);
    if(result.mine!=null)ratingSelect.value=String(result.mine);
    const book=backendBooks.get(b.slug);if(book){book.rating=result.average;book.ratingCount=result.count;}
  };
  // GET rating includes the signed-in user's choice. Fetch with POST session
  // state protection in the new worker; old workers are not used for mutations.
  const cachedRating = sheetRatingCache.get(b.slug);
  if (cachedRating) paintRating(cachedRating);
  else void backend.request("/api/books/"+b.slug+"/rating",{method:"POST",data:{}}).then(paintRating).catch(()=>{});
  ratingForm.addEventListener("submit",async e=>{
    e.preventDefault();
    if(!backend.user){toast("book.signInToRate", undefined, "Sign in to rate a book.");return;}
    const rating=Number(ratingSelect.value);
    if(!rating){toast("book.selectRating", undefined, "Select a rating from 1 to 10.");return;}
    const button=ratingForm.querySelector("button");button.disabled=true;
    try{paintRating(await backend.request("/api/books/"+b.slug+"/rating",{method:"PUT",data:{rating}}));toast("book.ratingSaved", undefined, "Rating saved");}
    catch(error){showToast(error.message);}finally{button.disabled=false;}
  });
  inner.querySelector("#drawerShare").addEventListener("click", async () => {
    const url = location.origin + location.pathname + "?book=" + encodeURIComponent(b.slug);
    if (navigator.share){
      try {
        await navigator.share({ title, text: bookAuthorSubtitle(title, b.a), url });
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
      const pickedNo = +ch.dataset.chapter;
      if (!ensurePlaybackAuth({ action: "play", slug: b.slug, chNo: pickedNo, resume: false, openPlayer: false }, ch)) return;
      currentBook = b;
      currentChapterNo = pickedNo;
      inner.querySelectorAll(".chapter").forEach(row => {
        const now = +row.dataset.chapter === currentChapterNo;
        row.classList.toggle("is-now", now);
        if (now) row.setAttribute("aria-current", "true"); else row.removeAttribute("aria-current");
      });
      void startPlaybackWhenReady(b.slug, currentChapterNo, false, false);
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
    if (prevComment) commentInput.value = prevComment;
    const paintComments = (list) => {
      if(!commentList.isConnected)return;
      commentList.removeAttribute("aria-hidden");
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
        who.textContent = c.n || T("profile.defaultName", undefined, "Reader");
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
    const paintCommentSkeleton = () => {
      commentList.setAttribute("aria-hidden", "true");
      commentList.innerHTML = [1, 2].map(() => `
        <div class="bc-skeleton sk-reveal" aria-hidden="true">
          <span class="sk bc-sk-ava"></span>
          <span class="bc-sk-body">
            <span class="sk sk-line" style="--sk-line-w:34%"></span>
            <span class="sk sk-line" style="--sk-line-w:92%"></span>
            <span class="sk sk-line" style="--sk-line-w:68%"></span>
          </span>
        </div>`).join("");
    };
    const paintCommentRecovery = () => {
      commentList.removeAttribute("aria-hidden");
      commentList.replaceChildren();
      const row = document.createElement("div");
      row.className = "bc-recovery";
      const msg = document.createElement("span");
      msg.textContent = T("book.commentsUnavailable", undefined, "Comments unavailable.");
      const btn = document.createElement("button");
      btn.type = "button"; btn.className = "recovery-btn";
      btn.textContent = T("errors.retry", undefined, "Retry");
      btn.addEventListener("click", () => loadAndPaint(true));
      row.append(msg, btn);
      commentList.appendChild(row);
    };
    const loadAndPaint = (force = false) => {
      const token = ++commentTokenSeq;
      if (!force && commentCache.has(b.slug)){ paintComments(commentCache.get(b.slug)); return; }
      if (!force && commentErrors.has(b.slug)){ paintCommentRecovery(); return; }
      if (force) commentErrors.delete(b.slug);
      paintCommentSkeleton();
      loadBookComments(b.slug, { force }).then(list => {
        if (token !== commentTokenSeq || !commentList.isConnected || sheetShownSlug !== b.slug) return;
        paintComments(list);
      }).catch(() => {
        if (token !== commentTokenSeq || !commentList.isConnected || sheetShownSlug !== b.slug) return;
        if (!commentCache.has(b.slug)) paintCommentRecovery();
      });
    };
    loadAndPaint(false);
    commentForm.addEventListener("submit", async e => {
      e.preventDefault();
      const text=commentInput.value.trim();
      if(!text)return;
      if(!backend.user){toast("book.signInToComment", undefined, "Sign in to post a comment.");return;}
      const send=commentForm.querySelector("button");
      if(send.disabled)return;
      send.disabled=true;
      try{
        const result=await backend.request("/api/books/"+b.slug+"/comments",{method:"POST",data:{text}});
        commentInput.value="";
        commentTokenSeq++;
        const list=Array.isArray(result?.comments)?result.comments:[];
        commentCache.set(b.slug, list);
        commentErrors.delete(b.slug);
        if(sheetShownSlug===b.slug&&commentList.isConnected) paintComments(list);
        announce(T("book.commentPosted", undefined, "Comment posted"));
      }catch(error){showToast(error.message);}finally{send.disabled=false;}
    });
  }
  if (prevActive){
    const activeEl = inner.querySelector("#" + prevActive);
    if (activeEl) activeEl.focus({ preventScroll: true });
  }
  if (keepScroll) inner.scrollTop = keepScroll;
}

function buildTocRows(slug, pickMode){
  const meta = metaFor(slug);
  npList.innerHTML = meta.chapters.map(c => `
    <button class="np-ch" data-ch="${c.no}" role="listitem" style="--i:${Math.min(c.no, 8)}">
      <span class="np-ch-fill" aria-hidden="true"></span>
      <span class="np-ch-no">${c.no}</span>
      <span class="np-ch-name">${escapeHTML(chapterLabel(c))}</span>
      <span class="np-ch-dur">${fmt(c.dur)}${c.paid?"":" · "+escapeHTML(T("toc.free", undefined, "Free"))}</span>
    </button>`).join("");
  npList.querySelectorAll(".np-ch").forEach(row => row.addEventListener("click", () => {
    const no = +row.dataset.ch;
    if (pickMode){
      if (row.__busy) return;
      if (!ensurePlaybackAuth({ action: "play", slug, chNo: no, resume: false, openPlayer: true }, row)) return;
      tocPickerSlug = null;
      row.__busy = true;
      void startPlaybackWhenReady(slug, no, false, true, () => {
        animateClose(toc);
        if (drawer.open) animateClose(drawer);
        openNpFromMini();
      }).finally(() => { row.__busy = false; });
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
  const title = bookTitle(b);
  tocMeta.textContent = TN("player.tocMeta", meta.chapters.length, { title }, `${title}, {count} chapter`, `${title}, {count} chapters`);
  buildTocRows(b.slug, true);
  openSheet(toc);
}

function openDrawer(b){
  if (!b) return;
  if (currentBook.slug !== b.slug){ currentBook = b; currentChapterNo = 1; }
  if (!drawer.open || sheetShownSlug !== b.slug){
    sheetAccessCache.delete(b.slug);
    sheetRatingCache.delete(b.slug);
  }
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
[toc, settingsSheet, genresSheet, collectionSheet, document.getElementById("passSheet"), document.getElementById("khqrSheet")].forEach(bindSheetDismissDrag);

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
  document.getElementById("ctxTitle").textContent = bookTitle(b);
  document.getElementById("ctxAuthor").textContent = b.a;
  ctxMenu.querySelector('[data-ctx="save"]').textContent = savedAria(savedSlugs.has(slug));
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
function quoteFor(slug){
  if (isKm()){
    const b = bySlug[slug], bk = backendBooks.get(slug);
    const km = b?.synopsisKm || b?.descriptionKm || bk?.synopsisKm || bk?.descriptionKm;
    if (km) return km;
  }
  return shortQuotes[slug] || backendBooks.get(slug)?.description || synopses[slug] || "";
}
const shortsFeed = document.getElementById("shortsFeed");
const shortTotal = document.getElementById("shortTotal");
if (shortTotal) shortTotal.textContent = T("shorts.ofTotal", { count: books.length }, "of " + books.length);
let shortSlugs = books.map(b => b.slug).sort(() => Math.random() - 0.5);
function shortTotalText(n){ return T("shorts.ofTotal", { count: n }, "of " + n); }

function buildShort(slug, i){
  const b = bySlug[slug];
  const title = bookTitle(b);
  const savedOn = savedSlugs.has(b.slug);
  const el = document.createElement("section");
  el.className = "short";
  el.dataset.slug = b.slug;
  el.dataset.index = String(i);
  el.setAttribute("aria-label", T("shorts.storyAria", { title, n: i + 1 }, `${title} — story ${i + 1}`));
  el.style.setProperty("--aura", b.c);
  el.innerHTML = `
    <img class="short-bg" src="${coverFor(b.slug)}" alt="" loading="lazy" decoding="async" />
    <div class="short-shade" aria-hidden="true"></div>
    <img class="short-art" src="${coverFor(b.slug)}" alt="" loading="lazy" decoding="async" width="480" height="640" />
    <div class="short-copy">
      <p class="short-kicker">${escapeHTML(chapterMedia(b.slug).length?T("shorts.narrationAvailable", undefined, "Narration available"):T("shorts.audioUnavailable", undefined, "Audio unavailable"))}</p>
      <p class="short-quote">${escapeHTML(quoteFor(b.slug))}</p>
      <button class="short-book" data-act="info" aria-label="${escapeHTML(openDetailsAria(title, b.a))}">
        <span class="short-book-meta"><strong>${escapeHTML(title)}</strong><small>${escapeHTML(b.a)}, ${escapeHTML(uiGenreLabel(b.tags[0]))}</small></span>
        <span class="short-chev" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="m9 6 6 6-6 6" fill="none" stroke="currentColor" stroke-width="2"/></svg></span>
      </button>
    </div>
    <div class="short-actions">
      <button class="short-act" data-act="save" aria-label="${escapeHTML(savedAria(savedOn))}" aria-pressed="${savedOn}">
        <span class="short-act-ic"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 3.5h11A1.5 1.5 0 0 1 19 5v16l-7-4.6L5 21V5a1.5 1.5 0 0 1 1.5-1.5Z"/></svg></span>
        <span class="act-label">${escapeHTML(savedOn ? T("book.savedLabel", undefined, "Saved") : T("book.saveLabel", undefined, "Save"))}</span>
      </button>
      <button class="short-act" data-act="listen" aria-label="${escapeHTML(T("shorts.playAudioAria", { title }, `Play audio for ${title}`))}">
        <span class="short-act-ic"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5-11-6.5Z" fill="currentColor" stroke="none"/></svg></span>
        <span class="act-label">${escapeHTML(T("book.listen", undefined, "Listen"))}</span>
      </button>
    </div>`;

  el.querySelector('[data-act="save"]').addEventListener("click", () => toggleSaved(b.slug));
  el.querySelector('[data-act="listen"]').addEventListener("click", () => void startPlaybackWhenReady(b.slug, 1, true, false));
  el.querySelectorAll('[data-act="info"]').forEach(btn => btn.addEventListener("click", () => openDrawer(b)));
  if (savedOn) el.querySelector('[data-act="save"]').classList.add("is-saved");
  return el;
}

let currentShort = null, shortsBuilt = false;
function syncShortTotal(){
  const total = document.querySelector(".short-total") || shortTotal;
  if (total) total.textContent = shortTotalText(shortSlugs.length);
}
function updateShortSlugs(rebuild = false){
  const seen = new Set(shortSlugs);
  let added = false;
  for (const b of books){
    if (!seen.has(b.slug)){
      shortSlugs.push(b.slug);
      seen.add(b.slug);
      added = true;
    }
  }
  syncShortTotal();
  if (shortsBuilt && (added || rebuild)) refreshShortsLanguage();
}
function refreshShortsLanguage(){
  if (!shortsBuilt) return;
  const order = [...shortsFeed.children].map(el => el.dataset.slug).filter(slug => bySlug[slug]);
  for (const slug of shortSlugs){
    if (bySlug[slug] && !order.includes(slug)) order.push(slug);
  }
  if (!order.length) return;
  shortSlugs = order;
  syncShortTotal();
  const keepTop = shortsFeed.scrollTop;
  const frag = document.createDocumentFragment();
  order.forEach((slug, i) => frag.appendChild(buildShort(slug, i)));
  shortsFeed.replaceChildren(frag);
  shortsFeed.scrollTop = keepTop;
  currentShort = null;
  shortsFeed.querySelectorAll(".short").forEach(s => s.classList.remove("is-active"));
  requestAnimationFrame(activateCurrentShort);
}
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
  if (total) total.textContent = shortTotalText(shortSlugs.length);
}

document.getElementById("shortsShuffle").addEventListener("click", () => {
  buildShorts();
  const order = [...shortsFeed.querySelectorAll(".short")];
  order.sort(() => Math.random() - 0.5).forEach(s => shortsFeed.appendChild(s));
  order.forEach((s, idx) => {
    const b = bySlug[s.dataset.slug];
    if (b){ const title = bookTitle(b); s.dataset.index = String(idx); s.setAttribute("aria-label", T("shorts.storyAria", { title, n: idx + 1 }, `${title} — story ${idx + 1}`)); }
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
      const text=typeof r?.text==="string"?r.text:"";
      if(!text.trim())throw new Error("empty-transcript");
      transcripts.set(key,text);return text;
    }).finally(()=>transcriptPromises.delete(key)));
  }
  return transcriptPromises.get(key);
}
const readerLockCard = document.getElementById("readerLockCard");
let readerLockedChapter = null, readerPassageState = "empty";
let readerSeq = 0, readerAwaitingCatalog = false, readerRecoveryKey = null;
const READER_RECOVERY_FALLBACK = {
  "errors.connectionUnavailable": "Connection unavailable.",
  "errors.unableLoadBooks": "Unable to load books.",
  "reader.textLoadFailed": "Chapter text could not load. Reopen the reader when connected."
};
function readerRecoveryMessage(key){
  return T(key, undefined, READER_RECOVERY_FALLBACK[key] || "Connection unavailable.");
}
function paintReaderSkeleton(){
  readerPassageState = "loading";
  readerLockedChapter = null;
  readerPassage.classList.add("is-skeleton");
  readerPassage.setAttribute("aria-busy", "true");
  readerPassage.innerHTML = [100, 96, 92, 98, 84, 90, 62].map(function(w){
    return '<span class="sk sk-reveal" aria-hidden="true" style="--w:' + w + '%"></span>';
  }).join("");
  if (readerLockCard){ readerLockCard.hidden = true; readerLockCard.replaceChildren(); }
}
function paintReaderRecovery(key){
  readerPassageState = "error";
  readerRecoveryKey = key;
  readerLockedChapter = null;
  readerPassage.classList.remove("is-skeleton");
  readerPassage.removeAttribute("aria-busy");
  readerPassage.replaceChildren();
  const msg = document.createElement("span");
  msg.textContent = readerRecoveryMessage(key);
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "recovery-btn reader-retry";
  btn.textContent = T("errors.retry", undefined, "Retry");
  btn.addEventListener("click", () => void readerRetry());
  readerPassage.append(msg, btn);
  if (readerLockCard){ readerLockCard.hidden = true; readerLockCard.replaceChildren(); }
}
async function readerRetry(){
  if(!readerBook||!reader.open)return;
  const b=bySlug[readerBook];
  if(!b)return;
  const slug=b.slug, no=readerChNo;
  if(!chapterMedia(slug).length && !backend.catalogAvailable){
    readerAwaitingCatalog=true;
    paintReaderSkeleton();
    try{await backend.loadCatalog({force:true});}catch{}
    syncClientState("catalog-retry");
    if(!reader.open||readerBook!==slug||readerChNo!==no)return;
    if(readerAwaitingCatalog){
      readerAwaitingCatalog=false;
      if(!chapterMedia(slug).length && !backend.catalogAvailable){
        const offline=backend.catalogState==="offline"||backend.catalogError?.status===0||(typeof navigator!=="undefined"&&navigator.onLine===false);
        paintReaderRecovery(offline?"errors.connectionUnavailable":"errors.unableLoadBooks");
        return;
      }
      renderReader();
      return;
    }
    return;
  }
  renderReader();
}
function renderReader(){
  if(!readerBook)return;
  const b=bySlug[readerBook];
  if(!b)return;
  const slug=b.slug;
  const list=chaptersFor(slug);
  const seq=++readerSeq;
  readerAwaitingCatalog=false;
  readerRecoveryKey=null;
  readerChNo=list.length?Math.min(list.length,Math.max(1,readerChNo||1)):Math.max(1,readerChNo||1);
  const no=readerChNo;
  readerRun.textContent=bookTitle(b);
  readerChapter.textContent=T("reader.chapter", { n: no }, "Chapter "+no);
  readerChTitle.textContent=list[no-1]||"";
  readerPos.textContent=list.length?T("reader.chapterOf", { n: no, total: list.length }, "Chapter "+no+" of "+list.length):"";
  document.getElementById("readerPrev").disabled=!list.length||no<=1;
  document.getElementById("readerNext").disabled=!list.length||no>=list.length;
  readerScroll.scrollTop=0;
  readerLockCard.hidden=true;
  readerLockCard.replaceChildren();
  readerLockedChapter=null;
  readerPassageState="empty";
  readerPassage.classList.remove("is-skeleton");
  readerPassage.removeAttribute("aria-busy");
  readerPassage.replaceChildren();
  const c=chapterMedia(slug)[no-1];
  if(!c){
    if(!backend.catalogAvailable){
      if(backend.catalogState==="error"||backend.catalogState==="offline"){
        const offline=backend.catalogState==="offline"||backend.catalogError?.status===0||(typeof navigator!=="undefined"&&navigator.onLine===false);
        paintReaderRecovery(offline?"errors.connectionUnavailable":"errors.unableLoadBooks");
        return;
      }
      readerAwaitingCatalog=true;
      paintReaderSkeleton();
      return;
    }
    readerPassage.textContent=T("reader.textUnavailable", undefined, "Chapter text is not available yet.");
    return;
  }
  if(!c.hasText){
    readerPassage.textContent=T("reader.textUnavailable", undefined, "Chapter text is not available yet.");
    return;
  }
  paintReaderSkeleton();
  void (async()=>{
    let unlocked=!c.paid;
    let accessFailed=false;
    if(!unlocked&&backend.user){
      try{
        const a=await backend.request("/api/books/"+slug+"/access");
        unlocked=!!a.chapters?.find(x=>x.no===no)?.unlocked;
      }catch{ accessFailed=true; }
    }
    if(seq!==readerSeq||readerBook!==slug||readerChNo!==no)return;
    if(accessFailed){
      paintReaderRecovery("errors.connectionUnavailable");
      return;
    }
    if(unlocked){
      try{
        const text=await loadTranscript(slug,no);
        if(seq!==readerSeq||readerBook!==slug||readerChNo!==no||!reader.open)return;
        readerLockedChapter=null;
        readerPassageState="text";
        readerRecoveryKey=null;
        readerLockCard.hidden=true;
        readerLockCard.replaceChildren();
        readerPassage.classList.remove("is-skeleton");
        readerPassage.removeAttribute("aria-busy");
        readerPassage.textContent=text;
      }catch{
        if(seq!==readerSeq||readerBook!==slug||readerChNo!==no||!reader.open)return;
        const offline=(typeof navigator!=="undefined"&&navigator.onLine===false)||backend.catalogState==="offline";
        paintReaderRecovery(offline?"errors.connectionUnavailable":"reader.textLoadFailed");
      }
      return;
    }
    readerLockedChapter=c;
    readerPassageState="locked";
    readerPassage.classList.remove("is-skeleton");
    readerPassage.removeAttribute("aria-busy");
    readerPassage.textContent="";
    paintReaderLockCard(b,c);
  })();
}
function refreshReaderLanguage(){
  if(!readerBook||!bySlug[readerBook])return;
  if(!reader.open)return;
  const b=bySlug[readerBook],slug=b.slug;
  const list=chaptersFor(slug);
  const no=list.length?Math.min(list.length,Math.max(1,readerChNo||1)):Math.max(1,readerChNo||1);
  readerRun.textContent=bookTitle(b);
  readerChapter.textContent=T("reader.chapter", { n: no }, "Chapter "+no);
  readerChTitle.textContent=list[no-1]||"";
  readerPos.textContent=list.length?T("reader.chapterOf", { n: no, total: list.length }, "Chapter "+no+" of "+list.length):"";
  if(readerPassageState==="loading"){
    if(!readerPassage.classList.contains("is-skeleton")) paintReaderSkeleton();
    return;
  }
  if(readerPassageState==="error"){
    paintReaderRecovery(readerRecoveryKey||"errors.connectionUnavailable");
    return;
  }
  if(readerLockedChapter){
    paintReaderLockCard(b,readerLockedChapter);
  } else if(readerPassageState==="empty"){
    readerPassage.textContent=T("reader.textUnavailable", undefined, "Chapter text is not available yet.");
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
document.getElementById("readerListen").addEventListener("click", async () => {
  if (!readerBook) return;
  const b = bySlug[readerBook];
  if (!b) return;
  const readerTarget = Math.max(1, readerChNo || 1);
  const listenBtn = document.getElementById("readerListen");
  if (!backend.user){
    ensurePlaybackAuth({ action: "play", slug: b.slug, chNo: readerTarget, resume: false, openPlayer: true }, listenBtn);
    return;
  }
  if (!chapterMedia(b.slug).length){
    if (!backend.catalogAvailable){
      if (backend.catalogState === "error" || backend.catalogState === "offline"){
        toast("errors.connectionUnavailable", undefined, "Connection unavailable.");
        return;
      }
      if (listenBtn.__busy) return;
      listenBtn.__busy = true;
      listenBtn.setAttribute("aria-busy", "true");
      try { await backend.catalogPromise; } catch {}
      listenBtn.__busy = false;
      listenBtn.removeAttribute("aria-busy");
      syncClientState("catalog");
      if (!listenBtn.isConnected || readerBook !== b.slug) return;
      if (!chapterMedia(b.slug).length){
        if (backend.catalogAvailable) toast("reader.audioNotAvailable", undefined, "Audio is not available yet.");
        else {
          const offline = backend.catalogState === "offline" || backend.catalogError?.status === 0 || (typeof navigator !== "undefined" && navigator.onLine === false);
          toast(offline ? "errors.connectionUnavailable" : "errors.unableLoadBooks", undefined, offline ? "Connection unavailable." : "Unable to load books.");
        }
        return;
      }
    } else {
      toast("reader.audioNotAvailable", undefined, "Audio is not available yet.");
      return;
    }
  }
  const chapters = metaFor(b.slug).chapters;
  const target = Math.min(chapters.length, readerTarget);
  if (player && player.slug === b.slug && player.ch === target) setPlaying(true);
  else if (player && player.slug === b.slug && chapters[target - 1]) goToChapter(target, chapters[target - 1].start, true);
  else startPlayback(b.slug, target, false, true);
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

window.addEventListener("offline", () => toast("toast.offline", undefined, "You're offline. The app still works."));
window.addEventListener("online", () => toast("toast.backOnline", undefined, "Back online"));

/* ---------- reduce motion (system + in-app toggle) ---------- */
const motionRow = document.getElementById("motionToggle");
function paintMotion(){
  const on = systemReduce || readMotionPref();
  motionRow.setAttribute("aria-pressed", String(on));
  document.documentElement.classList.toggle("reduce-motion", on);
}
motionRow.addEventListener("click", () => {
  if (systemReduce){
    toast("toast.systemReduceMotion", undefined, "Your system already reduces motion");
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
const accessFlights=new Map();
async function ensureChapterAccess(slug,no){
  const key=slug+":"+no;
  if(accessFlights.has(key))return accessFlights.get(key);
  const run=(async()=>{
    try{
      const a=await backend.request("/api/books/"+slug+"/access");
      const item=a.chapters?.find(c=>c.no===no);
      if(item?.unlocked)return true;
      if(!backend.user){ensurePlaybackAuth({ action:"play", slug, chNo:no, resume:false, openPlayer:true });return false;}
      openPassDialog();
      return false;
    }catch(error){return null;}
  })();
  accessFlights.set(key,run);try{return await run;}finally{accessFlights.delete(key);}
}
window.addEventListener("focus",()=>{if(backend.user)void refreshSubscription().catch(()=>{});});

/* ---------- monthly pass & KHQRPay checkout ---------- */
const profilePassCard=document.getElementById("profilePassCard");
const profilePassHeading=document.getElementById("profilePassHeading");
const profilePassBadge=document.getElementById("profilePassBadge");
const profilePassStatusLabel=document.getElementById("profilePassStatusLabel");
const profilePassAmount=document.getElementById("profilePassAmount");
const profilePassPeriod=document.getElementById("profilePassPeriod");
const profilePassDetail=document.getElementById("profilePassDetail");
const profilePassCounts=document.getElementById("profilePassCounts");
const profilePassTerms=document.getElementById("profilePassTerms");
const profilePassBtn=document.getElementById("profilePassBtn");
const profilePassBtnLabel=document.getElementById("profilePassBtnLabel");
const passSheet=document.getElementById("passSheet");
const passClose=document.getElementById("passClose");
const passLiveStatus=document.getElementById("passLiveStatus");
const passBody=document.getElementById("passBody");
const passTurnstile=document.getElementById("passTurnstile");
const passFooter=document.getElementById("passFooter");
const khqrSheet=document.getElementById("khqrSheet");
const khqrClose=document.getElementById("khqrClose");
const khqrBody=document.getElementById("khqrBody");
const khqrLive=document.getElementById("khqrLive");
const tocPassBanner=document.getElementById("tocPassBanner");

let subscriptionData=null,passRequestSeq=0;
const passState={
  orderBusy:false,
  verifyBusy:false,
  checkoutLock:false,
  resetTurnstile:false,
  error:"",
  lastRenderKey:"",
  openSections:{terms:false,refund:false}
};
const khqrState={
  order:null,
  phase:"creating",
  pollBusy:false,
  actionBusy:false,
  downloading:false,
  pollSeq:0,
  pollTimer:0,
  tickTimer:0,
  error:"",
  lastRenderKey:"",
  renderedPhase:""
};

function formatPassDate(ms){
  if(!Number.isFinite(ms))return "—";
  return formatDateTime(ms,{month:"short",day:"numeric",year:"numeric",timeZone:"UTC"})||"—";
}
function formatPassDateOnly(ms){
  if(!Number.isFinite(ms))return "";
  return formatDate(ms,{month:"short",day:"numeric",year:"numeric",timeZone:"UTC"});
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
function getLatestPendingPassOrder(){
  return getPassOrders().find(o=>!o.legacy&&o.status==="pending")||null;
}
function announcePass(text){
  if(!passLiveStatus)return;
  if(passLiveStatus.textContent!==text)passLiveStatus.textContent=text;
}
function passLink(href,label){
  const a=document.createElement("a");a.className="pass-inline-link";a.href=href;a.target="_blank";a.rel="noopener noreferrer";a.textContent=label;return a;
}
function passPlanName(plan){
  const raw=String(plan?.name||"SdabNovel Monthly Pass");
  return isKm()?T("pass.planName",undefined,raw):raw;
}
function passRenewalNote(plan,fallback){
  const raw=plan?.renewalNote||fallback||"Manual renewal only. Your pass lasts 1 calendar month from confirmed payment and expires on that date unless you pay again.";
  return isKm()?T("pass.renewalNote",undefined,raw):raw;
}
function passPricingSummary(plan){
  const raw=plan?.pricingPolicy?.summary||"";
  if(!raw)return "";
  return isKm()?T("pass.pricingSummary",undefined,raw):raw;
}
function passRefundSummary(plan){
  const raw=plan?.refundPolicy?.summary||"";
  if(!raw)return "";
  return isKm()?T("pass.refundSummary",undefined,raw):raw;
}
function passEligibilityText(summary,fallbackText){
  const fallback=summary?.summaryText||fallbackText||"";
  if(!isKm())return fallback;
  const books=Number(summary?.playableBookCount),chapters=Number(summary?.totalChapterCount),paid=Number(summary?.paidChapterCount),free=Number(summary?.freeChapterCount);
  if([books,chapters,paid,free].every(Number.isFinite))
    return T("pass.eligibility",{bookCount:books,chapters,paid,free},fallback||`${books} playable ${books===1?"book":"books"} (${chapters} ${chapters===1?"chapter":"chapters"}, ${paid} paid, ${free} free)`);
  return T("pass.eligibilityGeneric",undefined,fallback||"Includes all playable books and chapters while active. Free chapters stay free.");
}
function passPriceShort(plan){
  const cur=String(plan.currency||"USD").toUpperCase();
  return cur==="USD"?formatCurrency(plan.priceUsd,{currency:"USD",showCode:false}):plan.priceUsd+" "+cur;
}
function passPriceTotal(plan){
  const cur=String(plan.currency||"USD").toUpperCase();
  return cur==="USD"?formatCurrency(plan.priceUsd,{currency:"USD",showCode:true}):plan.priceUsd+" "+cur;
}
function passPeriodLabel(plan){
  const unit=String(plan.durationUnit||"month");
  const count=Number(plan.durationCount)||1;
  if(unit==="month"&&count===1)return T("pass.periodMonth",undefined,"/ month");
  const duration=passDurationPhrase(plan);
  return T("pass.period",{duration},"/ "+duration);
}
function passDurationPhrase(plan){
  const unit=String(plan.durationUnit||"month");
  const count=Number(plan.durationCount)||1;
  if(unit==="month"){
    if(count===1)return T("pass.durationOneMonth",undefined,"one month");
    return T("pass.durationMonths",{count},count+" months");
  }
  return count>1?count+" "+unit+"s":"one "+unit;
}
function passHeading(plan){
  if(isKm())return T("pass.heading",undefined,"Monthly Pass");
  const brand=String(plan.merchantName||"").trim();
  const name=String(plan.name||"Monthly Pass").trim();
  if(!brand)return name;
  const escaped=brand.replace(/[.*+?^${}()|[\]\\]/g,"\\$&");
  return name.replace(new RegExp("^"+escaped+"\\s+","i"),"").trim()||name;
}
function passEntryTitle(plan){
  const name=passPlanName(plan),total=passPriceTotal(plan),period=passPeriodLabel(plan);
  return T("pass.entryTitle",{plan:name,price:total,period},`${name} · ${total} ${period}`);
}
function makePassAccordion(id,label,subtitle,nodes){
  const open=!!passState.openSections[id];
  const section=document.createElement("section");section.className="pass-acc"+(open?" is-open":"");
  const heading=document.createElement("h3");heading.className="pass-acc-head";
  const btn=document.createElement("button");btn.type="button";btn.className="pass-acc-btn";btn.id="pass-acc-btn-"+id;
  btn.setAttribute("aria-expanded",String(open));btn.setAttribute("aria-controls","pass-acc-panel-"+id);
  const copy=document.createElement("span");copy.className="pass-acc-copy";
  const txt=document.createElement("span");txt.className="pass-acc-title";txt.textContent=label;
  copy.append(txt);
  if(subtitle){
    const sub=document.createElement("span");sub.className="pass-acc-sub";sub.textContent=subtitle;
    copy.append(sub);
  }
  const chev=document.createElement("span");chev.className="pass-acc-chevron";chev.setAttribute("aria-hidden","true");
  chev.innerHTML='<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-chevron-right"><path d="m9 18 6-6-6-6"/></svg>';
  btn.append(copy,chev);
  const panel=document.createElement("div");panel.className="pass-acc-panel";panel.id="pass-acc-panel-"+id;
  panel.setAttribute("role","region");panel.setAttribute("aria-labelledby",btn.id);panel.inert=!open;
  const inner=document.createElement("div");inner.className="pass-acc-inner";inner.append(...nodes);
  panel.append(inner);
  btn.addEventListener("click",()=>{
    const next=!section.classList.contains("is-open");
    passState.openSections[id]=next;
    section.classList.toggle("is-open",next);
    btn.setAttribute("aria-expanded",String(next));
    panel.inert=!next;
    if(next)setTimeout(()=>{
      if(section.classList.contains("is-open"))panel.scrollIntoView({block:"nearest",behavior:reduceMotion?"auto":"smooth"});
    },reduceMotion?0:340);
  });
  heading.append(btn);section.append(heading,panel);
  return section;
}
function passCountsText(){
  const summary=getEligibilitySummary();
  const books=getEligibleBooks();
  let bookCount=Number(summary?.playableBookCount);
  let chapterCount=Number(summary?.totalChapterCount);
  if(!Number.isFinite(bookCount))bookCount=Array.isArray(books)?books.length:0;
  if(!Number.isFinite(chapterCount))chapterCount=(Array.isArray(books)?books:[]).reduce((sum,b)=>sum+(Number(b.chapterCount)||0),0);
  const parts=[];
  if(bookCount>0)parts.push(TN("pass.countsBooks",bookCount,{},"{count} book","{count} books"));
  if(chapterCount>0)parts.push(TN("pass.countsChapters",chapterCount,{},"{count} chapter","{count} chapters"));
  return parts.join(" · ");
}
function paintProfilePass(){
  if(!profilePassCard||!profilePassBadge||!profilePassStatusLabel||!profilePassDetail||!profilePassTerms||!profilePassBtn||!profilePassBtnLabel)return;
  profilePassBadge.classList.remove("is-active","is-expired","is-revoked","is-inactive","is-loading","is-error");
  profilePassCard.classList.remove("is-error");
  if(profilePassRecovery)profilePassRecovery.hidden=true;
  if(!subscriptionData){
    if(profilePassError){
      profilePassCard.classList.remove("is-loading");
      profilePassCard.classList.add("is-error");
      profilePassCard.setAttribute("aria-busy","false");
      profilePassBadge.classList.add("is-inactive","is-error");
      profilePassStatusLabel.textContent=T("pass.loadingError",undefined,"Could not load membership status.");
      if(profilePassAmount)profilePassAmount.textContent="—";
      if(profilePassPeriod){profilePassPeriod.textContent="";profilePassPeriod.hidden=true;}
      profilePassDetail.textContent=T("pass.unableToVerifyMembership",undefined,"Unable to verify membership.");
      if(profilePassCounts){profilePassCounts.textContent="";profilePassCounts.hidden=true;}
      profilePassTerms.textContent=T("pass.manualRenewalNoAuto",undefined,"Manual renewal · No auto billing");
      profilePassBtnLabel.textContent=T("pass.getMonthlyPass",undefined,"Get Monthly Pass");
      if(profilePassRecovery)profilePassRecovery.hidden=false;
      if(profilePassRetry){
        profilePassRetry.textContent=T("pass.retryStatus",undefined,"Retry");
        profilePassRetry.disabled=!!subscriptionFlight;
      }
      return;
    }
    profilePassCard.classList.add("is-loading");
    profilePassCard.setAttribute("aria-busy","true");
    profilePassBadge.classList.add("is-loading");
    profilePassStatusLabel.textContent=T("pass.checking",undefined,"Checking…");
    if(profilePassAmount)profilePassAmount.textContent="—";
    if(profilePassPeriod){profilePassPeriod.textContent="";profilePassPeriod.hidden=true;}
    profilePassDetail.textContent=T("pass.checkingMembership",undefined,"Checking membership…");
    if(profilePassCounts){profilePassCounts.textContent="";profilePassCounts.hidden=true;}
    profilePassTerms.textContent=T("pass.manualRenewalNoAuto",undefined,"Manual renewal · No auto billing");
    profilePassBtnLabel.textContent=T("pass.getMonthlyPass",undefined,"Get Monthly Pass");
    return;
  }
  profilePassCard.classList.remove("is-loading","is-error");
  profilePassCard.removeAttribute("aria-busy");
  const sub=subscriptionData.subscription||{status:"none",active:false,expiresAt:null};
  const plan=getPassPlan();
  const counts=passCountsText();
  const manualRenewal=plan.manualRenewal!==false&&!plan.autoRenew;
  if(profilePassHeading)profilePassHeading.textContent=passHeading(plan);
  if(profilePassAmount)profilePassAmount.textContent=passPriceShort(plan);
  if(profilePassPeriod){
    const period=passPeriodLabel(plan);
    profilePassPeriod.textContent=period;
    profilePassPeriod.hidden=!period;
  }
  if(profilePassCounts){
    profilePassCounts.textContent=counts;
    profilePassCounts.hidden=!counts;
  }
  profilePassTerms.textContent=manualRenewal?T("pass.manualRenewalNoAuto",undefined,"Manual renewal · No auto billing"):(passRenewalNote(plan)||T("pass.manualRenewal",undefined,"Manual renewal"));
  const renewLabel=T("pass.renewPass",undefined,"Renew pass");
  if(sub.active){
    profilePassBadge.classList.add("is-active");
    profilePassStatusLabel.textContent=T("pass.statusActive",undefined,"Active");
    const expiresAt=Number(sub.expiresAt);
    profilePassDetail.textContent=Number.isFinite(expiresAt)&&expiresAt>0?T("pass.accessUntil",{date:formatPassDateOnly(expiresAt)},"Access until "+formatPassDateOnly(expiresAt)):T("pass.accessActive",undefined,"Access active");
    profilePassBtnLabel.textContent=renewLabel;
  }else if(sub.status==="expired"){
    profilePassBadge.classList.add("is-expired");
    profilePassStatusLabel.textContent=T("pass.statusExpired",undefined,"Expired");
    const expiresAt=Number(sub.expiresAt);
    profilePassDetail.textContent=Number.isFinite(expiresAt)&&expiresAt>0?T("pass.expiredOn",{date:formatPassDateOnly(expiresAt)},"Expired on "+formatPassDateOnly(expiresAt)):T("pass.passExpired",undefined,"Pass expired");
    profilePassBtnLabel.textContent=renewLabel;
  }else if(sub.status==="revoked"){
    profilePassBadge.classList.add("is-revoked");
    profilePassStatusLabel.textContent=T("pass.statusRevoked",undefined,"Revoked");
    const revokedAt=Number(sub.revokedAt||sub.expiresAt);
    profilePassDetail.textContent=Number.isFinite(revokedAt)&&revokedAt>0?T("pass.revokedOn",{date:formatPassDateOnly(revokedAt)},"Revoked on "+formatPassDateOnly(revokedAt)):T("pass.passRevoked",undefined,"Pass revoked");
    profilePassBtnLabel.textContent=renewLabel;
  }else{
    profilePassBadge.classList.add("is-inactive");
    profilePassStatusLabel.textContent=T("pass.statusInactive",undefined,"Inactive");
    profilePassDetail.textContent=T("pass.noActiveMembership",undefined,"No active membership");
    profilePassBtnLabel.textContent=T("pass.getMonthlyPass",undefined,"Get Monthly Pass");
  }
}
function paintDrawerPass(b,chapterList,access){
  const host=inner.querySelector("#drawerPassEntry");
  if(!host)return;
  const sub=subscriptionData?.subscription||{status:"none",active:false,expiresAt:null};
  const plan=getPassPlan();
  const summary=getEligibilitySummary();
  const isPassActive=!!(access?.passActive||sub.active);
  const hasPaid=chapterList.some(c=>c.paid);
  if(!isPassActive&&!hasPaid){host.hidden=true;host.replaceChildren();return;}
  host.hidden=false;
  host.replaceChildren();
  const head=document.createElement("div");head.className="pass-entry-head";
  const title=document.createElement("strong");title.textContent=passEntryTitle(plan);
  const pill=document.createElement("span");pill.className="pass-status-pill"+(isPassActive?" is-active":sub.status==="expired"?" is-expired":"");
  pill.textContent=isPassActive?T("pass.statusActive",undefined,"Active"):sub.status==="expired"?T("pass.statusExpired",undefined,"Expired"):T("pass.pillPass",undefined,"Pass");
  head.append(title,pill);
  const copy=document.createElement("p");copy.className="pass-entry-copy";
  if(isPassActive){
    copy.textContent=sub.expiresAt?T("pass.unlockedUntil",{date:formatPassDate(sub.expiresAt)},"Unlocked with your Monthly Pass until "+formatPassDate(sub.expiresAt)+". Free chapters remain free."):T("pass.unlocked",undefined,"Unlocked with your Monthly Pass. Free chapters remain free.");
  }else{
    copy.textContent=passEligibilityText(summary,"Includes all playable books and chapters while active. Free chapters stay free.")+(sub.status==="expired"&&sub.expiresAt?T("pass.previousExpired",{date:formatPassDate(sub.expiresAt)}," (Previous pass expired "+formatPassDate(sub.expiresAt)+".)"):"");
  }
  const terms=document.createElement("p");terms.className="pass-entry-terms";
  terms.textContent=T("pass.entryTerms",undefined,"Manual renewal — expires after 1 month unless you pay again.");
  const btn=document.createElement("button");btn.type="button";btn.className="pass-entry-btn";btn.setAttribute("aria-haspopup","dialog");
  const shortPrice=passPriceShort(plan);
  btn.textContent=isPassActive?T("pass.manageOrRenew",{price:shortPrice},"Manage or renew pass · "+shortPrice):sub.status==="expired"?T("pass.renewMonthlyPass",{price:shortPrice},"Renew Monthly Pass · "+shortPrice):T("pass.getMonthlyPassPrice",{price:shortPrice},"Get Monthly Pass · "+shortPrice);
  btn.addEventListener("click",()=>openPassDialog({opener:btn}));
  host.append(head,copy,terms,btn);
}
function paintTocAccess(slug){
  if(!tocPassBanner)return;
  const meta=metaFor(slug);
  const hasPaid=meta.chapters.some(c=>c.paid);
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
        if(!ch.paid)durEl.textContent=fmt(ch.dur)+" · "+T("toc.free",undefined,"Free");
        else if(item?.unlocked)durEl.textContent=fmt(ch.dur)+" · "+(item.viaPass?T("toc.pass",undefined,"Pass"):T("toc.unlocked",undefined,"Unlocked"));
        else durEl.textContent=fmt(ch.dur)+" · "+T("toc.locked",undefined,"Locked");
      }
    });
    const anyLocked=a.chapters?.some(c=>!c.unlocked);
    tocPassBanner.replaceChildren();
    if(a.passActive){
      const sub=subscriptionData?.subscription;
      tocPassBanner.hidden=false;
      const p=document.createElement("p");
      p.textContent=sub?.expiresAt?T("pass.tocActiveUntil",{date:formatPassDate(sub.expiresAt)},"Monthly Pass active until "+formatPassDate(sub.expiresAt)+" · All chapters unlocked."):T("pass.tocActive",undefined,"Monthly Pass active · All chapters unlocked.");
      tocPassBanner.append(p);
    }else if(anyLocked){
      const plan=getPassPlan();
      const sub=subscriptionData?.subscription;
      tocPassBanner.hidden=false;
      const text=document.createElement("div");text.className="pass-toc-copy";
      const strong=document.createElement("strong");
      const total=passPriceTotal(plan),period=passPeriodLabel(plan);
      strong.textContent=T("pass.tocUnlockAll",{price:total,period},`Unlock all playable chapters · ${total} ${period}`);
      const small=document.createElement("small");
      const summaryText=passEligibilityText(getEligibilitySummary(),"Includes all playable books & chapters.");
      small.textContent=T("pass.tocSummary",{summary:summaryText},summaryText+" Manual renewal.");
      text.append(strong,small);
      const btn=document.createElement("button");btn.type="button";btn.className="pass-toc-btn";btn.setAttribute("aria-haspopup","dialog");
      btn.textContent=sub?.status==="expired"?T("pass.renewPassShort",undefined,"Renew Pass"):T("pass.getPass",undefined,"Get Pass");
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
  title.textContent=T("pass.lockTitle",{n:chapter.no},"Chapter "+chapter.no+" is locked");
  const subtext=document.createElement("p");subtext.className="pass-lock-sub";
  subtext.textContent=T("pass.lockSub",undefined,"Unlock all playable books & chapters with a Monthly Pass.");
  const passBox=document.createElement("div");passBox.className="pass-lock-box";
  const passHead=document.createElement("div");passHead.className="pass-entry-head";
  const passName=document.createElement("strong");passName.textContent=passEntryTitle(plan);
  const badge=document.createElement("span");badge.className="pass-status-pill"+(sub.status==="expired"?" is-expired":"");
  badge.textContent=sub.status==="expired"?T("pass.statusExpired",undefined,"Expired"):T("pass.recommended",undefined,"Recommended");
  passHead.append(passName,badge);
  const inc=document.createElement("p");inc.className="pass-entry-copy";
  inc.textContent=passEligibilityText(summary,"Includes all playable books and chapters while active. Free chapters stay free.")+(sub.status==="expired"&&sub.expiresAt?T("pass.expiredOnSentence",{date:formatPassDate(sub.expiresAt)}," Expired on "+formatPassDate(sub.expiresAt)+"."):"");
  const terms=document.createElement("p");terms.className="pass-entry-terms";
  terms.textContent=T("pass.entryTerms",undefined,"Manual renewal — expires after 1 month unless you pay again.");
  const passBtn=document.createElement("button");passBtn.type="button";passBtn.className="pass-primary-btn";passBtn.setAttribute("aria-haspopup","dialog");
  const shortPrice=passPriceShort(plan);
  passBtn.textContent=sub.status==="expired"?T("pass.renewMonthlyPass",{price:shortPrice},"Renew Monthly Pass · "+shortPrice):T("pass.getMonthlyPassPrice",{price:shortPrice},"Get Monthly Pass · "+shortPrice);
  passBtn.addEventListener("click",()=>openPassDialog({opener:passBtn}));
  passBox.append(passHead,inc,terms,passBtn);
  readerLockCard.append(title,subtext,passBox);
}
function refreshOpenContentPassUI(){
  paintProfilePass();
  if(drawer.open&&drawer.dataset.slug&&bySlug[drawer.dataset.slug]){
    const b=bySlug[drawer.dataset.slug];
    const chapterList=chapterMedia(b.slug);
    if(chapterList.length){
      void backend.request("/api/books/"+b.slug+"/access").then(a=>{
        sheetAccessCache.set(b.slug, a);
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
function passCheckoutErrorText(error){
  const raw=error&&error.message?String(error.message):"";
  if(/verification service unavailable/i.test(raw))return T("auth.captchaUnavailable",undefined,"Verification is temporarily unavailable. Please try again.");
  if(/payment verification required|verification required/i.test(raw))return T("auth.captchaRequired",undefined,"Complete the verification check and try again.");
  if(/payment verification failed|verification failed/i.test(raw))return T("auth.captchaFailed",undefined,"Verification failed. Please try again.");
  return raw||T("pass.checkoutStartFailed",undefined,"Could not start secure checkout. No payment was taken.");
}
function renderPassDialog(opts={}){
  if(!passSheet||!passBody||!passFooter)return;
  const plan=getPassPlan();
  const sub=subscriptionData?.subscription||{status:"none",active:false,expiresAt:null};
  const paymentMode=subscriptionData?.paymentMode||"disabled";
  const paymentsEnabled=subscriptionData?.paymentsEnabled??(paymentMode!=="disabled");
  const eligibleBooks=getEligibleBooks();
  const summary=getEligibilitySummary();
  const pendingOrder=getLatestPendingPassOrder();
  const key=["plan",plan.amountCents,plan.priceUsd,plan.currency,backend.user?backend.user.id:"guest",paymentMode,sub.status,sub.expiresAt||0,eligibleBooks.length,summary?.summaryText||"",pendingOrder?.id||"",passState.orderBusy?1:0,passState.verifyBusy?1:0,passState.error,getLanguage()].join("|");
  if(key===passState.lastRenderKey&&!opts.force)return;
  passState.lastRenderKey=key;
  const protectCheckout=!!(backend.user&&paymentsEnabled&&turnstileProtectedCheckout());
  if(protectCheckout){
    const shouldReset=passState.resetTurnstile;
    passState.resetTurnstile=false;
    void prepareTurnstileWidget("checkout",{reset:shouldReset});
  }else if(turnstileRuntime.widgets.has("checkout")){
    clearTurnstileWidget("checkout",{hide:true});
  }else if(passTurnstile){
    passTurnstile.hidden=true;
  }
  const prevScroll=passBody.scrollTop;
  const heading=passHeading(plan);
  const priceShort=passPriceShort(plan);
  const priceTotal=passPriceTotal(plan);
  const periodLabel=passPeriodLabel(plan);
  const expiresText=Number.isFinite(sub.expiresAt)?formatPassDate(sub.expiresAt):"";
  const expiresDate=Number.isFinite(sub.expiresAt)?formatPassDateOnly(sub.expiresAt):"";
  const durationPhrase=passDurationPhrase(plan);
  announcePass(sub.active?T("pass.announceActive",{heading,date:expiresDate},heading+" active until "+expiresDate):T("pass.announcePrice",{price:priceShort,period:periodLabel},priceShort+" "+periodLabel+" · Manual renewal"));
  passBody.replaceChildren();
  passFooter.replaceChildren();

  // 2-5. Heading, monthly price, membership status and renewal explanation.
  const hero=document.createElement("header");hero.className="pass-hero";
  const title=document.createElement("h2");title.className="pass-title";title.id="passDialogTitle";title.tabIndex=-1;title.textContent=heading;
  const price=document.createElement("p");price.className="pass-price";
  const amt=document.createElement("span");amt.className="pass-price-amount";amt.textContent=priceShort;
  const per=document.createElement("span");per.className="pass-price-period";per.textContent=periodLabel;
  price.append(amt,per);
  const status=document.createElement("p");
  status.className="pass-status "+(sub.active?"is-active":sub.status==="expired"?"is-expired":sub.status==="revoked"?"is-revoked":"is-inactive");
  const dot=document.createElement("span");dot.className="pass-status-dot";dot.setAttribute("aria-hidden","true");
  const statusLabel=document.createElement("strong");statusLabel.className="pass-status-label";
  if(sub.active){
    statusLabel.textContent=expiresDate?T("pass.statusActiveUntil",{date:expiresDate},"Active until "+expiresDate):T("pass.statusActiveMembership",undefined,"Active membership");
  }else if(sub.status==="expired"){
    statusLabel.textContent=expiresDate?T("pass.statusExpiredOn",{date:expiresDate},"Expired on "+expiresDate):T("pass.statusMembershipExpired",undefined,"Membership expired");
  }else if(sub.status==="revoked"){
    const revokedDate=Number.isFinite(sub.revokedAt)?formatPassDateOnly(sub.revokedAt):"";
    statusLabel.textContent=revokedDate?T("pass.statusRevokedOn",{date:revokedDate},"Revoked on "+revokedDate):T("pass.statusMembershipRevoked",undefined,"Membership revoked");
  }else{
    statusLabel.textContent=T("pass.statusNotSubscribed",undefined,"Not subscribed");
  }
  status.append(dot,statusLabel);
  const note=document.createElement("p");note.className="pass-hero-note";
  if(sub.active){
    note.textContent=T("pass.heroNoteActive",{duration:durationPhrase},"Renew now to extend your pass by "+durationPhrase+".");
  }else if(sub.status==="expired"){
    note.textContent=T("pass.heroNoteExpired",{duration:durationPhrase},"Renew now to restore access for "+durationPhrase+".");
  }else if(sub.status==="revoked"){
    note.textContent=T("pass.heroNoteRevoked",{duration:durationPhrase},"Renew now to start a new pass for "+durationPhrase+".");
  }else{
    note.textContent=T("pass.heroNoteNew",{duration:durationPhrase},"Get "+durationPhrase+" of access to every playable book and chapter.");
  }
  hero.append(title,price,status,note);
  passBody.append(hero);

  // 6. Included books and chapters.
  const inc=document.createElement("section");inc.className="pass-block pass-included";
  const summaryAria=passEligibilityText(summary,"books and chapters in your pass");
  inc.setAttribute("aria-label",T("pass.includedAria",{summary:summaryAria},"Included: "+summaryAria));
  const incHead=document.createElement("div");incHead.className="pass-sec-head";
  const incTitle=document.createElement("h3");incTitle.className="pass-sec-title";incTitle.textContent=T("pass.included",undefined,"Included");
  const incMeta=document.createElement("span");incMeta.className="pass-sec-meta";
  const playableCount=Number(summary?.playableBookCount);
  let playableN=0;
  if(Number.isFinite(playableCount)&&playableCount>0)playableN=playableCount;
  else if(eligibleBooks.length)playableN=eligibleBooks.length;
  if(playableN>0)incMeta.textContent=TN("pass.playableBooks",playableN,{},"{count} playable book","{count} playable books");
  incHead.append(incTitle,incMeta);
  const books=document.createElement("ul");books.className="pass-books";
  const bookIconSvg='<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-book-open"><path d="M12 7v14"/><path d="M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z"/></svg>';
  const addBookRow=(titleText,metaText)=>{
    const li=document.createElement("li");
    const icon=document.createElement("span");icon.className="pass-icon pass-book-icon";icon.setAttribute("aria-hidden","true");icon.innerHTML=bookIconSvg;
    const copy=document.createElement("span");copy.className="pass-book-copy";
    const name=document.createElement("span");name.className="pass-book-title";name.textContent=titleText;
    const meta=document.createElement("span");meta.className="pass-book-meta";meta.textContent=metaText;
    copy.append(name,meta);li.append(icon,copy);books.append(li);
  };
  if(eligibleBooks.length){
    for(const eb of eligibleBooks){
      const count=Number(eb.chapterCount)||0;
      const parts=[TN("pass.chaptersCount",count,{},"{count} chapter","{count} chapters")];
      if(eb.paidChapterCount>0)parts.push(T("pass.paidCount",{count:eb.paidChapterCount},eb.paidChapterCount+" paid"));
      if(eb.freeChapterCount>0)parts.push(T("pass.freeCount",{count:eb.freeChapterCount},eb.freeChapterCount+" free"));
      const lb=bySlug[eb.slug],bk=backendBooks.get(eb.slug);
      const displayTitle=lb?bookTitle(lb):(isKm()&&bk?.titleKm)?bk.titleKm:eb.title;
      addBookRow(displayTitle,parts.join(" · "));
    }
  }else{
    addBookRow(T("pass.allPlayableTitles",undefined,"All playable catalog titles"),T("pass.allPlayableMeta",undefined,"Every book with playable chapters"));
  }
  inc.append(incHead,books);
  passBody.append(inc);

  // 7. ABA / KHQR payment method.
  const method=document.createElement("section");method.className="pass-block pass-method";method.setAttribute("aria-label",T("pass.paymentMethod",undefined,"Payment method"));
  const methodTitle=document.createElement("h3");methodTitle.className="pass-sec-title";methodTitle.textContent=T("pass.paymentMethod",undefined,"Payment method");
  const methodRow=document.createElement("div");methodRow.className="pass-method-row";
  const methodIcon=document.createElement("span");methodIcon.className="pass-icon pass-method-icon";methodIcon.setAttribute("aria-hidden","true");
  methodIcon.innerHTML='<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-credit-card"><rect width="20" height="14" x="2" y="5" rx="2"/><line x1="2" x2="22" y1="10" y2="10"/></svg>';
  const methodCopy=document.createElement("div");methodCopy.className="pass-method-copy";
  const methodName=document.createElement("strong");methodName.textContent=T("pass.abaKhqr",undefined,"ABA / KHQR");
  const methodSub=document.createElement("span");
  methodSub.textContent=paymentsEnabled?T("pass.viaKhqrpay",undefined,"via KHQRPay"):T("pass.paymentsNotConfigured",undefined,"Online payments are not configured yet");
  methodCopy.append(methodName,methodSub);
  methodRow.append(methodIcon,methodCopy);
  method.append(methodTitle,methodRow);
  passBody.append(method);

  // 8. Expandable renewal terms.
  const termsNodes=[];
  const renewalNote=document.createElement("p");
  renewalNote.textContent=passRenewalNote(plan,"Manual renewal only. Your pass lasts 1 calendar month from confirmed payment and expires on that date unless you pay again.");
  termsNodes.push(renewalNote);
  if(sub.active&&expiresText){
    const activeTerm=document.createElement("p");
    activeTerm.textContent=T("pass.termActiveUntil",{date:expiresText},"Your current access runs until "+expiresText+". Renewing early extends access by 1 calendar month from that end date.");
    termsNodes.push(activeTerm);
  }else if(sub.status==="expired"&&expiresText){
    const expiredTerm=document.createElement("p");
    expiredTerm.textContent=T("pass.termExpiredOn",{date:expiresText},"Your previous pass expired on "+expiresText+". Subscribing again restores access for 1 calendar month from the new payment.");
    termsNodes.push(expiredTerm);
  }
  const noAuto=document.createElement("p");
  const manualNoAuto=plan.autoRenew===false||plan.manualRenewal!==false;
  noAuto.textContent=manualNoAuto?T("pass.noAutoBilling",undefined,"No automatic billing or recurring charges: each pass is paid once through KHQRPay (ABA / KHQR)."):T("pass.billingFollows",undefined,"Billing follows the renewal settings shown at checkout.");
  termsNodes.push(noAuto);
  const pricingSummary=passPricingSummary(plan);
  if(pricingSummary){
    const coverage=document.createElement("p");coverage.textContent=pricingSummary;termsNodes.push(coverage);
  }
  const termsLinks=document.createElement("p");termsLinks.className="pass-acc-linkrow";
  termsLinks.append(document.createTextNode(T("pass.fullDetailsIn",undefined,"Full details in ")),passLink("/terms",T("legal.termsOfService",undefined,"Terms of Service")),document.createTextNode(T("pass.sentenceEnd",undefined,".")));
  termsNodes.push(termsLinks);
  passBody.append(makePassAccordion("terms",T("pass.renewalTerms",undefined,"Renewal terms"),manualNoAuto?T("pass.manualRenewalNoAutoBilling",undefined,"Manual renewal · No automatic billing"):"",termsNodes));

  // 9. Expandable refund policy.
  const refundNodes=[];
  const refundWindow=Number(plan.refundPolicy?.windowDays);
  const refundLead=document.createElement("p");
  refundLead.textContent=Number.isFinite(refundWindow)&&refundWindow>0
    ?T("pass.refundLead",{dayCount:refundWindow},"Refund requests can be made within "+refundWindow+" days of payment.")
    :T("pass.refundLeadGeneric",undefined,"Refunds are handled under the SdabNovel Refund Policy.");
  refundNodes.push(refundLead);
  const refundSummary=passRefundSummary(plan);
  if(refundSummary){
    const refundSum=document.createElement("p");refundSum.textContent=refundSummary;refundNodes.push(refundSum);
  }
  const refundLinks=document.createElement("p");refundLinks.className="pass-acc-linkrow";
  refundLinks.append(passLink("/refund",T("pass.readFullRefundPolicy",undefined,"Read full Refund Policy")));
  refundNodes.push(refundLinks);
  passBody.append(makePassAccordion("refund",T("pass.refundPolicy",undefined,"Refund policy"),"",refundNodes));

  // 10-12. Sticky footer: pending/error notices, total due, primary action and legal links.
  if(pendingOrder){
    const pending=document.createElement("div");pending.className="pass-pending";
    const p=document.createElement("p");
    p.textContent=T("pass.pending",{id:pendingOrder.id.slice(0,8)},"Checkout waiting for payment (order "+pendingOrder.id.slice(0,8)+"…).");
    const pendingActions=document.createElement("div");pendingActions.className="pass-pending-actions";
    const resume=document.createElement("button");resume.type="button";resume.className="pass-pending-resume";
    resume.textContent=T("pass.resumeCheckout",undefined,"Resume checkout");
    resume.addEventListener("click",()=>resumePendingCheckout(pendingOrder,resume));
    const status=document.createElement("a");status.href="/payment/success?order="+encodeURIComponent(pendingOrder.id);status.textContent=T("pass.viewStatus",undefined,"View status");
    pendingActions.append(resume,status);
    pending.append(p,pendingActions);
    passFooter.append(pending);
  }
  if(passState.error){
    const err=document.createElement("div");err.className="pass-error";err.setAttribute("role","alert");
    const errTitle=document.createElement("strong");errTitle.textContent=T("pass.checkoutErrorTitle",undefined,"Checkout couldn't start");
    const errMsg=document.createElement("p");errMsg.textContent=passState.error;
    const errGuide=document.createElement("p");errGuide.className="pass-error-guide";
    errGuide.append(document.createTextNode(T("pass.noPaymentTaken",undefined,"No payment was taken. Try again or ")),passLink("/support",T("pass.contactSupport",undefined,"contact support")),document.createTextNode(T("pass.ifContinues",undefined," if it continues.")));
    err.append(errTitle,errMsg,errGuide);
    passFooter.append(err);
  }
  const total=document.createElement("div");total.className="pass-total";
  const totalLabel=document.createElement("span");totalLabel.textContent=T("pass.totalDue",undefined,"Total due");
  const totalValue=document.createElement("strong");totalValue.textContent=priceTotal;
  total.append(totalLabel,totalValue);
  passFooter.append(total);

  const actions=document.createElement("div");actions.className="pass-actions";
  if(!backend.user){
    const signBtn=document.createElement("button");signBtn.type="button";signBtn.className="pass-primary-btn pass-cta";
    signBtn.textContent=T("pass.signInToSubscribe",undefined,"Sign in to subscribe");
    signBtn.addEventListener("click",()=>{
      passSheet.__opener=null;
      closeSheet(passSheet);
      setView("profile");
      requestAnimationFrame(()=>document.getElementById("signinEmail")?.focus({preventScroll:true}));
    });
    actions.append(signBtn);
  }else if(!paymentsEnabled){
    const disabledBtn=document.createElement("button");disabledBtn.type="button";disabledBtn.className="pass-primary-btn pass-cta";
    disabledBtn.disabled=true;disabledBtn.textContent=T("pass.paymentsUnavailable",undefined,"Payments unavailable");
    const muted=document.createElement("p");muted.className="pass-muted-note";
    muted.textContent=T("pass.paymentsUnavailableNote",undefined,"Online payments are not configured yet. Free chapters remain available.");
    actions.append(disabledBtn,muted);
  }else{
    const payBtn=document.createElement("button");payBtn.type="button";payBtn.className="pass-primary-btn pass-cta";
    payBtn.disabled=passState.orderBusy||passState.verifyBusy;
    if(passState.orderBusy||passState.verifyBusy){
      payBtn.setAttribute("aria-busy","true");
      const spinner=document.createElement("span");spinner.className="pass-spinner";spinner.setAttribute("aria-hidden","true");
      const label=document.createElement("span");
      label.textContent=passState.orderBusy?T("pass.khqr.creating",undefined,"Creating secure QR…"):T("pass.verifying",undefined,"Verifying…");
      payBtn.append(spinner,label);
    }else{
      payBtn.textContent=(sub.active||sub.status==="expired"||sub.status==="revoked")?T("pass.renewPass",undefined,"Renew pass"):T("pass.getMonthlyPass",undefined,"Get Monthly Pass");
    }
    payBtn.addEventListener("click",()=>void startPassCheckout());
    actions.append(payBtn);
  }
  passFooter.append(actions);

  const links=document.createElement("nav");links.className="pass-footer-links";links.setAttribute("aria-label",T("pass.legalAndSupportAria",undefined,"Legal and support"));
  [["/terms",T("legal.terms",undefined,"Terms")],["/privacy",T("legal.privacy",undefined,"Privacy")],["/support",T("legal.support",undefined,"Support")]].forEach(([href,label],i)=>{
    if(i>0){const sep=document.createElement("span");sep.className="pass-footer-sep";sep.setAttribute("aria-hidden","true");sep.textContent="·";links.append(sep);}
    const a=document.createElement("a");a.href=href;a.target="_blank";a.rel="noopener noreferrer";a.textContent=label;links.append(a);
  });
  passFooter.append(links);

  passBody.scrollTop=prevScroll;
  if(opts.moveFocus)requestAnimationFrame(()=>{const t=document.getElementById("passDialogTitle");if(t&&t.isConnected)t.focus({preventScroll:true});});
}

function refreshSubscription({silent=true}={}){
  if(subscriptionFlight)return subscriptionFlight;
  const req=++passRequestSeq;
  let flight=null;
  flight=(async()=>{
    try{
      const data=await backend.getSubscription();
      if(req!==passRequestSeq)return data;
      const wasActive=!!subscriptionData?.subscription?.active;
      subscriptionData=data;
      profilePassError=null;
      paintProfilePass();
      if(!wasActive&&data.subscription?.active)refreshOpenContentPassUI();
      if(passSheet.open)renderPassDialog({force:false});
      return data;
    }catch(error){
      if(req===passRequestSeq&&!subscriptionData){
        profilePassError=error||new Error("unavailable");
        paintProfilePass();
      }
      if(!silent&&passSheet.open){
        announcePass(error?.message||T("pass.couldNotRefresh",undefined,"Could not refresh pass status."));
      }
      throw error;
    }finally{
      if(subscriptionFlight===flight){
        subscriptionFlight=null;
        if(profilePassError)paintProfilePass();
      }
    }
  })();
  subscriptionFlight=flight;
  return flight;
}

async function startPassCheckout(opts={}){
  const opener=opts&&opts.opener instanceof HTMLElement
    ?opts.opener
    :(document.activeElement instanceof HTMLElement?document.activeElement:null);
  if(!backend.user||passState.orderBusy||passState.verifyBusy||passState.checkoutLock)return;
  passState.checkoutLock=true;
  try{
    let turnstileToken="";
    passState.error="";
    if(turnstileProtectedCheckout()){
      turnstileToken=getTurnstileToken("checkout");
      if(!turnstileToken){
        passState.verifyBusy=true;
        renderPassDialog({force:true,moveFocus:false});
        turnstileToken=await prepareTurnstileWidget("checkout",{wait:true});
        passState.verifyBusy=false;
        if(!turnstileToken){
          const detail=turnstileMissingDetail("checkout");
          passState.error=T(detail.key,undefined,detail.fallback);
          renderPassDialog({force:true,moveFocus:true});
          return;
        }
      }
    }
    passState.orderBusy=true;
    renderPassDialog({force:true,moveFocus:false});
    let res;
    try{
      res=await backend.createSubscriptionOrder(turnstileToken?{turnstileToken}:{});
    }catch(error){
      if(turnstileProtectedCheckout())resetTurnstileWidget("checkout");
      throw error;
    }
    if(turnstileProtectedCheckout())resetTurnstileWidget("checkout");
    const orderId=res.orderId||res.id;
    if(!orderId)throw new Error(T("pass.orderNotCreated",undefined,"Checkout order was not created."));
    passState.orderBusy=false;
    const order={...res,id:res.id||orderId,orderId};
    if(res.qrImage){
      renderPassDialog({force:true,moveFocus:false});
      const liveOpener=passSheet?.querySelector(".pass-cta:not(:disabled)")||document.getElementById("passDialogTitle")||opener;
      openKhqrDialog(order,{opener:liveOpener});
      return;
    }
    if(res.checkoutUrl){
      renderPassDialog({force:true,moveFocus:false});
      try{window.open(res.checkoutUrl,"_blank","noopener");}catch{}
      location.assign("/payment/success?order="+encodeURIComponent(orderId));
      return;
    }
    renderPassDialog({force:true,moveFocus:false});
    const liveOpener=passSheet?.querySelector(".pass-cta:not(:disabled)")||document.getElementById("passDialogTitle")||opener;
    openKhqrDialog(order,{opener:liveOpener,phase:"unavailable"});
  }catch(error){
    passState.orderBusy=false;
    passState.verifyBusy=false;
    passState.error=passCheckoutErrorText(error);
    renderPassDialog({force:true,moveFocus:true});
  }finally{
    passState.checkoutLock=false;
  }
}

/* ---------- in-app KHQR checkout sheet ---------- */
const KHQR_ROSETTE_SVG='<svg viewBox="0 0 40 40" aria-hidden="true"><g fill="none" stroke="#fff" stroke-width="2.4" stroke-linejoin="round"><rect x="9.5" y="9.5" width="21" height="21" rx="3"/><rect x="9.5" y="9.5" width="21" height="21" rx="3" transform="rotate(45 20 20)"/><rect x="15" y="15" width="10" height="10" rx="2.2"/></g></svg>';
const KHQR_DOWNLOAD_SVG='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/><path d="M12 15V3"/></svg>';

function khqrActive(){
  return !!(khqrSheet&&khqrSheet.open&&!khqrSheet.classList.contains("is-closing"));
}
function khqrTitleFor(phase){
  switch(phase){
    case "paid":return T("pass.khqr.paidTitle",undefined,"Payment confirmed");
    case "expired":return T("pass.khqr.expiredTitle",undefined,"QR expired");
    case "failed":return T("pass.khqr.failedTitle",undefined,"Payment could not be completed");
    case "confirming":return T("pass.khqr.confirmingTitle",undefined,"Confirming your payment");
    case "held":return T("pass.khqr.heldTitle",undefined,"Payment under review");
    case "error":return T("pass.khqr.errorTitle",undefined,"Couldn't check this payment");
    case "unavailable":return T("pass.khqr.unavailableTitle",undefined,"QR code unavailable");
    case "creating":return T("pass.khqr.creating",undefined,"Creating secure QR…");
    case "waiting":
    case "scanned":
    default:return T("pass.khqr.scanToPay",undefined,"Scan to Pay");
  }
}
function khqrStateIcon(phase){
  if(phase==="paid")return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>';
  if(phase==="expired")return '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/></svg>';
  if(phase==="confirming")return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/><path d="m9 12 2 2 4-4"/></svg>';
  if(phase==="held")return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><path d="M12 9v4"/><path d="M12 17h.01"/></svg>';
  return '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M12 8v4"/><path d="M12 16h.01"/></svg>';
}
function khqrAmountParts(order){
  const cents=Number(order?.amountCents);
  const amountCents=Number.isFinite(cents)&&cents>=0?cents:200;
  const currency=String(order?.currency||"USD").toUpperCase();
  return {
    value:(amountCents/100).toFixed(2),
    currency,
    total:formatCurrency(amountCents,{cents:true,currency,showCode:true})
  };
}
function khqrFormatRemaining(expMs){
  const secs=Math.max(0,Math.ceil((expMs-Date.now())/1000));
  const h=Math.floor(secs/3600),m=Math.floor((secs%3600)/60),s=secs%60;
  const mm=String(m).padStart(2,"0"),ss=String(s).padStart(2,"0");
  return h>0?`${h}:${mm}:${ss}`:`${mm}:${ss}`;
}
function paintKhqrCountdown(){
  const el=document.getElementById("khqrCountdownValue");
  if(!el)return;
  const exp=Number(khqrState.order?.expiresAt);
  el.textContent=Number.isFinite(exp)&&exp>0?khqrFormatRemaining(exp):"";
}
function khqrPhaseFor(order){
  if(!order)return "creating";
  if(order.status==="paid")return "paid";
  if(order.status==="held")return "held";
  if(order.status==="cancelled"||order.status==="refunded")return "failed";
  if(order.status!=="pending")return "failed";
  const attempt=order.attemptStatus||order.qrStatus||null;
  const provider=order.providerStatus||null;
  if(order.monitoringGap===true||attempt==="unknown"||provider==="paid")return "confirming";
  if(attempt==="failed"||provider==="failed")return "failed";
  if(attempt==="expired"||provider==="expired")return "expired";
  const exp=Number(order.expiresAt);
  if(Number.isFinite(exp)&&exp>0&&exp<=Date.now())return "expired";
  if(!order.qrImage)return "unavailable";
  return attempt==="scanned"||provider==="scanned"?"scanned":"waiting";
}
function announceKhqr(text){
  if(!khqrLive||!text)return;
  if(khqrLive.textContent!==text)khqrLive.textContent=text;
}
function khqrMetaRow(label,value){
  const row=document.createElement("div");row.className="khqr-meta-row";
  const dt=document.createElement("dt");dt.textContent=label;
  const dd=document.createElement("dd");dd.textContent=value;
  row.append(dt,dd);
  return row;
}
function khqrButton({id,label,primary=true,busy=false,onClick}={}){
  const btn=document.createElement("button");
  btn.type="button";
  if(id)btn.id=id;
  btn.className=primary?"khqr-primary":"khqr-secondary";
  if(busy){
    btn.disabled=true;
    const spin=document.createElement("span");spin.className="khqr-spinner";spin.setAttribute("aria-hidden","true");
    const txt=document.createElement("span");txt.textContent=label;
    btn.append(spin,txt);
  }else{
    btn.textContent=label;
  }
  if(typeof onClick==="function")btn.addEventListener("click",onClick);
  return btn;
}
function khqrDetailsLink(order,primary=false){
  if(!order||!(order.orderId||order.id))return document.createDocumentFragment();
  const a=document.createElement("a");
  a.id="khqrPaymentDetails";
  a.className=primary?"khqr-primary":"khqr-secondary";
  a.href="/payment/success?order="+encodeURIComponent(order.orderId||order.id);
  a.target="_blank";
  a.rel="noopener noreferrer";
  a.textContent=T("pass.khqr.paymentDetails",undefined,"Payment details");
  return a;
}
function buildKhqrLegal(){
  const nav=document.createElement("nav");
  nav.className="khqr-legal";
  nav.setAttribute("aria-label",T("pass.legalAndSupportAria",undefined,"Legal and support"));
  [["/terms",T("legal.footer.terms",undefined,"Terms")],["/refund",T("legal.footer.refund",undefined,"Refund")],["/support",T("legal.footer.support",undefined,"Support")]].forEach(([href,label],i)=>{
    if(i>0){
      const sep=document.createElement("span");sep.className="khqr-legal-sep";sep.setAttribute("aria-hidden","true");sep.textContent="·";
      nav.append(sep);
    }
    const a=document.createElement("a");
    a.href=href;a.target="_blank";a.rel="noopener noreferrer";a.textContent=label;
    nav.append(a);
  });
  return nav;
}
function buildKhqrStateView(phase){
  const order=khqrState.order||{};
  const sub=order.subscription||subscriptionData?.subscription||{};
  const wrap=document.createElement("div");
  wrap.className="khqr-state khqr-state--"+phase;
  const icon=document.createElement("div");
  icon.className="khqr-state-icon";
  icon.setAttribute("aria-hidden","true");
  if(phase==="creating"){
    const spin=document.createElement("span");spin.className="khqr-spinner";icon.append(spin);
  }else{
    icon.innerHTML=khqrStateIcon(phase);
  }
  const title=document.createElement("h2");
  title.className="khqr-title";title.id="khqrTitle";title.tabIndex=-1;
  title.textContent=khqrTitleFor(phase);
  wrap.append(icon,title);
  let copyText="";
  if(phase==="paid"){
    const endMs=Number(sub?.active&&Number.isFinite(sub.expiresAt)?sub.expiresAt:(Number.isFinite(order.periodEnd)?order.periodEnd:sub?.expiresAt));
    const endDate=Number.isFinite(endMs)&&endMs>0?formatPassDateOnly(endMs):"";
    copyText=endDate
      ?T("pass.khqr.paidBody",{date:endDate},"Your Monthly Pass is active until "+endDate+".")
      :T("pass.khqr.paidBodyNoDate",undefined,"Your Monthly Pass is now active.");
  }else if(phase==="expired"){
    copyText=T("pass.khqr.expiredBody",undefined,"Create a new QR to continue paying. If you already paid, check payment details first.");
  }else if(phase==="failed"){
    copyText=T("pass.khqr.failedBody",undefined,"No payment was taken. Create a new QR to try again.");
  }else if(phase==="confirming"){
    copyText=T("pass.khqr.confirmingBody",undefined,"We're verifying this payment with KHQRPay. If you were charged, your pass activates automatically once confirmed.");
  }else if(phase==="held"){
    copyText=T("pass.khqr.heldBody",undefined,"This payment needs a quick manual check. Your pass activates automatically if it's approved.");
  }else if(phase==="unavailable"){
    copyText=T("pass.khqr.unavailableBody",undefined,"Open payment details to view this order or start a new checkout.");
  }
  if(copyText){
    const copy=document.createElement("p");copy.className="khqr-copy";copy.textContent=copyText;wrap.append(copy);
  }
  if(phase==="paid"&&order.id){
    const meta=document.createElement("dl");meta.className="khqr-meta";
    meta.append(khqrMetaRow(T("success.row.amount",undefined,"Amount"),khqrAmountParts(order).total));
    const idRow=khqrMetaRow(T("success.row.orderId",undefined,"Order ID"),String(order.id));
    idRow.querySelector("dd")?.classList.add("khqr-mono");
    meta.append(idRow);
    wrap.append(meta);
    const note=document.createElement("p");note.className="khqr-note";
    note.textContent=T("pass.manualRenewalNoAuto",undefined,"Manual renewal · No auto billing");
    wrap.append(note);
  }
  if(khqrState.error){
    const err=document.createElement("p");err.className="khqr-state-error";err.setAttribute("role","alert");
    err.textContent=khqrState.error;
    wrap.append(err);
  }
  const actions=document.createElement("div");actions.className="khqr-actions";
  if(phase==="paid"){
    actions.append(
      khqrButton({id:"khqrDone",label:T("pass.khqr.done",undefined,"Done"),onClick:()=>closeKhqrDialog({paid:true})}),
      khqrDetailsLink(order)
    );
  }else if(phase==="expired"||phase==="failed"){
    const busy=khqrState.actionBusy;
    actions.append(
      khqrButton({
        id:"khqrNewQr",
        label:busy?T("pass.khqr.newQrBusy",undefined,"Creating new QR…"):T("pass.khqr.newQr",undefined,"Create new QR"),
        busy,
        onClick:()=>void regenerateKhqr()
      }),
      khqrDetailsLink(order)
    );
  }else if(phase==="confirming"||phase==="held"){
    const busy=khqrState.actionBusy;
    actions.append(
      khqrButton({
        id:"khqrCheckStatus",
        label:busy?T("pass.checking",undefined,"Checking…"):T("success.checkStatus",undefined,"Check status"),
        busy,
        onClick:()=>void pollKhqrOrder({manual:true})
      }),
      khqrDetailsLink(order)
    );
  }else if(phase==="error"){
    const busy=khqrState.actionBusy;
    actions.append(
      khqrButton({
        id:"khqrRetry",
        label:busy?T("pass.checking",undefined,"Checking…"):T("common.retry",undefined,"Try again"),
        busy,
        onClick:()=>void pollKhqrOrder({manual:true})
      }),
      khqrDetailsLink(order),
      khqrButton({id:"khqrSecondaryClose",label:T("common.close",undefined,"Close"),primary:false,onClick:()=>closeKhqrDialog()})
    );
  }else if(phase==="unavailable"){
    if(order.id)actions.append(khqrDetailsLink(order,true));
    actions.append(khqrButton({id:"khqrSecondaryClose",label:T("common.close",undefined,"Close"),primary:false,onClick:()=>closeKhqrDialog()}));
  }
  if(actions.childElementCount)wrap.append(actions);
  return wrap;
}
function buildKhqrQrView(order,phase){
  const parts=khqrAmountParts(order);
  const wrap=document.createElement("div");
  wrap.className="khqr-pay";
  const title=document.createElement("h2");
  title.className="khqr-title sr-only";title.id="khqrTitle";title.tabIndex=-1;
  title.textContent=khqrTitleFor(phase);
  wrap.append(title);

  const head=document.createElement("div");head.className="khqr-main";
  const merchant=document.createElement("p");merchant.className="khqr-merchant";
  merchant.textContent=String(order.merchantName||"SdabNovel");
  const amount=document.createElement("p");amount.className="khqr-amount";
  const amtVal=document.createElement("span");amtVal.className="khqr-amount-value";amtVal.textContent=parts.value;
  const amtCur=document.createElement("span");amtCur.className="khqr-amount-cur";amtCur.textContent=parts.currency;
  amount.append(amtVal,amtCur);
  head.append(merchant,amount);
  wrap.append(head);

  const rule=document.createElement("div");rule.className="khqr-rule";rule.setAttribute("aria-hidden","true");
  wrap.append(rule);

  const main=document.createElement("div");main.className="khqr-main khqr-main-qr";
  const qrBox=document.createElement("div");qrBox.className="khqr-qr";
  const img=document.createElement("img");
  img.className="khqr-qr-img";
  img.src=order.qrImage;
  img.alt=T("pass.khqr.qrAlt",{amount:parts.total},"KHQR payment code for "+parts.total);
  img.draggable=false;img.decoding="async";
  const badge=document.createElement("span");badge.className="khqr-badge";badge.setAttribute("aria-hidden","true");
  const badgeInner=document.createElement("span");badgeInner.className="khqr-badge-inner";badgeInner.innerHTML=KHQR_ROSETTE_SVG;
  badge.append(badgeInner);
  qrBox.append(img,badge);

  const scan=document.createElement("p");scan.className="khqr-scan";
  scan.textContent=T("pass.khqr.scanToPay",undefined,"Scan to Pay");
  const or=document.createElement("p");or.className="khqr-or";
  or.textContent=T("pass.khqr.or",undefined,"or");
  const dl=document.createElement("button");
  dl.type="button";dl.id="khqrDownload";dl.className="khqr-download";dl.disabled=!!khqrState.downloading;
  const dlIcon=document.createElement("span");dlIcon.setAttribute("aria-hidden","true");dlIcon.innerHTML=KHQR_DOWNLOAD_SVG;
  const dlLabel=document.createElement("span");
  dlLabel.textContent=khqrState.downloading
    ?T("pass.khqr.downloading",undefined,"Preparing QR…")
    :T("pass.khqr.download",undefined,"Download QR");
  dl.append(dlIcon,dlLabel);
  dl.addEventListener("click",()=>void downloadKhqrImage());
  const helper=document.createElement("p");helper.className="khqr-helper";
  helper.textContent=T("pass.khqr.helper",undefined,"and upload to Mobile Banking app supporting KHQR");
  main.append(qrBox,scan,or,dl,helper);
  wrap.append(main);

  const status=document.createElement("div");status.className="khqr-status";
  const line=document.createElement("p");line.className="khqr-status-line";
  const spin=document.createElement("span");spin.className="khqr-spinner";spin.setAttribute("aria-hidden","true");
  const statusText=document.createElement("span");
  statusText.textContent=phase==="scanned"
    ?T("pass.khqr.scanned",undefined,"Payment detected. Confirming…")
    :T("pass.khqr.waiting",undefined,"Waiting for payment…");
  line.append(spin,statusText);
  status.append(line);
  const exp=Number(order.expiresAt);
  if(Number.isFinite(exp)&&exp>0){
    const count=document.createElement("p");count.className="khqr-countdown";
    const lbl=document.createElement("span");lbl.textContent=T("success.waiting.qrExpiresIn",undefined,"QR expires in");
    const val=document.createElement("strong");val.id="khqrCountdownValue";val.textContent=khqrFormatRemaining(exp);
    count.append(lbl,val);
    const dateStr=formatPassDate(exp);
    if(dateStr){
      const exact=document.createElement("p");exact.className="khqr-expiry";exact.id="khqrExpiryText";
      exact.textContent=T("pass.khqr.expiredAt",{date:dateStr},"Expires "+dateStr);
      status.append(count,exact);
    }else{
      status.append(count);
    }
  }
  if(khqrState.error){
    const err=document.createElement("p");err.className="khqr-error-line";err.setAttribute("role","alert");
    err.textContent=khqrState.error;
    status.append(err);
  }
  wrap.append(status);
  return wrap;
}
function renderKhqrDialog(opts={}){
  if(!khqrSheet||!khqrBody)return;
  const order=khqrState.order;
  const phase=khqrState.phase;
  if(!order&&phase!=="creating")return;
  const key=[
    phase,
    order?.id||"",
    order?.attemptNo||"",
    order?.status||"",
    order?.attemptStatus||"",
    order?.providerStatus||"",
    order?.monitoringGap?1:0,
    order?.expiresAt||0,
    order?.amountCents||0,
    order?.currency||"",
    order?.qrImage?(order.qrImage.length+":"+order.qrImage.slice(-32)):"",
    getLanguage(),
    khqrState.error,
    khqrState.downloading?1:0,
    khqrState.actionBusy?1:0
  ].join("|");
  if(!opts.force&&key===khqrState.lastRenderKey)return;
  khqrState.lastRenderKey=key;
  const active=document.activeElement;
  const activeId=!opts.moveFocus&&active&&khqrBody.contains(active)?active.id:"";
  const prevScroll=khqrBody.scrollTop;
  const phaseChanged=khqrState.renderedPhase!==phase;
  khqrState.renderedPhase=phase;
  khqrBody.replaceChildren();
  if(phase==="creating"){
    khqrBody.append(buildKhqrStateView("creating"));
  }else if(phase==="waiting"||phase==="scanned"){
    khqrBody.append(buildKhqrQrView(order,phase));
  }else{
    khqrBody.append(buildKhqrStateView(phase));
  }
  khqrBody.append(buildKhqrLegal());
  khqrBody.scrollTop=phaseChanged?0:prevScroll;
  if(opts.moveFocus){
    const target=document.getElementById("khqrTitle");
    if(target)requestAnimationFrame(()=>{if(target.isConnected)target.focus({preventScroll:true});});
  }else if(activeId){
    const next=document.getElementById(activeId);
    if(next&&khqrBody.contains(next))next.focus({preventScroll:true});
  }
}
function stopKhqrTimers(){
  clearTimeout(khqrState.pollTimer);khqrState.pollTimer=0;
  clearInterval(khqrState.tickTimer);khqrState.tickTimer=0;
}
function scheduleKhqrPoll(ms){
  clearTimeout(khqrState.pollTimer);khqrState.pollTimer=0;
  if(!khqrActive())return;
  const p=khqrState.phase;
  if(p!=="waiting"&&p!=="scanned"&&p!=="confirming"&&p!=="held"&&p!=="expired"&&p!=="failed")return;
  const delay=ms==null
    ?(p==="confirming"?4000:p==="held"?15000:(p==="expired"||p==="failed")?10000:2500)
    :ms;
  khqrState.pollTimer=setTimeout(()=>{
    if(!khqrActive())return;
    if(document.hidden){scheduleKhqrPoll(2500);return;}
    void pollKhqrOrder();
  },delay);
}
function startKhqrTimers(){
  stopKhqrTimers();
  const p=khqrState.phase;
  if(p==="waiting"||p==="scanned"){
    khqrState.tickTimer=setInterval(()=>{
      if(!khqrActive()||document.hidden)return;
      if(khqrState.phase!=="waiting"&&khqrState.phase!=="scanned")return;
      const exp=Number(khqrState.order?.expiresAt);
      if(Number.isFinite(exp)&&exp>0&&exp<=Date.now()){
        clearInterval(khqrState.tickTimer);khqrState.tickTimer=0;
        khqrState.phase="expired";
        renderKhqrDialog({force:true,moveFocus:true});
        announceKhqr(khqrTitleFor("expired"));
        scheduleKhqrPoll(10000);
        return;
      }
      paintKhqrCountdown();
    },500);
    paintKhqrCountdown();
  }
  if(p==="waiting"||p==="scanned"||p==="confirming"||p==="held"||p==="expired"||p==="failed")scheduleKhqrPoll();
}
async function pollKhqrOrder({manual=false}={}){
  const order=khqrState.order;
  if(!order||khqrState.pollBusy||!khqrActive())return;
  if(khqrState.phase==="paid"&&!manual)return;
  const orderId=order.orderId||order.id;
  if(!orderId)return;
  khqrState.pollBusy=true;
  const seq=++khqrState.pollSeq;
  clearTimeout(khqrState.pollTimer);khqrState.pollTimer=0;
  if(manual){
    khqrState.actionBusy=true;
    khqrState.error="";
    renderKhqrDialog({force:false});
  }
  const hadError=!!khqrState.error;
  try{
    const fresh=await backend.getSubscriptionOrder(orderId);
    if(seq!==khqrState.pollSeq||!khqrActive())return;
    if(khqrState.phase==="paid"&&fresh.status!=="paid")return;
    khqrState.order={...order,...fresh,id:fresh.id||orderId,orderId:fresh.orderId||orderId};
    khqrState.error="";
    const prevPhase=khqrState.phase;
    const nextPhase=khqrPhaseFor(khqrState.order);
    khqrState.phase=nextPhase;
    khqrState.actionBusy=false;
    if(fresh.subscription&&subscriptionData){
      subscriptionData={...subscriptionData,subscription:fresh.subscription};
      paintProfilePass();
      if(passSheet?.open)renderPassDialog({force:false});
    }
    if(nextPhase!==prevPhase){
      if(nextPhase==="paid"){
        renderKhqrDialog({force:true,moveFocus:true});
        announceKhqr(khqrTitleFor("paid"));
        stopKhqrTimers();
        void refreshSubscription({silent:true}).catch(()=>{});
        refreshOpenContentPassUI();
      }else{
        if(nextPhase!=="waiting"&&nextPhase!=="scanned"){clearInterval(khqrState.tickTimer);khqrState.tickTimer=0;}
        renderKhqrDialog({force:true,moveFocus:nextPhase==="paid"});
        announceKhqr(nextPhase==="scanned"
          ?T("pass.khqr.scanned",undefined,"Payment detected. Confirming…")
          :khqrTitleFor(nextPhase));
        if(nextPhase==="waiting"||nextPhase==="scanned")startKhqrTimers();
        else scheduleKhqrPoll();
      }
    }else if(nextPhase==="waiting"||nextPhase==="scanned"){
      if(manual||hadError)renderKhqrDialog({force:false});
      else paintKhqrCountdown();
      scheduleKhqrPoll();
    }else if(nextPhase==="confirming"||nextPhase==="held"||nextPhase==="expired"||nextPhase==="failed"){
      if(manual||hadError)renderKhqrDialog({force:false});
      scheduleKhqrPoll();
    }else if(nextPhase==="unavailable"){
      if(manual||hadError)renderKhqrDialog({force:false});
    }
  }catch(error){
    if(seq!==khqrState.pollSeq||!khqrActive())return;
    khqrState.actionBusy=false;
    if(error&&(error.status===401||error.status===403||error.status===404)){
      khqrState.phase="error";
      khqrState.error=(error.status===401||error.status===403)
        ?T("pass.khqr.errorSignedOut",undefined,"Your session expired. Sign in again to check this payment.")
        :T("pass.khqr.errorNotFound",undefined,"Payment details could not be found.");
      renderKhqrDialog({force:true,moveFocus:true});
      announceKhqr(khqrState.error);
      return;
    }
    khqrState.error=T("pass.khqr.connectionLost",undefined,"Connection lost. Retrying…");
    renderKhqrDialog({force:false});
    scheduleKhqrPoll(manual?2500:5000);
  }finally{
    if(seq===khqrState.pollSeq)khqrState.pollBusy=false;
  }
}
function openKhqrDialog(order,{opener,phase}={}){
  if(!khqrSheet||!khqrBody)return;
  stopKhqrTimers();
  khqrState.pollSeq++;
  khqrState.pollBusy=false;
  khqrState.actionBusy=false;
  khqrState.downloading=false;
  khqrState.error="";
  khqrState.order=order;
  khqrState.phase=phase||khqrPhaseFor(order);
  khqrState.lastRenderKey="";
  khqrState.renderedPhase="";
  if(khqrLive)khqrLive.textContent="";
  openSheet(khqrSheet,opener||document.activeElement);
  renderKhqrDialog({force:true,moveFocus:true});
  announceKhqr(khqrTitleFor(khqrState.phase));
  startKhqrTimers();
}
function closeKhqrDialog({paid=false}={}){
  if(!khqrSheet?.open)return;
  stopKhqrTimers();
  khqrState.pollSeq++;
  khqrState.pollBusy=false;
  if(paid)khqrSheet.__opener=null;
  animateClose(khqrSheet);
  if(paid&&passSheet?.open)animateClose(passSheet);
}
async function regenerateKhqr(){
  if(!backend.user||khqrState.actionBusy||!khqrActive()||passState.checkoutLock)return;
  passState.checkoutLock=true;
  khqrState.actionBusy=true;
  khqrState.error="";
  clearTimeout(khqrState.pollTimer);khqrState.pollTimer=0;
  renderKhqrDialog({force:true});
  try{
    let turnstileToken="";
    if(turnstileProtectedCheckout()){
      turnstileToken=await prepareTurnstileWidget("checkout",{wait:true});
      if(!turnstileToken){
        const detail=turnstileMissingDetail("checkout");
        khqrState.actionBusy=false;
        passState.resetTurnstile=true;
        passState.error=T(detail.key,undefined,detail.fallback);
        closeKhqrDialog();
        return;
      }
    }
    let res;
    try{
      res=await backend.createSubscriptionOrder(turnstileToken?{turnstileToken}:{});
    }catch(error){
      if(turnstileProtectedCheckout())resetTurnstileWidget("checkout");
      throw error;
    }
    if(turnstileProtectedCheckout())resetTurnstileWidget("checkout");
    const orderId=res.orderId||res.id;
    if(!orderId)throw new Error(T("pass.orderNotCreated",undefined,"Checkout order was not created."));
    const next={...res,id:res.id||orderId,orderId};
    if(!res.qrImage&&res.checkoutUrl){
      khqrState.actionBusy=false;
      try{window.open(res.checkoutUrl,"_blank","noopener");}catch{}
      location.assign("/payment/success?order="+encodeURIComponent(orderId));
      return;
    }
    khqrState.order=next;
    khqrState.phase=khqrPhaseFor(next);
    khqrState.actionBusy=false;
    khqrState.lastRenderKey="";
    renderKhqrDialog({force:true,moveFocus:true});
    announceKhqr(khqrTitleFor(khqrState.phase));
    startKhqrTimers();
    void refreshSubscription({silent:true}).catch(()=>{});
  }catch(error){
    khqrState.actionBusy=false;
    if(error&&error.status===409){
      khqrState.phase="confirming";
      khqrState.error=error.message||T("pass.khqr.errorRetry",undefined,"Couldn't refresh status. Try again.");
      renderKhqrDialog({force:true});
      announceKhqr(khqrTitleFor("confirming"));
      scheduleKhqrPoll(4000);
    }else{
      khqrState.error=passCheckoutErrorText(error);
      renderKhqrDialog({force:true});
    }
  }finally{
    passState.checkoutLock=false;
  }
}
function loadKhqrImage(src){
  return new Promise((resolve,reject)=>{
    const img=new Image();
    img.onload=()=>resolve(img);
    img.onerror=()=>reject(new Error("QR image could not be loaded"));
    img.src=src;
  });
}
async function buildKhqrPngBlob(src){
  const img=await loadKhqrImage(src);
  const size=1024;
  const canvas=document.createElement("canvas");
  canvas.width=size;canvas.height=size;
  const ctx=canvas.getContext("2d");
  if(!ctx)throw new Error("Canvas unavailable");
  ctx.fillStyle="#FFFFFF";
  ctx.fillRect(0,0,size,size);
  ctx.imageSmoothingEnabled=false;
  ctx.drawImage(img,0,0,size,size);
  const cx=size/2,cy=size/2;
  const outerR=size*0.12,innerR=outerR*0.63;
  ctx.fillStyle="#FFFFFF";
  ctx.beginPath();ctx.arc(cx,cy,outerR,0,Math.PI*2);ctx.fill();
  ctx.fillStyle="#E21A1A";
  ctx.beginPath();ctx.arc(cx,cy,innerR,0,Math.PI*2);ctx.fill();
  const svgSize=innerR*2*0.93; // rosette SVG is 93% of the red inner disc
  const unit=svgSize/40;
  const half=10.5*unit;
  const roundRect=(x,y,w,h,r)=>{
    ctx.beginPath();
    ctx.moveTo(x+r,y);
    ctx.arcTo(x+w,y,x+w,y+h,r);
    ctx.arcTo(x+w,y+h,x,y+h,r);
    ctx.arcTo(x,y+h,x,y,r);
    ctx.arcTo(x,y,x+w,y,r);
    ctx.closePath();
  };
  ctx.save();
  ctx.strokeStyle="#FFFFFF";
  ctx.lineWidth=2.4*unit;
  ctx.lineJoin="round";
  for(const angle of [0,Math.PI/4]){
    ctx.save();ctx.translate(cx,cy);ctx.rotate(angle);
    roundRect(-half,-half,half*2,half*2,3*unit);ctx.stroke();
    ctx.restore();
  }
  const innerHalf=5*unit;
  roundRect(cx-innerHalf,cy-innerHalf,innerHalf*2,innerHalf*2,2.2*unit);ctx.stroke();
  ctx.restore();
  return await new Promise((resolve,reject)=>{
    try{
      canvas.toBlob(blob=>blob?resolve(blob):reject(new Error("PNG encoding failed")),"image/png");
    }catch(err){reject(err);}
  });
}
async function downloadKhqrImage(){
  const order=khqrState.order;
  const src=order?.qrImage;
  if(!src||khqrState.downloading)return;
  khqrState.downloading=true;
  renderKhqrDialog({force:false});
  const stem="sdabnovel-khqr-"+String(order.orderId||order.id||"pass").slice(0,8);
  try{
    const blob=await buildKhqrPngBlob(src);
    const url=URL.createObjectURL(blob);
    const a=document.createElement("a");
    a.href=url;a.download=stem+".png";
    document.body.appendChild(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),4000);
  }catch{
    try{
      const a=document.createElement("a");
      a.href=src;a.download=stem+".gif";
      document.body.appendChild(a);a.click();a.remove();
    }catch{}
  }finally{
    khqrState.downloading=false;
    if(khqrActive())renderKhqrDialog({force:false});
  }
}
function resumePendingCheckout(order,opener){
  if(!order)return;
  if(order.qrImage||order.legacy)openKhqrDialog(order,{opener});
  else void startPassCheckout({opener});
}

function openPassDialog({opener}={}){
  if(!passState.checkoutLock){
    passState.orderBusy=false;
    passState.verifyBusy=false;
    passState.resetTurnstile=true;
  }
  passState.error="";
  passState.lastRenderKey="";
  passState.openSections={terms:false,refund:false};
  if(passBody)passBody.scrollTop=0;
  openSheet(passSheet,opener||document.activeElement);
  renderPassDialog({force:true,moveFocus:true});
  void refreshSubscription({silent:true}).catch(()=>{});
}

function closePassDialog(){
  animateClose(passSheet);
}

profilePassBtn?.addEventListener("click",()=>openPassDialog({opener:profilePassBtn}));
profilePassRetry?.addEventListener("click",()=>{
  if(subscriptionFlight)return;
  profilePassError=null;
  paintProfilePass();
  void refreshSubscription({silent:true}).catch(()=>{});
});
passClose?.addEventListener("click",closePassDialog);
passSheet?.addEventListener("cancel",e=>{e.preventDefault();closePassDialog();});
passSheet?.addEventListener("click",e=>{if(e.target===passSheet)closePassDialog();});
passSheet?.addEventListener("close",()=>{passState.lastRenderKey="";});
passSheet?.addEventListener("keydown",e=>{
  if(e.key!=="Tab")return;
  const focusables=[...passSheet.querySelectorAll('button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')].filter(el=>el.offsetParent!==null&&!el.closest("[hidden]")&&!el.closest("[inert]"));
  if(!focusables.length)return;
  const first=focusables[0],last=focusables[focusables.length-1];
  if(e.shiftKey&&(document.activeElement===first||!passSheet.contains(document.activeElement))){
    e.preventDefault();last.focus();
  }else if(!e.shiftKey&&document.activeElement===last){
    e.preventDefault();first.focus();
  }
});

khqrClose?.addEventListener("click",()=>closeKhqrDialog());
khqrSheet?.addEventListener("cancel",e=>{e.preventDefault();closeKhqrDialog();});
khqrSheet?.addEventListener("click",e=>{if(e.target===khqrSheet)closeKhqrDialog();});
khqrSheet?.addEventListener("close",()=>{
  stopKhqrTimers();
  khqrState.pollSeq++;
  khqrState.pollBusy=false;
  khqrState.actionBusy=false;
  khqrState.downloading=false;
  khqrState.order=null;
  khqrState.lastRenderKey="";
  khqrState.renderedPhase="";
  khqrState.error="";
  if(passSheet?.open&&!passSheet.classList.contains("is-closing")){
    renderPassDialog({force:true});
    requestAnimationFrame(()=>{
      if(passSheet?.open&&!passSheet.classList.contains("is-closing")&&!passSheet.contains(document.activeElement)){
        const cta=passSheet.querySelector(".pass-cta:not(:disabled)")||passSheet.querySelector(".pass-close")||document.getElementById("passDialogTitle");
        try{cta?.focus({preventScroll:true});}catch{}
      }
    });
  }
  if(backend.user)void refreshSubscription({silent:true}).then(()=>{
    if(khqrState.order)return;
    if(passSheet?.open&&!passSheet.classList.contains("is-closing")&&!passSheet.contains(document.activeElement)){
      const cta=passSheet.querySelector(".pass-cta:not(:disabled)")||passSheet.querySelector(".pass-close")||document.getElementById("passDialogTitle");
      try{cta?.focus({preventScroll:true});}catch{}
    }
  }).catch(()=>{});
});
khqrSheet?.addEventListener("keydown",e=>{
  if(e.key!=="Tab")return;
  const focusables=[...khqrSheet.querySelectorAll('button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')].filter(el=>el.offsetParent!==null&&!el.closest("[hidden]")&&!el.closest("[inert]"));
  if(!focusables.length)return;
  const first=focusables[0],last=focusables[focusables.length-1];
  if(e.shiftKey&&(document.activeElement===first||!khqrSheet.contains(document.activeElement))){
    e.preventDefault();last.focus();
  }else if(!e.shiftKey&&document.activeElement===last){
    e.preventDefault();first.focus();
  }
});
window.addEventListener("focus",()=>{
  if(khqrActive()&&khqrState.phase!=="paid"&&khqrState.phase!=="error"&&khqrState.phase!=="unavailable"&&khqrState.phase!=="creating")void pollKhqrOrder();
});
document.addEventListener("visibilitychange",()=>{
  if(!khqrSheet?.open)return;
  if(document.hidden){clearTimeout(khqrState.pollTimer);khqrState.pollTimer=0;return;}
  if(!khqrActive())return;
  if(khqrState.phase==="paid"||khqrState.phase==="error"||khqrState.phase==="unavailable"||khqrState.phase==="creating")return;
  void pollKhqrOrder();
});

void refreshSubscription({silent:true}).catch(()=>{});

/* ---------- live language switching ----------
   Re-render every dynamic surface in place without reloading, without moving
   the current view or scroll position, without closing open dialogs, and
   without touching native audio playback (no pause/seek/play calls here). */
function applyLanguageChange(){
  if(!booted)return;
  langQuiet=true;
  try{
    metaCache.clear();
    libUserLast="";
    passState.lastRenderKey="";
    listBuiltFor="";
    gridSig="";
    moreSig="";
    if(barTitle)barTitle.textContent=viewTitle(currentView);
    if(ptrLabel){
      if(ptrEl&&ptrEl.classList.contains("is-refreshing"))ptrLabel.textContent=T("home.refreshing",undefined,"Refreshing");
      else if(ptrEl&&ptrEl.classList.contains("is-armed"))ptrLabel.textContent=T("home.releaseToRefresh",undefined,"Release to refresh");
      else ptrLabel.textContent=T("home.pullToRefresh",undefined,"Pull to refresh");
    }
    if (backend.catalogAvailable || homeFallbackRendered) renderHomeSurface();
    cancelClearConfirm();
    if(genresSheet&&genresSheet.open)paintGenresList();
    paintLibSeg();
    paintLibUser();
    if(currentView==="library")renderLibrary();
    if(currentView==="community")void renderCommunity();
    if(editProfile&&editProfile.open&&epDraft){buildEpCoverGrid();paintEpDraft();}
    if(top4Sheet&&top4Sheet.open&&top4Slot>=0){
      const keepTop=top4PickGrid?top4PickGrid.scrollTop:0;
      openTop4Picker(top4Slot);
      if(top4PickGrid)top4PickGrid.scrollTop=keepTop;
    }
    if(searchOverlay&&searchOverlay.open)renderSearch();
    if(collectionSheet&&collectionSheet.open&&openCollectionId){
      const c=COLLECTIONS.find(x=>x.id===openCollectionId);
      if(c)paintCollection(c);
    }
    if(ctxMenu&&ctxMenu.open&&ctxSlug&&bySlug[ctxSlug])openCtx(ctxSlug);
    if(drawer&&drawer.open&&drawer.dataset.slug&&bySlug[drawer.dataset.slug])renderSheet(bySlug[drawer.dataset.slug]);
    if(shortsBuilt)refreshShortsLanguage();
    if(reader&&reader.open)refreshReaderLanguage();
    if(player){
      paintPlayer();
      renderBookmarks();
      if(toc&&toc.open){
        if(tocPickerSlug&&bySlug[tocPickerSlug]){
          const b=bySlug[tocPickerSlug],meta=metaFor(b.slug),title=bookTitle(b);
          tocMeta.textContent=TN("player.tocMeta",meta.chapters.length,{title},`${title}, {count} chapter`,`${title}, {count} chapters`);
          buildTocRows(b.slug,true);
        }else{
          listBuiltFor="";
          paintPlayer();
          paintTocAccess(player.slug);
        }
      }
    }else if(toc&&toc.open&&tocPickerSlug&&bySlug[tocPickerSlug]){
      const b=bySlug[tocPickerSlug],meta=metaFor(b.slug),title=bookTitle(b);
      tocMeta.textContent=TN("player.tocMeta",meta.chapters.length,{title},`${title}, {count} chapter`,`${title}, {count} chapters`);
      buildTocRows(b.slug,true);
    }
    updateHomeRecovery();
    paintProfileGate();
    paintProfilePass();
    if(passSheet&&passSheet.open)renderPassDialog({force:true});
    if(khqrSheet&&khqrSheet.open)renderKhqrDialog({force:true});
    paintAuthNotes();
    if(lastToast&&toastEl&&toastEl.classList.contains("show"))toastEl.textContent=T(lastToast.key,lastToast.params,lastToast.fallback);
  }finally{
    langQuiet=false;
  }
  requestAnimationFrame(()=>{
    syncSegThumb(themeSeg);
    syncSegThumb(document.getElementById("langSeg"));
    syncThumb();
    syncDockThumb(false);
  });
}
onLanguageChange(()=>applyLanguageChange());

/* ---------- progressive boot and client-state sync ---------- */
function captureDeepBook(){
  if (deepBookOpened) return;
  const slug = new URLSearchParams(location.search).get("book");
  if (slug) pendingDeepBook = slug;
}
function openDeepBookIfReady(){
  if (!pendingDeepBook) return;
  const slug = pendingDeepBook;
  if (!bySlug[slug]){
    if (backend.catalogAvailable) pendingDeepBook = null;
    return;
  }
  pendingDeepBook = null;
  if (deepBookOpened) return;
  deepBookOpened = true;
  try {
    const u = new URL(location.href);
    u.searchParams.delete("book");
    history.replaceState(history.state, "", u.pathname + (u.search ? u.search : "") + u.hash);
  } catch {}
  openDrawer(bySlug[slug]);
}
function renderHomeSurface(){
  buildGenreTabs();
  renderTrend();
  renderGrid();
  buildShelves();
  buildDiscovery();
  buildFeatured();
  renderHomeRows();
}
function updateHomeRecovery(){
  if (!homeRecovery) return;
  const failed = !backend.catalogAvailable && (backend.catalogState === "error" || backend.catalogState === "offline");
  if (!failed){ homeRecovery.hidden = true; return; }
  if (!homeFallbackRendered){
    homeFallbackRendered = true;
    renderHomeSurface();
  }
  const offline = backend.catalogState === "offline" || backend.catalogError?.status === 0 || (typeof navigator !== "undefined" && navigator.onLine === false);
  homeRecovery.hidden = false;
  if (homeRecoveryText) homeRecoveryText.textContent = offline
    ? T("errors.connectionUnavailable", undefined, "Connection unavailable.")
    : T("errors.unableLoadBooks", undefined, "Unable to load books.");
  if (homeRecoveryRetry){
    homeRecoveryRetry.textContent = T("errors.retry", undefined, "Retry");
    homeRecoveryRetry.disabled = homeRetryBusy;
  }
}
if (homeRecoveryRetry){
  homeRecoveryRetry.addEventListener("click", async () => {
    if (homeRetryBusy) return;
    homeRetryBusy = true;
    updateHomeRecovery();
    try { await backend.loadCatalog({ force: true }); } catch {}
    homeRetryBusy = false;
    updateHomeRecovery();
    syncClientState("catalog-retry");
  });
}
function applyCatalog(){
  homeFallbackRendered = false;
  mergeCatalogIntoBooks(backend.books);
  metaCache.clear();
  gridSig = "";
  moreSig = "";
  libSig = "";
  libSigTab = "";
  libUserLast = "";
  listBuiltFor = "";
  refreshSavedFromStorage();
  renderHomeSurface();
  renderCommunityTrends();
  updateShortSlugs(true);
  paintSaved();
  paintLibUser();
  paintTop4();
  paintAuthNotes();
  if (currentView === "library") renderLibrary();
  if (currentView === "community") void renderCommunity();
  if (searchOverlay && searchOverlay.open) renderSearch();
  if (collectionSheet && collectionSheet.open && openCollectionId){
    const c = COLLECTIONS.find(x => x.id === openCollectionId);
    if (c) paintCollection(c);
  }
  if (drawer && drawer.open && drawer.dataset.slug && bySlug[drawer.dataset.slug]){
    renderSheet(bySlug[drawer.dataset.slug]);
  }
  if (reader && reader.open){
    if (readerAwaitingCatalog){ readerAwaitingCatalog = false; renderReader(); }
    else refreshReaderLanguage();
  }
  rehydratePlayerFromStorage();
  if (player) paintPlayer();
  paintProfileGate();
  paintProfilePass();
}
function sessionStateKey(){
  if (backend.sessionResolved){
    if (backend.user){
      const u = backend.user;
      return "user:" + String(u.id ?? u.email ?? "user");
    }
    return "guest";
  }
  return (backend.sessionState === "error" || backend.sessionState === "offline") ? "error" : "loading";
}
function syncDrawerUserState(){
  if (!(drawer && drawer.open && drawer.dataset.slug)) return;
  const seal = inner.querySelector("#drawerSave");
  if (seal) paintSeal(seal, savedSlugs.has(drawer.dataset.slug));
}
function rerenderDynamicSurfaces(prevKey = ""){
  gridSig = "";
  moreSig = "";
  libSig = "";
  libSigTab = "";
  libUserLast = "";
  listBuiltFor = "";
  if (currentView === "library") renderLibrary();
  if (currentView === "community") void renderCommunity();
  if (searchOverlay && searchOverlay.open) renderSearch();
  if (collectionSheet && collectionSheet.open && openCollectionId){
    const c = COLLECTIONS.find(x => x.id === openCollectionId);
    if (c) paintCollection(c);
  }
  if (drawer && drawer.open && drawer.dataset.slug && bySlug[drawer.dataset.slug]){
    if (prevKey === "" || prevKey === "loading") syncDrawerUserState();
    else renderSheet(bySlug[drawer.dataset.slug]);
  }
  if (reader && reader.open && readerPassageState !== "loading") refreshReaderLanguage();
  if (player) paintPlayer();
  if (shortsBuilt) refreshShortsLanguage();
  if (passSheet && passSheet.open) renderPassDialog({ force: true });
}
function syncClientState(source = "event"){
  const catVer = backend.catalogDataVersion ?? backend.catalogVersion;
  if (backend.catalogAvailable && catalogAppliedVersion !== catVer){
    catalogAppliedVersion = catVer;
    applyCatalog();
  }
  updateHomeRecovery();
  const key = sessionStateKey();
  if (key !== sessionAppliedKey){
    const prevKey = sessionAppliedKey;
    sessionAppliedKey = key;
    showAuthError(signinError, null);
    gridSig = "";
    moreSig = "";
    libSig = "";
    libSigTab = "";
    libUserLast = "";
    listBuiltFor = "";
    if (key === "loading" || key === "error"){
      if (currentView === "library") renderLibrary();
    } else if (key.startsWith("user:")){
      syncAccountLanguageOnSession();
      refreshSavedFromStorage();
      paintTop4();
      rehydratePlayerFromStorage();
      rerenderDynamicSurfaces(prevKey);
    } else {
      accountLangSyncedFor = null;
      refreshSavedFromStorage();
      paintTop4();
      rehydratePlayerFromStorage();
      rerenderDynamicSurfaces(prevKey);
    }
  }
  paintProfileGate();
  if (turnstileActive()){
    if (authSheet && authSheet.open) void prepareTurnstileWidget("authSheet");
    if (signupSheet && signupSheet.open) void prepareTurnstileWidget("signup");
  }
  paintLibUser();
  paintProfilePass();
  paintAuthNotes();
  consumePendingAuthReturn();
  resumePendingPlay();
  openDeepBookIfReady();
}

/* ---------- boot ---------- */
pendingAuthReturn = readAuthReturn();
captureDeepBook();
if (backend.sessionResolved) syncAccountLanguageOnSession();
refreshSavedFromStorage();
updateShortSlugs(false);
watchImages();
if (backend.catalogAvailable) renderHomeSurface();
restorePlayer();
const bootView = new URLSearchParams(location.search).get("view");
setView(VIEW_TITLES.hasOwnProperty(bootView) ? bootView : "home");
booted = true;
syncViewUrl(currentView, true);
window.addEventListener("sdab-client-state", event => syncClientState(event?.detail?.source || "event"));
syncClientState("boot");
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
    void startPlaybackWhenReady("lantern-at-dawn", 1, true, true, () => {
      setTimeout(() => { try { openNp(); } catch (e) {} }, 250);
    });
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
