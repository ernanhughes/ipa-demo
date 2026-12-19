# Customer demonstration guide

A representative journey through the compiled edition at
`/demos/ipa-library/`, with the results actually observed during qualification.
The static edition demonstrates the library and retrieval experience; the full
institutional application adds accounts, deposits, review, administration,
preservation and analytics.

## 1. Arrive at the product page

Open the aibussin.com product page for IPA Library, read the capability and
limitation summary, and choose **Launch Live AI Demo** (or open the local
preview). The static application loads with no sign-in, backend or database.

## 2. Browse institutional collections

Choose **Library**. The collection selector lists the compiled collections;
choosing one filters the document list. In qualification, selecting a
collection showed exactly the documents belonging to it.

## 3. Discover a document and search

Choose **Search** and try these real queries:

| Query | Mode | Observed top documents (ids) |
|---|---|---|
| `open data strategy` | keyword | 46, 45, 78, 64, 98 |
| `open data strategy` | semantic | 78, 46, 45, 64, 50 |
| `how should public bodies buy goods and services` | keyword | 93, 38, 97, 64, 90 … 94 at position 10 |
| `how should public bodies buy goods and services` | semantic | 93, 41, 94, 96, 81 |

Search defaults to **Hybrid**: keyword results appear immediately while
intelligent search prepares the small embedding model in the browser. The
paraphrase example is the clearest demonstration: semantic retrieval surfaces
the second procurement guideline at position 3 while keyword ranking places it
at position 10. If the model cannot load, **Intelligent search unavailable -
keyword search remains available** is shown and keyword results keep working.

## 4. Create a cited research brief

Choose **Research** and ask *"What are the objectives of open data?"* then
**Create research brief**. The brief groups verbatim evidence by document with
passage references and states its limitations. It is deterministic and does not
require a language model; when no passage supports the question it says so
instead of inventing an answer.

## 5. Inspect evidence and citations

Open a document from the brief. The document page shows metadata, the scholarly
record, citation exports (BibTeX, RIS, CSL JSON, JSON-LD, Dublin Core, DataCite
XML when complete) and the indexed passages with page/section provenance.

## 6. Navigate to source material

Extracted passages preserve page and section references. Where a public source
URL exists, **View source · Page N** opens the original at the cited page. The
compiled edition does not distribute originals by default and says so when no
source is available.

## 7. Import the Ireland research workspace

Choose **Workspace**. Download the Ireland digital and AI policy workspace (or
use the supplied file), choose **Import workspace**, review the four briefs in
the preview, then choose **Import as new workspace**. Open the children's AI
literacy brief to see verified quotations, page links, researcher annotations,
working interpretations, open questions and a proposed outline. **Merge and
skip duplicate IDs** and **Import as new workspace** preserve parallel copies;
**Copy to Research Projects** creates an independent working project.

## 8. Use the IPA Research Assistant

Open **IPA Research Assistant** (from the header or **Ask about this brief** on
the children's brief).

1. The header status shows **AI setup required**, **Preparing AI**,
   **AI available**, **AI ready** or **AI unavailable**.
2. If the browser needs a model download, one **Enable AI Assistant** button
   explains the one-time download; progress is shown only when the browser
   reports it. If the model is already available it initialises automatically.
3. If built-in AI is unsupported or unavailable, the page explains why and
   offers Search, cited briefs, Research Projects and Workspace handoff instead.
4. Once ready, review the selected verified excerpts, ask a question such as
   *"Which actions address children directly?"*, and expand citations to see the
   exact quoted words. Findings are separated from interpretations and
   proposals. Conversations are held in memory, never change the workspace and
   are never sent to a cloud service.
5. If the browser repeats the question (an echo/stub implementation) or returns
   unverifiable citations, the output is withheld and alternatives are offered.
6. **Setup help** and **Troubleshoot setup** link to the Help Centre guide at
   `/help/assistant`, including privacy, compatibility, troubleshooting,
   administrator/developer diagnostics and external AI alternatives.
7. **End conversation** clears the conversation. **Advanced Diagnostics** keeps
   the capability check, explicit session controls, diagnostic prompt and
   troubleshooting report out of the primary experience.

Observed qualification limitation: in Playwright Chromium the Prompt API
reported `downloadable` (activation screen shown; no unattended download), and
in Chrome 158 headless it reported `unavailable`. No genuine model inference was
observed, so the guide does not claim a generated answer. The activation and
answer-checking behaviours were qualified with simulated API states, and a
retained Chromium echo output is rejected. See
[BROWSER_AI_QUALIFICATION.md](BROWSER_AI_QUALIFICATION.md).

## 9. Export research outputs

On the Research page, **Save to workspace**, then export Markdown or JSON, or
export the whole workspace from **Workspace**. In Workspace, **Review context**,
**Copy research context**, **Export research context**, **Copy research prompt**
and **Open ChatGPT ↗** provide explicit external AI handoff: opening ChatGPT
sends nothing until you paste and submit.

## 10. What requires the full institutional application

Sign-in and accounts, deposits and review, group permissions, administration,
preservation verification and institutional analytics. These are demonstrated
in the IPA Library application, not in the static edition.

## Honest AI statement

- Intelligent search runs live in the browser and was evaluated (see
  `BROWSER_AI_QUALIFICATION.md`).
- Genuine browser-managed generative AI was not observed in the qualification
  browser and is not claimed as operational. The activation experience, honest
  failure/echo handling, citation validation and alternatives are implemented
  and qualified.
- Deterministic cited research is fully available without AI.
