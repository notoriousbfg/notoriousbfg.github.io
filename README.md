## Tim's Blog

The personal website of me, Tim White.

This repo includes a set of Go build tools for authoring new posts and building the site.
### Initials

Blog posts that open with a paragraph of plain text get a decorated initial. The build picks the SVG for the post's first letter from `docs/img/initials`. They were drawn with the `initial-letter` tool:

```
go run . -letter ABCDEFGHIJKLMNOPQRSTUVWXYZ -font fonts/GoudyBookletter1911.ttf -ink '#1B1E21' -paper '#BDBDBD' -o <blog>/docs/img/initials/%c.svg
```
