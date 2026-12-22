const fs = require('node:fs');
const path = require('node:path');

const project = path.resolve(__dirname, '..', 'android', 'app');
const appGradle = path.join(project, 'build.gradle');
const source = fs.readFileSync(appGradle, 'utf8');
const previewSigning = /(^[ \t]*release\s*\{[^}]*?)^[ \t]*signingConfig signingConfigs\.debug[ \t]*\r?\n/m;

if (!/applicationId ['"]app\.nooklie['"]/.test(source) || !previewSigning.test(source)) {
  throw new Error('Generate a fresh Play Store Android project with NOOKLIE_ANDROID_VARIANT=play.');
}

fs.writeFileSync(appGradle, source.replace(previewSigning, '$1'));
const manifest = path.join(project, 'src/main/AndroidManifest.xml');
const xml = fs.readFileSync(manifest, 'utf8');
fs.writeFileSync(manifest, xml.replace(
  '<uses-permission android:name="android.permission.WRITE_EXTERNAL_STORAGE"/>',
  '<uses-permission android:name="android.permission.WRITE_EXTERNAL_STORAGE" android:maxSdkVersion="28"/>',
));
