# M17 accessibility and responsive review

**PARTIAL** against the [WCAG 2.2 AA target](https://www.w3.org/TR/WCAG22/). Browser automation and inspection of rendered output cannot establish full conformance.

| Surface | Assessment | Evidence |
| --- | --- | --- |
| Welcome and personalization | PASS in exercised states | Keyboard entry, labelled input, alert after invalid submission, Escape and trigger focus restoration. Reduced motion and enlarged root text were combined with all seven viewport widths. |
| Design system | PASS in tested examples | Axe checks for light and dark showcases, component interaction and responsive layout. Production excludes the showcase. |
| Authentication and dashboards | PASS after rerun | Automated label, role, navigation and selected axe checks. First Firefox run timed out on three routes under load. Targeted rerun passed with two workers. |
| Directory, calendar and clinical workflows | PARTIAL | Browser checks cover patient forms, slot selection, calendar switching, drag confirmation and SOAP draft. Complete non-pointer rescheduling, all validation states and long clinical text at zoom remain NOT RUN. |
| Messaging, reports and tables | PARTIAL | Inbox keyboard search and narrow layout, chart data tables, print view and report axe checks passed on fixtures. Live announcements and exported document accessibility remain NOT RUN. |
| Assistive technology | BLOCKED | No real screen reader or physical mobile device session. No Safari hardware was tested. |

## Manual inspection

Reviewed two 390 × 844 headless Chrome screenshots from the local production bundle. Tab produced an unclipped focus ring on Personalize. The invalid dialog kept the field and error visible, with a distinct outline and the Save greeting button below. The accessibility tree showed the named dialog, invalid First name textbox, alert, Save greeting and Close buttons. This was visual and semantic inspection of automated interaction. Actual spoken error timing and focus tracking in NVDA, VoiceOver and TalkBack have not been verified.

## Matrix and release risk

Installed Google Chrome and Microsoft Edge plus Playwright Firefox and WebKit ran on Windows. The welcome dialog test covered 360, 390, 768, 1024, 1280, 1440 and 1920 CSS pixels at 860px height, 200% root font size and reduced motion. This differs from browser zoom. Other tests use selected mobile and desktop widths. A complete per-feature, per-theme and per-width matrix, forced colors, keyboard-only task walkthroughs, 400% reflow and physical touch targets remain NOT RUN.

No unresolved blocking violation was observed by the executed axe and interaction assertions. Complete manual assistive-technology checks, focus visibility under overlays, status announcements and calendar alternatives before accessibility sign-off.
