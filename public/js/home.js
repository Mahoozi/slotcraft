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

// "What you get": the numbers count and the bars fill, again every 3 seconds.
const FACTS_LOOP = 3000; // milliseconds
const factsList = document.querySelector(".facts");
let factsRun = 0; // goes up at each replay, so an older count stops
let factsTimer = null;
let factsOnScreen = false;
let factsPaused = false;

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

function playFacts() {
  factsRun++;
  factsList.classList.add("waiting"); // the bars jump back to the start...
  factsList.getBoundingClientRect(); // (makes the browser apply that now)
  factsList.classList.remove("waiting"); // ...and fill again, one by one
  factsList.querySelectorAll("[data-count]").forEach(countUp);
}

// Plays only while the section is on screen and not paused.
function updateFactsLoop() {
  clearInterval(factsTimer);
  if (factsOnScreen && !factsPaused) {
    playFacts();
    factsTimer = setInterval(playFacts, FACTS_LOOP);
  }
}

function startFactsLoop() {
  // Motion that never stops needs a way to pause it. Made here: without motion there is no button.
  const button = document.createElement("button");
  button.type = "button";
  button.className = "button-on-dark facts-pause";
  button.textContent = "Pause animation";
  button.onclick = function () {
    factsPaused = !factsPaused;
    button.textContent = factsPaused ? "Play animation" : "Pause animation";
    updateFactsLoop();
  };
  factsList.after(button);

  new IntersectionObserver(function (entries) {
    factsOnScreen = entries[entries.length - 1].isIntersecting;
    updateFactsLoop();
  }, { threshold: 0.2 }).observe(factsList);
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
  startFactsLoop();
}
