// js/home.js
// The home page: a small booking demo, and motion. Without this script the page is still complete.

/* ---------- 1. The booking demo (nothing is sent to the server) ---------- */
const slotButtons = document.querySelectorAll("#demo-slots button");

function pickSlot(picked) {
  for (const button of slotButtons) {
    if (!button.disabled) {
      button.setAttribute("aria-pressed", button === picked);
    }
  }
  document.getElementById("demo-time").textContent = picked.textContent;
  document.getElementById("demo-result").hidden = true; // a new choice needs a new ticket
}

for (const button of slotButtons) {
  button.onclick = function () {
    pickSlot(button);
  };
}

document.getElementById("demo-send").onclick = function () {
  document.getElementById("demo-result").hidden = false;
};

/* ---------- 2. Motion ---------- */

const EASE = "cubic-bezier(0.2, 0.7, 0.2, 1)"; // the same curve as --ease in style.css
const factsList = document.querySelector(".facts");
let factsRun = 0; // goes up at each replay, so an older count stops

// Counts to the number already written in the HTML (from data-from, or from 0).
function countUp(element) {
  const end = Number(element.dataset.count);
  const from = Number(element.dataset.from || 0);
  const duration = 1400; // milliseconds
  const run = factsRun;
  let start = null;

  function step(time) {
    if (run !== factsRun) {
      return; // a newer replay has started
    }
    if (start === null) {
      start = time;
    }
    const progress = Math.min((time - start) / duration, 1);
    element.textContent = Math.round(from + (end - from) * progress);
    if (progress < 1) {
      requestAnimationFrame(step); // draw the next number on the next frame
    }
  }
  requestAnimationFrame(step);
}

// "What you get": the bars fill again and the numbers count again.
function playFacts() {
  factsRun++;
  factsList.classList.add("waiting"); // the bars jump back to the start...
  factsList.getBoundingClientRect(); // (makes the browser apply that now)
  factsList.classList.remove("waiting"); // ...and fill again, one by one
  factsList.querySelectorAll("[data-count]").forEach(countUp);
}

// The big word in the headline. Each one must fit in "Never miss a ... again".
const WORDS = ["service call", "plumbing job", "heating call", "weekend call", "late-night call"];
let wordNow = 0;

function nextWord() {
  const word = document.getElementById("hero-word");
  wordNow = (wordNow + 1) % WORDS.length; // after the last word, back to the first
  const leaving = word.animate(
    { opacity: [1, 0], transform: ["none", "translateY(-30%)"] },
    { duration: 200, easing: EASE }
  );
  leaving.onfinish = function () {
    word.textContent = WORDS[wordNow];
    word.animate({ opacity: [0, 1], transform: ["translateY(40%)", "none"] }, { duration: 500, easing: EASE });
  };
}

// The dashboard drawing: the first request moves to its next status, and the totals follow.
const HERO_STATUSES = ["New", "Contacted", "Scheduled", "Completed"];
const OTHER_REQUESTS = [0, 1, 1, 1]; // the 3 requests that do not move, per status
let statusNow = 0;

function nextStatus() {
  const tag = document.getElementById("hero-tag");
  const totals = document.querySelectorAll("#hero-tiles b");
  statusNow = (statusNow + 1) % HERO_STATUSES.length;
  tag.textContent = HERO_STATUSES[statusNow];
  tag.className = "tag tag-" + HERO_STATUSES[statusNow].toLowerCase();
  tag.animate({ transform: ["scale(1.2)", "none"] }, { duration: 500, easing: EASE });
  totals.forEach(function (total, i) {
    total.textContent = OTHER_REQUESTS[i] + (i === statusNow ? 1 : 0);
  });
}

// The trade icons grow for a moment, one after the other.
const tradeIcons = document.querySelectorAll(".trade-strip .icon");
let iconNow = -1;

function nextIcon() {
  iconNow = (iconNow + 1) % tradeIcons.length;
  tradeIcons[iconNow].animate({ transform: ["none", "scale(1.35)", "none"] }, { duration: 800, easing: "ease-in-out" });
}

// "How it works": a ring goes from step to step.
const steps = document.querySelectorAll(".timeline li");
let stepNow = -1;

function nextStep() {
  stepNow = (stepNow + 1) % steps.length;
  steps.forEach(function (step, i) {
    step.classList.toggle("current", i === stepNow);
  });
}

// Every animation that repeats: what to watch, what to play, how often (milliseconds).
const loops = [
  { area: document.querySelector(".hero h1"), play: nextWord, every: 3000 },
  { area: document.querySelector(".hero-art"), play: nextStatus, every: 3000 },
  { area: document.querySelector(".trade-strip"), play: nextIcon, every: 1200 },
  { area: factsList, play: playFacts, every: 3000, playAtOnce: true },
  { area: document.querySelector(".timeline"), play: nextStep, every: 1500 },
];
let loopsPaused = false;

// A loop runs only while its area is on screen and nothing is paused.
function updateLoop(loop) {
  clearInterval(loop.timer);
  if (loop.onScreen && !loopsPaused) {
    if (loop.playAtOnce) {
      loop.play();
    }
    loop.timer = setInterval(loop.play, loop.every);
  }
}

// Motion that never stops needs a way to pause it. Every pause button stops all the loops.
// Made here and not in the HTML: without motion there is no button.
function addPauseButton(after) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "button-link loop-pause";
  button.textContent = "Pause animations";
  button.onclick = function () {
    loopsPaused = !loopsPaused;
    for (const other of document.querySelectorAll(".loop-pause")) {
      other.textContent = loopsPaused ? "Play animations" : "Pause animations";
    }
    loops.forEach(updateLoop);
  };
  after.after(button);
}

function startLoops() {
  addPauseButton(document.getElementById("hero-trusted"));
  addPauseButton(factsList);

  for (const loop of loops) {
    new IntersectionObserver(function (entries) {
      loop.onScreen = entries[entries.length - 1].isIntersecting;
      updateLoop(loop);
    }, { threshold: 0.2 }).observe(loop.area);
  }
}

// Writes the text again, one letter at a time.
function typeText(element) {
  const text = element.textContent;
  let length = 0;
  element.textContent = "";
  const timer = setInterval(function () {
    length++;
    element.textContent = text.slice(0, length);
    if (length === text.length) {
      clearInterval(timer);
    }
  }, 45);
}

// Tells the CSS the element's place among its neighbours (0, 1, 2...).
function setPlace(element) {
  element.style.setProperty("--i", [...element.parentElement.children].indexOf(element));
}

// Starts everything inside a part of the page that just came into view.
function show(part) {
  part.classList.add("shown");
  part.querySelectorAll("[data-type]").forEach(typeText);
}

function startMotion() {
  const parts = document.querySelectorAll(
    ".section-title, .trade-strip li, .feature > *, .facts li, .timeline li, .trade-cards > *"
  );

  // Runs once per part, the first time a fifth of it is on screen.
  const observer = new IntersectionObserver(function (entries) {
    for (const entry of entries) {
      if (entry.isIntersecting) {
        observer.unobserve(entry.target);
        show(entry.target);
      }
    }
  }, { threshold: 0.2 });

  for (const part of parts) {
    setPlace(part);
    part.classList.add("reveal"); // added here, not in the HTML: without JS nothing is hidden
    observer.observe(part);
  }

  for (const line of document.querySelectorAll(".feature .mock-row, .mock-error, .mock-mail")) {
    setPlace(line);
    line.classList.add("pop");
  }

  // The bars of one meter all light up within the same time, 4 bars or 24.
  for (const meter of document.querySelectorAll(".meter")) {
    [...meter.children].forEach(function (bar, i) {
      bar.style.transitionDelay = 300 + (i * 1100) / meter.children.length + "ms";
    });
  }
}

// People who asked for less motion get the finished page: nothing moves.
if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
  startMotion();
  startLoops();
}
