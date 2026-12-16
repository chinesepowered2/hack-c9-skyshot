# Needs the owner

Newest first. Only items that need the owner appear here.

Resolved since the last revision: Air login (owner chose to skip Air entirely on 2026-12-16,
recorded in docs/air-usage.md), and Rider/WebStorm activation (both IDEs run on free 30-day
trials started on the VM, valid through January 14, 2027, no owner login needed).

## 1. Make the repository public before judging

The GitHub repository is private, so the release v1.0.0 video links (used at the top of the
README, in docs/devpost.md and AI_SHOWCASE.md), the screenshots and the CI history return 404
for anyone outside the account. Judges need read access. Flip it in Settings, General,
Change visibility, or tell me "make it public" and I will run the visibility change. Every
commit passed the pre-push scan for secrets and GRID data, so the history is safe to expose;
the release assets are already uploaded and go live the moment visibility changes.

## 2. Qodana for JS/TS needs a paid token

Qodana's JavaScript/TypeScript linter (qodana-js) requires an Ultimate/Ultimate Plus license token,
which is separate from the All Products Pack. Per the brief, CI runs the free Qodana Community for
Python linter on tools/benchmarks/ instead. If you have a QODANA_TOKEN, add it and I will switch the
main workflow to qodana-js.

## 3. GRID license: opt out of training on your side

The data license requires opting out of training/retention wherever the option exists. On this VM:
Junie runs with --share-anonymous-statistics=false, IDE usage statistics are declined, and the model
source is Fireworks Nexus (zero data retention). On your side, please check your JetBrains Account
privacy settings (data sharing / AI training opt-outs) since your account holds the AI subscription.

## 4. Deployment

When the game is ready, deploy it per docs/deploy.md and send me the URL.