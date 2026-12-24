## ADDED Requirements

### Requirement: The first paint is complete
The first screen SHALL show the text and the tile field with the snake at the first paint, without a script and without a GPU.

#### Scenario: No scripts
- **WHEN** a visitor opens the page with scripts off
- **THEN** the tiles, the snake and the food show in the colors of the season

#### Scenario: Takeover
- **WHEN** the living field starts
- **THEN** its first frame is the still picture, and nothing on the page moves

### Requirement: A visitor feeds the snake
The first screen SHALL let a visitor put food on a tile with a tap, a click or the keyboard, and the snake SHALL turn to it.

#### Scenario: Tap
- **WHEN** a visitor taps a tile of the field
- **THEN** the food shows on that tile in less than 100 ms, and the snake eats it after it gets there

#### Scenario: Scroll
- **WHEN** a visitor moves a finger up over the field
- **THEN** the page scrolls, and no food is placed
