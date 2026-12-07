// Run after `npx cap add android`; keep native version aligned with the package.
import {readFile,writeFile} from 'node:fs/promises';
const pkg=JSON.parse(await readFile(new URL('../package.json',import.meta.url),'utf8'));
if(!/^\d+\.\d+\.\d+(?:-[A-Za-z0-9.-]+)?$/.test(pkg.version))throw Error('Invalid app version');
const run=process.env.BUILD_NUMBER;
if(run && !/^\d+$/.test(run))throw Error('Invalid build number');
const code=run?100+Number(run):2;
const path=new URL('../android/app/build.gradle',import.meta.url);
let text=await readFile(path,'utf8');
text=text.replace(/versionCode\s+\d+/,`versionCode ${code}`).replace(/versionName\s+"[^"]*"/,`versionName "${pkg.version}"`);
await writeFile(path,text);console.log(`Android version ${pkg.version} (${code})`);
