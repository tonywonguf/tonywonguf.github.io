## MODIFIED Requirements

### Requirement: The light of the season
Each token set SHALL have one strong color for the light of the season. It SHALL be different from the accent and from the signal of the set. A season SHALL have the same hue in both modes, and two seasons SHALL never have the same color. The color SHALL never carry text or a meaning.

#### Scenario: Token test
- **WHEN** the token tests run
- **THEN** all 8 sets pass, and a set with a weak, loud, pale or similar color fails

## ADDED Requirements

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
