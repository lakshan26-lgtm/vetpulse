# 06 · Design system

Both Phase 1 web surfaces should feel modern, professional, warm and pet-friendly. Use plain language, clear hierarchy and restrained pet imagery. Keep patient identity and the active hospital visible during clinical work.

## Centralized tokens

| Brand token | Value | Suggested use |
| --- | --- | --- |
| Primary | `#11768F` | Main actions, focus and navigation |
| Secondary | `#F64460` | Accent details and emphasis |
| Background | `#F6F4F0` | Page canvas |

Map brand tokens to semantic roles in Tailwind CSS and shadcn/ui. Define text, surface, border, focus, status, spacing and typography centrally. Do not repeat raw colors across features. White text on the primary color meets normal text contrast. White text on the secondary color fails it. Choose a tested dark foreground for that accent.

## Proposed component patterns

- Use a shared application shell with distinct portal labels. Give patient headers enough identifying context to distinguish pets with similar names.
- Pair Lucide React icons with labels. Hide decorative icons from assistive technology. Name icon-only actions.
- Include loading, empty, error, denied and read-only states in tables and forms. Explain read-only access while keeping authorized history available.
- Show appointment times with timezone context. Provide a keyboard-accessible list alternative to a calendar grid.
- Label original records and amendments with author and time. Distinguish message acceptance from delivery. Announce new status information without stealing focus.
- Use React Hook Form and Zod for accessible validation. Associate errors with fields, retain entered values and move focus to actionable feedback.

## WCAG 2.2 AA review

Check keyboard operation, visible unobscured focus, dialog focus restoration, accessible names, headings, zoom and reflow. Target at least 4.5:1 contrast for normal text and 3:1 for large text and required non-text indicators. Check minimum target size of 24 by 24 CSS pixels or an applicable WCAG exception. Pair color with text or icons. Combine automated checks with manual keyboard and screen reader review.

## M01 implementation guide

Run `pnpm dev` and open `/design-system` on the Vite server. React Router loads the showcase only in development. Production sends unknown paths to the welcome page. All preview content is local and synthetic.

| Section | What to exercise |
| --- | --- |
| Foundations | Inspect the three brand swatches and type specimens. Switch themes in the header and reload. |
| Controls | Try the favorite toggle and its focus tooltip, button variants, labeled text, native dropdown and date fields. Inspect invalid, read-only and disabled examples. |
| Data display | Page through a semantic table with a caption, column headers and status badges. |
| Overlays | Open a modal or side drawer. Try Escape, cancel and confirm. Confirmation focuses Cancel first. |
| Feedback | Move between tabs with arrow keys. Inspect empty, error and loading states and trigger a toast. |
| Layouts | Preview the centered authentication shell and each portal. Collapse the desktop sidebar or use the mobile drawer below 64rem. |

### Shared component conventions

Import from `@vetpulse/ui/components/<module>`. Use `brand` for the Logo SVG traced from the supplied wordmark. Preserve its aspect ratio and the animal silhouettes. A light backing protects the original colors in dark mode.

- `theme` supplies ThemeProvider, theme switching and the toast host. Light is the initial default. Only the display preference persists in local storage.
- `button`, `elements` and `overlays` follow the shadcn/ui composition model. Pass an accessible label to IconButton. Use native date input for keyboard and platform picker support. Date presentation follows browser locale. Supply single focusable triggers for Radix overlays and tooltips.
- `layouts` accepts children for page content. Portal shells take navigation links, current location, display name and menu actions. A shell does not authorize a user or establish a session.
- `globals.css` defines semantic Tailwind tokens. Use Inter for body text and Nunito Sans for headings. Use the Tailwind quarter-rem spacing scale, 1px separators, panel radius and panel shadow. Use the stronger border token for interactive fields. Keep coral decorative and use the destructive foreground pairing for critical actions.

### Verification

After building, run `pnpm test:e2e`. The suite starts production preview on 4173 and a separate development server on 5199. Axe scans cover the six showcase sections and the welcome screen and greeting dialog in both themes. Browser tests cover narrow reflow, keyboard interaction, focus restoration, navigation, feedback and production exclusion. Also review reduced motion, screen readers, zoom and native date controls across target platforms before claiming full WCAG conformance.

## M03 screens

Login, password recovery, invitations, hospital selection and access notices use AuthenticationLayout with the VetPulse wordmark and theme control. Keep password feedback associated with the input. Sign-in errors avoid confirming whether an address is registered. The protected portal shells show current scope, status text and expiry time. User menus expose sign-out and, when applicable, hospital selection. The clinic dashboard uses hospital branding, status and role-specific navigation. Appointments remains a placeholder. The Super Admin portal uses the responsive shell for reporting and hospital navigation.
