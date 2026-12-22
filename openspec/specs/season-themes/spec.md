# season-themes Specification

## Purpose

Token sets for 4 seasons in light and dark, chosen from the visitor date and system mode, with a review page for Tony's picks.

## Requirements

### Requirement: Season from date (G7)
The site SHALL pick the season from the visitor's local date for the Northern Hemisphere: March to May spring, June to August summer, September to November autumn, December to February winter.

#### Scenario: Winter in January
- **WHEN** the local date is 15 January
- **THEN** the season is winter

### Requirement: Mode and toggle (G7)
The mode SHALL follow the system setting until the visitor uses the toggle; the toggle choice SHALL persist.

#### Scenario: Toggle
- **WHEN** the visitor activates the toggle on a dark page
- **THEN** the page switches to light and stays light after a reload

### Requirement: AA tokens (G10)
Every token set SHALL give content and muted text 4.5:1 or more against the surface, and the accent 3:1 or more.

#### Scenario: Palette test
- **WHEN** the token tests run
- **THEN** all 8 sets pass

### Requirement: Palette review page (G7)
A hidden noindex page SHALL show the seasonal candidates as live mini heroes, and SHALL repair candidates whose signal is too close to the accent or whose muted text equals content.

#### Scenario: Repair
- **WHEN** a candidate has muted equal to content
- **THEN** the page shows a repaired muted color that differs from content and still passes 4.5:1
