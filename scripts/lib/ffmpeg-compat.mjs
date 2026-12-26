import {spawnSync} from 'node:child_process';

let cachedPassthroughArgs = null;

/**
 * Returns FFmpeg frame-passthrough flags compatible with both FFmpeg >= 5.1
 * (`-fps_mode passthrough`) and FFmpeg 4.x (`-vsync 0`).
 */
export function ffmpegPassthroughArgs(ffmpegBin = 'ffmpeg') {
  if (ffmpegBin === 'ffmpeg' && cachedPassthroughArgs) return cachedPassthroughArgs;
  const probe = spawnSync(ffmpegBin, ['-hide_banner', '-h', 'full'], {
    encoding: 'utf8',
    maxBuffer: 8 * 1024 * 1024,
  });
  const help = `${probe.stdout || ''}${probe.stderr || ''}`;
  const args = help.includes('-fps_mode') ? ['-fps_mode', 'passthrough'] : ['-vsync', '0'];
  if (ffmpegBin === 'ffmpeg') cachedPassthroughArgs = args;
  return args;
}
