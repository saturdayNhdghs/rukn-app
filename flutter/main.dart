// ركن هادئ — Android app shell around the web app (same screens, real app behaviour).
import 'dart:convert';
import 'dart:io';

import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:gal/gal.dart';
import 'package:path_provider/path_provider.dart';
import 'package:permission_handler/permission_handler.dart';
import 'package:url_launcher/url_launcher.dart';
import 'package:webview_flutter/webview_flutter.dart';
import 'package:webview_flutter_android/webview_flutter_android.dart';

// The web app lives on GitHub Pages, so updates there reach the app without rebuilding it.
const String kAppUrl = String.fromEnvironment('APP_URL', defaultValue: 'https://saturdaynhdghs.github.io/rukn-app/');
const Color kBg = Color(0xFFEFE3D3);

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  SystemChrome.setSystemUIOverlayStyle(const SystemUiOverlayStyle(
    statusBarColor: kBg, statusBarIconBrightness: Brightness.light,
    systemNavigationBarColor: kBg, systemNavigationBarIconBrightness: Brightness.light,
  ));
  runApp(const RuknApp());
}

class RuknApp extends StatelessWidget {
  const RuknApp({super.key});
  @override
  Widget build(BuildContext context) => MaterialApp(
        title: 'ركن هادئ',
        debugShowCheckedModeBanner: false,
        theme: ThemeData(colorScheme: ColorScheme.fromSeed(seedColor: const Color(0xFFA0522D), brightness: Brightness.light), scaffoldBackgroundColor: kBg),
        home: const Shell(),
      );
}

class Shell extends StatefulWidget {
  const Shell({super.key});
  @override
  State<Shell> createState() => _ShellState();
}

class _ShellState extends State<Shell> {
  static const _links = MethodChannel('rukn/links');
  late final WebViewController _c;
  bool _loading = true;
  bool _splash = true;
  bool _offline = false;

  @override
  void initState() {
    super.initState();
    _links.setMethodCallHandler((call) async {   // a notification was tapped while the app is open
      if (call.method == 'link') { final h = _hashFrom(call.arguments as String?); if (h.isNotEmpty) await _c.runJavaScript('location.hash = ${jsonEncode(h)};'); }
    });
    _c = WebViewController()
      ..setJavaScriptMode(JavaScriptMode.unrestricted)
      ..setBackgroundColor(kBg)
      ..addJavaScriptChannel('RuknNative', onMessageReceived: (m) => _onBridge(m.message))
      ..setNavigationDelegate(NavigationDelegate(
        onPageStarted: (_) => setState(() { _loading = true; _offline = false; }),
        onPageFinished: (_) => setState(() { _loading = false; _splash = false; }),
        onWebResourceError: (e) { if (e.isForMainFrame ?? true) setState(() { _offline = true; _loading = false; }); },
        onNavigationRequest: (req) {
          final u = Uri.parse(req.url);
          final inApp = u.host == Uri.parse(kAppUrl).host || u.scheme == 'blob' || u.scheme == 'data' || u.scheme == 'about';
          if (inApp) return NavigationDecision.navigate;
          launchUrl(u, mode: LaunchMode.externalApplication);   // YouTube, GitHub, ntfy… open in their own apps
          return NavigationDecision.prevent;
        },
      ));
    final p = _c.platform;
    if (p is AndroidWebViewController) {
      AndroidWebViewController.enableDebugging(false);
      p.setMediaPlaybackRequiresUserGesture(false);
      p.setOnShowFileSelector(_pickFiles);
      p.setOnPlatformPermissionRequest((req) async {
        final mic = req.types.contains(WebViewPermissionResourceType.microphone);
        if (mic && !(await Permission.microphone.request()).isGranted) { await req.deny(); return; }
        await req.grant();
      });
    }
    _open();
  }

  Future<void> _open() async {   // opened from a notification? go straight to that page
    String? first;
    try { first = await _links.invokeMethod<String>('initial'); } catch (_) {}
    _c.loadRequest(Uri.parse(kAppUrl + _hashFrom(first)));
  }

  // rukn://app/editor=ID  ->  '#editor=ID'
  String _hashFrom(String? link) {
    if (link == null || !link.startsWith('rukn:')) return '';
    final r = link.replaceFirst(RegExp(r'^rukn://app/?'), '');
    return r.isEmpty ? '' : '#${Uri.decodeComponent(r)}';
  }

  Future<List<String>> _pickFiles(FileSelectorParams params) async {
    final accept = params.acceptTypes.join(',');
    final type = accept.contains('audio') ? FileType.audio : accept.contains('video') ? FileType.video : FileType.any;
    final res = await FilePicker.platform.pickFiles(type: type, allowMultiple: params.mode == FileSelectorMode.openMultiple);
    if (res == null) return [];
    return res.files.where((f) => f.path != null).map((f) => Uri.file(f.path!).toString()).toList();
  }

  // Messages from the web app: save a video, copy text, read the clipboard.
  Future<void> _onBridge(String raw) async {
    try {
      final m = jsonDecode(raw) as Map<String, dynamic>;
      switch (m['type']) {
        case 'save':
          final dir = await getTemporaryDirectory();
          final name = (m['name'] as String? ?? 'video.mp4').replaceAll(RegExp(r'[\\/:*?"<>|]'), '');
          final f = File('${dir.path}/$name');
          await f.writeAsBytes(base64Decode(m['data'] as String));
          if (!await Gal.hasAccess()) await Gal.requestAccess();
          await Gal.putVideo(f.path, album: 'ركن هادئ');
          _toast('انحفظ الفيديو في المعرض');
          break;
        case 'download':
          _toast('يحمّل الفيديو…');
          final dir2 = await getTemporaryDirectory();
          final name2 = (m['name'] as String? ?? 'video.mp4').replaceAll(RegExp(r'[\\/:*?"<>|]'), '');
          final out = File('${dir2.path}/$name2');
          final client = HttpClient();
          final req = await client.getUrl(Uri.parse(m['url'] as String));
          final res = await req.close();
          if (res.statusCode != 200) throw 'HTTP ${res.statusCode}';
          await res.pipe(out.openWrite());
          client.close();
          if (!await Gal.hasAccess()) await Gal.requestAccess();
          await Gal.putVideo(out.path, album: 'ركن هادئ');
          _toast('انحفظ الفيديو في المعرض ✓');
          break;
        case 'copy':
          await Clipboard.setData(ClipboardData(text: m['text'] as String? ?? ''));
          _toast('انتسخ');
          break;
        case 'paste':
          final d = await Clipboard.getData(Clipboard.kTextPlain);
          await _c.runJavaScript('window.ruknPaste && window.ruknPaste(${jsonEncode(d?.text ?? '')})');
          break;
        case 'share':
          launchUrl(Uri.parse(m['url'] as String), mode: LaunchMode.externalApplication);
          break;
      }
    } catch (e) {
      _toast('صار خطأ: $e');
    }
  }

  void _toast(String s) => ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(s, textDirection: TextDirection.rtl)));

  @override
  Widget build(BuildContext context) {
    return PopScope(
      canPop: false,
      onPopInvokedWithResult: (didPop, _) async {
        if (didPop) return;
        if (await _c.canGoBack()) { _c.goBack(); } else { SystemNavigator.pop(); }
      },
      child: Scaffold(
        body: SafeArea(
          child: Stack(children: [
            WebViewWidget(controller: _c),
            IgnorePointer(
              ignoring: !_splash,
              child: AnimatedOpacity(
                opacity: _splash ? 1 : 0, duration: const Duration(milliseconds: 350),
                child: Container(
                  color: kBg, alignment: Alignment.center,
                  child: Column(mainAxisSize: MainAxisSize.min, children: [
                    ClipRRect(borderRadius: BorderRadius.circular(28), child: Image.asset('assets/icon.png', width: 120, height: 120)),
                    const SizedBox(height: 18),
                    const Text('ركن هادئ', style: TextStyle(fontSize: 22, fontWeight: FontWeight.w700, color: Color(0xFF2B1D14)), textDirection: TextDirection.rtl),
                    const SizedBox(height: 22),
                    const SizedBox(width: 26, height: 26, child: CircularProgressIndicator(strokeWidth: 3, color: Color(0xFFA0522D))),
                  ]),
                ),
              ),
            ),
            if (_offline)
              Container(
                color: kBg, alignment: Alignment.center, padding: const EdgeInsets.all(32),
                child: Column(mainAxisSize: MainAxisSize.min, children: [
                  const Text('ما فيه اتصال بالإنترنت', style: TextStyle(fontSize: 18, color: Colors.white), textDirection: TextDirection.rtl),
                  const SizedBox(height: 16),
                  FilledButton(onPressed: () => _c.reload(), child: const Text('جرّب مرة ثانية')),
                ]),
              ),
          ]),
        ),
      ),
    );
  }
}
