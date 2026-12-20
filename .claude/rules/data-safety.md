# Data safety

- No credentials in any file, prompt, commit or log.
- No internal systems, internal hosts or internal databases. Data only from public https://www.jakartamrt.co.id and https://bisnis.jakartamrt.co.id (decision 127).
- The "Tentang Stasiun" description and its Metromini integration are not used for Bundaran HI.
- Texts and station facts come from `src/content/bundle.json`, published by `cms`; never edit it by hand, and the rules above hold for its content too.
- Every UI carries, without scrolling: "Concept/demo — not an official MRT Jakarta product; data simulated." (Indonesian: "Konsep/demo — bukan produk resmi MRT Jakarta; data disimulasikan.")
- Public repo, and its image is public too.
- Run `bash ../platform/scripts/check-secrets.sh .` before every commit.
