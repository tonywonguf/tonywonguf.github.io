## ADDED Requirements

### Requirement: The snake becomes short gradually
After three meals at the full length, the snake SHALL lose one tile each 34 moves until it has half of the full length (never less than the start length). Then it SHALL grow again. It SHALL not lose a tile in the move in which it eats. The pace and the lower length SHALL be options.

#### Scenario: A full snake
- **WHEN** a snake of 24 tiles starts to become short
- **THEN** it loses one tile at a time, 34 moves or more apart, and stops at 12 tiles
