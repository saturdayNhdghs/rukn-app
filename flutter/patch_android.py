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
open(p, 'w', encoding='utf-8').write(s)
print(s)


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
