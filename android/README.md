# DoctorSV Campo Android 1.0.0.29

Java / Android SDK 35 / JDK 17 / Gradle 8.11.1. Build with `./gradlew -p android testReleaseUnitTest lintRelease assembleRelease` from the repository root. Web assets are generated from `docs/` before each build; edit the versioned files, not the generated assets.

The native foreground location service keeps acknowledged points in the existing SQLite queue, captures every 30 seconds with at least 20 metres of movement, and uploads batches every 180 seconds using PostgREST. Closing a shift pauses capture, flushes pending points and stops GPS. Remote Admin closure is reconciled before resuming or starting another session, including an empty queue. Only explicit server acknowledgements remove queued points.

GPS marks require enabled high accuracy, an authentic fresh fix under 15 seconds and accuracy at most 60 metres. The server enforces role, time, ownership and geofences. The people map shows only today's open tracking; historic sessions, route points and shift marks remain in Tracking.

GitHub Actions builds an unsigned artifact. Signing material is deliberately absent from the repository. The release is signed locally with the recovered certificate used by versions 26–28, so those versions can update in place. Versions signed with a different older certificate cannot update in place with this certificate. Verify release SHA-256 and signer before publishing the manifest.

Automated checks cover server transitions, current-day map filtering, historical records, WebView UI flows, GPS policy, compilation and lint. A real handset is still required to validate vendor background restrictions, actual GPS accuracy, sound and vibration.

Drive archival remains gated until the institutional Apps Script endpoint and scheduled archival are deployed and verified; existing Supabase records are preserved in the meantime.
