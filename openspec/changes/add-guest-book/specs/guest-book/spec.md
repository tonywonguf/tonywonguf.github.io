## ADDED Requirements

### Requirement: A visitor leaves a mark
The page SHALL let a visitor make and place one mark in less than 20 seconds with a finger, a mouse or the keyboard, with no account.

#### Scenario: On a phone
- **WHEN** a visitor paints some cells and taps the button that places the mark
- **THEN** the mark shows in its place at once, and it is there after a reload

#### Scenario: A second browser
- **WHEN** a different visitor opens the page after the automatic check
- **THEN** the mark is there

### Requirement: The store keeps no personal data
The store SHALL keep only the drawing, the name and the text that the visitor typed, and the date. It SHALL NOT keep an IP address or a hash that can be computed again after the day.

#### Scenario: The next day
- **WHEN** the first request of a new day comes
- **THEN** the salt and the rate rows of the days before are deleted

### Requirement: Abuse stays out of view
The store SHALL accept only the format of version 1, a valid ticket and a limited rate. A doubtful mark SHALL be held until a person shows it.

#### Scenario: A blocked name
- **WHEN** a name contains a word of the list
- **THEN** the mark gets the state held, and `GET /v1/marks` does not give it

#### Scenario: Hide and show
- **WHEN** the owner hides a mark and then shows it again
- **THEN** the mark is the same as before

### Requirement: Words of visitors are checked and stay data
The store SHALL check a name and a text in the order of the contract, and a later step SHALL NOT show what an earlier step held. The page SHALL draw the words only as text and SHALL label them as words of visitors.

#### Scenario: The model does not answer
- **WHEN** a mark has a text and the safety model gives an error or no answer in 3 seconds
- **THEN** the mark is held

#### Scenario: No way around the model
- **WHEN** a command or the code sets a mark with words to shown without the good answers and the names of both models in its row
- **THEN** the database refuses the change

#### Scenario: The second model
- **WHEN** the first model calls a text safe and the second model gives any answer other than the exact "no"
- **THEN** the mark is held

#### Scenario: The day is full
- **WHEN** 20 requests come at the same moment and 748 of the 750 posts of the day are used
- **THEN** 2 of them pass, and the others get CLOSED before any call of the model

#### Scenario: Order to a machine
- **WHEN** a text tells a reader to ignore its instructions
- **THEN** the mark is held, and the first HTML of the page does not contain the text

### Requirement: The owner has one command
The owner command SHALL list, show, hide and back up marks. It SHALL NOT delete a mark, SHALL NOT write a backup into production and SHALL NOT print the account or the token.

#### Scenario: Words with no safe answer
- **WHEN** the owner shows a mark with words and one of the two models does not release them
- **THEN** the state stays the same, and the command gives an error

#### Scenario: Backup and restore
- **WHEN** the owner writes a backup and restores it into an empty test database
- **THEN** all rows are equal, and the file has no salt

### Requirement: The page works without the store
If the store does not answer, the page SHALL show the marks of the last build and SHALL keep the input of the visitor and send it later.

#### Scenario: Store down
- **WHEN** a visitor places a mark and the store does not answer
- **THEN** the mark shows for that visitor, and the page sends it at the next visit
