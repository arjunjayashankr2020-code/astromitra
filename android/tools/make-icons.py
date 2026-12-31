#!/usr/bin/env python3
"""Generate premium Android launcher icons (exact AstroMitra logo).

Delegates to pwa/tools/make-icons.py --android, which embeds the exact
logo and writes legacy mipmaps, the adaptive-icon foreground and
drawable/logo.png. CI: replace the inline icon script in
.github/workflows/build-apk.yml with:

    pip install --quiet pillow
    python3 android/tools/make-icons.py
"""
import os
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
SCRIPT = os.path.join(HERE, "..", "..", "pwa", "tools", "make-icons.py")
sys.exit(subprocess.call([sys.executable, SCRIPT, "--android"]))
