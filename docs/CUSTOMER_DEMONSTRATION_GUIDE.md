# Customer demonstration guide

A representative journey through the compiled edition at
`/demos/ipa-library/`, with the results actually observed during qualification.
The static edition demonstrates the library and retrieval experience; the full
institutional application adds accounts, deposits, review, administration,
preservation and analytics.

## 1. Arrive at the product page

Open the aibussin.com product page for IPA Library, read the capability and
limitation summary, and choose **Launch Live AI Demo**. The static application
loads with no sign-in, backend or database.

## 2. Browse institutional collections

Choose **Library**. The collection selector lists the compiled collections;
choosing one filters the document list. In qualification, selecting a
collection showed exactly the documents belonging to it.

## 3. Discover a document through search

Choose **Search** and try these real queries:

| Query | Mode | Observed top documents (ids) |
|---|---|---|
| `open data strategy` | keyword | 46, 45, 78, 64, 98 |
| `open data strategy` | semantic | 78, 46, 45, 64, 50 |
| `how should public bodies buy goods and services` | keyword | 93, 38, 97, 64, 90 … 94 at position 10 |
| `how should public bodies buy goods and services` | semantic | 93, 41, 94, 96, 81 |

The paraphrase example is the clearest demonstration: semantic retrieval
surfaces the second procurement guideline at position 3 while keyword ranking
buries it at position 10.

To enable semantic search, choose **Enable semantic search**. The browser
downloads the small embedding model once (cached afterwards); keyword search
works immediately without it. If the download is blocked, the application
shows the failure and keyword search keeps working.

## 4. Ask a natural-language research question

Choose **Research** and ask *"What are the objectives of open data?"* then
**Run extractive research**. The brief groups verbatim evidence by document
with passage references and states its limitations. It is deterministic and
does not require a language model; when no passage supports the question it
says so instead of inventing an answer.

## 5. Inspect evidence and citations

Open a document from the brief. The document page shows metadata, the scholarly
record, citation exports (BibTeX, RIS, CSL JSON, JSON-LD, Dublin Core, DataCite
XML when complete) and the indexed passages with page/section provenance.

## 6. Navigate to source material

Extracted passages preserve page and section references. In the full
application the reader can open the preserved original at the cited page; the
compiled edition does not distribute originals by default and says so.

## 7. Export the research outputs

On the Research page, **Save to workspace**, then export Markdown or JSON, or
export the whole workspace from **Workspace**. Everything stays in the browser.

## 8. What requires the full institutional application

Sign-in and accounts, deposits and review, group permissions, administration,
preservation verification and institutional analytics. These are demonstrated
in the IPA Library application, not in the static edition.

## Honest AI statement

- Semantic retrieval runs live in the browser and was evaluated (see
  `BROWSER_AI_QUALIFICATION.md`).
- Generative browser AI is offered only where the browser provides a real
  on-device model. In the qualification browser the API existed but the model
  did not, and the application said so instead of pretending.
- Extractive research is deterministic and fully available.
