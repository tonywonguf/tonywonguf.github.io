## ADDED Requirements

### Requirement: Each main project can be used in one tap
Each project in the work section of the main page SHALL have one control that starts a working piece of the tool. The control SHALL answer a touch, a mouse click and the keyboard.

#### Scenario: First tap on a phone
- **WHEN** a visitor on a screen 390 px wide taps the control of a project
- **THEN** the page shows a change in less than 100 ms, and the result shows without a new page

#### Scenario: Keyboard
- **WHEN** a visitor moves to the control with Tab and pushes Enter or Space
- **THEN** the same result shows

### Requirement: The demo tells the truth
A demo SHALL run the rules of the tool in the browser, or SHALL say in a few words that its data is recorded or an example.

#### Scenario: Router
- **WHEN** a visitor types a prompt that names a PDF task
- **THEN** the skill `pdf` is picked by the keyword mode of Kumodesu, computed in the browser

#### Scenario: Recorded text
- **WHEN** the saola demo shows a clean sentence
- **THEN** the sentence is a stored output of the cleanup model, and the page says that it is recorded

### Requirement: The section works without scripts and with reduced motion
Without scripts, the section SHALL show each project name, its one line and its link. With reduced motion, an action SHALL show its result with no movement.

#### Scenario: Reduced motion
- **WHEN** the visitor prefers reduced motion and starts a demo
- **THEN** the final state shows at once
