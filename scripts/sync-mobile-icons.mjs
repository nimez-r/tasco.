import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const androidSource = path.join(root, 'mobile-resources', 'android');
const androidNativeSource = path.join(root, 'mobile-resources', 'android-native');
const androidMainDir = path.join(root, 'android', 'app', 'src', 'main');
const androidRes = path.join(androidMainDir, 'res');
const androidJavaDir = path.join(androidMainDir, 'java', 'lk', 'tasco', 'app');
const androidManifestPath = path.join(androidMainDir, 'AndroidManifest.xml');

const iosSource = path.join(root, 'mobile-resources', 'ios', 'AppIcon.appiconset');
const iosAppIconDest = path.join(
  root,
  'ios',
  'App',
  'App',
  'Assets.xcassets',
  'AppIcon.appiconset',
);

function copyRecursive(srcDir, destDir) {
  if (!fs.existsSync(srcDir)) return 0;
  fs.mkdirSync(destDir, { recursive: true });
  let count = 0;

  for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
    const srcPath = path.join(srcDir, entry.name);
    const destPath = path.join(destDir, entry.name);
    if (entry.isDirectory()) {
      count += copyRecursive(srcPath, destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
      count += 1;
    }
  }
  return count;
}

function removeConflictingAndroidDefaults(resDir) {
  for (const entry of fs.readdirSync(resDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    if (!entry.name.startsWith('mipmap-') && !entry.name.startsWith('drawable')) continue;
    const subDir = path.join(resDir, entry.name);
    for (const file of fs.readdirSync(subDir)) {
      if (file.startsWith('ic_launcher')) {
        fs.rmSync(path.join(subDir, file), { force: true });
      }
    }
  }
}

function patchAndroidManifest(manifestPath) {
  if (!fs.existsSync(manifestPath)) return false;
  let xml = fs.readFileSync(manifestPath, 'utf8');

  // Remove any previously injected dynamic alias block so patching is idempotent
  xml = xml.replace(
    /\s*<!-- tasco-icon-aliases:start -->[\s\S]*?<!-- tasco-icon-aliases:end -->\s*/g,
    '\n',
  );

  // Detect MainActivity android:name attribute and remove LAUNCHER intent-filter from MainActivity itself
  let targetActivity = '.MainActivity';
  xml = xml.replace(
    /<activity\b([\s\S]*?)>([\s\S]*?)<\/activity>/g,
    (fullMatch, attrs, body) => {
      if (!attrs.includes('MainActivity')) return fullMatch;
      const nameMatch = attrs.match(/android:name="([^"]+)"/);
      if (nameMatch?.[1]) {
        targetActivity = nameMatch[1];
      }
      const cleanedBody = body.replace(
        /\s*<intent-filter>[\s\S]*?android\.intent\.category\.LAUNCHER[\s\S]*?<\/intent-filter>\s*/g,
        '\n',
      );
      return `<activity${attrs}>${cleanedBody}</activity>`;
    },
  );

  const aliasesBlock = `
        <!-- tasco-icon-aliases:start -->
        <activity-alias
            android:name="lk.tasco.app.MainActivityAuto"
            android:targetActivity="${targetActivity}"
            android:label="@string/app_name"
            android:icon="@mipmap/ic_launcher"
            android:roundIcon="@mipmap/ic_launcher_round"
            android:enabled="true"
            android:exported="true">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity-alias>

        <activity-alias
            android:name="lk.tasco.app.MainActivityBlack"
            android:targetActivity="${targetActivity}"
            android:label="@string/app_name"
            android:icon="@mipmap/ic_launcher_black"
            android:roundIcon="@mipmap/ic_launcher_black_round"
            android:enabled="false"
            android:exported="true">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity-alias>

        <activity-alias
            android:name="lk.tasco.app.MainActivityWhite"
            android:targetActivity="${targetActivity}"
            android:label="@string/app_name"
            android:icon="@mipmap/ic_launcher_white"
            android:roundIcon="@mipmap/ic_launcher_white_round"
            android:enabled="false"
            android:exported="true">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity-alias>
        <!-- tasco-icon-aliases:end -->
`;

  if (xml.includes('</application>')) {
    xml = xml.replace('</application>', `${aliasesBlock}    </application>`);
    fs.writeFileSync(manifestPath, xml, 'utf8');
    return true;
  }
  return false;
}

let synced = false;

if (fs.existsSync(androidRes) && fs.existsSync(androidSource)) {
  removeConflictingAndroidDefaults(androidRes);
  const resCount = copyRecursive(androidSource, androidRes);
  const nativeCount = copyRecursive(androidNativeSource, androidJavaDir);
  const patchedManifest = patchAndroidManifest(androidManifestPath);
  console.log(
    `Synced ${resCount} Android icon resources, ${nativeCount} native plugin files${patchedManifest ? ', and AndroidManifest aliases' : ''} into ${androidMainDir}`,
  );
  synced = true;
}

if (fs.existsSync(iosAppIconDest) && fs.existsSync(iosSource)) {
  const legacyIosIcon = path.join(iosAppIconDest, 'AppIcon-512@2x.png');
  if (fs.existsSync(legacyIosIcon)) {
    fs.rmSync(legacyIosIcon, { force: true });
  }
  const count = copyRecursive(iosSource, iosAppIconDest);
  console.log(`Synced ${count} iOS light/dark AppIcon assets into ${iosAppIconDest}`);
  synced = true;
}

if (!synced) {
  console.log(
    'No native android/ or ios/ project folders detected yet. Run "npx cap add android" (or ios) then "npm run icons:sync".',
  );
}
