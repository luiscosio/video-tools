"""Text files that read the same on Windows and macOS."""

import contextlib
import shutil
import subprocess
import sys
from pathlib import Path


def read_text(path: Path) -> str:
    """Read UTF-8, or the Windows encoding that earlier versions wrote there."""
    data = path.read_bytes()
    try:
        return data.decode("utf-8")
    except UnicodeDecodeError:
        return data.decode("cp1252")


def ignore_in_dropbox(path: Path) -> None:
    """Keep a generated folder off Dropbox. Does nothing where it can't."""
    flag = "com.dropbox.ignored"
    if sys.platform == "win32":
        with contextlib.suppress(OSError):
            Path(f"{path}:{flag}").write_text("1", encoding="ascii")
    elif xattr := shutil.which("xattr"):
        subprocess.run([xattr, "-w", flag, "1", str(path)], check=False)
