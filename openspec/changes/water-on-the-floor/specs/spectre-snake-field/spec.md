## ADDED Requirements

### Requirement: A fruit makes waves on one shared water
Food that a visitor puts down, with a tap on a tile or with the key, SHALL push on one height field that follows the wave equation with damping. Two waves SHALL add up and cancel. The waves SHALL not enter the clearing of the words, and the floor SHALL draw no cell there.

#### Scenario: Two fruits
- **WHEN** a visitor puts down a second fruit while the waves of the first one run
- **THEN** the height at each point is the sum of the heights that the two fruits make alone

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
