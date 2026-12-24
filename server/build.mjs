// Makes server/dist/counterpunctually-server.zip, for "Upload a ZIP" in the Scaleway console. First `npm install`, then:
//
//     node server/build.mjs

import { execFileSync } from 'node:child_process';
import { rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';

process.chdir(fileURLToPath(new URL('.', import.meta.url)));
rmSync('dist', { recursive: true, force: true });
await esbuild.build({ absWorkingDir: process.cwd(), entryPoints: ['./handler.js'], bundle: true, platform: 'node', format: 'cjs', target: 'node20', outfile: 'dist/handler.js' });
writeFileSync('dist/package.json', '{ "name": "counterpunctually-server", "private": true, "type": "commonjs" }\n');
execFileSync('zip', ['-qjX', 'dist/counterpunctually-server.zip', 'dist/handler.js', 'dist/package.json']);
console.log('server/dist/counterpunctually-server.zip is ready (handler: handler.handle)');
