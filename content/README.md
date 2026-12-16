# Content structure

- `writing/articles/` contains the Markdown source for all articles linked from the Writing page.
- `work/` contains the published Work case-study Markdown, with Traditional Chinese companions under `work/zh-Hant/`.
- `portfolio/` contains the published Portfolio case-study Markdown, with Traditional Chinese companions under `portfolio/zh-Hant/`.

Writing metadata, category, and ordering live in `src/data/writingArticles.json`. Use `technical` for implementation and troubleshooting articles, or `reflection` for personal perspectives on software and engineering. Each article's `contentFile` points to its English Markdown source, while `contentFileZh` points to the Traditional Chinese version under `writing/articles/zh-Hant/`. Keep both files' executable examples aligned and the slug in that record aligned with the desired page URL.

Portfolio metadata lives in `src/data/portfolio.js`. Keep project identity, listing metadata, and repository links there; place the full case-study prose in each project's `contentFile` and `contentFileZh`.

Work metadata lives in `src/data/work.js`. Keep listing metadata, status, technology, and featured flags there; place each case study's full English and Traditional Chinese content in its `contentFile` and `contentFileZh`.

Selected former article URLs remain as localized static HTML redirect pages generated from `src/data/posts.json`. The raw Markdown files and their `/posts/*.md` URLs are no longer published. Redirect pages include a canonical link and a visible fallback; they do not use server-side HTTP 301 rewrites.
