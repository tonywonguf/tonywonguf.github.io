# site-quality Specification

## Purpose

Speed, accessibility and craft gates that every build must pass.

## Requirements

### Requirement: Performance budget (G9)
The main page SHALL have LCP under 1 s in Lighthouse, under 100 KB of JS (gzip) before three.js, and CLS 0.

#### Scenario: Lighthouse
- **WHEN** Lighthouse runs on the built main page
- **THEN** performance, accessibility, best practices and SEO are each 100 or as close as recorded

### Requirement: Keyboard and focus (G10)
Every control SHALL be reachable by keyboard with a visible focus ring, and dialogs SHALL trap focus while open.

#### Scenario: Tab order
- **WHEN** the visitor presses Tab from the top
- **THEN** focus moves through skip link, nav, hero actions, toggle, cards in order with a visible ring

### Requirement: Phones (G9)
On narrow screens the field SHALL use a lower resolution and the cards SHALL stay flat with a small lift.

#### Scenario: Phone width
- **WHEN** the viewport is 390 px wide
- **THEN** cards do not tilt and no horizontal scroll appears
