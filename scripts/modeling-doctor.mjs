import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {doctor as basicDoctor} from '../experiments/modeling-stack/stack.mjs';

// Blender may use a distinct system Python even when CadQuery pip/NumPy work.
// A successful --version is not evidence that the GLTF exporter imports its dependencies.
export async function doctor(){
 const result=await basicDoctor();
 if(result.tools.blender.status!=='available')return result;
 let temp;
 try{
  temp=fs.mkdtempSync(path.join(os.tmpdir(),'wasat-blender-doctor-'));
  const output=path.join(temp,'probe.glb');
  const expression='import numpy, bpy; bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.mesh.primitive_cube_add(); bpy.ops.export_scene.gltf(filepath='+JSON.stringify(output)+', export_format="GLB", export_materials="EXPORT"); print("WASAT_NUMPY", numpy.__version__)';
  const r=spawnSync(process.env.WASAT_BLENDER||'blender',['--background','--factory-startup','--python-exit-code','1','--python-expr',expression],
   {encoding:'utf8',timeout:90000,maxBuffer:4*1024*1024});
  if(r.error||r.status!==0)throw Error(r.error?.message??r.stderr?.trim()??r.stdout?.trim()??'Blender export failed');
  const bytes=fs.readFileSync(output);
  if(bytes.length<20||bytes.toString('ascii',0,4)!=='glTF'||bytes.readUInt32LE(4)!==2||bytes.readUInt32LE(8)!==bytes.length)
   throw Error('Blender exporter did not create a valid GLB header');
  result.tools.blender.exportProbe='passed';
  result.tools.blender.numpy=r.stdout.match(/WASAT_NUMPY\s+(\S+)/)?.[1]??'imported';
 }catch(error){
  result.tools.blender={...result.tools.blender,status:'blocked',exportProbe:'failed',reason:String(error.message).slice(-1000)};
  result.status='blocked';
 }finally{if(temp)fs.rmSync(temp,{recursive:true,force:true});}
 return result;
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const state=await doctor();console.log(JSON.stringify(state,null,2));if(state.status!=='available')process.exitCode=1;
}
