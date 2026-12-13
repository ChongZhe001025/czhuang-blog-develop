# Personal Blog — Content and Publishing Instructions

This repository contains the source for a public website. A tracked file can be visible to anyone even when it is not linked from a page, excluded from the build, or described as a draft. Treat every addition and change here as public disclosure.

## 1. Content Roles

Follow the existing taxonomy documented in `README.md` and `content/README.md`:

- `content/writing/articles/` holds technical articles and engineering reflections listed by `src/data/writingArticles.json`.
- `content/work/` holds public work case studies and their Traditional Chinese companions.
- `content/portfolio/` holds personal projects and their Traditional Chinese companions.
- Existing archive and draft locations have their documented build behavior; their contents are still part of this public repository.

Do not create duplicate content categories or change Gatsby architecture to fit an article. Keep the Blog as the source of truth for approved public prose and site metadata.

## 2. Article Quality

Before drafting or materially revising an article:

- Identify one core reader question and one main thesis.
- Explain the technical mechanism, context, assumptions, constraints, and applicable conditions.
- Include relevant counterarguments, alternatives, and failure modes.
- Support technical claims with verifiable sources, reproducible evidence, or clearly attributed experience.
- Separate observed outcomes from expected benefits and hypotheses.
- Define scope and out-of-scope topics to keep the article focused.
- End with a useful reader takeaway grounded in the evidence.

Avoid generic best-practice lists, unexplained terminology, unsupported causal claims, invented metrics, inflated ownership, and claims that imply a design target was fully deployed when the available evidence says otherwise.

## 3. Evidence and Research

- Prefer official vendor documentation, standards, primary research, or reproducible experiments for technical claims.
- For changing product behavior, record relevant product versions and source links in the working material.
- Distinguish documentation, observed experiment results, and personal recollection.
- Do not claim research, tests, or validation that were not performed.
- Keep product- or service-specific conclusions scoped. Similar names or broad concepts do not establish equivalent behavior across providers.

## 4. Bilingual Content

For new Writing, Work, and Portfolio content, follow the existing English and Traditional Chinese companion-file conventions described in `README.md`.

- Keep facts, scope, status, caveats, and evidence consistent across languages.
- Preserve code, commands, identifiers, URLs, and executable examples unless localization is technically necessary.
- Translate prose naturally; do not translate established product names or alter executable examples.
- Update the appropriate metadata and UI translations when adding a listed Writing article.

## 5. Public Disclosure and Approval

- Never add credentials, customer identities, confidential company details, internal resource identifiers, restricted source code, private diagrams, or unauthorized incident information.
- Information from private notes may be used only after it has been generalized, checked for disclosure risk, and approved by the owner for public use.
- Anonymization does not itself grant disclosure permission. Do not copy private research notes or interviews wholesale.
- Unapproved private drafts belong in a private workspace. A draft kept in this public repository must already meet the public-disclosure standard, even if the site does not render it.
- Obtain explicit human approval of the complete content before it is published. Do not deploy, commit, or push without user authorization.

## 6. Preserve the Site

- Read the relevant content, metadata, and translation files before editing.
- Preserve existing URL slugs, routes, metadata contracts, and bilingual structure unless explicitly asked to change them.
- Keep generated directories such as `public/` and `.cache/` out of manual edits.
- Do not modify Gatsby architecture, dependencies, GitHub Actions, deployment settings, or site behavior for an editorial task unless explicitly requested.
- Avoid broad rewrites. Make the smallest coherent content change and summarize its effect and any evidence gaps.
