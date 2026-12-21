# Accessibility

Signal is used by teachers in front of a class, often quickly and sometimes with a keyboard only. This page records what is implemented and what has not been checked. It is **not** a conformance audit; no formal WCAG 2.2 AA audit or screen-reader lab has been run.

## Implemented

- **Semantic structure and landmarks.** Each view has one `h1` with a labelled section (`aria-labelledby`), a skip link to `#main-content`, a labelled primary navigation and status regions marked `aria-live="polite"`.
- **Keyboard operation.** Every control is a native `button`, `input`, `select` or `textarea`, reachable in DOM order with a visible `:focus-visible` ring. Dialogs trap and restore focus, close on Escape, and use `role="dialog" aria-modal="true"` with a labelled title.
- **Stage shortcuts.** `1`–`4` show assigned cards, `B` blanks, `X` clears and exits, arrow keys move through a routine, `F` toggles fullscreen, `?` opens help, Escape exits. Shortcuts are ignored while focus is in a text field, select, or any modifier combination, so typing never triggers them.
- **Focus in the stage overlay.** Opening the overlay moves focus to it; opening the projector overlay hides the app shell with `aria-hidden="true"` so assistive technology stays inside the displayed card. Leaving restores focus.
- **Announcements.** Saving, loading the example, import errors, projector connect/disconnect and stage restore are announced through polite status regions; blocking export problems use `role="alert"`.
- **The displayed card is labelled.** `StageView` exposes `role="img"` with the title (both languages when Both is selected) as its accessible name; the decorative icon and wordmark are hidden from assistive technology. Blank and cleared states have their own text labels.
- **Language.** The document `lang` follows the interface language (`en-GB` or `zh-Hans`). Interface language and display language are separate controls, both labelled.
- **Error identification.** Import errors, save failures, validation messages and blocked exports state what went wrong in text, not colour alone; required or partially translated fields get explicit labels.
- **Motion and zoom.** `prefers-reduced-motion: reduce` removes transitions and animations. Layout reflows to a single column on narrow screens; the phone test checks a 390×844 viewport for horizontal overflow in the library and overlay.
- **Touch targets.** Primary actions, overlay controls and download buttons are sized for touch; the overlay keeps its controls visible over the card.

## Known limits and risks

- **Contrast has not been measured** against WCAG ratios in this release. The palette uses dark navy on cream for body text and amber/teal accents; small secondary text on tinted pills is the most likely place to need adjustment.
- **Screen readers have not been tested** with NVDA, JAWS, VoiceOver or TalkBack. Live-region timing, the focus handoff between the main window and the projector popup, and the full-screen overlay are the areas most in need of a manual pass.
- **The display language “Both”** shows two languages at once, which some learners find visually busy. Single-language modes exist and fallbacks are labelled, not hidden.
- **Projector popup focus** depends on the browser; if the popup opens behind the main window, `focus()` is called but cannot be guaranteed.
- **Animations** of the stage are minimal and disabled under reduced motion, but the canvas PNG export is a static image and cannot carry alternative text beyond its filename.
- **Print/PDF sheets** are visual pages; their text is rendered as HTML so it should be selectable, but no tagged-PDF audit has been done.
- **Desktop shell** exposes no custom menu; keyboard behaviour inside Electron matches Chromium except where `devTools` is disabled in packaged builds.

## Reporting an accessibility problem

Open an issue at https://github.com/purysho/Signal/issues describing the barrier, the input method or assistive technology used, and the browser or OS. Please do not include student or personal data in issue reports.
