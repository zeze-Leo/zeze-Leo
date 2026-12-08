import 'dart:convert';
import 'dart:ui';

import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:valora_assets/main.dart';
import 'package:valora_assets/performance_dataset.dart';

void main() {
  final binding = WidgetsFlutterBinding.ensureInitialized();
  binding.addTimingsCallback((timings) {
    debugPrintSynchronously('JIA_FRAMES ${jsonEncode([
      for (final frame in timings)
        [
          frame.timestampInMicroseconds(FramePhase.vsyncStart),
          frame.buildDuration.inMicroseconds,
          frame.rasterDuration.inMicroseconds,
          frame.totalSpan.inMicroseconds,
        ]
    ])}');
  });
  final store = AppStore();
  store.importMap(
    ValoraPerformanceDataset(scale: ValoraBenchmarkScale.small).toPersistedMap(),
  );
  store.settings = store.settings.copyWith(
    onboardingCompleted: true,
    glassEffectMode: GlassEffectMode.liquid,
    motionMode: MotionMode.full,
  );
  configureRuntimeSettings(store.settings);
  runApp(AppScope(
    store: store,
    child: MaterialApp(
      locale: const Locale('en'),
      localizationsDelegates: const [
        AppLocalizationsDelegate(),
        GlobalMaterialLocalizations.delegate,
        GlobalWidgetsLocalizations.delegate,
        GlobalCupertinoLocalizations.delegate,
      ],
      supportedLocales: const [Locale('en')],
      theme: buildAppTheme(Brightness.light),
      home: const ShellPage(),
    ),
  ));
}
