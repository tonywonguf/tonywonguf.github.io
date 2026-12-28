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
