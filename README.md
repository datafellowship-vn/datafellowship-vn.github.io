# Data Fellowship Vietnam

## Local development

With Hugo and Node.js 24 installed, run `npm ci` and then `npm run dev`.
Run `npm run build` to build the site into `public/`.

## Project structure

- `content/`: published Markdown pages; start new drafts with `hugo new content`.
- `documents/`: place for source documents and Markdown drafts outside the published site.
- `layouts/`: page templates, Markdown render hooks, and partials grouped by purpose.
- `assets/`: styles, scripts, and images processed by Hugo. Styles are grouped into base, shared site UI, homepage, and content pages.
- `static/`: logos and mentor portraits served directly.
- `data/mentors.yaml`: mentor profiles and links.
