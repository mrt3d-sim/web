# Data safety

- No credentials in any file, prompt, commit or log.
- No internal MRT hosts, internal systems or internal databases. Data only from public https://www.jakartamrt.co.id.
- Never use the Bundaran HI "Tentang Stasiun" description or its Metromini integration (Lebak Bulus content entered by mistake).
- Every UI carries, without scrolling: "Concept/demo — not an official MRT Jakarta product; data simulated." (Indonesian: "Konsep/demo — bukan produk resmi MRT Jakarta; data disimulasikan.")
- Private repo only; no deploy, no hosting.
- Run `bash ../platform/scripts/check-secrets.sh .` before every commit.
