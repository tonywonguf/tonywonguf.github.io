## ADDED Requirements

### Requirement: A fruit makes waves on one shared water
Food that a visitor puts down, with a tap on a tile or with the key, SHALL push on one height field that follows the wave equation with damping. Two waves SHALL add up and cancel. The waves SHALL not enter the clearing of the words, and the floor SHALL draw no cell there.

#### Scenario: Two fruits
- **WHEN** a visitor puts down a second fruit while the waves of the first one run
- **THEN** the height at each point is the sum of the heights that the two fruits make alone

### Requirement: A ring is a calm, whole curve
The water SHALL use only fixed tones of the accent of the floor, and never the light of the season. A wave SHALL cover the lines between the tiles. A cell SHALL not change its tone and go back in less than 4 steps.

#### Scenario: A ring runs over the stones
- **WHEN** a ring crosses the line between two tiles
- **THEN** the ring shows on the line in the same tone as on the tiles

#### Scenario: Three waves cross
- **WHEN** three fruits land one after the other and their waves cross
- **THEN** no cell of the water shows a tone for one frame only

### Requirement: The water loads when a visitor needs it
The page SHALL not load the file of the water before a touch, a pointer move or the focus of the button. A fruit that comes before the file is there SHALL get its ring when the file comes.

#### Scenario: The first tap on a slow line
- **WHEN** a visitor taps the floor and the file of the water is not there
- **THEN** the snake runs to the fruit at once, and the ring starts when the file comes

#### Scenario: The load fails
- **WHEN** the file of the water does not come
- **THEN** the snake gets its fruit, no ring runs, and the page has no error

### Requirement: The water stops
Without a new push the water SHALL be still in 6 seconds or less, and still water SHALL cost no step and no drawing.

#### Scenario: One fruit
- **WHEN** a visitor puts down one fruit and the snake has eaten it
- **THEN** the floor shows the same cells as before the waves, except for the snake and its things

### Requirement: Reduced motion has a light and no wave
With reduced motion, a fruit SHALL give its tile and the tiles beside it one soft light that goes out, and no wave.

#### Scenario: A tap
- **WHEN** the visitor prefers reduced motion and feeds the snake
- **THEN** the light shows at once, it goes out, and no other thing moves
