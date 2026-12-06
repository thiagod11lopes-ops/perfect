// Item 11: confere o projeto Capacitor (Android/iOS) sem precisar de Android SDK nem Xcode.
// Executar (em app/): node scripts/verify-mobile-project.mjs
import { existsSync, readFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
let ok = 0
let bad = 0
const check = (name, cond, extra = '') => {
  if (cond) ok++
  else bad++
  console.log(`${cond ? 'OK  ' : 'FALHA'} ${name}${extra ? ` — ${extra}` : ''}`)
}
const read = (rel) => readFileSync(join(root, rel), 'utf8')
const has = (rel) => existsSync(join(root, rel))

const cfg = read('capacitor.config.ts')
check('capacitor.config.ts: appId e webDir', cfg.includes("appId: 'br.com.zeroaotopo'") && cfg.includes("webDir: 'dist'"))
check('capacitor.config.ts: esquema https (origem permitida no Worker)', cfg.includes("androidScheme: 'https'"))

const pkg = JSON.parse(read('package.json'))
const deps = { ...pkg.dependencies, ...pkg.devDependencies }
for (const d of ['@capacitor/core', '@capacitor/cli', '@capacitor/android', '@capacitor/ios', '@capacitor/local-notifications']) {
  check(`dependência ${d}`, !!deps[d])
}
check('scripts mobile:sync/android/ios', ['mobile:sync', 'mobile:android', 'mobile:ios'].every((s) => pkg.scripts?.[s]))

// Android
check('android/ gerado (gradle + manifest)', has('android/build.gradle') && has('android/app/src/main/AndroidManifest.xml'))
const manifest = read('android/app/src/main/AndroidManifest.xml')
for (const perm of ['INTERNET', 'CAMERA', 'POST_NOTIFICATIONS']) {
  check(`AndroidManifest: permissão ${perm}`, manifest.includes(`android.permission.${perm}`))
}
check('AndroidManifest: câmera não obrigatória', /android.hardware.camera"\s+android:required="false"/.test(manifest))
const androidCfg = JSON.parse(read('android/app/src/main/assets/capacitor.config.json'))
check('android: capacitor.config.json copiado com o appId certo', androidCfg.appId === 'br.com.zeroaotopo')
check('android: plugin de notificações registrado', read('android/app/src/main/assets/capacitor.plugins.json').includes('LocalNotifications'))
check('android: web assets copiados (index.html)', has('android/app/src/main/assets/public/index.html'))
const gradleVars = read('android/variables.gradle')
check('android: minSdk definido', /minSdkVersion = \d+/.test(gradleVars))
for (const d of ['mdpi', 'hdpi', 'xhdpi', 'xxhdpi', 'xxxhdpi']) {
  check(`ícones Android ${d}`, ['ic_launcher.png', 'ic_launcher_round.png', 'ic_launcher_foreground.png'].every((f) => has(`android/app/src/main/res/mipmap-${d}/${f}`)))
}
check('ícone Android: fundo escuro do tema', read('android/app/src/main/res/values/ic_launcher_background.xml').includes('#0B0B0C'))

// iOS
check('ios/ gerado (App + Package.swift)', has('ios/App/App/Info.plist') && existsSync(join(root, 'ios/App/CapApp-SPM/Package.swift')))
const plist = read('ios/App/App/Info.plist')
for (const key of ['NSCameraUsageDescription', 'NSPhotoLibraryUsageDescription', 'NSUserNotificationsUsageDescription']) {
  check(`Info.plist: ${key}`, plist.includes(key))
}
check('ios: plugin de notificações no Package.swift', read('ios/App/CapApp-SPM/Package.swift').toLowerCase().includes('localnotifications'))

// o app web em si
check('web: build base "/" (sem /perfect/)', !has('dist/index.html') || !read('dist/index.html').includes('/perfect/'))

console.log(`\n${ok}/${ok + bad} verificações ok`)
process.exit(bad ? 1 : 0)
