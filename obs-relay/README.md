# OBS audio relay

Deploy this separate Cloudflare Worker from `obs-relay/` with `npx wrangler deploy --var ALLOWED_ORIGINS:https://YOUR-TWITCH-AAC-HOST`. Use the exact Twitch-AAC origin. For additional trusted origins, separate them with commas. Set the same variable for later deployments. Keep the main Twitch-AAC Worker configuration unchanged.

1. On the iPad, select ElevenLabs in Twitch-AAC Voice settings. Open **Set up OBS audio**.
2. Paste the deployed relay HTTPS address, choose **OBS** or **This device and OBS**, and save.
3. Copy the private Browser Source URL to OBS on the PC and enable **Control audio via OBS**. Leave **Shutdown source when not visible** off and wait for the source to load.
4. Press **Speak** on the iPad and check the OBS mixer and a test recording. Press **Stop** during a longer phrase to check cancellation. Keep the OBS source in any scene that should carry the speech.

The pairing URL grants access to this audio session. Share it only with the OBS operator and replace it in Twitch-AAC if exposed. The relay forwards audio over WebSockets while OBS is connected. It receives no ElevenLabs key or phrase text, and stores no audio. Each clip is limited to 2 MB. When both outputs are selected, speech completes once both finish. OBS-only mode reports a failure if OBS disconnects or cannot play the clip.
