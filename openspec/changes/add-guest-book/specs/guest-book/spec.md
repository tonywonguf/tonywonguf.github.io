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
The store SHALL keep only the drawing, the name that the visitor typed and the date. It SHALL NOT keep an IP address or a hash that can be computed again after the day.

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

### Requirement: The page works without the store
If the store does not answer, the page SHALL show the marks of the last build and SHALL keep the input of the visitor and send it later.

#### Scenario: Store down
- **WHEN** a visitor places a mark and the store does not answer
- **THEN** the mark shows for that visitor, and the page sends it at the next visit
