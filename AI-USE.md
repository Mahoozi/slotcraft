# How we used AI

 We used Claude to explain tools and help with development. Later work also used AI to help write the code for the updated frontend design and run bug tests on the code and site to make sure everything worked and coincided with the requirements of the project guidelines. The entries below come from our existing AI log. Codex helped create the architecture diagram and do an overview towards whether everything required for the report was met.
  Its role was to:

- be our guide when needed,
- give suggestions when we were stuck,
- double-check our work before committing.
- teach us how to build new tools we never learned in class.
- Help with redesigning the frontend and add animatios
- Find free-to-use (CC0) images for the home page (sources in public/images/CREDITS.txt)
- Aid in making a demo video

## Skills from GitHub

Skills are add-on instruction sets for Claude Code. We picked three open-source skills from GitHub and read each one's source before installing it. Each one is pinned to the exact commit we read, so it can't change without us knowing. We installed them in our own project folder outside the repo, so they are not part of the code we submit.

### frontend-design (github.com/anthropics/skills)

- **What it does:** gives design guidance so a site doesn't look like a generic template. It covers colour and type tokens, layout and a clear type scale. It also sets a quality floor: responsive layouts, visible focus states and reduced motion.
- **What we used it for:** the professor asked for a much better frontend. We used this skill to keep one design direction for the redesign. It always worked inside our own rules: plain HTML with one style.css, no framework and only the design tokens in ARCHITECTURE.md.

### web-design-guidelines (github.com/vercel-labs/agent-skills)

- **What it does:** checks HTML and CSS files against more than 100 web interface rules. These cover accessibility, focus, forms, motion and UX. Each problem is reported with its file and line.
- **What we used it for:** our accessibility and UI audit before the code freeze. It found real problems that we then fixed:
  - there was no skip link to the main content;
  - the header links and the brand link were smaller than the 44 px touch target;
  - long business names could overflow the page at 360 px;
  - invalid fields made the text jump by 1 px;
  - buttons had no hover feedback.
- **What we didn't change:** some low-impact findings we kept on purpose, with a reason for each. For example, a theme-color tag would have added a colour outside our design tokens.

### git-guardrails-claude-code (github.com/mattpocock/skills)

- **What it does:** adds a hook that stops Claude from running dangerous Git commands such as force-push, reset --hard, clean -f and branch -D. Commands we type ourselves are not affected.
- **What we used it for:** a safety net for our Git history, which is part of the grade. We added extra patterns to it. Later we built our own guard on the same idea for parallel work: each Claude session could only edit its own files in its own Git worktree. Sessions could not merge or push to main, so every change reached main through a pull request we reviewed and merged.

## Built-in Claude Code commands

- **/code-review:** we ran it on the server code (server.js, lib/, routes/ and the seed script). It returned 10 findings. These led to fixes such as:
  - the session cookie was never marked Secure on HTTPS;
  - logging in with an unknown email was faster than with a known one, which showed which emails had accounts.
- **/security-review:** it could not run because it needs a branch diff and there wasn't one yet. We did the security pass by hand instead, with a checklist covering input types, error paths, sessions, secrets and per-owner isolation.


