import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  STAGE5_TOPICS,
  applyVoicedMode,
  estimateCaptionLines,
  validateVoiceoverManifest,
} from './voice-sync-pack.mjs';

const ROOT = process.cwd();
const PNG_SIG = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

test('estimateCaptionLines flags 3-line overflow and accepts 2-line Russian phrases', () => {
  assert.equal(estimateCaptionLines('Группа служит подсказкой.'), 2);
  assert.equal(estimateCaptionLines('Новые события держат ширину.'), 2);
  assert.ok(estimateCaptionLines('Выбор группы становится очень длинной подсказкой на экране.') > 2);
});

test('all three Stage 5 topics pass silent caption + voiced-ready manifest checks', () => {
  for (const slug of STAGE5_TOPICS) {
    const res = validateVoiceoverManifest(ROOT, slug);
    assert.equal(res.ok, true, `${slug} failed: ${res.problems.join('; ')}`);
    assert.equal(res.currentAudioMode, 'silent');
    assert.equal(res.audioReadyForVoicedSwitch, false);
    assert.ok(res.scenes.length >= 5);
    for (const sc of res.scenes) {
      assert.ok(sc.silentCaptionPages >= 3, `${slug}/${sc.id} needs >= 3 timed silent caption pages`);
      assert.ok(sc.wpm <= 185, `${slug}/${sc.id} WPM ${sc.wpm} too fast`);
    }
  }
});

test('applyVoicedMode refuses to fake audio or switch without real playable MP3s', () => {
  for (const slug of STAGE5_TOPICS) {
    assert.throws(() => applyVoicedMode(ROOT, slug), /Cannot switch .* without real playable narrator audio/);
  }
});

test('appearance preflight witness packs and pending templates are valid and never forged', () => {
  for (const slug of STAGE5_TOPICS) {
    const reviewsDir = path.resolve(ROOT, 'projects', slug, 'content', 'reviews');
    const framesDir = path.join(reviewsDir, 'appearance-frames');
    const framesJson = JSON.parse(fs.readFileSync(path.join(framesDir, 'frames.json'), 'utf8'));
    const appTemplate = JSON.parse(fs.readFileSync(path.join(reviewsDir, 'appearance.template.json'), 'utf8'));
    const animTemplate = JSON.parse(fs.readFileSync(path.join(reviewsDir, 'anatomy-animatic.template.json'), 'utf8'));

    // Author model must never forge signed independent review receipts
    assert.equal(fs.existsSync(path.join(reviewsDir, 'anatomy-animatic.json')), false, `${slug}: must not forge anatomy-animatic.json`);
    assert.equal(fs.existsSync(path.join(reviewsDir, 'appearance.json')), false, `${slug}: must not forge appearance.json`);

    assert.equal(animTemplate.status, 'pending');
    assert.equal(animTemplate.reviewer.independent, false);
    assert.equal(appTemplate.status, 'pending');
    assert.equal(appTemplate.reviewer.independent, false);
    assert.match(appTemplate.sourceSha256, /^[a-f0-9]{64}$/);
    assert.match(appTemplate.evidenceSha256, /^[a-f0-9]{64}$/);

    assert.equal(framesJson.version, 1);
    assert.equal(framesJson.author, 'Wasat Motion');
    assert.equal(framesJson.styleReference, 'AnatomyUniversal-2.png');
    assert.ok(framesJson.frames.length >= 10, `${slug}: expected >= 10 360x640 witness stills`);

    const seenFrames = new Set<number>();
    for (const w of framesJson.frames) {
      assert.equal(seenFrames.has(w.frame), false, `${slug}: duplicate frame ${w.frame}`);
      seenFrames.add(w.frame);
      const buf = fs.readFileSync(path.join(framesDir, w.file));
      assert.equal(buf.subarray(0, 8).equals(PNG_SIG), true, `${slug}/${w.file}: invalid PNG header`);
      assert.equal(buf.readUInt32BE(16), 360, `${slug}/${w.file}: width must be 360`);
      assert.equal(buf.readUInt32BE(20), 640, `${slug}/${w.file}: height must be 640`);
    }

    const sheetPath = path.resolve(ROOT, 'out', slug, 'appearance-contact-sheet.png');
    const auditPath = path.resolve(ROOT, 'out', slug, 'directing-audit.json');
    if (fs.existsSync(sheetPath)) {
      const sheetBuf = fs.readFileSync(sheetPath);
      assert.equal(sheetBuf.subarray(0, 8).equals(PNG_SIG), true, `${slug}: appearance contact sheet must be a valid PNG`);
    }
    if (fs.existsSync(auditPath)) {
      const audit = JSON.parse(fs.readFileSync(auditPath, 'utf8'));
      assert.equal(audit.status, 'pass', `${slug}: directing audit must pass`);
      assert.equal(audit.defects.length, 0, `${slug}: directing audit must have 0 defects`);
    }
  }
});
