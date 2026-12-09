#!/usr/bin/env node
// The independent reviewer uses this on the file they actually listened to, not the source WAV or MP3.
import {hashDecodedAudioSha256} from './lib/audio-provenance.mjs';
try{
  if(process.argv.length!==3)throw new Error('usage: node scripts/review-audio-hash.mjs <candidate.mp4>');
  const finalAudioSha256=await hashDecodedAudioSha256(process.argv[2]);
  console.log(JSON.stringify({finalAudioSha256}));
}catch(error){console.error(error.message);process.exitCode=1;}
