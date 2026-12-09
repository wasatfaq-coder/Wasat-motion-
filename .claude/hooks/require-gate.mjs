#!/usr/bin/env node
// Claude transport preflight. Library and other transports call the same check through verify-handoff.mjs.
import {handoffFile,isHandoffMedia} from '../../scripts/lib/release-handoff.mjs';

try {
  let input='';
  for await(const chunk of process.stdin)input+=chunk;
  const files=JSON.parse(input||'{}').tool_input?.files;
  if(!Array.isArray(files)||files.some(f=>typeof f!=='string'))throw new Error('file list is missing from SendUserFile');
  const root=process.env.CLAUDE_PROJECT_DIR??process.cwd();
  for(const file of files.filter(isHandoffMedia))await handoffFile(root,file);
} catch(error) {
  console.error('Blocked: '+error.message+'. Verify exact delivery files with scripts/verify-handoff.mjs.');
  process.exitCode=2;
}
