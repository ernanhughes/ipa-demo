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
| 7 | Search (intelligent) | Open Search, wait for intelligent search to prepare, compare semantic | "The browser downloads a small embedding model once, then ranks by meaning." |
| 8 | Search (hybrid) | Toggle hybrid | "Hybrid retrieval fuses both rankings by reciprocal rank." |
| 9 | Research | Ask "What are the objectives of open data?" | "Cited research returns verbatim evidence." |
| 10 | Research | Choose **Create research brief** and export Markdown and JSON | "Results leave as portable evidence." |
| 11 | Document | Open a document, inspect passages | "Every passage carries a stable id and quote hash." |
| 12 | Workspace | Import the Ireland example, open the children's brief | "A researcher can continue from verified evidence." |
| 13 | IPA Research Assistant | Show activation or unavailable state and Help Centre | "The assistant explains activation, download progress and alternatives in plain language." |
| 14 | Workspace | Show research context and external AI handoff | "Nothing is sent to an external AI until the researcher chooses to paste it." |
| 15 | AI Bus (if published) | Open the product page | "Distributed through our ordinary static website." |

Do not show browser AI generation unless it actually executes in the browser
used for recording. In the qualification browser it did not: the Prompt API was
exposed and reported *downloadable* (Playwright Chromium) or *unavailable*
(installed Chrome), and the earlier Chromium runtime echoed its input with an
explicit no-model message. The interface shows activation or unavailable
guidance and never presents an echo as an answer.
