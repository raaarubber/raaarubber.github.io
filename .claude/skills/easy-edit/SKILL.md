---
name: easy-edit
description: Make an HTML page of this website editable in the RAAA Site Editor's "Easy edit" tab by adding data-edit markers. Use when a new .html page is added, when a page shows no fields (or only "General") in Easy edit, or when asked to make text, photos, phone numbers, emails, links or repeating cards on a page editable.
---

# Make a page editable in Easy edit

The RAAA Site Editor (`editor/`) builds its Easy edit forms from `data-edit*` attributes in the HTML. No editor code changes are needed for new pages: add the markers to the page.

How the markers are read and written: `editor/ui/fields.js`. Reference table: `editor/README.md` ("Making a page editable"). A fully marked page to copy patterns from: `index.html`.

## Workflow

1. Read the page and list what the owner would want to change: headings, paragraphs, photos, product names, phone/email/address, prices, list items. Leave out the layout, menus that link to other pages, icons and decorative text.
2. Add the markers (rules below). Change only attributes, plus a `<span>` wrapper where text is mixed with other elements. Don't change the visible content, the classes or the layout.
3. Run the checker and fix every error:
   ```bash
   node .claude/skills/easy-edit/check-markers.js path/to/page.html
   ```
4. Open the page in the editor (`cd editor && npm run dev`) and check the result. Every section appears in the sidebar, and editing a field updates the preview. Then use Raw code to check that nothing else in the file changed.

## Markers

| Attribute | Put it on | Effect |
|---|---|---|
| `data-edit="text"` | an element holding **only text** | One-line text field. Saving replaces the element's whole content with plain text. |
| `data-edit="multiline"` | `p`, `h2`, `li`… with text and `<br>` only | Text area. Line breaks become `<br>`. |
| `data-edit="image"` | `img` | Photo picker plus a "photo description" field (`alt`). Photos go to `assets/`. |
| `data-edit="tel"` / `"email"` / `"url"` | an `<a>` with text only, or a text-only element inside an `<a>` | Edits the text and keeps the link's `href` (`tel:`, `mailto:`, `https://`) in sync. |
| `data-edit="attr:NAME"` | any element | Edits one attribute, e.g. `<meta name="description" data-edit="attr:content">`. |
| `data-label="…"` | every element with `data-edit` / `data-edit-list` | The field label the owner sees. Use plain words ("Phone number", not "tel1"). |
| `data-edit-list="Products"` | the container | Its **direct children** become a list: add (copies the last item), remove and reorder. Add `data-item-label="Product"`. |
| `data-edit-section="About page"` | a page region (`<section>`, `<main>`, a `.page` div) | Sidebar section. Fields outside every section go to "General". |
| `data-edit-route="#/about"` | with `data-edit-section` | URL hash the preview jumps to. Use it only on hash-routed pages like `index.html`. |
| `data-edit-group="Top banner"` | any wrapper inside a section | Box heading that groups the fields under it. |

## Rules (the checker enforces the first five)

- **Text-only elements.** `text`, `tel`, `email` and `url` overwrite everything inside the element, so they must not contain child elements. For mixed content such as `<h1>Rubber <span class="accent">solutions</span></h1>`, mark the inner pieces separately:
  ```html
  <h1><span data-edit="text" data-label="Heading">Rubber</span> <span class="accent" data-edit="text" data-label="Heading highlight">solutions</span></h1>
  ```
  If the text sits next to a sibling element, as in `<a>RAAA RUBBER<small>…</small></a>`, wrap the bare text in a `<span>` and mark that span.
- **`multiline`** may contain only text and `<br>`. Bold, links or spans inside it would be lost.
- **`image`** only on `<img>`. For CSS background images, use `attr:style` or leave them out.
- **Lists can't be nested.** A list needs at least one item: the last one is the template for new items and can't be removed. Put the fields *inside* each item (the item itself can also be a field).
- **`tel` / `email` / `url`** must be on an `<a>` or inside one.
- Every page needs a `<title data-edit="text" data-label="Browser tab title">`. If the page has `<meta name="description">`, mark it with `data-edit="attr:content"`.
- Header and footer: wrap them in `data-edit-group="Header"` / `"Footer"`, with no section, so they show under "General". Pages made with **+ New file** can copy the header and footer from `index.html`. Mark those copies the same way.
- Every page is a separate file. Editing the header in one page does not change the others.
- Serializer side effects: on its first save, the editor writes `&` as `&amp;` and boolean attributes as `attr=""`. Write the HTML that way from the start to keep diffs small.
- Don't mark scripts, JSON-LD or hidden templates, or anything the owner shouldn't change (form actions, analytics IDs).

## Example: a new page

```html
<title data-edit="text" data-label="Browser tab title">Careers | RAAA Rubber</title>
<meta name="description" data-edit="attr:content" data-label="Search engine description" content="…">
…
<main data-edit-section="Careers page">
  <section class="subhero" data-edit-group="Page heading">
    <h1 data-edit="text" data-label="Heading">Join our team</h1>
    <p data-edit="multiline" data-label="Intro">We are hiring…</p>
  </section>
  <div class="grid three" data-edit-list="Open positions" data-item-label="Position">
    <div class="card">
      <h3 data-edit="text" data-label="Job title">Machine operator</h3>
      <p data-edit="multiline" data-label="Details">Shift work…</p>
    </div>
  </div>
  <p>Call <a href="tel:+919876543210" data-edit="tel" data-label="Phone">+91 98765 43210</a></p>
</main>
```
