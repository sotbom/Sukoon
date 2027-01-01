// Run after `npx cap add android`; keep native version aligned with the package, and sign every build
// with the same key, so a new APK installs over the old one (D-68).
import {readFile,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {copyCardFiles} from './card-files.mjs';
const pkg=JSON.parse(await readFile(new URL('../package.json',import.meta.url),'utf8'));
if(!/^\d+\.\d+\.\d+(?:-[A-Za-z0-9.-]+)?$/.test(pkg.version))throw Error('Invalid app version');
const run=process.env.BUILD_NUMBER;
if(run && !/^\d+$/.test(run))throw Error('Invalid build number');
// The version code tells the app the level of its Android parts (D-109, www/js/update.js): nativeVersion × 100000 + 100
// + the build number. Raise "nativeVersion" in package.json whenever the Android parts change (a plugin added or
// updated, a permission, a file in android-overlay/): phones then download the new APK instead of a live update.
// APKs before 0.15.0 had codes 100 + build (under 100000): level 0. The codes only ever grow, so every APK installs
// over the one before.
const native=Number(pkg.nativeVersion??0);
if(!Number.isInteger(native)||native<0||native>999)throw Error('Invalid nativeVersion in package.json');
const code=native*100000+(run?100+Number(run):2);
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

// No automatic backup of the app's data to Google, and none copied phone-to-phone (D-101, 0.12.3). Everything Sukoon
// keeps is locked with the password anyway; its own locked copy on the server (D-69) brings it back on a new phone.
// android-overlay/res/xml/data_extraction_rules.xml excludes everything for Android 12 and later.
const manifestPath=new URL('../android/app/src/main/AndroidManifest.xml',import.meta.url);
let manifest=await readFile(manifestPath,'utf8');
if(!/android:allowBackup="(true|false)"/.test(manifest))throw Error('No android:allowBackup in AndroidManifest.xml');
manifest=manifest.replace(/android:allowBackup="true"/,'android:allowBackup="false"');
if(!manifest.includes('android:fullBackupContent='))manifest=manifest.replace('android:allowBackup="false"','android:allowBackup="false"\n        android:fullBackupContent="false"');
if(!manifest.includes('android:dataExtractionRules='))manifest=manifest.replace('android:allowBackup="false"','android:allowBackup="false"\n        android:dataExtractionRules="@xml/data_extraction_rules"');
// Updates inside the app (D-109): Sukoon may hand a new APK it downloaded to Android's installer. Android still asks the
// person to confirm, and the first time to allow installs from Sukoon. (Not allowed for apps on the Play Store: remove
// this, and the APK path in update.js, before a Play Store build.)
if(!manifest.includes('android.permission.REQUEST_INSTALL_PACKAGES'))
  manifest=manifest.replace(/(\s*)<\/manifest>\s*$/,'\n    <uses-permission android:name="android.permission.REQUEST_INSTALL_PACKAGES" />\n</manifest>\n');
if(!manifest.includes('REQUEST_INSTALL_PACKAGES'))throw Error('Could not add REQUEST_INSTALL_PACKAGES to AndroidManifest.xml');
// The card check (D-126): the live camera. A phone without one can still install Sukoon.
if(!manifest.includes('android.permission.CAMERA'))
  manifest=manifest.replace(/(\s*)<\/manifest>\s*$/,'\n    <uses-permission android:name="android.permission.CAMERA" />\n    <uses-feature android:name="android.hardware.camera" android:required="false" />\n</manifest>\n');
if(!manifest.includes('android.permission.CAMERA'))throw Error('Could not add CAMERA to AndroidManifest.xml');
await writeFile(manifestPath,manifest);console.log('Android backup of app data: off; installs of downloaded updates: allowed');

// The card reader's files (D-126) are in the APK's own assets/card-reader/, outside the web app, because a live update
// replaces the whole web app. MainActivity answers ./card-reader/<name> with them, whichever update is running.
const cardTest=fileURLToPath(new URL('./card-test',import.meta.url));
execFileSync('npm',['ci','--no-audit','--no-fund','--ignore-scripts'],{cwd:cardTest,stdio:'inherit'});
copyCardFiles(fileURLToPath(new URL('../android/app/src/main/assets/card-reader',import.meta.url)));
const activity=new URL('../android/app/src/main/java/app/sukoon/prototype/MainActivity.java',import.meta.url);
const before=await readFile(activity,'utf8');
if(!before.includes('card-reader')&&!/class MainActivity extends BridgeActivity \{\s*\}/.test(before))throw Error('MainActivity.java is not the one Capacitor makes: add the card reader by hand');
await writeFile(activity,`package app.sukoon.prototype;

import android.net.Uri;
import android.os.Bundle;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import com.getcapacitor.Bridge;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebViewClient;
import java.io.IOException;

// Written by tools/configure-android.mjs (D-126).
public class MainActivity extends BridgeActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        Bridge bridge = getBridge();
        if (bridge != null) bridge.setWebViewClient(new CardReaderClient(bridge));
    }

    private static class CardReaderClient extends BridgeWebViewClient {
        private final Bridge owner;

        CardReaderClient(Bridge bridge) {
            super(bridge);
            owner = bridge;
        }

        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            Uri url = request.getUrl();
            String path = url.getPath();
            if (path != null && path.matches("/card-reader/[A-Za-z0-9_.-]+") && "localhost".equals(url.getHost())) {
                try {
                    return new WebResourceResponse("application/octet-stream", null, owner.getContext().getAssets().open(path.substring(1)));
                } catch (IOException e) {
                    // not in this APK: the usual answer, which says so
                }
            }
            return super.shouldInterceptRequest(view, request);
        }
    }
}
`);
console.log('Camera: allowed; card reader: in the APK');
