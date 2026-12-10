import fs from 'node:fs';
import path from 'node:path';
import {digestFile} from './frame-determinism.mjs';

// Snapshot the exact receipts consumed by the master. At handoff rehash the
// small receipts, not the entire decoded film. Changes revoke approval until
// the existing master is verified again; this is not a second editorial review.
export function finalReviewEvidence({root,topic,register,finalDirectory,hasAudio}) {
  const content=path.resolve(root,'projects',topic,'content');
  const reviews=path.join(content,'reviews');
  const hasRefs=register?.referenceFidelity?.required===true&&!!register.referenceFidelity.objects?.length;
  const inputs=[
    ['Anatomy visual review',path.join(reviews,'anatomy-style.json'),true],
    ['construction review',path.join(reviews,'construction-detail.json'),true],
    ['reference review',path.join(reviews,'reference-fidelity.json'),hasRefs],
    ['defect review',path.join(reviews,'defect-evidence.json'),true],
    ['development notes',path.join(reviews,'notes.json'),false],
    ['phone-audio review',path.join(reviews,'phone-audio.json'),hasAudio===true],
    ['planned sound mix',path.join(content,'sound-map.json'),true],
    ['frame reproducibility',path.join(finalDirectory,'frame-determinism.json'),true],
  ];
  const files={};
  for(const [name,file,required] of inputs) {
    const before=fs.lstatSync(file,{throwIfNoEntry:false});
    if(!before){
      if(required)throw new Error('missing current final review evidence: '+name);
      files[name]=null;
      continue;
    }
    if(!before.isFile())throw new Error('final review evidence must be a regular file: '+name);
    const sha256=digestFile(file),after=fs.lstatSync(file,{throwIfNoEntry:false});
    if(!after?.isFile()||after.ino!==before.ino||after.size!==before.size||after.mtimeMs!==before.mtimeMs||after.ctimeMs!==before.ctimeMs)
      throw new Error('final review evidence changed while being checked: '+name);
    files[name]=sha256;
  }
  return {version:1,files};
}

export function verifyFinalReviewEvidence(record,current) {
  if(record?.version!==current.version||!record.files||Object.keys(record.files).length!==Object.keys(current.files).length)
    throw new Error('master receipt lacks the complete current final review evidence');
  for(const [name,digest] of Object.entries(current.files))
    if(!Object.hasOwn(record.files,name)||record.files[name]!==digest)
      throw new Error('final review evidence changed: '+name+'; reverify the exact master before handoff');
}
