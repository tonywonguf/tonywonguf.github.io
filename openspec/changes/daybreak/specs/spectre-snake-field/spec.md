## ADDED Requirements

### Requirement: The first light of a visit
The first page of a visit SHALL start with a dim floor, and the light SHALL go over it from the name outward in at most 1.2 s. Then the snake SHALL start. The words SHALL be complete at the first paint and SHALL not move. An input SHALL bring the entrance to its end fast. A reload, a way back, a link to a section, reduced motion and a late script SHALL have no entrance. A hidden tab SHALL wait until somebody sees it.

#### Scenario: The first visit
- **WHEN** a visitor opens the page for the first time in a tab
- **THEN** the light comes out from below the name, and the rim of the block has it first

#### Scenario: A late script
- **WHEN** the script of the floor is not there 900 ms after the first paint
- **THEN** the full floor shows, and no entrance starts later
