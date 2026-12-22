# work-cards Specification

## Purpose

General work items shown as 3D cards with particle visuals and an in-page case study, plus a daily list of more public work.

## Requirements

### Requirement: General work items (G4, G6)
A work item SHALL have a title, a summary, a visual kind, one proof (value and label), a case study (problem, build, proof) and an optional repository link.

#### Scenario: Item without a repository
- **WHEN** a work item has no repository
- **THEN** the case study shows no repository link and no error

### Requirement: Card and case study (G4)
Each lead card SHALL be a keyboard-focusable button that opens an in-page case study dialog; Escape and the close button SHALL close it and return focus to the card.

#### Scenario: Open and close
- **WHEN** the visitor activates a card
- **THEN** the case study dialog opens with the item's problem, build, proof and repository link
- **AND WHEN** the visitor presses Escape
- **THEN** the dialog closes and focus returns to the card

### Requirement: More work from topic (G8)
The build SHALL list public repositories with the topic `portfolio` that are not lead items.

#### Scenario: Private repository
- **WHEN** the GitHub API reports a repository as not public
- **THEN** the build does not list it
