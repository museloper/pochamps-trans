"""extension 폴더를 크롬 웹 스토어 업로드용 ZIP으로 묶습니다. 사용법: python scripts/package.py"""
import json
import zipfile
from pathlib import Path

root = Path(__file__).parent.parent
source = root / "extension"
version = json.loads((source / "manifest.json").read_text(encoding="utf-8"))["version"]
target = root / "dist" / f"pochamps-trans-{version}.zip"
target.parent.mkdir(exist_ok=True)
with zipfile.ZipFile(target, "w", zipfile.ZIP_DEFLATED) as archive:
    for file in sorted(source.rglob("*")):
        if file.is_file():
            archive.write(file, file.relative_to(source).as_posix())
print(target, f"{target.stat().st_size / 1024:.0f}KB")
