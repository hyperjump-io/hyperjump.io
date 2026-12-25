# Type errors

An example of a type error has a wavy red underline where the error is, with
the message as its title, like a lint rule's example has
([JSON Schema highlighting](highlighting.md#lint-messages-on-rule-pages)).
`plugins/expressive-code-type-errors.js` adds it to a block whose fence has
`error`, which [Code blocks](../authoring/code-blocks.md#type-errors) says
how to write. GitHub ignores the option, so the message is also in the page
as a `text` block.

The error is given by its position. Rejected: the text to underline, or a
regular expression that matches it, which depends on what else is in the
example.

If the position isn't in the code, or starts or ends on a space, or there's
no message, the build fails.

## Known limitations

- Nothing checks that the message in the fence and the one in the `text`
  block are the same.
- An edit to the example that moves the error leaves the underline on the
  wrong code, if the position is still in the code.
- The example isn't type-checked, so nothing checks that the error is real,
  that it's where the underline is, or that the message is TypeScript's.
- In an argument, like a schema passed to `validate`, TypeScript underlines
  the whole argument. The example underlines the keyword that causes it,
  which is what the message is about.
