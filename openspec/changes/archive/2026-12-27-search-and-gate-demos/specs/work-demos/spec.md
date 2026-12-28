## ADDED Requirements

### Requirement: The search demo runs the real engine
The search demo SHALL use the exact search of miltoast, compiled from an unchanged checkout. The site SHALL serve the commit and the hash of the module.

#### Scenario: Same answer as brute force
- **WHEN** 200 queries run on 2,000 random points
- **THEN** each result has the same points in the same order as a full search in JavaScript

### Requirement: The gate demo uses the rule of harness-loop
The gate demo SHALL give the same p values and the same decision as the Rust code for the same cases and the same seed.

#### Scenario: Lucky fix
- **WHEN** a fix with no true effect wins some held-out cases by chance, and the Holm p value is 0.05 or more
- **THEN** the gate does not promote it

#### Scenario: Guard metric
- **WHEN** a fix has a significant gain and a guard metric drops by more than its noise band
- **THEN** the gate rejects the fix

### Requirement: A visitor sees what the search compared and what it got
After a tap on the water, the scene SHALL show that each fish was compared and which 20 are the nearest, before the bird dives.

#### Scenario: Tap on the water
- **WHEN** a visitor taps the water
- **THEN** a wave of light passes all 2,000 fish in less than 250 ms, a line goes to each of the nearest 20, and the bird brings up these 20

#### Scenario: Reduced motion
- **WHEN** the system asks for reduced motion
- **THEN** the nearest 20 and their lines show at once, with no wave and no dive

### Requirement: The visitor picks a real or a lucky fix, and the rule decides
The gate demo SHALL have one button for a fix with a true effect and one for a fix with none. The page SHALL give the verdict in words from the p value, and SHALL say that the cases are simulated.

#### Scenario: Lucky one
- **WHEN** a visitor pushes "Send a lucky one" for the first time
- **THEN** the log goes over the dam, and the page says "Thrown out. 11 better, 4 worse. Luck does that 1 time in 8."

#### Scenario: One view on a phone
- **WHEN** the gate demo is on a screen of 390 x 844 px
- **THEN** the two buttons are in one row, and the buttons, the beaver and the bars are in one view
