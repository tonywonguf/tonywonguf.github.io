# spectre-snake-field Specification

## Purpose

The signature background: a snake that an engine plays without end on a Spectre monotile field, drawn with a Bayer ordered dither.

## Requirements

### Requirement: Spectre tiling and adjacency graph (G2)
The build SHALL generate a Spectre tiling patch and an adjacency graph in which two tiles are neighbours when they share a unit edge.

#### Scenario: Edge-to-edge patch
- **WHEN** the tiling patch is generated
- **THEN** every unit edge belongs to one or two tiles, and the neighbour relation is symmetric

### Requirement: Snake never dies (G2)
The snake engine SHALL keep a path from the head to the tail through free tiles after every move, and SHALL never move into its own body.

#### Scenario: Long run
- **WHEN** the engine runs 100,000 steps on the site graph with random food
- **THEN** no step has a self-collision and the invariant holds at every step

### Requirement: Dithered field (G2, G3)
The field SHALL render with an 8x8 Bayer threshold, strongest on the right of the hero and faint behind the work, and tiles near the pointer SHALL brighten a little.

#### Scenario: Reduced motion
- **WHEN** the visitor prefers reduced motion
- **THEN** the field draws one still frame and no animation loop runs

#### Scenario: Off screen or hidden tab
- **WHEN** the tab is hidden
- **THEN** the loop stops until the tab is visible again

### Requirement: A pulse goes from tile to tile
Food that a visitor puts down, with a tap on a tile or with the key, SHALL send a pulse over the tiles. The time at which a tile answers SHALL come from the way along its neighbors. The heights of two pulses SHALL add up or cancel on each tile that they share.

#### Scenario: Two fruits
- **WHEN** the crests of two pulses meet on a tile
- **THEN** the tile rises two steps, and with one pulse it rises one step

### Requirement: The pulse has no hard end
The pulse SHALL go on through the clearing of the words and come out on its other side. It SHALL become lower before the top bar and before the lower end of the floor. At the sides it SHALL go out of the screen.

#### Scenario: A tap on the left of the words
- **WHEN** a visitor taps a tile on the left of the words
- **THEN** the pulse goes below the words, and tiles on the right side of the page rise too

### Requirement: The words over a pulse can be read
A tile below the words SHALL only get lighter and SHALL not rise. The words SHALL have a contrast of 4.5 to 1 or more on it, in all 8 season sets. Before the first pulse, no tile SHALL show below a word.

#### Scenario: A pulse below the quiet words
- **WHEN** a high tile is below the words "yapper and engineer."
- **THEN** their contrast with this tile is 4.5 to 1 or more

### Requirement: A tile moves as one piece
A tile SHALL have only whole steps, from low to high, each in one fixed tone of the accent. It SHALL keep a step for 75 ms or more. The tiles below the snake SHALL stay in their place.

#### Scenario: Three pulses cross
- **WHEN** three fruits land one after the other and their pulses cross
- **THEN** no tile changes its step and goes back in less than 4 frames

### Requirement: The pulse loads when a visitor needs it
The page SHALL not load the file of the pulse before a touch, a pointer move or the focus of the button. A fruit that comes before the file is there SHALL get its pulse when the file comes.

#### Scenario: The first tap on a slow line
- **WHEN** a visitor taps the floor and the file of the pulse is not there
- **THEN** the snake runs to the fruit at once, and the pulse starts when the file comes

#### Scenario: The load fails
- **WHEN** the file of the pulse does not come
- **THEN** the snake gets its fruit, no tile moves, and the page has no error

### Requirement: The pulse stops
Without a new fruit all tiles SHALL be in their place in 6 seconds or less, and a still floor SHALL cost no step and no drawing.

#### Scenario: Five fruits
- **WHEN** a visitor puts down five fruits and waits
- **THEN** each tile of the floor is in its place again, and only the lines of the tiles below the words stay

### Requirement: Reduced motion has a light and no pulse
With reduced motion, a fruit SHALL give its tile and the tiles beside it one soft light that goes out, and no pulse.

#### Scenario: A tap
- **WHEN** the visitor prefers reduced motion and feeds the snake
- **THEN** the light shows at once, it goes out, and no other thing moves

### Requirement: The name has its own letters and stays text
The name SHALL be text in round letters of even weight that are drawn for this site. One pixel of a letter SHALL be one cell of the floor. The name SHALL be in the first paint, no word SHALL move when its letters come, and it SHALL fit at 320 px and up.

#### Scenario: A screen reader
- **WHEN** a screen reader reads the heading
- **THEN** it says "Tony Wong" one time

#### Scenario: A small phone
- **WHEN** a visitor opens the page at 320 px
- **THEN** the name stands on two lines, and each letter is complete
