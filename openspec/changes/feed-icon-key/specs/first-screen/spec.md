## ADDED Requirements

### Requirement: The feed button is a small quiet fruit
The button that feeds the snake SHALL show only the fruit of the season, with no box, no frame, no fill and no word. It SHALL stand as the last item in the row of the links, at about the size of their icons and in their quiet color. It SHALL get the colors of the season only on hover, focus and press. Its accessible name and its title SHALL be "Feed the snake". Its press area SHALL be 44 by 44 CSS px or more, and it SHALL not touch a link. Each art pixel of the fruit SHALL be a whole number of screen pixels.

#### Scenario: A phone
- **WHEN** a visitor opens the page on a phone of 320 to 430 px
- **THEN** the links and the fruit stand in one row, and no text stands beside the fruit

### Requirement: A press shows an action
A press SHALL move the fruit up and bring a new fruit, with only transform and opacity, in less than 400 ms.

#### Scenario: Reduced motion
- **WHEN** the visitor prefers reduced motion and presses the fruit
- **THEN** the fruit does not move and the snake has its meal at once
