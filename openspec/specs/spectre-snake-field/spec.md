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
