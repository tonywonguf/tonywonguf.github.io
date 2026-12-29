## ADDED Requirements

### Requirement: The feed button is a key with a fruit
The button that feeds the snake SHALL show only the fruit of the season, with no word in it or beside it. Its accessible name and its title SHALL be "Feed the snake". Its press area SHALL be 44 by 44 CSS px or more. Each art pixel of the fruit SHALL be a whole number of screen pixels.

#### Scenario: A phone
- **WHEN** a visitor opens the page on a phone
- **THEN** the key shows the fruit, and no text stands beside it

### Requirement: A press shows an action
A press SHALL move the fruit up out of the key and bring a new fruit, with only transform and opacity, in less than 400 ms.

#### Scenario: Reduced motion
- **WHEN** the visitor prefers reduced motion and presses the key
- **THEN** the fruit does not move and the snake has its meal at once
