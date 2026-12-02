// js/home.js
// Small motion on the home page. Without this script the page is complete and readable.

// Counts from 0 to the number already written in the HTML.
function countUp(element) {
  const end = Number(element.dataset.count);
  const duration = 800; // milliseconds
  let start = null;

  function step(time) {
    if (start === null) {
      start = time;
    }
    const progress = Math.min((time - start) / duration, 1);
    element.textContent = Math.round(end * progress);
    if (progress < 1) {
      requestAnimationFrame(step); // draw the next number on the next frame
    }
  }
  requestAnimationFrame(step);
}

// Runs whenShown(element) once, the first time the element scrolls into view.
function onFirstView(elements, whenShown) {
  const observer = new IntersectionObserver(function (entries) {
    for (const entry of entries) {
      if (entry.isIntersecting) {
        observer.unobserve(entry.target);
        whenShown(entry.target);
      }
    }
  }, { threshold: 0.2 });

  for (const element of elements) {
    observer.observe(element);
  }
}

// People who asked for less motion get the finished page: nothing moves.
if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
  const drawings = document.querySelectorAll(".feature .mock");
  for (const drawing of drawings) {
    drawing.classList.add("reveal"); // added here, not in the HTML, so it needs JS to start lower
  }
  onFirstView(drawings, function (drawing) {
    drawing.classList.add("shown");
  });
  onFirstView(document.querySelectorAll("[data-count]"), countUp);
}
