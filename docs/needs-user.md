# Needs the owner

Newest first. Only items that need the owner appear here.

Resolved since the last revision: Rider and WebStorm activation. Both IDEs now run on free
30-day trials started on the VM (valid through January 14, 2027), no owner login needed.

## 1. Air CLI login (browser approval)

Open this JetBrains login URL in your browser and sign in with the account that has AI Ultimate:

https://oauth.account.jetbrains.com/oauth2/auth?client_id=central-cli&code_challenge=4HD6TzTsYr4enaNMVOtpA8ns2IDBVB6is09CZiMIP1g&code_challenge_method=S256&redirect_uri=http%3A%2F%2F127.0.0.1%3A19515%2Fcallback&response_type=code&scope=openid+ai-access+jcp-user-management+offline_access+jba%3Ar_profile+jba%3Ar_ide_auth+jba%3Ar_assets+org-service&state=gpY6TW1IkMfXmjQqJ_4yzw

The CLI listens for the callback on this VM (127.0.0.1:19515), so after you approve, your browser will
land on a "cannot connect" page at 127.0.0.1:19515/callback?code=... . That is expected:
**copy the full URL from the address bar and paste it into the chat.** I will deliver it to the CLI here.
The link expires in about an hour; if it has expired when you get to it, say so and I will generate a fresh one.
Until login lands, Junie keeps running on the custom:nexus profile (Fireworks), which does not need Air.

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