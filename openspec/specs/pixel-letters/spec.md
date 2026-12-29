# pixel-letters Specification

## Purpose

The words on the things of the pixel world (keys, cards, signs, books, the flag and the top bar) have letters from one glyph table, and they stay text.

## Requirements

### Requirement: Words on things use the letters of the pixel world
A word on a thing in a picture (a key, a card, a sign, a book, the flag, the top bar) SHALL use the pixel letters of the site. One pixel of a letter SHALL be one cell of the picture, or a whole number of cells. A capital SHALL be 7 cells high or more. Long body text SHALL keep the page font.

#### Scenario: A key on a phone
- **WHEN** a visitor looks at a key on a phone
- **THEN** its capital letters are 14 CSS px high, and one pixel of a letter is one cell of the picture

### Requirement: The words stay text
Each word in pixel letters SHALL be text in the page for a screen reader, and a character that the letters do not have SHALL show in the page font.

#### Scenario: A task with another alphabet
- **WHEN** a visitor drops a task with a character that the letters do not have
- **THEN** the card shows the character in the page font

### Requirement: The words can be read
Words in pixel letters SHALL have a contrast of 4.5 to 1 or more against the thing that they are on, in all 8 season sets.

#### Scenario: Each season set
- **WHEN** a season set changes
- **THEN** a test measures the contrast of the words on the cards, the keys, the flag and the bar
