# MotorCare — Visual Design Specification

The official visual contract for MotorCare. Every screen and component built
from now on must follow this document so the app ships a coherent interface.
This file describes the approved direction only — implementation tokens,
components and screens land in later PRs.

## 1. Product feeling

MotorCare must communicate **technical control, trust and premium
maintenance**. It must not look like:

- an industrial dashboard,
- a generic form app,
- an overly sporty/racing application.

Prioritize contrast, legibility and comfortable one-handed use.

## 2. Color palette

| Role                   | Value     | Usage                                              |
| ---------------------- | --------- | -------------------------------------------------- |
| App background         | `#EEF3F5` | General screen background (blue-grey, light).      |
| Surface / cards        | `#FFFFFF` | Cards and elevated content on the background.      |
| Primary petroleum blue | `#123B4A` | Detail and form headers; brand presence.           |
| Positive / main action | `#0B8F87` | Teal — primary buttons, active tab, confirmations. |
| Upcoming maintenance   | `#E5A33D` | Amber — upcoming maintenance states only.          |
| Error / urgent         | `#C94C4C` | Overdue, urgent or destructive states only.        |
| Primary text           | `#17212B` | Main readable text on light surfaces.              |
| Secondary text         | `#66727D` | Supporting text, metadata, subtitles.              |
| Borders                | `#DDE3E7` | Subtle card/input borders.                         |

### Color usage rules

- Detail headers use petroleum blue; icons inside them are white; header text
  is white.
- White cards sit on the light blue-grey background.
- Corner radius: ~16 px. Very soft shadows; subtle borders.
- Iconography: linear, coherent, related to automotive/maintenance.
- No flashy gradients; no decorative excess.
- Primary actions always use teal.
- Amber is reserved for upcoming maintenance — never decorative.
- Red is reserved for overdue, urgent or destructive — never decorative.
- System typography for now — **no font dependency** is added at this stage.

## 3. Vehicle detail screen (approved)

### 3.1 Header

- Back arrow.
- White vehicle icon inside the petroleum-blue header.
- Vehicle name/model, e.g. `SEAT Ibiza 6K`.
- Subtitle with engine, fuel type and year.
- `ACTIVO` badge when the vehicle is the active one.
- Compact current odometer, e.g. `275.370 km`. The odometer is visible but
  must not dominate the whole screen.

### 3.2 "Next maintenance" card

- `Cambio de aceite` (oil change):
  - remaining kilometres or overdue amount,
  - configured interval,
  - `Registrar cambio` action.
- `Revisión del nivel` (level check):
  - `Registrar revisión` action.
- **Never show `Nivel correcto` unless a real measurement exists.**

### 3.3 "Maintenance" section — tab bar

- Horizontal selectable tab bar: `Aceite`, `Frenos`, `Neumáticos`, `Más`.
- The active tab uses teal with a bottom line indicator.
- On narrow screens tabs may scroll horizontally.
- The oil filter belongs inside the `Aceite` tab — it is **not** an
  independent category.
- The `Aceite` tab may contain: oil change, oil filter, level check, change
  history.
- Future tabs may include brakes, tires, battery, timing belt/chain, coolant
  and other components.
- The "next maintenance" card summarizes what is urgent; the tab section
  shows detail and history — it must not duplicate information
  unnecessarily.

### 3.4 "Documentation and expirations" card

- ITV (vehicle inspection), insurance, road tax.
- Show `Sin configurar` when no information exists.
- Allow adding a date once that functionality arrives.
- Establish the pattern for future expiration types.

### 3.5 Allowed status labels

- `Sin configurar`
- `Al día`
- `Próximo`
- `Faltan X km`
- `Vence el [fecha]`
- `Hace X km`
- `Vencido`
- `Urgente`

### 3.6 Product honesty rule

Never display a technical status that is not backed by recorded data:

- Do not claim the oil level is fine without a measurement.
- Do not invent intervals.
- Do not show maintenance percentages without a configured base.
- When information is missing, show `Sin configurar`.

## 4. Garage screen (approved)

- Light blue-grey background.
- Header with MotorCare identity.
- Title `Mis vehículos`.
- Elevated white card per vehicle.
- Car/motorcycle icon inside a tinted container.
- Name and model as the primary element.
- Clear active badge.
- Summarized maintenance status.
- Odometer visible but secondary.
- Floating action button to add a vehicle.
- The card's navigable body and the "set active" control must stay
  **separate** (sibling pressables — already enforced since Phase 1).

## 5. Form screens

- Petroleum-blue header.
- Grouped sections.
- White fields with subtle borders.
- Visual car/motorcycle selector.
- Teal primary button.
- Errors visible, clear and accessible.
- The redesign must not sacrifice existing logic or validations.

## 6. Accessibility

- Sufficient contrast everywhere.
- Adequate minimum touch targets.
- Accessible labels on icons and buttons.
- Never rely on color alone to communicate state (pair it with text/icon).
- Tabs expose their selected state accessibly.
- Layout must work in ES and EN without truncating important text.

## 7. Scope

This document is the visual contract. It does not add design tokens,
components, navigation changes or maintenance logic — those arrive in
dedicated implementation PRs validated against this spec.
