## ADDED Requirements

### Requirement: The mode changes tile by tile
A press of the mode button SHALL send a front over the window. Each tile SHALL change one time, as one piece, and each thing on the page SHALL change when the front passes it. To light, the front SHALL start at the button. To dark, it SHALL end there. The change SHALL last at most 1.4 s. Words SHALL keep a contrast of 3 to 1 or more at each moment.

#### Scenario: A press on a dark page
- **WHEN** the visitor presses the button on a dark page
- **THEN** the tiles near the button become light first, and at the end the page is the same as a page that opened in the light mode

### Requirement: A second press turns the front
A press during a change SHALL turn the front around from where it is. The choice and the name of the button SHALL change at once.

#### Scenario: Two presses
- **WHEN** the visitor presses the button again in the middle of a change
- **THEN** the tiles go back in the reverse order, and the page keeps its first mode

### Requirement: A calm change
When the system changes the mode, the page SHALL have a plain fade. With reduced motion the fade SHALL last 200 ms. In a browser without view transitions the page SHALL change behind a short veil. If the file of the change is late or absent, the mode SHALL change at once.

#### Scenario: The evening comes
- **WHEN** the system changes to dark while a window of the page is open
- **THEN** the page and the window fade to dark together
