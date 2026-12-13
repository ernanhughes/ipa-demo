# Demonstration Video Script

Status: **NOT RECORDED**. This is the planned shot list. No footage exists and
none may be described as recorded.

Target length: 3–4 minutes. Record only actual application interaction.

| Shot | Scene | Action | Narration |
|---|---|---|---|
| 1 | Full IPA Library (Docker, `localhost:5173`) | Open the public library | "The full application: PostgreSQL, ingestion, evaluation and research." |
| 2 | IPA Library admin | Show provider and evaluation pages | "It is the source of the compiled knowledge." |
| 3 | Terminal | `python -m scripts.export_demo --output ...` | "One command compiles an authorised public bundle: 42 documents, 5,790 passages, 5,790 embeddings." |
| 4 | IPA Demo home | Open under `/demos/ipa-library/` | "The compiled edition: a static site with no backend." |
| 5 | Library | Filter by collection and title | "Browsing and filtering run entirely in the browser." |
| 6 | Search (keyword) | Search "open data" | "Keyword ranking over every indexed passage." |
| 7 | Search (semantic) | Enable semantic search, wait for the model, search | "The browser downloads a small embedding model once, then ranks by meaning." |
| 8 | Search (hybrid) | Toggle hybrid | "Hybrid retrieval fuses both rankings by reciprocal rank." |
| 9 | Research | Ask "What are the objectives of open data?" | "Extractive research returns verbatim, cited evidence." |
| 10 | Research | Export Markdown and JSON | "Results leave as portable evidence." |
| 11 | Document | Open a document, inspect passages | "Every passage carries a stable id and quote hash." |
| 12 | Capabilities | Show the capability panel | "The application states exactly what the browser supports. Browser AI is optional and never simulated." |
| 13 | Workspace | Show a saved brief | "The workspace persists locally." |
| 14 | AI Bus (if published) | Open the product page | "Distributed through our ordinary static website." |

Do not show browser AI generation unless it actually executes in the browser
used for recording. In the qualification browser it did not: the Prompt API was
exposed and reported *downloadable*, but the executed output stated that the
on-device model was unavailable and the text was echoed.
