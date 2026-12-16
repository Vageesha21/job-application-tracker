# Job Application Tracker

A Kanban-style board for tracking job applications through four stages: Applied, Interview, Offer and Rejected. Built with plain HTML, CSS and JavaScript, with no frameworks or libraries.

**[Live demo](https://vageesha21.github.io/job-application-tracker/)**

## Features

- **Add, edit and delete applications** with company, role, posting link, date applied, status and notes
- **Drag and drop** cards between columns, using the native HTML5 Drag and Drop API
- **"Move to" dropdown** on every card as a fallback for phones and keyboard users, where drag and drop is unreliable
- **Search** by company or role, plus **filters** for status and date applied
- **Stats panel** showing total applications, interviews, response rate and applications this week
- **Saved automatically** in the browser with `localStorage`, so data is still there after a refresh
- **Inline delete confirmation** built into the card instead of the browser's `confirm()` popup
- **Dark mode** that follows your system setting on the first visit and remembers your choice afterwards
- **Responsive layout:** four columns on desktop, two on tablet and one on phones
- **Accessible:** labelled form fields, visible focus styles, skip link, keyboard-friendly controls, screen reader announcements when cards move, and respect for reduced-motion settings

## Tech used

- HTML5
- CSS3 (Grid, Flexbox, custom properties, media queries)
- JavaScript (ES6+)
- Browser APIs: `localStorage`, Drag and Drop, `matchMedia`
- Git and GitHub, deployed with GitHub Pages

## Run it locally

No install or build step is needed.

```bash
git clone https://github.com/Vageesha21/job-application-tracker.git
cd job-application-tracker
```

Then open `index.html` in your browser.

## Project structure

```
job-application-tracker/
├── index.html       Page structure
├── variables.css    Colors, spacing and the light and dark themes
├── style.css        Layout and component styles
└── script.js        Data, rendering, storage, drag and drop, filters, stats
```

## What I learned

- **Keeping one source of truth.** All applications live in a single array. Every feature (add, edit, move, delete, filter) changes the data and then calls one `render()` function that rebuilds the page. This stopped the screen and the data from getting out of sync, and it's the same idea frameworks like React are built on.
- **Native drag and drop has quirks.** A drop only works if `dragover` is cancelled, and re-rendering during `dragstart` cancels the drag. It also doesn't work well on touch screens, so I built the "Move to" dropdown from the start instead of treating it as an afterthought.
- **Storage can fail.** Browsers can block `localStorage` or return corrupted data, so I wrapped saving and loading in try/catch and validate what comes back. The app shows a notice and keeps working instead of crashing.
- **Safer rendering.** Building the cards with `textContent` instead of `innerHTML` means text a user types can't inject HTML into the page. I also only accept `http` and `https` links.
- **Accessibility is mostly small details.** Labels tied to inputs, focus rings, a skip link, keeping keyboard focus in a sensible place after the page re-renders, and announcing changes to screen readers.
- **CSS variables make theming simple.** Dark mode is a second set of color values on one attribute, and the saved theme is applied before the page paints so there's no white flash.
- **Shipping in small steps.** I built this over seven days with a commit for each stage, which made problems easy to trace.

## One thing I'd improve

Data lives only in one browser, so it can't move between my laptop and my phone and is lost if I clear my browser data. First I'd add export and import as a JSON file, then a small backend with accounts so the board syncs across devices.