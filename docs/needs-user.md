# Needs the owner

Newest first. Only items that need the owner appear here.

Resolved since the last revision: repo visibility (owner keeps the repo private, decided
2026-12-17; the videos are public on YouTube instead), deployment (owner deployed
https://hack-c9-skyshot.vercel.app and shared the URL on 2026-12-17), Air login (owner chose to skip Air entirely on 2026-12-16,
recorded in docs/air-usage.md), and Rider/WebStorm activation (both IDEs run on free 30-day
trials started on the VM, valid through January 14, 2027, no owner login needed).

## 1. Qodana for JS/TS needs a paid token

Qodana's JavaScript/TypeScript linter (qodana-js) requires an Ultimate/Ultimate Plus license token,
which is separate from the All Products Pack. Per the brief, CI runs the free Qodana Community for
Python linter on tools/benchmarks/ instead. If you have a QODANA_TOKEN, add it and I will switch the
main workflow to qodana-js.

## 2. GRID license: opt out of training on your side

The data license requires opting out of training/retention wherever the option exists. On this VM:
Junie runs with --share-anonymous-statistics=false, IDE usage statistics are declined, and the model
source is Fireworks Nexus (zero data retention). On your side, please check your JetBrains Account
privacy settings (data sharing / AI training opt-outs) since your account holds the AI subscription.
