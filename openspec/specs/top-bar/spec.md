# top-bar Specification

## Purpose

The top bar is a branch of the place with hanging signs. It takes a visitor to each section and shows the current one.

## Requirements

### Requirement: The top bar is a part of the place
The top bar SHALL be a branch with one hanging sign for each section and one for the light mode, in the tones and the light of the season. It SHALL have its colors at the first paint, with no script. It SHALL stay at the upper edge while the page scrolls. It SHALL have no blur.

#### Scenario: Scroll over a section
- **WHEN** a visitor scrolls to a section
- **THEN** the words of the bar can be read, because each one is on its own solid sign

### Requirement: The bar shows the current section
The sign of the current section SHALL hang lower than the others and SHALL be lit, and its link SHALL say it to a screen reader. On the first screen no sign SHALL be lit.

#### Scenario: From one section to the next
- **WHEN** the visitor scrolls from the work to the about section
- **THEN** the sign "Work" goes up and out, the sign "About" goes down and lights up, and only the link "About" has `aria-current`

### Requirement: The bar fits each screen
Each sign SHALL have a press area of 44 px in height or more, at 320 px and up, with a notch and with larger text. A link SHALL take the visitor to a section whose heading is below the bar.

#### Scenario: A press on "Contact" at 320 px
- **WHEN** a visitor presses "Contact" on a screen of 320 px
- **THEN** the heading "Contact" is in view, below the bar
