# Voice providers with exact request and media receipt

The existing `vo-cache` remains the authority for canonical MP3s and request
fingerprints. No live provider credentials, billing call, downloaded voice or
production approval is committed. A host that can actually perform the provider
operation may use this adapter. The ordinary GPT/Dot chat surface alone is not
a direct TTS/SFX API or authorization to spend credits.

## Plan → obtain authorization → host generation → local staging → voice cache

1. Set `voice_provider`, `voice_id`, `voice_model`, `voice_output_format`,
   `voice_settings` and language in the existing brief, or override them on a
   scene through `voiceRequest`. The existing narration text is preserved
   exactly. For OpenAI, the supported new integration uses Realtime:

```yaml
voice_provider: openai
voice_id: marin
voice_model: gpt-realtime-2.1-mini
voice_output_format: mp3_24000_128
language: ru
voice_settings: {"instructions":"Спокойно, ясно, без рекламной интонации"}
```

   Existing ElevenLabs settings and manual v2 receipts remain supported. The
   ElevenLabs adapter maps the voice ID, model, MP3 format, language, supported
   voice settings and options to the provider's actual request. Unsupported
   options fail rather than disappearing from the request.
2. Request and plan **without contacting a provider**:

```sh
node scripts/vo-cache.mjs --topic SLUG request SCENE > request.json
node scripts/prepare-audio-provider.mjs plan request.json > provider-plan.json
```

   The plan has exact transport method/events, endpoint, credential variable
   name (not value), request, plan SHA256, expected response format and billing
   note. For OpenAI Realtime, send `response.create` with the text and explicit
   exact-read instruction, collect output audio deltas in order, and require
   completion. Do not send to the deprecated `/v1/audio/speech` endpoint or
   silently switch providers. Realtime returns 24 kHz mono PCM; host wraps it
   as a PCM WAV. For ElevenLabs, host saves the returned MP3 unchanged. The
   host remains responsible for authenticating the actual provider, obtaining
   real explicit permission for each exact billed request, and supplying a real
   generation/response ID. Do not automatically retry potentially charged work.
3. The capable host returns the exact audio file and a JSON receipt of this
   shape. The following strings are placeholders, not actual authorization:

```json
{
  "version": 1,
  "kind": "narration-generation-result",
  "status": "completed",
  "provider": "openai",
  "planSha256": "exact provider plan SHA-256",
  "generationId": "real response ID",
  "hostId": "actual provider-capable host",
  "mediaSha256": "exact returned audio bytes SHA-256",
  "authorization": {
    "planSha256": "same exact plan SHA-256",
    "scope": "paid-tts",
    "permission": "explicit",
    "approvedBy": "actual approver",
    "approvalId": "actual approval reference"
  }
}
```

4. Stage new canonical MP3 and v2 cache receipt (refuses to overwrite any
   existing files; archive or otherwise resolve a stale generation first):

```sh
node scripts/prepare-audio-provider.mjs stage provider-plan.json host-receipt.json provider.wav public/SLUG/audio/vo/SCENE.mp3 receipt.json
node scripts/vo-cache.mjs --topic SLUG record SCENE PROVIDER_GENERATION_ID --receipt receipt.json
node scripts/vo-cache.mjs --topic SLUG status
```

   For ElevenLabs the media extension is `.mp3` and the staging byte copy is
   unchanged. For Realtime, FFmpeg converts exact 24 kHz mono PCM WAV to
   the declared 24 kHz/128 kbps MP3; it does not edit timing or use another
   synthesis service. The receipt binds exact plan, approval, host receipt
   hash, source and final media hashes. Both operations probe real audio;
   failed/stale authorization or source hash is an error. Realtime cache
   records require this provider proof; no source is inferred from filenames.
   All new receipts describe transport evidence, **not** proof that a declared
   host approval stemmed from an actual user; the operator must verify it.
5. Run the existing transcription and measured word-alignment pipeline, then
   `vo-check`, exact final audio hash and independent phone-audio review. A
   provider result can mispronounce words or add/remove content: the adapter
   cannot give it a speech or release pass. Provide the required AI-voice
   disclosure to end users for OpenAI narration.

For user/host-authorized sound effects, see [local SFX assets](sfx-catalog.md).
There is no claim of an arbitrary OpenAI Sound API or working paid integration
inside ChatGPT Plus. The integration entrypoint is a host request/receipt
contract; a provider-capable host must actually execute it. Local regression
uses a synthetic tone as a **transport fixture only** and confirms exact
staging/cache acceptance, not natural speech or an independent review.

Official transport references checked 29 December 2026:

- [OpenAI text-to-speech guide (current Realtime migration)](https://developers.openai.com/api/docs/guides/text-to-speech)
- [OpenAI Realtime response.create and audio voice format](https://developers.openai.com/api/reference/resources/realtime)
- [ElevenLabs Create speech endpoint](https://elevenlabs.io/docs/api-reference/text-to-speech/convert/)
