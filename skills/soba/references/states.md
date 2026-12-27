# Add a missing state

A page is complete when a reviewer sees on the board everything that its user can see.

1. Read the code of the page. List each branch that draws something else.
2. Compare the list with this table. A page needs a row only when it can come to it.

   | State | Shows |
   | --- | --- |
   | Full | Real amounts of data, with long names and large numbers |
   | Loading | The page before its data |
   | Empty | The first visit, with nothing in the list |
   | One part failed | The rest of the page still works |
   | All failed | The way out: try again, or go back |
   | No access | What a person without the right sees |
   | A form | Empty, with errors, while it sends, and after |

3. Call `search_board` with the name of the page. Cross out each state that is there.
4. Tell the person which states are missing. Add those that they asked for, or all when they asked for a complete page.
5. Write each state as a story in the file that `search_board` names, in the way of the stories beside it: the same
   helpers, the same mocked data, the same way to mock the network. Storybook has its own instructions for agents,
   in the version of the project: run its `storybook` program with `skills write-story`.
6. Build the Storybook and take a screenshot of each new state. Done when each one shows its state and has no error.

Two facts of the board:

- One story is one state. A story that shows many variants side by side is one card that nobody can comment on well.
- The ID comes from the title and the name of the story. A new name gives a new state, and flows and comments that
  name the old one lose it.
