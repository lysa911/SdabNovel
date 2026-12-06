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
trending.forEach((slug, i) => {
  const b = bySlug[slug];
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
  trendRail.appendChild(card);
});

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
  el.innerHTML = `
    <span class="narrator-avatar" style="background:${n.c}">${n.name[0]}</span>
    <span><strong>${n.name}</strong><small>${n.role}</small></span>`;
  narr.appendChild(el);
});

/* ---------- drawer ---------- */
const drawer = document.getElementById("drawer");
const scrim = document.getElementById("drawerScrim");
const inner = document.getElementById("drawerInner");

function openDrawer(b){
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
      <button class="round-btn" data-open-book="${b.slug}" aria-label="Save">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4h12v17l-6-4-6 4V4Z"/></svg>
      </button>
    </div>
    <div class="drawer-sec">
      <h4>Chapters · newest first</h4>
      <div class="chapter-list">
        ${chapters.map((c, i) => `
          <button class="chapter ${i === 13 ? "is-now" : ""}">
            <span class="chapter-no">${14 - i > 0 ? 14 - i : 1}</span>
            <span class="chapter-name">${c}</span>
            <span class="chapter-dur">${(18 + (i % 5) * 3)}m</span>
          </button>`).join("")}
      </div>
    </div>`;

  inner.querySelector("#drawerClose").addEventListener("click", closeDrawer);
  inner.querySelectorAll("[data-play-book]").forEach(btn => {
    btn.addEventListener("click", () => { loadBook(bySlug[btn.dataset.playBook]); closeDrawer(); });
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
document.addEventListener("keydown", e => { if (e.key === "Escape") closeDrawer(); });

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
// dark-first, like Spotify; only an explicit light choice stays light
const startDark = paramTheme === "dark" || paramTheme === "light" ? paramTheme === "dark" : stored !== "light";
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
const TOTAL_SEC = 34 * 3600 + 12 * 60;
const toggle = document.getElementById("playerToggle");
const fill = document.getElementById("playerSliderFill");
const knob = document.getElementById("playerSliderKnob");
const slider = document.getElementById("playerSlider");
const elapsed = document.getElementById("playerElapsed");
const heroBar = document.getElementById("heroBarFill");
const heroPct = document.getElementById("heroPct");
const heroPlay = document.getElementById("heroPlay");
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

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
  elapsed.textContent = fmt(TOTAL_SEC * p / 100);
  if (heroBar) heroBar.style.width = p + "%";
  if (heroPct) heroPct.textContent = `${Math.round(p)}% complete`;
}

let timer = null;
function setPlaying(on){
  playing = on;
  toggle.classList.toggle("is-playing", on);
  toggle.setAttribute("aria-label", on ? "Pause" : "Play");
  clearInterval(timer);
  if (on) timer = setInterval(() => {
    pct += 0.02;
    if (pct >= 100){ pct = 100; setPlaying(false); }
    paint();
  }, 200);
}
toggle.addEventListener("click", () => setPlaying(!playing));
heroPlay.addEventListener("click", () => setPlaying(!playing));

slider.addEventListener("click", e => {
  const r = slider.getBoundingClientRect();
  pct = Math.min(100, Math.max(0, ((e.clientX - r.left) / r.width) * 100));
  paint();
});
slider.addEventListener("keydown", e => {
  if (e.key === "ArrowRight"){ pct = Math.min(100, pct + 2); paint(); }
  if (e.key === "ArrowLeft"){ pct = Math.max(0, pct - 2); paint(); }
});
document.getElementById("playerFwd").addEventListener("click", () => { pct = Math.min(100, pct + 0.5); paint(); });
document.getElementById("playerBack").addEventListener("click", () => { pct = Math.max(0, pct - 0.5); paint(); });

function loadBook(b){
  document.getElementById("playerTitle").textContent = b.t;
  document.getElementById("playerAuthor").textContent = `${b.a} · ${b.n}`;
  const pc = document.getElementById("playerCover");
  pc.innerHTML = `<img src="${C}${b.slug}.webp" alt="" />`;
  pc.classList.remove("swap");
  void pc.offsetWidth;
  pc.classList.add("swap");
  setPlaying(true);
}
document.getElementById("playerCover").innerHTML = `<img src="${C}renegade-immortal.webp" alt="" />`;
paint();

/* ---------- rail scroll + keyboard ---------- */
document.querySelectorAll("[data-rail]").forEach(btn => {
  btn.addEventListener("click", () => {
    const rail = document.getElementById(btn.dataset.rail);
    rail.scrollBy({ left: (+btn.dataset.dir) * rail.clientWidth * 0.8, behavior: "smooth" });
  });
});
document.addEventListener("keydown", e => {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k"){
    e.preventDefault();
    document.getElementById("searchInput").focus();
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

/* like button */
const likeBtn = document.getElementById("playerLike");
if (likeBtn){
  likeBtn.addEventListener("click", () => {
    const on = likeBtn.getAttribute("aria-pressed") !== "true";
    likeBtn.setAttribute("aria-pressed", on);
    likeBtn.classList.toggle("is-liked", on);
  });
}
/* volume (visual only) */
const volWrap = document.querySelector(".player-vol");
const volFill = document.getElementById("volFill");
if (volWrap && volFill){
  volWrap.style.cursor = "pointer";
  volWrap.addEventListener("click", e => {
    const r = volWrap.querySelector(".vol-track").getBoundingClientRect();
    const v = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
    volFill.style.width = (v * 100) + "%";
  });
}

/* ---------- views: home ⇄ shorts ---------- */
const views = document.querySelectorAll(".view");
const viewBtns = document.querySelectorAll("[data-view-btn]");

function setView(name){
  views.forEach(v => v.classList.toggle("is-active", v.dataset.view === name));
  viewBtns.forEach(b => b.classList.toggle("is-active", b.dataset.viewBtn === name));
  document.querySelector(".view-shorts")?.classList.toggle("is-active", name === "shorts");
  document.querySelectorAll(".nav-link").forEach(l => {
    l.classList.toggle("is-active", l.dataset.viewBtn === name);
  });
  document.body.classList.toggle("shorts-open", name === "shorts");
  if (name === "shorts") activateCurrentShort();
  moveDockPill();
}
viewBtns.forEach(b => b.addEventListener("click", () => setView(b.dataset.viewBtn)));

/* dock sliding pill */
const dockPill = document.getElementById("dockPill");
function moveDockPill(){
  const item = document.querySelector(".dock-item.is-active");
  if (!dockPill || !item) return;
  dockPill.style.width = item.offsetWidth + "px";
  dockPill.style.transform = `translateX(${item.offsetLeft}px)`;
}
window.addEventListener("resize", moveDockPill);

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
      <button class="short-act" data-act="like" aria-label="Like" aria-pressed="false">
        <span class="short-act-ic"><svg viewBox="0 0 24 24"><path d="M12 20.3 4.9 13.2a4.6 4.6 0 0 1 0-6.5 4.6 4.6 0 0 1 6.5 0l.6.6.6-.6a4.6 4.6 0 0 1 6.5 0 4.6 4.6 0 0 1 0 6.5L12 20.3Z"/></svg></span>
        Like
      </button>
      <button class="short-act" data-act="bookmark" aria-label="Save">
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

  el.querySelector('[data-act="like"]').addEventListener("click", e => {
    const btn = e.currentTarget;
    const on = btn.getAttribute("aria-pressed") !== "true";
    btn.setAttribute("aria-pressed", on);
    btn.classList.toggle("is-liked", on);
  });
  el.querySelector('[data-act="bookmark"]').addEventListener("click", e => {
    e.currentTarget.classList.toggle("is-liked");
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
  setTimeout(activateCurrentShort, 60);

  document.getElementById("shortsShuffle")?.addEventListener("click", () => {
    const order = [...shortsFeed.querySelectorAll(".short")];
    order.sort(() => Math.random() - 0.5).forEach(s => shortsFeed.appendChild(s));
    shortsFeed.scrollTo({ top: 0 });
    currentShort = null;
    activateCurrentShort();
  });
}

/* mobile search shortcut: the field is hidden on small screens, so reveal it first */
function focusSearch(){
  setView("home");
  const wrap = document.querySelector(".nav-search");
  const input = document.getElementById("searchInput");
  if (!wrap || !input) return;
  wrap.classList.add("is-expanded");
  input.focus();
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
