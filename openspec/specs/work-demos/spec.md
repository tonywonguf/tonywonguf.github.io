# work-demos Specification

## Purpose

TBD - created by archiving change work-you-can-use. Update Purpose after archive.

## Requirements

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

### Requirement: The words of the visitor stay in view
A picked skill SHALL show its full name on one line on a screen 320 px wide or more. A task that the visitor drops SHALL show its own words from the drop until the work is accepted. An empty task field SHALL show the next idea as a placeholder, and the button SHALL drop that idea.

#### Scenario: Three long names on a small phone
- **WHEN** the spider picks three skills on a screen 320 px wide
- **THEN** each name is complete, on its own line, and touches no other name

#### Scenario: A drop with an empty field
- **WHEN** the field is empty and the visitor pushes the button
- **THEN** the idea in the placeholder falls on the hill, and the field shows a different idea

### Requirement: The start is calm and the rest is alive
The hill SHALL start with one question, one marmot at work and one free marmot. A marmot with no task SHALL look around, dig or wave. When all work is accepted, the button SHALL ask for a new task.

#### Scenario: All work accepted
- **WHEN** the visitor accepts the last task
- **THEN** the button says "Give them a task", and the marmots still move

### Requirement: The scenes do not hold the page
A finger that moves up or down over a scene SHALL scroll the page. A long touch on the talk key SHALL not select text and SHALL not open a menu. Each scene SHALL start in its own task when it comes near the view, and SHALL stop when it is off the screen.

#### Scenario: Hold the talk key with a finger
- **WHEN** the visitor holds the talk key for one second on a phone
- **THEN** the heard words show, no text is selected, and the clean text shows after the release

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

### Requirement: The water shows that it can be tapped
When nobody used the water, the picture SHALL show a sign on the water and no sentence about it. The sign SHALL stop after the first touch.

#### Scenario: Before the first touch
- **WHEN** the water is in view and nobody touched it
- **THEN** rings go out from the place of the ring in the water, again and again

#### Scenario: After the first touch
- **WHEN** a visitor taps the water
- **THEN** the sign does not come back
