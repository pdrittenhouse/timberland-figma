# Button pilot: evidence checklist (preparation only, DS-04b.1)

No Figma Button is built by DS-04b.1. This page records what the reviewed evidence supports, what it does not, and what must be measured before DS-04b.4. Facts come from the DS-04a registry and the Natural Rose package; nothing here approves a design decision.

## 1. Properties

| Property | Source | Status |
|---|---|---|
| label | `acf/button-text` child field `button_text` (max 120 chars) | **Verified binding.** Becomes the visible label through the Button Text child |
| destination | `link.url`; schemes http, https, mailto, tel | **Verified field. Figma mechanism NOT approved** (see 4) |
| newTab | `link.target`: empty or `_blank` | Verified field; preview-only in Figma |
| style | six values | Verified field; visual mapping reviewed only for `style=default` colours |
| size | `sm`, `lg`; absence means standard | Verified field; **no token evidence** (see 3) |
| disabled | boolean | Verified field |
| state | default, hover, focus | **Preview-only.** Not a content property |
| dropdown | n/a | **Unsupported** |
| element | fixed `a` | Not user-editable |

## 2. Standard size and the schema default

The schema enum lists the empty string as well as `sm` and `lg` because ACF stores an unset radio as an empty string. Standard is therefore not a stored value: absence or empty means standard. A Figma size property must map **Standard to absence**, never to a written value, and must not invent an `md` value.

## 3. Tokens: what is reviewed, and a correction

Only **2 of the 60** `button.*` tokens have reviewed dependencies: `button.bg` and `button.bg-hover` (scope `style=default`, type color). The review's excluded-scope statement says the other 58 are not mapped.

**Correction:** DS-04B-BUTTON-PILOT-PLAN.md estimated about 25 of 60 tokens as bound. Reviewed evidence does not support that figure; use 2 until further review.

No size-specific tokens exist among the 60. The values for sm and lg therefore **cannot be derived from tokens without inventing them**. They need measured rendered-style evidence from the real theme (computed padding, font size, line height, radius, border width per size, at each state). Do not add size-specific tokens in Figma to fill the gap.

Token relationships needing more evidence: text colour and border colour per style; hover and focus for styles other than default; disabled appearance; radius and spacing sources.

## 4. Destination

The link destination has no layer in the registry. Candidate mechanisms: a hidden text layer bound to a TEXT component property; shared plugin data; something else. **None is approved.** Hidden destination layers specifically are not approved (they leak into exports, previews and accessibility trees in some tools; this is unmeasured here). Measured evidence for E-gates on property exposure, instance rename and override attribution must exist first (see DS-04B1-EXPERIMENT-PREPARATION).

## 5. Runtime evidence and revisions

The historical Natural Rose package marks Button and Button Text runtime-verified. A package generated against the published revision (`2b0d187`) **without refreshed evidence** marks them blocked ("button: no accepted runtime evidence", reason: source revisions differ from the declared revisions). Historical evidence is not relabelled. A refresh bound to the published revision is prepared but **not executed** in DS-04b.1.

## 6. Visual-fidelity checklist (required before DS-04b.4)

Mark each with measured values and the capture method. Unchecked items block the Button pilot.

- [ ] Rendered computed styles captured from the real theme for every style x size x state (default, hover, focus, disabled).
- [ ] Standard size measured; sm and lg measured separately, not scaled from standard.
- [ ] Label typography (family, size, weight, line height, letter spacing, text transform) measured.
- [ ] Padding, border width, border style and radius measured per size.
- [ ] Focus ring appearance and offset measured.
- [ ] Colour tokens for each style traced to a reviewed token or marked as unreviewed.
- [ ] Label overflow and wrapping at 120 characters measured.
- [ ] Right-to-left and long-word behaviour noted.
- [ ] Figma rendering compared with the browser at 1x and 2x; differences listed.
- [ ] Destination mechanism chosen from measured experiment results, by the owner.
- [ ] Button Text child behaviour verified (label edits, nested override attribution).
- [ ] Sign-off by the project owner that Figma fidelity is acceptable.
