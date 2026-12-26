# Code blocks

The site styles some code blocks beyond normal syntax highlighting. Each
style comes from the block's language or from options in its fence. GitHub
ignores the options, so the Markdown still renders there.

## JSON schemas

The site highlights a `json` block as a schema when it has a `$schema`
property. Keywords stand out from property names that aren't keywords.

For a schema without `$schema`, put the dialect that it's loaded with in
the fence:

````md
```json dialect=https://json-schema.org/draft/2020-12/schema
{ "type": "string" }
```
````

In a `javascript` or `typescript` block, the site highlights each object
literal that has a `$schema` property the same way.

## References in JSON

Put a JRef document in a `jref` block. The site highlights it as JSON, and
each reference looks like a `$ref` that replaces its schema, underlined as
a link. GitHub shows the block without colors.

## Type errors

To underline a type error in red, like an editor does, put its position
and message in the fence as `error`. The message is the underline's tooltip.
GitHub doesn't show it, so put it in a `text` block after the example too:

````md
```typescript error="1:32-1:41 Type 'string' is not assignable to type 'number'."
const name = { type: "string", minLength: "1" } satisfies Draft202012Schema;
```

```text
Type 'string' is not assignable to type 'number'.
```
````

The position is `line:column-line:column`, like the linter prints. Lines and
columns start at 1, and the end is the column after the last character.
Underline the keyword that causes the error. When you edit the example,
update the position.

## Highlighted lines

To point out the line that matters in a long example, put its number in
braces in the fence. Lines start at 1, and `{2,5-7}` highlights several:

````md
```json {3}
{
  "type": "object",
  "required": ["name"]
}
```
````

GitHub doesn't show the highlight, so say what to look for in the text too.
When you edit the example, update the number.

## Wrapping

Code blocks don't wrap. A line that's too long scrolls. Don't add `wrap`
to a fence.

For how highlighting works, see
[JSON Schema highlighting](../components/highlighting.md).
