// Run after `npx cap add android`; keep native version aligned with the package, and sign every build
// with the same key, so a new APK installs over the old one (D-68).
import {readFile,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
const pkg=JSON.parse(await readFile(new URL('../package.json',import.meta.url),'utf8'));
if(!/^\d+\.\d+\.\d+(?:-[A-Za-z0-9.-]+)?$/.test(pkg.version))throw Error('Invalid app version');
const run=process.env.BUILD_NUMBER;
if(run && !/^\d+$/.test(run))throw Error('Invalid build number');
const code=run?100+Number(run):2;
const path=new URL('../android/app/build.gradle',import.meta.url);
let text=await readFile(path,'utf8');
text=text.replace(/versionCode\s+\d+/,`versionCode ${code}`).replace(/versionName\s+"[^"]*"/,`versionName "${pkg.version}"`);

// The signing key. Builds 3 and 4 (Dec 2026) were signed with a new random key each time, because Gradle
// did not use the key copied to ~/.android, so Android refused to update the app. Naming the key here
// leaves Gradle no choice. It is the public debug key in android-overlay/ (B-33): fine for test phones,
// never for the Play Store.
const signing=(keystore)=>`
    // Sukoon: one fixed debug key for every build (tools/configure-android.mjs)
    signingConfigs {
        debug {
            storeFile file(${JSON.stringify(keystore)})
            storePassword "android"
            keyAlias "androiddebugkey"
            keyPassword "android"
        }
    }
`;
if(!text.includes('Sukoon: one fixed debug key')){
  const keystore=fileURLToPath(new URL('../android-overlay/debug.keystore',import.meta.url)).replaceAll('\\','/');
  const at=text.search(/\bandroid\s*\{/);
  if(at<0)throw Error('No android { } block in android/app/build.gradle');
  const open=text.indexOf('{',at)+1;
  text=text.slice(0,open)+signing(keystore)+text.slice(open);
}
await writeFile(path,text);console.log(`Android version ${pkg.version} (${code}), signed with android-overlay/debug.keystore`);

// No automatic backup of the app's data to Google, and none copied phone-to-phone (D-100, 0.12.2). Everything Sukoon
// keeps is locked with the password anyway; its own locked copy on the server (D-69) brings it back on a new phone.
// android-overlay/res/xml/data_extraction_rules.xml excludes everything for Android 12 and later.
const manifestPath=new URL('../android/app/src/main/AndroidManifest.xml',import.meta.url);
let manifest=await readFile(manifestPath,'utf8');
if(!/android:allowBackup="(true|false)"/.test(manifest))throw Error('No android:allowBackup in AndroidManifest.xml');
manifest=manifest.replace(/android:allowBackup="true"/,'android:allowBackup="false"');
if(!manifest.includes('android:fullBackupContent='))manifest=manifest.replace('android:allowBackup="false"','android:allowBackup="false"\n        android:fullBackupContent="false"');
if(!manifest.includes('android:dataExtractionRules='))manifest=manifest.replace('android:allowBackup="false"','android:allowBackup="false"\n        android:dataExtractionRules="@xml/data_extraction_rules"');
await writeFile(manifestPath,manifest);console.log('Android backup of app data: off');
