## ADDED Requirements

### Requirement: One window that fits each screen
Each window of the page SHALL be fully inside the visible part of the screen, from 320 by 568 px up and in portrait and landscape. Its Close button SHALL be visible and 44 px or more in both directions. Its content SHALL scroll to its end, and the page behind it SHALL stay in its place.

#### Scenario: A window on a phone
- **WHEN** a visitor opens the resume or a case study on a phone
- **THEN** the window, its bar and its Close button are inside the screen
- **AND** a scroll in the window moves only the content of the window

#### Scenario: The phone turns
- **WHEN** the phone turns while a window is open
- **THEN** the window fits the new screen, and the picture behind a case study fills it
- **AND** Close brings the visitor back to the name of the project

#### Scenario: A small phone in landscape
- **WHEN** a visitor opens a case study on a screen of 568 by 320 px
- **THEN** the words stand beside the picture and use the height of the screen

### Requirement: The edges of the glass
The page SHALL reach the edges of the screen. Words and controls SHALL stay out of the areas of the notch and the home bar.

#### Scenario: A phone with a notch in landscape
- **WHEN** the safe area at the left and the right is 59 px
- **THEN** no word and no control is in these areas, on the page and in each window

### Requirement: Words and controls for a thumb
No text SHALL be smaller than 12 px. A text field SHALL have 16 px or more, so that the browser does not zoom into it. No text SHALL be cut off, and the page SHALL not scroll sideways, also with text at 200 percent.

#### Scenario: The smallest phone
- **WHEN** the page is 320 px wide
- **THEN** each text has 12 px or more, and nothing is wider than the screen
