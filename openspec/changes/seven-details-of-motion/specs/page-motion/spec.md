## ADDED Requirements

### Requirement: The motion never hides the content
All text and all controls SHALL be visible and usable at each scroll position, also when a script or an animation does not start.

#### Scenario: A fast fling
- **WHEN** a visitor scrolls at 3000 to 6000 px/s
- **THEN** no section is empty and no text is hidden when the scroll stops

#### Scenario: No scripts
- **WHEN** scripts are off
- **THEN** the page shows a complete still picture with all text and links

### Requirement: Reduced motion
The page SHALL show the end state of each motion when the visitor asks for reduced motion.

#### Scenario: Reduced motion is on
- **WHEN** the visitor scrolls, opens a case study or moves the cursor
- **THEN** no layer moves, and each action goes directly to its result

### Requirement: The scroll belongs to the visitor
The page SHALL NOT change the speed, the direction or the target of a scroll.

#### Scenario: Scroll with a wheel or a finger
- **WHEN** the visitor scrolls
- **THEN** the document moves by the native distance

### Requirement: A page opens from its source
A case study and the resume SHALL open from the control that the visitor pressed, and SHALL close back to it.

#### Scenario: Open and close quickly
- **WHEN** the visitor opens and closes a case study before the motion ends
- **THEN** the page is usable at once, and the focus is on the control

### Requirement: Words lie on a quiet ground
No falling water, no root and no torn edge of a layer SHALL be behind a word or a control, on a screen 320 px wide or more. Each small text SHALL have a contrast of 4.5 to 1 or more on its real background in all eight palettes.

#### Scenario: A scene that builds itself
- **WHEN** the monitor of the saola comes into view with its words
- **THEN** the full monitor is there, and the desk and the forest build themselves around it

#### Scenario: Water beside a wide control
- **WHEN** the screen is 320 to 430 px wide
- **THEN** the controls end before the falling water

### Requirement: The place answers to the cursor
On the first screen, the tiles under the cursor SHALL light up and go out in about 1.5 s. Below it, a move SHALL throw up small things of that place, and more of them when it is quick. None of them SHALL be over a word, a control or the pond.

#### Scenario: A quick move over the floor
- **WHEN** the cursor crosses the floor in a few events
- **THEN** the trail has no hole

### Requirement: The page has an end
The page SHALL end at a lake where the animals of the scenes and the snake wait around a mailbox, with the contact links.

#### Scenario: Go to Email
- **WHEN** a visitor points at the Email link or moves the focus to it
- **THEN** the flag of the mailbox goes up

#### Scenario: The cursor at the lake
- **WHEN** the cursor moves near the lake
- **THEN** the snake looks at it
