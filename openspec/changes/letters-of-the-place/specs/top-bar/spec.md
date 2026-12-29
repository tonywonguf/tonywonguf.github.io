## ADDED Requirements

### Requirement: The top bar is a part of the place
The top bar SHALL be a row of tiles of the first screen that hangs from the upper edge, with a jagged lower edge and the light of the season. It SHALL stay at the upper edge while the page scrolls. It SHALL have no blur.

#### Scenario: Scroll over a section
- **WHEN** a visitor scrolls to a section
- **THEN** the words of the bar can be read, and no word of the page shows through them

### Requirement: The bar shows the current section
The tiles behind the name of the current section SHALL be lit, and the link SHALL say it to a screen reader.

#### Scenario: From one section to the next
- **WHEN** the visitor scrolls from the work to the about section
- **THEN** the tiles of "Work" go out, the tiles of "About" light up, and only the link "About" has `aria-current`

### Requirement: The bar fits each screen
Each link and the mode key SHALL be 44 px high or more, at 320 px and up, with a notch and with larger text. A link SHALL take the visitor to a section whose heading is below the bar.

#### Scenario: A press on "Contact" at 320 px
- **WHEN** a visitor presses "Contact" on a screen of 320 px
- **THEN** the heading "Contact" is in view, below the bar
