---
"@pipelab/providers": minor
"@pipelab/core-node": minor
"@pipelab/shared": minor
---

Discord notifications are now a card instead of plain text: green or red with the workflow and version as its title, the run time, one line per delivery (linked when it has a URL, repeated ones grouped) and the error in a code block. The Discord **Message** is optional and is added to the card; targets saved with the old default message show the card alone. A destination with no name is shown by its provider's label instead of its ID.
