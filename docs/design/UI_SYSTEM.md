# Interface design system

This records the interface that exists today. It covers sign-in, the workspace launcher, company administration and the customer, vehicle and driver directories. It is a reference for contributors, not a roadmap: screens for shipments, tracking, finance or portals are not designed here.

The direction follows the concept images in the product reference document: a persistent shell, workspace cards, a consistent list pattern and grouped forms. Concept images with sample shipment figures, charts and notifications were used as visual inspiration only. Nothing on screen is invented: every number comes from a company-scoped API.

## Principles

- Calm, dense and readable for daily use. Neutral surfaces, one blue accent, a teal secondary accent and consistent status colours.
- Every element serves a task. Counts, badges and descriptions come from real data or from what the screen actually does.
- Colour never carries meaning alone. Status badges always combine an icon with text.
- The backend remains authoritative. Navigation hides what a role cannot use, but Django authorizes every request.

## Tokens

Semantic tokens live in `frontend/src/app/globals.css` as `light-dark()` pairs, so light, dark and system modes share one definition. Feature code uses tokens, never raw colours.

| Group | Tokens |
| --- | --- |
| Surfaces | background, surface, surface-muted, surface-hover |
| Text | foreground, muted |
| Lines | border, border-hover, control-border |
| Interaction | primary, primary-hover, on-primary, primary-soft, primary-text, accent, accent-soft, focus |
| Status | success, warning, danger, each with a -soft background |
| Shape and depth | radius-sm/md/lg, shadow-sm/md/lg |
| Motion | dur-fast (120 ms), dur-base (180 ms), dur-slow (240 ms) |

`control-border` is a stronger line used on inputs and buttons so their edges stay visible; `border` is for dividers. A pre-paint script restores an explicit light or dark choice from local storage; "system" removes the attribute so the operating-system preference applies.

### Contrast

All 78 text and non-text pairs in use (39 per theme) were computed from the token values and meet WCAG 2.2 AA: 4.5:1 for text and 3:1 for control borders, focus rings and switch tracks. The check covers every foreground on every surface it appears on, including form errors on the muted form background. Re-run it after changing any colour token; a token edit can silently break a pair that is not on screen in the page you are editing.

## Application shell

The Django session and the application chrome live in one persistent client component, `features/access/shell.tsx`, mounted by the root layout. Pages render as its children, so the header and sidebar stay mounted when the route changes and the session is fetched once.

- Launcher (`/`): compact top bar only. The page offers the user's authorized workspaces as cards.
- Workspace pages (`/workspaces/<id>`): the top bar plus a sidebar listing the user's workspaces, with the current one marked `aria-current`. Below 64 rem the sidebar becomes a drawer opened from a menu button. The page behind it is `inert`, Escape closes it and focus returns to the menu button.
- Top bar: breadcrumb, company selector and account menu. The account menu holds the theme control and sign-out, so each exists exactly once in the DOM.
- Unsaved edits are tracked once in the shell. Sidebar links, the brand, the breadcrumb, company switching and sign-out all ask before discarding them, and the browser warns on reload or close. The flag clears on route change.
- A window-focus check re-reads the session quietly. Content remounts only if the company or permissions changed in another tab; a sign-out elsewhere shows the sign-in screen.
- Company switching and sign-out still end in a full page load, which discards every client-side copy of the previous company's data.

## Components

Shared primitives are in `frontend/src/components/`: `Button` (primary, secondary, ghost, pending state), `Badge`, `Notice`, `Card`, `StatTile`, `EmptyState`, `Skeleton`, and form fields (`TextField`, `SearchField`, `SelectField`, `SwitchField`, `ChoiceField`, `FormSection`). Icons are inline SVG in `icons.tsx`; they are decorative unless their control has no text.

Patterns:

- List screens: summary tiles, tab strip, then one card with a title, primary action, filters, table and pagination. Tables stay real tables. Lower-priority columns hide on narrow screens, and the table scrolls inside a keyboard-focusable region rather than widening the page.
- Forms: grouped sections, labels above fields, a required-field legend, inline errors beside the field, an "Unsaved changes" indicator and a Cancel/Save footer. Client checks cover required, format and length; the server remains authoritative for uniqueness, versions and permissions.
- States: skeletons that match the final layout, a thin progress bar while refreshing data already on screen, empty states that explain the next step, inline errors with Retry, and read-only notices.
- Workspace cards: the card title is a single stretched link, so the accessible name is the workspace name. Shortcut chips (with real active-record counts) sit above that link.

## Motion

Page entry, the account menu and the mobile drawer use opacity and transform at 120 to 240 ms. There are no artificial delays. Under `prefers-reduced-motion` the duration tokens become zero and shimmer, spinner and progress animations stop. Content already on screen stays visible during background refreshes.

## Accessibility notes

- Skip link, landmarks, one `h1` per page, visible focus rings (including on stretched card links) and labels on every control.
- Absolutely positioned screen-reader text inside a scrolling table needs a positioned scroll container, or it escapes the clip and widens the page. The table wrappers set `position: relative` for this reason.
- Native elements are used where possible (select, checkbox, button). The status switch is a styled native checkbox.

## Adding a workspace

1. Add its presentation (icon, tone, description, count shortcuts) to `features/access/workspaces.ts`. Whether a user sees it is decided by Django.
2. Render its screen from `features/access/workspace-view.tsx`.
3. Reuse the shared components and tokens; add a token before adding a colour.
4. Cover its role-aware navigation in `frontend/tests/navigation.spec.ts`.
