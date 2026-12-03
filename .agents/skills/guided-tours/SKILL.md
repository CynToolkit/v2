---
name: guided-tours
description: Add, change, or extend a guided tour in the Pipelab editor with the internal tour library in apps/ui/src/tour (v-tour anchors, createTour, TourHost, native inert locking). Use when a task adds or edits an onboarding or feature tour, touches anything under apps/ui/src/tour, or needs a tour step to wait for a real user action. Also use when changing UI that a tour walks through or points at (the sidebar, the new-workflow wizard, Connections, Builds, a workflow's destinations, the Dashboard, Runs): the tours must change with it.
---

# Guided tours (`apps/ui/src/tour/`)

A tour walks the person through a real task. Each step highlights one control,
locks the rest of the app, and **waits for the person to do the action** (or
press Next for explanatory steps). One bar docked at the bottom carries the
copy, the progress, and a ✕ that asks for confirmation before leaving.

## When you change the app, check the tours

Tours point at real controls and walk real flows, so they rot silently when the
UI changes. If your change touches any of these, update the tours in the same
change (`grep -rn "v-tour" apps/ui/src` lists every anchor; `tours/*.ts` says
which tour uses which):

- **Moved, renamed or wrapped a control that has `v-tour`?** Keep the anchor on
  the equivalent element. Removing one breaks the tour; `anchors.test.ts` fails.
- **Removed a control or a page a tour points at?** Remove or rewrite that step,
  its copy in all six locales (`onboarding.step-<id>-*`, `onboarding.beacon-<tour id>`),
  and the beacon or nav anchor.
- **Changed a flow a tour walks** (the first-project dialog, the new-workflow
  wizard, Add connection → pick a service → credentials, Add build → type and
  engine → Bundle settings, Add destination → expand → choose output)? Re-check
  each step's `isDone`/`isUndone` in `tours/*.ts`, add the new dialog or state as
  an anchor if a step must tell it apart, and re-walk it in a browser.
- **Renamed a label the copy quotes** ("Add connection", "Stop on first failure", a tab)?
  Update the copy in every locale to the app's own wording.
- **Built a new create-something flow** (a new kind of account, destination, build)?
  Consider a walkthrough for it (see "Add a tour"), prefer teaching over pointing.
- Update `apps/documentation/guide/getting-started.md` when what people see changes.

Read `apps/ui/src/tour/tours/first-workflow.ts` first: it is a complete,
working example and the template for any new tour.

## How the pieces fit

| File                        | Owns                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `anchors.ts`                | The `v-tour="'name'"` directive and a reactive registry of anchors on screen (`hasAnchor`, `findAnchor`, `anchorsSignature`). The only way a tour finds an element.                                                                                                                                                                                                                                                                                                                        |
| `engine.ts`                 | `createTour(definition)`: step state, `resolveIndex` (skip finished steps, step back over undone ones), `start/stop/next/sync`, `onFinish`. No DOM, no Vue components.                                                                                                                                                                                                                                                                                                                     |
| `spotlight.ts`              | Locking and highlighting: puts native `inert` on every sibling along the target's path, dims them, marks the target. Returns a release function.                                                                                                                                                                                                                                                                                                                                           |
| `TourHost.vue`              | The bar, the exit confirmation, and the glue: calls `tour.sync` on route or anchor changes and runs `spotlight` for the current step. Also holds the global ring and dim styles.                                                                                                                                                                                                                                                                                                           |
| `tours/*.ts`                | One file per tour: steps plus its `onFinish`.                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `TourBeacon.vue`, `seen.ts` | Page walkthroughs: `TourBeacon` shows a small blue dot on the control a page tour names in `beacon` (its corner is tracked each frame) while the tour is unseen and `appliesTo` matches; a click starts it. Its tooltip is `onboarding.beacon-<tour id>` (say what it teaches, not "tour this page"). `nav` anchors (sidebar entries, workflow tabs) get a plain hint dot while the tour is unseen. `seen.ts` reads and writes `settings.tours.seen` and decides whether the beacon shows. |
| `index.ts`                  | Public surface. Import from `@renderer/tour`, never from the individual files outside the library.                                                                                                                                                                                                                                                                                                                                                                                         |

Why it is built this way (do not undo it):

- **Native `inert`, not an overlay.** PrimeVue teleports dialogs, selects, and
  menus to `<body>`, outside `#app`, so anything the person opens on top stays
  usable with no allow-list and no z-index fights. The earlier driver.js
  approach needed both and still broke nested modals.
- **Anchors, not selectors.** Classes and ids change for styling reasons;
  `v-tour` names are a contract, and the registry is reactive, so a step can
  react to a dialog opening just by checking `has("anchor")`.
- **Progress comes from app state** (route, anchors on screen), never from
  listening to clicks. That keeps the tour correct when the person gets there
  another way or goes back.

## Add a tour (the recipe)

1. **Anchor the controls.** Add `v-tour="'my-anchor'"` to each element the tour
   points at, with `import { vTour } from "@renderer/tour"`. Use a name that
   describes the element, not the step. The value can be `undefined` to anchor
   conditionally (see the Runs tab in `WorkflowLayout.vue`). A dialog or stepper
   can be anchored too, so later steps can detect that it is open.
2. **Define the steps** in `apps/ui/src/tour/tours/<name>.ts`:

   ```ts
   export const myTour = createTour({
     id: "my-tour",
     i18n: "myTour", // copy prefix
     steps: [
       {
         id: "open-settings",
         anchors: ["nav-settings"],
         isDone: ({ path }) => path.startsWith("/settings"),
       },
       { id: "explain", anchors: ["settings-panel"], manual: true }, // Next button
       { id: "done", anchors: [] }, // no anchor: text-only, centred
     ],
     onFinish: markMyTourSeen, // runs once, "completed" or "skipped"
   });
   ```

3. **Write the copy in every locale** (`packages/shared/src/i18n/*.json`, all
   six: en_US, fr_FR, es_ES, pt_BR, de_DE, zh_CN; the typed keys fail the
   typecheck otherwise): `myTour.step-<id>-title` and `myTour.step-<id>-body`.
   Shared labels (Next, Finish, Step N of M, exit confirmation) already exist
   under `tour.*`. Do not duplicate them.
4. **Mount and start.** One `<TourHost :tour="myTour" />` inside the router
   (the first-workflow tour lives in `Layout.vue`), and call `myTour.start()`
   from a user action or a first-run condition. Persist "seen" in `onFinish`.
   **A walkthrough of one page?** Add it to `tours/pages.ts` with
   `pageTour("<page>", { beacon: "<anchor>", nav: "<nav-anchor>" }, (path, has) => ..., steps)`: it never starts by itself.
   A small dot on the `<beacon-anchor>` control (the one the walkthrough is about) offers it, it is remembered in
   `settings.tours.seen`, and Help & Support → Tour this page starts it too.
   Make `appliesTo` require the anchors the first step needs (`has("…")`): a
   step whose anchor is missing dims the page with nothing to look at. Prefer
   walking the person through creating something real (a connection, a build, a
   destination) over describing the screen.
5. **Test the step logic** in `engine.test.ts` style: call `resolveIndex` with
   a fake `{ path, has }`; no DOM needed. Then walk it in a browser (below).

### Step fields, and how to choose

| You want…                                         | Use                                                                                                                                                                                                                                         |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The person must click or navigate                 | `isDone(ctx)` on `ctx.path` or `ctx.has(anchor)`. The control stays interactive; everything else locks.                                                                                                                                     |
| Explain something, then Next                      | No `isDone` (or `manual: true` alongside one, so Next also works).                                                                                                                                                                          |
| Undoing a step should go back (closed the wizard) | `isUndone(ctx)` on the step that depended on it.                                                                                                                                                                                            |
| A container (dialog, stepper) as target           | `ring: false`; the inner controls stay usable, the page behind stays locked.                                                                                                                                                                |
| Several candidate elements                        | `anchors: ["a", "b"]`: the first one on screen wins.                                                                                                                                                                                        |
| Choose where the card sits                        | `placement: "bottom" \| "top" \| "center"`. Default is docked at the bottom (it hops to the top by itself when a small target is underneath); a step with no anchors is a big, centred card, which is what a welcome or a finale should be. |

Rules of thumb:

- **Teach, don't point.** A step that only names a visible button ("Add build lives
  here") teaches nothing; the person can see it. Each step should explain a concept
  or a consequence they cannot read off the screen: what a build is, why "Not used"
  means it never runs, that a failed step does not stop the rest by default. Take
  the facts from `apps/documentation` so the copy stays true, and point at the
  smallest element that shows the idea (one row, not the whole page). If the only
  thing to say about a control is its label, leave it out.

- Make `isDone` true for **every** way of getting there (a later route counts
  as done), so a person who skipped ahead is never stuck.
- The card shows a "Your turn" pointer badge on every step with `isDone`, so people
  can tell "do this" from "read this" at a glance. Keep that distinction honest:
  only give `isDone` to steps that really wait for the person.
- A non-action step's target is locked too, so the person cannot do the thing
  the step only describes (the Ship step cannot actually ship).
- Only one tour should be active at a time; they share the locking.

## Extend the library

Put the change in the layer that owns it, and add a test there:

- New way to decide progress → `TourContext` and `resolveIndex` in `engine.ts`
  (`engine.test.ts`). Keep `TourContext` small; derive from the route or
  anchors, do not add click listeners.
- New step option → `TourStep` in `engine.ts`, honoured in `TourHost.vue` or
  `spotlight.ts`; document it in the table above and in `index.ts`.
- Different locking or highlight behaviour → `spotlight.ts`
  (`spotlight.test.ts`, jsdom). Keep it free of Vue.
- Look and feel → `TourHost.vue` styles, using the `--pl-*` tokens from
  `apps/ui/AGENTS.md`; check light and dark.
- Do not re-introduce an overlay library, class/id lookups, z-index overrides
  for PrimeVue layers, or a per-tour copy of the bar.

When you change behaviour, also update "Add a guided tour" in
`apps/documentation/contributing/development.md` and
`apps/documentation/guide/getting-started.md` if users see the change, and add
a changeset for `@pipelab/ui` (plus `@pipelab/shared` when locale files change).

## Pitfalls already hit

- **The highlight is an overlay, not an outline.** `TourHost` draws `.tour-ring`
  over the target (rect tracked each frame, corner radius copied from the
  target, glides between steps). An outline on the element itself gets clipped
  by any scrolling ancestor (the workflow tab strip) and looks like a box.
  The dim is a real dark scrim (`--tour-scrim`, defined for light and dark) that is the
  overlay's own huge box-shadow, so the hole is exactly the target; with no target
  (welcome, finale) a full-screen `.tour-scrim` is used, and a target inside a dialog
  gets none because the dialog already has a mask. Don't fade the page with opacity.
  Style the ring with the `--pl-*` tokens (it uses `--pl-accent`, so it works
  in light and dark) and keep it subtle; `ring: false` turns it off.
- **Layers.** The ring and scrim sit at z-index 950: over the page (its layers stay
  under 100) but under PrimeVue's popups (1000+) and modal masks (1100+). Above
  that, a Select's panel opened from the highlighted control would be dimmed. While a
  modal is open the ring is dropped, because its mask already dims the page.
  Dialogs a step can open by themselves (a Bundle's settings) need their own step.
- **Steps can already be done on arrival.** `sync` runs when the step index changes,
  not only on route or anchor changes; without that a person already on
  `/workflows` would sit on "Click Workflows" with nothing to click.
- **Conditions flip on every data reload.** Creating a workflow reloads projects,
  so a `watch` on "files ready && ..." fires again mid-tour. `start()` is a no-op
  while the tour runs, and the first-workflow offer happens once per session;
  keep both when you add anything that starts a tour.
- **Settings are defaults until loaded.** `useAppSettings().settings` holds
  default values before the saved ones arrive. Anything that decides on tour
  state (the beacon, "seen") must also check `store.loaded`, or it replays tours
  for people who finished them.
- **Opting out is a decision to honour.** Declining or leaving the first-workflow
  tour marks every page walkthrough as seen (`finishOnboarding(true)`), which
  removes their dots; finishing it leaves them new. When you add a page
  walkthrough, add it to the `pageTours` list so that works.
- **Action steps in dialogs need a state machine, not a counter.** Tell the
  dialog states apart with anchors on their content (`add-connection-dialog`,
  `connect-dialog`), and give each step `isDone` for moving on and `isUndone` for
  the ways back (cancelled, closed with nothing saved). To know "the thing I
  just made", have the page remember its id and anchor it (`builds-new`,
  `destination-new`), clearing it when the dialog opens. A picker that vanishes
  after a choice (`slot-output`) is itself the "done" signal. Test these with
  `resolveIndex` in `tours.test.ts`.
- **vue-i18n**: `{{x}}` is not interpolation; use `{x}`. All locales need the
  same keys.
- **Wizard-style stepper selectors** in test scripts match hidden panels: use
  `button:visible`.
- The Vue devtools badge in dev overlaps the middle of the bar; it is not in
  production builds.

## Verify in a browser (without touching your own data)

Unit tests cover the logic (`pnpm --filter @pipelab/ui exec vitest run src/tour`).
For the real flow, run a **throwaway agent** instead of the user's:

1. Start an isolated agent with an empty data dir, a token, and its own port
   (restart it between runs so first-run state is fresh):

   ```sh
   cd apps/cli
   PIPELAB_USER_DATA=<scratch>/data PIPELAB_AUTH_TOKEN=tourtest NODE_ENV=development \
     npx tsx src/index.ts serve --port 33900
   ```

2. Open the dev UI (`localhost:5173`, started by `mise run dev`) pointed at it:
   `http://localhost:5173/?cliPort=33900&token=tourtest`. The UI only honours
   `cliPort` when `window.isPackaged === false`, so with Playwright add
   `page.addInitScript(() => { window.isPackaged = false })` before `goto`.
   Confirm with `page.on("websocket")` that the socket is `ws://127.0.0.1:33900`;
   if it is `:33753` you are on real data, so stop.
3. Walk every step: click the real controls, assert the bar text and the
   `[data-tour-target]` / `[data-tour-locked]` markers, try a locked click, use
   the ✕ → Keep going / Leave tour path, replay from Help & Support, and
   screenshot each step (light and dark). A Construct `.c3p` is a zip containing
   a `project.c3proj`; the file picker accepts a typed path.
4. Afterwards kill the agent and delete the scratch data dir. Never click
   through to **Leave tour** or **Finish** against the user's own agent: both
   write `tours.dashboard.completed` to their settings.
