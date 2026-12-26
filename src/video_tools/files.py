"""Text files that read the same on Windows and macOS."""

from pathlib import Path


def read_text(path: Path) -> str:
    """Read UTF-8, or the Windows encoding that earlier versions wrote there."""
    data = path.read_bytes()
    try:
        return data.decode("utf-8")
    except UnicodeDecodeError:
        return data.decode("cp1252")
