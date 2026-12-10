#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import {argOf,requireTopic} from './lib/topic.mjs';
import {captureDefectEvidence,verifyDefectLedger} from './lib/defect-evidence.mjs';

try {
  const file=argOf(process.argv,'file',null);
  if (!file || file.startsWith('--')) throw new Error('pass --file <exact candidate MP4>');
  if (process.argv.includes('--capture')) {
    const frames=argOf(process.argv,'frames','');
    if (!/^\d+(,\d+)*$/.test(frames)) throw new Error('pass --frames N,N,N with --capture');
    console.log(JSON.stringify(await captureDefectEvidence(file,frames.split(',').map(Number)),null,2));
  } else {
    const topic=requireTopic('review:defects');
    const ledgerFile=argOf(process.argv,'ledger',path.join(topic.content,'reviews','defect-evidence.json'));
    if (!fs.statSync(ledgerFile,{throwIfNoEntry:false})?.isFile())
      throw new Error('provide the independent defect ledger for the exact candidate MP4');
    const ledger=JSON.parse(fs.readFileSync(ledgerFile,'utf8'));
    const notesFile=path.join(topic.content,'reviews','notes.json');
    let notes=[];
    if (fs.existsSync(notesFile)) {
      const raw=JSON.parse(fs.readFileSync(notesFile,'utf8'));
      notes=Array.isArray(raw) ? raw : raw?.notes;
      if (!Array.isArray(notes)) throw new Error('development notes must be an array or have a notes array');
    }
    const issues=await verifyDefectLedger({ledger,notes,file});
    if (issues.length) throw new Error(issues.join('\n'));
    console.log('Defect ledger: independent attestation, blocking findings, exact MP4 and decoded frame witnesses verified. This is not a subjective review.');
  }
} catch(error) {console.error(error.message);process.exitCode=1;}
