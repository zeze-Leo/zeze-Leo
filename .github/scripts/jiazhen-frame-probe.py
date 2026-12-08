import json
import re
import statistics
import subprocess
import time
import xml.etree.ElementTree as ET


def adb(*args):
    return subprocess.check_output(["adb", *args], text=True, timeout=35)


def tree():
    adb("shell", "uiautomator", "dump", "/sdcard/jiazhen-probe.xml")
    return ET.fromstring(adb("shell", "cat", "/sdcard/jiazhen-probe.xml"))


def node(label, *, field=False, bottom=False):
    for attempt in range(5):
        xml = tree()
        for item in xml.iter("node"):
            name = item.get("text", "")
            if item.get("resource-id") == "android:id/aerr_close" and any(
                "Launcher" in n.get("text", "") for n in xml.iter("node")
            ):
                x1, y1, x2, y2 = map(int, re.findall(r"\d+", item.get("bounds")))
                tap(((x1 + x2) // 2, (y1 + y2) // 2))
                break
            attrs = item.attrib
            labels = (attrs.get("text", ""), attrs.get("content-desc", ""))
            matches = (attrs.get("class") == "android.widget.EditText" and
                       (not label or any(label in value for value in labels))) if field else label in labels
            if matches:
                x1, y1, x2, y2 = map(int, re.findall(r"\d+", attrs["bounds"]))
                if bottom and y1 < 1250:
                    continue
                if x2 > x1 and y2 > y1:
                    return ((x1 + x2) // 2, (y1 + y2) // 2)
        time.sleep(.4)
    print(ET.tostring(xml, encoding="unicode"), flush=True)
    print(adb("logcat", "-d", "-t", "100", "-s", "flutter:W", "AndroidRuntime:E"), flush=True)
    raise RuntimeError(f"UI node not found: {label}")


def tap(position):
    adb("shell", "input", "tap", *map(str, position))


def uptime():
    return float(adb("shell", "cat", "/proc/uptime").split()[0])


def sample(kind, position):
    start = uptime()
    tap(position)
    time.sleep(.70)
    windows[kind].append((start, uptime()))


def summarize(records):
    return {
        "frames": len(records),
        "ui_over_16.7ms": sum(ui > 16667 for _, ui, _, _ in records),
        "raster_over_16.7ms": sum(raster > 16667 for _, _, raster, _ in records),
        "ui_p90_ms": round(statistics.quantiles([ui for _, ui, _, _ in records], n=10, method="inclusive")[8] / 1000, 2),
        "raster_p90_ms": round(statistics.quantiles([raster for _, _, raster, _ in records], n=10, method="inclusive")[8] / 1000, 2),
    }


app = "com.zezeleo.jiazhen"
adb("shell", "settings", "put", "global", "hide_error_dialogs", "1")
adb("shell", "wm", "size", "720x1600")
adb("shell", "wm", "density", "320")
adb("shell", "settings", "put", "secure", "show_ime_with_hard_keyboard", "1")
adb("install", "-r", "build/app/outputs/flutter-apk/app-x86_64-profile.apk")
adb("logcat", "-c")
launch = adb("shell", "am", "start", "-W", "-n", f"{app}/com.valora.assets.MainActivity")
print(launch, flush=True)
if "Status: ok" not in launch or "Error" in launch:
    raise RuntimeError("The instrumented Android app failed to start")
time.sleep(3)
windows = {"tabs": [], "keyboard": []}
home = node("Assets", bottom=True)
wishes = node("Wishes", bottom=True)
analytics = node("Analytics", bottom=True)
settings = node("Settings", bottom=True)
for _ in range(3):
    for position in (wishes, analytics, settings, home):
        sample("tabs", position)

tap(node("Add", bottom=True))
name = node("", field=True)
for _ in range(3):
    sample("keyboard", name)
    state = adb("shell", "dumpsys", "input_method")
    if not re.search(r"(?i)(?:mInputShown|mIsInputViewShown|isInputViewShown)\s*=\s*true", state):
        print("\n".join(line for line in state.splitlines() if "shown" in line.lower())[:6000])
        raise RuntimeError("Software keyboard was not shown")
    adb("shell", "input", "text", "Perf")
    adb("shell", "input", "keyevent", "4")
    time.sleep(.65)

time.sleep(2)
log = adb("logcat", "-d", "-s", "flutter:I")
frames = [
    frame
    for line in log.splitlines()
    if "JIA_FRAMES " in line
    for frame in json.loads(line.split("JIA_FRAMES ", 1)[1])
]
for name, ranges in windows.items():
    selected = [f for f in frames if any(a <= f[0] / 1_000_000 <= b for a, b in ranges)]
    if len(selected) < 2:
        raise RuntimeError(f"Missing measurement for {name}: {ranges}, {frames[:3]}")
    print("JIA_RESULT", name, json.dumps(summarize(selected)), flush=True)
