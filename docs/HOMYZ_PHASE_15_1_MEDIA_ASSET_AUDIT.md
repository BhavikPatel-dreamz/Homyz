# Homyz Phase 15.1 — Media Asset Audit

Date: 2026-12-18

## Method and result

The staging `CmsMediaAsset` table was inspected read-only. Legacy loopback URLs such as `http://127.0.0.1:4001/uploads/...` are normalized at request time to `MEDIA_PUBLIC_BASE_URL=https://media.homyz.co`; no database URL or media record was changed. A HEAD request was then issued for every asset. Only 2 of 34 assets returned HTTP success. The other 32 are recovery candidates.

The `refs` column below is the explicit CMS media-reference count returned by the existing usage model. Information-document hero/section/attachment references were also scanned; the four local Phase 8 files each have one information reference and are present in this checkout. Content JSON contains no additional media-asset IDs.

## Missing external originals — recovery list

| Asset ID | Original file | Stored key | CMS refs |
| --- | --- | --- | ---: |
| `cmw1n7knh000q2jas18jpqpco` | `homyz-logo-dark-v1.svg` | `2026/11/cms_1793768095539_t3w1hi.svg` | 0 |
| `cmw1nekkd001c2jasxxgvl972` | `property.png` | `2026/11/cms_1793768422024_waklom.png` | 0 |
| `cmw1ng90t001v2jasoolpz693` | `exec-e9030ef9-f905-42d2-9f17-f360872f523e.png` | `2026/11/cms_1793768500364_dke8xe.png` | 0 |
| `cmw1nrmyh0000fvasbqj3u85e` | `exec-56381154-7945-472e-a89d-5590a06d8fcc.png` | `2026/11/cms_1793769031631_ylg9al.png` | 0 |
| `cmw1nryfb0005fvashtsqkgh2` | `pexels-artbovich-7745929-200kb.jpg` | `2026/11/cms_1793769046510_kzm6o7.jpg` | 0 |
| `cmw1ns438000afvaso06fayut` | `pexels-kadiravsarr-14750394.jpg` | `2026/11/cms_1793769053809_759pmn.jpg` | 0 |
| `cmw1o10ac000jfvasgwvuv928` | `homyz-logo-dark-v1.svg` | `2026/11/cms_1793769468827_xb8bx8.svg` | 0 |
| `cmw1o1ebg000ofvas7ntt00na` | `homyz-logo-dark-v1.svg` | `2026/11/cms_1793769487003_89d9cs.svg` | 0 |
| `cmw1o1sv9000yfvasxzyjaehj` | `hero-banner.png` | `2026/11/cms_1793769505844_jxgcoq.png` | 0 |
| `cmw1o1yre0013fvasi2bjy0sw` | `hero.png` | `2026/11/cms_1793769513491_a2a9tr.png` | 0 |
| `cmw1o64ic001cfvascrc0xmar` | `homyz-logo-dark-v1.svg` | `2026/11/cms_1793769707586_1grppd.svg` | 0 |
| `cmw1o76i8001jfvasgx2mcazg` | `homyz-mobile-logo-dark-v1.svg` | `2026/11/cms_1793769756829_ldpp0z.svg` | 0 |
| `cmwn2fobt000mozasn6up2bjd` | `aussieactive-1brtlzDq-o8-unsplash.jpg` | `2026/11/cms_1795063457378_2b3wjw.jpg` | 5 |
| `cmwn2fwgg000rozastdhikg5r` | `nguyen-phuc-gia-thoai-ASqMaq9iFiw-unsplash.jpg` | `2026/11/cms_1795063467980_datu36.jpg` | 11 |
| `cmwn2g2oz000wozas0tzmq6ij` | `sirav-talwar-Q3nHyDHeoFo-unsplash.jpg` | `2026/11/cms_1795063476074_nc644j.jpg` | 5 |
| `cmwn2g9t00011ozasteskveij` | `patrick-langwallner-DcEfAfRkgCY-unsplash.jpg` | `2026/11/cms_1795063485293_cseyuk.jpg` | 5 |
| `cmwn2gh370016ozasegy8rewb` | `tuan-nguyen-y1wiqo2awpQ-unsplash.jpg` | `2026/11/cms_1795063494711_ht1ijv.jpg` | 7 |
| `cmwn2lfwy001bozasfgo2b6j9` | `fynn-schmidt-hKwWA1nNKt4-unsplash.jpg` | `2026/11/cms_1795063726472_mu8s69.jpg` | 6 |
| `cmwn2lp1h001gozasn9hhy5h5` | `mathew-schwartz-s87bBFZviAU-unsplash.jpg` | `2026/11/cms_1795063738275_do9bb8.jpg` | 6 |
| `cmwn2lxg8001lozasfsf3p2wr` | `stefan-k-BDopH1gn4VU-unsplash.jpg` | `2026/11/cms_1795063749232_xsb52d.jpg` | 0 |
| `cmwn2m9hc001qozasvvhrv3yt` | `letian-zhang-FbKDxn1_sVA-unsplash.jpg` | `2026/11/cms_1795063764800_fkwz7k.jpg` | 6 |
| `cmwn67qhp00096aasgyeon6qv` | `homyz-mobile-logo-dark-v1.svg` | `2026/11/cms_1795069805522_lc8x7y.svg` | 0 |
| `cmwvqqemh000b19askhbnnzks` | `jennifer-r-sZ9F_XkGJfI-unsplash.jpg` | `2026/11/cms_1795587998275_elkppf.jpg` | 2 |
| `cmwvssmqo001r19ashobniwtr` | long `h1oEen...jpeg` source filename | `2026/11/cms_1795591461346_3nhic3.jpg` | 19 |
| `cmwvvl3k1005019ast62iip0c` | `istockphoto-940162824-1024x1024.jpg` | `2026/11/cms_1795596148780_tys8fp.jpg` | 1 |
| `cmwxctr8x002zo6as4u77qav3` | `roberto-nickson-MA82mPIZeGI-unsplash.jpg` | `2026/11/cms_1795685572340_r0pweq.jpg` | 0 |
| `cmwxd1jhs0034o6asr4ntdswi` | `pexels-didi-lecatompessy-2149441489-33125906.jpg` | `2026/11/cms_1795685935464_mbml9c.jpg` | 0 |
| `cmwxdxvrc0039o6asjhjkvu5k` | `Understanding VIP Loyalty Programs_ Benefits and Implementation.jpg` | `2026/11/cms_1795687444474_dbeim7.jpg` | 0 |

## Local Phase 8 paths

These records failed the external HEAD test because they are relative URLs, but their files exist in this checkout and each is referenced once by the information database:

- `cmxre3yhe0000pfast3w4ip3t` — `/images/information/host-landing-hero.png`
- `cmxre3ylx0001pfassyvgv96i` — `/images/auth-traveler-water.jpg`
- `cmxre3yqf0002pfasejsf23cb` — `/images/home/property.png`
- `cmxre3yuy0003pfasmgob0vjt` — `/images/home/hero.png`

## Safe resolution and blocker

Application-level URL normalization is implemented in `lib/storage/media.ts`, the public information service, and the CMS media service. It fixes stale hostnames without rewriting records. Direct requests to the normalized external URLs still return 404, proving these are missing originals rather than only a hostname problem. Media owners must restore the exact keys/files and regenerate variants where needed. No media record was deleted, archived, replaced, or edited in Phase 15.1.
