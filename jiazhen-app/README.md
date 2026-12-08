# 家珍APP

家珍是本地优先的 Android 个人物品管理应用。它记录购买价格、使用时间和日均成本，提供资产状态、心愿清单、统计、备份还原与可选 WebDAV 同步。

![家珍图标](assets/images/app_icon.png)

## 启动与构建

需要 Flutter stable、JDK 17 和 Android SDK。应用支持 Android 7.0（API 24）及以上版本。连接 Android 设备或启动模拟器后，从本目录运行：

```sh
flutter pub get
flutter run
```

运行 `flutter test` 可执行测试。`flutter build apk --debug` 构建调试包，输出在 `build/app/outputs/flutter-apk/app-debug.apk`。

Flutter 入口为 [lib/main.dart](lib/main.dart)，Android 应用 ID 为 `com.zezeleo.jiazhen`。日均成本和回收金额来自用户录入的数据。

## 源码与许可

家珍基于 [QuentinCrane/Valora](https://github.com/QuentinCrane/Valora/tree/026399f673ce26893bbc6679c1db2d745cecce00)。保留 [Apache License 2.0](LICENSE)、[NOTICE](NOTICE) 和[第三方声明](THIRD_PARTY_NOTICES.md)。[上游 README](UPSTREAM_README.md) 记录原版的功能、截图和技术说明。

本次改动包括 Flutter 和 Android 的应用名称与本地化文字、Android 应用 ID、分享标题、对应的本地化测试，以及纯色「珍」图标。启动图标和 Flutter 图标由家珍版重新绘制。
