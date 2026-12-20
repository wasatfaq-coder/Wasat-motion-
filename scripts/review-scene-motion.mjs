#!/usr/bin/env node
import {readFileSync} from 'node:fs';
import {argOf, requireTopic} from './lib/topic.mjs';
import {inspectExportMotion} from './lib/export-motion.mjs';

const file = argOf(process.argv, 'file', null);
if (!file) throw Error('pass --file <full-length MP4> and --topic <slug>');
const topic = requireTopic('review:scene-motion');
const timeline = JSON.parse(readFileSync(topic.timeline, 'utf8'));
const report = await inspectExportMotion(file, timeline);
console.log(JSON.stringify(report, null, 2));
if (report.problem) process.exitCode = 1;
