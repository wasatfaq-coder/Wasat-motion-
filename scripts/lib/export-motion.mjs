import {spawn} from 'node:child_process';

// Small grayscale samples of every decoded frame, not timestamp or bitrate proxies.
const WIDTH = 90, HEIGHT = 160, SIZE = WIDTH * HEIGHT;
export function motionCounter() {
  let prev, frames = 0, visible = 0, strongest = 0;
  let previousActive = -10, run = 0, longestAlternateRun = 0;
  return {
    add(frame) {
      if (frame.length !== SIZE) throw new Error('incomplete motion frame');
      if (prev) {
        let changed = 0;
        for (let i = 0; i < SIZE; i++) if (Math.abs(frame[i] - prev[i]) >= 12) changed++;
        strongest = Math.max(strongest, changed);
        // Ignore small compression changes, even when the encoder represents duplicate pictures differently.
        if (changed >= 8) {
          visible++;
          run = frames - previousActive === 2 ? run + 1 : 1;
          previousActive = frames;
          longestAlternateRun = Math.max(run, longestAlternateRun);
        }
      }
      prev = Buffer.from(frame);
      frames++;
    },
    finish() {
      const problem = frames < 2 ? 'fewer than two decoded frames'
        : visible === 0 ? 'no visible frame-to-frame change at phone scale'
        : longestAlternateRun >= 24 && longestAlternateRun / visible >= .80
          ? 'regular alternating duplicate frames dominate the visible motion; check for 30→60 conversion'
          : null;
      return {frames, visibleChanges: visible, strongestChangedPixels: strongest, longestAlternateRun, problem};
    },
  };
}

export async function inspectExportMotion(file) {
  const count = motionCounter();
  const ff = spawn('ffmpeg', ['-hide_banner','-v','error','-xerror','-nostdin','-threads','2','-i',file,
    '-map','0:v:0','-an','-sn','-vf',`scale=${WIDTH}:${HEIGHT}:flags=area,format=gray`,
    '-filter_threads','1','-fps_mode','passthrough','-threads','1','-f','rawvideo','-'], {stdio:['ignore','pipe','pipe']});
  let error = '';
  ff.stderr.on('data', data => { error = (error + data).slice(-2000); });
  const done = new Promise((resolve) => {
    ff.on('error', e => resolve({error:e.message}));
    ff.on('close', code => resolve({code}));
  });
  let rest = Buffer.alloc(0);
  for await (const data of ff.stdout) {
    const buf = rest.length ? Buffer.concat([rest, data]) : data;
    let offset = 0;
    for (; offset + SIZE <= buf.length; offset += SIZE) count.add(buf.subarray(offset, offset+SIZE));
    rest = buf.subarray(offset);
  }
  const status = await done;
  if (status.code !== 0 || rest.length) throw new Error('motion decode failed: ' + (status.error || error || 'truncated frame'));
  return count.finish();
}
