import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const androidSource = path.join(root, 'mobile-resources', 'android');
const androidRes = path.join(root, 'android', 'app', 'src', 'main', 'res');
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
  const explicitRemovals = [
    path.join(resDir, 'drawable', 'ic_launcher_background.xml'),
    path.join(resDir, 'drawable', 'ic_launcher_foreground.xml'),
    path.join(resDir, 'drawable-v24', 'ic_launcher_foreground.xml'),
  ];

  for (const filePath of explicitRemovals) {
    if (fs.existsSync(filePath)) {
      fs.rmSync(filePath, { force: true });
    }
  }

  for (const entry of fs.readdirSync(resDir, { withFileTypes: true })) {
    if (!entry.isDirectory() || !entry.name.startsWith('mipmap-')) continue;
    if (entry.name === 'mipmap-anydpi-v26') continue;
    const mipmapDir = path.join(resDir, entry.name);
    for (const file of fs.readdirSync(mipmapDir)) {
      if (
        file.startsWith('ic_launcher_foreground.') ||
        file.startsWith('ic_launcher_background.')
      ) {
        fs.rmSync(path.join(mipmapDir, file), { force: true });
      }
    }
  }
}

let synced = false;

if (fs.existsSync(androidRes) && fs.existsSync(androidSource)) {
  removeConflictingAndroidDefaults(androidRes);
  const count = copyRecursive(androidSource, androidRes);
  console.log(`Synced ${count} Android light/dark icon resources into ${androidRes}`);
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
