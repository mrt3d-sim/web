# Data safety

- No credentials in any file, prompt, commit or log.
- No internal systems, internal hosts or internal databases. Data only from public https://www.jakartamrt.co.id and https://bisnis.jakartamrt.co.id (decision 127).
- Never use the Bundaran HI "Tentang Stasiun" description or its Metromini integration (Lebak Bulus content entered by mistake).
- Every UI carries, without scrolling: "Concept/demo — not an official MRT Jakarta product; data simulated." (Indonesian: "Konsep/demo — bukan produk resmi MRT Jakarta; data disimulasikan.")
- Public repo; no deploy, no hosting.
- Run `bash ../platform/scripts/check-secrets.sh .` before every commit.
