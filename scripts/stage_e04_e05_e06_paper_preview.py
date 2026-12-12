#!/usr/bin/env python3
"""Stage the isolated E04 PAPER and E05/E06 Alpha runtime needed by browser tests."""

from __future__ import annotations

import argparse
import re
import shutil
import sys
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]

# Explicit browser/runtime closure for the E04 player route, E05/E06 scenes and read-only review.
# The authoring-labs entries below are imported .mjs transfer/data models only;
# no authoring HTML, tests, package metadata, or checkout files are staged.
FILES = (
    "authoring-labs/e04-e06-scene-transfer.mjs",
    "authoring-labs/e04-e07-scene-transfer.mjs",
    "authoring-labs/e04-e08-scene-transfer.mjs",
    "authoring-labs/e05-e06-scene-transfer.mjs",
    "authoring-labs/e06-e07-scene-transfer.mjs",
    "authoring-labs/e07-e08-scene-transfer.mjs",
    "authoring-labs/lantern-story-model.mjs",
    "authoring-labs/lower-garden-story-model.mjs",
    "authoring-labs/shortcut-story-model.mjs",
    "authoring-labs/station-sources-model.mjs",
    "e05-scene/garden-return-model.mjs",
    "e05-scene/index.html",
    "e05-scene/layout-visual.mjs",
    "e05-scene/main.mjs",
    "e05-scene/replica-visual.mjs",
    "e05-scene/scene-model.mjs",
    "e06-scene/index.html",
    "e06-scene/main.mjs",
    "e06-scene/scene-model.mjs",
    "e06-scene/station-world.mjs",
    "e06-scene/water-model-view.mjs",
    "e07-scene/scene-model.mjs",
    "e08-scene/scene-model.mjs",
    "e11-scene/e05-direct-handoff.mjs",
    "e11-scene/e05-earned-layout-trial.mjs",
    "engine/arc1-memory-station-handoff-model.mjs",
    "engine/s01e02.mjs",
    "engine/s01e03.mjs",
    "engine/s01e04-chronology.mjs",
    "engine/s01e04-handoff.mjs",
    "engine/s01e05-authoring-prototype.mjs",
    "engine/s01e06-authoring-prototype.mjs",
    "engine/s01e07-authoring-prototype.mjs",
    "engine/s01e08-authoring-prototype.mjs",
    "engine/station-story-model.mjs",
    "season-alpha/e04-e05-handoff.mjs",
    "season-alpha/e04-paper-player.html",
    "season-alpha/e04-paper-player.mjs",
    "season-alpha/e04-paper-review.html",
    "season-alpha/e04-script-model.mjs",
)

ENTRY_IMPORT_RE = re.compile(
    r"(?:\bfrom\s*|\bimport\s*(?:\(\s*)?)[\"']([^\"']+)[\"']"
)
SCRIPT_SRC_RE = re.compile(
    r"<script\b[^>]*\bsrc=[\"']([^\"']+)[\"']", re.IGNORECASE
)


def relative_dependencies(path: Path) -> set[str]:
    source = path.read_text(encoding="utf-8")
    dependencies = set(ENTRY_IMPORT_RE.findall(source))
    if path.suffix.lower() == ".html":
        dependencies.update(SCRIPT_SRC_RE.findall(source))
    result = set()
    for dependency in dependencies:
        if not dependency.startswith(("./", "../")):
            continue
        resolved = (path.parent / dependency).resolve()
        try:
            result.add(resolved.relative_to(ROOT).as_posix())
        except ValueError as error:
            raise SystemExit(f"Relative runtime import escapes checkout: {path}: {dependency}") from error
    return result


def validate_allowlist() -> None:
    allowed = set(FILES)
    missing = sorted(path for path in FILES if not (ROOT / path).is_file())
    if missing:
        raise SystemExit("Missing allowlisted runtime files:\n  " + "\n  ".join(missing))

    unresolved = []
    for relative in FILES:
        for dependency in relative_dependencies(ROOT / relative):
            if dependency not in allowed:
                unresolved.append(f"{relative} -> {dependency}")
    if unresolved:
        raise SystemExit("Runtime import is outside the explicit allowlist:\n  " + "\n  ".join(sorted(unresolved)))


def copy_mount(destination: Path) -> None:
    destination.mkdir(parents=True, exist_ok=False)
    for relative in FILES:
        source = ROOT / relative
        target = destination / relative
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(source, target)
    actual = {path.relative_to(destination).as_posix() for path in destination.rglob("*") if path.is_file()}
    expected = set(FILES)
    if actual != expected:
        raise SystemExit(f"Staging contents differ from allowlist: extra={sorted(actual-expected)}, missing={sorted(expected-actual)}")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path, help="new staging root outside the checkout")
    parser.add_argument("--with-preview", action="store_true", help="also stage identical files under output/preview")
    args = parser.parse_args()

    output = args.output.resolve()
    try:
        output.relative_to(ROOT)
    except ValueError:
        pass
    else:
        raise SystemExit("Output must be outside the checkout")
    if output.exists():
        raise SystemExit(f"Output already exists; use a fresh temporary path: {output}")

    validate_allowlist()
    copy_mount(output)
    if args.with_preview:
        copy_mount(output / "preview")
    mount_count = 2 if args.with_preview else 1
    print(f"PASS explicit runtime staging: {len(FILES)} files per mount, {mount_count} mount(s); no tests, .git, or authoring HTML")
    return 0


if __name__ == "__main__":
    sys.exit(main())
