# Red default branches (2026-12-28 13:29 UTC)

68 fixed, 8 still red.

## Fixed

| Repository | Was failing | Red since | Fixed | Pull request |
|---|---|---|---|---|
| flisk-sh/fliskos | Mac app (cancelled) | 2026-12-28 12:36 | 2026-12-28 13:29 | https://github.com/flisk-sh/fliskos/pull/272 |
| flisk-sh/login | Trace group c334d0697ef37563: login /page error, 19 events, first 2026-12-26T18:47Z, last 2026-12-27T18:36Z, commit unknown. The error text is in flisk-sh/.github-private, branch trace-notes, trace-notes.json; do not copy it into a public place. | 2026-12-27 22:26 | 2026-12-28 13:29 | https://github.com/flisk-sh/login/pull/116 |
| flisk-sh/voto | Trace group 34ad42ad93db4e40: voto /page error, 2 events, first 2026-12-27T18:36Z, last 2026-12-27T18:36Z, commit unknown. The error text is in flisk-sh/.github-private, branch trace-notes, trace-notes.json; do not copy it into a public place. | 2026-12-27 22:26 | 2026-12-28 13:29 | https://github.com/flisk-sh/voto/pull/55 |
| flisk-sh/ranker | Trace group abc3df1e50b1a683: ranker /api/submit error, 1 events, first 2026-12-28T00:58Z, last 2026-12-28T00:58Z, commit unknown. The error text is in flisk-sh/.github-private, branch trace-notes, trace-notes.json; do not copy it into a public place. Our own code threw it. | 2026-12-28 07:32 | 2026-12-28 13:29 | https://github.com/flisk-sh/ranker/pull/202 |
| flisk-sh/jobs | Trace group abbbe44b042cc710: jobs /mcp error, 1 events, first 2026-12-28T04:25Z, last 2026-12-28T04:25Z, commit unknown. The error text is in flisk-sh/.github-private, branch trace-notes, trace-notes.json; do not copy it into a public place., Trace group 615f86e97fd00aab: jobs /mcp error, 1 events, first 2026-12-28T00:58Z, last 2026-12-28T00:58Z, commit unknown. The error text is in flisk-sh/.github-private, branch trace-notes, trace-notes.json; do not copy it into a public place. | 2026-12-28 07:32 | 2026-12-28 13:29 | https://github.com/flisk-sh/jobs/pull/141 |
| flisk-sh/website | deploy / Deploy | 2026-12-28 05:22 | 2026-12-28 12:22 | https://github.com/flisk-sh/website/pull/424 |
| flisk-sh/partners | Live site https://partners.flisk.si/: needs a new sitemap.xml, and GEL cannot place it by rule (the wrangler file at the root serves partners.flisk.si, ads.flisk.si): serve /sitemap.xml with the pages that answer 200 and may be indexed, and name it in robots.txt | 2026-12-27 23:22 | 2026-12-28 11:25 | https://github.com/flisk-sh/partners/pull/85 |
| flisk-sh/flisk-example | 🧪 Flisk end-to-end smoke test | 2026-12-28 02:24 | 2026-12-28 09:36 | https://github.com/flisk-sh/flisk-example/pull/89 |
| flisk-sh/chat | Trace group f0b9f9545b4ad05b: chat /api/run unexpected, 1 events, first 2026-12-28T00:11Z, last 2026-12-28T00:11Z, commit 818109a. The error text is in flisk-sh/.github-private, branch trace-notes, trace-notes.json; do not copy it into a public place., Trace group 6c38d96dfec4e38a: chat /api/run unexpected, 1 events, first 2026-12-28T00:11Z, last 2026-12-28T00:11Z, commit 818109a. The error text is in flisk-sh/.github-private, branch trace-notes, trace-notes.json; do not copy it into a public place. | 2026-12-28 01:22 | 2026-12-28 07:32 | https://github.com/flisk-sh/chat/pull/1248 |
| flisk-sh/code | Live site https://getcode.flisk.si/: sends visitors to https://code.flisk.si with 302, a temporary redirect: answer 301 or 308 | 2026-12-27 15:33 | 2026-12-28 04:41 | https://github.com/flisk-sh/code/pull/705 |
| flisk-sh/platform | publish | 2026-12-27 15:33 | 2026-12-28 03:25 | https://github.com/flisk-sh/platform/pull/121 |
| flisk-sh/compose-index | deploy / Deploy | 2026-12-27 19:14 | 2026-12-27 23:22 | https://github.com/flisk-sh/compose-index/pull/2 |
| flisk-sh/demos | SonarCloud Code Analysis (cancelled) | 2026-12-27 17:36 | 2026-12-27 20:22 | https://github.com/flisk-sh/demos/pull/63 |
| flisk-sh/flisk-inference | Trace group d539537f222ef0d5: inference /v<n>/chat/completions error, 139 events, first 2026-12-22T21:37Z, last 2026-12-27T03:09Z, commit unknown. The error text is in flisk-sh/.github-private, branch trace-notes, trace-notes.json; do not copy it into a public place. | 2026-12-24 19:24 | 2026-12-27 19:14 | https://github.com/flisk-sh/flisk-inference/pull/266 |
| flisk-sh/ads | partner-path | 2026-12-27 17:36 | 2026-12-27 19:14 | https://github.com/flisk-sh/ads/pull/72 |
| flisk-sh/translate | Trace group 372eff09504b392c: translate /api/translate error, 2 events, first 2026-12-26T18:47Z, last 2026-12-26T18:47Z, commit unknown. The error text is in flisk-sh/.github-private, branch trace-notes, trace-notes.json; do not copy it into a public place. | 2026-12-24 19:24 | 2026-12-27 14:05 | https://github.com/flisk-sh/translate/pull/62 |
| flisk-sh/flisk-tools | Trace group bb879a21700515ac: tools /api/count error, 1 events, first 2026-12-26T18:47Z, last 2026-12-26T18:47Z, commit unknown. The error text is in flisk-sh/.github-private, branch trace-notes, trace-notes.json; do not copy it into a public place. | 2026-12-26 22:30 | 2026-12-27 13:26 | https://github.com/flisk-sh/flisk-tools/pull/184 |
| flisk-sh/run-my-agents | Trace group ab3da1b920857685: run-my-agents /api/count error, 1 events, first 2026-12-26T18:47Z, last 2026-12-26T18:47Z, commit unknown. The error text is in flisk-sh/.github-private, branch trace-notes, trace-notes.json; do not copy it into a public place. | 2026-12-26 22:30 | 2026-12-27 13:26 | https://github.com/flisk-sh/run-my-agents/pull/555 |
| flisk-sh/fleet | Trace group 801b13a0195f9c28: fleet /api/count error, 1 events, first 2026-12-26T18:47Z, last 2026-12-26T18:47Z, commit unknown. The error text is in flisk-sh/.github-private, branch trace-notes, trace-notes.json; do not copy it into a public place. | 2026-12-26 22:30 | 2026-12-27 13:26 | https://github.com/flisk-sh/fleet/pull/312 |
| flisk-sh/readme-score | Trace group 7f852b11c6bfea9d: readme-score /api/count error, 1 events, first 2026-12-26T18:47Z, last 2026-12-26T18:47Z, commit unknown. The error text is in flisk-sh/.github-private, branch trace-notes, trace-notes.json; do not copy it into a public place. | 2026-12-26 22:30 | 2026-12-27 13:26 | https://github.com/flisk-sh/readme-score/pull/186 |
| flisk-sh/learn | Trace group 78801d1f8a8583c4: learn /api error, 9 events, first 2026-12-26T22:26Z, last 2026-12-27T00:18Z, commit 34a9de0. The error text is in flisk-sh/.github-private, branch trace-notes, trace-notes.json; do not copy it into a public place., Trace group 6288076bc7fdee9f: learn /api/badges error, 9 events, first 2026-12-26T21:46Z, last 2026-12-26T21:46Z, commit unknown. The error text is in flisk-sh/.github-private, branch trace-notes, trace-notes.json; do not copy it into a public place., Trace group 5ab9ec07df56145c: learn /api/certificate error, 3 events, first 2026-12-26T19:22Z, last 2026-12-26T23:49Z, commit 34a9de0. The error text is in flisk-sh/.github-private, branch trace-notes, trace-notes.json; do not copy it into a public place., Trace group 691558c3e36dd7b6: learn /api/exam/count error, 1 events, first 2026-12-26T20:41Z, last 2026-12-26T20:41Z, commit 34a9de0. The error text is in flisk-sh/.github-private, branch trace-notes, trace-notes.json; do not copy it into a public place., Trace group 85893b39ccf22a87: learn /api/exam error, 1 events, first 2026-12-26T18:47Z, last 2026-12-26T18:47Z, commit unknown. The error text is in flisk-sh/.github-private, branch trace-notes, trace-notes.json; do not copy it into a public place. | 2026-12-26 13:29 | 2026-12-27 13:26 | https://github.com/flisk-sh/learn/pull/237 |
| flisk-sh/business | Trace group 3c3132636a1086b9: business /api/sites error, 9 events, first 2026-12-26T20:07Z, last 2026-12-26T23:50Z, commit 7b05c27. The error text is in flisk-sh/.github-private, branch trace-notes, trace-notes.json; do not copy it into a public place. | 2026-12-26 22:30 | 2026-12-27 13:26 | https://github.com/flisk-sh/business/pull/28 |
| flisk-sh/citable | Trace group 04e5c5e4a4edf7f6: citable /mcp error, 16 events, first 2026-12-26T16:23Z, last 2026-12-26T21:46Z, commit unknown. The error text is in flisk-sh/.github-private, branch trace-notes, trace-notes.json; do not copy it into a public place. | 2026-12-26 19:24 | 2026-12-27 13:26 | https://github.com/flisk-sh/citable/pull/180 |
| flisk-sh/link-preview | Trace group d4dd2b75a992e027: link-preview /api/count error, 1 events, first 2026-12-26T18:47Z, last 2026-12-26T18:47Z, commit unknown. The error text is in flisk-sh/.github-private, branch trace-notes, trace-notes.json; do not copy it into a public place. | 2026-12-26 22:30 | 2026-12-27 13:26 | https://github.com/flisk-sh/link-preview/pull/45 |
| flisk-sh/flisk-ecommerce-example | CI passed, storefront-build (cancelled) | 2026-12-27 08:34 | 2026-12-27 09:24 | https://github.com/flisk-sh/flisk-ecommerce-example/pull/82 |
| flisk-sh/maps | Trace group ec7a715b5f2b4795: maps /api/count error, 2 events, first 2026-12-26T16:23Z, last 2026-12-26T18:47Z, commit unknown. The error text is in flisk-sh/.github-private, branch trace-notes, trace-notes.json; do not copy it into a public place. | 2026-12-26 19:24 | 2026-12-27 07:32 | https://github.com/flisk-sh/maps/pull/105 |
| flisk-sh/flisk-saas-starter | 🚀 Flisk end-to-end smoke test (pinned) | 2026-12-26 14:30 | 2026-12-27 03:26 | https://github.com/flisk-sh/flisk-saas-starter/pull/137 |
| flisk-sh/vercel-store | codeql / Analyze (javascript-typescript) (cancelled) | 2026-12-26 23:32 | 2026-12-27 03:26 | https://github.com/flisk-sh/vercel-store/pull/40 |
| flisk-sh/badges | build | 2026-12-26 22:30 | 2026-12-27 02:27 | https://github.com/flisk-sh/badges/pull/62 |
| flisk-sh/analytics | Trace group c5df8ca5f020ed48: analytics /api/trends error, 40 events, first 2026-12-26T05:50Z, last 2026-12-26T05:50Z, commit unknown. The error text is in flisk-sh/.github-private, branch trace-notes, trace-notes.json; do not copy it into a public place. | 2026-12-26 06:36 | 2026-12-27 01:35 | https://github.com/flisk-sh/analytics/pull/286 |
| flisk-sh/sdd | smoke-install (macos-latest) (cancelled) | 2026-12-26 13:29 | 2026-12-26 20:27 | https://github.com/flisk-sh/sdd/pull/14 |
| flisk-sh/skill-news | Live site https://skills.flisk.si/: needs a new sitemap.xml, and GEL cannot place it by rule (no wrangler file at the root): serve /sitemap.xml with the pages that answer 200 and may be indexed, and name it in robots.txt | 2026-12-26 01:28 | 2026-12-26 20:27 | https://github.com/flisk-sh/skill-news/pull/43 |
| flisk-sh/cilytics | Live site https://cilytics.flisk.si/: needs a new sitemap.xml, and GEL cannot place it by rule (no wrangler file at the root): serve /sitemap.xml with the pages that answer 200 and may be indexed, and name it in robots.txt | 2026-12-26 01:28 | 2026-12-26 20:27 | https://github.com/flisk-sh/cilytics/pull/105 |
| flisk-sh/connectors | Live site https://connectors.flisk.si/: needs a new sitemap.xml, and GEL cannot place it by rule (no wrangler file at the root): serve /sitemap.xml with the pages that answer 200 and may be indexed, and name it in robots.txt | 2026-12-26 01:28 | 2026-12-26 19:24 | https://github.com/flisk-sh/connectors/pull/448 |
| flisk-sh/founder | Live site https://founder.flisk.si/: needs a new sitemap.xml, and GEL cannot place it by rule (the wrangler file at the root serves founder.flisk.si, app.flisk.si): serve /sitemap.xml with the pages that answer 200 and may be indexed, and name it in robots.txt | 2026-12-26 01:28 | 2026-12-26 19:24 | https://github.com/flisk-sh/founder/pull/217 |
| flisk-sh/flisk-cli | Live site https://build.flisk.si/: needs a new sitemap.xml, and GEL cannot place it by rule (no wrangler file at the root): serve /sitemap.xml with the pages that answer 200 and may be indexed, and name it in robots.txt, Live site https://mcp.flisk.sh/: needs a new sitemap.xml, and GEL cannot place it by rule (no wrangler file at the root): serve /sitemap.xml with the pages that answer 200 and may be indexed, and name it in robots.txt | 2026-12-26 01:28 | 2026-12-26 19:24 | https://github.com/flisk-sh/flisk-cli/pull/1417 |
| flisk-sh/grow | Trace group 4931206835756e21: grow /api error, 10 events, first 2026-12-17T22:32Z, last 2026-12-26T01:51Z, commit unknown. The error text is in flisk-sh/.github-private, branch trace-notes, trace-notes.json; do not copy it into a public place. | 2026-12-26 06:36 | 2026-12-26 19:24 | https://github.com/flisk-sh/grow/pull/288 |
| flisk-sh/ship | Live site https://ship.flisk.si/: needs a new sitemap.xml, and GEL cannot place it by rule (assets run_worker_first takes every path: the Worker would have to serve the file): serve /sitemap.xml with the pages that answer 200 and may be indexed, and name it in robots.txt | 2026-12-26 01:28 | 2026-12-26 19:24 | https://github.com/flisk-sh/ship/pull/138 |
| flisk-sh/trends | gel / GEL guards | 2026-12-26 01:28 | 2026-12-26 18:23 | https://github.com/flisk-sh/trends/pull/8 |
| flisk-sh/flisk-user-management | 🩺 Flisk doctor | 2026-12-26 13:29 | 2026-12-26 14:30 | https://github.com/flisk-sh/flisk-user-management/pull/60 |
| flisk-sh/gardener | Check | 2026-12-25 23:34 | 2026-12-26 13:29 | https://github.com/flisk-sh/gardener/pull/89 |
| flisk-sh/flisk-skills | validate | 2026-12-26 00:24 | 2026-12-26 01:28 | https://github.com/flisk-sh/flisk-skills/pull/88 |
| flisk-sh/videos | deploy / Deploy, Test | 2026-12-25 21:30 | 2026-12-26 00:24 | https://github.com/flisk-sh/videos/pull/79 |
| flisk-sh/flisk-export | publish | 2026-12-25 20:29 | 2026-12-26 00:24 | https://github.com/flisk-sh/flisk-export/pull/109 |
| flisk-sh/releases | notify | 2026-12-25 00:17 | 2026-12-25 16:25 | https://github.com/flisk-sh/releases/pull/46 |
| flisk-sh/secrets | rotate | 2026-12-25 02:24 | 2026-12-25 09:34 | https://github.com/flisk-sh/secrets/pull/149 |
| flisk-sh/browser | mac (cancelled) | 2026-12-24 22:16 | 2026-12-25 09:34 | https://github.com/flisk-sh/browser/pull/305 |
| flisk-sh/flisk-template-analog | Dependabot | 2026-12-24 23:23 | 2026-12-25 00:17 | https://github.com/flisk-sh/flisk-template-analog/pull/49 |
| flisk-sh/flisk-docker-compose-example | 🐳 Docker Compose project setup E2E | 2026-12-24 00:22 | 2026-12-24 01:35 | https://github.com/flisk-sh/flisk-docker-compose-example/pull/67 |
| flisk-sh/create-microservices | Test | 2026-12-24 00:22 | 2026-12-24 01:35 | https://github.com/flisk-sh/create-microservices/pull/49 |
| flisk-sh/scoop-bucket | publish | 2026-12-21 20:42 | 2026-12-23 23:29 | https://github.com/flisk-sh/scoop-bucket/pull/35 |
| flisk-sh/live-preview | first-run | 2026-12-23 13:23 | 2026-12-23 23:29 | https://github.com/flisk-sh/live-preview/pull/52 |
| flisk-sh/flisk-demo-animation | deploy | 2026-12-23 19:30 | 2026-12-23 23:29 | https://github.com/flisk-sh/flisk-demo-animation/pull/47 |
| flisk-sh/control | Tests and app build (cancelled) | 2026-12-23 01:35 | 2026-12-23 22:24 | https://github.com/flisk-sh/control/pull/32 |
| flisk-sh/account | test, deploy / Deploy | 2026-12-23 19:30 | 2026-12-23 22:24 | https://github.com/flisk-sh/account/pull/36 |
| flisk-sh/flisk-labs | build | 2026-12-23 20:23 | 2026-12-23 22:24 | https://github.com/flisk-sh/flisk-labs/pull/112 |
| flisk-sh/traces | gel / GEL guards | 2026-12-23 19:30 | 2026-12-23 21:23 | https://github.com/flisk-sh/traces/pull/80 |
| flisk-sh/flisk-auth-queue-email-example | Dependabot | 2026-12-23 00:32 | 2026-12-23 20:23 | https://github.com/flisk-sh/flisk-auth-queue-email-example/pull/23 |
| flisk-sh/portal-template | gel / GEL guards | 2026-12-22 13:41 | 2026-12-22 16:16 | https://github.com/flisk-sh/portal-template/pull/5 |
| flisk-sh/console | deploy / Deploy | 2026-12-22 08:03 | 2026-12-22 11:23 | - |
| flisk-sh/studio | deploy / Deploy, test | 2026-12-21 16:24 | 2026-12-21 17:31 | https://github.com/flisk-sh/studio/pull/83 |
| flisk-sh/host | SonarCloud Code Analysis | 2026-12-20 22:15 | 2026-12-21 12:28 | https://github.com/flisk-sh/host/pull/169 |
| flisk-sh/md2html | Dependabot | 2026-12-21 01:08 | 2026-12-21 07:28 | https://github.com/flisk-sh/md2html/pull/39 |
| flisk-sh/failedci2claude | SonarCloud Code Analysis | 2026-12-20 22:15 | 2026-12-21 01:08 | https://github.com/flisk-sh/failedci2claude/pull/30 |
| flisk-sh/flisk-cli-extensions | release | 2026-12-20 22:15 | 2026-12-21 00:40 | https://github.com/flisk-sh/flisk-cli-extensions/pull/13 |
| flisk-sh/flisk-template-launch | Dependabot | 2026-12-20 22:15 | 2026-12-21 00:40 | https://github.com/flisk-sh/flisk-template-launch/pull/30 |
| flisk-sh/flisk-marketplaces | SonarCloud Code Analysis | 2026-12-20 22:15 | 2026-12-21 00:40 | https://github.com/flisk-sh/flisk-marketplaces/pull/95 |
| flisk-sh/flisk-model | gel / GEL guards | 2026-12-20 22:15 | 2026-12-21 00:40 | https://github.com/flisk-sh/flisk-model/pull/60 |

## Still red

| Repository | Failing | Red since |
|---|---|---|
| flisk-sh/gel | selftest | 2026-12-22 13:41 |
| flisk-sh/flisk-service-definitions | SonarCloud Code Analysis | 2026-12-27 15:33 |
| flisk-sh/cogito | Live site https://cogito.flisk.si/: the front page has no Flisk header: add the script https://flisk.si/assets/bar.js to it, or write gel:no-site-chrome and the reason in the page | 2026-12-27 22:26 |
| flisk-sh/search | Trace group 963028b531385557: search /mcp error, 120 events, first 2026-12-27T18:36Z, last 2026-12-28T10:19Z, commit unknown. The error text is in flisk-sh/.github-private, branch trace-notes, trace-notes.json; do not copy it into a public place., Trace group 722261f878c8f693: search /api/search error, 1 events, first 2026-12-28T11:45Z, last 2026-12-28T11:45Z, commit unknown. The error text is in flisk-sh/.github-private, branch trace-notes, trace-notes.json; do not copy it into a public place. | 2026-12-27 22:26 |
| flisk-sh/pages | Live site https://publish.flisk.si/: sends visitors to https://pages.flisk.si with 302, a temporary redirect: answer 301 or 308 | 2026-12-27 23:22 |
| flisk-sh/flisk.si | Live sites with the menu of assets/side.js, all 3 of them, side menu: "API keys" is lit, and another page is open (wide, empty and 1 more), Live sites with the menu of assets/side.js, all 3 of them, side menu: there is no side menu (phone, empty) | 2026-12-28 06:25 |
| flisk-sh/bot | Trace group fbf7bb6a4e2ca5cf: bot /agent-mail error, 5 events, first 2026-12-26T12:31Z, last 2026-12-28T10:22Z, commit unknown. The error text is in flisk-sh/.github-private, branch trace-notes, trace-notes.json; do not copy it into a public place. | 2026-12-28 07:32 |
| flisk-sh/homebrew-tap | test (macos-latest) (cancelled) | 2026-12-28 11:25 |
## Kinds of mistakes

What the merged fixes of the last 90 days say about themselves ([why](https://github.com/flisk-sh/gel/blob/main/docs/adr/0106-a-mistake-seen-twice-goes-on-the-fix-list.md)).

| Kind | Fixes | Repositories | Kept away by |
|---|---|---|---|
| unknown-address-without-page | 2 | flisk-sh/partners, flisk-sh/pin-check | test test/pages.test.js |
| checked-from-another-machine-than-the-one-that-runs-it | 1 | flisk-sh/flisk-tools | test services/app/web/tests/trends.test.ts |
| dropped-connection-not-retried | 1 | flisk-sh/badges | test withRetry asks again when the connection drops |
| invisible-element-takes-space | 1 | flisk-sh/flisk.si | test scripts/bar-live-test.mjs at 320 px |
| partial-answer-treated-as-whole | 1 | flisk-sh/ranker | test test/ci-view.test.js |
| title-without-brand | 1 | flisk-sh/ranker | test test/home-title.test.js |
