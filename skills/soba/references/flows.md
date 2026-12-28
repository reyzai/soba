# Add or change a flow

A flow is a list of steps. The board draws each step as an arrow with its action. `flows` in `soba.config.json` names
the file.

```json
[
  {
    "name": "Book a night train",
    "steps": [
      { "from": "dormer/book-cabin--berth-chosen", "action": "Take this berth", "to": "dormer/book-checkout--empty-form" }
    ]
  }
]
```

1. Write one flow for one goal of a person, such as to sign in or to pay. Its name says the goal.
2. Take each ID from `search_board`. When a step needs a state that is not there, add it first with
   [states.md](states.md).
3. Write `action` as what the person does: "Take this berth". Two steps from one state make a branch, such as a payment
   that works and one that is refused.
4. Put the main way first, because the board draws it as the top row. Use two or three words for an action, so that it fits
   between two cards. Give each flow a name of its own, because its address holds the name.
5. The Storybook must publish the file as `flows.json` beside its `index.json`. Its static folders do that.
6. Wait for the build. Done when `search_board` with the name of the flow gives each of its states, and each of these IDs
   is a state of the board.

In a clone of Soba, `bun run verify:flows` finds an ID without a story and a name that stands twice.
