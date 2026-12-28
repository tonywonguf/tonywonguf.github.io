## ADDED Requirements

### Requirement: Few words before the first action
The About section of the main page SHALL show at most 25 words before the visitor does something. The heading does not count.

#### Scenario: First look
- **WHEN** a visitor scrolls to the About section on a phone
- **THEN** the section shows a heading, at most 25 words and one thing to touch

### Requirement: The facts stay complete
Each fact of the old paragraph SHALL be available after the action. A screen reader and a page with no script SHALL have all facts from the start.

#### Scenario: No script
- **WHEN** the page loads with no JavaScript
- **THEN** the section has the degree, the teaching work, the languages and the place as text

### Requirement: Only public facts
The section SHALL use only facts from the public repositories and from the PDF files in `public/resume`. It SHALL NOT name an employer.

#### Scenario: Leak sweep
- **WHEN** the build runs
- **THEN** the leak sweep finds no private name in the page

### Requirement: The action works for each visitor
The action SHALL work with a finger, a mouse and the keyboard. With reduced motion, it SHALL show its result with no movement.

#### Scenario: Keyboard
- **WHEN** a visitor moves the focus to the action and presses Enter
- **THEN** the same result shows as after a tap
