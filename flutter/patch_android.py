"""Run after `flutter create`: permissions, app name, link handling."""
import re
p = 'android/app/src/main/AndroidManifest.xml'
s = open(p, encoding='utf-8').read()
perms = ['android.permission.INTERNET', 'android.permission.RECORD_AUDIO', 'android.permission.MODIFY_AUDIO_SETTINGS']
add = ''.join(f'    <uses-permission android:name="{x}"/>\n' for x in perms if x not in s)
add += '    <uses-permission android:name="android.permission.WRITE_EXTERNAL_STORAGE" android:maxSdkVersion="29"/>\n'
s = s.replace('<application', add + '    <application', 1)
s = re.sub(r'android:label="[^"]*"', 'android:label="ركن هادئ"', s, count=1)
q = ('    <queries>\n        <intent>\n            <action android:name="android.intent.action.VIEW"/>\n'
     '            <data android:scheme="https"/>\n        </intent>\n    </queries>\n')
s = s.replace('</manifest>', q + '</manifest>')
open(p, 'w', encoding='utf-8').write(s)
print(s)
