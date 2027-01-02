# @remotion/sfx 4.0.542 catalog

Source: `node_modules/@remotion/sfx/dist/index.d.ts`. Files are served from remotion.media (network access required at render).

| Export | File |
| --- | --- |
| `whip` | https://remotion.media/whip.wav |
| `whoosh` | https://remotion.media/whoosh.wav |
| `pageTurn` | https://remotion.media/page-turn.wav |
| `uiSwitch` | https://remotion.media/switch.wav |
| `mouseClick` | https://remotion.media/mouse-click.wav |
| `shutterModern` | https://remotion.media/shutter-modern.wav |
| `shutterOld` | https://remotion.media/shutter-old.wav |
| `ding` | https://remotion.media/ding.wav |
| `bruh` | https://remotion.media/bruh.wav |
| `vineBoom` | https://remotion.media/vine-boom.wav |
| `windowsXpError` | https://remotion.media/windows-xp-error.wav |
| `fah` | https://remotion.media/fah.wav |
| `spongebobFail` | https://remotion.media/spongebob-fail.wav |
| `omgHellNah` | https://remotion.media/omg-hell-nah.wav |
| `priceIsRightFail` | https://remotion.media/price-is-right-fail.wav |
| `romanceMeme` | https://remotion.media/romance-meme.wav |
| `boneCrack` | https://remotion.media/bone-crack.wav |
| `animeWow` | https://remotion.media/anime-wow.wav |
| `yippee` | https://remotion.media/yippee.wav |
| `loadingLag` | https://remotion.media/loading-lag.wav |
| `wilhelmScream` | https://remotion.media/wilhelm-scream.wav |
| `macQuack` | https://remotion.media/mac-quack.wav |
| `skedaddle` | https://remotion.media/skedaddle.wav |
| `snapchatNotification` | https://remotion.media/snapchat-notification.wav |
| `nellyAhh` | https://remotion.media/nelly-ahh.wav |
| `sanctuaryGuardianWhat` | https://remotion.media/sanctuary-guardian-what.wav |
| `minecraftHurt` | https://remotion.media/minecraft-hurt.wav |
| `ohMyGodVine` | https://remotion.media/oh-my-god-vine.wav |
| `illuminatiConfirmed` | https://remotion.media/illuminati-confirmed.wav |
| `dramaticBoomer` | https://remotion.media/dramatic-boomer.wav |
| `triggered` | https://remotion.media/triggered.wav |
| `recordScratch` | https://remotion.media/record-scratch.wav |

Neutral motion candidates: `whoosh`, `whip`, `pageTurn`, `uiSwitch`, `mouseClick`, `shutterModern`, `shutterOld`, `ding`.
Meme sounds (`bruh`, `vineBoom`, `wilhelmScream`, etc.) do not fit an explainer tone; licences differ per file.

## Material and spatial cues in Wasat Motion

Production uses the **local** `public/audio/sfx/licenses.json` with the six exact
licensed CC0 WAV files, not the remote catalog above. A page-turn/UI accent is
not evidence of an actual paper, metal, glass or wooden object. No new physical
recordings have been downloaded and these six entries remain unlabeled as
material recordings. A material request with no eligible local record reports a
`gap`, not a substitute sound.

1. Author `sfxRequests` on a directing event `{id,beatId,phase,effect,reason}`.
   For a material action use `effect: "material-impact"` or `"material-slide"`
   and a specific `material` ID (e.g. `metal`). For a fixed position, add
   `position: {"x":0.85,"reason":"Visible mechanism on right"}` (`x` is
   normalized screen position, 0 to 1).
2. `node scripts/propose-event-sfx.mjs --plan path/to/directing-plan.json`
   lists eligible exact local files, material-source evidence, peak target time,
   repeated-cue warnings and optional pan proposal. It never writes a sound map.
3. Obtain a real source through a capable host or your own recording. The
   operator must obtain rights and verify material provenance. Generated or
   symbolic accents must be marked **stylized**, never a real recording. This
   kit does not assume access to ChatGPT Sound or any paid audio provider.
   An explicitly permitted effect-only WAV can be imported with
   `node scripts/prepare-local-sfx.mjs import new-id local.wav receipt.json`.
   The receipt format is (placeholders, not approval):

```json
{
  "version": 1,
  "kind": "effect",
  "notMusic": true,
  "mediaSha256": "exact WAV sha256",
  "author": "source author",
  "source": "provider generation ID or original recording identifier",
  "rights": {
    "sourceSha256": "exact WAV sha256",
    "scope": "wasat-sfx-render",
    "permission": "explicit",
    "approvedBy": "rights holder or authorized operator",
    "approvalId": "actual approval reference"
  },
  "materialRecord": {
    "material": "metal",
    "effects": ["material-impact"],
    "kind": "recorded",
    "evidence": "Describe what was actually recorded, or how a stylized effect was produced",
    "reviewer": "named source reviewer",
    "sourceSha256": "exact WAV sha256"
  }
}
```

   `materialRecord` is optional for general effects; rights are not optional.
   The operation validates PCM WAV and the source-byte hash, refuses reused IDs
   and atomically installs the asset and license record. Local metadata is not
   authenticated legal permission or proof of the recorded object; the operator
   must actually confirm both. No generated music is imported through this SFX
   contract. The model/host cannot silently mark an effect as reviewed.
4. For stereo balance prepare a deterministic derivative with
   `node scripts/prepare-local-sfx.mjs spatial source-id new-id position.json`.
   The source is decoded once to mono 48 kHz, mapped to two channels using
   equal-power gains, and recorded with the source hash and pan (bounded to
   ±0.35 to preserve intelligibility). It is a single fixed pan per authored
   event, **not** surround sound or a moving emitter. The exact WAV is used by
   the existing Remotion audio renderer. Derive only where position contributes
   meaning; dialogue stays centered. A changed source invalidates the variant.
5. Put the **selected** WAV in `sound-map.json`, including `assetSha256`,
   `align: "peak"`, and for material/spatial selections the exact `material`,
   `materialEffect`, `position` from the source/variation. `build-timeline`
   verifies the asset and source hashes, matches material/action and pan,
   computes the decoded transient alignment and stores exact provenance. The
   topic audit and phone-audio plan reject stale/mismatched provenance; they do
   not replace the human listening review. Do not select a waveform before
   examining the corresponding picture and exact final mix.

The local test verifies real existing WAV bytes, deterministic stereo mapping,
material selection, missing/wrong material, wrong spatial orientation, wrong
SHA, and actual build-timeline entrypoint. The material example in the test is
explicitly a **fixture-only stylized cue**, not a new material recording or
release asset. Subjective suitability, phone-speaker intelligibility, and a
real full narrated release remain separate work.
