# about-section Specification

## Purpose

The About section of the main page: 600 papers on a hill, an otter that grades them, and a frog at the pond. A visitor learns the facts about Tony by touching them.

## Requirements

### Requirement: Few words before the first action
The About section of the main page SHALL show one or two plain sentences, at most 25 words, before the visitor does something. They SHALL say what the visitor sees. The heading, the words on things in the picture, the keys, the bubble of the frog and the line of the pond do not count.

#### Scenario: First look
- **WHEN** a visitor scrolls to the About section on a phone
- **THEN** the section shows a heading, sentences of at most 25 words and one main key

#### Scenario: The answer
- **WHEN** the visitor uses a key or a thing in the picture
- **THEN** the answer is at the place of the first sentences, and the keys do not move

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
