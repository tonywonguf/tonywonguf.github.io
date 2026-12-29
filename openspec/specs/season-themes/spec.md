# season-themes Specification

## Purpose

Token sets for 4 seasons in light and dark, chosen from the visitor date and system mode, with a review page for Tony's picks.

## Requirements

### Requirement: Season from date (G7)
The site SHALL pick the season from the visitor's local date for the Northern Hemisphere: March to May spring, June to August summer, September to November autumn, December to February winter.

#### Scenario: Winter in January
- **WHEN** the local date is 15 January
- **THEN** the season is winter

### Requirement: Mode and toggle (G7)
The mode SHALL follow the system setting until the visitor uses the toggle; the toggle choice SHALL persist.

#### Scenario: Toggle
- **WHEN** the visitor activates the toggle on a dark page
- **THEN** the page switches to light and stays light after a reload

### Requirement: AA tokens (G10)
Every token set SHALL give content and muted text 4.5:1 or more against the surface, and the accent 3:1 or more.

#### Scenario: Palette test
- **WHEN** the token tests run
- **THEN** all 8 sets pass

### Requirement: Palette review page (G7)
A hidden noindex page SHALL show the seasonal candidates as live mini heroes, and SHALL repair candidates whose signal is too close to the accent or whose muted text equals content.

#### Scenario: Repair
- **WHEN** a candidate has muted equal to content
- **THEN** the page shows a repaired muted color that differs from content and still passes 4.5:1

### Requirement: The light of the season
Each token set SHALL have one strong color for the light of the season. It SHALL be different from the accent and from the signal of the set. A season SHALL have the same hue in both modes, and two seasons SHALL never have the same color. The color SHALL never carry text or a meaning.

#### Scenario: Token test
- **WHEN** the token tests run
- **THEN** all 8 sets pass, and a set with a weak, loud, pale or similar color fails

### Requirement: Light and shade, never an area
The color SHALL lie only on the lower right side of a thing: a rim of one cell, then a dither that ends after some cells. It SHALL have less than 5 percent of the pixels of the first screen. No part of it SHALL be on a floor tile behind a word. On a light page, the floor SHALL have only the dither. The name SHALL have only the dither in both modes.

#### Scenario: The first screen in each season
- **WHEN** a visitor opens the page in a season and a mode
- **THEN** between 1.3 and 5 percent of the first screen has the color of that season
- **AND** the name is still the first thing to read

#### Scenario: No script
- **WHEN** the page comes without a script
- **THEN** the still picture has the light at the same places as the live floor

### Requirement: The light moves only with a cause
The shine beside the snake SHALL move with the snake and SHALL go out toward its tail. A press SHALL send one short shine over a button. With reduced motion, nothing of the light SHALL move by itself.

#### Scenario: The snake goes on
- **WHEN** the snake leaves a tile
- **THEN** no light of the snake stays on the floor there

#### Scenario: A press
- **WHEN** a visitor presses a button and lets it go
- **THEN** a band of the color goes over the button one time

#### Scenario: Reduced motion
- **WHEN** the visitor has asked for less motion
- **THEN** the light stands still, and no band goes over a button

### Requirement: More contrast
When the visitor asks for more contrast or uses forced colors, the name SHALL have no colored shade.

#### Scenario: More contrast
- **WHEN** the system asks for more contrast
- **THEN** the name has only the text color

### Requirement: Equal strength in each season
The contrast of the light with the surface SHALL be between 4.5:1 and 6:1 on a dark page, and between 3.5:1 and 5:1 on a light page. The light of summer SHALL be different from the light of the other seasons also for an eye that does not see red and green.

#### Scenario: A color that is too loud
- **WHEN** a set gets a light with a contrast of 14:1
- **THEN** the token test fails and says that it is louder than the other seasons

### Requirement: The light in the scenes
Each project scene SHALL have the light of the season on things that look to the lower right. The web and the hill SHALL have it on 1 to 4 percent of their cells. It SHALL never cover a bundle, a pick or a waiting mark. The edge of a picture SHALL not count as the edge of a thing that goes on there.

#### Scenario: The web and the hill
- **WHEN** a visitor comes to the web or the hill
- **THEN** 1 to 4 percent of the cells have the color of the season
- **AND** the picks and the waiting marks keep their own colors

#### Scenario: A trunk that goes through two scenes
- **WHEN** a trunk goes from one scene into the next one
- **THEN** no line of light goes across it
