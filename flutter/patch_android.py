"""Run after `flutter create`: permissions, app name, link handling."""
import re
p = 'android/app/src/main/AndroidManifest.xml'
s = open(p, encoding='utf-8').read()
perms = ['android.permission.INTERNET', 'android.permission.RECORD_AUDIO', 'android.permission.MODIFY_AUDIO_SETTINGS']
add = ''.join(f'    <uses-permission android:name="{x}"/>\n' for x in perms if x not in s)
add += '    <uses-permission android:name="android.permission.WRITE_EXTERNAL_STORAGE" android:maxSdkVersion="29"/>\n'
s = s.replace('<application', add + '    <application', 1)
import os
name = 'ركن هادئ'
for f in ('app_name.txt', '../app_name.txt'):
    if os.path.exists(f):
        name = open(f, encoding='utf-8').read().strip()[:30] or name
        break
name = name.replace('&', '&amp;').replace('"', '&quot;').replace('<', '&lt;')
s = re.sub(r'android:label="[^"]*"', f'android:label="{name}"', s, count=1)
q = ('    <queries>\n        <intent>\n            <action android:name="android.intent.action.VIEW"/>\n'
     '            <data android:scheme="https"/>\n        </intent>\n    </queries>\n')
s = s.replace('</manifest>', q + '</manifest>')
# notifications open the app (rukn://app/...) instead of a web page
link = ('            <intent-filter>\n                <action android:name="android.intent.action.VIEW"/>\n'
        '                <category android:name="android.intent.category.DEFAULT"/>\n                <category android:name="android.intent.category.BROWSABLE"/>\n'
        '                <data android:scheme="rukn" android:host="app"/>\n            </intent-filter>\n'
        '            <meta-data android:name="flutter_deeplinking_enabled" android:value="false"/>\n')
if 'android:scheme="rukn"' not in s:
    s = s.replace('</activity>', link + '        </activity>', 1)
open(p, 'w', encoding='utf-8').write(s)
print(s)

# MainActivity: hand rukn:// links to the app (first launch and while running)
import glob
for f in glob.glob('android/app/src/main/kotlin/**/MainActivity.kt', recursive=True):
    pkg = re.search(r'^package\s+([\w.]+)', open(f, encoding='utf-8').read(), re.M).group(1)
    open(f, 'w', encoding='utf-8').write(f'''package {pkg}

import android.content.Intent
import io.flutter.embedding.android.FlutterActivity
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.MethodChannel

class MainActivity : FlutterActivity() {{
    private var links: MethodChannel? = null

    override fun configureFlutterEngine(flutterEngine: FlutterEngine) {{
        super.configureFlutterEngine(flutterEngine)
        links = MethodChannel(flutterEngine.dartExecutor.binaryMessenger, "rukn/links").also {{ ch ->
            ch.setMethodCallHandler {{ call, result ->
                if (call.method == "initial") result.success(intent?.dataString) else result.notImplemented()
            }}
        }}
    }}

    override fun onNewIntent(intent: Intent) {{
        super.onNewIntent(intent)
        setIntent(intent)
        links?.invokeMethod("link", intent.dataString)
    }}
}}
''')
    print('MainActivity patched:', f)


# ---- app icon: build adaptive layers from assets/icon.png (any square picture works)
import subprocess, sys
try:
    from PIL import Image
except ImportError:
    subprocess.run([sys.executable, '-m', 'pip', 'install', '-q', '--user', '--break-system-packages', 'pillow'])
    import site, importlib; sys.path.append(site.getusersitepackages()); importlib.invalidate_caches()
    from PIL import Image

src = Image.open('assets/icon.png').convert('RGBA')
S = 1024
src = src.resize((S, S), Image.LANCZOS)
corner = src.getpixel((8, 8))
bg = Image.new('RGBA', (S, S), corner[:3] + (255,))
inner = src.resize((int(S * 0.72), int(S * 0.72)), Image.LANCZOS)
bg.alpha_composite(inner, ((S - inner.width) // 2, (S - inner.height) // 2))
bg.save('assets/icon_bg.png')
Image.new('RGBA', (S, S), (0, 0, 0, 0)).save('assets/icon_fg.png')
src.save('assets/icon.png')
print('icons ready, corner colour', corner)
