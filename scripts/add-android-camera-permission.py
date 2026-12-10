from pathlib import Path
import re

manifest = Path("android/app/src/main/AndroidManifest.xml")
if not manifest.is_file():
    raise SystemExit(f"AndroidManifest.xml tidak ditemukan: {manifest}")

content = manifest.read_text(encoding="utf-8")
if "android.permission.CAMERA" not in content:
    match = re.search(r"<manifest\b[^>]*>", content)
    if match is None:
        raise SystemExit("Tag <manifest> tidak ditemukan di AndroidManifest.xml")

    camera_permissions = (
        '\n    <uses-permission android:name="android.permission.CAMERA" />'
        '\n    <uses-feature android:name="android.hardware.camera.any" android:required="false" />'
    '\n'
    )
    content = content[:match.end()] + camera_permissions + content[match.end():]
    manifest.write_text(content, encoding="utf-8")
    print("Izin kamera berhasil ditambahkan ke AndroidManifest.xml")
else:
    print("Izin kamera sudah tersedia di AndroidManifest.xml")
